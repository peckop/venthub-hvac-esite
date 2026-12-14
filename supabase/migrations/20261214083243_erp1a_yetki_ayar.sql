-- ALT-276 ERP-1a — YETKİ VE AYAR KATMANI: rol, modül aboneliği, firma ayarı, kullanıcı tercihi, sayaç, karar yardımcıları
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (plan docs/plans/erp-1-sema-plani-2026-12-14.md §3 ve §8; cetvel docs/standards/migration-safety-standard.md,
-- docs/standards/rls-yetki-karari-standard.md §1.1, §5, §9; kural 11, 12, 13)
-- ═════════════════════════════════════════════════════════════════════════════
-- ERP-1b (cari, proje, yer) bu dosyanın karar yardımcılarına dayanır; önce yalnız yetki ve ayar katmanı iner ve canlıda
-- doğrulanır (§8: iki PR, iki Recep sözü). Bu dosyada cari, proje ve yer YOKTUR.
--
-- NE EKLENİR (yalnız yeni nesne; mevcut hiçbir tablo, görünüm ya da fonksiyon değişmez):
--   Tablolar : erp_sayac, tenant_roles, role_permissions, kullanici_rol, tenant_modules, firma_ayar, kullanici_tercih
--   Fonksiyon: erp_kiracim, erp_yetki_k, erp_eylem_k, erp_yetkilerim  (authenticated çağırır: politikalar ve arayüz)
--              erp_sayac_al                                           (kimseye açık değil; ERP-1b tetikleri çağırır)
--              erp_yetki_ic, erp_alan_modul_mu                        (iç yardımcı; kimseye açık değil)
--   Tohum    : mevcut her kiracı için 8 sistem rolü + 9 modül (muhasebe rolü: Vitrin-ERP hazır rol Muhasebeci (müşavir), OPS 14 Aralık)
--              + firma_ayar 'gorunum' (tenants.styles ve tenants.config'ten SORGUYLA kopyalanır) ve 'genel' (tr, TRY)
--   tenants  : TEK kolon eklenir: abonelik_plani text NULL (OPS-718, oz-036: plan adları henüz karar değil; CHECK ve varsayılan YOK).
--              tenants.styles, tenants.config ve tenants.theme_config'e DOKUNULMAZ: eski site onları okuyor
--              (src/utils/tenantServer.ts:50-51, supabase/functions/_shared/tenant_config.ts). firma_ayar 'gorunum' onların KOPYASIDIR,
--              yerine geçmez; okuma yolu değişene kadar iki kaynak ayrı yaşar.
--              tenants.features (viewer3d vb.) vitrin özellik bayrağıdır, modül aboneliği (tenant_modules) ile karıştırılmaz.
--
-- KARAR KURALLARI (plan §8 düzeltmeleri; her biri gölge betiğinde bir kolla ölçülür: scripts/db/checks/erp1a_yetki.sql):
--   · Kiracı ve rol TABLODAN okunur (user_profiles + kullanici_rol + tenant_roles), token'dan değil. jwt_tenant_id() claim
--     yoksa varsayılan kiracıya düşer; erp_kiracim() düşmez: oturum ya da profil yoksa NULL.
--   · FAIL-CLOSED: oturum yok, profil yok, kiracı NULL, rol çözülemedi, modül pakette yok, eylem bilinmiyor → false.
--     Politikalar `tenant_id = (select public.erp_kiracim())` ile karşılaştırır; NULL = x satırı eler.
--   · PANELSIZ: user_profiles.role = 'user' (site müşterisi) ise ERP'de hiçbir şey görmez. erp_kiracim() bu durumda NULL
--     döner; yani her ERP politikasının ilk koşulu müşteriyi eler. kullanici_rol satırı olsa bile yok sayılır
--     (rol düşse de firma rolü yaşamaz, §8 2.5). Önce bu kontrol yapılır.
--   · Rol çözümü: kullanici_rol satırı varsa O rol (sistem rolü ya da firma rolü olabilir; muhasebe buradan atanır),
--     yoksa user_profiles.role adlı sistem rolü. Atanmış rol çözülemezse profil rolüne DÜŞÜLMEZ (false).
--     Sistem rolü kolu: modül ∈ moduller ve eylem ∈ eylemler. Firma rolü kolu: gor/ekle/degistir/sil role_permissions
--     bayraklarından (alan → modül eşlemesi erp_alan_modul_mu içinde sabit CASE), onayla/maliyet/ayar tenant_roles.eylemler'den,
--     'kullanici' (yalnız super_admin; moduller.js:44) ve 'firma_ayar' (yalnız super_admin ve admin) firma rolüne HİÇ verilmez. Firma rolü bir modülü ancak o modüle eşlenen
--     bir alanda 'gor' izni varsa "açık" sayar (moduller.js modulOf ile aynı).
--   · Tek kaynak DB'dedir; TS'te ikinci matris yok. katalog modülü erp_yetkilerim() sonucundan ÇIKARILIR (§8): katalog
--     yetkisi katalog_yetki_coz'da kalır, M3/M4'te birleşir. (erp_yetki_k('katalog', ...) hesaplanır ama hiçbir ERP politikası
--     katalog'a başvurmaz.)
--   · erp_yetkilerim() modül başına satırlara ek olarak modülsüz (rol düzeyi) eylemleri modul = '*' satırı olarak da döndürür
--     (kullanici, firma_ayar ve diğerleri: arayüzün "Kullanıcılar ve roller" ve firma ayarı kararı için).
--   · 9. eylem 'firma_ayar' (OPS kararı, 14 Aralık): firma_ayar'ın bildirim, gorunum ve genel alanlarını (para birimi, varsayılan dil,
--     logo, renk, bildirim ayarı) YAZMA yetkisi. Mevcut 8 eylemden hiçbiri bu işe özgü değildir: 'ayar' warehouse'ta da var (stok ayarı için),
--     onayla/sil/maliyet başka anlam taşır ve firma rollerine verilebilir. Bu yüzden yeni eylem: tohumda YALNIZ super_admin ve admin'e
--     verilir; firma rolüne hiç verilmez (tenant_roles_firma_ck ve erp_yetki_ic firma kolu, 'kullanici' gibi). Depo stok alanını kendi
--     'ayar' eylemiyle yazmaya devam eder; bildirim/gorunum/genel'i YAZAMAZ. Okuma değişmez (bildirim: gor; gorunum ve genel: panel kapısı).
--   · Politikalarda satır argümanı yok: `(select public.fn(...))` initplan kalıbı (emsal 20261103180000_alt146_dsr_insert_initplan.sql).
--   · Yardımcılar SECURITY DEFINER, sahibi postgres, `set search_path = ''`, tam nitelikli adlar. Çağıranı kapalı fonksiyonda
--     `revoke all ... from public, anon, authenticated` (yeni fonksiyona varsayılan ACL anon dahil EXECUTE verir; emsal
--     20261208120000_katalog_yukle_m2.sql:959-970).
--   · Yardımcılar okudukları tabloların sahibi olarak RLS'siz okur (FORCE RLS yok): politika → fonksiyon → aynı tablo
--     özyinelemesi (54001) doğmaz. Gölge betiğinde ölçülür.
--
-- TASARIM (emsal 20261208090000_katalog_tablolari_m1.sql):
--   · tenant_id uuid NOT NULL, DEFAULT YOK, tenants(id) FK; id'li tablolarda unique (tenant_id, id) ve çocuklarda BİLEŞİK FK
--     (kiracılar arası bağ yapı gereği imkânsız). RLS açık; `revoke all ... from public, anon, authenticated`; authenticated'a
--     yalnız gereken grant (yazılan kolonlar için KOLON grant'i); anon'a hiçbir şey.
--   · CHECK ve FK'ler CREATE TABLE İÇİNDE (INV-MIGRATION-3; M1 ile aynı kalıp): tablolar bu işlemde yaratılıyor ve boş;
--     NOT VALID + VALIDATE ayrımının kilit kazancı yoktur. squawk yerelde kurulu değil: ilk sinyal CI'dır.
--   · Yönetim yazımı (rol, modül, kullanıcı-rol ataması) için istemci grant'i YOKTUR; yönetim RPC'leri Dalga 4'tür.
--     Tohum ve ileride o RPC'ler tabloya sahip rolle yazar.
--   · Sıra: önce fonksiyonlar, sonra tablolar ve politikalar. CREATE POLICY başvurduğu fonksiyonun o anda var olmasını ister;
--     fonksiyon gövdeleri ise tablolara çağrı anında başvurur (plpgsql) ya da yalnız var olan user_profiles'a (sql).
--   · erp_sayac: yalnız SECURITY DEFINER yazar (ALT-173): hiçbir istemci grant'i, RLS açık, restrictive yasak politikası.
--     Sayaç satırı işlem sonuna kadar kilitli kalır (aynı kiracı ve tür için eş zamanlı iki ekleme sıraya girer); bu, boşluksuz
--     ve tekil kod üretiminin bedelidir. ERP-3 belge sayacından bağımsızdır.
--
-- DOKUNULMAYAN: user_profiles ve user_profiles_role_check (7 rol kalır), giriş kancası, rbac.ts, rol tetiği.
--
-- DAVRANIŞ KANITI: scripts/db/checks/erp1a_yetki.sql gölge betiği (K1-K11). CI'da postgres:16 hattı (siparis-tetik-pg.yml) onu
-- src/__tests__/conformance/erp1a-yetki-pg.test.ts ile koşar: taban + önsöz + bu dosya + betik, "IHLAL 0", ikinci uygulama.
-- Dosyanın sonundaki do $guard$ bloğu da uygulama anında ACL, tohum sayıları ve RLS durumunu denetler. Canlı doğrulama sorguları
-- ve merge ÖNCESİ salt-okuma ölçüm sorgusu dosyanın sonundadır.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (elle, tek işlem; yalnız tablolar henüz iş verisi taşımıyorken veri kaybı yoktur)
-- ═════════════════════════════════════════════════════════════════════════════
-- ERP-1b inmişse ÖNCE o geri alınır (cari/proje politikaları bu fonksiyonlara bağlıdır). Sonra:
--   drop table if exists public.kullanici_tercih, public.firma_ayar, public.kullanici_rol, public.role_permissions,
--     public.tenant_modules, public.tenant_roles, public.erp_sayac;
--   drop function if exists public.erp_yetkilerim();
--   drop function if exists public.erp_eylem_k(text);
--   drop function if exists public.erp_yetki_k(text, text);
--   drop function if exists public.erp_yetki_ic(text, text);
--   drop function if exists public.erp_alan_modul_mu(text, text);
--   drop function if exists public.erp_sayac_al(uuid, text);
--   drop function if exists public.erp_kiracim();
--   alter table public.tenants drop column if exists abonelik_plani;
-- (tek işlemde, yalnız bu dosyanın yarattığı nesneler; CASCADE yok; tablolar önce düşer çünkü politikalar fonksiyonlara bağlıdır).
-- Kiracı verisi girildiyse (firma ayarı, rol ataması, tercih) drop o veriyi siler: önce döküm alınır. Mevcut hiçbir tablo ve
-- fonksiyon bu dosyayla değişmediğinden başka geri alma adımı yoktur.

-- ⭐ZAMAN AŞIMLARI (INV-MIGRATION-3): yeni tablolar tenants ve user_profiles'a FK veriyor (SHARE ROW EXCLUSIVE); kilit beklerse
-- migration hızlı başarısız olsun, vitrin ve giriş durmasın.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ═════════════════════════════════════════════════════════════════════════════
-- 1) KARAR YARDIMCILARI
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── erp_kiracim: çağıranın ERP kiracısı ───────────────────────────────────
-- Oturum yok, profil yok ya da PANELSIZ (user_profiles.role = 'user') ise NULL. jwt_tenant_id()'den farkı: varsayılan kiracıya düşmez.
create or replace function public.erp_kiracim()
returns uuid
language sql
stable
security definer
set search_path = ''
as $f$
  select up.tenant_id
    from public.user_profiles up
   where up.id = (select auth.uid())
     and up.role::text <> 'user'
$f$;
comment on function public.erp_kiracim() is
  'Çağıranın ERP kiracısı: user_profiles.tenant_id; oturum, profil yoksa ya da rol user (panelsiz) ise NULL. jwt_tenant_id() gibi varsayılan kiracıya DÜŞMEZ. ALT-276 ERP-1a.';
revoke all on function public.erp_kiracim() from public, anon, authenticated;
grant execute on function public.erp_kiracim() to authenticated;

-- ─── erp_alan_modul_mu: alan → modül eşlemesi (moduller.js ALAN_MODUL) ─────
create or replace function public.erp_alan_modul_mu(p_alan text, p_modul text)
returns boolean
language sql
immutable
set search_path = ''
as $f$
  select coalesce(
    case p_alan
      when 'siparis' then p_modul in ('satis', 'cari')
      when 'lojistik' then p_modul in ('satis', 'stok')
      when 'iade' then p_modul in ('servis', 'satis')
      when 'servis' then p_modul in ('servis', 'cari')
      when 'teklif' then p_modul in ('satis', 'cari')
      when 'kupon' then p_modul = 'magaza'
      when 'urun' then p_modul = 'katalog'
      when 'kategori' then p_modul = 'katalog'
      when 'stok' then p_modul = 'stok'
      when 'stok-ayar' then p_modul = 'stok'
      when 'fiyat' then p_modul = 'katalog'
      when 'satinalma' then p_modul = 'satinalma'
      when 'fatura' then p_modul = 'muhasebe'
      when 'site-ayar' then p_modul = 'magaza'
      else false
    end,
    false)
$f$;
comment on function public.erp_alan_modul_mu(text, text) is
  'İç yardımcı: firma rolü alanının modüle eşlenip eşlenmediği (moduller.js ALAN_MODUL, 14 alan). Bilinmeyen alan ya da NULL modül = false. ALT-276 ERP-1a.';
revoke all on function public.erp_alan_modul_mu(text, text) from public, anon, authenticated, service_role;

-- ─── erp_yetki_ic: tek karar noktası (iç; istemciye açık değil) ───────────
-- p_modul NULL = modülsüz (rol düzeyi) eylem; YALNIZ erp_eylem_k ve erp_yetkilerim NULL verir. Dış kapı erp_yetki_k NULL modülü reddeder.
create or replace function public.erp_yetki_ic(p_modul text, p_eylem text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $f$
declare
  v_uid uuid := auth.uid();
  v_kiraci uuid;
  v_profil_rol text;
  v_atanan uuid;
  v_rol_id uuid;
  v_sistem boolean;
  v_moduller text[];
  v_eylemler text[];
begin
  if v_uid is null or p_eylem is null then
    return false;
  end if;

  select up.tenant_id, up.role::text
    into v_kiraci, v_profil_rol
    from public.user_profiles up
   where up.id = v_uid;

  -- Profil yok, kiracı NULL ya da PANELSIZ (site müşterisi): kullanici_rol satırı olsa bile hiçbir şey vermez.
  if v_kiraci is null or v_profil_rol is null or v_profil_rol = 'user' then
    return false;
  end if;

  -- Paket kapısı: modül kiracının aboneliğinde değilse kapalı.
  if p_modul is not null and not exists (
    select 1 from public.tenant_modules tm
     where tm.tenant_id = v_kiraci and tm.modul = p_modul
  ) then
    return false;
  end if;

  -- Rol çözümü: atanmış rol varsa o (sistem ya da firma), yoksa profil rolü adlı sistem rolü.
  select kr.rol_id into v_atanan
    from public.kullanici_rol kr
   where kr.tenant_id = v_kiraci and kr.kullanici_id = v_uid;

  if v_atanan is not null then
    select tr.id, tr.sistem, tr.moduller, tr.eylemler
      into v_rol_id, v_sistem, v_moduller, v_eylemler
      from public.tenant_roles tr
     where tr.tenant_id = v_kiraci and tr.id = v_atanan;
  else
    select tr.id, tr.sistem, tr.moduller, tr.eylemler
      into v_rol_id, v_sistem, v_moduller, v_eylemler
      from public.tenant_roles tr
     where tr.tenant_id = v_kiraci and tr.sistem and tr.kod = v_profil_rol;
  end if;

  -- Rol çözülemedi: kapalı (atanan rol bulunamadıysa profil rolüne düşülmez).
  if v_rol_id is null then
    return false;
  end if;

  -- Sistem rolü: modül ∈ moduller ve eylem ∈ eylemler.
  if v_sistem then
    return coalesce((p_modul is null or p_modul = any (v_moduller)) and p_eylem = any (v_eylemler), false);
  end if;

  -- Firma rolü. 'kullanici' ve 'firma_ayar' firma rolüne hiç verilmez (yalnız sistem rollerinde).
  if p_eylem in ('kullanici', 'firma_ayar') then
    return false;
  end if;

  if p_eylem in ('gor', 'ekle', 'degistir', 'sil') then
    return exists (
      select 1
        from public.role_permissions rp
       where rp.tenant_id = v_kiraci
         and rp.rol_id = v_rol_id
         and (case p_eylem when 'gor' then rp.g when 'ekle' then rp.e when 'degistir' then rp.d else rp.s end)
         and (p_modul is null or public.erp_alan_modul_mu(rp.alan, p_modul))
    );
  end if;

  -- onayla / maliyet / ayar: rolün eylem listesinden; modül, rolün görebildiği bir alanla açık olmalı.
  if p_eylem not in ('onayla', 'maliyet', 'ayar') or not coalesce(p_eylem = any (v_eylemler), false) then
    return false;
  end if;

  return p_modul is null or exists (
    select 1
      from public.role_permissions rp
     where rp.tenant_id = v_kiraci
       and rp.rol_id = v_rol_id
       and rp.g
       and public.erp_alan_modul_mu(rp.alan, p_modul)
  );
end
$f$;
comment on function public.erp_yetki_ic(text, text) is
  'İç tek karar noktası (kimseye açık değil): erp_yetki_k ve erp_eylem_k bunu çağırır. FAIL-CLOSED; panelsiz (user) false; kullanici_rol sistem ya da firma rolünü gösterebilir. ALT-276 ERP-1a.';
revoke all on function public.erp_yetki_ic(text, text) from public, anon, authenticated, service_role;

-- ─── erp_yetki_k: modül + eylem kararı (politikalar çağırır) ──────────────
create or replace function public.erp_yetki_k(p_modul text, p_eylem text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $f$
  select coalesce(
    p_modul = any (array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog'])
    and public.erp_yetki_ic(p_modul, p_eylem),
    false)
$f$;
comment on function public.erp_yetki_k(text, text) is
  'Çağıran için modül + eylem kararı (satır argümanı yok; politikalarda (select public.erp_yetki_k(...)) initplan kalıbıyla). Bilinmeyen/NULL modül, oturum yok, panelsiz, paket dışı = false. ALT-276 ERP-1a.';
revoke all on function public.erp_yetki_k(text, text) from public, anon, authenticated;
grant execute on function public.erp_yetki_k(text, text) to authenticated;

-- ─── erp_eylem_k: modülsüz eylem kararı (kullanici, ayar, ...) ────────────
create or replace function public.erp_eylem_k(p_eylem text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $f$
  select coalesce(public.erp_yetki_ic(null::text, p_eylem), false)
$f$;
comment on function public.erp_eylem_k(text) is
  'Çağıran için modülsüz (rol düzeyi) eylem kararı: kullanici, ayar, gor vb. Paket kapısı uygulanmaz. FAIL-CLOSED. ALT-276 ERP-1a.';
revoke all on function public.erp_eylem_k(text) from public, anon, authenticated;
grant execute on function public.erp_eylem_k(text) to authenticated;

-- ─── erp_yetkilerim: arayüzün tek izin kaynağı ────────────────────────────
-- katalog modülü çıkarılır (§8). modul = '*' satırları modülsüz (rol düzeyi) eylemlerdir.
create or replace function public.erp_yetkilerim()
returns table (modul text, eylem text)
language sql
stable
security definer
set search_path = ''
as $f$
  select m.modul, e.eylem
    from unnest(array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza']) as m(modul)
   cross join unnest(array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']) as e(eylem)
   where public.erp_yetki_ic(m.modul, e.eylem)
  union all
  select '*'::text, e2.eylem
    from unnest(array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']) as e2(eylem)
   where public.erp_yetki_ic(null::text, e2.eylem)
$f$;
comment on function public.erp_yetkilerim() is
  'Çağıranın izin kümesi (modul, eylem): arayüzün tek izin kaynağı, TS''te ikinci matris yok. katalog modülü çıkarılır; modul = ''*'' satırı modülsüz eylemdir. ALT-276 ERP-1a.';
revoke all on function public.erp_yetkilerim() from public, anon, authenticated;
grant execute on function public.erp_yetkilerim() to authenticated;

-- ─── erp_sayac_al: kayıt kodu sayacı (kimseye açık değil) ─────────────────
-- ERP-1b kod tetikleri çağırır. Eş zamanlı çağrılar satır kilidinde sıraya girer; her çağrı bir sonraki tekil sayıyı alır.
create or replace function public.erp_sayac_al(p_tenant_id uuid, p_tur text)
returns integer
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_son integer;
begin
  if p_tenant_id is null or p_tur is null then
    raise exception 'erp_sayac_al: kiraci ve tur zorunlu' using errcode = '22004';
  end if;
  insert into public.erp_sayac as s (tenant_id, tur, son)
  values (p_tenant_id, p_tur, 1)
  on conflict (tenant_id, tur) do update set son = s.son + 1
  returning s.son into v_son;
  return v_son;
end
$f$;
comment on function public.erp_sayac_al(uuid, text) is
  'Kiracı + tür için bir sonraki kayıt sayısını verir (cari, proje, yer). Yalnız kod tetikleri çağırır: hiçbir istemci rolüne EXECUTE yok. Satır kilidi işlem sonuna kadar sürer. ALT-276 ERP-1a.';
revoke all on function public.erp_sayac_al(uuid, text) from public, anon, authenticated, service_role;

-- ═════════════════════════════════════════════════════════════════════════════
-- 2) TABLOLAR, POLİTİKALAR, TETİKLER
-- ═════════════════════════════════════════════════════════════════════════════

-- (tenants.abonelik_plani kolonu bu bölümde DEĞİL, işlemin SONUNDA eklenir: ALTER TABLE tenants ACCESS EXCLUSIVE kilidi alır ve
-- işlem sonuna kadar tutar; kilit penceresi kısa kalsın diye commit'ten hemen önce.)

-- ─── erp_sayac ─────────────────────────────────────────────────────────────
create table if not exists public.erp_sayac (
  tenant_id uuid not null,
  tur text not null,
  son integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint erp_sayac_pkey primary key (tenant_id, tur),
  constraint erp_sayac_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint erp_sayac_tur_ck check (tur in ('cari', 'proje', 'yer')),
  constraint erp_sayac_son_ck check (son >= 0)
);
comment on table public.erp_sayac is 'Kayıt kodu sayacı (cari C, proje P, yer Y; kiracı başına). Yalnız erp_sayac_al (SECURITY DEFINER) yazar; istemci grant''i yok, restrictive yasak politikası var (ALT-173). ERP-3 belge sayacından bağımsız. ALT-276 ERP-1a.';
alter table public.erp_sayac enable row level security;
revoke all on table public.erp_sayac from public, anon, authenticated;
drop policy if exists erp_sayac_istemci_yasak on public.erp_sayac;
create policy erp_sayac_istemci_yasak on public.erp_sayac
  as restrictive for all to anon, authenticated
  using (false) with check (false);
drop trigger if exists erp_sayac_updated_at_tg on public.erp_sayac;
create trigger erp_sayac_updated_at_tg before update on public.erp_sayac
  for each row execute function public.set_updated_at();

-- ─── tenant_roles ──────────────────────────────────────────────────────────
-- kod: sistem rolünde canlı rol adı (user_profiles_role_check ile aynı 7 ad) + muhasebe; firma rolünde firmanın seçtiği slug.
-- ad: görünen ad (arayüz sözlükten çevirir; sistem rollerinde kaynakta ayrı bir ad yok, kod yazılır).
-- moduller: yalnız sistem rolü (moduller.js ROLLER); eylemler: moduller.js YETKI (8 eylem) + firma_ayar (OPS kararı, 14 Aralık).
create table if not exists public.tenant_roles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  ad text not null,
  sistem boolean not null default false,
  moduller text[] not null default '{}',
  eylemler text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_roles_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint tenant_roles_tenant_id_uq unique (tenant_id, id),
  constraint tenant_roles_tenant_id_sistem_uq unique (tenant_id, id, sistem),
  constraint tenant_roles_kod_uq unique (tenant_id, kod),
  constraint tenant_roles_kod_ck check (kod ~ '^[a-z][a-z0-9_]*$' and char_length(kod) <= 40),
  constraint tenant_roles_ad_ck check (btrim(ad) <> '' and char_length(ad) <= 80),
  -- Sistem rolü kümesi 8 değer: canlı 7 rol + muhasebe (OPS kararı 14 Aralık). Çift yönlü: firma rolü bu adlardan birini alamaz.
  constraint tenant_roles_sistem_kod_ck check (
    sistem = (kod = any (array['super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer', 'user', 'muhasebe']))
  ),
  constraint tenant_roles_moduller_ck check (
    moduller <@ array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']
  ),
  constraint tenant_roles_eylemler_ck check (
    eylemler <@ array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']
  ),
  -- Firma rolü: modülü role_permissions alanlarından türer (moduller boş); 'kullanici' (yalnız super_admin) ve 'firma_ayar' (yalnız
  -- super_admin ve admin) eylemleri hiç verilmez.
  constraint tenant_roles_firma_ck check (
    sistem or (cardinality(moduller) = 0 and not ('kullanici' = any (eylemler)) and not ('firma_ayar' = any (eylemler)))
  )
);
comment on table public.tenant_roles is 'Kiracı rolleri: 8 sistem rolü (7 canlı rol + muhasebe; moduller/eylemler moduller.js ROLLER ve YETKI + firma_ayar eylemi) ve firma rolleri. Yazma grant''i yok (yönetim RPC''leri Dalga 4). ALT-276 ERP-1a.';
alter table public.tenant_roles enable row level security;
revoke all on table public.tenant_roles from public, anon, authenticated;
grant select on table public.tenant_roles to authenticated;
drop policy if exists tenant_roles_okuma on public.tenant_roles;
create policy tenant_roles_okuma on public.tenant_roles
  for select to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_eylem_k('kullanici')));
drop trigger if exists tenant_roles_updated_at_tg on public.tenant_roles;
create trigger tenant_roles_updated_at_tg before update on public.tenant_roles
  for each row execute function public.set_updated_at();

-- ─── role_permissions ──────────────────────────────────────────────────────
-- Yalnız FİRMA rolleri için (moduller.js: firma rolü bölüm başına izin). g/e/d/s = görür/ekler/değiştirir/siler (izinN).
-- rol_sistem = false sabittir ve bileşik FK'ye girer: sistem rolüne izin satırı bağlamak yapı gereği imkânsız.
create table if not exists public.role_permissions (
  tenant_id uuid not null,
  rol_id uuid not null,
  rol_sistem boolean not null default false,
  alan text not null,
  g boolean not null default false,
  e boolean not null default false,
  d boolean not null default false,
  s boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint role_permissions_pkey primary key (tenant_id, rol_id, alan),
  constraint role_permissions_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint role_permissions_rol_fk foreign key (tenant_id, rol_id, rol_sistem) references public.tenant_roles (tenant_id, id, sistem),
  constraint role_permissions_firma_ck check (rol_sistem = false),
  constraint role_permissions_alan_ck check (alan in (
    'siparis', 'lojistik', 'iade', 'servis', 'teklif', 'kupon', 'urun', 'kategori',
    'stok', 'stok-ayar', 'fiyat', 'satinalma', 'fatura', 'site-ayar'
  ))
);
comment on table public.role_permissions is 'Firma rolünün alan başına izni (14 alan, moduller.js ALAN_MODUL; g/e/d/s = görür/ekler/değiştirir/siler). Sistem rolüne bağlanamaz. Yazma grant''i yok. ALT-276 ERP-1a.';
alter table public.role_permissions enable row level security;
revoke all on table public.role_permissions from public, anon, authenticated;
grant select on table public.role_permissions to authenticated;
drop policy if exists role_permissions_okuma on public.role_permissions;
create policy role_permissions_okuma on public.role_permissions
  for select to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_eylem_k('kullanici')));
drop trigger if exists role_permissions_updated_at_tg on public.role_permissions;
create trigger role_permissions_updated_at_tg before update on public.role_permissions
  for each row execute function public.set_updated_at();

-- ─── kullanici_rol ─────────────────────────────────────────────────────────
-- Satır yoksa rol = user_profiles.role adlı sistem rolü; varsa atanan rol (sistem rolü ya da firma rolü). user_profiles'a dokunulmaz.
create table if not exists public.kullanici_rol (
  tenant_id uuid not null,
  kullanici_id uuid not null,
  rol_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kullanici_rol_pkey primary key (tenant_id, kullanici_id),
  constraint kullanici_rol_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint kullanici_rol_kullanici_fk foreign key (kullanici_id) references public.user_profiles (id) on delete cascade,
  constraint kullanici_rol_rol_fk foreign key (tenant_id, rol_id) references public.tenant_roles (tenant_id, id)
);
comment on table public.kullanici_rol is 'Kullanıcıya atanan rol (sistem rolü, ör. muhasebe, ya da firma rolü). Satır yoksa user_profiles.role. user_profiles.role = ''user'' ise yok sayılır. Yazma grant''i yok. ALT-276 ERP-1a.';
create index if not exists kullanici_rol_rol_idx on public.kullanici_rol (tenant_id, rol_id);
create index if not exists kullanici_rol_kullanici_idx on public.kullanici_rol (kullanici_id);
alter table public.kullanici_rol enable row level security;
revoke all on table public.kullanici_rol from public, anon, authenticated;
grant select on table public.kullanici_rol to authenticated;
drop policy if exists kullanici_rol_okuma on public.kullanici_rol;
create policy kullanici_rol_okuma on public.kullanici_rol
  for select to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and (kullanici_id = (select auth.uid()) or (select public.erp_eylem_k('kullanici')))
  );
drop trigger if exists kullanici_rol_updated_at_tg on public.kullanici_rol;
create trigger kullanici_rol_updated_at_tg before update on public.kullanici_rol
  for each row execute function public.set_updated_at();

-- ─── tenant_modules ────────────────────────────────────────────────────────
-- Abonelik: satır varsa modül pakette (moduller.js vh-erisim.abonelik). 'mh' modül değildir (ayarla açılır).
create table if not exists public.tenant_modules (
  tenant_id uuid not null,
  modul text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_modules_pkey primary key (tenant_id, modul),
  constraint tenant_modules_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint tenant_modules_modul_ck check (modul in ('satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog'))
);
comment on table public.tenant_modules is 'Kiracının abone olduğu modüller (9 modül). Satır yoksa modül paket dışıdır ve erp_yetki_k false döner. Yazma grant''i yok. ALT-276 ERP-1a.';
alter table public.tenant_modules enable row level security;
revoke all on table public.tenant_modules from public, anon, authenticated;
grant select on table public.tenant_modules to authenticated;
drop policy if exists tenant_modules_okuma on public.tenant_modules;
create policy tenant_modules_okuma on public.tenant_modules
  for select to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_eylem_k('kullanici')));
drop trigger if exists tenant_modules_updated_at_tg on public.tenant_modules;
create trigger tenant_modules_updated_at_tg before update on public.tenant_modules
  for each row execute function public.set_updated_at();

-- ─── firma_ayar ────────────────────────────────────────────────────────────
-- alan başına tek jsonb (prototip vh-ayar-* anahtarları). Plan §3: tenants.config değil; kolon grant'i ve alan bazlı yetki
-- tenants.config tek JSON'unda verilemez.
create table if not exists public.firma_ayar (
  tenant_id uuid not null,
  alan text not null,
  deger jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint firma_ayar_pkey primary key (tenant_id, alan),
  constraint firma_ayar_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint firma_ayar_alan_ck check (alan in ('cari', 'donem', 'teklif', 'stok', 'bildirim', 'gorunum', 'genel')),
  constraint firma_ayar_deger_ck check (jsonb_typeof(deger) = 'object' and octet_length(deger::text) <= 65536)
);
comment on table public.firma_ayar is 'Firma ayarı: alan başına bir jsonb nesnesi (cari, donem, teklif, stok, bildirim, gorunum, genel). Okuma panel kapısı + ilgili modülde gor (bildirim: gor eylemi; gorunum ve genel: yalnız panel kapısı); yazma cari, teklif, stok ve donem için ilgili modülde ayar; bildirim, gorunum ve genel için modülsüz firma_ayar eylemi (yalnız super_admin ve admin). gorunum ve genel anahtarları firma_ayar_deger_bicim_ck ile sınırlı. ALT-276 ERP-1a.';

-- gorunum ve genel biçim kısıtı (OPS-718): yalnız tanımlı anahtarlar, değerler kümede. Alt sorgu CHECK'te yazılamaz; anahtar kümesi
-- `deger - array[...] = '{}'` ile (fazla anahtar kalırsa red), değer kontrolü anahtar varsa ve JSON dizgesiyse yapılır (JSON null ve sayı reddedilir).
-- gorunum değerleri: yalnız uzunluklu dizge. tema kümesi ve renk/logo biçimi için verilmiş bir karar yok ve canlı değerlerin biçimi
-- ölçülmedi (Supabase MCP bu oturumda bağlı değildi); bu yüzden daha sıkı kısıt (hex deseni, https öneki) KONMADI: sıkılaştırma ayrı iştir.
-- genel: varsayilan_dil tr|en, para_birimi TRY|USD|EUR.
-- Kalıp (squawk, INV-MIGRATION-3; emsal 20261212040000_erp0_iletisim_formu_siniri.sql): ekleme DO bloğunda NOT VALID, VALIDATE bloğun
-- DIŞINDA ve tohumdan SONRA (aşağıda bölüm 3). Dürüst yorum: aynı işlemde NOT VALID kilit kazancı sağlamaz (tablo bu işlemde yaratıldı, boş).
do $f$
begin
  if not exists (select 1 from pg_constraint where conname = 'firma_ayar_deger_bicim_ck' and conrelid = 'public.firma_ayar'::regclass) then
    alter table public.firma_ayar
      add constraint firma_ayar_deger_bicim_ck check (
        case alan
          when 'gorunum' then
            (deger - array['tema', 'logo_yolu', 'birincil_renk', 'ikincil_renk']) = '{}'::jsonb
            and (not (deger ? 'tema') or (jsonb_typeof(deger -> 'tema') = 'string' and char_length(deger ->> 'tema') between 1 and 64))
            and (not (deger ? 'logo_yolu') or (jsonb_typeof(deger -> 'logo_yolu') = 'string' and char_length(deger ->> 'logo_yolu') between 1 and 1000))
            and (not (deger ? 'birincil_renk') or (jsonb_typeof(deger -> 'birincil_renk') = 'string' and char_length(deger ->> 'birincil_renk') between 1 and 64))
            and (not (deger ? 'ikincil_renk') or (jsonb_typeof(deger -> 'ikincil_renk') = 'string' and char_length(deger ->> 'ikincil_renk') between 1 and 64))
          when 'genel' then
            (deger - array['varsayilan_dil', 'para_birimi']) = '{}'::jsonb
            and (not (deger ? 'varsayilan_dil') or (jsonb_typeof(deger -> 'varsayilan_dil') = 'string' and (deger ->> 'varsayilan_dil') in ('tr', 'en')))
            and (not (deger ? 'para_birimi') or (jsonb_typeof(deger -> 'para_birimi') = 'string' and (deger ->> 'para_birimi') in ('TRY', 'USD', 'EUR')))
          else true
        end
      ) not valid;
  end if;
end
$f$;
alter table public.firma_ayar enable row level security;
revoke all on table public.firma_ayar from public, anon, authenticated;
grant select on table public.firma_ayar to authenticated;
grant insert (tenant_id, alan, deger) on table public.firma_ayar to authenticated;
grant update (deger) on table public.firma_ayar to authenticated;
drop policy if exists firma_ayar_okuma on public.firma_ayar;
create policy firma_ayar_okuma on public.firma_ayar
  for select to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'gor'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'gor'))
      when 'stok' then (select public.erp_yetki_k('stok', 'gor'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'gor'))
      when 'bildirim' then (select public.erp_eylem_k('gor'))
      -- gorunum ve genel (OPS-718): okuma yalnız panel kapısıdır (erp_kiracim() panelsiz/oturumsuz için NULL döner, yukarıdaki eşitlik düşer).
      when 'gorunum' then true
      when 'genel' then true
      else false
    end
  );
drop policy if exists firma_ayar_ekle on public.firma_ayar;
create policy firma_ayar_ekle on public.firma_ayar
  for insert to authenticated
  with check (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'ayar'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'ayar'))
      when 'stok' then (select public.erp_yetki_k('stok', 'ayar'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'ayar'))
      when 'bildirim' then (select public.erp_eylem_k('firma_ayar'))
      when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))
      when 'genel' then (select public.erp_eylem_k('firma_ayar'))
      else false
    end
  );
drop policy if exists firma_ayar_degistir on public.firma_ayar;
create policy firma_ayar_degistir on public.firma_ayar
  for update to authenticated
  using (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'ayar'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'ayar'))
      when 'stok' then (select public.erp_yetki_k('stok', 'ayar'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'ayar'))
      when 'bildirim' then (select public.erp_eylem_k('firma_ayar'))
      when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))
      when 'genel' then (select public.erp_eylem_k('firma_ayar'))
      else false
    end
  )
  with check (
    tenant_id = (select public.erp_kiracim())
    and case alan
      when 'cari' then (select public.erp_yetki_k('cari', 'ayar'))
      when 'teklif' then (select public.erp_yetki_k('satis', 'ayar'))
      when 'stok' then (select public.erp_yetki_k('stok', 'ayar'))
      when 'donem' then (select public.erp_yetki_k('muhasebe', 'ayar'))
      when 'bildirim' then (select public.erp_eylem_k('firma_ayar'))
      when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))
      when 'genel' then (select public.erp_eylem_k('firma_ayar'))
      else false
    end
  );
drop trigger if exists firma_ayar_updated_at_tg on public.firma_ayar;
create trigger firma_ayar_updated_at_tg before update on public.firma_ayar
  for each row execute function public.set_updated_at();

-- ─── kullanici_tercih ──────────────────────────────────────────────────────
-- Prototipte kaynak YOK (alan uydurulmaz): yalnız anahtar/değer kabı. Satır sahibi okur ve yazar; panelsiz kullanıcı (müşteri) erişemez.
create table if not exists public.kullanici_tercih (
  tenant_id uuid not null,
  kullanici_id uuid not null,
  anahtar text not null,
  deger jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kullanici_tercih_pkey primary key (tenant_id, kullanici_id, anahtar),
  constraint kullanici_tercih_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint kullanici_tercih_kullanici_fk foreign key (kullanici_id) references public.user_profiles (id) on delete cascade,
  constraint kullanici_tercih_anahtar_ck check (char_length(anahtar) between 1 and 80),
  constraint kullanici_tercih_deger_ck check (octet_length(deger::text) <= 16384)
);
comment on table public.kullanici_tercih is 'Kullanıcı tercihi: anahtar/değer kabı (alanlar prototipte yok, uydurulmaz). Yalnız satır sahibi (panel kullanıcısı) okur ve yazar. KVKK: kullanıcı silinince satırlar düşer; anonymize_user_personal_data ERP-1b''de kapsar. ALT-276 ERP-1a.';
create index if not exists kullanici_tercih_kullanici_idx on public.kullanici_tercih (kullanici_id);
alter table public.kullanici_tercih enable row level security;
revoke all on table public.kullanici_tercih from public, anon, authenticated;
grant select on table public.kullanici_tercih to authenticated;
grant insert (tenant_id, kullanici_id, anahtar, deger) on table public.kullanici_tercih to authenticated;
grant update (deger) on table public.kullanici_tercih to authenticated;
grant delete on table public.kullanici_tercih to authenticated;
drop policy if exists kullanici_tercih_sahibi on public.kullanici_tercih;
create policy kullanici_tercih_sahibi on public.kullanici_tercih
  for all to authenticated
  using (tenant_id = (select public.erp_kiracim()) and kullanici_id = (select auth.uid()))
  with check (tenant_id = (select public.erp_kiracim()) and kullanici_id = (select auth.uid()));
drop trigger if exists kullanici_tercih_updated_at_tg on public.kullanici_tercih;
create trigger kullanici_tercih_updated_at_tg before update on public.kullanici_tercih
  for each row execute function public.set_updated_at();

-- ═════════════════════════════════════════════════════════════════════════════
-- 3) TOHUM (mevcut her kiracı için; idempotent: ON CONFLICT DO NOTHING). Yeni kiracı açılışı tohumu Faz 2 park (REC-88): yazılmaz.
-- ═════════════════════════════════════════════════════════════════════════════
-- Modüller: moduller.js SIRA (mh modül değil, ayarla açılır). Abonelik kaydı yoksa tüm modüller açık (vh-erisim.abonelik, :55).
insert into public.tenant_modules (tenant_id, modul)
select t.id, m.modul
  from public.tenants t
 cross join (values ('satis'), ('cari'), ('stok'), ('satinalma'), ('servis'), ('uretim'), ('muhasebe'), ('magaza'), ('katalog')) as m(modul)
on conflict (tenant_id, modul) do nothing;

-- Sistem rolleri: moduller = moduller.js:39 ROLLER, eylemler = moduller.js:54 YETKI (birebir). ad = kod (görünen ad arayüz sözlüğünde).
insert into public.tenant_roles (tenant_id, kod, ad, sistem, moduller, eylemler)
select t.id, r.kod, r.kod, true, r.moduller, r.eylemler
  from public.tenants t
 cross join (values
  ('super_admin',
    array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[],
    array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']::text[]),
  ('admin',
    array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[],
    array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']::text[]),
  ('moderator', array['katalog', 'magaza']::text[], array['gor', 'ekle', 'degistir']::text[]),
  ('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir', 'ayar']::text[]),
  ('sales', array['satis', 'cari', 'servis']::text[], array['gor', 'ekle', 'degistir']::text[]),
  ('viewer', '{}'::text[], array['gor']::text[]),
  ('user', '{}'::text[], '{}'::text[]),
  -- muhasebe: 8. SİSTEM rolü, user_profiles_role_check'e girmez (7 rol kalır); kullanici_rol üzerinden atanır. Kaynak: Vitrin-ERP hazır rol
  -- "Muhasebeci (müşavir)", OPS 14 Aralık. Yalnız muhasebe modülü; gor, ekle, degistir. onayla, sil, maliyet, ayar ve kullanici YOK,
  -- diğer 8 modülde hiçbir yetkisi yok. Sonuç: firma_ayar 'donem' alanı muhasebe modülüne bağlıdır ve muhasebe rolünde 'ayar' olmadığı için
  -- bu rol o ayarı YAZAMAZ (doğru davranış, OPS kararı); okuyabilir.
  -- ERP-2/3 NOTU (bu migration'a kod yazılmaz): belge satırında fiyat ve iskontonun salt okunur olması (alanIzin) belge satırı kuralıdır,
  -- bu rolün yetki satırından türemez; belge servisleri ve belge tabloları ERP-2/3'te bunu ayrıca uygular.
  ('muhasebe', array['muhasebe']::text[], array['gor', 'ekle', 'degistir']::text[])
 ) as r(kod, moduller, eylemler)
on conflict (tenant_id, kod) do nothing;

-- firma_ayar 'gorunum' (OPS-718): değerler ELLE YAZILMAZ; her kiracının mevcut tenants.styles ve tenants.config alanlarından SORGUYLA
-- kopyalanır (primaryColor, secondaryColor: tenants.styles; logo: tenants.config.brand_logo_url, yoksa tenants.config.brandLogoUrl, yoksa
-- tenants.styles.logoUrl: kodun tanıdığı üç yazım, bu sırayla; src/utils/tenantConstants.ts, supabase/functions/_shared/tenant_config.ts).
-- tenants.styles/config/theme_config'e DOKUNULMAZ (eski site okuyor); firma_ayar kopyası ERP panelinin okuduğu yerdir, ikisini senkron
-- tutmak ayrı iştir (ERP-1b ya da sonrası). styles/config jsonb dizge ya da dizi olarak kodlanmışsa `->>` NULL verir: o anahtar düşer
-- (merge öncesi ölçüm sorgusu jsonb_typeof ile bunu gösterir).
-- Uzunluk koruması: biçim kısıtının sınırını (renk 64, logo 1000) aşan ya da boş değer KOPYALANMAZ (anahtar düşer); böylece VALIDATE aşağıda
-- canlı verinin biçimi yüzünden migration'ı kırmaz. Hiçbiri yoksa deger '{}' olur (kısıttan geçer).
insert into public.firma_ayar (tenant_id, alan, deger)
select t.id, 'gorunum',
       jsonb_strip_nulls(jsonb_build_object(
         'birincil_renk', case when char_length(btrim(t.styles ->> 'primaryColor')) between 1 and 64 then btrim(t.styles ->> 'primaryColor') end,
         'ikincil_renk', case when char_length(btrim(t.styles ->> 'secondaryColor')) between 1 and 64 then btrim(t.styles ->> 'secondaryColor') end,
         'logo_yolu', case when char_length(coalesce(nullif(btrim(t.config ->> 'brand_logo_url'), ''), nullif(btrim(t.config ->> 'brandLogoUrl'), ''), nullif(btrim(t.styles ->> 'logoUrl'), ''))) between 1 and 1000
                           then coalesce(nullif(btrim(t.config ->> 'brand_logo_url'), ''), nullif(btrim(t.config ->> 'brandLogoUrl'), ''), nullif(btrim(t.styles ->> 'logoUrl'), '')) end
       ))
  from public.tenants t
on conflict (tenant_id, alan) do nothing;

-- firma_ayar 'genel' (OPS-718): varsayılan dil tr, para birimi TRY (VentHub'ın bugünkü gerçeği; kiracı sonradan değiştirir).
insert into public.firma_ayar (tenant_id, alan, deger)
select t.id, 'genel', jsonb_build_object('varsayilan_dil', 'tr', 'para_birimi', 'TRY')
  from public.tenants t
on conflict (tenant_id, alan) do nothing;

-- Biçim kısıtını tohumdan SONRA doğrula (VALIDATE, DO bloğunun DIŞINDA: squawk/INV-MIGRATION-3 kalıbı; tohum satırları kısıttan geçmek zorunda).
alter table public.firma_ayar validate constraint firma_ayar_deger_bicim_ck;

-- ═════════════════════════════════════════════════════════════════════════════
-- 4) UYGULAMA SONRASI NÖBETÇİSİ (do $guard$): beklenmeyen bir sonuçta migration ATOMİK olarak düşer (hiçbir şey kalıcı olmaz).
-- ═════════════════════════════════════════════════════════════════════════════
-- Bu blok mantık kapısı DEĞİL (o gölge betiği ve CI'daki postgres:16 testidir); yalnız "yanlış uygulandı"yı yakalar: ACL boşluğu,
-- eksik tohum, RLS durumu. Dosya ikinci kez uygulanırsa da aynı sayıları bulmalıdır (tohum idempotent).
do $guard$
declare
  v_kiraci bigint;
  v_say bigint;
begin
  -- ACL: ziyaretçi karar fonksiyonunu, oturumlu kullanıcı sayaç ve iç yardımcıları çağıramaz.
  if has_function_privilege('anon', 'public.erp_yetki_k(text,text)', 'execute') then
    raise exception 'erp1a guard: anon erp_yetki_k EXECUTE yetkisine sahip' using errcode = '42501';
  end if;
  if has_function_privilege('authenticated', 'public.erp_sayac_al(uuid,text)', 'execute') then
    raise exception 'erp1a guard: authenticated erp_sayac_al EXECUTE yetkisine sahip' using errcode = '42501';
  end if;
  if has_function_privilege('authenticated', 'public.erp_yetki_ic(text,text)', 'execute') then
    raise exception 'erp1a guard: authenticated erp_yetki_ic EXECUTE yetkisine sahip' using errcode = '42501';
  end if;

  -- Tohum sayıları: mevcut kiracı × 8 sistem rolü, × 9 modül, × 2 firma_ayar (gorunum, genel).
  select count(*) into v_kiraci from public.tenants;
  select count(*) into v_say from public.tenant_roles where sistem;
  if v_say <> v_kiraci * 8 then
    raise exception 'erp1a guard: sistem rolü sayısı % (beklenen %)', v_say, v_kiraci * 8 using errcode = 'P0001';
  end if;
  select count(*) into v_say from public.tenant_modules;
  if v_say <> v_kiraci * 9 then
    raise exception 'erp1a guard: tenant_modules sayısı % (beklenen %)', v_say, v_kiraci * 9 using errcode = 'P0001';
  end if;
  select count(*) into v_say from public.firma_ayar where alan in ('gorunum', 'genel');
  if v_say <> v_kiraci * 2 then
    raise exception 'erp1a guard: firma_ayar gorunum+genel sayısı % (beklenen %)', v_say, v_kiraci * 2 using errcode = 'P0001';
  end if;

  -- RLS: yedi tabloda açık, FORCE kapalı (FORCE açılırsa karar fonksiyonları kendi tablosunu okuyamaz: bütün kararlar false olur).
  select count(*) into v_say
    from pg_class c
   where c.oid = any (array[
           'public.erp_sayac'::regclass, 'public.tenant_roles'::regclass, 'public.role_permissions'::regclass,
           'public.kullanici_rol'::regclass, 'public.tenant_modules'::regclass, 'public.firma_ayar'::regclass,
           'public.kullanici_tercih'::regclass])
     and c.relrowsecurity and not c.relforcerowsecurity;
  if v_say <> 7 then
    raise exception 'erp1a guard: RLS açık ve FORCE kapalı tablo sayısı % (beklenen 7)', v_say using errcode = 'P0001';
  end if;
end
$guard$;

-- ─── tenants.abonelik_plani (OPS-718) — işlemin SON ifadesi ────────────────
-- Plan adları henüz karar değil (oz-036): CHECK ve varsayılan YOK, kolon boş doğar ve bu dosya ona DEĞER YAZMAZ. Nullable, varsayılansız
-- ADD COLUMN yalnız katalog değişikliğidir (tablo yeniden yazılmaz); ACCESS EXCLUSIVE kilidi ALTER'dan commit'e kadar tutulur, bu yüzden
-- bu ifade en sona konuldu (çürütme bulgusu 6) ve kilit lock_timeout ile sınırlıdır. Bu dosya kolon için GRANT YAZMAZ.
-- ⚠ÖLÇÜLDÜ (baseline 2026-12-09): tenants'ta tablo düzeyi GRANT ALL (anon, authenticated) ve tenants_select USING (true) politikası var;
-- yani yeni kolon, kolon grant'i yazılmasa da anon ve authenticated için SELECT ile OKUNABİLİR. Kolon boşken sızacak bir şey yok;
-- bir plan değeri yazılmadan ÖNCE kolon okuması kısıtlanmalı (tablo grant'i kolon grant'ine çevrilir: eski site ve Edge okumalarını
-- etkiler, ayrı karar ve ölçüm ister). Bu yüzden "panel okumaz" bu dosyada koddur değil, sözleşmedir.
alter table public.tenants add column if not exists abonelik_plani text;
comment on column public.tenants.abonelik_plani is 'Kiracının abonelik planı adı. Plan adları henüz karar değil (oz-036): CHECK ve varsayılan yok, değer yazılmadı. Panel okumaz. Modül aboneliği tenant_modules''tadır, bu kolon plan etiketidir. ALT-276 ERP-1a (OPS-718).';

commit;

-- Merge sonrası canlı doğrulama (salt-okuma; Recep sözü gerekmez):
--   select count(*) from public.tenant_roles where sistem;                                                      -- kiracı sayısı × 8
--   select count(*) from public.tenant_modules;                                                                 -- kiracı sayısı × 9
--   select has_function_privilege('anon', 'public.erp_yetki_k(text,text)', 'execute');                          -- false
--   select has_function_privilege('authenticated', 'public.erp_yetki_k(text,text)', 'execute');                 -- true
--   select has_function_privilege('authenticated', 'public.erp_sayac_al(uuid,text)', 'execute');                -- false
--   select has_function_privilege('authenticated', 'public.erp_yetki_ic(text,text)', 'execute');                -- false
--   select has_table_privilege('authenticated', 'public.erp_sayac', 'select');                                  -- false
--   select has_table_privilege('authenticated', 'public.tenant_roles', 'insert');                               -- false
--   select count(*) from pg_policies where schemaname = 'public' and tablename = 'erp_sayac' and permissive = 'RESTRICTIVE'; -- 1
--   select count(*) from public.firma_ayar where alan in ('gorunum', 'genel');                                  -- kiracı sayısı × 2
--   select convalidated from pg_constraint where conname = 'firma_ayar_deger_bicim_ck';                         -- true
--   select column_name, is_nullable from information_schema.columns
--    where table_schema = 'public' and table_name = 'tenants' and column_name = 'abonelik_plani';               -- 1 satır, YES
--
-- Merge ÖNCESİ salt-okuma ölçüm (gorunum tohumunun ne kopyalayacağını gösterir; değer basmaz, yalnız uzunluk ve tür):
--   select id, jsonb_typeof(styles) as styles_tur, jsonb_typeof(config) as config_tur,
--          jsonb_typeof(styles -> 'primaryColor') as p_tur, char_length(styles ->> 'primaryColor') as p_uzun,
--          jsonb_typeof(styles -> 'secondaryColor') as s_tur, char_length(styles ->> 'secondaryColor') as s_uzun,
--          jsonb_typeof(config -> 'brand_logo_url') as l_tur, char_length(config ->> 'brand_logo_url') as l_uzun,
--          (config ? 'brandLogoUrl') as config_brandlogourl_var, (styles ? 'logoUrl') as styles_logourl_var
--     from public.tenants;
--   Beklenen: styles_tur ve config_tur 'object' (dizge/dizi kodlu ise `->>` NULL verir, tohum o anahtarı atlar).
--   Yedi yeni ad canlıda ZATEN VAR MI (create table if not exists aynı adlı tabloyu sessizce atlar; hepsi NULL beklenir):
--   select to_regclass('public.erp_sayac'), to_regclass('public.tenant_roles'), to_regclass('public.role_permissions'),
--          to_regclass('public.kullanici_rol'), to_regclass('public.tenant_modules'), to_regclass('public.firma_ayar'),
--          to_regclass('public.kullanici_tercih');                                                               -- yedisi de NULL
