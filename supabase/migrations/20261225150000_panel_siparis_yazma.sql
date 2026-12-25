-- ALT-444 D2: panel sipariş yazma işlevleri (siparis_hazirlaniyor, siparis_teslim_edildi, siparis_iptal_odenmemis).
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md; sözleşme Satış kartı STS-116 (OPS onaylı, 25 Aralık); D1 kalıbı
--   (20261225140000_panel_kupon_yazma.sql). Plan: tek PR, üç migration dosyası (D1 kupon, D2 sipariş, D3 iade geçişi).
-- ÖLÇÜM (gölge, canlı şema tabanı): venthub_orders'ta denetim tetiği YOK (tetikler: istemci_yazma_bekcisi, monoton durum, ödeme damgası/bildirim, updated_at); bu yüzden
--   DENETİM SATIRINI İŞLEVLER YAZAR, tabloya tetik EKLENMEZ. İstemci yazma bekçisi current_user ve is_admin_claim'e bakar: SECURITY DEFINER sahibi geçer; yönetici JWT'siyle doğrudan yazma ESKİ PANEL için hâlâ açıktır (bu işlev o yolu kapatmaz; eski panel emekli olunca authenticated yazma grant'leri kaldırılır, ayrı kart).
-- İŞLEVLER (hepsi SECURITY DEFINER, search_path boş, yalnız authenticated; kiracı panel_yonetici_kiracisi() ile CANLI profilden, kiracı parametresi YOK;
--   müşteri/oturumsuz 42501; para hareketi, e-posta, dış çağrı YOK; ödeme durumu yalnız iptalde pending/failed -> failed):
--   siparis_hazirlaniyor(p_order_id, p_neden, p_beklenen_guncelleme): status confirmed VE payment_status paid ise processing.
--   siparis_teslim_edildi(p_order_id, p_neden, p_beklenen_guncelleme): status shipped VE takip numarası VE taşıyıcı dolu ise delivered, delivered_at damgalanır.
--     NOT: ödeme durumu aranmaz (kapıda ödeme/havale teslimi olabilir); bilinçli, sözleşmede de böyle.
--   siparis_iptal_odenmemis(p_order_id, p_neden, p_beklenen_guncelleme): status pending VE payment_status pending|failed VE payment_token YOK ise cancelled + payment_status failed.
--     Ödeme jetonu olan (ödeme akışına girmiş) siparişe ASLA dokunmaz: P0422.
--     Ayrıca 30 dakikadan genç siparişe ve PAYMENT_ORDER_MISMATCH kaydı olan siparişe dokunmaz (P0422): ödeme akışı sürüyor ya da para hareket etmiş olabilir.
--   Hata kodları: 42501 yetki, P0002 kayıt yok, P0409 eski (iyimser kilit: updated_at ham değeri), P0422 geçersiz geçiş/ön koşul, 22023 geçersiz girdi/neden boş.
-- DENETİM BİÇİMİ: table_name='venthub_orders', row_pk=sipariş id, action 'mark_processing' | 'mark_delivered' | 'cancel_unpaid', before/after yalnız değişen alanlar
--   (status, payment_status, delivered_at), comment=neden, tenant_id=kiracı.
-- GERİ ALMA: scripts/db/geri-alma/20261225150000_panel_siparis_yazma.geri-al.sql (üç işlevi düşürür). Veri değişikliği yok.
-- TİP/TABAN: üç yeni işlev tipe girer; şema tabanı yenilenir (üç dosya birlikte, tek taban + tek tip PR'ı).
-- ⚠ MIGRATION İÇERİR: prod'a otomatik uygulanır; yalnız Recep onayıyla birleşir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) siparis_hazirlaniyor ─────────────────────────────────────────────────
create or replace function public.siparis_hazirlaniyor(
  p_order_id uuid,
  p_neden text,
  p_beklenen_guncelleme timestamptz
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
  v_neden text := btrim(coalesce(p_neden, ''));
  v_eski public.venthub_orders%rowtype;
  v_yeni public.venthub_orders%rowtype;
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if v_neden = '' then
    raise exception 'siparis_hazirlaniyor: neden zorunlu' using errcode = '22023';
  end if;
  if p_order_id is null or p_beklenen_guncelleme is null then
    raise exception 'siparis_hazirlaniyor: siparis ve beklenen_guncelleme zorunlu' using errcode = '22023';
  end if;

  select * into v_eski from public.venthub_orders o where o.id = p_order_id and o.tenant_id = v_kiraci for update;
  if not found then
    raise exception 'siparis bulunamadi' using errcode = 'P0002';
  end if;
  if v_eski.updated_at is distinct from p_beklenen_guncelleme then
    raise exception 'siparis baska biri tarafindan degistirildi' using errcode = 'P0409';
  end if;
  if v_eski.status is distinct from 'confirmed' or v_eski.payment_status is distinct from 'paid' then
    raise exception 'siparis hazirlaniyora alinamaz: onayli ve odenmis olmali' using errcode = 'P0422';
  end if;

  update public.venthub_orders o set status = 'processing' where o.id = v_eski.id and o.tenant_id = v_kiraci returning * into v_yeni;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values ((select auth.uid()), 'venthub_orders', v_yeni.id::text, 'mark_processing',
          jsonb_build_object('status', v_eski.status), jsonb_build_object('status', v_yeni.status), v_neden, v_kiraci);

  return jsonb_build_object('id', v_yeni.id, 'order_number', v_yeni.order_number, 'status', v_yeni.status,
                            'payment_status', v_yeni.payment_status, 'delivered_at', v_yeni.delivered_at, 'updated_at', v_yeni.updated_at);
end
$f$;
comment on function public.siparis_hazirlaniyor(uuid, text, timestamptz) is
  'ALT-444 D2: onayli ve odenmis siparisi hazirlaniyora alir. Iyimser kilit P0409, on kosul P0422; denetim satiri ayni islemde.';

-- ─── 2) siparis_teslim_edildi ────────────────────────────────────────────────
create or replace function public.siparis_teslim_edildi(
  p_order_id uuid,
  p_neden text,
  p_beklenen_guncelleme timestamptz
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
  v_neden text := btrim(coalesce(p_neden, ''));
  v_eski public.venthub_orders%rowtype;
  v_yeni public.venthub_orders%rowtype;
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if v_neden = '' then
    raise exception 'siparis_teslim_edildi: neden zorunlu' using errcode = '22023';
  end if;
  if p_order_id is null or p_beklenen_guncelleme is null then
    raise exception 'siparis_teslim_edildi: siparis ve beklenen_guncelleme zorunlu' using errcode = '22023';
  end if;

  select * into v_eski from public.venthub_orders o where o.id = p_order_id and o.tenant_id = v_kiraci for update;
  if not found then
    raise exception 'siparis bulunamadi' using errcode = 'P0002';
  end if;
  if v_eski.updated_at is distinct from p_beklenen_guncelleme then
    raise exception 'siparis baska biri tarafindan degistirildi' using errcode = 'P0409';
  end if;
  if v_eski.status is distinct from 'shipped'
     or btrim(coalesce(nullif(v_eski.shipping_tracking_number, ''), v_eski.tracking_number, '')) = ''
     or btrim(coalesce(nullif(v_eski.shipping_carrier, ''), v_eski.carrier, '')) = '' then
    raise exception 'siparis teslim edildi yapilamaz: kargoda olmali, takip numarasi ve tasiyici dolu olmali' using errcode = 'P0422';
  end if;

  update public.venthub_orders o set status = 'delivered', delivered_at = coalesce(o.delivered_at, now())
   where o.id = v_eski.id and o.tenant_id = v_kiraci returning * into v_yeni;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values ((select auth.uid()), 'venthub_orders', v_yeni.id::text, 'mark_delivered',
          jsonb_build_object('status', v_eski.status, 'delivered_at', v_eski.delivered_at),
          jsonb_build_object('status', v_yeni.status, 'delivered_at', v_yeni.delivered_at), v_neden, v_kiraci);

  return jsonb_build_object('id', v_yeni.id, 'order_number', v_yeni.order_number, 'status', v_yeni.status,
                            'payment_status', v_yeni.payment_status, 'delivered_at', v_yeni.delivered_at, 'updated_at', v_yeni.updated_at);
end
$f$;
comment on function public.siparis_teslim_edildi(uuid, text, timestamptz) is
  'ALT-444 D2: kargodaki (takip no + tasiyici dolu) siparisi teslim edildi yapar. Iyimser kilit P0409, on kosul P0422; denetim satiri ayni islemde.';

-- ─── 3) siparis_iptal_odenmemis ──────────────────────────────────────────────
create or replace function public.siparis_iptal_odenmemis(
  p_order_id uuid,
  p_neden text,
  p_beklenen_guncelleme timestamptz
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.panel_yonetici_kiracisi();
  v_neden text := btrim(coalesce(p_neden, ''));
  v_eski public.venthub_orders%rowtype;
  v_yeni public.venthub_orders%rowtype;
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if v_neden = '' then
    raise exception 'siparis_iptal_odenmemis: neden zorunlu' using errcode = '22023';
  end if;
  if p_order_id is null or p_beklenen_guncelleme is null then
    raise exception 'siparis_iptal_odenmemis: siparis ve beklenen_guncelleme zorunlu' using errcode = '22023';
  end if;

  select * into v_eski from public.venthub_orders o where o.id = p_order_id and o.tenant_id = v_kiraci for update;
  if not found then
    raise exception 'siparis bulunamadi' using errcode = 'P0002';
  end if;
  if v_eski.updated_at is distinct from p_beklenen_guncelleme then
    raise exception 'siparis baska biri tarafindan degistirildi' using errcode = 'P0409';
  end if;
  -- Taze sipariş (30 dk'dan genç) müşterinin ödeme akışında olabilir: jeton henüz yazılmamış olsa da iptal edilmez (jeton yazımı iptalden sonra gelip iptalli siparişe ödeme açardı).
  -- Ödeme eşleşmeyen sipariş (iyzico-callback PAYMENT_ORDER_MISMATCH kaydı): para hareket etmiş olabilir; yalnız inceleme yoluyla çözülür, panel iptali değil.
  -- Ödeme jetonu olan sipariş ödeme akışına girmiştir (tahsilat sürüyor olabilir): bu yoldan ASLA iptal edilmez.
  if v_eski.status is distinct from 'pending'
     or coalesce(v_eski.payment_status, 'pending') not in ('pending', 'failed')
     or v_eski.payment_token is not null
     or v_eski.created_at > now() - interval '30 minutes'
     or exists (select 1 from public.client_errors e where e.env = 'edge' and e.extra ->> 'fn' = 'iyzico-callback' and e.extra ->> 'code' = 'PAYMENT_ORDER_MISMATCH' and e.extra ->> 'order_id' = v_eski.id::text) then
    raise exception 'siparis odenmemis olarak iptal edilemez: bekleyen, odemesiz, odeme jetonsuz, 30 dakikadan eski ve odeme eslesmesi sorunsuz olmali' using errcode = 'P0422';
  end if;

  update public.venthub_orders o set status = 'cancelled', payment_status = 'failed'
   where o.id = v_eski.id and o.tenant_id = v_kiraci returning * into v_yeni;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values ((select auth.uid()), 'venthub_orders', v_yeni.id::text, 'cancel_unpaid',
          jsonb_build_object('status', v_eski.status, 'payment_status', v_eski.payment_status),
          jsonb_build_object('status', v_yeni.status, 'payment_status', v_yeni.payment_status), v_neden, v_kiraci);

  return jsonb_build_object('id', v_yeni.id, 'order_number', v_yeni.order_number, 'status', v_yeni.status,
                            'payment_status', v_yeni.payment_status, 'delivered_at', v_yeni.delivered_at, 'updated_at', v_yeni.updated_at);
end
$f$;
comment on function public.siparis_iptal_odenmemis(uuid, text, timestamptz) is
  'ALT-444 D2: odenmemis, odeme jetonsuz bekleyen siparisi iptal eder (cancelled + failed). Jetonlu siparise dokunmaz (P0422). Denetim satiri ayni islemde.';

-- ─── 4) Yetki: yalnız oturumlu; PUBLIC/anon kapalı ───────────────────────────
revoke all on function public.siparis_hazirlaniyor(uuid, text, timestamptz) from public, anon;
revoke all on function public.siparis_teslim_edildi(uuid, text, timestamptz) from public, anon;
revoke all on function public.siparis_iptal_odenmemis(uuid, text, timestamptz) from public, anon;
grant execute on function public.siparis_hazirlaniyor(uuid, text, timestamptz) to authenticated;
grant execute on function public.siparis_teslim_edildi(uuid, text, timestamptz) to authenticated;
grant execute on function public.siparis_iptal_odenmemis(uuid, text, timestamptz) to authenticated;

commit;
