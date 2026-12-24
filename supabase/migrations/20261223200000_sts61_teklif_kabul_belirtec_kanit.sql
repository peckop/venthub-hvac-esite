-- STS-61 (STS-52 devamı, D2) — hesapsız teklif kabulü: bağlantı belirteci + 6 haneli kod + DEĞİŞMEZ kanıt, kapı veritabanında
--
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- NİÇİN (quote-standard §2.5.1, §4, §7.1; plan: teklif okuma REVİZYON-2, C1-C15 ve üçüncü tur çürütmesi)
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- OPS-817: müşteri teklifi üye olmadan, e-postayla giden bağlantı + 6 haneli tek kullanımlık kodla onaylayabilir. Bugün muhatap kilidi
-- (`user_id is null` iken `accepted` yasak) bu yolu kapatır ve STS-55 istemciden kabulü kapattı. Bu migration kapıyı AÇMAZ; kabulün
-- ancak sunucuda üretilen KANIT satırıyla geçebileceği yeni kapıyı koyar. Edge ucu, SMS uygulaması, yayım şartı (buyer_kind) ve
-- converted geçişi bu dosyanın DIŞINDADIR.
--
-- NE YAPAR
--  1) venthub_quotes: UNIQUE (tenant_id, id) (bileşik FK ön şartı); buyer_kind (NULLABLE, CHECK'li); accept_channel kümesine 'link_code';
--     authenticated'tan accepted_at, accept_channel, accepted_revision_no kolon UPDATE yetkisi alınır (kabul kolonlarını yalnız sunucu yazar).
--  2) teklif_kabul_belirteci: belirteç ÖZETİ (düz hâli saklanmaz), (teklif, revizyon) başına tek aktif belirteç, son kullanma, kümülatif
--     yanlış deneme / gönderim / yenileme sayaçları (yeni kod ve yeni belirteç sayaçları sıfırlamaz; eşikte revizyon 'kilitli' kalır).
--  3) teklif_kabul_kod: amaca bağlı (kabul/ret/istek) kod ÖZETİ; kullanılınca satır silinir. Bir amaç için verilen kod başka amaçta geçmez.
--  4) teklif_kabul_kaniti: DEĞİŞMEZ kanıt (UPDATE/DELETE/TRUNCATE tetikle reddedilir; tek istisna kişisel alanları maskeleyen DEFINER
--     fonksiyonu). service_role yalnız SELECT; yazım teklif_kabul_eylem_kaydet (DEFINER) üzerinden. Kanıt belirtece bileşik bağlıdır.
--  5) enforce_quote_status_transition: geçiş haritası AYNEN; muhatap kilidi user_id'nin şimdiki değerine bakmaz: 'accepted' önce ya da sonra
--     user_id boş olan ya da kanalı 'link_code' olan her teklifte KANIT satırı ister; dolu user_id boşaltılamaz; ek teyit user_id'den bağımsız;
--     yeni süre/sürüm kapısı her çağıran için (admin dahil).
--  6) SQL fonksiyonları (yalnız service_role EXECUTE): belirtec_ver, kod_ver, eylem_kaydet (üçü de kiracı alır), kaniti_maskele (neden + aktör,
--     denetim izi yazar); iç yardımcılar kimseye açık değil. Kilit sırası her yolda: önce teklif, sonra belirteç.
--  7) quote_email_events.event CHECK genişler (kod gönderimi ve kabul kaydı olayları).
--
-- KARARLAR VE SINIRLAR (adıyla)
--  · Kod kanalı bugün e-postadır; 'sms' yalnız kanal TİPİdir, SMS gönderen uygulama yoktur. Kod adresi çağıran tarafından GELMEZ: fonksiyon
--    teklifin contact_email alanından okur ve Edge'e döner.
--  · Özetler (belirteç, kod) sunucu sırrıyla HMAC'tir ve Edge'de hesaplanır; sır ve düz değerler bu veritabanına hiç girmez.
--  · Yüksek tutar ek teyit eşiği: DEĞER KARAR BEKLİYOR. firma_ayar('teklif') anahtarları kabul_ek_teyit_esigi (sayı) ve
--    kabul_ek_teyit_para_birimi (TRY/USD/EUR); tanımsız ya da para birimi uyuşmuyorsa FAIL-CLOSED: kabul 'beklemede' kalır (teklif 'quoted'
--    durumunda, kanıt satırı teyit_gerekli = true). Bu migration değer yazmaz.
--  · Kod ömrü, gönderim ve yanlış deneme sınırları teklif_kabul_sinir() içindedir (tek yer); değerler ÖNERİDİR (10 dk eylemler.ts sözleşmesinden),
--    resmi dayanak yoktur.
--  · GÜVEN SINIRI: kanıt, service_role anahtarının ve HMAC sırrının gizliliği kadar güvenilirdir; bu anahtara sahip olan, fonksiyon
--    sınırları içinde kanıt üretebilir. Bu migration o anahtarı korumaz, yalnız yetkiyi dar tutar.
--  · user_id boş kalan teklif kanıtsız kabul edilemez; hesap bağlanmış (user_id dolu, kanal link_code değil) teklifte kabul cetvel §2.5 ve
--    §7.1'deki hesaplı yolla geçer ve bu migration o yolu değiştirmez.
--  · AÇIK MADDE (ayrı kart): teklif 'quoted' iken contact_email değişirse kod adresi değişir; kod adresinin kilitlenmesi ya da değişimde
--    belirteçlerin iptali bu migration'da YOKTUR. revision_no / total_amount'ın quoted sonrası dondurulması da revizyon akışını etkileyeceği için
--    bu migration'da YAPILMAZ (ayrı kart).
--  · Kanıt saklama süresi cetvelde YOKTUR (legal-compliance-standard 'karar bekliyor' notu): bu migration süre uydurmaz ve silme yazmaz.
--  · Kullanıcı silme: kanıt (tenant_id, quote_id) → venthub_quotes ON DELETE RESTRICT bağlıdır. Hesapsız teklifte auth kullanıcısı yoktur;
--    ileride sahiplenilen (user_id dolan) teklif kanıt taşıyorsa hesap silme bu bağda durur. Çıkış yolu yalnız teklif_kabul_kaniti_maskele
--    (kişisel alanları maskeler, satırı silmez). Silme/anonimleştirme akışının bu fonksiyonu çağırması ayrı karttır.
--  · total_amount KDV HARİÇ toplamdır (stamp_quote_published: round(sum(qty*unit_price), 2)). Kanıt toplamı, para birimini ve kalem özetini açıkça
--    'toplam_kdv_haric' olarak yazar. MEVZUAT KDV'li tutarın kabulünün hukuki geçerliliğini doğrulayana dek ekran 'KDV hariç toplam' der.
--  · Geçerlilik kapısı yayımdaki ile aynı: valid_until >= now() (teklif_suresi_doldu, tek yer). valid_until'in Europe/Istanbul gün sonu mu
--    yoksa tam an mı olduğu yayım ucunda (admin_publish_quote) belirlenir; bu migration onu DEĞİŞTİRMEZ ve ÖLÇMEDİ (açık madde).
--
-- GERİ ALMA: scripts/db/geri-alma/20261223200000_sts61_teklif_kabul_belirtec_kanit.geri-al.sql (kanıt satırı varsa onaysız reddeder).
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır). Bu iş taslaktır.

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ───────── 1) venthub_quotes ─────────

do $f$
begin
  if not exists (select 1 from pg_constraint where conname = 'venthub_quotes_tenant_id_id_uq' and conrelid = 'public.venthub_quotes'::regclass) then
    alter table public.venthub_quotes add constraint venthub_quotes_tenant_id_id_uq unique (tenant_id, id);
  end if;
end
$f$;

alter table public.venthub_quotes add column if not exists buyer_kind text;
comment on column public.venthub_quotes.buyer_kind is
  'STS-61: alıcı türü (tuketici/ticari). NULLABLE: şart yayıma DEĞİL hesapsız kabule konur (NULL ise kabul reddedilir); yayım şartı ayrı migration.';

-- CHECK kalıbı (INV-MIGRATION-3): ekleme NOT VALID, VALIDATE ayrı ifade (aynı işlem; yeni kolon NULL, tarama anlıktır).
do $f$
begin
  if not exists (select 1 from pg_constraint where conname = 'venthub_quotes_buyer_kind_ck' and conrelid = 'public.venthub_quotes'::regclass) then
    alter table public.venthub_quotes
      add constraint venthub_quotes_buyer_kind_ck check (buyer_kind is null or buyer_kind in ('tuketici', 'ticari')) not valid;
  end if;
  alter table public.venthub_quotes drop constraint if exists venthub_quotes_accept_channel_check;
  alter table public.venthub_quotes
    add constraint venthub_quotes_accept_channel_check
    check (accept_channel is null or accept_channel in ('site', 'email', 'phone', 'link_code')) not valid;
end
$f$;
alter table public.venthub_quotes validate constraint venthub_quotes_buyer_kind_ck;
alter table public.venthub_quotes validate constraint venthub_quotes_accept_channel_check;

-- Kabul kolonlarını yalnız sunucu yazar (kolon grant'i kapı sayılmaz; asıl kapı tetiktir, bu yalnız yüzeyi daraltır).
revoke update (accepted_at, accept_channel, accepted_revision_no) on public.venthub_quotes from authenticated;

-- ───────── 2) tek yer: sınırlar ve süre kapısı ─────────

create or replace function public.teklif_kabul_sinir(p_ad text)
returns integer
language sql
immutable
set search_path = pg_catalog, public
as $f$
  select case p_ad
    when 'kod_omur_sn' then 600          -- eylemler.ts sözleşmesi: 10 dk
    when 'yanlis_esik' then 5            -- (teklif, revizyon) toplamı KÜMÜLATİF yanlış kod sayısı (belirteç yenilenince devredilir); eşikte belirteç iptal, revizyon kilitli
    when 'gonderim_en_cok' then 5        -- (teklif, revizyon) toplamı en çok kod gönderimi (belirteç yenilenince devredilir)
    when 'gonderim_aralik_sn' then 60    -- iki gönderim arası en az süre
    when 'belirtec_en_cok' then 5        -- (teklif, revizyon) başına en çok belirteç (ilk + yenilemeler); sayaçlar devredilir
  end
$f$;

create or replace function public.teklif_suresi_doldu(p_valid_until timestamptz)
returns boolean
language sql
stable
set search_path = pg_catalog, public
as $f$
  select p_valid_until is null or p_valid_until < now()
$f$;

-- ───────── 3) tablolar ─────────

create table if not exists public.teklif_kabul_belirteci (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  quote_id uuid not null,
  revision_no integer not null check (revision_no >= 1),
  belirtec_ozeti text not null check (belirtec_ozeti ~ '^[0-9a-f]{64}$'),
  son_kullanma timestamptz not null,
  olusturuldu timestamptz not null default now(),
  gonderim_sayisi integer not null default 0 check (gonderim_sayisi >= 0),
  son_gonderim timestamptz,
  yanlis_deneme integer not null default 0 check (yanlis_deneme >= 0),
  yenileme_sayisi integer not null default 0 check (yenileme_sayisi >= 0),
  iptal_at timestamptz,
  iptal_neden text check (iptal_neden is null or iptal_neden in ('yenilendi', 'deneme_siniri', 'kullanildi', 'teklif_degisti')),
  constraint teklif_kabul_belirteci_teklif_fk foreign key (tenant_id, quote_id)
    references public.venthub_quotes (tenant_id, id) on delete cascade,
  constraint teklif_kabul_belirteci_iptal_ck check ((iptal_at is null) = (iptal_neden is null)),
  constraint teklif_kabul_belirteci_bilesik_uq unique (id, tenant_id, quote_id, revision_no)
);
create unique index if not exists uq_teklif_kabul_belirteci_ozet on public.teklif_kabul_belirteci (belirtec_ozeti);
create unique index if not exists uq_teklif_kabul_belirteci_aktif on public.teklif_kabul_belirteci (quote_id, revision_no) where iptal_at is null;
create index if not exists idx_teklif_kabul_belirteci_teklif on public.teklif_kabul_belirteci (tenant_id, quote_id);
comment on table public.teklif_kabul_belirteci is
  'STS-61: hesapsız kabul bağlantı belirteci (yalnız HMAC özeti). Yalnız teklif_kabul_* DEFINER fonksiyonları yazar; istemci rollerinin yetkisi yok. Sayaçlar (teklif, revizyon) boyunca yeni belirtece DEVREDİLİR.';

create table if not exists public.teklif_kabul_kod (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  belirtec_id uuid not null references public.teklif_kabul_belirteci (id) on delete cascade,
  amac text not null check (amac in ('kabul', 'ret', 'istek')),
  kod_ozeti text not null check (kod_ozeti ~ '^[0-9a-f]{64}$'),
  kanal text not null check (kanal in ('eposta', 'sms')),
  gonderilen_adres text not null check (char_length(gonderilen_adres) between 3 and 320),
  olusturuldu timestamptz not null default now(),
  son_kullanma timestamptz not null,
  constraint teklif_kabul_kod_amac_uq unique (belirtec_id, amac)
);
comment on table public.teklif_kabul_kod is
  'STS-61: amaca bağlı tek kullanımlık kod özeti. Kullanılınca satır SİLİNİR (kanıt satırı kod özetini taşır); yeni kod aynı amacın eskisini değiştirir.';

create table if not exists public.teklif_kabul_kaniti (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  quote_id uuid not null,
  revision_no integer not null check (revision_no >= 1),
  eylem text not null check (eylem in ('kabul', 'ret', 'istek')),
  belirtec_id uuid not null,
  sunucu_damgasi timestamptz not null default clock_timestamp(),
  istek_ip inet,
  kod_ozeti text not null check (kod_ozeti ~ '^[0-9a-f]{64}$'),
  kod_kanali text not null check (kod_kanali in ('eposta', 'sms')),
  gonderilen_adres text,
  ad text,
  unvan text,
  metin text check (metin is null or char_length(metin) <= 4000),
  onaylar jsonb check (onaylar is null or (jsonb_typeof(onaylar) = 'object' and octet_length(onaylar::text) <= 2000)),
  beyan_surumu text check (beyan_surumu is null or char_length(beyan_surumu) between 1 and 64),
  beyan_ozeti text check (beyan_ozeti is null or beyan_ozeti ~ '^[0-9a-f]{64}$'),
  kalem_ozeti text not null check (kalem_ozeti ~ '^[0-9a-f]{64}$'),
  toplam_kdv_haric numeric(12, 2) not null,
  para_birimi varchar(3) not null check (para_birimi ~ '^[A-Z]{3}$'),
  buyer_kind text check (buyer_kind is null or buyer_kind in ('tuketici', 'ticari')),
  teyit_gerekli boolean not null default false,
  maske_at timestamptz,
  -- belirteç + kiracı + teklif + revizyon bileşik bağ: kanıt, kendi belirtecinin teklifinden başka teklife yazılamaz
  constraint teklif_kabul_kaniti_belirtec_fk foreign key (belirtec_id, tenant_id, quote_id, revision_no)
    references public.teklif_kabul_belirteci (id, tenant_id, quote_id, revision_no) on delete restrict,
  constraint teklif_kabul_kaniti_teklif_fk foreign key (tenant_id, quote_id)
    references public.venthub_quotes (tenant_id, id) on delete restrict,
  constraint teklif_kabul_kaniti_kisisel_ck check (maske_at is not null or (istek_ip is not null and gonderilen_adres is not null)),
  constraint teklif_kabul_kaniti_kabul_ck check (
    eylem <> 'kabul'
    or (buyer_kind is not null and onaylar is not null and beyan_surumu is not null and beyan_ozeti is not null
        and (maske_at is not null or (ad is not null and btrim(ad) <> ''))
        and (buyer_kind <> 'tuketici' or coalesce((onaylar -> 'onBilgi') = 'true'::jsonb and (onaylar -> 'mesafeli') = 'true'::jsonb, false)))
  )
);
-- Bir revizyon için tek karar (kabul ya da ret): yarışta ikinci yazım çakışır. İstek (değişiklik isteği) çoğul olabilir.
create unique index if not exists uq_teklif_kabul_kaniti_karar on public.teklif_kabul_kaniti (quote_id, revision_no) where eylem in ('kabul', 'ret');
create index if not exists idx_teklif_kabul_kaniti_teklif on public.teklif_kabul_kaniti (tenant_id, quote_id);
create index if not exists idx_teklif_kabul_kaniti_belirtec on public.teklif_kabul_kaniti (belirtec_id);
comment on table public.teklif_kabul_kaniti is
  'STS-61: hesapsız kabul/ret/istek KANITI. Değişmez: UPDATE/DELETE/TRUNCATE reddedilir; tek istisna teklif_kabul_kaniti_maskele (kişisel alan maskesi). toplam_kdv_haric = KDV hariç toplam. Yazımı yalnız teklif_kabul_eylem_kaydet yapar.';

alter table public.teklif_kabul_belirteci enable row level security;
alter table public.teklif_kabul_kod enable row level security;
alter table public.teklif_kabul_kaniti enable row level security;

revoke all on public.teklif_kabul_belirteci from public, anon, authenticated, service_role;
revoke all on public.teklif_kabul_kod from public, anon, authenticated, service_role;
revoke all on public.teklif_kabul_kaniti from public, anon, authenticated, service_role;
-- service_role kanıtı yalnız OKUR; yazım teklif_kabul_eylem_kaydet (DEFINER) üzerindendir, doğrudan INSERT yetkisi yoktur.
grant select on public.teklif_kabul_kaniti to service_role;

-- ───────── 4) kanıt değişmezliği ─────────

create or replace function public.teklif_kabul_kaniti_degismez()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $f$
declare
  v_sahip name;
begin
  if tg_op = 'UPDATE' then
    select pg_get_userbyid(proowner) into v_sahip from pg_proc where oid = 'public.teklif_kabul_kaniti_maskele(uuid, uuid, text, uuid)'::regprocedure;
    -- [KAPI:degismez] yalnız maskeleme fonksiyonu (bayrak + işlevin sahibi), yalnız kişisel alanlar, yalnız bir kez
    if coalesce(current_setting('venthub.kanit_maske', true), '') = 'on'
       and current_user = v_sahip
       and old.maske_at is null and new.maske_at is not null
       and (new.id, new.tenant_id, new.quote_id, new.revision_no, new.eylem, new.belirtec_id, new.sunucu_damgasi, new.kod_ozeti,
            new.kod_kanali, new.onaylar, new.beyan_surumu, new.beyan_ozeti, new.kalem_ozeti, new.toplam_kdv_haric, new.para_birimi,
            new.buyer_kind, new.teyit_gerekli)
           is not distinct from
           (old.id, old.tenant_id, old.quote_id, old.revision_no, old.eylem, old.belirtec_id, old.sunucu_damgasi, old.kod_ozeti,
            old.kod_kanali, old.onaylar, old.beyan_surumu, old.beyan_ozeti, old.kalem_ozeti, old.toplam_kdv_haric, old.para_birimi,
            old.buyer_kind, old.teyit_gerekli) then
      return new;
    end if;
  end if;
  raise exception 'teklif kabul kaniti degismez (%): yalniz maskeleme fonksiyonu kisisel alanlari maskeleyebilir', tg_op
    using errcode = 'P0001';
end
$f$;
alter function public.teklif_kabul_kaniti_degismez() owner to postgres;

drop trigger if exists trg_teklif_kabul_kaniti_degismez on public.teklif_kabul_kaniti;
create trigger trg_teklif_kabul_kaniti_degismez
  before update or delete on public.teklif_kabul_kaniti
  for each row execute function public.teklif_kabul_kaniti_degismez();

drop trigger if exists trg_teklif_kabul_kaniti_truncate on public.teklif_kabul_kaniti;
create trigger trg_teklif_kabul_kaniti_truncate
  before truncate on public.teklif_kabul_kaniti
  for each statement execute function public.teklif_kabul_kaniti_degismez();

-- ───────── 5) geçiş tetiği ─────────
-- SÖZDİZİMİ SÖZLEŞMESİ (INV-QUOTE-1 R2/R3): izinli geçişler `old.status = '<kaynak>' and new.status in (...)` biçiminde, küçük harf, kaynak
-- ile `and` arasına başka şart girmez. Harita 20260826233000 ile BİREBİR aynıdır; yeni kapılar haritanın ALTINDA ayrı `if` bloklarındadır.
-- Fonksiyon artık SECURITY DEFINER: kanıt tablosu istemci rollerine kapalıdır, kapı onu sahibin yetkisiyle okur. Tetik fonksiyonuna
-- EXECUTE tetik tetiklenirken denetlenmez; istemci rollerinin doğrudan çağırma yetkisi aşağıda kaldırılır.
create or replace function public.enforce_quote_status_transition()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  izinli boolean := false;
begin
  -- GİRİŞ KİLİDİ (§4 "GİRİŞLER") — belge yalnız iki kapıdan doğar.
  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'requested') then
      raise exception 'giris kilidi: teklif yalnizca draft ya da requested olarak acilabilir (denenen: %)', new.status
        using errcode = 'P0001';
    end if;
    return new;
  end if;

  -- MUHATAP KİLİDİ ÖN KORUMALARI (durum değişmese de çalışır): muhatap kanıtı user_id boşluğuna dayanır, o yüzden
  -- (1) dolu user_id boşaltılamaz, (2) kabul/dönüşüm yazılırken user_id aynı güncellemede değiştirilemez.
  if old.user_id is not null and new.user_id is null then  -- [KAPI:user_bosalt]
    raise exception 'muhatap kilidi: dolu user_id bosaltilamaz (cetvel §2.5)'
      using errcode = 'P0001';
  end if;
  if new.status in ('accepted', 'converted') and old.status is distinct from new.status
     and old.user_id is distinct from new.user_id then  -- [KAPI:user_ayni_update]
    raise exception 'muhatap kilidi: durum ve user_id ayni guncellemede degisemez (cetvel §2.5)'
      using errcode = 'P0001';
  end if;

  -- KABUL SONRASI DONDURMA: kabul edilmiş teklifte kabulü tanımlayan alanlar (kanal, revizyon, damga, tutar, para birimi) değişemez.
  -- accept_ip bu listede değildir (maskeleme temizler). Satır karşılaştırması NULL'a duyarlıdır (`is distinct from`).
  if new.status in ('accepted', 'converted') and old.status = 'accepted'
     and (old.accept_channel, old.accepted_revision_no, old.accepted_at, old.total_amount, old.currency)
         is distinct from
         (new.accept_channel, new.accepted_revision_no, new.accepted_at, new.total_amount, new.currency) then  -- [KAPI:dondur]
    raise exception 'muhatap kilidi: kabul sonrasi kabul alanlari degisemez (cetvel §2.5.1)'
      using errcode = 'P0001';
  end if;

  if old.status = new.status then
    return new;
  end if;

  -- İZİNLİ GEÇİŞLER — SSOT aynası (yukarıdaki sözdizimi sözleşmesine tabi)
  if old.status = 'requested' and new.status in ('draft', 'rejected') then
    izinli := true;
  end if;
  if old.status = 'draft' and new.status in ('quoted', 'cancelled') then
    izinli := true;
  end if;
  if old.status = 'quoted' and new.status in ('accepted', 'rejected', 'expired', 'superseded', 'cancelled') then
    izinli := true;
  end if;
  if old.status = 'accepted' and new.status in ('converted') then
    izinli := true;
  end if;

  if not izinli then
    raise exception 'gecersiz teklif durum gecisi: % -> %', old.status, new.status
      using errcode = 'P0001';
  end if;

  -- 'converted' bağlantı + kod yolundan gelen kabulde kapalıdır: eski kanal link_code ise ya da teklifin kabul kanıtı varsa (kanal sonradan
  -- değiştirilmiş olsa bile) reddedilir.
  if new.status = 'converted' and (
       old.accept_channel is not distinct from 'link_code'  -- [KAPI:converted_kanit]
       or exists (select 1 from public.teklif_kabul_kaniti k
                   where k.eylem = 'kabul' and k.quote_id = new.id and k.tenant_id = new.tenant_id)
     ) then
    raise exception 'muhatap kilidi: baglanti + kod yolundan gelen kabul converted olamaz (cetvel §2.5.1)'
      using errcode = 'P0001';
  end if;

  -- ⭐ MUHATAP KİLİDİ (§2.5 / §15 R15): hesapsız belge ONAY yönüne yürüyemez; TEK İSTİSNA bağlantı + kod kanıtıdır (§2.5.1).
  -- Kapsam user_id'nin ŞİMDİKİ değerine bağlı DEĞİLDİR: önce ya da sonra boş olan ya da kanalı 'link_code' olan her kabul kanıt ister.
  -- 'converted' bu yoldaki kabullerde kapalı kalır (kapsam dışı). Kapı kanal adına değil KANIT SATIRINA bağlıdır: eylem = 'kabul', aynı teklif
  -- + kiracı + kabul edilen revizyon; tutar, para birimi ve alıcı türü kanıtla aynı. Karşılaştırmalar `is distinct from` ile (NULL geçirmez).
  if new.status in ('accepted', 'converted')
     and (old.user_id is null or new.user_id is null or new.accept_channel is not distinct from 'link_code') then
    if new.status = 'converted'
       or new.buyer_kind is null
       or new.accept_channel is distinct from 'link_code'
       or new.accepted_at is null
       or not exists (
         -- [KAPI:kanit]
         select 1
           from public.teklif_kabul_kaniti k
          where k.eylem = 'kabul'
            and k.quote_id = new.id
            and k.tenant_id = new.tenant_id
            and k.revision_no is not distinct from new.accepted_revision_no
            and k.toplam_kdv_haric is not distinct from new.total_amount
            and k.para_birimi is not distinct from new.currency
            and k.buyer_kind is not distinct from new.buyer_kind
            and k.maske_at is null
       ) then
      raise exception 'muhatap kilidi: hesapsiz teklif % durumuna gecemez (cetvel §2.5)', new.status
        using errcode = 'P0001';
    end if;
  end if;

  -- EK TEYİT: kanıt teyit istiyorsa kabul, satıcı teyidi (damga + teyit eden) kanıttan SONRA yazılmadıkça geçmez; user_id'den bağımsızdır.
  if new.status = 'accepted' and exists (
       select 1
         from public.teklif_kabul_kaniti k
        where k.eylem = 'kabul'  -- [KAPI:teyit]
          and k.quote_id = new.id
          and k.tenant_id = new.tenant_id
          and k.revision_no is not distinct from new.accepted_revision_no
          and k.teyit_gerekli
          and not (new.accept_confirmed_at is not null and new.accept_confirmed_by is not null
                   and new.accept_confirmed_at >= k.sunucu_damgasi)
     ) then
    raise exception 'muhatap kilidi: bu kabul ek satici teyidi ister (cetvel §2.5.1)'
      using errcode = 'P0001';
  end if;

  -- SÜRE VE SÜRÜM KAPISI (§6 kapı 2, §5/3, §7.2) — 'accepted' yazan HER çağıran için (admin ve service_role dahil).
  if new.status = 'accepted' then
    if new.superseded_by is not null
       or public.teklif_suresi_doldu(new.valid_until)  -- [KAPI:sure]
       or new.accepted_revision_no is distinct from new.revision_no then
      raise exception 'kabul kapisi: teklif guncel degil, suresi gecmis ya da kabul edilen revizyon yazili degil (cetvel §6, §7.2)'
        using errcode = 'P0001';
    end if;
  end if;

  -- YAYIM KAPISI (§6, §15 R10) — süresiz ya da para birimsiz belge yayımlanamaz.
  if new.status = 'quoted' and (new.valid_until is null or new.currency is null) then
    raise exception 'yayim kapisi: draft -> quoted icin valid_until ve currency zorunlu (cetvel §6/R10)'
      using errcode = 'P0001';
  end if;

  -- DÖNÜŞÜM KAPISI (§10)
  if new.status = 'converted' and new.converted_order_id is null then
    raise exception 'donusum kapisi: converted_order_id olmadan converted yazilamaz (cetvel §10)'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;
alter function public.enforce_quote_status_transition() owner to postgres;

-- ───────── 6) fonksiyonlar ─────────

-- Kod kontrolü (İÇ yardımcı). Yanlış kodda RAISE ETMEZ: RAISE sayacı geri sarardı. Sayaç (teklif, revizyon) toplamıdır, KÜMÜLATİFTİR ve eşikte belirteç iptal olur.
create or replace function public.teklif_kabul_kod_kontrol(p_belirtec_id uuid, p_amac text, p_kod_ozeti text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $f$
declare
  k public.teklif_kabul_kod%rowtype;
begin
  select * into k from public.teklif_kabul_kod where belirtec_id = p_belirtec_id and amac = p_amac for update;
  if not found then
    return 'kod_yok';
  end if;
  if k.son_kullanma <= now() then
    return 'kod_sure';
  end if;
  if k.kod_ozeti is distinct from p_kod_ozeti then
    update public.teklif_kabul_belirteci b
       set yanlis_deneme = b.yanlis_deneme + 1,
           iptal_at = case when b.yanlis_deneme + 1 >= public.teklif_kabul_sinir('yanlis_esik') then clock_timestamp() else b.iptal_at end,
           iptal_neden = case when b.yanlis_deneme + 1 >= public.teklif_kabul_sinir('yanlis_esik') then 'deneme_siniri' else b.iptal_neden end
     where b.id = p_belirtec_id;
    return 'kod_yanlis';  -- [KAPI:return]
  end if;
  return 'tamam';
end
$f$;
alter function public.teklif_kabul_kod_kontrol(uuid, text, text) owner to postgres;

-- Belirteç üretimi: (teklif, revizyon) başına tek aktif belirteç; öncekiler iptal olur. Özeti Edge hesaplar (HMAC), düz değer buraya gelmez.
-- Sayaçlar (yanlış deneme, gönderim, son gönderim, yenileme sayısı) (teklif, revizyon) üzerinden DEVREDİLİR: yenileme sayacı sıfırlamaz.
-- Eşikte kilitlenen revizyon otomatik yeni belirteç ALAMAZ ('kilitli'); açma yolu ayrı karttır.
-- Kilit sırası her yolda aynı: önce teklif satırı, sonra belirteç satırları.
create or replace function public.teklif_kabul_belirtec_ver(p_tenant_id uuid, p_quote_id uuid, p_belirtec_ozeti text, p_son_kullanma timestamptz)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $f$
declare
  q public.venthub_quotes%rowtype;
  v_onceki integer;
  v_yanlis integer;
  v_gonderim integer;
  v_son timestamptz;
  v_kilit boolean;
begin
  if p_tenant_id is null or p_quote_id is null or p_belirtec_ozeti is null or p_belirtec_ozeti !~ '^[0-9a-f]{64}$'
     or p_son_kullanma is null or p_son_kullanma <= now() then
    return 'girdi_gecersiz';
  end if;
  select * into q from public.venthub_quotes where id = p_quote_id and tenant_id = p_tenant_id for update;
  if not found then
    return 'teklif_yok';
  end if;
  if exists (select 1 from public.teklif_kabul_kaniti k
              where k.quote_id = q.id and k.tenant_id = q.tenant_id and k.revision_no = q.revision_no and k.eylem in ('kabul', 'ret')) then
    return 'karar_verilmis';
  end if;
  if q.status <> 'quoted' or q.superseded_by is not null or public.teklif_suresi_doldu(q.valid_until) or p_son_kullanma > q.valid_until then
    return 'teklif_kapali';
  end if;
  select count(*), coalesce(max(b.yanlis_deneme), 0), coalesce(max(b.gonderim_sayisi), 0), max(b.son_gonderim),
         coalesce(bool_or(b.iptal_neden = 'deneme_siniri'), false)
    into v_onceki, v_yanlis, v_gonderim, v_son, v_kilit
    from public.teklif_kabul_belirteci b
   where b.quote_id = q.id and b.tenant_id = q.tenant_id and b.revision_no = q.revision_no;
  if v_onceki >= public.teklif_kabul_sinir('belirtec_en_cok') then  -- [KAPI:tavan]
    return 'sinir';
  end if;
  if v_kilit or v_yanlis >= public.teklif_kabul_sinir('yanlis_esik') then  -- [KAPI:kilitli]
    return 'kilitli';
  end if;
  update public.teklif_kabul_belirteci
     set iptal_at = clock_timestamp(), iptal_neden = 'yenilendi'
   where quote_id = q.id and revision_no = q.revision_no and iptal_at is null;
  insert into public.teklif_kabul_belirteci (tenant_id, quote_id, revision_no, belirtec_ozeti, son_kullanma, yanlis_deneme, gonderim_sayisi, son_gonderim, yenileme_sayisi)
  values (q.tenant_id, q.id, q.revision_no, p_belirtec_ozeti, p_son_kullanma, v_yanlis, v_gonderim, v_son, v_onceki);  -- [KAPI:devir]
  return 'tamam';
end
$f$;
alter function public.teklif_kabul_belirtec_ver(uuid, uuid, text, timestamptz) owner to postgres;

-- Kod gönderimi: adres teklif kaydından okunur (çağıran adres veremez). Eski kod aynı amaçta DEĞİŞİR; yanlış deneme sayacı SIFIRLANMAZ.
-- Kanal bugün yalnız 'eposta'. Kiracı çağıran tarafından verilir ve belirtecin kiracısıyla eşleşmezse belirteç yok sayılır.
create or replace function public.teklif_kabul_kod_ver(p_tenant_id uuid, p_belirtec_ozeti text, p_amac text, p_kod_ozeti text, p_kanal text)
returns table (sonuc text, adres text)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $f$
declare
  b public.teklif_kabul_belirteci%rowtype;
  q public.venthub_quotes%rowtype;
  v_adres text;
begin
  if p_tenant_id is null or p_belirtec_ozeti is null or p_belirtec_ozeti !~ '^[0-9a-f]{64}$' or p_kod_ozeti is null or p_kod_ozeti !~ '^[0-9a-f]{64}$'
     or p_amac is null or p_amac not in ('kabul', 'ret', 'istek') or p_kanal is distinct from 'eposta' then
    return query select 'girdi_gecersiz'::text, null::text;
    return;
  end if;
  select * into b from public.teklif_kabul_belirteci where belirtec_ozeti = p_belirtec_ozeti;
  if not found or b.tenant_id is distinct from p_tenant_id then
    return query select 'belirtec_yok'::text, null::text;
    return;
  end if;
  -- kilit sırası: önce teklif, sonra belirteç
  select * into q from public.venthub_quotes where id = b.quote_id and tenant_id = b.tenant_id for update;
  select * into b from public.teklif_kabul_belirteci where id = b.id for update;
  if found and b.iptal_neden = 'kullanildi' then  -- [KAPI:kullanildi]
    return query select 'karar_verilmis'::text, null::text;
    return;
  end if;
  if not found or b.iptal_at is not null or b.son_kullanma <= now() then
    return query select 'belirtec_yok'::text, null::text;
    return;
  end if;
  if q.id is null then
    return query select 'teklif_kapali'::text, null::text;
    return;
  end if;
  if exists (select 1 from public.teklif_kabul_kaniti k
              where k.quote_id = q.id and k.tenant_id = q.tenant_id and k.revision_no = b.revision_no and k.eylem in ('kabul', 'ret')) then
    return query select 'karar_verilmis'::text, null::text;
    return;
  end if;
  if q.status <> 'quoted' or q.superseded_by is not null or q.revision_no is distinct from b.revision_no
     or public.teklif_suresi_doldu(q.valid_until) then
    return query select 'teklif_kapali'::text, null::text;
    return;
  end if;
  v_adres := q.contact_email;
  if v_adres is null or btrim(v_adres) = '' then
    return query select 'adres_yok'::text, null::text;
    return;
  end if;
  if b.gonderim_sayisi >= public.teklif_kabul_sinir('gonderim_en_cok') then
    return query select 'sinir'::text, null::text;
    return;
  end if;
  if b.son_gonderim is not null and clock_timestamp() - b.son_gonderim < make_interval(secs => public.teklif_kabul_sinir('gonderim_aralik_sn')) then
    return query select 'cok_sik'::text, null::text;
    return;
  end if;
  delete from public.teklif_kabul_kod where belirtec_id = b.id and amac = p_amac;
  insert into public.teklif_kabul_kod (tenant_id, belirtec_id, amac, kod_ozeti, kanal, gonderilen_adres, son_kullanma)
  values (b.tenant_id, b.id, p_amac, p_kod_ozeti, p_kanal, v_adres, clock_timestamp() + make_interval(secs => public.teklif_kabul_sinir('kod_omur_sn')));
  update public.teklif_kabul_belirteci
     set gonderim_sayisi = gonderim_sayisi + 1, son_gonderim = clock_timestamp()
   where id = b.id;
  return query select 'tamam'::text, v_adres;
end
$f$;
alter function public.teklif_kabul_kod_ver(uuid, text, text, text, text) owner to postgres;

-- Eylem kaydı (kabul / ret / istek): belirteç + kod + sürüm doğrulanır, kanıt YAZILIR, ancak sonra teklif durumu değişir.
-- Dönüş: sonuc ∈ tamam | beklemede | belirtec_yok | kod_yanlis | kod_sure | kod_yok | surum_uyusmadi | teklif_kapali | girdi_gecersiz | ip_gecersiz
--   | alici_turu_yok | karar_verilmis. Hiçbir iş sonucu RAISE ile dönmez (yanlış deneme sayacı ve kod tüketimi geri sarılmasın).
-- guncel_toplam/para_birimi yalnız surum_uyusmadi için dolu (müşteriye güncel KDV hariç toplam gösterilir).
create or replace function public.teklif_kabul_eylem_kaydet(
  p_tenant_id uuid, p_eylem text, p_belirtec_ozeti text, p_kod_ozeti text, p_istek_ip inet,
  p_gorulen_revizyon integer, p_gorulen_toplam numeric,
  p_ad text default null, p_unvan text default null, p_onaylar jsonb default null,
  p_beyan_surumu text default null, p_beyan_ozeti text default null, p_metin text default null
)
returns table (sonuc text, guncel_toplam numeric, para_birimi text)
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $f$
declare
  b public.teklif_kabul_belirteci%rowtype;
  q public.venthub_quotes%rowtype;
  k public.teklif_kabul_kod%rowtype;
  v_kod text;
  v_ayar jsonb;
  v_esik numeric;
  v_esik_para text;
  v_teyit boolean := false;
  v_ozet text;
  v_kanit uuid;
  v_damga timestamptz := clock_timestamp();
begin
  if p_tenant_id is null or p_eylem is null or p_eylem not in ('kabul', 'ret', 'istek') or p_belirtec_ozeti is null or p_belirtec_ozeti !~ '^[0-9a-f]{64}$'
     or p_kod_ozeti is null or p_kod_ozeti !~ '^[0-9a-f]{64}$' or p_gorulen_revizyon is null or p_gorulen_toplam is null then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;
  -- İstek IP'si sunucudan gelir; geçersizse kabul REDDEDİLİR, yedek değer yoktur.
  if p_istek_ip is null then
    return query select 'ip_gecersiz'::text, null::numeric, null::text;
    return;
  end if;
  if p_metin is not null and char_length(p_metin) > 4000 then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;
  if p_eylem = 'kabul' and (p_ad is null or btrim(p_ad) = '' or char_length(p_ad) > 200 or char_length(coalesce(p_unvan, '')) > 200
       or p_onaylar is null or jsonb_typeof(p_onaylar) <> 'object' or octet_length(p_onaylar::text) > 2000
       or p_beyan_surumu is null or btrim(p_beyan_surumu) = '' or char_length(p_beyan_surumu) > 64
       or p_beyan_ozeti is null or p_beyan_ozeti !~ '^[0-9a-f]{64}$') then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;
  if p_eylem = 'istek' and (p_metin is null or btrim(p_metin) = '') then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;

  select * into b from public.teklif_kabul_belirteci where belirtec_ozeti = p_belirtec_ozeti;
  if not found or b.tenant_id is distinct from p_tenant_id then
    return query select 'belirtec_yok'::text, null::numeric, null::text;
    return;
  end if;
  -- kilit sırası: önce teklif, sonra belirteç
  select * into q from public.venthub_quotes where id = b.quote_id and tenant_id = b.tenant_id for update;
  select * into b from public.teklif_kabul_belirteci where id = b.id for update;
  if found and b.iptal_neden = 'kullanildi' then  -- [KAPI:kullanildi]
    return query select 'karar_verilmis'::text, null::numeric, null::text;
    return;
  end if;
  if not found or b.iptal_at is not null or b.son_kullanma <= now() then
    return query select 'belirtec_yok'::text, null::numeric, null::text;
    return;
  end if;
  if q.id is null or q.status <> 'quoted' or q.superseded_by is not null or public.teklif_suresi_doldu(q.valid_until)
     or q.revision_no is distinct from b.revision_no then
    return query select 'teklif_kapali'::text, null::numeric, null::text;
    return;
  end if;
  if p_eylem in ('kabul', 'ret') and exists (
       select 1 from public.teklif_kabul_kaniti x
        where x.quote_id = q.id and x.tenant_id = q.tenant_id and x.revision_no = q.revision_no and x.eylem in ('kabul', 'ret')) then
    return query select 'karar_verilmis'::text, null::numeric, null::text;
    return;
  end if;

  v_kod := public.teklif_kabul_kod_kontrol(b.id, p_eylem, p_kod_ozeti);
  if v_kod <> 'tamam' then
    return query select v_kod, null::numeric, null::text;
    return;
  end if;

  -- 409: müşterinin gördüğü sürüm ve KDV hariç toplam kayıtla aynı olmalı; tutar istemciden ALINMAZ, yalnız karşılaştırılır.
  if p_gorulen_revizyon is distinct from q.revision_no or p_gorulen_toplam is distinct from q.total_amount then
    return query select 'surum_uyusmadi'::text, q.total_amount, q.currency::text;
    return;
  end if;
  if p_eylem = 'kabul' and q.buyer_kind is null then
    return query select 'alici_turu_yok'::text, null::numeric, null::text;
    return;
  end if;
  -- Tüketicide ön bilgilendirme ve mesafeli satış onayı ikisi de açık true olmadan kabul yazılmaz (kanıt tablosu CHECK'i aynı kuralı taşır).
  -- coalesce şart: eksik anahtar NULL üretir, NULL ne `not` ne CHECK tarafından reddedilir.
  if p_eylem = 'kabul' and q.buyer_kind = 'tuketici'
     and not coalesce((p_onaylar -> 'onBilgi') = 'true'::jsonb and (p_onaylar -> 'mesafeli') = 'true'::jsonb, false) then
    return query select 'girdi_gecersiz'::text, null::numeric, null::text;
    return;
  end if;

  -- Yüksek tutar ek teyit: değer KARAR BEKLİYOR; tanımsız ya da para birimi uyuşmazsa FAIL-CLOSED (kabul beklemede kalır).
  if p_eylem = 'kabul' then
    select deger into v_ayar from public.firma_ayar where tenant_id = q.tenant_id and alan = 'teklif';
    v_esik := case when jsonb_typeof(v_ayar -> 'kabul_ek_teyit_esigi') = 'number' then (v_ayar ->> 'kabul_ek_teyit_esigi')::numeric end;
    v_esik_para := case when jsonb_typeof(v_ayar -> 'kabul_ek_teyit_para_birimi') = 'string' then v_ayar ->> 'kabul_ek_teyit_para_birimi' end;
    v_teyit := v_esik is null or v_esik_para is null or v_esik_para is distinct from q.currency::text or q.total_amount is null or q.total_amount > v_esik;
  end if;

  -- Kalem + toplam özeti: sunucu hesaplar (istemci özeti kanıt değildir).
  select encode(sha256(convert_to(
           coalesce(string_agg(format('%s|%s|%s|%s|%s|%s', coalesce(i.line_no, 0), i.product_id, i.product_name, i.qty, i.unit_price, coalesce(i.discount_rate, 0)),
                               E'\n' order by coalesce(i.line_no, 0), i.id), '')
           || E'\n' || coalesce(q.total_amount::text, '') || '|' || coalesce(q.currency::text, ''), 'UTF8')), 'hex')
    into v_ozet
    from public.venthub_quote_items i where i.quote_id = q.id;

  select * into k from public.teklif_kabul_kod where belirtec_id = b.id and amac = p_eylem;

  insert into public.teklif_kabul_kaniti (
    tenant_id, quote_id, revision_no, eylem, belirtec_id, sunucu_damgasi, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres,
    ad, unvan, metin, onaylar, beyan_surumu, beyan_ozeti, kalem_ozeti, toplam_kdv_haric, para_birimi, buyer_kind, teyit_gerekli
  ) values (
    q.tenant_id, q.id, q.revision_no, p_eylem, b.id, v_damga, p_istek_ip, k.kod_ozeti, k.kanal, k.gonderilen_adres,
    case when p_eylem = 'kabul' then btrim(p_ad) else null end, case when p_eylem = 'kabul' then nullif(btrim(coalesce(p_unvan, '')), '') else null end,
    p_metin, case when p_eylem = 'kabul' then p_onaylar else null end, case when p_eylem = 'kabul' then p_beyan_surumu else null end,
    case when p_eylem = 'kabul' then p_beyan_ozeti else null end, v_ozet, q.total_amount, q.currency, q.buyer_kind, v_teyit
  )
  on conflict (quote_id, revision_no) where eylem in ('kabul', 'ret') do nothing
  returning id into v_kanit;
  if v_kanit is null and p_eylem in ('kabul', 'ret') then
    return query select 'karar_verilmis'::text, null::numeric, null::text;
    return;
  end if;

  delete from public.teklif_kabul_kod where id = k.id;

  if p_eylem = 'kabul' then
    update public.teklif_kabul_belirteci set iptal_at = v_damga, iptal_neden = 'kullanildi' where id = b.id;
    if v_teyit then
      return query select 'beklemede'::text, null::numeric, null::text;
      return;
    end if;
    update public.venthub_quotes
       set status = 'accepted', accepted_at = v_damga, accept_channel = 'link_code', accepted_revision_no = q.revision_no,
           accept_ip = p_istek_ip, accept_declaration_version = p_beyan_surumu
     where id = q.id and tenant_id = q.tenant_id and status = 'quoted';
  elsif p_eylem = 'ret' then
    update public.teklif_kabul_belirteci set iptal_at = v_damga, iptal_neden = 'kullanildi' where id = b.id;
    update public.venthub_quotes set status = 'rejected' where id = q.id and tenant_id = q.tenant_id and status = 'quoted';
  end if;
  return query select 'tamam'::text, null::numeric, null::text;
end
$f$;
alter function public.teklif_kabul_eylem_kaydet(uuid, text, text, text, inet, integer, numeric, text, text, jsonb, text, text, text) owner to postgres;

-- Kanıt çıkış yolu: kişisel alanları maskeler, kanıt satırını SİLMEZ ve başka kanıt alanına dokunmaz (tetik bunu doğrular). Aynı işlemde
-- (a) teklif_kabul_kod satırları silinir, (b) kabul hesapsız yoldan geldiyse venthub_quotes.accept_ip temizlenir, (c) admin_audit_log'a
-- neden + aktör + sayılarla (kişisel veri YOK) tek satır yazılır. Teklif 'quoted' iken çalışmaz ('maske_reddedildi'): açık karar bekleyen
-- belgenin kanıtı maskelenmez. Saklama süresi kararı bekliyor; ne zaman çağrılacağını bu fonksiyon belirlemez.
-- İletişim alanları (contact_*) bu fonksiyonun kapsamı DIŞINDADIR (ayrı kart).
create or replace function public.teklif_kabul_kaniti_maskele(p_tenant_id uuid, p_quote_id uuid, p_neden text, p_aktor uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $f$
declare
  q public.venthub_quotes%rowtype;
  v_say integer;
  v_kod integer;
  v_ip boolean := false;
begin
  if p_tenant_id is null or p_quote_id is null or p_aktor is null or p_neden is null or char_length(btrim(p_neden)) not between 3 and 500 then
    return 'girdi_gecersiz';
  end if;
  select * into q from public.venthub_quotes where id = p_quote_id and tenant_id = p_tenant_id for update;
  if not found then
    return 'teklif_yok';
  end if;
  if q.status = 'quoted' then  -- [KAPI:maske_durum]
    return 'maske_reddedildi';
  end if;
  -- kod satırları (gönderilen adres taşır) kanıt olsun olmasın silinir
  delete from public.teklif_kabul_kod c
   using public.teklif_kabul_belirteci b
   where c.belirtec_id = b.id and b.tenant_id = p_tenant_id and b.quote_id = p_quote_id;
  get diagnostics v_kod = row_count;
  perform set_config('venthub.kanit_maske', 'on', true);
  update public.teklif_kabul_kaniti
     set istek_ip = null, gonderilen_adres = null, ad = case when ad is null then null else 'maskelendi' end, unvan = null, metin = null,
         maske_at = clock_timestamp()
   where tenant_id = p_tenant_id and quote_id = p_quote_id and maske_at is null;
  get diagnostics v_say = row_count;
  perform set_config('venthub.kanit_maske', 'off', true);
  if v_say = 0 and v_kod = 0 then
    return 'maske_yok';
  end if;
  if q.accept_channel = 'link_code' and q.accept_ip is not null then
    update public.venthub_quotes set accept_ip = null where id = q.id and tenant_id = q.tenant_id;
    v_ip := true;
  end if;
  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)
  values (p_aktor, 'teklif_kabul_kaniti', p_quote_id::text, 'UPDATE', null,
          jsonb_build_object('maskelenen_kanit', v_say, 'silinen_kod', v_kod, 'accept_ip_temizlendi', v_ip), btrim(p_neden), p_tenant_id);
  return 'tamam';
end
$f$;
alter function public.teklif_kabul_kaniti_maskele(uuid, uuid, text, uuid) owner to postgres;

-- ───────── 7) yetkiler: açık ADLARLA ─────────
-- İç yardımcılar, tetik fonksiyonları ve sabitler kimseye açık değil; istemciye dönük 4 fonksiyon yalnız service_role.

revoke all on function public.teklif_kabul_sinir(text) from public, anon, authenticated, service_role;
revoke all on function public.teklif_suresi_doldu(timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.teklif_kabul_kaniti_degismez() from public, anon, authenticated, service_role;
revoke all on function public.enforce_quote_status_transition() from public, anon, authenticated, service_role;
revoke all on function public.teklif_kabul_kod_kontrol(uuid, text, text) from public, anon, authenticated, service_role;

revoke all on function public.teklif_kabul_belirtec_ver(uuid, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.teklif_kabul_belirtec_ver(uuid, uuid, text, timestamptz) to service_role;
revoke all on function public.teklif_kabul_kod_ver(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.teklif_kabul_kod_ver(uuid, text, text, text, text) to service_role;
revoke all on function public.teklif_kabul_eylem_kaydet(uuid, text, text, text, inet, integer, numeric, text, text, jsonb, text, text, text) from public, anon, authenticated;
grant execute on function public.teklif_kabul_eylem_kaydet(uuid, text, text, text, inet, integer, numeric, text, text, jsonb, text, text, text) to service_role;
revoke all on function public.teklif_kabul_kaniti_maskele(uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.teklif_kabul_kaniti_maskele(uuid, uuid, text, uuid) to service_role;

-- ───────── 8) e-posta defteri olayları ─────────
do $f$
begin
  alter table public.quote_email_events drop constraint if exists quote_email_events_event_check;
  alter table public.quote_email_events add constraint quote_email_events_event_check
    check (event = any (array['request_created', 'quote_published', 'accept_code_sent', 'accept_recorded', 'accept_request_recorded'])) not valid;
end
$f$;
alter table public.quote_email_events validate constraint quote_email_events_event_check;

-- ───────── 9) doğrulama (işlem içi; düşerse hepsi geri sarılır) ─────────
do $f$
declare
  t text;
  r text;
  p text;
  f text;
begin
  foreach t in array array['teklif_kabul_belirteci', 'teklif_kabul_kod', 'teklif_kabul_kaniti'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception 'STS-61: % icin RLS kapali', t;
    end if;
    foreach r in array array['anon', 'authenticated'] loop
      foreach p in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES'] loop
        if has_table_privilege(r, 'public.' || t, p) then
          raise exception 'STS-61: % tablosunda % icin % acik', t, r, p;
        end if;
      end loop;
    end loop;
  end loop;
  foreach p in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES'] loop
    if has_table_privilege('service_role', 'public.teklif_kabul_kaniti', p) then
      raise exception 'STS-61: service_role kanit tablosunda % yapabiliyor', p;
    end if;
  end loop;
  if not has_table_privilege('service_role', 'public.teklif_kabul_kaniti', 'SELECT') then
    raise exception 'STS-61: service_role kanit SELECT yetkisi eksik';
  end if;
  foreach f in array array[
    'public.teklif_kabul_belirtec_ver(uuid, uuid, text, timestamptz)', 'public.teklif_kabul_kod_ver(uuid, text, text, text, text)',
    'public.teklif_kabul_eylem_kaydet(uuid, text, text, text, inet, integer, numeric, text, text, jsonb, text, text, text)',
    'public.teklif_kabul_kaniti_maskele(uuid, uuid, text, uuid)'
  ] loop
    foreach r in array array['public', 'anon', 'authenticated'] loop
      if has_function_privilege(r, f, 'EXECUTE') then
        raise exception 'STS-61: % icin % EXECUTE acik', f, r;
      end if;
    end loop;
    if not has_function_privilege('service_role', f, 'EXECUTE') then
      raise exception 'STS-61: % icin service_role EXECUTE yok', f;
    end if;
  end loop;
  foreach f in array array[
    'public.teklif_kabul_sinir(text)', 'public.teklif_suresi_doldu(timestamptz)', 'public.teklif_kabul_kaniti_degismez()',
    'public.enforce_quote_status_transition()', 'public.teklif_kabul_kod_kontrol(uuid, text, text)'
  ] loop
    foreach r in array array['public', 'anon', 'authenticated', 'service_role'] loop
      if has_function_privilege(r, f, 'EXECUTE') then
        raise exception 'STS-61: ic fonksiyon % icin % EXECUTE acik', f, r;
      end if;
    end loop;
  end loop;
  foreach f in array array['accepted_at', 'accept_channel', 'accepted_revision_no'] loop
    if has_column_privilege('authenticated', 'public.venthub_quotes', f, 'UPDATE') then
      raise exception 'STS-61: authenticated venthub_quotes.% UPDATE yetkisi hala var', f;
    end if;
  end loop;
  if not has_column_privilege('authenticated', 'public.venthub_quotes', 'status', 'UPDATE') then
    raise exception 'STS-61: authenticated status UPDATE grant''i kayboldu (ret yolu)';
  end if;
  if not (select prosecdef from pg_proc where oid = 'public.enforce_quote_status_transition()'::regprocedure) then
    raise exception 'STS-61: enforce_quote_status_transition SECURITY DEFINER degil';
  end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.teklif_kabul_kaniti'::regclass and not tgisinternal) <> 2 then
    raise exception 'STS-61: kanit degismezlik tetikleri eksik';
  end if;
  if not exists (select 1 from pg_constraint where conname = 'teklif_kabul_kaniti_belirtec_fk' and conrelid = 'public.teklif_kabul_kaniti'::regclass and contype = 'f') then
    raise exception 'STS-61: kanit -> belirtec bilesik baglantisi eksik';
  end if;
  foreach f in array array[
    'public.teklif_kabul_sinir(text)', 'public.teklif_suresi_doldu(timestamptz)', 'public.teklif_kabul_kaniti_degismez()',
    'public.enforce_quote_status_transition()', 'public.teklif_kabul_kod_kontrol(uuid, text, text)',
    'public.teklif_kabul_belirtec_ver(uuid, uuid, text, timestamptz)', 'public.teklif_kabul_kod_ver(uuid, text, text, text, text)',
    'public.teklif_kabul_eylem_kaydet(uuid, text, text, text, inet, integer, numeric, text, text, jsonb, text, text, text)',
    'public.teklif_kabul_kaniti_maskele(uuid, uuid, text, uuid)'
  ] loop
    if (select pg_get_userbyid(proowner) from pg_proc where oid = f::regprocedure) <> 'postgres' then
      raise exception 'STS-61: % sahibi postgres degil', f;
    end if;
  end loop;
end
$f$;

commit;
