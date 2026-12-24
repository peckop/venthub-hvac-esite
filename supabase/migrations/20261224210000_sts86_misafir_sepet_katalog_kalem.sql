-- squawk-ignore-file require-concurrent-index-creation, disallowed-unique-constraint, ban-drop-not-null
-- STS-86 P1 · MİSAFİR SEPET + KATALOG KALEMİ: misafir_sepet, sipariş/kalem şeması, vitrin_fiyat, stok düşümü (Y1), misafir_siparis_olustur, temizleme
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NİÇİN (plan docs/plans/misafir-sepet-dogrulama-sts86-2026-12-24.md v7 §2 P1, §4; OPS K1=b, 24 Aralık 2026)
-- ═════════════════════════════════════════════════════════════════════════════
-- Yeni site misafirin (üyeliksiz) sepetini sunucuda dondurup ödemeye taşıyacak ve sipariş kalemini `katalog_model`'e bağlayacak.
-- Bugün venthub_orders.user_id ve venthub_order_items.product_id NOT NULL, fiyatın tek yolu (`vitrin_fiyat`) canlıda YOK.
-- Bu migration TEK BAŞINA davranış değiştirmez: yazan uçlar (Edge `sepet-dogrula`, `iyzico-payment` sepet dalı) ayrı PR'dır (P2), satış kipi kapalıdır.
-- Edge ya da site kodu bu dosyada YOKTUR.
--
-- ═════════════════════════════════════════════════════════════════════════════
-- NE YAPAR
-- ═════════════════════════════════════════════════════════════════════════════
--  1) public.misafir_sepet: sunucuda dondurulmuş sepet (tutarlar kuruş, belirteç yalnız HMAC özeti). RLS AÇIK, politika YOK, anon/authenticated tüm hak
--     REVOKE; yalnız service_role. UNIQUE (tenant_id, istek_anahtari), UNIQUE (tenant_id, belirtec_ozeti); toplam CHECK'i
--     genel = ara_net + kdv + kargo; kullanildi CHECK'i; kalem sayısı 1-50.
--  2) public.venthub_orders: ek kolonlar (misafir, misafir_sepet_id UNIQUE, kargo_tutari, anonimlestirildi_at, checkout_form_url, form_acildi_at,
--     form_kilidi_at, form_kilidi_sahibi, onceki_odeme_tokenlari, on_bilgi_kopyasi, yasal_onay_kaydi); user_id NULLABLE; sahip CHECK'i
--     (user_id dolu YA DA anonimlestirildi_at dolu YA DA misafir ve e-posta dolu). Eski legal_consents'e DOKUNULMAZ.
--  3) public.venthub_order_items: katalog_model_id + KİRACILI bileşik FK (tenant_id, katalog_model_id) -> katalog_model(tenant_id, id) RESTRICT (M5),
--     product_id NULLABLE, CHECK product_id ve katalog_model_id'den TAM biri dolu. product_snapshot jsonb NOT NULL ZATEN vardı (eklenmez).
--  4) public.vitrin_fiyat(uuid[]) (SECURITY DEFINER) + iç yardımcı vitrin_fiyat_kiraci(uuid, uuid[]) (Y2).
--  5) public.process_order_stock_reduction: product_id NULL (katalog) kalemi artık sessizce atlanmaz: success=false + failed_products (Y1). Eski sipariş
--     sonucu BİREBİR aynı kalır. process_order_stock_restore DEĞİŞMEZ: envanter HAREKETİNDEN yürür, katalog kalemi hareket üretmediği için etkilenmez.
--  6) public.misafir_siparis_olustur(...) (SECURITY DEFINER, yalnız service_role): sepeti kilitler, durum/süre/kiracıyı doğrular, stok ve fiyatı
--     yeniden ölçer, sipariş + kalemleri yazar, sepeti tüketir. HER ret RAISE (tüm işlem geri alınır).
--  7) public.misafir_kurus(numeric) ve public.misafir_kargo_kurus_ayir(bigint, numeric): saf yardımcılar (tek yuvarlama kuralı, kargo brüt -> net + KDV).
--  8) public.misafir_sepet_temizle() + günlük pg_cron 'misafir-sepet-temizle' (satis_talep_imha kalıbı).
--  9) KVKK: anonymize_user_personal_data (imza ve ACL aynı, gövde tabanla aynı) süresi dolmuş siparişte STS-86 kişisel veri kolonlarını da temizler ve
--     anonimlestirildi_at yazar; misafir_siparis_anonimlestir (kiracı süzgeçli, yalnız service_role, varsayılan kuru kip) misafir siparişleri için aynı işi
--     yapar. SAKLAMA: sipariş kaydı ispat için en az 3 yıl, ticari kayıt 10 yıl (MSY m.20, TTK m.82); işlev süresi dolmamış kayda dokunmaz (ayrıntı 7b başlığında).
--
-- ═════════════════════════════════════════════════════════════════════════════
-- KARARLAR VE SINIRLAR (adıyla)
-- ═════════════════════════════════════════════════════════════════════════════
--  · KURUŞ KURALI (tek): kuruş = round(tutar * 100) (numeric, yarım yukarı). net ve brüt AYRI AYRI yuvarlanır; net brütten türetilmez (pricing-standard §5).
--    Sipariş tutarları numeric(10,2)'dir (= kuruş / 100). Sepet kalemi ve toplamlar kuruş (bigint).
--  · TOPLAM: ara_toplam_net = Σ net×adet; kdv_kurus = Σ (brüt−net)×adet + kargo_kdv_kurus; genel = ara_toplam_net + kdv_kurus + kargo_kurus
--    (= Σ brüt×adet + kargo brüt). Sipariş: total_amount = genel/100; subtotal_snapshot = Σ brüt×adet/100 (kargosuz ürün toplamı);
--    kargo_tutari = (kargo_kurus + kargo_kdv_kurus)/100 YALNIZ > 0 iken (aksi NULL). KARGO satırı sipariş KALEMİ DEĞİLDİR (kalem ya ürün ya katalog modeli).
--  · KARGO KDV: P1'e YALNIZ kargo_kdv_kurus (DEFAULT 0) girer; kargo_kdv_orani anahtarı YOK (plan §5). misafir_kargo_kurus_ayir yalnız SAF bir işlevdir,
--    siparişte çağrılmaz: Edge, sepeti yazarken net ve KDV'yi onunla ayırır.
--  · vitrin_fiyat KİRACI: oturum claim'i yoksa (service_role çağrısı) jwt_tenant_id() GÖMÜLÜ VARSAYILAN kiracıya düşer. Bu bilerek böyledir ve burada
--    açık yazılıdır: dönen satır yalnız çağıranın (jwt_tenant_id) kiracısının modelidir; sunucu kiracısı başka ise satır DÖNMEZ (Edge bunu
--    URUN_SATILAMAZ sayar). misafir_siparis_olustur ise iç yardımcıyı sepetin KENDİ kiracısıyla çağırır (claim'e bağlı değildir).
--    organizations.tier_level -> liste eşlemesi kararlaşmadığı için oturumlu dal da STANDART liste döner.
--  · vitrin_fiyat satır dönmez (NULL döndürmez): teklif modu, yayında değil, satış kipi kapalı, fiyatsız/TRY dışı/standart dışı/geçersiz liste.
--    apps/site/lib/services/katalog/fiyat.ts "satır yok" ve "net/brüt NULL" durumlarını TEKLİF sayar: uyumludur.
--  · Hata kodları (RAISE, SQLSTATE PT409/PT422/PT404/PT403; ileti = kod): SEPET_BULUNAMADI, SEPET_KULLANILDI, SEPET_IPTAL, SEPET_SURESI_DOLDU,
--    URUN_SATILAMAZ, FIYAT_YOK, FIYAT_DEGISTI, STOK_YETERSIZ, KALEM_BOZUK, SEPET_TUTAR_TUTARSIZ, MUSTERI_EPOSTA_YOK, ADRES_YOK.
--    Sıra: durum/süre/kiracı, sonra kalem biçimi, sonra URUN_SATILAMAZ (tüm kalemler), FIYAT_DEGISTI (tüm kalemler), en son STOK_YETERSIZ.
--  · STOK: katalog_model_stok yeniden ÖLÇÜLÜR ama DÜŞÜLMEZ ve KİLİTLENMEZ (katalog stok düşümü ERP-2 işidir, STS-89); ölçüm satırı yok = STOK_YETERSIZ.
--  · Eski sipariş yolu ve oturumsuz sipariş sorguları DEĞİŞMEZ; user_id NULL siparişte orders_select_policy (user_id = auth.uid()) eşleşmez, yani
--    misafir siparişi istemciye görünmez (yalnız service_role ve yönetici). İstemciden yazma istemci_yazma_bekcisi ile zaten kapalıdır.
--
-- İDEMPOTENT: tablolar/kolonlar/indeksler `if not exists`, kısıtlar pg_constraint kontrolüyle, işlevler `create or replace`; ikinci uygulama hatasızdır.
-- CHECK ve FK kısıtları NOT VALID eklenir (do bloğu), doğrulama (VALIDATE) AYRI ifadelerle bloğun DIŞINDA (INV-MIGRATION-3). Tek işlem, tek commit.
-- Satır sayısı (venthub_orders, venthub_order_items) ÖLÇÜLMEDİ; indeks ve kısıt doğrulaması küçük tablo varsayımına dayanır (lock_timeout 5s ile korunur).
--
-- GERİ ALMA: scripts/db/geri-alma/20261224210000_sts86_misafir_sepet_katalog_kalem.geri-al.sql
--            ÖNCE uç kapatılır. İlk misafir siparişinden / katalog kalemli siparişten sonra TAM geri alma İMKÂNSIZDIR: betik tablo kilidi altında sayar,
--            varsa DURUR ve açıklayıcı hata verir; yoksa geri alır.
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).
--
-- DOĞRULAMA (merge sonrası, salt okuma):
--   select to_regclass('public.misafir_sepet');                                                                                  → dolu
--   select has_table_privilege('anon', 'public.misafir_sepet', 'select'), has_table_privilege('authenticated', 'public.misafir_sepet', 'select');   → false, false
--   select has_function_privilege('anon', 'public.misafir_siparis_olustur(uuid,uuid,text,uuid,text,text,text,jsonb,jsonb,jsonb,text,jsonb,text,text,text)', 'execute');   → false
--   select has_function_privilege('anon', 'public.vitrin_fiyat(uuid[])', 'execute');                                             → true (kasıtlı)
--   select count(*) from public.venthub_orders where misafir or misafir_sepet_id is not null;                                    → 0 (uç henüz yazmıyor)
--   select jobname, schedule from cron.job where jobname = 'misafir-sepet-temizle';                                              → '41 3 * * *'
--   select conname, convalidated from pg_constraint where conname like any (array['venthub_orders_sahip_ck','venthub_order_items_kaynak_ck','venthub_order_items_katalog_model_fk','venthub_orders_misafir_sepet_fk']);   → hepsi true
--
-- Uygulama sonrası şema tabanı ve src/types/database.types.ts yeniden üretilir (INV-TABAN-TAZE-1, INV-TIP-DRIFT-1; merge sonrası supabase:gen PR'ı).

set lock_timeout = '5s';
set statement_timeout = '60s';

begin;

-- ───────── 1) misafir_sepet ─────────
create table if not exists public.misafir_sepet (
  id                      uuid primary key default gen_random_uuid(),
  tenant_id               uuid not null references public.tenants (id),
  belirtec_ozeti          text not null,
  sir_surumu              integer not null,
  istek_anahtari          uuid not null,
  govde_ozeti             text not null,
  durum                   text not null default 'hazir',
  son_kullanma            timestamptz not null,
  kalemler                jsonb not null,
  ara_toplam_net_kurus    bigint not null,
  kdv_kurus               bigint not null,
  kargo_kurus             bigint not null default 0,
  kargo_kdv_kurus         bigint not null default 0,
  genel_toplam_kurus      bigint not null,
  para_birimi             text not null default 'TRY',
  teslim_yontemi          text not null,
  istemci_ozeti           text,
  siparis_id              uuid,
  kullanildi_at           timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint misafir_sepet_belirtec_ozeti_ck check (belirtec_ozeti ~ '^[0-9a-f]{64}$'),
  constraint misafir_sepet_govde_ozeti_ck check (govde_ozeti ~ '^[0-9a-f]{64}$'),
  constraint misafir_sepet_istemci_ozeti_ck check (istemci_ozeti is null or istemci_ozeti ~ '^[0-9a-f]{64}$'),
  constraint misafir_sepet_sir_surumu_ck check (sir_surumu >= 1),
  constraint misafir_sepet_durum_ck check (durum in ('hazir', 'kullanildi', 'iptal')),
  constraint misafir_sepet_kalemler_ck check (jsonb_typeof(kalemler) = 'array' and jsonb_array_length(kalemler) between 1 and 50),
  constraint misafir_sepet_tutarlar_ck check (
    ara_toplam_net_kurus >= 0 and kdv_kurus >= 0 and kargo_kurus >= 0 and kargo_kdv_kurus >= 0 and genel_toplam_kurus >= 0
  ),
  constraint misafir_sepet_toplam_ck check (genel_toplam_kurus = ara_toplam_net_kurus + kdv_kurus + kargo_kurus),
  constraint misafir_sepet_para_birimi_ck check (para_birimi ~ '^[A-Z]{3}$'),
  constraint misafir_sepet_teslim_yontemi_ck check (teslim_yontemi ~ '^[a-z_]{1,32}$'),
  constraint misafir_sepet_kullanildi_ck check (durum <> 'kullanildi' or (kullanildi_at is not null and siparis_id is not null)),
  -- D9: sepet en çok 60 dakika yaşar (aynı DB saati: created_at varsayılanı now()); tablo YENİ olduğu için NOT VALID gerekmez
  constraint misafir_sepet_son_kullanma_ck check (son_kullanma <= created_at + interval '60 minutes'),
  constraint misafir_sepet_istek_anahtari_uq unique (tenant_id, istek_anahtari),
  constraint misafir_sepet_belirtec_ozeti_uq unique (tenant_id, belirtec_ozeti),
  -- D5: venthub_orders (tenant_id, misafir_sepet_id) bileşik FK'sinin hedefi
  constraint misafir_sepet_tenant_id_id_uq unique (tenant_id, id)
);

comment on table public.misafir_sepet is
  'Sunucuda dondurulmuş misafir/oturumlu sepet (STS-86). Tutarlar kuruş. Belirteç ham SAKLANMAZ: yalnız HMAC-SHA256 özeti. RLS açık, politika yok, anon/authenticated hak yok; yalnız service_role. hazir ve iptal kayıtlar süresi 24 saat önce dolmuşsa misafir_sepet_temizle ile silinir; kullanildi kayıtlar silinmez (istemci_ozeti sipariş anonimleştirilince NULL olur).';
comment on column public.misafir_sepet.kalemler is
  'Dondurulmuş kalemler (jsonb dizi, 1-50): katalog_model_id, sku, model_kodu, ad, adet, birim_brut_kurus, birim_net_kurus, kdv_orani, fiyat_listesi_id. net ve brüt BİRLİKTE dolu olmalı; net brütten türetilmez.';
comment on column public.misafir_sepet.kargo_kurus is 'Kargo NET tutarı (kuruş). Toplamda net olarak girer; KDV kargo_kdv_kurus''ta.';
comment on column public.misafir_sepet.kargo_kdv_kurus is 'Kargo KDV tutarı (kuruş), varsayılan 0. kdv_kurus bunu İÇERİR. kargo_kdv_orani anahtarı yoktur (plan §5).';
comment on column public.misafir_sepet.istemci_ozeti is 'İstemci IP''sinin HMAC özeti (hex64); ham IP saklanmaz.';
comment on column public.misafir_sepet.siparis_id is 'Tüketen siparişin kimliği; FK YOKTUR (sipariş silinse de kayıt tüketilmiş kalır; ters yönde venthub_orders.misafir_sepet_id FK vardır).';

create index if not exists misafir_sepet_temizlenebilir_son_kullanma_idx on public.misafir_sepet (son_kullanma) where durum in ('hazir', 'iptal');

drop trigger if exists misafir_sepet_set_updated_at on public.misafir_sepet;
create trigger misafir_sepet_set_updated_at before update on public.misafir_sepet
  for each row execute function public.set_updated_at();

alter table public.misafir_sepet enable row level security;
-- politika BİLEREK yok: RLS açık + politika yok = anon/authenticated hiçbir satır göremez. Tablo hakları da kapalı (iki katman).
revoke all on table public.misafir_sepet from public, anon, authenticated;
grant select, insert, update, delete on table public.misafir_sepet to service_role;

-- ───────── 2) venthub_orders ─────────
alter table public.venthub_orders alter column user_id drop not null;

alter table public.venthub_orders add column if not exists misafir boolean not null default false;
alter table public.venthub_orders add column if not exists misafir_sepet_id uuid;
alter table public.venthub_orders add column if not exists kargo_tutari numeric(10,2);
alter table public.venthub_orders add column if not exists anonimlestirildi_at timestamptz;
alter table public.venthub_orders add column if not exists checkout_form_url text;
alter table public.venthub_orders add column if not exists form_acildi_at timestamptz;
alter table public.venthub_orders add column if not exists form_kilidi_at timestamptz;
alter table public.venthub_orders add column if not exists form_kilidi_sahibi uuid;
alter table public.venthub_orders add column if not exists onceki_odeme_tokenlari text[] not null default '{}';
alter table public.venthub_orders add column if not exists on_bilgi_kopyasi text;
alter table public.venthub_orders add column if not exists yasal_onay_kaydi jsonb;

comment on column public.venthub_orders.misafir is 'Üyeliksiz (misafir) sipariş. true ise customer_email zorunludur (venthub_orders_sahip_ck). STS-86.';
comment on column public.venthub_orders.misafir_sepet_id is 'Siparişi doğuran misafir_sepet satırı; UNIQUE: bir sepet bir kez tüketilir. FK RESTRICT. STS-86.';
comment on column public.venthub_orders.kargo_tutari is 'Kargo brüt (KDV dahil) tutarı; yalnız > 0 iken yazılır, aksi NULL. total_amount bunu İÇERİR; subtotal_snapshot içermez. STS-86.';
comment on column public.venthub_orders.anonimlestirildi_at is 'Kişisel verinin anonimleştirildiği an; doluysa user_id NULL olabilir. STS-86.';
comment on column public.venthub_orders.checkout_form_url is 'İyzico ödeme formu adresi (sürdürme için saklanır). STS-86 P2 yazar.';
comment on column public.venthub_orders.form_acildi_at is 'Ödeme formunun açıldığı an; order-housekeeping süreyi buradan sayar. STS-86 P2 yazar.';
comment on column public.venthub_orders.form_kilidi_at is 'Form açma sahiplenme kilidinin alındığı an. STS-86 P2 yazar.';
comment on column public.venthub_orders.form_kilidi_sahibi is 'Form açma kilidini alan süreç kimliği; token yazımı bu değere koşulludur. STS-86 P2 yazar.';
comment on column public.venthub_orders.onceki_odeme_tokenlari is 'Yeni token yazılırken eskisinin taşındığı dizi (geç callback eşleşmesi). STS-86 P2 yazar.';
comment on column public.venthub_orders.on_bilgi_kopyasi is 'Siparişe özgü ön bilgilendirme metninin kopyası (nullable). Eski legal_consents''e dokunulmaz. STS-86.';
comment on column public.venthub_orders.yasal_onay_kaydi is 'Yasal onay kaydı (jsonb nesne): sunucu saati (sunucu_zamani), metin sürümü/özeti, onaylanan anahtarlar (onBilgi, mesafeli). İstemci ts''si yazılmaz. Eski legal_consents''e dokunulmaz. STS-86.';

create unique index if not exists venthub_orders_misafir_sepet_id_uq on public.venthub_orders (misafir_sepet_id);

-- ───────── 3) venthub_order_items ─────────
alter table public.venthub_order_items alter column product_id drop not null;
alter table public.venthub_order_items add column if not exists katalog_model_id uuid;

comment on column public.venthub_order_items.katalog_model_id is
  'Katalog modeli (kiracılı bileşik FK (tenant_id, katalog_model_id) -> katalog_model(tenant_id, id), RESTRICT). product_id ile ARASINDA TAM BİRİ dolu (venthub_order_items_kaynak_ck). STS-86.';

create index if not exists venthub_order_items_katalog_model_idx on public.venthub_order_items (tenant_id, katalog_model_id) where katalog_model_id is not null;

-- ───────── 4) kısıtlar: NOT VALID eklenir (do bloğu), doğrulama bloğun DIŞINDA ─────────
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'venthub_orders_sahip_ck' and conrelid = 'public.venthub_orders'::regclass) then
    alter table public.venthub_orders add constraint venthub_orders_sahip_ck
      check (user_id is not null or anonimlestirildi_at is not null or (misafir and customer_email is not null)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_orders_kargo_tutari_ck' and conrelid = 'public.venthub_orders'::regclass) then
    alter table public.venthub_orders add constraint venthub_orders_kargo_tutari_ck
      check (kargo_tutari is null or kargo_tutari >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_orders_yasal_onay_kaydi_ck' and conrelid = 'public.venthub_orders'::regclass) then
    alter table public.venthub_orders add constraint venthub_orders_yasal_onay_kaydi_ck
      check (yasal_onay_kaydi is null or jsonb_typeof(yasal_onay_kaydi) = 'object') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_orders_misafir_sepet_fk' and conrelid = 'public.venthub_orders'::regclass) then
    alter table public.venthub_orders add constraint venthub_orders_misafir_sepet_fk
      foreign key (tenant_id, misafir_sepet_id) references public.misafir_sepet (tenant_id, id) on delete restrict not valid;  -- D5: kiracılı bileşik (MATCH SIMPLE: misafir_sepet_id NULL iken denetlenmez)
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_order_items_kaynak_ck' and conrelid = 'public.venthub_order_items'::regclass) then
    alter table public.venthub_order_items add constraint venthub_order_items_kaynak_ck
      check ((product_id is not null) <> (katalog_model_id is not null)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'venthub_order_items_katalog_model_fk' and conrelid = 'public.venthub_order_items'::regclass) then
    alter table public.venthub_order_items add constraint venthub_order_items_katalog_model_fk
      foreign key (tenant_id, katalog_model_id) references public.katalog_model (tenant_id, id) on delete restrict not valid;
  end if;
end
$c$;

alter table public.venthub_orders validate constraint venthub_orders_sahip_ck;
alter table public.venthub_orders validate constraint venthub_orders_kargo_tutari_ck;
alter table public.venthub_orders validate constraint venthub_orders_yasal_onay_kaydi_ck;
alter table public.venthub_orders validate constraint venthub_orders_misafir_sepet_fk;
alter table public.venthub_order_items validate constraint venthub_order_items_kaynak_ck;
alter table public.venthub_order_items validate constraint venthub_order_items_katalog_model_fk;

-- ───────── 5) saf yardımcılar ─────────
create or replace function public.misafir_kurus(p_tutar numeric)
returns bigint
language sql
immutable
set search_path = ''
as $f$
  select round(p_tutar * 100)::bigint;
$f$;

comment on function public.misafir_kurus(numeric) is
  'Tek kuruş yuvarlama kuralı: round(tutar * 100) (numeric, yarım yukarı), bigint. net ve brüt AYRI yuvarlanır. STS-86.';

create or replace function public.misafir_kargo_kurus_ayir(p_brut_kurus bigint, p_kdv_orani numeric)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $f$
declare
  v_aday   bigint;
  v_net    bigint;
  v_kdv    bigint;
  v_sapma  integer;
  v_tam    boolean := false;
begin
  if p_brut_kurus is null or p_brut_kurus < 0 then
    raise exception 'misafir_kargo_kurus_ayir: brut kurus >= 0 olmali (verilen: %)', p_brut_kurus using errcode = '22023';
  end if;
  if p_kdv_orani is null or p_kdv_orani < 0 or p_kdv_orani > 100 then
    raise exception 'misafir_kargo_kurus_ayir: kdv orani 0..100 olmali (verilen: %)', p_kdv_orani using errcode = '22023';
  end if;
  v_aday := round(p_brut_kurus / (1 + p_kdv_orani / 100))::bigint;
  v_net := v_aday;
  v_kdv := p_brut_kurus - v_net;
  -- ±2 kuruş araması: önce 0, sonra -1, +1, -2, +2. Aranan: net + round(net * oran / 100) = brüt (KDV, netten yuvarlanarak da tutsun).
  foreach v_sapma in array array[0, -1, 1, -2, 2] loop
    if v_aday + v_sapma between 0 and p_brut_kurus
       and (v_aday + v_sapma) + round((v_aday + v_sapma) * p_kdv_orani / 100)::bigint = p_brut_kurus then
      v_net := v_aday + v_sapma;
      v_kdv := p_brut_kurus - v_net;
      v_tam := true;
      exit;
    end if;
  end loop;
  -- Tam eşleşme yoksa (bazı brütler hiçbir netin yuvarlanmış KDV'siyle üretilemez) net = yuvarlanmış aday, KDV = kalan: net + KDV YİNE tam brüttür.
  return jsonb_build_object('net_kurus', v_net, 'kdv_kurus', v_kdv, 'tam_eslesme', v_tam);
end;
$f$;

comment on function public.misafir_kargo_kurus_ayir(bigint, numeric) is
  'Kargo ücreti KDV DAHİLDİR: brüt kuruş -> {net_kurus, kdv_kurus, tam_eslesme}. net = round(brüt/(1+oran/100)), ±2 kuruş aranır ki net + round(net*oran/100) = brüt olsun; bulunamazsa KDV = brüt − net. net + kdv HER ZAMAN brüttür. STS-86.';

-- ───────── 6) vitrin_fiyat (Y2) ─────────
create or replace function public.vitrin_fiyat_kiraci(p_tenant_id uuid, p_model_idleri uuid[])
returns table (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $f$
#variable_conflict use_column
begin
  if p_tenant_id is null then
    raise exception 'vitrin_fiyat_kiraci: kiraci zorunlu' using errcode = '22023';
  end if;
  if p_model_idleri is null or cardinality(p_model_idleri) = 0 then
    return;
  end if;
  if cardinality(p_model_idleri) > 100 then
    raise exception 'vitrin_fiyat: en cok 100 model kimligi istenebilir (istenen: %)', cardinality(p_model_idleri) using errcode = '22023';
  end if;
  -- Satış kipi kapalıysa hiçbir model için fiyat dönmez.
  if coalesce((public.satis_kipi_oku() ->> 'acik')::boolean, false) is not true then
    return;
  end if;
  return query
    select s.mid, s.net, s.brut, s.para, s.kdv, s.lid
      from (
        select distinct on (m.id) m.id as mid, f.net, f.brut, f.para_birimi as para, f.kdv_orani as kdv, l.id as lid
          from unnest(p_model_idleri) as u (id)
          join public.katalog_model m on m.id = u.id and m.tenant_id = p_tenant_id
          -- O2: seri zinciri RLS modeliyle (katalog_aile_okuma_yayinda, katalog_model_okuma_yayinda) AYNI okunur: aile, kategori, marka ve (varsa) üst aile yayında
          join public.katalog_aile a on a.id = m.aile_id and a.tenant_id = m.tenant_id and a.durum = 'yayinda'
          join public.katalog_kategori kt on kt.id = a.kategori_id and kt.tenant_id = a.tenant_id and kt.durum = 'yayinda'
          join public.katalog_marka mk on mk.id = a.marka_id and mk.tenant_id = a.tenant_id and mk.durum = 'yayinda'
          join public.katalog_model_fiyat f on f.model_id = m.id and f.tenant_id = m.tenant_id
          join public.katalog_fiyat_listesi l on l.id = f.liste_id and l.tenant_id = m.tenant_id
         where m.durum = 'yayinda'
           and (a.ust_aile_id is null or exists (
                 select 1 from public.katalog_ust_aile ua
                  where ua.tenant_id = a.tenant_id and ua.marka_id = a.marka_id and ua.id = a.ust_aile_id and ua.durum = 'yayinda'))
           and m.teklif_modu = false
           and f.durum = 'yayinda'
           and f.para_birimi = 'TRY'
           and f.net > 0
           and f.gecerli_bas <= now()
           and (f.gecerli_bit is null or f.gecerli_bit > now())
           and l.kod = 'standart'
           and l.aktif
           and l.durum = 'yayinda'
           and l.para_birimi = 'TRY'
           and (l.gecerli_bas is null or l.gecerli_bas <= now())
           and (l.gecerli_bit is null or l.gecerli_bit > now())
         order by m.id, f.gecerli_bas desc, f.id
      ) s;
end;
$f$;

comment on function public.vitrin_fiyat_kiraci(uuid, uuid[]) is
  'vitrin_fiyat çekirdeği: kiracı AÇIK parametredir (claim okumaz). Yalnız iç çağrı (misafir_siparis_olustur ve vitrin_fiyat); hiçbir istemci rolüne EXECUTE yok. STS-86 Y2.';

create or replace function public.vitrin_fiyat(p_model_idleri uuid[])
returns table (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $f$
begin
  -- KİRACI: jwt_tenant_id() oturum claim'i yoksa (service_role çağrısı dahil) GÖMÜLÜ VARSAYILAN kiracıya düşer; bu bilerek böyledir.
  -- Dönen satır yalnız o kiracının modelidir; sunucu başka kiracıdaysa satır dönmez (çağıran bunu URUN_SATILAMAZ sayar).
  -- organizations.tier_level -> liste eşlemesi kararlaşmadığı için oturumlu dal da STANDART liste döner (anon ile aynı).
  return query select * from public.vitrin_fiyat_kiraci(public.jwt_tenant_id(), p_model_idleri);
end;
$f$;

comment on function public.vitrin_fiyat(uuid[]) is
  'Görünür fiyatın TEK yolu (taslak §2). Parametre p_model_idleri (en çok 100). Model başına EN ÇOK BİR satır {model_id, net, brut, para_birimi, kdv_orani, liste_id}; yalnız TRY + standart liste + aktif/geçerli; satış kipi satis_kipi_oku(); teklif modu, yayında olmayan, kip kapalı, fiyatsız model için SATIR DÖNMEZ. Kiracı jwt_tenant_id() (claim yoksa gömülü varsayılan). anon/authenticated/service_role EXECUTE: KASITLI (vitrin okuması). STS-86 Y2.';

-- ───────── 7) Y1: stok düşümü, katalog (product_id NULL) kalemi ─────────
create or replace function public.process_order_stock_reduction(p_order_id text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog, public'
as $f$
declare
  v_order_uuid uuid;
  v_order_exists boolean := false;
  v_processed_count int := 0;
  v_failed_products text[] := '{}';
  v_katalog_kalemleri text[] := '{}';
  v_item record;
  v_current_stock int;
begin
  begin
    v_order_uuid := p_order_id::uuid;
  exception when invalid_text_representation then
    return jsonb_build_object('success', false, 'error', 'Invalid order ID format', 'processed_count', 0);
  end;

  -- Satir kilidi: ayni siparis icin ikinci webhook bu islem bitene kadar bekler.
  select exists(
    select 1 from public.venthub_orders
    where id = v_order_uuid
      and status in ('confirmed', 'processing')
      and payment_status = 'paid'
    for update
  ) into v_order_exists;

  if not v_order_exists then
    return jsonb_build_object(
      'success', false,
      'error', 'Order not found or not in a paid/processed state',
      'processed_count', 0
    );
  end if;

  -- Y1 (STS-86): product_id NULL (katalog) kalem bu fonksiyonun stok kaynağı (products) DEĞİLDİR. Eskiden `join products` onu SESSİZCE düşürüyordu
  -- ve sonuç success=true çıkıyordu (callback "stok düştü" damgası vururdu). Artık kalem failed_products'a yazılır, success=false döner.
  -- Katalog stokunu gerçekten düşürmek ERP-2 (stok_hareket) işidir. Eski sipariş (hiç NULL kalem yok) sonucu BİREBİR aynıdır.
  select coalesce(array_agg(oi.product_name || ' (CATALOG_ITEM: stock not deducted)' order by oi.created_at, oi.id), '{}')
    into v_katalog_kalemleri
    from public.venthub_order_items oi
   where oi.order_id = v_order_uuid
     and oi.product_id is null;

  -- Idempotenslik: bu siparis icin zaten `order_sale` hareketi varsa tekrar dusme.
  if exists(
    select 1 from public.inventory_movements
    where (order_id = v_order_uuid or batch_id = v_order_uuid)
      and reason = 'order_sale'
  ) then
    if cardinality(v_katalog_kalemleri) > 0 then
      return jsonb_build_object(
        'success', false,
        'message', 'Stock already reduced for the product items; catalog items are not deducted',
        'processed_count', 0,
        'failed_products', v_katalog_kalemleri,
        'order_id', p_order_id
      );
    end if;
    return jsonb_build_object(
      'success', true,
      'message', 'Stock already reduced for this order',
      'processed_count', 0,
      'order_id', p_order_id
    );
  end if;

  v_failed_products := v_katalog_kalemleri;

  for v_item in
    select oi.product_id, oi.quantity, p.name as product_name, p.stock_qty
    from public.venthub_order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = v_order_uuid
  loop
    begin
      v_current_stock := coalesce(v_item.stock_qty, 0);

      if v_current_stock >= v_item.quantity then
        perform public.adjust_stock(v_item.product_id, -v_item.quantity, 'order_sale', v_order_uuid);

        -- Hareketi siparise bagla: geri-verme hesabinin KANITI bu satirdir.
        update public.inventory_movements
          set order_id = v_order_uuid
          where batch_id = v_order_uuid
            and product_id = v_item.product_id
            and order_id is null;

        v_processed_count := v_processed_count + 1;
      else
        v_failed_products := array_append(v_failed_products, v_item.product_name);
      end if;

    exception when others then
      v_failed_products := array_append(v_failed_products, v_item.product_name || ' (ERROR: ' || sqlerrm || ')');
    end;
  end loop;

  return jsonb_build_object(
    -- Kismi basarisizlik BASARI DEGILDIR: cagiran taraf damgayi buna gore basar.
    'success', (array_length(v_failed_products, 1) is null),
    'processed_count', v_processed_count,
    'failed_products', v_failed_products,
    'order_id', p_order_id
  );
end;
$f$;

-- imza değişmedi: mevcut ACL (service_role) korunur; yine de açıkça yazılır (anon/authenticated açılmasın)
revoke all on function public.process_order_stock_reduction(text) from public, anon, authenticated;
grant execute on function public.process_order_stock_reduction(text) to service_role;

-- ───────── 7b) KVKK: anonymize_user_personal_data (imza ve ACL DEĞİŞMEZ) + misafir siparişi anonimleştirme ─────────
-- Gövde 2026-12-24 tabanındaki (ALT-355 kiracı kapılı) sürümle AYNIDIR; FARKLAR (hepsi adıyla):
--   (1) süresi dolmuş siparişin UPDATE'ine STS-86 kolonları eklenir: invoice_profile, on_bilgi_kopyasi, yasal_onay_kaydi, checkout_form_url,
--       onceki_odeme_tokenlari temizlenir; anonimlestirildi_at = now();
--   (2) O4: payment_token = NULL; payment_debug payment_debug_izin_listesi'ne iner; legal_consents = NULL (ölçüm: iyzico-payment istemcinin legalConsents
--       nesnesini DOĞRUDAN yazar, biçimi serbesttir ve kendi `ts` istemci saatini taşır; kişisel alan içermesi GARANTİ edilemez); aynı siparişlerin
--       order_email_events.email_to ('anonim+<order_id>@kvkk.local') ve error alanı, misafir_sepet.istemci_ozeti kimliksizleşir;
--   (3) O1: p_dry_run NULL ise 22023 (eskiden NULL'da YAZIYORDU: bilinçli davranış genişlemesi);
--   (4) D4: hedef kullanıcının profil kiracısı çağıranın kiracısıyla uyuşmazsa ZATEN reddedilir (aşağıdaki ALT-355 kiracı kapısı, `forbidden`); test eklendi.
--   (5) B1/B4: EŞLİK EDEN TABLOLARIN KARARI (anonimleştirilen siparişin order_id'siyle, kiracı süzgeçli):
--       TEMİZLENİR  · shipping_email_events.email_to -> 'anonim+<order_id>@kvkk.local' (NOT NULL; order_email_events ile aynı kalıp);
--                   · refund_attempts.psp_result (ham İyzico cevabı) -> payment_debug_izin_listesi'nin raw kolu (paymentId, tutar alanları, itemTransactions muhasebe alanları);
--                   · refund_attempts.reason ve order_notes.note (SERBEST METİN; ad/telefon/adres içerebilir, ayıklanamaz) -> 'anonimlestirildi' sabiti (NULL değil: satır
--                     "not vardı" bilgisini korur); order_notes.user_id yönetici kimliğidir, kişi verisi değildir, kalır.
--       BİLEREK KALIR (gerekçe): shipping_email_events.tracking_number/carrier, venthub_orders.tracking_number/shipping_tracking_number/tracking_url/carrier: kargo
--                   takip kaydı (teslimat ispatı, kargo firması uyuşmazlığı, iade); alıcıyı tek başına tanımlamaz (kişi bağı e-posta/ad/adres anonimleşince kopar);
--                   venthub_orders.conversation_id: ödeme sağlayıcı korelasyon kimliği (iç, kişi değil), iade/mutabakat için gerekir;
--                   refund_attempts.psp_reference, failure_code, amount, state, actor_user_id: para hareketi defteri (ticari kayıt, 10 yıl); actor yönetici kimliği.
-- Saklama kararı DEĞİŞMEDİ: 10 yıldan genç siparişe dokunulmaz.
--
-- payment_debug İZİN LİSTESİ (anahtarlar; geri kalan HER ŞEY silinir):
--   üst düzey (YALNIZ skaler değer; nesne/dizi düşer): paymentStatus, mdStatus, errorCode, paymentId, stock_processed, stock_processed_at, refunded_total;
--   iade defterleri refunds ve partial_refunds (B3): dizi olmalı, öğe başına YALNIZ amount, at, payment_transaction_id (skaler); öğedeki ip, buyer, e-posta düşer;
--   raw içinde yalnız: paymentId, price, paidPrice, currency, installment, itemTransactions;
--   itemTransactions[] içinde yalnız: itemId, paymentTransactionId, transactionStatus, price, paidPrice, merchantCommissionRate, merchantCommissionRateAmount,
--   iyziCommissionRateAmount, iyziCommissionFee, blockageRate, blockageRateAmountMerchant, merchantPayoutAmount.
--   SİLİNEN: raw'ın kalanı (cardToken, cardUserKey, binNumber, lastFourDigits, cardAssociation, ipAddress vb.), üst düzey cardFamily, binNumber, lastFourDigits,
--   errorMessage, stock_rpc_result. Kaynak: supabase/functions/iyzico-callback (debugInfo biçimi) ve iyzico-refund (paymentId, raw.itemTransactions, defter).
create or replace function public.payment_debug_izin_listesi(p_debug jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $f$
  select case
    when p_debug is null or jsonb_typeof(p_debug) <> 'object' then null
    else
      -- B3: tekil izinli alanlarda YALNIZ skaler kabul (nesne/dizi değer düşer)
      coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(p_debug) e
                 where e.key in ('paymentStatus', 'mdStatus', 'errorCode', 'paymentId', 'stock_processed', 'stock_processed_at', 'refunded_total')
                   and jsonb_typeof(e.value) not in ('object', 'array')),
               '{}'::jsonb)
      -- B3: iade defterleri (refunds, partial_refunds) DİZİ olmalı; öğe başına YALNIZ amount, at, payment_transaction_id (skaler); öğedeki ip/buyer/e-posta düşer
      || coalesce((select jsonb_object_agg(d.key, coalesce((
                     select jsonb_agg((select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) from jsonb_each(it.value) k
                                        where k.key in ('amount', 'at', 'payment_transaction_id') and jsonb_typeof(k.value) not in ('object', 'array'))
                                      order by it.ord)
                       from jsonb_array_elements(d.value) with ordinality as it (value, ord)
                      where jsonb_typeof(it.value) = 'object'), '[]'::jsonb))
                    from jsonb_each(p_debug) d
                   where d.key in ('refunds', 'partial_refunds') and jsonb_typeof(d.value) = 'array'), '{}'::jsonb)
      || case when jsonb_typeof(p_debug -> 'raw') = 'object' then
           jsonb_build_object('raw',
             coalesce((select jsonb_object_agg(r.key, r.value) from jsonb_each(p_debug -> 'raw') r
                        where r.key in ('paymentId', 'price', 'paidPrice', 'currency', 'installment') and jsonb_typeof(r.value) not in ('object', 'array')), '{}'::jsonb)
             || case when jsonb_typeof(p_debug -> 'raw' -> 'itemTransactions') = 'array' then
                  jsonb_build_object('itemTransactions',
                    coalesce((select jsonb_agg(
                                (select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) from jsonb_each(it.value) k
                                  where k.key in ('itemId', 'paymentTransactionId', 'transactionStatus', 'price', 'paidPrice', 'merchantCommissionRate', 'merchantCommissionRateAmount',
                                                  'iyziCommissionRateAmount', 'iyziCommissionFee', 'blockageRate', 'blockageRateAmountMerchant', 'merchantPayoutAmount')
                                    and jsonb_typeof(k.value) not in ('object', 'array'))
                                order by it.ord)
                                from jsonb_array_elements(p_debug -> 'raw' -> 'itemTransactions') with ordinality as it (value, ord)
                               where jsonb_typeof(it.value) = 'object'), '[]'::jsonb))
                else '{}'::jsonb end)
         else '{}'::jsonb end
  end;
$f$;

comment on function public.payment_debug_izin_listesi(jsonb) is
  'KVKK: payment_debug jsonb''unu İZİN LİSTESİNE indirir (iade için paymentId, itemTransactions muhasebe alanları, iade defteri kalır; kart/kişi/ham yanıt silinir). Saf; yalnız anonimleştirme işlevleri çağırır. STS-86.';
revoke all on function public.payment_debug_izin_listesi(jsonb) from public, anon, authenticated, service_role;

create or replace function public.anonymize_user_personal_data(p_user_id uuid, p_request_id uuid DEFAULT NULL::uuid, p_dry_run boolean DEFAULT true) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $f$
declare
  v_retention_years int := 10;   -- VUK/TTK · legal.ts retentionOrders ile aynı olmalı
  v_cutoff timestamptz := now() - make_interval(years => v_retention_years);
  v_email text;
  v_rapor jsonb;
  v_saklanan int;
  v_anonim_siparis int;
  v_anonim_yazilan bigint;
  v_adres int; v_fatura_profil int; v_sepet int; v_proje int; v_sihirbaz int; v_iletisim int;
  v_erp jsonb;                   -- ALT-307 ERP-1b: erp_kvkk_temizle sayıları
  v_hedef_kiraci uuid;           -- ALT-355: hedef kullanıcının profil kiracısı (profil yoksa null)
  v_cagiran_kiraci uuid := public.jwt_tenant_id();   -- ALT-355: çağıranın kiracısı (service_role ve claim yoksa varsayılan kiracı)
begin
  if p_user_id is null then
    raise exception 'p_user_id zorunlu';
  end if;
  -- O1: NULL p_dry_run ESKİDEN YAZIYORDU (`if p_dry_run then return` NULL'da düşer). Davranış genişlemesi BİLEREK: NULL artık 22023 ile reddedilir, yazmaz.
  if p_dry_run is null then
    raise exception 'anonymize_user_personal_data: p_dry_run NULL olamaz (true ya da false verin)' using errcode = '22023';
  end if;

  -- Yetki: bu fonksiyon SECURITY DEFINER'dır, kapı gövdededir.
  if not public.is_admin_user() then
    raise exception 'forbidden: yalnız yönetici anonimleştirebilir';
  end if;

  -- ALT-355 (1) KİRACI KAPISI: hedef kullanıcı başka kiracıya aitse ya da başka kiracıda verisi varsa DUR (silme geri alınamaz).
  -- Profil satırı kilitlenir (for update): kapıdan silmeye kadar profil kiracısı değişemez, cari/kullanici_tercih için yeni bağ eklenemez.
  -- Profil yoksa (v_hedef_kiraci null) kapı geçmez: tenant_id taşıyan tablolarda başka kiracıdaki satır aranır.
  -- user_projects'te tenant_id YOK: kiracısı yalnız profilden bilinir; profilsiz kullanıcının projesi varsa kiracısı bilinemez, DUR.
  select tenant_id into v_hedef_kiraci from public.user_profiles where id = p_user_id for update;
  if (v_hedef_kiraci is not null and v_hedef_kiraci is distinct from v_cagiran_kiraci)
     or (v_hedef_kiraci is null and exists (select 1 from public.user_projects where user_id = p_user_id))
     or exists (select 1 from public.venthub_orders        where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.data_subject_requests where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.user_addresses        where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.user_invoice_profiles where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.shopping_carts        where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.wizard_selections     where user_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.cari                  where kullanici_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
     or exists (select 1 from public.kullanici_tercih      where kullanici_id = p_user_id and tenant_id is distinct from v_cagiran_kiraci)
  then
    raise exception 'forbidden: hedef kullanıcı başka kiracıya ait, başka kiracıda verisi var ya da kiracısı bilinemiyor';
  end if;

  -- ALT-355 (2) TALEP EŞLEŞME KAPISI: p_request_id doluysa o talep bu kullanıcıya ve bu kiracıya ait olmalı.
  if p_request_id is not null and not exists (
    select 1 from public.data_subject_requests r
     where r.id = p_request_id and r.user_id = p_user_id and r.tenant_id = v_cagiran_kiraci
  ) then
    raise exception 'forbidden: p_request_id bu kullanıcıya/kiracıya ait değil';
  end if;

  select email into v_email from auth.users where id = p_user_id;

  -- Saklama yükümlülüğü ALTINDAKİ siparişler: ELLENMEZ.
  select count(*) into v_saklanan
  from public.venthub_orders
  where user_id = p_user_id and created_at >= v_cutoff and tenant_id = v_cagiran_kiraci;

  -- Saklama süresi DOLMUŞ siparişler: kişisel alanlar anonimleştirilir; tutar, tarih ve
  -- kalemler KORUNUR — muhasebe gerçeği silinmez, yalnız kişiyle bağı koparılır.
  select count(*) into v_anonim_siparis
  from public.venthub_orders
  where user_id = p_user_id and created_at < v_cutoff and tenant_id = v_cagiran_kiraci;

  select count(*) into v_adres from public.user_addresses where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_fatura_profil from public.user_invoice_profiles where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_sepet from public.shopping_carts where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_proje from public.user_projects where user_id = p_user_id;
  select count(*) into v_sihirbaz from public.wizard_selections where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  select count(*) into v_iletisim from public.contact_messages
   where v_email is not null and lower(email) = lower(v_email)
     and tenant_id = v_cagiran_kiraci;   -- ALT-355 (3): yalnız çağıran kiracının iletişim mesajları
  -- ALT-307 ERP-1b: ERP kullanıcı bağları (cari.kullanici_id, kullanici_tercih). Yalnız sayar, yazmaz.
  v_erp := public.erp_kvkk_temizle(p_user_id, true);

  v_rapor := jsonb_build_object(
    'user_id', p_user_id,
    'dry_run', p_dry_run,
    'silinen', jsonb_build_object(
      'user_addresses', v_adres,
      'user_invoice_profiles', v_fatura_profil,
      'shopping_carts', v_sepet,
      'user_projects', v_proje,
      'wizard_selections', v_sihirbaz
    ),
    'anonimlestirilen', jsonb_build_object(
      'user_profiles', 1,
      'contact_messages', v_iletisim,
      'venthub_orders', v_anonim_siparis
    ),
    'saklanan', jsonb_build_object(
      'venthub_orders', v_saklanan,
      'sebep', format('VUK/TTK saklama yükümlülüğü — %s yıl', v_retention_years),
      'cutoff', v_cutoff
    )
  );
  -- ALT-307 ERP-1b: rapor eki. cari ticari kayıttır (silinmez): kullanici_id bağı koparılır, anonimleştirme değil.
  v_rapor := jsonb_set(v_rapor, '{silinen,kullanici_tercih}', to_jsonb((v_erp ->> 'kullanici_tercih')::int));
  v_rapor := v_rapor || jsonb_build_object('bag_koparilan', jsonb_build_object('cari_kullanici_id', (v_erp ->> 'cari_kullanici_id')::int));

  if p_dry_run then
    return v_rapor || jsonb_build_object('uygulandi', false);
  end if;

  -- ── Saklama yükümlülüğü OLMAYAN veri: silinir ────────────────────────────
  delete from public.user_addresses where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  delete from public.user_invoice_profiles where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  delete from public.shopping_carts where user_id = p_user_id and tenant_id = v_cagiran_kiraci;  -- cart_items CASCADE
  delete from public.user_projects where user_id = p_user_id;
  delete from public.wizard_selections where user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  -- ALT-307 ERP-1b: ERP kullanıcı bağları (aynı işlem; bir ifade düşerse hepsi geri alınır).
  perform public.erp_kvkk_temizle(p_user_id, false);

  -- ── Kalması gereken kayıtlarda kişisel alanlar ────────────────────────────
  update public.user_profiles
     set full_name = null, phone = null, updated_at = now()
   where id = p_user_id and tenant_id = v_cagiran_kiraci;

  if v_email is not null then
    -- `email` ve `name` NOT NULL (2026-08-16'da prod şemasından doğrulandı) — NULL'a
    -- ÇEKİLEMEZ. İlk yazımı `email = null` idi ve migration temiz uygulanırdı; hata
    -- ancak ilk gerçek KVKK talebinde ortaya çıkardı. Bu yüzden kimliksizleştirici
    -- sabit bir değer yazılıyor; satır kimliği ekleniyor ki farklı kişilerin mesajları
    -- aynı adreste birleşip "tek kişi" gibi görünmesin.
    update public.contact_messages
       set name = '[ANONİMLEŞTİRİLDİ]',
           email = 'anonim+' || id::text || '@kvkk.local',
           phone = null,
           ip_address = null
     where lower(email) = lower(v_email)
       and tenant_id = v_cagiran_kiraci;   -- ALT-355 (3)
  end if;

  -- ── Saklama süresi DOLMUŞ siparişler ──────────────────────────────────────
  -- Tek ifade: sipariş UPDATE'i + (O4) eşlik eden kayıtlar aynı kimliklerle kimliksizleşir (veri değiştiren CTE'ler her durumda çalışır).
  with a as (
    update public.venthub_orders
       set customer_name  = '[ANONİMLEŞTİRİLDİ]',
           customer_email = null,
           customer_phone = null,
           shipping_address = jsonb_build_object('anonim', true),
           billing_address  = jsonb_build_object('anonim', true),
           invoice_info     = jsonb_build_object('anonim', true),
           -- STS-86: sipariş satırına eklenen kişisel veri kolonları da temizlenir (ANONIM kapısı: yeni PII kolonu kapsam dışı kalırsa test kırmızı)
           invoice_profile        = null,
           on_bilgi_kopyasi       = null,
           yasal_onay_kaydi       = null,
           checkout_form_url      = null,
           onceki_odeme_tokenlari = '{}',
           -- O4: payment_token silinir; payment_debug İZİN LİSTESİNE iner (iade için gereken kalır); legal_consents istemcinin serbest JSON'u olduğu için silinir
           payment_token          = null,
           payment_debug          = public.payment_debug_izin_listesi(payment_debug),
           legal_consents         = null,
           anonimlestirildi_at    = now(),
           updated_at = now()
     where user_id = p_user_id and created_at < v_cutoff and tenant_id = v_cagiran_kiraci
    returning id
  ), s as (
    update public.misafir_sepet m set istemci_ozeti = null from a where m.siparis_id = a.id and m.tenant_id = v_cagiran_kiraci returning 1
  ), e as (
    update public.order_email_events oe
       set email_to = 'anonim+' || oe.order_id::text || '@kvkk.local', error = null
      from a where oe.order_id = a.id returning 1
  ), h as (
    update public.shipping_email_events se
       set email_to = 'anonim+' || se.order_id::text || '@kvkk.local'
      from a where se.order_id = a.id and se.tenant_id = v_cagiran_kiraci returning 1
  ), rn as (
    update public.refund_attempts ra
       set psp_result = public.payment_debug_izin_listesi(jsonb_build_object('raw', ra.psp_result)) -> 'raw',
           reason = case when ra.reason is null then null else 'anonimlestirildi' end
      from a where ra.order_id = a.id and ra.tenant_id = v_cagiran_kiraci returning 1
  ), nt as (
    update public.order_notes n set note = 'anonimlestirildi'
      from a where n.order_id = a.id and n.tenant_id = v_cagiran_kiraci returning 1
  )
  select count(*) into v_anonim_yazilan from a;

  insert into public.admin_audit_log (actor, table_name, row_pk, action, after, comment, tenant_id)
  values (
    auth.uid(), 'data_subject_requests', coalesce(p_request_id::text, p_user_id::text),
    'anonymize', v_rapor,
    'KVKK anonimleştirme — saklama yükümlülüğü altındaki siparişler korundu',
    v_cagiran_kiraci   -- ALT-355: denetim izi çağıran kiracının
  );

  if p_request_id is not null then
    update public.data_subject_requests
       set status = 'completed',
           completed_at = now(),
           handled_by = auth.uid(),
           retained_data_note = case
             when v_saklanan > 0 then format(
               '%s adet sipariş/fatura kaydı, VUK/TTK %s yıllık saklama yükümlülüğü nedeniyle '
               || 'silinmemiştir. Süre dolduğunda anonimleştirilir.', v_saklanan, v_retention_years)
             else null end,
           updated_at = now()
     where id = p_request_id and user_id = p_user_id and tenant_id = v_cagiran_kiraci;
  end if;

  return v_rapor || jsonb_build_object('uygulandi', true);
end;
$f$;

revoke all on function public.anonymize_user_personal_data(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.anonymize_user_personal_data(uuid, uuid, boolean) to service_role;

-- Misafir (misafir = true, user_id NULL) siparişleri için kiracı süzgeçli anonimleştirme.
-- SAKLAMA (adıyla): sipariş kaydı ispat için EN AZ 3 YIL, ticari kayıt 10 YIL (MSY m.20, TTK m.82) saklanır. Bu işlev saklama süresi dolmadan
-- e-posta/ad/telefon silmeye ZORLAMAZ ve süresi dolmamış kayda HİÇBİR koşulda dokunmaz:
--   · varsayılan ve silme talebi olmadan: yalnız 10 yılı dolmuş siparişler (p_saklama_yil 10 dışında verilirse 22023);
--   · p_silme_talebi = true (yönetici, ziyaretçinin silme/KVKK başvurusunu işliyor): çağıran p_saklama_yil'i 3..10 arasında düşürebilir; hangi sürenin
--     (ispat 3 yıl mı, ticari kayıt 10 yıl mı) bu siparişe uygulanacağı kararı MEVZUAT'tadır, bu işlev karar vermez, yalnız 3 yıl ALT SINIRINI zorlar;
--   · süresi dolmamış eşleşen siparişler SAYILIR ve 'saklanan' olarak raporlanır (silinmez).
-- Varsayılan KURU KİP (p_dry_run = true): hiçbir şey yazmaz. Ölçüt TAM biri: p_siparis_id ya da p_eposta (lower(btrim)). Her sorgu tenant_id = p_tenant_id.
create or replace function public.misafir_siparis_anonimlestir(
  p_tenant_id uuid,
  p_siparis_id uuid default null,
  p_eposta text default null,
  p_silme_talebi boolean default false,
  p_saklama_yil integer default 10,
  p_dry_run boolean default true,
  p_yapan text default null,
  p_talep_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_eposta   text := nullif(lower(btrim(coalesce(p_eposta, ''))), '');
  v_yapan    text := nullif(btrim(coalesce(p_yapan, '')), '');
  v_talep    text := nullif(btrim(coalesce(p_talep_id, '')), '');
  v_kesim    timestamptz;
  v_eslesen  integer;
  v_dolan    integer;
  v_yapilan  bigint := 0;
begin
  if p_tenant_id is null then
    raise exception 'misafir_siparis_anonimlestir: p_tenant_id zorunlu' using errcode = '22023';
  end if;
  -- O1: yazma YALNIZ p_dry_run = false iken; NULL belirsizdir ve reddedilir (eski kalıp `is not true` NULL'da YAZARDI)
  if p_dry_run is null then
    raise exception 'misafir_siparis_anonimlestir: p_dry_run NULL olamaz (true ya da false verin)' using errcode = '22023';
  end if;
  if (p_siparis_id is null) = (v_eposta is null) then
    raise exception 'misafir_siparis_anonimlestir: p_siparis_id ya da p_eposta (tam biri) verilmeli' using errcode = '22023';
  end if;
  if p_saklama_yil is null or p_saklama_yil < 3 or p_saklama_yil > 10 then
    raise exception 'misafir_siparis_anonimlestir: p_saklama_yil 3..10 olmali (3 yil ispat alt siniri; verilen: %)', p_saklama_yil using errcode = '22023';
  end if;
  if p_saklama_yil <> 10 and p_silme_talebi is not true then
    raise exception 'misafir_siparis_anonimlestir: sure 10 yildan kisaltilamaz (silme talebi yok)' using errcode = '22023';
  end if;
  -- D6: süre kısaltan silme talebi İZLENEBİLİR olmalı: kimin (p_yapan) ve hangi talep (p_talep_id) adına; ikisi de zorunlu, denetim satırına yazılır.
  -- p_yapan yönetici kimliğidir (kişisel veri/e-posta DEĞİL; kullanıcı kimliği ya da kullanıcı adı).
  if p_saklama_yil < 10 and (v_yapan is null or v_talep is null) then
    raise exception 'misafir_siparis_anonimlestir: sure kisaltan silme talebinde p_yapan ve p_talep_id zorunlu' using errcode = '22023';
  end if;
  v_kesim := now() - make_interval(years => p_saklama_yil);

  select count(*), count(*) filter (where o.created_at < v_kesim)
    into v_eslesen, v_dolan
    from public.venthub_orders o
   where o.tenant_id = p_tenant_id and o.misafir and o.user_id is null and o.anonimlestirildi_at is null
     and ((p_siparis_id is not null and o.id = p_siparis_id) or (v_eposta is not null and lower(btrim(o.customer_email)) = v_eposta));

  if p_dry_run is false then
    -- Tek ifade: sipariş UPDATE'i + (O4) eşlik eden kayıtlar aynı kimliklerle kimliksizleşir
    with a as (
      update public.venthub_orders o
         set customer_name          = '[ANONİMLEŞTİRİLDİ]',
             customer_email         = null,
             customer_phone         = null,
             shipping_address       = jsonb_build_object('anonim', true),
             billing_address        = jsonb_build_object('anonim', true),
             invoice_info           = jsonb_build_object('anonim', true),
             invoice_profile        = null,
             on_bilgi_kopyasi       = null,
             yasal_onay_kaydi       = null,
             checkout_form_url      = null,
             onceki_odeme_tokenlari = '{}',
             payment_token          = null,
             payment_debug          = public.payment_debug_izin_listesi(o.payment_debug),
             legal_consents         = null,
             anonimlestirildi_at    = now(),
             updated_at             = now()
       where o.tenant_id = p_tenant_id and o.misafir and o.user_id is null and o.anonimlestirildi_at is null
         and o.created_at < v_kesim
         and ((p_siparis_id is not null and o.id = p_siparis_id) or (v_eposta is not null and lower(btrim(o.customer_email)) = v_eposta))
      returning o.id
    ), s as (
      update public.misafir_sepet m set istemci_ozeti = null from a where m.siparis_id = a.id and m.tenant_id = p_tenant_id returning 1
    ), e as (
      update public.order_email_events oe
         set email_to = 'anonim+' || oe.order_id::text || '@kvkk.local', error = null
        from a where oe.order_id = a.id returning 1
    ), h as (
      update public.shipping_email_events se
         set email_to = 'anonim+' || se.order_id::text || '@kvkk.local'
        from a where se.order_id = a.id and se.tenant_id = p_tenant_id returning 1
    ), rn as (
      update public.refund_attempts ra
         set psp_result = public.payment_debug_izin_listesi(jsonb_build_object('raw', ra.psp_result)) -> 'raw',
             reason = case when ra.reason is null then null else 'anonimlestirildi' end
        from a where ra.order_id = a.id and ra.tenant_id = p_tenant_id returning 1
    ), nt as (
      update public.order_notes n set note = 'anonimlestirildi'
        from a where n.order_id = a.id and n.tenant_id = p_tenant_id returning 1
    )
    select count(*) into v_yapilan from a;
    if v_yapilan > 0 then
      insert into public.admin_audit_log (actor, table_name, row_pk, action, after, comment, tenant_id)
      values (null, 'venthub_orders', coalesce(p_siparis_id::text, 'eposta-eslesmesi'), 'anonymize',
              jsonb_build_object('anonimlestirilen', v_yapilan, 'saklanan', v_eslesen - v_dolan, 'saklama_yil', p_saklama_yil, 'silme_talebi', p_silme_talebi is true,
                                 'yapan', v_yapan, 'talep_id', v_talep),
              'STS-86 misafir sipariş anonimleştirme (kişisel veri günlüğe yazılmaz)', p_tenant_id);
    end if;
  end if;

  return jsonb_build_object(
    'dry_run', p_dry_run is not false,
    'eslesen', v_eslesen,
    'saklama_suresi_dolan', v_dolan,
    'saklanan', v_eslesen - v_dolan,
    'anonimlestirilen', v_yapilan,
    'saklama_yil', p_saklama_yil
  );
end;
$f$;

comment on function public.misafir_siparis_anonimlestir(uuid, uuid, text, boolean, integer, boolean, text, text) is
  'Misafir (user_id NULL) siparişlerin kişisel verisini anonimleştirir; yalnız saklama süresi (varsayılan 10 yıl ticari kayıt, alt sınır 3 yıl ispat) dolmuş kayıtlarda; silme talebinde süre 3..10 arasında düşürülebilir (karar MEVZUAT). Kiracı süzgeçli, varsayılan kuru kip, yalnız service_role. STS-86.';

revoke all on function public.misafir_siparis_anonimlestir(uuid, uuid, text, boolean, integer, boolean, text, text) from public, anon, authenticated;
grant execute on function public.misafir_siparis_anonimlestir(uuid, uuid, text, boolean, integer, boolean, text, text) to service_role;

-- ───────── 8) misafir_siparis_olustur ─────────
create or replace function public.misafir_siparis_olustur(
  p_sepet_id uuid,
  p_tenant_id uuid,
  p_belirtec_ozeti text,
  p_user_id uuid,
  p_musteri_adi text,
  p_eposta text,
  p_telefon text,
  p_teslimat_adresi jsonb,
  p_fatura_adresi jsonb,
  p_fatura_bilgisi jsonb,
  p_fatura_tipi text,
  p_yasal_onay_kaydi jsonb default null,
  p_on_bilgi_kopyasi text default null,
  p_conversation_id text default null,
  p_dil text default 'tr'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_sepet        public.misafir_sepet%rowtype;
  v_taze         jsonb;
  v_adet         integer;
  v_say          bigint;
  v_benzersiz    bigint;
  v_gecerli      boolean;
  v_ara_net      bigint;
  v_kdv          bigint;
  v_brut_toplam  bigint;
  v_siparis_id   uuid;
  v_siparis_no   text;
  v_kargo_brut   bigint;
  v_dil          text := case when p_dil in ('tr', 'en') then p_dil else 'tr' end;
  v_eposta       text := nullif(btrim(coalesce(p_eposta, '')), '');
  v_yasal        jsonb;
  v_kisit        text;
  v_sku          text;
begin
  -- (0) girdi (çağıran kapısı ACL'dir: yalnız service_role EXECUTE alır)
  if p_sepet_id is null or p_tenant_id is null then
    raise exception 'SEPET_BULUNAMADI' using errcode = 'PT404';
  end if;

  -- (1) sepet satırı kilitlenir; koşullar doğrulanır (durum, süre, kiracı). Kiracı uyuşmazlığı "yok" gibi görünür (varlık sızıntısı yok).
  -- D5: kilit KİRACI süzgeçli (başka kiracının satırı kilitlenmez/okunmaz). D3: belirteç özeti (HMAC hex) sepetle eşleşmeli; eşleşmeyen ya da NULL
  -- özet "sepet yok" gibi görünür (varlık sızıntısı yok); sepet bu durumda kilitlendiği için hazir kalır.
  select * into v_sepet from public.misafir_sepet where id = p_sepet_id and tenant_id = p_tenant_id for update;
  if not found or v_sepet.belirtec_ozeti is distinct from p_belirtec_ozeti then
    raise exception 'SEPET_BULUNAMADI' using errcode = 'PT404';
  end if;
  if v_sepet.durum = 'kullanildi' then
    raise exception 'SEPET_KULLANILDI' using errcode = 'PT409';
  end if;
  if v_sepet.durum = 'iptal' then
    raise exception 'SEPET_IPTAL' using errcode = 'PT409';
  end if;
  if v_sepet.son_kullanma <= now() then
    raise exception 'SEPET_SURESI_DOLDU' using errcode = 'PT409';
  end if;
  if v_sepet.para_birimi <> 'TRY' then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422', detail = 'para birimi TRY degil';
  end if;

  -- müşteri / adres: oturumlu ise user_id, aksi halde misafir (e-posta zorunlu)
  if p_user_id is null and v_eposta is null then
    raise exception 'MUSTERI_EPOSTA_YOK' using errcode = 'PT422';
  end if;
  if p_teslimat_adresi is null or jsonb_typeof(p_teslimat_adresi) <> 'object' then
    raise exception 'ADRES_YOK' using errcode = 'PT422';
  end if;

  -- kalem biçimi
  begin
    select count(*), count(distinct x.katalog_model_id),
           bool_and(x.katalog_model_id is not null and x.sku is not null and x.ad is not null and coalesce(x.adet, 0) >= 1)
      into v_say, v_benzersiz, v_gecerli
      from jsonb_to_recordset(v_sepet.kalemler) as x (katalog_model_id uuid, sku text, model_kodu text, ad text, adet integer,
                                                      birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric, fiyat_listesi_id uuid);
  exception when invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value or datatype_mismatch then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422';
  end;
  if v_say not between 1 and 50 or v_benzersiz <> v_say or v_gecerli is not true then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422';
  end if;

  -- net ve brüt BİRLİKTE dolu olmalı (aksi FIYAT_YOK); toplamlar sepet satırıyla tutmalı
  if exists (
    select 1 from jsonb_to_recordset(v_sepet.kalemler) as x (birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric)
     where x.birim_brut_kurus is null or x.birim_net_kurus is null or x.kdv_orani is null
        or x.birim_net_kurus <= 0 or x.birim_brut_kurus <= 0 or x.birim_brut_kurus < x.birim_net_kurus   -- D2: kuruşa yuvarlanınca 0 olan fiyat satılamaz
  ) then
    raise exception 'FIYAT_YOK' using errcode = 'PT422';
  end if;
  select sum(x.birim_net_kurus * x.adet), sum((x.birim_brut_kurus - x.birim_net_kurus) * x.adet), sum(x.birim_brut_kurus * x.adet)
    into v_ara_net, v_kdv, v_brut_toplam
    from jsonb_to_recordset(v_sepet.kalemler) as x (adet integer, birim_brut_kurus bigint, birim_net_kurus bigint);
  if v_ara_net <> v_sepet.ara_toplam_net_kurus
     or v_kdv + v_sepet.kargo_kdv_kurus <> v_sepet.kdv_kurus
     or v_sepet.genel_toplam_kurus <> v_brut_toplam + v_sepet.kargo_kurus + v_sepet.kargo_kdv_kurus then
    raise exception 'SEPET_TUTAR_TUTARSIZ' using errcode = 'PT422';
  end if;
  v_kargo_brut := v_sepet.kargo_kurus + v_sepet.kargo_kdv_kurus;

  -- (2) fiyat yeniden okunur (sepetin KENDİ kiracısıyla; claim'e bağlı değil). Önce NULL/eksik satır, sonra IS DISTINCT FROM.
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) into v_taze
    from public.vitrin_fiyat_kiraci(
           v_sepet.tenant_id,
           (select array_agg(x.katalog_model_id) from jsonb_to_recordset(v_sepet.kalemler) as x (katalog_model_id uuid))
         ) t;

  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text)
    left join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
      on t.model_id = k.katalog_model_id
   where t.model_id is null or t.net is null or t.brut is null or t.para_birimi <> 'TRY'
   limit 1;
  if found then
    raise exception 'URUN_SATILAMAZ' using errcode = 'PT422', detail = 'sku=' || v_sku;
  end if;

  -- D2: taze fiyat kuruşa yuvarlanınca 0 ise (örn. net 0.004) satılamaz: FIYAT_YOK (FIYAT_DEGISTI'den ÖNCE)
  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text)
    join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric)
      on t.model_id = k.katalog_model_id
   where public.misafir_kurus(t.net) <= 0 or public.misafir_kurus(t.brut) <= 0
   limit 1;
  if found then
    raise exception 'FIYAT_YOK' using errcode = 'PT422', detail = 'sku=' || v_sku;
  end if;

  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text, birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric)
    join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
      on t.model_id = k.katalog_model_id
   where public.misafir_kurus(t.net) is distinct from k.birim_net_kurus
      or public.misafir_kurus(t.brut) is distinct from k.birim_brut_kurus
      or t.kdv_orani is distinct from k.kdv_orani
   limit 1;
  if found then
    raise exception 'FIYAT_DEGISTI' using errcode = 'PT409', detail = 'sku=' || v_sku;
  end if;

  -- stok yeniden ölçülür (düşülmez, kilitlenmez; satırı olmayan model = STOK_YETERSIZ)
  select k.sku into v_sku
    from jsonb_to_recordset(v_sepet.kalemler) as k (katalog_model_id uuid, sku text, adet integer)
    left join public.katalog_model_stok s on s.model_id = k.katalog_model_id and s.tenant_id = v_sepet.tenant_id
   where s.model_id is null or s.stok_adedi < k.adet
   limit 1;
  if found then
    raise exception 'STOK_YETERSIZ' using errcode = 'PT409', detail = 'sku=' || v_sku;
  end if;

  -- yasal onay kaydı: sunucu saati DB'den, istemci ts'si atılır; boşsa NULL (zorunluluk kapısı Edge'dedir, P2)
  if p_yasal_onay_kaydi is not null then
    if jsonb_typeof(p_yasal_onay_kaydi) <> 'object' then
      raise exception 'KALEM_BOZUK' using errcode = 'PT422', detail = 'yasal_onay_kaydi nesne olmali';
    end if;
    -- D1: istemci nesnesi TAŞINMAZ; izinli anahtarlardan (onBilgi, mesafeli) yeni nesne kurulur: anahtar başına yalnız accepted (boolean, değilse false)
    -- ve metinSurumu (metin, en çok 64 karakter). İç içe ts/ip/özet/bilinmeyen alanlar ve üst düzey ts düşer; sunucu_zamani DB saatidir.
    v_yasal := jsonb_build_object('sunucu_zamani', now())
      || coalesce((
           select jsonb_object_agg(k.anahtar, jsonb_strip_nulls(jsonb_build_object(
                    'accepted', case when jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar -> 'accepted') = 'boolean' then p_yasal_onay_kaydi -> k.anahtar -> 'accepted' else 'false'::jsonb end,
                    'metinSurumu', case when jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar -> 'metinSurumu') = 'string'
                                        then to_jsonb(left(p_yasal_onay_kaydi -> k.anahtar ->> 'metinSurumu', 64)) else null end)))
             from unnest(array['onBilgi', 'mesafeli']) as k (anahtar)
            where jsonb_typeof(p_yasal_onay_kaydi -> k.anahtar) = 'object'
         ), '{}'::jsonb);
  end if;

  -- (3) sipariş + kalemler
  begin
    insert into public.venthub_orders (
      order_number, user_id, status, total_amount, shipping_method, shipping_address, billing_address, invoice_profile,
      conversation_id, customer_name, customer_email, customer_phone, subtotal_snapshot, invoice_type, invoice_info,
      locale, tenant_id, currency, misafir, misafir_sepet_id, kargo_tutari, on_bilgi_kopyasi, yasal_onay_kaydi
    ) values (
      public.generate_order_number(), p_user_id, 'pending', v_sepet.genel_toplam_kurus / 100.0, v_sepet.teslim_yontemi,
      p_teslimat_adresi, coalesce(p_fatura_adresi, p_teslimat_adresi), null,
      p_conversation_id, nullif(btrim(coalesce(p_musteri_adi, '')), ''), v_eposta, nullif(btrim(coalesce(p_telefon, '')), ''),
      v_brut_toplam / 100.0, p_fatura_tipi, p_fatura_bilgisi,
      v_dil, v_sepet.tenant_id, 'TRY', p_user_id is null, v_sepet.id,
      case when v_kargo_brut > 0 then v_kargo_brut / 100.0 else null end, p_on_bilgi_kopyasi, v_yasal
    ) returning id, order_number into v_siparis_id, v_siparis_no;
  exception when unique_violation then
    get stacked diagnostics v_kisit = constraint_name;
    if v_kisit = 'venthub_orders_misafir_sepet_id_uq' then
      raise exception 'SEPET_KULLANILDI' using errcode = 'PT409';
    end if;
    raise;
  end;

  insert into public.venthub_order_items (
    order_id, tenant_id, product_id, katalog_model_id, product_name, product_sku, product_brand, unit_price, quantity, total_price,
    product_snapshot, price_at_time, product_image_url, unit_price_snapshot, price_list_id_snapshot, product_name_snapshot,
    product_sku_snapshot, tax_rate_snapshot, display_currency, display_rate, rate_effective_date
  )
  select v_siparis_id, v_sepet.tenant_id, null, k.katalog_model_id, k.ad, m.sku, mk.ad,
         k.birim_brut_kurus / 100.0, k.adet, (k.birim_brut_kurus * k.adet) / 100.0,
         jsonb_build_object(
           'sku', m.sku, 'model_kodu', m.model_kodu,
           'ad_tr', m.ad_tr, 'ad_en', m.ad_en,
           'aile', jsonb_build_object('kod', a.kod, 'ad_tr', a.ad_tr, 'ad_en', a.ad_en),
           'marka', jsonb_build_object('kod', mk.kod, 'ad', mk.ad),
           'gorsel_yol', g.yol, 'teknik', m.teknik,
           'liste_id', t.liste_id, 'net_kurus', k.birim_net_kurus, 'brut_kurus', k.birim_brut_kurus,
           'kdv_orani', t.kdv_orani, 'para_birimi', t.para_birimi
         ),
         k.birim_brut_kurus / 100.0, null, k.birim_brut_kurus / 100.0, t.liste_id, k.ad, m.sku, t.kdv_orani, 'TRY', 1, current_date
    from rows from (jsonb_to_recordset(v_sepet.kalemler) as (katalog_model_id uuid, sku text, model_kodu text, ad text, adet integer,
                                                             birim_brut_kurus bigint, birim_net_kurus bigint, kdv_orani numeric,
                                                             fiyat_listesi_id uuid)) with ordinality as k
    join jsonb_to_recordset(v_taze) as t (model_id uuid, net numeric, brut numeric, para_birimi text, kdv_orani numeric, liste_id uuid)
      on t.model_id = k.katalog_model_id
    join public.katalog_model m on m.id = k.katalog_model_id and m.tenant_id = v_sepet.tenant_id
    join public.katalog_aile a on a.id = m.aile_id and a.tenant_id = m.tenant_id
    join public.katalog_marka mk on mk.id = a.marka_id and mk.tenant_id = a.tenant_id
    left join lateral (
      select gg.yol from public.katalog_model_gorsel gg
       where gg.model_id = m.id and gg.tenant_id = m.tenant_id and gg.durum = 'yayinda'   -- D8: taslak görsel anlık görüntüye girmez
       order by gg.sira, gg.id limit 1
    ) g on true
   order by k.ordinality;
  get diagnostics v_adet = row_count;
  if v_adet <> (select jsonb_array_length(v_sepet.kalemler)) then
    raise exception 'KALEM_BOZUK' using errcode = 'PT422', detail = 'kalem yazimi eksik';
  end if;

  -- (4) sepet tüketilir
  update public.misafir_sepet
     set durum = 'kullanildi', siparis_id = v_siparis_id, kullanildi_at = now()
   where id = v_sepet.id;

  return jsonb_build_object(
    'siparis_id', v_siparis_id,
    'siparis_no', v_siparis_no,
    'genel_toplam_kurus', v_sepet.genel_toplam_kurus,
    'kalem_sayisi', v_adet,
    'misafir', p_user_id is null
  );
end;
$f$;

comment on function public.misafir_siparis_olustur(uuid, uuid, text, uuid, text, text, text, jsonb, jsonb, jsonb, text, jsonb, text, text, text) is
  'Dondurulmuş sepeti siparişe çevirir (STS-86). Sıra: sepeti FOR UPDATE kilitle ve doğrula -> fiyat/stok yeniden ölç -> sipariş+kalem yaz -> sepeti kullanildi yap. HER ret RAISE (işlem geri alınır, sahipsiz sipariş yok). p_yasal_onay_kaydi/p_on_bilgi_kopyasi boşsa NULL (zorunluluk Edge''de). Yalnız service_role.';

-- ───────── 9) temizleme ─────────
create or replace function public.misafir_sepet_temizle(p_parti integer default 1000, p_azami_parti integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $f$
declare
  v_n      integer;
  v_silinen integer := 0;
  v_parti  integer := 0;
  v_kalan  integer;
begin
  if p_parti is null or p_parti not between 1 and 5000 then
    raise exception 'misafir_sepet_temizle: p_parti 1..5000 olmali (verilen: %)', p_parti using errcode = '22023';
  end if;
  if p_azami_parti is null or p_azami_parti not between 1 and 100 then
    raise exception 'misafir_sepet_temizle: p_azami_parti 1..100 olmali (verilen: %)', p_azami_parti using errcode = '22023';
  end if;
  loop
    exit when v_parti >= p_azami_parti;
    -- O4: hazir ve iptal kayıtlar süresi 24 saatten önce dolmuşsa silinir (iptal sepet bir siparişe bağlanmaz, birikmesin); kullanildi kayıtlar SİLİNMEZ (siparişin kaynağıdır)
    delete from public.misafir_sepet
     where id = any (array(
       select s.id from public.misafir_sepet s
        where s.durum in ('hazir', 'iptal') and s.son_kullanma < now() - interval '24 hours'
          and not exists (select 1 from public.venthub_orders o where o.misafir_sepet_id = s.id)   -- B8: siparişe bağlı sepet silinmez (FK RESTRICT 23503 günlük işi düşürürdü)
        order by s.son_kullanma
        limit p_parti
          for update skip locked
     ));
    get diagnostics v_n = row_count;
    exit when v_n = 0;
    v_silinen := v_silinen + v_n;
    v_parti := v_parti + 1;
  end loop;
  select count(*) into v_kalan from public.misafir_sepet s where s.durum in ('hazir', 'iptal') and s.son_kullanma < now() - interval '24 hours'
     and not exists (select 1 from public.venthub_orders o where o.misafir_sepet_id = s.id);
  return jsonb_build_object('silinen', v_silinen, 'kalan', v_kalan, 'parti_sayisi', v_parti);
end;
$f$;

comment on function public.misafir_sepet_temizle(integer, integer) is
  'hazir ve iptal durumundaki, süresi 24 saatten önce dolmuş misafir_sepet kayıtlarını parti parti siler (kullanildi silinmez). Döner {silinen, kalan, parti_sayisi}. Yalnız service_role ve pg_cron. STS-86.';

-- ───────── 10) yetki: açık REVOKE; kasıtlı GRANT yanında gerekçe ─────────
revoke all on function public.misafir_kurus(numeric) from public, anon, authenticated;
grant execute on function public.misafir_kurus(numeric) to service_role;

revoke all on function public.misafir_kargo_kurus_ayir(bigint, numeric) from public, anon, authenticated;
grant execute on function public.misafir_kargo_kurus_ayir(bigint, numeric) to service_role;

-- iç çekirdek: hiçbir istemci rolüne açık değil (yalnız DEFINER çağrılar, sahibin yetkisiyle)
revoke all on function public.vitrin_fiyat_kiraci(uuid, uuid[]) from public, anon, authenticated, service_role;

revoke all on function public.vitrin_fiyat(uuid[]) from public, anon, authenticated;
-- KASITLI: vitrin okuması (PDP, JSON-LD, sepet) anon ve oturumlu istemciden gelir; fiyatı ve kiracı süzgecini işlev içeride uygular.
grant execute on function public.vitrin_fiyat(uuid[]) to anon, authenticated, service_role;

revoke all on function public.misafir_siparis_olustur(uuid, uuid, text, uuid, text, text, text, jsonb, jsonb, jsonb, text, jsonb, text, text, text) from public, anon, authenticated;
grant execute on function public.misafir_siparis_olustur(uuid, uuid, text, uuid, text, text, text, jsonb, jsonb, jsonb, text, jsonb, text, text, text) to service_role;

revoke all on function public.misafir_sepet_temizle(integer, integer) from public, anon, authenticated;
grant execute on function public.misafir_sepet_temizle(integer, integer) to service_role;

-- ───────── 10b) ALT-419 uyumu: yeni sipariş kolonları authenticated için OKUNAMAZ kalır (O3) ─────────
-- ALT-419 (20261224200000_siparis_kolon_yetki_daraltma) authenticated'in venthub_orders'taki tablo düzeyi SELECT'ini kaldırdı; kolon düzeyi SELECT listesi
-- bu migration'dan ÖNCEKİ kolonlardır. Buraya eklenen 11 kolon BİLEREK o listeye EKLENMEZ (TOPTAN GRANT YOK): hiçbiri müşteri ekranının okuduğu alan değildir
-- ve checkout_form_url, onceki_odeme_tokenlari, form_kilidi_sahibi, form_kilidi_at, form_acildi_at, misafir_sepet_id, on_bilgi_kopyasi, yasal_onay_kaydi
-- ödeme/hukuk iç alanlarıdır; misafir, kargo_tutari, anonimlestirildi_at için müşteri ekranı (P2) gerekirse AYRI migration kolon düzeyi GRANT verir.
-- Aşağıdaki blok bunu uygulama anında ölçer: tablo düzeyi SELECT geri gelmişse ya da kolon okunabiliyorsa migration DURUR.
do $guard$
declare
  v_kolon text;
begin
  if has_table_privilege('authenticated', 'public.venthub_orders', 'select') or has_table_privilege('anon', 'public.venthub_orders', 'select') then
    raise exception 'STS-86 guard: authenticated/anon venthub_orders uzerinde tablo duzeyi SELECT tasiyor (ALT-419 bozulmus); yeni ic kolonlar acilirdi';
  end if;
  foreach v_kolon in array array['misafir', 'misafir_sepet_id', 'kargo_tutari', 'anonimlestirildi_at', 'checkout_form_url', 'form_acildi_at', 'form_kilidi_at',
                                 'form_kilidi_sahibi', 'onceki_odeme_tokenlari', 'on_bilgi_kopyasi', 'yasal_onay_kaydi'] loop
    if has_column_privilege('authenticated', 'public.venthub_orders', v_kolon, 'select')
       or has_column_privilege('anon', 'public.venthub_orders', v_kolon, 'select') then
      raise exception 'STS-86 guard: % kolonu authenticated/anon icin okunabiliyor', v_kolon;
    end if;
  end loop;
end
$guard$;

-- ───────── 11) pg_cron: günlük temizleme (GUARD'LI; kurulu uzantıda iş oluşmazsa DÜŞER) ─────────
do $cron$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    if to_regprocedure('cron.unschedule(text)') is not null then
      perform cron.unschedule('misafir-sepet-temizle')
        where exists (select 1 from cron.job where jobname = 'misafir-sepet-temizle');
    end if;
    perform cron.schedule('misafir-sepet-temizle', '41 3 * * *', 'select public.misafir_sepet_temizle()');
    if not exists (select 1 from cron.job where jobname = 'misafir-sepet-temizle') then
      raise exception 'DURDU: [STS-86] cron.job kaydi olusmadi (misafir-sepet-temizle); temizleme calismayacak';
    end if;
  elsif exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise exception 'DURDU: [STS-86] pg_cron kurulu ama cron.schedule bulunamadi; temizleme calismayacak';
  else
    raise warning '[STS-86] pg_cron YOK — misafir_sepet temizliği otomatik çalışmayacak. Elle: select public.misafir_sepet_temizle();';
  end if;
end
$cron$;

commit;
