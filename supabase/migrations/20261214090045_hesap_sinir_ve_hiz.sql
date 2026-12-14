-- STS-28 — HESABIM: kullanıcı başına adres ve fatura profili ÜST SINIRI + yazma HIZ SINIRI
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (#2970 güvenlik incelemesi bulgu 2; cetvel: create-migration, migration-safety-standard, kural 11-13)
-- ═════════════════════════════════════════════════════════════════════════════
-- Oturumlu bir kullanıcı hesap sunucu eylemlerini döngüyle çağırıp user_addresses ve user_invoice_profiles tablolarına
-- sınırsız satır yazabiliyor: depolama ve egress maliyeti. Etki kendi hesabıyla sınırlı. RLS satırın KİMİN olduğunu
-- sınırlar, SAYISINI değil; sunucu eyleminin kendisi de PostgREST'e doğrudan giden bir JWT'yi durdurmaz. Bu yüzden asıl
-- tavan VERİTABANINDA durur (tetik); hız sayacı sunucu eylemleri için ikinci, daha yumuşak bir kapıdır.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- ÖLÇÜM (dosyadan; canlı veritabanına BAĞLANILMADI; 14 Aralık 2026)
-- ═════════════════════════════════════════════════════════════════════════════
--   · supabase/baselines/2026-12-09_public_schema.sql: iki tabloda INSERT'te sayı denetimi YOK. user_id NOT NULL.
--     RLS: user_addresses_insert (WITH CHECK kiracı + auth.uid()), uip_own (FOR ALL, aynı koşul). BEFORE INSERT tetiği yalnız
--     user_invoice_profiles üstünde (trg_user_invoice_profiles_single_default: tekil varsayılan, DEFINER).
--   · user_addresses'ta user_id için TAM indeks YOK (idx_user_addresses_tenant_id ve iki kısmi tekil indeks; 202508260945'in
--     idx_user_addresses_user_id'si tabanda görünmüyor). user_invoice_profiles'ta idx_user_invoice_profiles_user_id VAR.
--     Sayım user_addresses'ta tablo taraması yapabilir; tablonun canlı satır sayısı ÖLÇÜLEMEDİ. İndeks bu dosyaya konmadı:
--     CONCURRENTLY işlem içinde yazılamaz, düz CREATE INDEX squawk'ta kırmızı (emsal: 20261212040000 notu). Gerekirse ayrı,
--     işlemsiz migration'la eklenir (açık soru).
--   · Paylaşımlı sayaç deposu VAR: rate_limits (key, bucket, count) + bump_rate_limit(text, integer, integer) → TABLE(allowed,
--     remaining, reset_at). quote-request-guest ve submit_contact_message bunu kullanır; rate_limits_temizle günlük 03:17'de
--     bir günden eski kovaları siler. YENİ TABLO EKLENMEZ. 20261212040000 ile tablo ve bump_rate_limit yalnız service_role'e
--     açıldı: oturumlu istemci doğrudan çağıramaz. Bu yüzden aşağıdaki RPC SECURITY DEFINER'dır ve anahtarı auth.uid()'den
--     SUNUCU tarafında üretir (istemci anahtar ya da limit veremez).
--   · SQLSTATE kullanım sayıları (migration zinciri, errcode = '...' metin sayımı): P0001 28, 22023 24, 42501 18, 54000 4,
--     VH409 2, PT429 1.
--   · PostgREST eşlemesi (docs.postgrest.org/en/stable/references/errors.html, 14 Aralık 2026): P0001 → 400, 54* → 500,
--     53* → 503, tanınmayan özel kod → 400, PTxyz → HTTP xyz.
--   ⚠ÖLÇÜLEMEYEN: canlıda 50'den çok adresi ya da 20'den çok fatura profili olan kullanıcı var mı. Tetik yalnız INSERT'te
--     çalışır: mevcut satırlara dokunmaz, sınırı aşmış bir kullanıcının satırı silinmez, yalnız yeni satır ekleyemez.
--     Merge öncesi salt-okuma sorgu dosyanın sonundadır (bilgi içindir; engel değildir).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR
-- ═════════════════════════════════════════════════════════════════════════════
--  (a) İKİ BEFORE INSERT TETİĞİ (SECURITY INVOKER, search_path boş):
--      user_addresses → en çok 50, user_invoice_profiles → en çok 20 satır / kullanıcı.
--      Sınırlar tetik fonksiyonunun İÇİNDE sabittir (c_sinir). Değeri değiştirmek tek `create or replace` migration'ıdır.
--      · 50 adres: bir kurumsal alıcının şube, şantiye ve depo teslimat adresleri için makul üst uç; bireysel kullanıcı hiç
--        görmez. 20 fatura profili: bir hesapta birden çok şirket ya da şube için yeterli. İKİ SAYI DA YARGIDIR, ölçülmüş
--        kullanım dağılımına dayanmaz (canlı ölçülemedi); sayıların kaynağı STS-28 kartı önerisidir. Amaç, makul sahibin
--        dokunmayacağı ama sınırsız yazımı kesen bir tavandır.
--      · SAYIM, `user_id = NEW.user_id AND tenant_id = NEW.tenant_id` içindir (kural 12: tenant-scoped; #2973 güvenlik
--        incelemesi bulgu 3). Kiracı koşulu BİLİNÇLİDİR: auth.users tek kimlik uzayıdır ama veri kiracıya bağlıdır; aynı
--        user_id'nin başka kiracıdaki satırı bu kiracının tavanını tüketmemeli (ve service_role BYPASSRLS ile tüm kiracıları
--        sayardı; RLS'e güvenmek yetmez, sayım kendisi kapsamlı olur). `=` yeterlidir, `is not distinct from` GEREKMEZ: iki
--        tabloda tenant_id uuid NOT NULL DEFAULT 'd3b07384-d113-495f-a558-8c38634e0000' (20260530220000_tenant_schema_setup.sql
--        satır 140 ve 144; supabase/baselines/2026-12-09_public_schema.sql satır 7612 ve 7641; src/types/database.types.ts Row
--        tenant_id: string). Kolon NULL'lanamaz; bekçi bunu tabandan ölçer. Yalnız BEFORE tetik NOT NULL denetiminden ÖNCE
--        çalışır (PostgreSQL yürütme sırası; gölge DB'de SINANMADI, belgeli davranış): açık NULL kiracıyla gelen INSERT'te
--        sayım `tenant_id = NULL` → 0 satır sayar, tetik geçer, satır hemen ardından NOT NULL ihlaliyle (23502) reddedilir;
--        yani null karşılaştırma tavanı delmez. Kilit anahtarındaki coalesce
--        başka sebepten gereklidir (aşağıda). Kiracı koşulu user_addresses'ta mevcut idx_user_addresses_tenant_id'yi
--        planlayıcıya açar; EXPLAIN ölçülmedi, bu bir iddia değil bir olasılıktır.
--        Sayımdan ÖNCE kullanıcı başına danışma kilidi alınır
--        (pg_advisory_xact_lock): iki eşzamanlı ekleme ikisi de "49" görüp 51'e çıkamaz. Kilit İŞLEM SONUNA kadar tutulur
--        ve SAYIM yeni bir deyimdir (READ COMMITTED'da kilit beklerken biten işlemin satırı sayıma girer). Anahtar iki
--        tabloda AYNIDIR ('hesap_sinir:' + kiracı + ':' + user_id): tek işlemde iki tabloya yazan çağrı iki farklı kilidi
--        ters sırada alıp ölümcül kilitlenmeye düşemez. Kiracı anahtara GİRER: sayım kiracı kapsamlıysa kilit de olmalı, yoksa
--        iki kiracının aynı user_id'si birbirini boşuna bekler. `coalesce(new.tenant_id::text, '')` zorunlu: açık NULL kiracıda
--        `'...' || NULL` NULL olur, hashtextextended(NULL) NULL döner ve pg_advisory_xact_lock(NULL) HİÇ kilit almaz (hata da
--        vermez); coalesce anahtarı boş kiracıyla yine kullanıcıya bağlar. Ad alanı öneki ve 64 bit (hashtextextended), başka
--        kodun kilit anahtarıyla rastlantısal çakışmayı önler (emsal 20261103140000: 'user_profiles:super_admin_sayisi').
--      · Çok satırlı tek INSERT: tetik satır başına çalışır; aynı deyimde önceki satırlar sonraki satırın sayımına girer
--        (PostgreSQL: BEFORE ROW tetikleri aynı komutun önceki satırlarının etkisini görür). Gölgede 51 satırlık tek INSERT ile
--        sınanır.
--      · RLS altında sayım: SECURITY INVOKER olduğu için oturumlu çağıran yalnız KENDİ kiracısındaki kendi satırlarını görür
--        (select politikaları). Meşru yazımda NEW.user_id = auth.uid() olduğundan bu doğru sayıdır; başka kullanıcının id'siyle
--        yazma denemesi sayımda 0 görür ama sonra WITH CHECK ile zaten reddedilir (tetik WITH CHECK'ten ÖNCE çalışır).
--        service_role (BYPASSRLS) tüm satırları sayar.
--      · SQLSTATE 'PT422' (ayırt edilebilir). P0001 elendi: genel `raise exception` kodudur, zincirde 28 yerde geçer, kod
--        tek başına sınırı ayırt etmez; mesaj önekine bakmak kırılgan. 22xxx/23xxx/42501 başka anlamlarla dolu (ortak.ts 42501'i
--        yetki_yok'a eşler). 54000 ("program_limit_exceeded") katalog ve maliyet kapılarında kullanılıyor ve PostgREST onu
--        500'e çevirir: kullanıcının düzeltebileceği bir sınır ihlali 500 gibi görünür, izlemeyi kirletir. VH409 sipariş
--        monotonluğuna ayrılı. PT422: PostgREST HTTP 422 verir, mevcut hiçbir anlamla çakışmaz, emsali PT429 (20261212040000).
--        İstemci eşlemesi YALNIZ koda bakar: apps/site/lib/hesap/ortak.ts SINIR_ASILDI_SQLSTATE (statik bekçi ikisini eşler).
--        Mesaj sabittir, kullanıcı verisi taşımaz.
--
--  (b) HIZ SINIRI RPC'Sİ public.hesap_hiz_siniri_kontrol() (parametresiz, SECURITY DEFINER, search_path boş):
--      sunucu eylemleri yazmadan ÖNCE çağırır; kullanıcı başına 20 yazma / 60 sn. Yeni sayaç tablosu yok; mevcut
--      bump_rate_limit yeniden kullanılır, anahtar 'hesap-yazma:' + md5(auth.uid()) (rate_limits kişisel veri tutmaz:
--      emsal submit_contact_message md5(kiracı + ip), quote-request-guest ham e-posta yazmaz).
--      · FAIL-CLOSED: kimlik yoksa false; sayaç çağrısı HERHANGİ bir hatada (EXCEPTION WHEN OTHERS) false; yalnız bump_rate_limit
--        açıkça allowed = true derse true. Hiçbir yolda sabit "izin" yok. Hata sessiz yutulmaz: raise warning SQLSTATE'i
--        günlüğe yazar (kullanıcı verisi içermez). Alt işlem bloğu sayacın yarım artışını geri alır.
--      · 20 / 60 sn YARGIDIR (ölçülmüş trafik yok): bir insan hesap formunda dakikada en çok birkaç yazma eylemi yapar
--        (ekle, düzenle, varsayılan yap, sil); 20 bunun kat kat üstünde bir pay bırakır, döngüyle çağıranı ise saniyeler
--        içinde keser. Emsaller: misafir teklifi IP başına 10 / saat ve e-posta başına 5 / saat, iletişim formu IP başına
--        5 / 600 sn (anonim ve kamusaldır, bu RPC oturumlu ve kullanıcıya özel).
--      · bump_rate_limit DAKİKA KOVALI çalışır: p_window_seconds = 60 için pencere "bu dakika + önceki dakika" kovalarıdır
--        (date_trunc('minute', now() - 60 sn)); fiilî pencere 60 ile 120 sn arasıdır ("dakikada 20" yaklaşık, cömert tarafa
--        kayar: en kötü durumda 2 dakikada 20). Reddedilen çağrılar da sayaca girer (bump önce artırır): döngüyle çağıran
--        pencere boyunca kilitli kalır, meşru kullanıcı ardışık 20 işlem yapmaz.
--      · YETKİ: yalnız authenticated (anon'a ve PUBLIC'e kapalı); anon çağrısı 42501 alır (servis yetki_yok'a eşler).
--
-- SÖZLEŞME / SIRA: sunucu eylemlerine bağlamak bu migration CANLIYA UYGULANDIKTAN sonradır; RPC yokken çağrı fail-closed
-- reddedilir (hesap yazmaları durur). Tip takibi: src/types/database.types.ts yalnız YENİ İMZA ekler
-- (hesap_hiz_siniri_kontrol: Args never, Returns boolean); tetik fonksiyonları (returns trigger) tipe girmez. Merge sonrası
-- aynı saatte supabase:gen PR'ı ve şema tabanı (sema-tabani-uret.yml) tazelenir (migration-safety-standard, tip ve taban maddesi).
--
-- Migration'da CANLI VERİYE DOKUNAN DÖNÜŞÜM YOKTUR: yalnız fonksiyon, tetik ve yetki. Tekrar koşulabilir (create or replace).
--
-- GERİ ALMA (scripts/db/rollback'e konmadı; elle; veri kaybı yok, tetik yalnız yeni satırı etkiliyordu):
--   drop trigger if exists trg_user_addresses_sinir on public.user_addresses;
--   drop trigger if exists trg_user_invoice_profiles_sinir on public.user_invoice_profiles;
--   drop function if exists public.user_addresses_sinir_kontrol();
--   drop function if exists public.user_invoice_profiles_sinir_kontrol();
--   drop function if exists public.hesap_hiz_siniri_kontrol();
--   (rate_limits'te kalan 'hesap-yazma:%' kovaları rate_limits_temizle ile bir gün içinde silinir.)

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ───────── 1) user_addresses: kullanıcı başına en çok 50 adres ─────────
create or replace function public.user_addresses_sinir_kontrol()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c_sinir constant integer := 50;
  v_adet integer;
begin
  -- Eşzamanlı eklemede aşımı önler: kilit işlem sonuna kadar tutulur, sayım kilitten SONRA yeni bir deyimdir.
  -- Anahtar iki tabloda aynıdır (ters sırada iki kilit = ölümcül kilitlenme olmasın). Kiracı + kullanıcı: sayımla aynı kapsam;
  -- coalesce: açık NULL kiracıda anahtar NULL olup kilit hiç alınmasın (NOT NULL denetimi BEFORE tetikten sonra gelir).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hesap_sinir:' || coalesce(new.tenant_id::text, '') || ':' || new.user_id::text, 0));

  -- Kiracı kapsamlı sayım (kural 12). tenant_id NOT NULL olduğundan `=` yeterli; NOT NULL düşerse `is not distinct from` gerekir.
  select count(*) into v_adet from public.user_addresses where user_id = new.user_id and tenant_id = new.tenant_id;

  if v_adet >= c_sinir then
    raise exception 'user_addresses: kullanici basina en cok % kayit', c_sinir using errcode = 'PT422';
  end if;
  return new;
end
$$;

comment on function public.user_addresses_sinir_kontrol() is
  'STS-28: BEFORE INSERT tetiği; kullanıcı başına en çok 50 adres. Aşımda SQLSTATE PT422 (ortak.ts SINIR_ASILDI_SQLSTATE). INVOKER, search_path boş, kullanıcı başına danışma kilidi.';

revoke all on function public.user_addresses_sinir_kontrol() from public, anon, authenticated;

create or replace trigger trg_user_addresses_sinir
  before insert on public.user_addresses
  for each row execute function public.user_addresses_sinir_kontrol();

-- ───────── 2) user_invoice_profiles: kullanıcı başına en çok 20 fatura profili ─────────
create or replace function public.user_invoice_profiles_sinir_kontrol()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c_sinir constant integer := 20;
  v_adet integer;
begin
  -- Anahtar ve sayım user_addresses ile aynı kapsamdadır (kiracı + kullanıcı; gerekçe yukarıdaki fonksiyonda).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('hesap_sinir:' || coalesce(new.tenant_id::text, '') || ':' || new.user_id::text, 0));

  select count(*) into v_adet from public.user_invoice_profiles where user_id = new.user_id and tenant_id = new.tenant_id;

  if v_adet >= c_sinir then
    raise exception 'user_invoice_profiles: kullanici basina en cok % kayit', c_sinir using errcode = 'PT422';
  end if;
  return new;
end
$$;

comment on function public.user_invoice_profiles_sinir_kontrol() is
  'STS-28: BEFORE INSERT tetiği; kullanıcı başına en çok 20 fatura profili. Aşımda SQLSTATE PT422 (ortak.ts SINIR_ASILDI_SQLSTATE). INVOKER, search_path boş, kullanıcı başına danışma kilidi.';

revoke all on function public.user_invoice_profiles_sinir_kontrol() from public, anon, authenticated;

create or replace trigger trg_user_invoice_profiles_sinir
  before insert on public.user_invoice_profiles
  for each row execute function public.user_invoice_profiles_sinir_kontrol();

-- ───────── 3) yazma hız sınırı: kullanıcı başına 20 yazma / 60 sn (fail-closed) ─────────
create or replace function public.hesap_hiz_siniri_kontrol()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_limit constant integer := 20;
  c_pencere_sn constant integer := 60;
  v_uid uuid := auth.uid();
  v_izin boolean;
begin
  -- Kimlik yoksa ret: sayaç anahtarı kimlikten türer, kimliksiz çağrı sayılamaz.
  if v_uid is null then return false; end if;

  begin
    select r.allowed into v_izin
    from public.bump_rate_limit('hesap-yazma:' || pg_catalog.md5(v_uid::text), c_limit, c_pencere_sn) r;
  exception when others then
    -- FAIL-CLOSED: sayaç çalışmazsa izin verilmez. Yalnız SQLSTATE yazılır (mesaj kullanıcı verisi taşıyabilir).
    raise warning 'hesap_hiz_siniri_kontrol: sayac calismadi (sqlstate %)', sqlstate;
    return false;
  end;

  -- Yalnız açık true izin sayılır; null (satır dönmedi) ret.
  return coalesce(v_izin, false);
end
$$;

comment on function public.hesap_hiz_siniri_kontrol() is
  'STS-28: hesabım sunucu eylemleri için kullanıcı başına yazma hız sınırı (20 / 60 sn, bump_rate_limit dakika kovalı: fiilî pencere 60-120 sn). Parametresiz; anahtar auth.uid() md5. Fail-closed: kimlik yok ya da sayaç hatası = false. DEFINER, search_path boş, yalnız authenticated.';

revoke all on function public.hesap_hiz_siniri_kontrol() from public, anon;
grant execute on function public.hesap_hiz_siniri_kontrol() to authenticated;

commit;

-- Merge sonrası canlı doğrulama (salt-okuma):
--   select has_function_privilege('anon', 'public.hesap_hiz_siniri_kontrol()', 'execute');          -- false
--   select has_function_privilege('authenticated', 'public.hesap_hiz_siniri_kontrol()', 'execute'); -- true
--   select tgname, tgenabled from pg_trigger where tgname in ('trg_user_addresses_sinir', 'trg_user_invoice_profiles_sinir'); -- 2 satır, 'O'
--   select proname, prosecdef, proconfig from pg_proc where proname in ('user_addresses_sinir_kontrol', 'user_invoice_profiles_sinir_kontrol', 'hesap_hiz_siniri_kontrol');
--     -- sinir_kontrol ikisi: prosecdef false; hiz: true; üçünde proconfig {search_path=""}
-- Merge öncesi bilgi (salt-okuma, engel değil): sınırı ZATEN aşmış kullanıcı var mı?
--   select user_id, count(*) from public.user_addresses group by 1 having count(*) >= 50;
--   select user_id, count(*) from public.user_invoice_profiles group by 1 having count(*) >= 20;
