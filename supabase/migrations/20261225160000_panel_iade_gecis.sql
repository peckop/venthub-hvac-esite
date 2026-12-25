-- ALT-444 D3: panel iade durum geçişi işlevi (iade_gecis). iade_ac B3 (iade kalemleri) tablosuna bağlıdır, bu migration'da YOK.
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md; sözleşme Satış kartı STS-116 (OPS onaylı, 25 Aralık); D1/D2 kalıbı;
--   geçiş haritası supabase/functions/_shared/return_transitions.ts ile uyumludur (kargo webhook haritası bunun DAR altkümesi; tek kaynak birleşmesi EDGE'e ayrı iş).
-- ÖLÇÜM (gölge): venthub_returns'te denetim tetiği YOK (tetikler: iade_istemci_kayit_bekcisi, updated_at); DENETİM SATIRINI İŞLEV YAZAR, tabloya tetik EKLENMEZ.
--   İstemci kayıt bekçisi current_user ve is_admin_claim'e bakar: SECURITY DEFINER sahibi geçer; yönetici JWT'siyle doğrudan güncelleme ESKİ PANEL için hâlâ açıktır (bu işlev o yolu kapatmaz; eski panel emekli olunca grant kaldırılır, ayrı kart).
-- İŞLEV iade_gecis(p_id, p_hedef, p_neden, p_beklenen_guncelleme): SECURITY DEFINER, search_path boş, yalnız authenticated; kiracı panel_yonetici_kiracisi() ile CANLI profilden,
--   kiracı parametresi YOK; müşteri/oturumsuz 42501; para hareketi, e-posta, dış çağrı YOK.
--   YALNIZ İLERİ geçişler: requested -> approved | rejected | cancelled; approved -> in_transit | cancelled; in_transit -> received | cancelled.
--   Son durumlar: rejected, refunded, cancelled (çıkış yok). received -> refunded YOK (para kararı panelden verilmez; ayrı akış). completed_at'e DOKUNULMAZ.
--   Zaman damgaları: approved ise approved_at, received ise processed_at (zaten doluysa korunur).
--   Hata kodları: 42501 yetki, P0002 kayıt yok, P0409 eski (iyimser kilit: updated_at ham değeri), P0422 geçersiz geçiş, 22023 geçersiz girdi (bilinmeyen hedef, neden boş).
-- DENETİM BİÇİMİ: table_name='venthub_returns', row_pk=iade id, action 'status_change', before/after yalnız değişen alanlar (status, approved_at, processed_at), comment=neden, tenant_id=kiracı.
-- GERİ ALMA: scripts/db/geri-alma/20261225160000_panel_iade_gecis.geri-al.sql (işlevi düşürür). Veri değişikliği yok.
-- TİP/TABAN: yeni işlev tipe girer; şema tabanı yenilenir (üç dosya birlikte, tek taban + tek tip PR'ı).
-- ⚠ MIGRATION İÇERİR: prod'a otomatik uygulanır; yalnız Recep onayıyla birleşir.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

create or replace function public.iade_gecis(
  p_id uuid,
  p_hedef text,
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
  v_izin constant jsonb := '{
    "requested":  ["approved", "rejected", "cancelled"],
    "approved":   ["in_transit", "cancelled"],
    "in_transit": ["received", "cancelled"],
    "received":   [],
    "rejected":   [],
    "refunded":   [],
    "cancelled":  []
  }'::jsonb;
  v_eski public.venthub_returns%rowtype;
  v_yeni public.venthub_returns%rowtype;
begin
  if v_kiraci is null then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if v_neden = '' then
    raise exception 'iade_gecis: neden zorunlu' using errcode = '22023';
  end if;
  if p_id is null or p_beklenen_guncelleme is null or p_hedef is null or not (v_izin ? p_hedef) then
    raise exception 'iade_gecis: gecersiz girdi' using errcode = '22023';
  end if;

  select * into v_eski from public.venthub_returns r where r.id = p_id and r.tenant_id = v_kiraci for update;
  if not found then
    raise exception 'iade bulunamadi' using errcode = 'P0002';
  end if;
  if v_eski.updated_at is distinct from p_beklenen_guncelleme then
    raise exception 'iade baska biri tarafindan degistirildi' using errcode = 'P0409';
  end if;
  if not coalesce((v_izin -> v_eski.status) ? p_hedef, false) then
    raise exception 'iade gecisi yasak: % -> %', v_eski.status, p_hedef using errcode = 'P0422';
  end if;

  update public.venthub_returns r
     set status = p_hedef,
         approved_at = case when p_hedef = 'approved' then coalesce(r.approved_at, now()) else r.approved_at end,
         processed_at = case when p_hedef = 'received' then coalesce(r.processed_at, now()) else r.processed_at end
   where r.id = v_eski.id and r.tenant_id = v_kiraci
  returning * into v_yeni;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values ((select auth.uid()), 'venthub_returns', v_yeni.id::text, 'status_change',
          jsonb_build_object('status', v_eski.status, 'approved_at', v_eski.approved_at, 'processed_at', v_eski.processed_at),
          jsonb_build_object('status', v_yeni.status, 'approved_at', v_yeni.approved_at, 'processed_at', v_yeni.processed_at),
          v_neden, v_kiraci);

  return jsonb_build_object('id', v_yeni.id, 'order_id', v_yeni.order_id, 'status', v_yeni.status,
                            'approved_at', v_yeni.approved_at, 'processed_at', v_yeni.processed_at, 'updated_at', v_yeni.updated_at);
end
$f$;
comment on function public.iade_gecis(uuid, text, text, timestamptz) is
  'ALT-444 D3: iade durumunu yalniz ileri tasir (received->refunded yok, completed_at degismez). Iyimser kilit P0409, gecersiz gecis P0422; denetim satiri ayni islemde.';

revoke all on function public.iade_gecis(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.iade_gecis(uuid, text, text, timestamptz) to authenticated;

commit;
