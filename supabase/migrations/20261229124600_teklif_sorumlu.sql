-- STS-154: teklif sorumlusu (kime atanmış) — tablo + atama işlevi. Okuma ekranı ayrı kodda; atama EYLEMİ (UI/sunucu eylemi) ayrı dilimdir.
-- KAYNAK/CETVEL: docs/standards/migration-safety-standard.md, rls-yetki-karari-standard.md, db-grant-hygiene-standard.md, denetim-izi-standard.md.
--   Kalıp: 20261225150000_panel_siparis_yazma.sql (aktör kapısı, denetim satırı, hata kodları) ve 20261224130000_kullanici_riza.sql (yeni tablo + grant).
-- NEDEN AYRI TABLO: venthub_quotes'a kolon eklenseydi ya da atama o satıra yazılsaydı updated_at hareket ederdi; STS-141 "N gündür bekliyor" saati updated_at'e bağlıdır.
--   Sorumlu ataması teklifin kendisini değiştirmez: bu migration venthub_quotes'a YAZMAZ ve updated_at'e dokunmaz (işlev yalnız satırı kilitler).
-- TABLO venthub_quote_assignments (teklif başına en çok bir sorumlu):
--   quote_id PRIMARY KEY; tenant_id NOT NULL ve DEFAULT'SUZ (kiracı işlevden açıkça yazılır); (tenant_id, quote_id) → venthub_quotes(tenant_id, id)
--   bileşik yabancı anahtar (venthub_quotes_tenant_id_id_uq, 20261223200000): başka kiracının teklifine satır yazılamaz; teklif silinince satır da (CASCADE).
--   user_id → auth.users ON DELETE SET NULL (hesap silinince satır kalır, sorumlu boşalır); atayan → auth.users ON DELETE SET NULL; atandi_at.
-- POLİTİKA ADI: venthub_quote_assignments_select_erp; kapı ALAN düzeyindedir (erp_yetki_alan_k('teklif','gor')): admin, super_admin, sales ve teklif alanında gor olan firma rolü okur.
-- RLS: açık. YALNIZ SELECT politikası, authenticated, kiracı (jwt + canlı profil erp_kiracim) + erp_yetki_alan_k('teklif','gor') (müşteri kolu YOK). authenticated'a yalnız SELECT grant'i; anon hiçbir şey;
--   INSERT/UPDATE/DELETE grant'i YOK: yazma yalnız quote_sorumlu_ata (DEFINER). service_role'den INSERT/UPDATE/DELETE/TRUNCATE alınır ("yazma yalnız RPC" gerçekten böyle olsun; ölçüm: depoda bu tabloyu service_role ile yazan kod yoktur, tablo bu migration'la doğuyor;
--   service_role için gerekirse ayrı migration, denetimli). SELECT service_role'de kalır. RPC service_role'e de KAPALIDIR (revoke from public, anon, service_role): işlev aktör kapısını auth.uid() ile geçer, service_role'de aktör yoktur.
-- İŞLEV public.quote_sorumlu_ata(p_quote uuid, p_user uuid) → jsonb: SECURITY DEFINER, search_path boş, yalnız authenticated; kapı İÇİNDE:
--   ERP yetki sistemi (ALT-276): erp_yetki_alan_k('teklif','degistir'); kiracı erp_kiracim() ile CANLI profilden; kiracı parametresi YOK; oturumsuz/müşteri/yetkisiz rol/paketsiz kiracı 42501.
--   Teklif: kiracıda yoksa P0002 (kilit: FOR NO KEY UPDATE; FOR UPDATE'ten zayıf, FK'nin KEY SHARE'iyle çakışmaz, teklifi değiştirmez).
--   p_user NULL = atamayı kaldırır: user_id DOLU satırı siler ('quote_unassign'). user_id zaten NULL olmuş artık-satır (hesap silindi, ON DELETE SET NULL) 'sorumlu yok' sayılır:
--   değişiklik değildir, satır SİLİNMEZ, 'degisti' false döner (artık-satır yeniden atamada ezilir). p_user dolu ise: aynı kiracıda user_profiles satırı VE personel rolü (super_admin, admin, moderator, warehouse, sales, viewer;
--   müşteri rolü 'user' hariç; apps/site/lib/panel/kullanicilar/gorunum.ts PERSONEL_ROLLERI ile aynı küme) yoksa P0422 (kayıt var/yok ayrımı sızdırılmaz).
--   Aynı kişiye yeniden atama değişiklik değildir: denetim satırı yazılmaz, 'degisti' false döner.
--   Denetim: admin_audit_log; tenant_id AÇIK, table_name 'venthub_quote_assignments', row_pk teklif id, action 'quote_assign' | 'quote_unassign', before/after YALNIZ user_id'ler
--   (e-posta/ad YOK, KVKK), comment sabit metin, cagiran_kaynak NULL (kolon yalnız katalog_yukle'ye ayrılmıştır).
--   Hata kodları: 42501 yetki, P0002 teklif yok, P0422 geçersiz hedef, 22023 geçersiz girdi.
-- BİLİNÇLİ SINIRLAR (kapsam dışı, ayrı kayıt/dilim):
--   (1) Hedefin HESAP DURUMU (pasif, askıda, silinmeye işaretli) denetlenmez; yalnız kiracı + personel rolü aranır.
--   (2) Sorumlu OLMAK yetki vermez: atanan kişinin teklifi görmesi/değiştirmesi kendi ERP rolüne bağlıdır (teklif alanı gor/degistir); atama satırı erişim açmaz.
--   (3) Tek teklif, tek hedef: toplu atama yok; ekran eylemi (çoklu seçim) ayrı dilimdir ve her teklif için bu işlevi çağırır.
--   (4) Hedef user_profiles satırı KİLİTLENMEZ (FOR SHARE yok): atama ile eşzamanlı rol değişimi yarışabilir; sonuç (5)'teki gibi sonradan düşen rol durumuna denk gelir, yetki açığı doğurmaz (2).
--   (5) Hedef rol YALNIZ atama anında doğrulanır. Atanan kişinin rolü sonradan düşerse (ör. personel → müşteri) atama KALIR; ele alınışı atama EYLEMİ diliminde (rol değişiminde atama düşürme ya da uyarı).
--   (6) KVKK anonimleştirme: anonymize_user_personal_data bu tabloyu bilmiyor. Tabloda yalnız UUID vardır (ad/e-posta yok, denetim satırı da yalnız UUID); hesap silinince user_id/atayan SET NULL olur.
--       Anonimleştirmenin bu tabloyu kapsaması gerekip gerekmediği ayrı kayıtta (KVKK) karara bağlanır; bu migration kapsamında DEĞİL.
-- GERİ ALMA: birleşmeden ÖNCE PR'ı kapat. Birleştikten sonra yeni migration: drop function public.quote_sorumlu_ata(uuid, uuid); drop table public.venthub_quote_assignments;
--   (tablo veri tutar: düşürmeden önce ölç). Hazır betik: scripts/db/geri-alma/20261229124600_teklif_sorumlu.geri-al.sql.
-- TİP/TABAN: yeni tablo ve işlev tipe girer (pnpm supabase:gen, ALTYAPI); şema tabanı yenilenir (INV-TABAN-TAZE-1). Elle eklenen tip: src/types/database.types.ts ve apps/site db tipi.
-- ⚠ MIGRATION İÇERİR (kural 13): master'a birleşince prod'a OTOMATİK uygulanır; yalnız Recep onayıyla birleşir. security-reviewer okuması zorunlu.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ─── 1) Tablo ────────────────────────────────────────────────────────────────
create table if not exists public.venthub_quote_assignments (
  quote_id   uuid        not null,
  tenant_id  uuid        not null,
  user_id    uuid        null references auth.users (id) on delete set null,
  atayan     uuid        null references auth.users (id) on delete set null,
  atandi_at  timestamptz not null default now(),
  constraint venthub_quote_assignments_pkey primary key (quote_id),
  constraint venthub_quote_assignments_teklif_fk foreign key (tenant_id, quote_id)
    references public.venthub_quotes (tenant_id, id) on delete cascade
);

comment on table public.venthub_quote_assignments is
  'Teklif sorumlusu: teklif başına en çok bir satır. Teklif satırına (updated_at) dokunmamak için ayrı tablo. İstemci yalnız SELECT (ERP teklif alani gor, kiracı kapılı); yazma yalnız quote_sorumlu_ata (DEFINER). STS-154.';
comment on column public.venthub_quote_assignments.tenant_id is 'Kiracı: DEFAULT YOK; işlev canlı profilden (erp_kiracim) yazar. Bileşik FK teklifin kiracısıyla eşleşmeyi zorlar.';
comment on column public.venthub_quote_assignments.user_id is 'Sorumlu personel (auth.users); hesap silinirse NULL (sorumlu boşalır).';
comment on column public.venthub_quote_assignments.atayan is 'Atamayı yapan personel (auth.uid()); hesap silinirse NULL.';

create index if not exists venthub_quote_assignments_user_idx on public.venthub_quote_assignments (user_id);
-- atayan FK'si: hesap silinirken ON DELETE SET NULL tabloyu taramasın (user_id ile aynı gerekçe).
create index if not exists venthub_quote_assignments_atayan_idx on public.venthub_quote_assignments (atayan);
-- (tenant_id, quote_id) bileşik FK'nin ana tablo tarafı venthub_quotes_tenant_id_id_uq ile karşılanır; çocuk tarafı PK (quote_id) önek değildir:
-- teklif silme CASCADE'i quote_id ile ararken PK indeksini kullanır. Kiracı süzgeci küçük tabloda PK üzerinden yürür.

-- ─── 2) RLS ve yetki ─────────────────────────────────────────────────────────
alter table public.venthub_quote_assignments enable row level security;

revoke all on table public.venthub_quote_assignments from public, anon, authenticated;
grant select on table public.venthub_quote_assignments to authenticated;
revoke insert, update, delete, truncate on table public.venthub_quote_assignments from service_role;

drop policy if exists venthub_quote_assignments_select_erp on public.venthub_quote_assignments;
create policy venthub_quote_assignments_select_erp on public.venthub_quote_assignments
  for select to authenticated
  using (
    tenant_id = (select public.jwt_tenant_id())
    and tenant_id = (select public.erp_kiracim())
    and (select public.erp_yetki_alan_k('teklif', 'gor'))
  );

-- ─── 3) quote_sorumlu_ata ────────────────────────────────────────────────────
create or replace function public.quote_sorumlu_ata(p_quote uuid, p_user uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.erp_kiracim();
  v_aktor  uuid := (select auth.uid());
  v_teklif uuid;
  v_eski   uuid;
begin
  -- Kapı ERP yetki sistemindedir: ALAN düzeyi: 'teklif' alanında 'degistir' (sales ve admin geçer; satis modülünde yalnız iade/lojistik alanı olan firma rolü, warehouse, viewer, moderator, müşteri ve paketsiz kiracı geçmez).
  -- Kiracı JWT'den değil canlı profilden (erp_kiracim); çözülemezse ya da erp_yetki_alan_k NULL/false ise KAPALI.
  if v_aktor is null or v_kiraci is null or not coalesce(public.erp_yetki_alan_k('teklif', 'degistir'), false) then
    raise exception 'yetkisiz' using errcode = '42501';
  end if;
  if p_quote is null then
    raise exception 'quote_sorumlu_ata: teklif zorunlu' using errcode = '22023';
  end if;

  -- Teklif bu kiracıda mı; satırı yalnız kilitler (güncellemez: updated_at hareket etmez).
  select q.id into v_teklif
    from public.venthub_quotes q
   where q.id = p_quote and q.tenant_id = v_kiraci
     for no key update;
  if not found then
    raise exception 'teklif bulunamadi' using errcode = 'P0002';
  end if;

  if p_user is not null and not exists (
    select 1
      from public.user_profiles up
     where up.id = p_user
       and up.tenant_id = v_kiraci
       and up.role in ('super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer')
  ) then
    raise exception 'hedef kullanici bu kiracinin personeli degil' using errcode = 'P0422';
  end if;

  select a.user_id into v_eski
    from public.venthub_quote_assignments a
   where a.quote_id = p_quote and a.tenant_id = v_kiraci;

  -- Değişiklik yok: yazma ve denetim satırı yok (idempotent).
  if v_eski is not distinct from p_user then
    return jsonb_build_object('quote_id', p_quote, 'user_id', p_user, 'degisti', false);
  end if;

  if p_user is null then
    delete from public.venthub_quote_assignments a where a.quote_id = p_quote and a.tenant_id = v_kiraci;
  else
    insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan, atandi_at)
    values (p_quote, v_kiraci, p_user, v_aktor, now())
    on conflict (quote_id) do update
      set user_id = excluded.user_id, atayan = excluded.atayan, atandi_at = excluded.atandi_at
      where public.venthub_quote_assignments.tenant_id = v_kiraci;
  end if;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (v_aktor, 'venthub_quote_assignments', p_quote::text,
          case when p_user is null then 'quote_unassign' else 'quote_assign' end,
          jsonb_build_object('user_id', v_eski), jsonb_build_object('user_id', p_user),
          'teklif sorumlusu', v_kiraci);

  return jsonb_build_object('quote_id', p_quote, 'user_id', p_user, 'degisti', true);
end
$f$;

comment on function public.quote_sorumlu_ata(uuid, uuid) is
  'STS-154: teklifin sorumlusunu atar (p_user dolu) ya da kaldirir (NULL). Kapi icerde: erp_yetki_alan_k(teklif, degistir), kiraci canli profilden, kiracida teklif P0002, hedef personel degilse P0422. venthub_quotes updated_at degismez. Denetim satiri ayni islemde.';

revoke all on function public.quote_sorumlu_ata(uuid, uuid) from public, anon, service_role;
grant execute on function public.quote_sorumlu_ata(uuid, uuid) to authenticated;

commit;
