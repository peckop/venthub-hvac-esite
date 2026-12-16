-- ALT-307 ERP-1b — CARİ, YER VE PROJE: dokuz tablo, finans gizleme (RPC), maskeli denetim izi, kod ve ağaç tetikleri
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (plan docs/plans/erp-1b-sema-plani-2026-12-15.md v3; cetveller docs/standards/migration-safety-standard.md,
-- docs/standards/rls-yetki-karari-standard.md §1.1, §9, §10; docs/standards/denetim-izi-standard.md; kural 11, 12, 13, 14)
-- ═════════════════════════════════════════════════════════════════════════════
-- ERP-1a (20261214083243_erp1a_yetki_ayar.sql) karar yardımcılarını ve kod sayacını getirdi ve canlıda doğrulandı. Bu dosya onların
-- üstüne cari (müşteri, tedarikçi, müteahhit...), yer ve ofis Satış Projesi tablolarını koyar. Müşteri (site) tarafı bu işte YOKTUR:
-- müşteri projesi user_projects'te kalır, `proje` yalnız ofisin Satış Projesidir.
--
-- NE EKLENİR (yalnız yeni nesne; mevcut hiçbir tablo değişmez; değişen tek mevcut nesne anonymize_user_personal_data gövdesidir ve
-- o AYRI dosyadadır: 20261215130100_erp1b_anonimlestirme_govde.sql):
--   Tablolar : cari, cari_finans, cari_yetkili, cari_adres, cari_banka, cari_teminat, yer, proje, proje_yer (9)
--   Fonksiyon: 21 yeni fonksiyon
--     tetik (6)  : erp_kod_tetigi, erp_agac_dongu_kapisi, erp_proje_durum_tetigi, erp_kullanici_kiraci_kapisi, erp_cari_finans_tohumu,
--                  denetim_izi_maskeli_yaz
--     yardımcı(2): erp_maske_ilk4_son4, erp_maske_son4 (saf, IMMUTABLE, SECURITY INVOKER)
--     RPC (12)   : cari_finans_oku, cari_finans_liste, cari_finans_yaz, cari_blokaj_mi, cari_risk_ozet_oku, cari_kimlik_oku,
--                  cari_banka_oku, cari_banka_yaz, cari_banka_sil, cari_teminat_oku, cari_teminat_yaz, cari_teminat_sil
--     iç (1)     : erp_kvkk_temizle (yalnız anonymize_user_personal_data çağırır)
--
-- FİNANS GİZLEME (plan §5, seçenek c): kolon grant'i rol ayıramaz (super_admin, admin, sales, muhasebe hepsi `authenticated`).
-- Bu yüzden cari_finans, cari_banka ve cari_teminat: istemciye SIFIR grant + restrictive `using (false)` politikası + erişim yalnız
-- SECURITY DEFINER RPC (ERP-1a erp_sayac kalıbı). Kapılar RPC içinde, ERP-1a fonksiyonlarıyla:
--   finans okuma  : erp_yetki_k('cari','onayla') ya da erp_yetki_k('muhasebe','gor')
--   finans yazma  : erp_yetki_k('cari','onayla')
--   satışçı özeti : erp_yetki_k('cari','gor') (cari_blokaj_mi, cari_risk_ozet_oku; yalnız bu ikisi, başka finans alanı DEĞİL)
--
-- RPC İŞLEM SIRASI (plan §7; her adım bir öncekini atlayamaz): (1) kiracı: erp_kiracim() NULL ise 42501; (2) kapı: kapalıysa 42501 (kimlik
-- aramasından ve argüman doğrulamasından ÖNCE, `where`'e gömülmez: yetkisiz çağıran var/yok farkını göremez); (3) argüman: NULL zorunlu
-- değer 22004, dizi NULL/boş/200'den fazla, p_limit aralık dışı ya da değer kümesi dışı 22023; (4) veri: tenant_id = kiracı süzgeçli
-- (DEFINER RLS'i atlar); yetkili çağıran yabancı ya da var olmayan kimlik verirse okumada 0 satır (cari_blokaj_mi'de NULL), yazma ve silmede
-- P0002, ikisi AYNI yanıt (42501 kiracılar arası varlık sızdırırdı). Hata kodları sözlüğü: rls-yetki-karari-standard.md §10.
--
-- MASKELİ DENETİM İZİ: denetim_izi_yaz() TCKN ve IBAN'ı AÇIK yazar ve admin_audit_log ekleme-yalnız olduğundan sonradan geri alınamaz;
-- onun gövdesine DOKUNULMAZ (md5 b46118fdcbb66253848410facd94e394 sabit). cari ve cari_banka için ayrı tetik fonksiyonu
-- denetim_izi_maskeli_yaz() aynı sözleşmeyi izler, bağımsız değişken `maske:<kolon>=<biçim>` ile kolonu maskeler:
--   cari.vergi_no  → maske:vergi_no=son4      (yalnız son 4 karakter kalır; 11 haneli TCKN'de 7 yıldız, 10 haneli VKN'de 6)
--   cari_banka.iban→ maske:iban=ilk4_son4     (ilk 4 + son 4 kalır)
-- UPDATE farkı HAM değerlerde hesaplanır, yazılan değer maskelidir; maskeler eşit ama ham değer farklıysa after.<kolon>_degisti = true.
-- NULL kolon JSON null yazılır (jsonb_set katıdır: coalesce olmadan tüm nesne NULL olur ve satır sessizce boş kalırdı). Bilinmeyen biçim,
-- biçimsiz ya da bilinmeyen bağımsız değişken ve satırda olmayan kolon 22023 verir (fail-open yok). Hata yakalayıcı YOK (fail-closed):
-- cari ya da cari_banka yazımı denetim yazamazsa düşer. UYARI: bu gövdede hata yakalayıcı yazılmaz ve yorumda da anılmaz
-- (denetim-izi-tetik-kapisi.mjs gövdeyi düz metin olarak tarar; kalıbı test dosyası bekçisi sınar).
-- Diğer yedi tabloda denetim_izi_yaz() kullanılır. Her tabloda YALNIZ BİR denetim tetiği durur (çift satır olmasın).
--
-- ERP-1a KALIBI: tenant_id uuid NOT NULL DEFAULT'suz + tenants(id) FK; unique (tenant_id, id) ve çocuklarda BİLEŞİK FK; RLS açık,
-- FORCE yok; `revoke all ... from public, anon, authenticated` (INV-TABLO-ANON-YETKI-1) ve authenticated'a yalnız gereken kolon
-- grant'i; politikalar `(select public.erp_kiracim())` ve `(select public.erp_yetki_k(...))` initplan kalıbıyla; CHECK ve FK'ler
-- CREATE TABLE İÇİNDE (tablolar bu işlemde yaratılıyor ve boş; INV-MIGRATION-3 yalnız mevcut tabloya ALTER ... ADD CONSTRAINT için
-- NOT VALID ister); her fonksiyon set search_path = '' ve tam nitelikli adlar; çağıranı kapalı fonksiyonda açık REVOKE.
--
-- DAVRANIŞ KANITI: scripts/db/checks/erp1b_cari_proje.sql gölge betiği; CI'da src/__tests__/conformance/erp1b-cari-proje-pg.test.ts
-- (siparis-tetik-pg.yml beşinci adım, postgres:16): taban + önsöz + ERP-1a + bu dosya + betik, "IHLAL 0", ikinci uygulama, sabotajlar.
-- Dosyanın sonundaki do $guard$ bloğu uygulama anında ACL, tablo sayısı, RLS durumu ve restrictive politika sayısını denetler.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- GERİ ALMA (elle, tek işlem; ayrıca scripts/db/geri-alma/20261215130000_erp1b_cari_proje_yer.geri-al.sql)
-- ═════════════════════════════════════════════════════════════════════════════
-- Sıra: ÖNCE 20261215130100_erp1b_anonimlestirme_govde.sql geri alınır (anonymize gövdesi erp_kvkk_temizle'yi çağırır), ERP-2a nesneleri
-- (cari ya da proje'ye FK veren tablo) varsa onlar ondan da önce. Sonra, CASCADE OLMADAN, ters bağımlılık sırasıyla:
--   drop table if exists public.proje_yer; drop table if exists public.proje; drop table if exists public.yer;
--   drop table if exists public.cari_teminat; drop table if exists public.cari_banka; drop table if exists public.cari_adres;
--   drop table if exists public.cari_yetkili; drop table if exists public.cari_finans; drop table if exists public.cari;
--   drop function if exists public.<21 fonksiyon>(...);   (imzalar geri alma dosyasında)
-- Veri girildiyse drop onu siler: önce döküm alınır. Mevcut hiçbir tablo ya da fonksiyon bu dosyayla değişmediğinden başka adım yoktur.
-- erp_sayac satırları (cari, proje, yer) kalır: sayaç geri alınmaz (kod yeniden verilmez).

-- ⭐ZAMAN AŞIMLARI (INV-MIGRATION-3): yeni tablolar tenants ve user_profiles'a FK veriyor (SHARE ROW EXCLUSIVE); kilit beklerse
-- migration hızlı başarısız olsun, vitrin ve giriş durmasın.
set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ═════════════════════════════════════════════════════════════════════════════
-- 1) SAF YARDIMCILAR VE TETİK FONKSİYONLARI
-- ═════════════════════════════════════════════════════════════════════════════

-- ─── erp_maske_ilk4_son4: IBAN biçimi (ilk 4 + son 4 kalır) ────────────────
create or replace function public.erp_maske_ilk4_son4(p_deger text)
returns text
language sql
immutable
set search_path = ''
as $f$
  select case
           when p_deger is null then null
           when char_length(s.d) <= 8 then repeat('*', char_length(s.d))
           else left(s.d, 4) || repeat('*', char_length(s.d) - 8) || right(s.d, 4)
         end
    from (select upper(regexp_replace(p_deger, '[[:space:]]', '', 'g')) as d) s
$f$;
comment on function public.erp_maske_ilk4_son4(text) is
  'Saf yardımcı (denetim izi için): boşlukları siler, büyük harfe çevirir; NULL → NULL; 8 karakter ve altı hep *; aksi hâlde ilk 4 + * tekrarı + son 4 (26 haneli IBAN: 18 yıldız). Yalnız denetim_izi_maskeli_yaz çağırır. ALT-307 ERP-1b.';
revoke all on function public.erp_maske_ilk4_son4(text) from public, anon, authenticated, service_role;

-- ─── erp_maske_son4: TCKN/VKN biçimi (yalnız son 4 kalır) ──────────────────
create or replace function public.erp_maske_son4(p_deger text)
returns text
language sql
immutable
set search_path = ''
as $f$
  select case
           when p_deger is null then null
           when char_length(s.d) <= 4 then repeat('*', char_length(s.d))
           else repeat('*', char_length(s.d) - 4) || right(s.d, 4)
         end
    from (select upper(regexp_replace(p_deger, '[[:space:]]', '', 'g')) as d) s
$f$;
comment on function public.erp_maske_son4(text) is
  'Saf yardımcı (denetim izi için): boşlukları siler, büyük harfe çevirir; NULL → NULL; 4 karakter ve altı hep *; aksi hâlde * tekrarı + son 4 (11 haneli TCKN: 7 yıldız, 10 haneli VKN: 6). Yalnız denetim_izi_maskeli_yaz çağırır. ALT-307 ERP-1b.';
revoke all on function public.erp_maske_son4(text) from public, anon, authenticated, service_role;

-- ─── erp_kod_tetigi: C-0001, P-0001, Y-0001 (tg_argv[0] = tur) ──────────────
-- ⭐İlk adım KİRACI KAPISI: BEFORE tetik RLS WITH CHECK'ten önce çalışır; kapı olmadan yabancı tenant_id ile INSERT başka kiracının sayacını
-- artırır ve kilitler. `<>` NULL'da sessiz geçerdi: `is distinct from`. auth.uid() boşsa (service_role, içe aktarma) kapı uygulanmaz.
create or replace function public.erp_kod_tetigi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_tur text := tg_argv[0];
  v_on text;
  v_sayi bigint;
begin
  if auth.uid() is not null and new.tenant_id is distinct from public.erp_kiracim() then
    raise exception 'erp_kod_tetigi: kiraci disi yazim' using errcode = '42501';
  end if;
  v_on := case v_tur when 'cari' then 'C' when 'proje' then 'P' when 'yer' then 'Y' end;
  if v_on is null then
    raise exception 'erp_kod_tetigi: bilinmeyen tur' using errcode = '22023';
  end if;

  if tg_op = 'UPDATE' then
    if new.kod is distinct from old.kod then
      raise exception 'erp_kod_tetigi: kod degistirilemez' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.kod is null then
    v_sayi := public.erp_sayac_al(new.tenant_id, v_tur);
    -- erp_sayac.son integer: üretilen sayı 9 haneyi aşarsa açık hata (aksi hâlde her açılış CHECK adıyla düşerdi). İşlem geri alınır, sayaç artmaz.
    if v_sayi > 999999999 then
      raise exception 'kod sayaci 9 hane sinirini asti' using errcode = '23514';
    end if;
    -- lpad hedef uzunluktan uzun metni KESER: 5 haneli sayıda geniş yer ayrılır.
    new.kod := v_on || '-' || lpad(v_sayi::text, greatest(4, char_length(v_sayi::text)), '0');
  else
    -- Verilmiş kod (yalnız service_role içe aktarımı): ÖNCE biçim (10+ haneli koddan ::integer taşması 22003 doğmasın), sonra sayaç.
    if new.kod !~ ('^' || v_on || '-[0-9]{4,9}$') then
      raise exception 'erp_kod_tetigi: kod bicimi gecersiz' using errcode = '23514';
    end if;
    v_sayi := substr(new.kod, 3)::bigint;
    insert into public.erp_sayac as s (tenant_id, tur, son)
    values (new.tenant_id, v_tur, v_sayi::integer)
    on conflict (tenant_id, tur) do update set son = greatest(s.son, excluded.son);
  end if;
  return new;
end
$f$;
comment on function public.erp_kod_tetigi() is
  'Kayıt kodu tetiği (cari C-0001, proje P-0001, yer Y-0001; tg_argv[0] = tur). İlk adım kiracı kapısı. Kod yalnız tetik yazar; UPDATE ile değişmez; verilmiş kod biçim doğrulamasından sonra sayacı greatest ile yükseltir; 9 hane aşılırsa 23514. ALT-307 ERP-1b.';
revoke all on function public.erp_kod_tetigi() from public, anon, authenticated, service_role;

-- ─── erp_agac_dongu_kapisi: cari.ana_cari_id ve yer.ust_id döngüsü ─────────
-- İlk adım kiracı kapısı (yabancı tenant_id ile kilit alınmaz). Sonra kiracı + tablo başına advisory kilit: READ COMMITTED'de A.ust=B ve
-- B.ust=A yazan iki işlem birbirini görmeden geçerdi; kilit işlem sonuna kadar sürer, ikinci işlem birincinin commit'ini görerek karar verir.
create or replace function public.erp_agac_dongu_kapisi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_ust uuid;
  v_dongu boolean := false;
begin
  if auth.uid() is not null and new.tenant_id is distinct from public.erp_kiracim() then
    raise exception 'erp_agac_dongu_kapisi: kiraci disi yazim' using errcode = '42501';
  end if;
  if tg_table_name = 'cari' then
    v_ust := new.ana_cari_id;
  elsif tg_table_name = 'yer' then
    v_ust := new.ust_id;
  else
    raise exception 'erp_agac_dongu_kapisi: bilinmeyen tablo' using errcode = '22023';
  end if;
  if v_ust is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.tenant_id::text || ':' || tg_table_name || ':agac', 0));
  if tg_table_name = 'cari' then
    with recursive atalar (id, ust) as (
      select c.id, c.ana_cari_id from public.cari c where c.tenant_id = new.tenant_id and c.id = v_ust
      union
      select c.id, c.ana_cari_id from public.cari c join atalar a on c.id = a.ust where c.tenant_id = new.tenant_id
    )
    select exists (select 1 from atalar a where a.id = new.id) into v_dongu;
  else
    with recursive atalar (id, ust) as (
      select y.id, y.ust_id from public.yer y where y.tenant_id = new.tenant_id and y.id = v_ust
      union
      select y.id, y.ust_id from public.yer y join atalar a on y.id = a.ust where y.tenant_id = new.tenant_id
    )
    select exists (select 1 from atalar a where a.id = new.id) into v_dongu;
  end if;
  if v_dongu then
    raise exception 'erp_agac_dongu_kapisi: agac dongusu' using errcode = '23514';
  end if;
  return new;
end
$f$;
comment on function public.erp_agac_dongu_kapisi() is
  'Ağaç döngü kapısı (cari.ana_cari_id, yer.ust_id): kiracı kapısı, kiracı+tablo başına advisory kilit, özyinelemeli atalar taraması; döngü 23514. ALT-307 ERP-1b.';
revoke all on function public.erp_agac_dongu_kapisi() from public, anon, authenticated, service_role;

-- ─── erp_proje_durum_tetigi: yalnız `kazanildi`'dan çıkış yasak ────────────
-- OPS 15 Aralık (kesin): kaybedildi ve iptal yeniden acik'a dönebilir (prototip proje.js:21'de geçiş kısıtı yok). Kural 11 (monotonluk)
-- sipariş ve iade içindir, proje durumuna uygulanmaz. 4 × 4 = 16 çift: yasak 3 (kazanildi → acik, kaybedildi, iptal), izinli 13.
create or replace function public.erp_proje_durum_tetigi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $f$
begin
  if new.tenant_id is distinct from old.tenant_id then
    raise exception 'erp_proje_durum_tetigi: tenant_id degistirilemez' using errcode = '23514';
  end if;
  if old.durum = 'kazanildi' and new.durum is distinct from old.durum then
    raise exception 'erp_proje_durum_tetigi: kazanildi durumundan cikis yok' using errcode = '23514';
  end if;
  return new;
end
$f$;
comment on function public.erp_proje_durum_tetigi() is
  'Satış Projesi durum geçişi: yalnız kazanildi durumundan çıkış yasak (23514); tenant_id değişimi reddedilir. ALT-307 ERP-1b.';
revoke all on function public.erp_proje_durum_tetigi() from public, anon, authenticated, service_role;

-- ─── erp_kullanici_kiraci_kapisi: sorumlu ve bağlı kullanıcı aynı kiracıda ──
-- user_profiles'a unique (tenant_id, id) eklenemez (dokunulmaz), bu yüzden FK yerine tetik.
create or replace function public.erp_kullanici_kiraci_kapisi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_sorumlu_bak boolean := true;
  v_kullanici_bak boolean := true;
begin
  -- Denetim YALNIZ eklemede ve DEĞİŞEN alanlarda koşar (tenant_id değişimi ikisini de yeniden açar). Niçin: KVKK anonimleştirmesi
  -- (erp_kvkk_temizle: `update cari set kullanici_id = null`) bu tetiği tetikler; sorumlunun profili sonradan başka kiracıya
  -- taşınmışsa DEĞİŞMEYEN sorumlu_id'yi yeniden denetlemek 23514 verir ve bütün anonimleştirmeyi geri alırdı (denetim bulgusu 4).
  -- OLD yalnız UPDATE'te okunur (INSERT'te atanmamıştır).
  if tg_op = 'UPDATE' then
    v_sorumlu_bak := new.sorumlu_id is distinct from old.sorumlu_id or new.tenant_id is distinct from old.tenant_id;
    if tg_table_name = 'cari' then
      v_kullanici_bak := new.kullanici_id is distinct from old.kullanici_id or new.tenant_id is distinct from old.tenant_id;
    end if;
  end if;
  if v_sorumlu_bak and new.sorumlu_id is not null and not exists (
    select 1 from public.user_profiles up where up.id = new.sorumlu_id and up.tenant_id = new.tenant_id
  ) then
    raise exception 'erp_kullanici_kiraci_kapisi: sorumlu kullanici bu kiracida degil' using errcode = '23514';
  end if;
  -- İç içe IF kasıtlı: PL/pgSQL ifadeyi ilk koşuda çözer, `and` kısa devresi alan çözümlemesini atlatmaz; proje satırında kullanici_id
  -- alanı YOKTUR ve tek ifadede (tg_table_name = 'cari' and new.kullanici_id ...) proje tetiği "record new has no field" ile düşerdi.
  if tg_table_name = 'cari' then
    if v_kullanici_bak and new.kullanici_id is not null and not exists (
      select 1 from public.user_profiles up where up.id = new.kullanici_id and up.tenant_id = new.tenant_id
    ) then
      raise exception 'erp_kullanici_kiraci_kapisi: bagli kullanici bu kiracida degil' using errcode = '23514';
    end if;
  end if;
  return new;
end
$f$;
comment on function public.erp_kullanici_kiraci_kapisi() is
  'cari.sorumlu_id, cari.kullanici_id ve proje.sorumlu_id aynı kiracıdaki user_profiles satırını göstermeli; aksi 23514. Denetim yalnız eklemede ve DEĞİŞEN alanlarda (tenant_id değişimi dahil) koşar: taşınmış sorumlu KVKK anonimleştirmesini düşürmez. ALT-307 ERP-1b.';
revoke all on function public.erp_kullanici_kiraci_kapisi() from public, anon, authenticated, service_role;

-- ─── erp_cari_finans_tohumu: yeni caride cari_finans satırını açar ─────────
-- firma_ayar 'cari' alanındaki vade ve odeme (yalnız YENİ satırın kiracısı), yoksa CARI_AYAR0 (cari.ts:156: vade 30, odeme havale).
-- Bozuk ayar değeri hata değil sabit değere düşer: cari açılışı ayar yüzünden durmaz.
create or replace function public.erp_cari_finans_tohumu()
returns trigger
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_vade integer := 30;
  v_odeme text := 'havale';
  v_ayar jsonb;
  v_t text;
begin
  select fa.deger into v_ayar
    from public.firma_ayar fa
   where fa.tenant_id = new.tenant_id and fa.alan = 'cari';
  if v_ayar is not null then
    v_t := v_ayar ->> 'vade';
    if v_t ~ '^[0-9]{1,4}$' then
      v_vade := v_t::integer;
    end if;
    v_t := v_ayar ->> 'odeme';
    if v_t in ('pesin', 'havale', 'cek', 'senet', 'kart') then
      v_odeme := v_t;
    end if;
  end if;
  insert into public.cari_finans (tenant_id, cari_id, vade_gun, odeme)
  values (new.tenant_id, new.id, v_vade, v_odeme);
  return new;
end
$f$;
comment on function public.erp_cari_finans_tohumu() is
  'AFTER INSERT cari: cari_finans satırını firma_ayar cari alanındaki vade/odeme ile (yoksa 30 gün / havale) açar; yalnız yeni satırın kiracısının ayarını okur. ALT-307 ERP-1b.';
revoke all on function public.erp_cari_finans_tohumu() from public, anon, authenticated, service_role;

-- ─── denetim_izi_maskeli_yaz: maskeli denetim tetiği (cari, cari_banka) ────
-- denetim_izi_yaz() ile AYNI sözleşme: atla:<kolon>, yontem:iste, request.headers başlıkları, row_pk ve tenant JSONB'den, hata yakalayıcı yok.
-- Farklar: search_path = '' ve tam nitelikli adlar; ek bağımsız değişken maske:<kolon>=<biçim> (ilk4_son4 ya da son4); UPDATE farkı HAM
-- değerlerde; maskeler eşit ama ham farklıysa after.<kolon>_degisti = true; NULL kolon JSON null. Bilinmeyen ya da biçimsiz bağımsız değişken
-- ve satırda olmayan kolon 22023 (yazım hatası yazımı durdurur; değer açık yazılmaz). katalog.cagiran (cagiran_kaynak) bu tablolarda yoktur.
create or replace function public.denetim_izi_maskeli_yaz()
returns trigger
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_eski jsonb;
  v_yeni jsonb;
  v_eski_m jsonb;
  v_yeni_m jsonb;
  v_pk text;
  v_tenant uuid;
  v_before jsonb;
  v_after jsonb;
  v_anahtar text;
  v_atla text[] := array['updated_at'];
  v_maske jsonb := '{}'::jsonb;
  v_iste boolean := false;
  v_arg text;
  v_kolon text;
  v_bicim text;
  v_hdr text;
  v_yontem text;
  v_oturum text;
  v_ek text;
begin
  if tg_nargs > 0 then
    foreach v_arg in array tg_argv loop
      if v_arg like 'atla:%' then
        v_atla := v_atla || substr(v_arg, 6);
      elsif v_arg = 'yontem:iste' then
        v_iste := true;
      elsif v_arg like 'maske:%' and position('=' in v_arg) > 6 then
        v_kolon := substr(v_arg, 7, position('=' in v_arg) - 7);
        v_bicim := substr(v_arg, position('=' in v_arg) + 1);
        if v_kolon = '' or v_bicim not in ('ilk4_son4', 'son4') then
          raise exception 'denetim_izi_maskeli_yaz: bilinmeyen maske bicimi' using errcode = '22023';
        end if;
        v_maske := v_maske || jsonb_build_object(v_kolon, v_bicim);
      else
        raise exception 'denetim_izi_maskeli_yaz: bilinmeyen ya da bicimsiz bagimsiz degisken' using errcode = '22023';
      end if;
    end loop;
  end if;

  -- Başlıklar (PostgREST request.headers, anahtarlar küçük harf). Boş dize / geçersiz JSON / dışı değer = NULL.
  v_hdr := nullif(current_setting('request.headers', true), '');
  if v_hdr is not null and pg_catalog.pg_input_is_valid(v_hdr, 'jsonb') then
    v_yontem := (v_hdr::jsonb) ->> 'x-degisiklik-yontemi';
    v_oturum := (v_hdr::jsonb) ->> 'x-degisiklik-oturumu';
  end if;
  if v_yontem is not null
     and v_yontem not in ('panel', 'liste', 'csv', 'yeniden_hesap', 'maliyet_yenileme', 'sistem') then
    v_yontem := null;
  end if;
  if v_oturum is not null
     and v_oturum !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_oturum := null;
  end if;
  v_ek := case
            when v_yontem is not null then ' | yontem=' || v_yontem
            when v_iste then ' | yontem=BILINMIYOR'
            else ''
          end
       || case when v_oturum is not null then ' | oturum=' || v_oturum else '' end;

  v_eski := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_yeni := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;

  -- Her maske kolonu satırda bulunmalı (yazım hatası: değer açık yazılmasın ya da sessizce atlanmasın).
  for v_kolon in select jsonb_object_keys(v_maske)
  loop
    if not (coalesce(v_yeni, v_eski) ? v_kolon) then
      raise exception 'denetim_izi_maskeli_yaz: maske kolonu satirda yok' using errcode = '22023';
    end if;
  end loop;

  -- Maskeli kopyalar: ham JSON ile aynı, yalnız maske kolonları maskeli. jsonb_set katıdır: to_jsonb(NULL::text) SQL NULL verir ve
  -- tüm nesneyi NULL yapardı; bu yüzden NULL kolon açıkça JSON null olur.
  v_eski_m := v_eski;
  v_yeni_m := v_yeni;
  for v_kolon, v_bicim in select m.key, m.value from jsonb_each_text(v_maske) m
  loop
    if v_eski is not null then
      v_eski_m := jsonb_set(v_eski_m, array[v_kolon],
        coalesce(to_jsonb(case v_bicim
                            when 'ilk4_son4' then public.erp_maske_ilk4_son4(v_eski ->> v_kolon)
                            else public.erp_maske_son4(v_eski ->> v_kolon)
                          end), 'null'::jsonb));
    end if;
    if v_yeni is not null then
      v_yeni_m := jsonb_set(v_yeni_m, array[v_kolon],
        coalesce(to_jsonb(case v_bicim
                            when 'ilk4_son4' then public.erp_maske_ilk4_son4(v_yeni ->> v_kolon)
                            else public.erp_maske_son4(v_yeni ->> v_kolon)
                          end), 'null'::jsonb));
    end if;
  end loop;

  -- Satır kimliği ve tenant JSONB üzerinden okunur.
  v_pk := coalesce(v_yeni ->> 'id', v_eski ->> 'id');
  v_tenant := nullif(coalesce(v_yeni ->> 'tenant_id', v_eski ->> 'tenant_id'), '')::uuid;

  if tg_op = 'UPDATE' then
    -- Fark HAM değerlerde hesaplanır; yazılan değer maskelidir. Anlamlı değişiklik yoksa satır YAZILMAZ (no-op UPDATE elemesi).
    v_before := '{}'::jsonb;
    v_after := '{}'::jsonb;
    for v_anahtar in select jsonb_object_keys(v_yeni)
    loop
      if v_anahtar <> all (v_atla) and (v_yeni -> v_anahtar) is distinct from (v_eski -> v_anahtar) then
        v_before := v_before || jsonb_build_object(v_anahtar, v_eski_m -> v_anahtar);
        v_after := v_after || jsonb_build_object(v_anahtar, v_yeni_m -> v_anahtar);
        if v_maske ? v_anahtar and (v_eski_m -> v_anahtar) is not distinct from (v_yeni_m -> v_anahtar) then
          v_after := v_after || jsonb_build_object(v_anahtar || '_degisti', true);
        end if;
      end if;
    end loop;
    if v_after = '{}'::jsonb then
      return new;
    end if;
  else
    v_before := v_eski_m;
    v_after := v_yeni_m;
  end if;

  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).
  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (
    auth.uid(),
    tg_table_name,
    v_pk,
    tg_op,
    v_before,
    v_after,
    'REC-292 DML tetigi. actor NULL ise BILINMIYOR demektir, sistem DEMEZ. '
      || 'session_user=' || session_user
      || v_ek,
    v_tenant
  );

  return case when tg_op = 'DELETE' then old else new end;
end;
$f$;
comment on function public.denetim_izi_maskeli_yaz() is
  'ALT-307 ERP-1b: denetim_izi_yaz ile aynı sözleşme + maske:<kolon>=<biçim> (ilk4_son4: IBAN, son4: TCKN/VKN). Fark ham değerde, yazılan maskeli; <kolon>_degisti işareti; NULL kolon JSON null; bilinmeyen argüman 22023. FAIL-CLOSED.';
revoke all on function public.denetim_izi_maskeli_yaz() from public, anon, authenticated, service_role;

-- ═════════════════════════════════════════════════════════════════════════════
-- 2) TABLOLAR, İNDEKSLER, POLİTİKALAR, KOLON GRANT'LERİ, TETİKLER
-- ═════════════════════════════════════════════════════════════════════════════
-- Ortak: metin kolonu isteğe bağlıysa boş dize yerine NULL saklanır (btrim <> ''); uzunluk üst sınırları (kısa alan 200, uzun metin 2000)
-- kaynak değil güvenlik önlemidir (OPS 15 Aralık: sınırlar kalır). İstemci DELETE ve TRUNCATE hiçbir tabloda grant edilmez, aksi yazılmadıkça.

-- ─── cari ──────────────────────────────────────────────────────────────────
-- Kaynak: apps/site/lib/alan/cari.ts (Cari arayüzü) ve prototip cari.js. Finans alanları (vade, ödeme, risk, blokaj, muhasebe kodu,
-- tevkifat) BU TABLODA YOKTUR: cari_finans'ta (seçenek c). bakiye hiçbir tabloda saklanmaz (ERP-3 ön muhasebesinden türetilir).
create table if not exists public.cari (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  tur text not null default 'tuzel',
  unvan text not null,
  kisa_ad text,
  vergi_dairesi text,
  vergi_no text,
  efatura boolean not null default false,
  senaryo text not null default 'ticari',
  e_irsaliye boolean not null default false,
  bayi boolean not null default false,
  sektor text,
  web text,
  ana_cari_id uuid,
  kanal text[] not null default '{}',
  teslim text,
  uyari text,
  roller text[] not null default '{musteri}',
  grup text,
  para text not null default 'TRY',
  sorumlu_id uuid,
  etiket text,
  aciklama text,
  pasif boolean not null default false,
  fatura_unvan text,
  fatura_eposta text,
  fatura_etiket text,
  kullanici_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cari_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint cari_tenant_id_uq unique (tenant_id, id),
  constraint cari_tenant_kod_uq unique (tenant_id, kod),
  constraint cari_ana_cari_fk foreign key (tenant_id, ana_cari_id) references public.cari (tenant_id, id),
  constraint cari_sorumlu_fk foreign key (sorumlu_id) references public.user_profiles (id) on delete set null,
  constraint cari_kullanici_fk foreign key (kullanici_id) references public.user_profiles (id) on delete set null,
  constraint cari_kod_ck check (kod ~ '^C-[0-9]{4,9}$'),
  constraint cari_tur_ck check (tur in ('tuzel', 'sahis')),
  constraint cari_unvan_ck check (btrim(unvan) <> '' and char_length(unvan) <= 200),
  constraint cari_vergi_no_ck check (vergi_no ~ '^[0-9]{10,11}$'),
  constraint cari_ana_cari_ck check (ana_cari_id <> id),
  constraint cari_kanal_ck check (kanal <@ array['eposta', 'telefon', 'whatsapp']::text[]),
  constraint cari_teslim_ck check (teslim in ('fabrika', 'depo', 'santiye')),
  constraint cari_roller_ck check (roller <@ array['musteri', 'tedarikci', 'muteahhit', 'mekanik', 'musavir', 'isletmeci']::text[]),
  constraint cari_para_ck check (para in ('TRY', 'USD', 'EUR')),
  constraint cari_metin_ck check (
    (kisa_ad is null or (btrim(kisa_ad) <> '' and char_length(kisa_ad) <= 200))
    and (vergi_dairesi is null or (btrim(vergi_dairesi) <> '' and char_length(vergi_dairesi) <= 200))
    and (sektor is null or (btrim(sektor) <> '' and char_length(sektor) <= 200))
    and (grup is null or (btrim(grup) <> '' and char_length(grup) <= 200))
    and (etiket is null or (btrim(etiket) <> '' and char_length(etiket) <= 200))
    and (fatura_unvan is null or (btrim(fatura_unvan) <> '' and char_length(fatura_unvan) <= 200))
    and (fatura_etiket is null or (btrim(fatura_etiket) <> '' and char_length(fatura_etiket) <= 200))
    and (web is null or (btrim(web) <> '' and char_length(web) <= 2000))
    and (uyari is null or (btrim(uyari) <> '' and char_length(uyari) <= 2000))
    and (aciklama is null or (btrim(aciklama) <> '' and char_length(aciklama) <= 2000))
    -- fatura_eposta: biçim CHECK'i YOK (e-faturada ';' ile çoklu alıcı yaygın; CHECK TS'ten sıkı olamaz); yalnız genel kural ve uzun-metin sınırı.
    and (fatura_eposta is null or (btrim(fatura_eposta) <> '' and char_length(fatura_eposta) <= 2000))
  )
  -- senaryo (e-fatura): serbest metin, CHECK YOK (OPS 15 Aralık: değer kümesini MUHASEBE verecek; gelince ayrı migration, o zaman mevcut satırlar ölçülür).
);
comment on table public.cari is 'Cari (müşteri, tedarikçi, müteahhit...): ticari kayıt, silinmez pasiflenir (DELETE grant''i yok). kod yalnız tetikle (C-0001). Finans alanları cari_finans, banka cari_banka, teminat cari_teminat (istemciye kapalı, RPC). kullanici_id: site müşterisi bağı, panel rollerinin grant''inde yok (bağlama ERP-2a). ALT-307 ERP-1b.';
create index if not exists cari_ana_cari_idx on public.cari (tenant_id, ana_cari_id) where ana_cari_id is not null;
create index if not exists cari_sorumlu_idx on public.cari (sorumlu_id) where sorumlu_id is not null;
-- kullanici_id: tekillik KİRACI kapsamlı (global tekillik 23505 ile kiracılar arası varlık sızdırırdı); ayrı (kullanici_id) indeksi FK
-- ON DELETE SET NULL aramasını ve erp_kvkk_temizle'yi karşılar (tekil indeksin öncü sütunu tenant_id; 1a emsali kullanici_rol_kullanici_idx).
create unique index if not exists cari_tenant_kullanici_uq on public.cari (tenant_id, kullanici_id) where kullanici_id is not null;
create index if not exists cari_kullanici_idx on public.cari (kullanici_id) where kullanici_id is not null;
create index if not exists cari_vergi_no_idx on public.cari (tenant_id, vergi_no) where vergi_no is not null;
alter table public.cari enable row level security;
revoke all on table public.cari from public, anon, authenticated;
grant select on table public.cari to authenticated;
grant insert (tenant_id, tur, unvan, kisa_ad, vergi_dairesi, vergi_no, efatura, senaryo, e_irsaliye, bayi, sektor, web, ana_cari_id, kanal,
              teslim, uyari, roller, grup, para, sorumlu_id, etiket, aciklama, pasif, fatura_unvan, fatura_eposta, fatura_etiket)
  on table public.cari to authenticated;
grant update (tur, unvan, kisa_ad, vergi_dairesi, vergi_no, efatura, senaryo, e_irsaliye, bayi, sektor, web, ana_cari_id, kanal,
              teslim, uyari, roller, grup, para, sorumlu_id, etiket, aciklama, pasif, fatura_unvan, fatura_eposta, fatura_etiket)
  on table public.cari to authenticated;
drop policy if exists cari_okuma on public.cari;
create policy cari_okuma on public.cari
  for select to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'gor')));
drop policy if exists cari_ekle on public.cari;
create policy cari_ekle on public.cari
  for insert to authenticated
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'ekle')));
drop policy if exists cari_degistir on public.cari;
create policy cari_degistir on public.cari
  for update to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'degistir')))
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'degistir')));
-- Tetikler: BEFORE'lar ada göre sıralanır (cari_agac_tg, cari_kod_tg ikisi de kiracı kapısıyla başlar, kullanıcı kapısından önce).
drop trigger if exists cari_agac_tg on public.cari;
create trigger cari_agac_tg before insert or update of ana_cari_id on public.cari
  for each row execute function public.erp_agac_dongu_kapisi();
drop trigger if exists cari_kod_tg on public.cari;
create trigger cari_kod_tg before insert or update of kod on public.cari
  for each row execute function public.erp_kod_tetigi('cari');
drop trigger if exists cari_kullanici_kiraci_tg on public.cari;
create trigger cari_kullanici_kiraci_tg before insert or update of tenant_id, sorumlu_id, kullanici_id on public.cari
  for each row execute function public.erp_kullanici_kiraci_kapisi();
drop trigger if exists cari_updated_at_tg on public.cari;
create trigger cari_updated_at_tg before update on public.cari
  for each row execute function public.set_updated_at();
drop trigger if exists cari_finans_tohumu_tg on public.cari;
create trigger cari_finans_tohumu_tg after insert on public.cari
  for each row execute function public.erp_cari_finans_tohumu();
drop trigger if exists denetim_izi_cari on public.cari;
create trigger denetim_izi_cari after insert or update or delete on public.cari
  for each row execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=son4');

-- ─── cari_finans ───────────────────────────────────────────────────────────
-- Finans sınıfı: istemciye hiçbir grant yok, restrictive yasak politikası, erişim yalnız DEFINER RPC (cari_finans_*, cari_blokaj_mi,
-- cari_risk_ozet_oku, cari_kimlik_oku). Satırı cari INSERT'inden sonra erp_cari_finans_tohumu açar ("cari var, finansı yok" doğmaz).
create table if not exists public.cari_finans (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  cari_id uuid not null,
  vade_gun integer,
  odeme text,
  risk_limiti numeric(18, 4),
  blokaj boolean not null default false,
  blokaj_neden text,
  muhasebe_kodu text,
  tevkifat text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cari_finans_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint cari_finans_tenant_id_uq unique (tenant_id, id),
  constraint cari_finans_cari_uq unique (tenant_id, cari_id),
  constraint cari_finans_cari_fk foreign key (tenant_id, cari_id) references public.cari (tenant_id, id) on delete cascade,
  constraint cari_finans_vade_ck check (vade_gun >= 0),
  constraint cari_finans_odeme_ck check (odeme in ('pesin', 'havale', 'cek', 'senet', 'kart')),
  constraint cari_finans_risk_ck check (risk_limiti > 0),
  constraint cari_finans_metin_ck check (
    (blokaj_neden is null or (btrim(blokaj_neden) <> '' and char_length(blokaj_neden) <= 2000))
    and (muhasebe_kodu is null or (btrim(muhasebe_kodu) <> '' and char_length(muhasebe_kodu) <= 200))
    and (tevkifat is null or (btrim(tevkifat) <> '' and char_length(tevkifat) <= 200))
  )
);
comment on table public.cari_finans is 'Cari finans alanları (vade, ödeme, risk limiti, blokaj, muhasebe kodu, tevkifat; cari başına tek satır). İstemciye grant YOK, restrictive yasak politikası; erişim yalnız DEFINER RPC (okuma cari.onayla ya da muhasebe.gor, yazma cari.onayla). updated_at iyimser kilit belirtecidir. ALT-307 ERP-1b.';
alter table public.cari_finans enable row level security;
revoke all on table public.cari_finans from public, anon, authenticated;
drop policy if exists cari_finans_istemci_yasak on public.cari_finans;
create policy cari_finans_istemci_yasak on public.cari_finans
  as restrictive for all to anon, authenticated
  using (false) with check (false);
drop trigger if exists cari_finans_updated_at_tg on public.cari_finans;
create trigger cari_finans_updated_at_tg before update on public.cari_finans
  for each row execute function public.set_updated_at();
drop trigger if exists denetim_izi_cari_finans on public.cari_finans;
create trigger denetim_izi_cari_finans after insert or update or delete on public.cari_finans
  for each row execute function public.denetim_izi_yaz();

-- ─── cari_yetkili ──────────────────────────────────────────────────────────
-- Kaynak: cari.ts CariYetkili. Cari başına EN ÇOK BİR birincil (kısmi tekil indeks; hiç birincil olmaması geçerli). Servis sözleşmesi:
-- birincili değiştirirken önce eskiyi düşürüp sonra yenisini işaretler (kısmi tekil indeks ertelenemez).
create table if not exists public.cari_yetkili (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  cari_id uuid not null,
  ad text,
  unvan text,
  tel text,
  eposta text,
  birincil boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cari_yetkili_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint cari_yetkili_tenant_id_uq unique (tenant_id, id),
  constraint cari_yetkili_cari_fk foreign key (tenant_id, cari_id) references public.cari (tenant_id, id) on delete cascade,
  constraint cari_yetkili_eposta_ck check (eposta ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' and char_length(eposta) <= 320),
  constraint cari_yetkili_tel_ck check (tel ~ '^[0-9[:space:]()+-]+$' and length(regexp_replace(tel, '[^0-9]', '', 'g')) >= 10 and char_length(tel) <= 40),
  constraint cari_yetkili_metin_ck check (
    (ad is null or (btrim(ad) <> '' and char_length(ad) <= 200))
    and (unvan is null or (btrim(unvan) <> '' and char_length(unvan) <= 200))
  )
);
comment on table public.cari_yetkili is 'Cari yetkilileri (ad, unvan, telefon, e-posta); cari başına en çok bir birincil. İş ilişkisi içindeki üçüncü kişi verisi: saklama süresi kararı OPS-748 (Mevzuat) bekliyor. ALT-307 ERP-1b.';
-- Destek indeksi (bileşik FK ve CASCADE taraması): kısmi tekil indeks `where birincil` her cari sorgusunu karşılamaz.
create index if not exists cari_yetkili_cari_idx on public.cari_yetkili (tenant_id, cari_id);
create unique index if not exists cari_yetkili_birincil_uq on public.cari_yetkili (tenant_id, cari_id) where birincil;
alter table public.cari_yetkili enable row level security;
revoke all on table public.cari_yetkili from public, anon, authenticated;
grant select on table public.cari_yetkili to authenticated;
grant insert (tenant_id, cari_id, ad, unvan, tel, eposta, birincil) on table public.cari_yetkili to authenticated;
grant update (ad, unvan, tel, eposta, birincil) on table public.cari_yetkili to authenticated;
grant delete on table public.cari_yetkili to authenticated;
drop policy if exists cari_yetkili_okuma on public.cari_yetkili;
create policy cari_yetkili_okuma on public.cari_yetkili
  for select to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'gor')));
drop policy if exists cari_yetkili_ekle on public.cari_yetkili;
create policy cari_yetkili_ekle on public.cari_yetkili
  for insert to authenticated
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'ekle')));
drop policy if exists cari_yetkili_degistir on public.cari_yetkili;
create policy cari_yetkili_degistir on public.cari_yetkili
  for update to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'degistir')))
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'degistir')));
-- DELETE: kartı düzenlerken satır çıkarmak `degistir` eylemidir (`sil` eylemi varlık silmedir).
drop policy if exists cari_yetkili_sil on public.cari_yetkili;
create policy cari_yetkili_sil on public.cari_yetkili
  for delete to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'degistir')));
drop trigger if exists cari_yetkili_updated_at_tg on public.cari_yetkili;
create trigger cari_yetkili_updated_at_tg before update on public.cari_yetkili
  for each row execute function public.set_updated_at();
drop trigger if exists denetim_izi_cari_yetkili on public.cari_yetkili;
create trigger denetim_izi_cari_yetkili after insert or update or delete on public.cari_yetkili
  for each row execute function public.denetim_izi_yaz();

-- ─── cari_adres ────────────────────────────────────────────────────────────
-- Birincil kural (OPS 15 Aralık, kesin): cari başına EN ÇOK BİR birincil adres (kısmi tekil indeks). Adres girilmemiş cari geçerlidir ve
-- adresi olup birincili olmayan cari de geçerlidir ("tam bir" istenmedi; o ertelenmiş kısıt ya da tetik gerektirirdi).
create table if not exists public.cari_adres (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  cari_id uuid not null,
  tur text not null,
  ad text,
  adres text,
  posta_kodu text,
  ilce text,
  il text,
  ulke text default 'Türkiye',
  birincil boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cari_adres_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint cari_adres_tenant_id_uq unique (tenant_id, id),
  constraint cari_adres_cari_fk foreign key (tenant_id, cari_id) references public.cari (tenant_id, id) on delete cascade,
  constraint cari_adres_tur_ck check (tur in ('fatura', 'sevk', 'santiye')),
  constraint cari_adres_metin_ck check (
    (ad is null or (btrim(ad) <> '' and char_length(ad) <= 200))
    and (posta_kodu is null or (btrim(posta_kodu) <> '' and char_length(posta_kodu) <= 200))
    and (ilce is null or (btrim(ilce) <> '' and char_length(ilce) <= 200))
    and (il is null or (btrim(il) <> '' and char_length(il) <= 200))
    and (ulke is null or (btrim(ulke) <> '' and char_length(ulke) <= 200))
    and (adres is null or (btrim(adres) <> '' and char_length(adres) <= 2000))
  )
);
comment on table public.cari_adres is 'Cari adresleri (fatura, sevk, şantiye); cari başına en çok bir birincil adres. Üçüncü kişi verisi: saklama süresi kararı OPS-748 (Mevzuat) bekliyor. ALT-307 ERP-1b.';
create index if not exists cari_adres_cari_idx on public.cari_adres (tenant_id, cari_id);
create unique index if not exists cari_adres_birincil_uq on public.cari_adres (tenant_id, cari_id) where birincil;
alter table public.cari_adres enable row level security;
revoke all on table public.cari_adres from public, anon, authenticated;
grant select on table public.cari_adres to authenticated;
grant insert (tenant_id, cari_id, tur, ad, adres, posta_kodu, ilce, il, ulke, birincil) on table public.cari_adres to authenticated;
grant update (tur, ad, adres, posta_kodu, ilce, il, ulke, birincil) on table public.cari_adres to authenticated;
grant delete on table public.cari_adres to authenticated;
drop policy if exists cari_adres_okuma on public.cari_adres;
create policy cari_adres_okuma on public.cari_adres
  for select to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'gor')));
drop policy if exists cari_adres_ekle on public.cari_adres;
create policy cari_adres_ekle on public.cari_adres
  for insert to authenticated
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'ekle')));
drop policy if exists cari_adres_degistir on public.cari_adres;
create policy cari_adres_degistir on public.cari_adres
  for update to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'degistir')))
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'degistir')));
drop policy if exists cari_adres_sil on public.cari_adres;
create policy cari_adres_sil on public.cari_adres
  for delete to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'degistir')));
drop trigger if exists cari_adres_updated_at_tg on public.cari_adres;
create trigger cari_adres_updated_at_tg before update on public.cari_adres
  for each row execute function public.set_updated_at();
drop trigger if exists denetim_izi_cari_adres on public.cari_adres;
create trigger denetim_izi_cari_adres after insert or update or delete on public.cari_adres
  for each row execute function public.denetim_izi_yaz();

-- ─── cari_banka ────────────────────────────────────────────────────────────
-- Finans sınıfı (istemciye grant yok). IBAN tabloda TAM saklanır (ödeme için gerekir) ve yetkili RPC çağıranına tam döner; maskeleme
-- yalnız denetim izindedir (denetim_izi_maskeli_yaz, maske:iban=ilk4_son4). IBAN uzunluğu 15..34 karakter (ISO 13616 aralığı: en kısa 15, en uzun 34; kısa ya da boş değer maskeyi anlamsız kılar); sağlama toplamı yok.
create table if not exists public.cari_banka (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  cari_id uuid not null,
  banka text,
  sube text,
  iban text,
  para text not null default 'TRY',
  birincil boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cari_banka_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint cari_banka_tenant_id_uq unique (tenant_id, id),
  constraint cari_banka_cari_fk foreign key (tenant_id, cari_id) references public.cari (tenant_id, id) on delete cascade,
  constraint cari_banka_para_ck check (para in ('TRY', 'USD', 'EUR')),
  constraint cari_banka_iban_ck check (btrim(iban) <> '' and char_length(iban) between 15 and 34),
  constraint cari_banka_metin_ck check (
    (banka is null or (btrim(banka) <> '' and char_length(banka) <= 200))
    and (sube is null or (btrim(sube) <> '' and char_length(sube) <= 200))
  )
);
comment on table public.cari_banka is 'Cari banka hesapları (finans sınıfı): istemciye grant YOK, restrictive yasak politikası; erişim yalnız DEFINER RPC (okuma cari.onayla ya da muhasebe.gor, yazma cari.onayla). IBAN tam saklanır, denetim izine ilk 4 + son 4 maskeli yazılır; cari başına en çok bir birincil. ALT-307 ERP-1b.';
create index if not exists cari_banka_cari_idx on public.cari_banka (tenant_id, cari_id);
create unique index if not exists cari_banka_birincil_uq on public.cari_banka (tenant_id, cari_id) where birincil;
alter table public.cari_banka enable row level security;
revoke all on table public.cari_banka from public, anon, authenticated;
drop policy if exists cari_banka_istemci_yasak on public.cari_banka;
create policy cari_banka_istemci_yasak on public.cari_banka
  as restrictive for all to anon, authenticated
  using (false) with check (false);
drop trigger if exists cari_banka_updated_at_tg on public.cari_banka;
create trigger cari_banka_updated_at_tg before update on public.cari_banka
  for each row execute function public.set_updated_at();
drop trigger if exists denetim_izi_cari_banka on public.cari_banka;
create trigger denetim_izi_cari_banka after insert or update or delete on public.cari_banka
  for each row execute function public.denetim_izi_maskeli_yaz('maske:iban=ilk4_son4');

-- ─── cari_teminat ──────────────────────────────────────────────────────────
-- Finans sınıfı (istemciye grant yok). Kaynak: prototip cari.js:18 (çek, senet, mektup, nakit, ipotek).
create table if not exists public.cari_teminat (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  cari_id uuid not null,
  tur text not null,
  tutar numeric(18, 4),
  para text not null default 'TRY',
  vade date,
  aciklama text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cari_teminat_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint cari_teminat_tenant_id_uq unique (tenant_id, id),
  constraint cari_teminat_cari_fk foreign key (tenant_id, cari_id) references public.cari (tenant_id, id) on delete cascade,
  constraint cari_teminat_tur_ck check (tur in ('cek', 'senet', 'mektup', 'nakit', 'ipotek')),
  constraint cari_teminat_tutar_ck check (tutar >= 0),
  constraint cari_teminat_para_ck check (para in ('TRY', 'USD', 'EUR')),
  constraint cari_teminat_metin_ck check (aciklama is null or (btrim(aciklama) <> '' and char_length(aciklama) <= 2000))
);
comment on table public.cari_teminat is 'Cari teminatları (çek, senet, mektup, nakit, ipotek; finans sınıfı): istemciye grant YOK, restrictive yasak politikası; erişim yalnız DEFINER RPC (okuma cari.onayla ya da muhasebe.gor, yazma cari.onayla). ALT-307 ERP-1b.';
create index if not exists cari_teminat_cari_idx on public.cari_teminat (tenant_id, cari_id);
alter table public.cari_teminat enable row level security;
revoke all on table public.cari_teminat from public, anon, authenticated;
drop policy if exists cari_teminat_istemci_yasak on public.cari_teminat;
create policy cari_teminat_istemci_yasak on public.cari_teminat
  as restrictive for all to anon, authenticated
  using (false) with check (false);
drop trigger if exists cari_teminat_updated_at_tg on public.cari_teminat;
create trigger cari_teminat_updated_at_tg before update on public.cari_teminat
  for each row execute function public.set_updated_at();
drop trigger if exists denetim_izi_cari_teminat on public.cari_teminat;
create trigger denetim_izi_cari_teminat after insert or update or delete on public.cari_teminat
  for each row execute function public.denetim_izi_yaz();

-- ─── yer ───────────────────────────────────────────────────────────────────
-- Kaynak: prototip proje.js:9 (yer türleri). Ağaç: ust_id, bileşik FK ON DELETE RESTRICT (içinde yer olan yer silinmez), döngü tetiği.
create table if not exists public.yer (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  ad text not null,
  tur text not null default 'diger',
  ust_id uuid,
  il text,
  ilce text,
  adres text,
  aciklama text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint yer_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint yer_tenant_id_uq unique (tenant_id, id),
  constraint yer_tenant_kod_uq unique (tenant_id, kod),
  constraint yer_ust_fk foreign key (tenant_id, ust_id) references public.yer (tenant_id, id) on delete restrict,
  constraint yer_kod_ck check (kod ~ '^Y-[0-9]{4,9}$'),
  constraint yer_ad_ck check (btrim(ad) <> '' and char_length(ad) <= 200),
  constraint yer_tur_ck check (tur in ('avm', 'otel', 'restoran', 'ofis', 'hastane', 'fabrika', 'konut', 'okul', 'diger')),
  constraint yer_ust_ck check (ust_id <> id),
  constraint yer_metin_ck check (
    (il is null or (btrim(il) <> '' and char_length(il) <= 200))
    and (ilce is null or (btrim(ilce) <> '' and char_length(ilce) <= 200))
    and (adres is null or (btrim(adres) <> '' and char_length(adres) <= 2000))
    and (aciklama is null or (btrim(aciklama) <> '' and char_length(aciklama) <= 2000))
  )
);
comment on table public.yer is 'Yer (AVM, otel, hastane...): ağaç yapılı (ust_id), kod yalnız tetikle (Y-0001). İçinde yer ya da projesi olan yer silinmez (FK RESTRICT). Satış modülü yetkisinde. ALT-307 ERP-1b.';
create index if not exists yer_ust_idx on public.yer (tenant_id, ust_id) where ust_id is not null;
alter table public.yer enable row level security;
revoke all on table public.yer from public, anon, authenticated;
grant select on table public.yer to authenticated;
grant insert (tenant_id, tur, ad, ust_id, il, ilce, adres, aciklama) on table public.yer to authenticated;
grant update (tur, ad, ust_id, il, ilce, adres, aciklama) on table public.yer to authenticated;
grant delete on table public.yer to authenticated;
drop policy if exists yer_okuma on public.yer;
create policy yer_okuma on public.yer
  for select to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'gor')));
drop policy if exists yer_ekle on public.yer;
create policy yer_ekle on public.yer
  for insert to authenticated
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'ekle')));
drop policy if exists yer_degistir on public.yer;
create policy yer_degistir on public.yer
  for update to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'degistir')))
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'degistir')));
drop policy if exists yer_sil on public.yer;
create policy yer_sil on public.yer
  for delete to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'sil')));
drop trigger if exists yer_agac_tg on public.yer;
create trigger yer_agac_tg before insert or update of ust_id on public.yer
  for each row execute function public.erp_agac_dongu_kapisi();
drop trigger if exists yer_kod_tg on public.yer;
create trigger yer_kod_tg before insert or update of kod on public.yer
  for each row execute function public.erp_kod_tetigi('yer');
drop trigger if exists yer_updated_at_tg on public.yer;
create trigger yer_updated_at_tg before update on public.yer
  for each row execute function public.set_updated_at();
drop trigger if exists denetim_izi_yer on public.yer;
create trigger denetim_izi_yer after insert or update or delete on public.yer
  for each row execute function public.denetim_izi_yaz();

-- ─── proje ─────────────────────────────────────────────────────────────────
-- Yalnız ofisin Satış Projesi (quote-standard.md §2); müşterinin yaşayan proje listesi user_projects'te kalır. Kaynak: prototip proje.js:14-21.
-- Silme: hiçbir istemci rolüne DELETE grant'i yok (teklif bağı gelmeden "teklifi olan proje silinmez" uygulanamaz); silme yerine durum = iptal.
create table if not exists public.proje (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  kod text not null,
  ad text not null,
  aciklama text,
  asama text not null default 'ihale',
  durum text not null default 'acik',
  sorumlu_id uuid,
  kapanis date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint proje_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint proje_tenant_id_uq unique (tenant_id, id),
  constraint proje_tenant_kod_uq unique (tenant_id, kod),
  constraint proje_sorumlu_fk foreign key (sorumlu_id) references public.user_profiles (id) on delete set null,
  constraint proje_kod_ck check (kod ~ '^P-[0-9]{4,9}$'),
  constraint proje_ad_ck check (btrim(ad) <> '' and char_length(ad) <= 200),
  constraint proje_asama_ck check (asama in ('ihale', 'tasarim', 'uygulama', 'tamamlandi')),
  constraint proje_durum_ck check (durum in ('acik', 'kazanildi', 'kaybedildi', 'iptal')),
  constraint proje_metin_ck check (aciklama is null or (btrim(aciklama) <> '' and char_length(aciklama) <= 2000))
);
comment on table public.proje is 'Ofis Satış Projesi (müşteri projesi user_projects''te kalır). kod yalnız tetikle (P-0001). durum: yalnız kazanildi''dan çıkış yasak (tetik). DELETE grant''i yok; silme yerine durum = iptal. ALT-307 ERP-1b.';
create index if not exists proje_durum_idx on public.proje (tenant_id, durum);
create index if not exists proje_sorumlu_idx on public.proje (sorumlu_id) where sorumlu_id is not null;
alter table public.proje enable row level security;
revoke all on table public.proje from public, anon, authenticated;
grant select on table public.proje to authenticated;
grant insert (tenant_id, ad, aciklama, asama, sorumlu_id, kapanis) on table public.proje to authenticated;
grant update (ad, aciklama, asama, durum, sorumlu_id, kapanis) on table public.proje to authenticated;
drop policy if exists proje_okuma on public.proje;
create policy proje_okuma on public.proje
  for select to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'gor')));
drop policy if exists proje_ekle on public.proje;
create policy proje_ekle on public.proje
  for insert to authenticated
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'ekle')));
drop policy if exists proje_degistir on public.proje;
create policy proje_degistir on public.proje
  for update to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'degistir')))
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'degistir')));
drop trigger if exists proje_durum_tg on public.proje;
create trigger proje_durum_tg before update on public.proje
  for each row execute function public.erp_proje_durum_tetigi();
drop trigger if exists proje_kod_tg on public.proje;
create trigger proje_kod_tg before insert or update of kod on public.proje
  for each row execute function public.erp_kod_tetigi('proje');
drop trigger if exists proje_kullanici_kiraci_tg on public.proje;
create trigger proje_kullanici_kiraci_tg before insert or update of tenant_id, sorumlu_id on public.proje
  for each row execute function public.erp_kullanici_kiraci_kapisi();
drop trigger if exists proje_updated_at_tg on public.proje;
create trigger proje_updated_at_tg before update on public.proje
  for each row execute function public.set_updated_at();
drop trigger if exists denetim_izi_proje on public.proje;
create trigger denetim_izi_proje after insert or update or delete on public.proje
  for each row execute function public.denetim_izi_yaz();

-- ─── proje_yer ─────────────────────────────────────────────────────────────
-- Projenin yerleri. id yalnız denetim satırı row_pk alsın diye vardır. UPDATE yok (sil-ekle): yer_id değişimi yeni satırdır.
create table if not exists public.proje_yer (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  proje_id uuid not null,
  yer_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint proje_yer_tenant_fk foreign key (tenant_id) references public.tenants (id),
  constraint proje_yer_tenant_id_uq unique (tenant_id, id),
  constraint proje_yer_uq unique (tenant_id, proje_id, yer_id),
  constraint proje_yer_proje_fk foreign key (tenant_id, proje_id) references public.proje (tenant_id, id) on delete cascade,
  constraint proje_yer_yer_fk foreign key (tenant_id, yer_id) references public.yer (tenant_id, id) on delete restrict
);
comment on table public.proje_yer is 'Projenin yerleri (proje ↔ yer). Yer silinirken RESTRICT; proje silinirse satırlar düşer. UPDATE yok (sil-ekle). ALT-307 ERP-1b.';
create index if not exists proje_yer_yer_idx on public.proje_yer (tenant_id, yer_id);
alter table public.proje_yer enable row level security;
revoke all on table public.proje_yer from public, anon, authenticated;
grant select on table public.proje_yer to authenticated;
grant insert (tenant_id, proje_id, yer_id) on table public.proje_yer to authenticated;
grant delete on table public.proje_yer to authenticated;
drop policy if exists proje_yer_okuma on public.proje_yer;
create policy proje_yer_okuma on public.proje_yer
  for select to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'gor')));
drop policy if exists proje_yer_ekle on public.proje_yer;
create policy proje_yer_ekle on public.proje_yer
  for insert to authenticated
  with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'ekle')));
drop policy if exists proje_yer_sil on public.proje_yer;
create policy proje_yer_sil on public.proje_yer
  for delete to authenticated
  using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('satis', 'degistir')));
drop trigger if exists proje_yer_updated_at_tg on public.proje_yer;
create trigger proje_yer_updated_at_tg before update on public.proje_yer
  for each row execute function public.set_updated_at();
drop trigger if exists denetim_izi_proje_yer on public.proje_yer;
create trigger denetim_izi_proje_yer after insert or update or delete on public.proje_yer
  for each row execute function public.denetim_izi_yaz();

-- ═════════════════════════════════════════════════════════════════════════════
-- 3) RPC'LER (finans okuma/yazma, satışçı özeti, kimlik) VE İÇ FONKSİYON
-- ═════════════════════════════════════════════════════════════════════════════
-- Hepsi SECURITY DEFINER, set search_path = '', tam nitelikli adlar. İşlem sırası dosya başında. Hata iletilerinde satır DEĞERİ yoktur
-- (PG günlüğüne IBAN ya da TCKN düşmesin). Kapı `where`'e gömülmez: yetkisiz çağıran 42501 alır (0 satır değil).

-- ─── cari_finans_oku: seçili carilerin finans alanları ────────────────────
create or replace function public.cari_finans_oku(p_cari_idler uuid[])
returns table (
  cari_id uuid, kod text, unvan text, vade_gun integer, odeme text, risk_limiti numeric, blokaj boolean,
  blokaj_neden text, muhasebe_kodu text, tevkifat text, updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $f$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_finans_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_finans_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_idler is null or cardinality(p_cari_idler) = 0 or cardinality(p_cari_idler) > 200 then
    raise exception 'cari_finans_oku: p_cari_idler 1..200 eleman olmali' using errcode = '22023';
  end if;
  return query
  select f.cari_id, c.kod, c.unvan, f.vade_gun, f.odeme, f.risk_limiti, f.blokaj, f.blokaj_neden, f.muhasebe_kodu, f.tevkifat, f.updated_at
    from public.cari_finans f
    join public.cari c on c.tenant_id = f.tenant_id and c.id = f.cari_id
   where f.tenant_id = v_kiraci and f.cari_id = any (p_cari_idler)
   order by c.kod collate "C";
end
$f$;
comment on function public.cari_finans_oku(uuid[]) is
  'Finans okuma (cari.onayla ya da muhasebe.gor): seçili carilerin finans alanları (kod, unvan dahil). Yetkisiz 42501; dizi NULL/boş/200''den büyük 22023; yabancı ya da olmayan kimlik 0 satır. ALT-307 ERP-1b.';
revoke all on function public.cari_finans_oku(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.cari_finans_oku(uuid[]) to authenticated;

-- ─── cari_finans_liste: kod sırasıyla sayfalı finans listesi ──────────────
-- Muhasebe rolü cari tablosuna giremez; bu, finans listesinin kendisidir. Sıra sözlüksel (collate "C"): C-10000, C-9999'dan önce gelir ve tutarlıdır.
create or replace function public.cari_finans_liste(p_limit integer, p_sonra_kod text)
returns table (
  cari_id uuid, kod text, unvan text, vade_gun integer, odeme text, risk_limiti numeric, blokaj boolean,
  blokaj_neden text, muhasebe_kodu text, tevkifat text, updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $f$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_finans_liste: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_finans_liste: yetki yok' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 200 then
    raise exception 'cari_finans_liste: p_limit 1..200 olmali' using errcode = '22023';
  end if;
  if p_sonra_kod is not null and char_length(p_sonra_kod) > 20 then
    raise exception 'cari_finans_liste: p_sonra_kod cok uzun' using errcode = '22023';
  end if;
  return query
  select f.cari_id, c.kod, c.unvan, f.vade_gun, f.odeme, f.risk_limiti, f.blokaj, f.blokaj_neden, f.muhasebe_kodu, f.tevkifat, f.updated_at
    from public.cari_finans f
    join public.cari c on c.tenant_id = f.tenant_id and c.id = f.cari_id
   where f.tenant_id = v_kiraci
     and (p_sonra_kod is null or c.kod collate "C" > p_sonra_kod collate "C")
   order by c.kod collate "C"
   limit p_limit;
end
$f$;
comment on function public.cari_finans_liste(integer, text) is
  'Finans listesi (cari.onayla ya da muhasebe.gor): kod sırasıyla (collate C) anahtar kümeli sayfalama; p_limit 1..200. Yetkisiz 42501; p_limit geçersiz 22023. ALT-307 ERP-1b.';
revoke all on function public.cari_finans_liste(integer, text) from public, anon, authenticated, service_role;
grant execute on function public.cari_finans_liste(integer, text) to authenticated;

-- ─── cari_finans_yaz: tüm finans formunu tek birim olarak yazar ───────────
-- NULL = alanı boşalt (p_blokaj hariç: NOT NULL). p_beklenen = çağıranın okuduğu updated_at: milisaniyeye kırpılarak karşılaştırılır
-- (now() mikrosaniye taşır, JavaScript belirteci milisaniyeye kırpar; kırpma olmasa her yazma 40001 olurdu). Aynı milisaniyedeki iki yazma
-- ayırt edilemez (bilinen, kabul). Uyuşmazlık 40001: bu RPC ailesinde "eşzamanlı değişiklik, yeniden oku ve dene" (maliyet_yenile aynı kodu
-- başka anlamda kullanır: kod RPC adıyla yorumlanır; sözlük rls-yetki-karari-standard.md §10).
create or replace function public.cari_finans_yaz(
  p_cari_id uuid, p_beklenen timestamptz, p_vade_gun integer, p_odeme text, p_risk_limiti numeric,
  p_blokaj boolean, p_blokaj_neden text, p_muhasebe_kodu text, p_tevkifat text
)
returns table (
  cari_id uuid, kod text, unvan text, vade_gun integer, odeme text, risk_limiti numeric, blokaj boolean,
  blokaj_neden text, muhasebe_kodu text, tevkifat text, updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $f$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
  v_guncel timestamptz;
begin
  if v_kiraci is null then
    raise exception 'cari_finans_yaz: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_finans_yaz: yetki yok' using errcode = '42501';
  end if;
  -- Argüman: zorunlu NULL 22004; CHECK'in yanında RPC içinde de doğrulanır (ihlal PG günlüğüne satır dökmeden 22023 olur).
  if p_cari_id is null or p_beklenen is null or p_blokaj is null then
    raise exception 'cari_finans_yaz: zorunlu arguman bos' using errcode = '22004';
  end if;
  if p_vade_gun is not null and p_vade_gun < 0 then
    raise exception 'cari_finans_yaz: vade_gun negatif olamaz' using errcode = '22023';
  end if;
  if p_odeme is not null and p_odeme not in ('pesin', 'havale', 'cek', 'senet', 'kart') then
    raise exception 'cari_finans_yaz: odeme degeri gecersiz' using errcode = '22023';
  end if;
  if p_risk_limiti is not null and (p_risk_limiti <= 0 or p_risk_limiti >= 100000000000000) then
    raise exception 'cari_finans_yaz: risk_limiti aralik disi' using errcode = '22023';
  end if;
  if p_blokaj_neden is not null and (btrim(p_blokaj_neden) = '' or char_length(p_blokaj_neden) > 2000) then
    raise exception 'cari_finans_yaz: blokaj_neden gecersiz' using errcode = '22023';
  end if;
  if p_muhasebe_kodu is not null and (btrim(p_muhasebe_kodu) = '' or char_length(p_muhasebe_kodu) > 200) then
    raise exception 'cari_finans_yaz: muhasebe_kodu gecersiz' using errcode = '22023';
  end if;
  if p_tevkifat is not null and (btrim(p_tevkifat) = '' or char_length(p_tevkifat) > 200) then
    raise exception 'cari_finans_yaz: tevkifat gecersiz' using errcode = '22023';
  end if;

  select f.updated_at into v_guncel
    from public.cari_finans f
   where f.tenant_id = v_kiraci and f.cari_id = p_cari_id
     for update;
  if not found then
    raise exception 'cari_finans_yaz: kayit yok' using errcode = 'P0002';
  end if;
  if date_trunc('milliseconds', v_guncel) is distinct from date_trunc('milliseconds', p_beklenen) then
    raise exception 'cari_finans_yaz: eszamanli degisiklik, yeniden okuyun' using errcode = '40001';
  end if;

  update public.cari_finans f
     set vade_gun = p_vade_gun, odeme = p_odeme, risk_limiti = p_risk_limiti, blokaj = p_blokaj,
         blokaj_neden = p_blokaj_neden, muhasebe_kodu = p_muhasebe_kodu, tevkifat = p_tevkifat
   where f.tenant_id = v_kiraci and f.cari_id = p_cari_id;

  return query
  select f.cari_id, c.kod, c.unvan, f.vade_gun, f.odeme, f.risk_limiti, f.blokaj, f.blokaj_neden, f.muhasebe_kodu, f.tevkifat, f.updated_at
    from public.cari_finans f
    join public.cari c on c.tenant_id = f.tenant_id and c.id = f.cari_id
   where f.tenant_id = v_kiraci and f.cari_id = p_cari_id;
end
$f$;
comment on function public.cari_finans_yaz(uuid, timestamptz, integer, text, numeric, boolean, text, text, text) is
  'Finans yazma (cari.onayla): tüm finans formunu yazar; p_beklenen (milisaniyeye kırpılmış updated_at) uyuşmazsa 40001; cari yok ya da yabancı P0002; yetkisiz 42501; değer doğrulaması 22023/22004. ALT-307 ERP-1b.';
revoke all on function public.cari_finans_yaz(uuid, timestamptz, integer, text, numeric, boolean, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.cari_finans_yaz(uuid, timestamptz, integer, text, numeric, boolean, text, text, text) to authenticated;

-- ─── cari_blokaj_mi: satışçı için yalnız blokaj bayrağı ───────────────────
create or replace function public.cari_blokaj_mi(p_cari_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.erp_kiracim();
  v_blokaj boolean;
begin
  if v_kiraci is null then
    raise exception 'cari_blokaj_mi: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'gor') then
    raise exception 'cari_blokaj_mi: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null then
    raise exception 'cari_blokaj_mi: p_cari_id bos' using errcode = '22004';
  end if;
  select f.blokaj into v_blokaj
    from public.cari_finans f
   where f.tenant_id = v_kiraci and f.cari_id = p_cari_id;
  return v_blokaj;
end
$f$;
comment on function public.cari_blokaj_mi(uuid) is
  'Satışçı özeti (cari.gor): yalnız blokaj bayrağı (boolean); cari bu kiracıda yoksa ya da yabancıysa NULL. Başka finans alanı DÖNMEZ. ALT-307 ERP-1b.';
revoke all on function public.cari_blokaj_mi(uuid) from public, anon, authenticated, service_role;
grant execute on function public.cari_blokaj_mi(uuid) to authenticated;

-- ─── cari_risk_ozet_oku: satışçı için risk limiti ve kullanım oranı ───────
-- OPS 15 Aralık (kesin): cariyi görebilen herkes görür; asıl sınır öbür finans alanlarının kapalı kalmasıdır. kullanim_orani şimdilik NULL
-- (oran bakiyeye ve belge toplamlarına bağlıdır: ERP-3 türetince dolar). Dönüş sütun kümesi bir testle SABİTTİR: kimse sessizce blokaj, vade vb. ekleyemez.
create or replace function public.cari_risk_ozet_oku(p_cari_idler uuid[])
returns table (cari_id uuid, risk_limiti numeric, kullanim_orani integer)
language plpgsql
stable
security definer
set search_path = ''
as $f$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_risk_ozet_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'gor') then
    raise exception 'cari_risk_ozet_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_idler is null or cardinality(p_cari_idler) = 0 or cardinality(p_cari_idler) > 200 then
    raise exception 'cari_risk_ozet_oku: p_cari_idler 1..200 eleman olmali' using errcode = '22023';
  end if;
  return query
  select c.id, f.risk_limiti, null::integer
    from public.cari c
    left join public.cari_finans f on f.tenant_id = c.tenant_id and f.cari_id = c.id
   where c.tenant_id = v_kiraci and c.id = any (p_cari_idler)
   order by c.kod collate "C";
end
$f$;
comment on function public.cari_risk_ozet_oku(uuid[]) is
  'Satışçı özeti (cari.gor): (cari_id, risk_limiti, kullanim_orani); kullanim_orani şimdilik NULL (ERP-3 doldurur). Yabancı kimlik 0 satır. Dönüş sütun kümesi sabit. ALT-307 ERP-1b.';
revoke all on function public.cari_risk_ozet_oku(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.cari_risk_ozet_oku(uuid[]) to authenticated;

-- ─── cari_kimlik_oku: muhasebe için cari kimliği (kod, unvan) ─────────────
-- Muhasebe cari tablosuna giremez; banka ve teminat listesinde satırın hangi cariye ait olduğunu bilmek için. Ham cari satırı DÖNMEZ.
create or replace function public.cari_kimlik_oku(p_cari_idler uuid[])
returns table (cari_id uuid, kod text, unvan text)
language plpgsql
stable
security definer
set search_path = ''
as $f$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_kimlik_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_kimlik_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_idler is null or cardinality(p_cari_idler) = 0 or cardinality(p_cari_idler) > 200 then
    raise exception 'cari_kimlik_oku: p_cari_idler 1..200 eleman olmali' using errcode = '22023';
  end if;
  return query
  select c.id, c.kod, c.unvan
    from public.cari c
   where c.tenant_id = v_kiraci and c.id = any (p_cari_idler)
   order by c.kod collate "C";
end
$f$;
comment on function public.cari_kimlik_oku(uuid[]) is
  'Finans okuma kapısı (cari.onayla ya da muhasebe.gor): yalnız (cari_id, kod, unvan); ham cari satırı dönmez. ALT-307 ERP-1b.';
revoke all on function public.cari_kimlik_oku(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.cari_kimlik_oku(uuid[]) to authenticated;

-- ─── cari_banka_oku ───────────────────────────────────────────────────────
create or replace function public.cari_banka_oku(p_cari_id uuid)
returns table (id uuid, banka text, sube text, iban text, para text, birincil boolean, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $f$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_banka_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_banka_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null then
    raise exception 'cari_banka_oku: p_cari_id bos' using errcode = '22004';
  end if;
  return query
  select b.id, b.banka, b.sube, b.iban, b.para, b.birincil, b.updated_at
    from public.cari_banka b
   where b.tenant_id = v_kiraci and b.cari_id = p_cari_id
   order by b.birincil desc, b.created_at, b.id;
end
$f$;
comment on function public.cari_banka_oku(uuid) is
  'Finans okuma (cari.onayla ya da muhasebe.gor): carinin banka hesapları; IBAN TAM döner. Yabancı ya da olmayan cari 0 satır. ALT-307 ERP-1b.';
revoke all on function public.cari_banka_oku(uuid) from public, anon, authenticated, service_role;
grant execute on function public.cari_banka_oku(uuid) to authenticated;

-- ─── cari_banka_yaz: ekler (p_id NULL) ya da günceller ────────────────────
-- Güncelleme dalı `where id = p_id and tenant_id = v_kiraci and cari_id = p_cari_id`: başka carinin ya da kiracının satırı P0002.
-- p_birincil ise aynı işlemde carinin diğer birincilini düşürür; iki işlemin aynı anda birincil işaretlemesi kısmi tekil indekse takılır
-- ve 23505 döner (çevrilmez: istemci yeniden okuyup dener).
create or replace function public.cari_banka_yaz(
  p_cari_id uuid, p_id uuid, p_beklenen timestamptz, p_banka text, p_sube text, p_iban text, p_para text, p_birincil boolean
)
returns table (id uuid, banka text, sube text, iban text, para text, birincil boolean, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $f$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
  v_guncel timestamptz;
  v_id uuid;
begin
  if v_kiraci is null then
    raise exception 'cari_banka_yaz: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_banka_yaz: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null or p_para is null or p_birincil is null or (p_id is not null and p_beklenen is null) then
    raise exception 'cari_banka_yaz: zorunlu arguman bos' using errcode = '22004';
  end if;
  if p_banka is not null and (btrim(p_banka) = '' or char_length(p_banka) > 200) then
    raise exception 'cari_banka_yaz: banka gecersiz' using errcode = '22023';
  end if;
  if p_sube is not null and (btrim(p_sube) = '' or char_length(p_sube) > 200) then
    raise exception 'cari_banka_yaz: sube gecersiz' using errcode = '22023';
  end if;
  if p_iban is not null and (btrim(p_iban) = '' or char_length(p_iban) not between 15 and 34) then
    raise exception 'cari_banka_yaz: iban gecersiz' using errcode = '22023';
  end if;
  if p_para not in ('TRY', 'USD', 'EUR') then
    raise exception 'cari_banka_yaz: para gecersiz' using errcode = '22023';
  end if;
  if not exists (select 1 from public.cari c where c.tenant_id = v_kiraci and c.id = p_cari_id) then
    raise exception 'cari_banka_yaz: cari yok' using errcode = 'P0002';
  end if;

  if p_id is null then
    if p_birincil then
      update public.cari_banka b set birincil = false where b.tenant_id = v_kiraci and b.cari_id = p_cari_id and b.birincil;
    end if;
    insert into public.cari_banka as b (tenant_id, cari_id, banka, sube, iban, para, birincil)
    values (v_kiraci, p_cari_id, p_banka, p_sube, p_iban, p_para, p_birincil)
    returning b.id into v_id;
  else
    select b.updated_at into v_guncel
      from public.cari_banka b
     where b.id = p_id and b.tenant_id = v_kiraci and b.cari_id = p_cari_id
       for update;
    if not found then
      raise exception 'cari_banka_yaz: kayit yok' using errcode = 'P0002';
    end if;
    if date_trunc('milliseconds', v_guncel) is distinct from date_trunc('milliseconds', p_beklenen) then
      raise exception 'cari_banka_yaz: eszamanli degisiklik, yeniden okuyun' using errcode = '40001';
    end if;
    if p_birincil then
      update public.cari_banka b set birincil = false
       where b.tenant_id = v_kiraci and b.cari_id = p_cari_id and b.birincil and b.id <> p_id;
    end if;
    update public.cari_banka b
       set banka = p_banka, sube = p_sube, iban = p_iban, para = p_para, birincil = p_birincil
     where b.id = p_id and b.tenant_id = v_kiraci and b.cari_id = p_cari_id;
    v_id := p_id;
  end if;

  return query
  select b.id, b.banka, b.sube, b.iban, b.para, b.birincil, b.updated_at
    from public.cari_banka b
   where b.id = v_id and b.tenant_id = v_kiraci;
end
$f$;
comment on function public.cari_banka_yaz(uuid, uuid, timestamptz, text, text, text, text, boolean) is
  'Finans yazma (cari.onayla): p_id NULL ekler, dolu günceller (p_beklenen zorunlu, uyuşmazlık 40001); başka carinin/kiracının satırı P0002; p_birincil diğer birincili düşürür; birincil yarışı 23505 (çevrilmez); her CHECK ve NOT NULL RPC içinde önceden doğrulanır. ALT-307 ERP-1b.';
revoke all on function public.cari_banka_yaz(uuid, uuid, timestamptz, text, text, text, text, boolean) from public, anon, authenticated, service_role;
grant execute on function public.cari_banka_yaz(uuid, uuid, timestamptz, text, text, text, text, boolean) to authenticated;

-- ─── cari_banka_sil ───────────────────────────────────────────────────────
create or replace function public.cari_banka_sil(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_banka_sil: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_banka_sil: yetki yok' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'cari_banka_sil: p_id bos' using errcode = '22004';
  end if;
  delete from public.cari_banka b where b.id = p_id and b.tenant_id = v_kiraci;
  if not found then
    raise exception 'cari_banka_sil: kayit yok' using errcode = 'P0002';
  end if;
end
$f$;
comment on function public.cari_banka_sil(uuid) is
  'Finans yazma (cari.onayla): banka satırını siler; satır yok ya da başka kiracıda ise P0002. ALT-307 ERP-1b.';
revoke all on function public.cari_banka_sil(uuid) from public, anon, authenticated, service_role;
grant execute on function public.cari_banka_sil(uuid) to authenticated;

-- ─── cari_teminat_oku ─────────────────────────────────────────────────────
create or replace function public.cari_teminat_oku(p_cari_id uuid)
returns table (id uuid, tur text, tutar numeric, para text, vade date, aciklama text, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $f$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_teminat_oku: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then
    raise exception 'cari_teminat_oku: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null then
    raise exception 'cari_teminat_oku: p_cari_id bos' using errcode = '22004';
  end if;
  return query
  select t.id, t.tur, t.tutar, t.para, t.vade, t.aciklama, t.updated_at
    from public.cari_teminat t
   where t.tenant_id = v_kiraci and t.cari_id = p_cari_id
   order by t.vade nulls last, t.created_at, t.id;
end
$f$;
comment on function public.cari_teminat_oku(uuid) is
  'Finans okuma (cari.onayla ya da muhasebe.gor): carinin teminatları. Yabancı ya da olmayan cari 0 satır. ALT-307 ERP-1b.';
revoke all on function public.cari_teminat_oku(uuid) from public, anon, authenticated, service_role;
grant execute on function public.cari_teminat_oku(uuid) to authenticated;

-- ─── cari_teminat_yaz ─────────────────────────────────────────────────────
create or replace function public.cari_teminat_yaz(
  p_cari_id uuid, p_id uuid, p_beklenen timestamptz, p_tur text, p_tutar numeric, p_para text, p_vade date, p_aciklama text
)
returns table (id uuid, tur text, tutar numeric, para text, vade date, aciklama text, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $f$
#variable_conflict use_column
declare
  v_kiraci uuid := public.erp_kiracim();
  v_guncel timestamptz;
  v_id uuid;
begin
  if v_kiraci is null then
    raise exception 'cari_teminat_yaz: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_teminat_yaz: yetki yok' using errcode = '42501';
  end if;
  if p_cari_id is null or p_tur is null or p_para is null or (p_id is not null and p_beklenen is null) then
    raise exception 'cari_teminat_yaz: zorunlu arguman bos' using errcode = '22004';
  end if;
  if p_tur not in ('cek', 'senet', 'mektup', 'nakit', 'ipotek') then
    raise exception 'cari_teminat_yaz: tur gecersiz' using errcode = '22023';
  end if;
  if p_tutar is not null and (p_tutar < 0 or p_tutar >= 100000000000000) then
    raise exception 'cari_teminat_yaz: tutar aralik disi' using errcode = '22023';
  end if;
  if p_para not in ('TRY', 'USD', 'EUR') then
    raise exception 'cari_teminat_yaz: para gecersiz' using errcode = '22023';
  end if;
  if p_aciklama is not null and (btrim(p_aciklama) = '' or char_length(p_aciklama) > 2000) then
    raise exception 'cari_teminat_yaz: aciklama gecersiz' using errcode = '22023';
  end if;
  if not exists (select 1 from public.cari c where c.tenant_id = v_kiraci and c.id = p_cari_id) then
    raise exception 'cari_teminat_yaz: cari yok' using errcode = 'P0002';
  end if;

  if p_id is null then
    insert into public.cari_teminat as t (tenant_id, cari_id, tur, tutar, para, vade, aciklama)
    values (v_kiraci, p_cari_id, p_tur, p_tutar, p_para, p_vade, p_aciklama)
    returning t.id into v_id;
  else
    select t.updated_at into v_guncel
      from public.cari_teminat t
     where t.id = p_id and t.tenant_id = v_kiraci and t.cari_id = p_cari_id
       for update;
    if not found then
      raise exception 'cari_teminat_yaz: kayit yok' using errcode = 'P0002';
    end if;
    if date_trunc('milliseconds', v_guncel) is distinct from date_trunc('milliseconds', p_beklenen) then
      raise exception 'cari_teminat_yaz: eszamanli degisiklik, yeniden okuyun' using errcode = '40001';
    end if;
    update public.cari_teminat t
       set tur = p_tur, tutar = p_tutar, para = p_para, vade = p_vade, aciklama = p_aciklama
     where t.id = p_id and t.tenant_id = v_kiraci and t.cari_id = p_cari_id;
    v_id := p_id;
  end if;

  return query
  select t.id, t.tur, t.tutar, t.para, t.vade, t.aciklama, t.updated_at
    from public.cari_teminat t
   where t.id = v_id and t.tenant_id = v_kiraci;
end
$f$;
comment on function public.cari_teminat_yaz(uuid, uuid, timestamptz, text, numeric, text, date, text) is
  'Finans yazma (cari.onayla): p_id NULL ekler, dolu günceller (p_beklenen zorunlu, uyuşmazlık 40001); başka carinin/kiracının satırı P0002; her CHECK ve NOT NULL RPC içinde önceden doğrulanır. ALT-307 ERP-1b.';
revoke all on function public.cari_teminat_yaz(uuid, uuid, timestamptz, text, numeric, text, date, text) from public, anon, authenticated, service_role;
grant execute on function public.cari_teminat_yaz(uuid, uuid, timestamptz, text, numeric, text, date, text) to authenticated;

-- ─── cari_teminat_sil ─────────────────────────────────────────────────────
create or replace function public.cari_teminat_sil(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_kiraci uuid := public.erp_kiracim();
begin
  if v_kiraci is null then
    raise exception 'cari_teminat_sil: kiraci cozulemedi' using errcode = '42501';
  end if;
  if not public.erp_yetki_k('cari', 'onayla') then
    raise exception 'cari_teminat_sil: yetki yok' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'cari_teminat_sil: p_id bos' using errcode = '22004';
  end if;
  delete from public.cari_teminat t where t.id = p_id and t.tenant_id = v_kiraci;
  if not found then
    raise exception 'cari_teminat_sil: kayit yok' using errcode = 'P0002';
  end if;
end
$f$;
comment on function public.cari_teminat_sil(uuid) is
  'Finans yazma (cari.onayla): teminat satırını siler; satır yok ya da başka kiracıda ise P0002. ALT-307 ERP-1b.';
revoke all on function public.cari_teminat_sil(uuid) from public, anon, authenticated, service_role;
grant execute on function public.cari_teminat_sil(uuid) to authenticated;

-- ─── erp_kvkk_temizle: KVKK silme talebinde ERP kullanıcı bağları (iç) ─────
-- anonymize_user_personal_data (20261215130100_erp1b_anonimlestirme_govde.sql) çağırır; hiçbir istemci rolüne EXECUTE yok. cari ticari kayıttır
-- (saklama yükümlülüğü; silinmez): kullanici_id bağı koparılır (anonimleştirme değil, raporda bag_koparilan). kullanici_tercih satırları silinir.
-- cari_yetkili ve cari_adres üçüncü kişi verisidir ve kalır: saklama kararı OPS-748 (Mevzuat) bekliyor. p_dry_run = true yazmaz, yalnız sayar.
-- Hata yakalayıcı yok: bir ifade düşerse çağıranın işlemi tümüyle geri alınır.
create or replace function public.erp_kvkk_temizle(p_user_id uuid, p_dry_run boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_cari integer;
  v_tercih integer;
begin
  select count(*) into v_cari from public.cari c where c.kullanici_id = p_user_id;
  select count(*) into v_tercih from public.kullanici_tercih kt where kt.kullanici_id = p_user_id;
  if not p_dry_run then
    update public.cari c set kullanici_id = null where c.kullanici_id = p_user_id;
    delete from public.kullanici_tercih kt where kt.kullanici_id = p_user_id;
  end if;
  return jsonb_build_object('cari_kullanici_id', v_cari, 'kullanici_tercih', v_tercih);
end
$f$;
comment on function public.erp_kvkk_temizle(uuid, boolean) is
  'İç (kimseye açık değil): KVKK silme talebinde cari.kullanici_id bağını koparır ve kullanici_tercih satırlarını siler; dry_run yazmaz. Sayıları jsonb döner. cari_yetkili/cari_adres kalır (saklama kararı OPS-748). ALT-307 ERP-1b.';
revoke all on function public.erp_kvkk_temizle(uuid, boolean) from public, anon, authenticated, service_role;

-- ═════════════════════════════════════════════════════════════════════════════
-- 4) UYGULAMA SONRASI NÖBETÇİSİ (do $guard$): beklenmeyen bir sonuçta migration ATOMİK olarak düşer (hiçbir şey kalıcı olmaz).
-- ═════════════════════════════════════════════════════════════════════════════
-- Mantık kapısı DEĞİL (o gölge betiği ve CI'daki postgres:16 testidir); "yanlış uygulandı"yı yakalar: ACL boşluğu, RLS durumu, politika sayısı.
do $guard$
declare
  v_say bigint;
begin
  -- 21 yeni fonksiyonun hepsi var.
  select count(*) into v_say
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('erp_kod_tetigi', 'erp_agac_dongu_kapisi', 'erp_proje_durum_tetigi', 'erp_kullanici_kiraci_kapisi',
                       'erp_cari_finans_tohumu', 'denetim_izi_maskeli_yaz', 'erp_maske_ilk4_son4', 'erp_maske_son4',
                       'cari_finans_oku', 'cari_finans_liste', 'cari_finans_yaz', 'cari_blokaj_mi', 'cari_risk_ozet_oku', 'cari_kimlik_oku',
                       'cari_banka_oku', 'cari_banka_yaz', 'cari_banka_sil', 'cari_teminat_oku', 'cari_teminat_yaz', 'cari_teminat_sil',
                       'erp_kvkk_temizle');
  if v_say <> 21 then
    raise exception 'erp1b guard: yeni fonksiyon sayisi % (beklenen 21)', v_say using errcode = 'P0001';
  end if;

  -- ACL: ziyaretçi (anon) ve PUBLIC hiçbir yeni fonksiyonu çağıramaz.
  select count(*) into v_say
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('erp_kod_tetigi', 'erp_agac_dongu_kapisi', 'erp_proje_durum_tetigi', 'erp_kullanici_kiraci_kapisi',
                       'erp_cari_finans_tohumu', 'denetim_izi_maskeli_yaz', 'erp_maske_ilk4_son4', 'erp_maske_son4',
                       'cari_finans_oku', 'cari_finans_liste', 'cari_finans_yaz', 'cari_blokaj_mi', 'cari_risk_ozet_oku', 'cari_kimlik_oku',
                       'cari_banka_oku', 'cari_banka_yaz', 'cari_banka_sil', 'cari_teminat_oku', 'cari_teminat_yaz', 'cari_teminat_sil',
                       'erp_kvkk_temizle')
     and has_function_privilege('anon', p.oid, 'execute');
  if v_say <> 0 then
    raise exception 'erp1b guard: anon % yeni fonksiyonu cagirabiliyor', v_say using errcode = '42501';
  end if;

  -- Oturumlu kullanıcı yalnız 12 RPC'yi çağırır; tetik, yardımcı ve iç fonksiyonlar (9) kapalı.
  select count(*) into v_say
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('cari_finans_oku', 'cari_finans_liste', 'cari_finans_yaz', 'cari_blokaj_mi', 'cari_risk_ozet_oku', 'cari_kimlik_oku',
                       'cari_banka_oku', 'cari_banka_yaz', 'cari_banka_sil', 'cari_teminat_oku', 'cari_teminat_yaz', 'cari_teminat_sil')
     and has_function_privilege('authenticated', p.oid, 'execute');
  if v_say <> 12 then
    raise exception 'erp1b guard: authenticated EXECUTE yetkili RPC sayisi % (beklenen 12)', v_say using errcode = '42501';
  end if;
  select count(*) into v_say
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('erp_kod_tetigi', 'erp_agac_dongu_kapisi', 'erp_proje_durum_tetigi', 'erp_kullanici_kiraci_kapisi',
                       'erp_cari_finans_tohumu', 'denetim_izi_maskeli_yaz', 'erp_maske_ilk4_son4', 'erp_maske_son4', 'erp_kvkk_temizle')
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('service_role', p.oid, 'execute'));
  if v_say <> 0 then
    raise exception 'erp1b guard: tetik/yardimci/ic fonksiyon % istemci ya da service_role icin acik', v_say using errcode = '42501';
  end if;

  -- Üç finans tablosunda istemci (anon, authenticated) hiçbir tablo yetkisine sahip değil; restrictive politika sayısı 3.
  select count(*) into v_say
    from (values ('cari_finans'), ('cari_banka'), ('cari_teminat')) t (ad)
   where has_table_privilege('anon', 'public.' || t.ad, 'select, insert, update, delete, truncate, references, trigger')
      or has_table_privilege('authenticated', 'public.' || t.ad, 'select, insert, update, delete, truncate, references, trigger');
  if v_say <> 0 then
    raise exception 'erp1b guard: finans tablosunda istemci yetkisi var (% tablo)', v_say using errcode = '42501';
  end if;
  select count(*) into v_say
    from pg_policies
   where schemaname = 'public' and tablename in ('cari_finans', 'cari_banka', 'cari_teminat') and permissive = 'RESTRICTIVE';
  if v_say <> 3 then
    raise exception 'erp1b guard: finans tablolarinda restrictive politika sayisi % (beklenen 3)', v_say using errcode = 'P0001';
  end if;

  -- cari: kod, kullanici_id istemci grant'inde yok.
  if has_column_privilege('authenticated', 'public.cari', 'kod', 'insert, update')
     or has_column_privilege('authenticated', 'public.cari', 'kullanici_id', 'insert, update') then
    raise exception 'erp1b guard: authenticated cari.kod ya da cari.kullanici_id yazabiliyor' using errcode = '42501';
  end if;

  -- RLS: dokuz tabloda açık, FORCE kapalı (FORCE açılırsa tetikler ve RPC'ler kendi tablosunu okuyamaz).
  select count(*) into v_say
    from pg_class c
   where c.oid = any (array[
           'public.cari'::regclass, 'public.cari_finans'::regclass, 'public.cari_yetkili'::regclass, 'public.cari_adres'::regclass,
           'public.cari_banka'::regclass, 'public.cari_teminat'::regclass, 'public.yer'::regclass, 'public.proje'::regclass,
           'public.proje_yer'::regclass])
     and c.relrowsecurity and not c.relforcerowsecurity;
  if v_say <> 9 then
    raise exception 'erp1b guard: RLS acik ve FORCE kapali tablo sayisi % (beklenen 9)', v_say using errcode = 'P0001';
  end if;
end
$guard$;

commit;

-- Merge sonrası canlı doğrulama (salt-okuma; Recep sözü gerekmez):
--   select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in
--     ('cari', 'cari_finans', 'cari_yetkili', 'cari_adres', 'cari_banka', 'cari_teminat', 'yer', 'proje', 'proje_yer') and relrowsecurity;   -- 9
--   select has_table_privilege('authenticated', 'public.cari_finans', 'select');                                  -- false
--   select has_function_privilege('anon', 'public.cari_finans_oku(uuid[])', 'execute');                          -- false
--   select has_function_privilege('authenticated', 'public.cari_finans_oku(uuid[])', 'execute');                 -- true
--   select count(*) from pg_policies where schemaname = 'public' and tablename in ('cari_finans', 'cari_banka', 'cari_teminat')
--     and permissive = 'RESTRICTIVE';                                                                            -- 3
--   select tgname from pg_trigger where tgrelid in ('public.cari'::regclass, 'public.cari_banka'::regclass) and tgname like 'denetim_izi%';  -- iki ad
--   select count(*) from public.admin_audit_log where table_name in ('cari', 'cari_banka');                       -- yeni satır oluşuyor mu: ilk cari açılışından sonra
--
-- Merge ÖNCESİ salt-okuma ölçüm (dokuz ad canlıda ZATEN VAR MI; create table if not exists aynı adlı tabloyu sessizce atlar; dokuzu da NULL beklenir):
--   select to_regclass('public.cari'), to_regclass('public.cari_finans'), to_regclass('public.cari_yetkili'), to_regclass('public.cari_adres'),
--          to_regclass('public.cari_banka'), to_regclass('public.cari_teminat'), to_regclass('public.yer'), to_regclass('public.proje'),
--          to_regclass('public.proje_yer');
