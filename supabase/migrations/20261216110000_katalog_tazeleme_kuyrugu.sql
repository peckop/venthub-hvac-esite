-- ALT-313 P3 (OPS-752) — katalog tazeleme KUYRUĞU: katalog yazımı/yayını olunca yeni sitenin sayfaları kendiliğinden tazelenir.
--
-- NİÇİN: 15 Aralık'ta katalog yayına alındı ama yeni sitenin ürün ve seri sayfaları 24 saatlik önbellekte bayat kaldı. Yeni sitenin
-- tazeleme ucu (apps/site/lib/tazeleme, P1 #3031) tablo değişimini etikete çevirir ve toplu (BATCH) zarf kabul eder; ama katalog
-- tablolarında HİÇ webhook tetiği yoktu (rendering-cache-standard.md :90, "statik sayfada görünen her tablonun DB tetiği + handler dalı").
--
-- NASIL (plan v3, ALT-313 kart notları; çürütme 1 ve 2 işlendi):
--   1) 24 tabloya satır tetiği (aşağıda liste) → public.katalog_tazeleme_kuyrugu: (tenant_id, tablo, kayit_id) TEKİL; aynı satıra gelen
--      art arda yazımlar tek kuyruk satırında birleşir (surum artar). SATIR BAŞINA İSTEK YOK: 1306 satırlık bir toplu yazım ≤ ~14 parça.
--      M3 taslağındaki (yeni-site-katalog-sema-taslak §6) "satır tetiği → handle_supabase_webhook, satır başı istek" SAPMASI budur
--      (Recep onaylı, 15 Aralık OPS-752): satır başı istek 1306 istek fırtınası demekti; ayrıca handle_supabase_webhook adresi eski siteye sabittir.
--   2) public.katalog_tazeleme_bosalt() (pg_cron, dakikada bir): kuyruk geneli 60 sn SESSİZ kalınca (ya da en eski satır 10 dk beklemişse)
--      bekleyen satırları ≤200 KB VE ≤100 olaylı parçalara böler, her parça için YENİ event_id ve YENİ zaman damgasıyla Vault sırrıyla
--      HMAC-SHA256 imzalı TEK istek atar (net.http_post → yeni sitenin /api/webhook/supabase ucu, type 'BATCH').
--   3) pg_net asenkrondur: yanıt SONRAKİ turda net._http_response'tan okunur; sonuç sınıfı OLAY BAŞINA gelir (uç sözleşmesi: isle.ts BATCH):
--        tazelendi (etiket_sayisi > 0) | ilgisiz     → satır silinir, AMA yalnız `surum` gönderilenle aynıysa (kayıp güncelleme yok)
--        eslesme-yok | 401 | 5xx | zaman aşımı | yanıtsız | etiket_sayisi 0 → GEÇİCİ: artan beklemeyle yeniden denenir
--        kayit-yok | kiraci-yok                      → KALICI (aynı olay hep aynı sonucu verir); alarm = katalog_tazeleme_durum()
--      Zehirli tavan YAŞA bağlıdır (24 saat): daha eski geçici hata KALICI olur; katalog_tazeleme_yeniden_silahlandir() geri alır.
--      Vault sırrı ya da yeni_site_webhook_url yoksa satır ZEHİRLENMEZ (deneme sayılmaz); yalnız uyarı verilir.
--
-- ⚠ BİLİNEN SINIRLAR (adıyla):
--   · Uç, parça içinde tekil etiket bütçesi uygulamaz (güvenlik okuması #3031): bu yüzden GÖNDEREN (bu fonksiyon) parçayı olay sayısına
--     göre küçük tutar: parça başına en çok 100 olay (~katalog_model olayı başına ~10-14 etiket, parça başına ≲ bin etiket) ve ≤ 200 KB
--     (ucun gövde sınırı 256 KB). Sürekli 5xx dönen parça deneme beklemesi (30 sn → 30 dk) ve 24 saat yaş tavanıyla zehirlenir.
--   · Adres kümesi DB'den değil adres.json tohumundan gelir (dynamicParams=false): bu kuyruk VAR OLAN sayfanın içeriğini tazeler; JSON'da
--     adresi olmayan YENİ ürün yeni derleme ister (Recep kararı B(i), kart 15-16 Aralık). "Derlemesiz 200" yalnız var olan adresler içindir.
--   · Bir satır uçuştayken (gönderildi) A→B→C ardışık yazımı gelirse birleşik olay (eski=A, yeni=C) ara adres B'yi örtmez; B yalnız adres.json'daysa
--     ve ilk gönderim işlendiyse bayat kalabilir (24 saatlik ISR ömrü). INSERT→DELETE uçuşta ise DELETE olayı eski=gönderilen görüntüyle gider (örtülür).
--   · Tetik EXCEPTION'sız FAIL-CLOSED'dır (denetim_izi_yaz emsali): kuyruk yazımı patlarsa katalog yazımı da geri alınır. Sessiz kayıp yerine görünür hata.
--   · TRUNCATE kapsanmaz (katalog yazıcıları kullanmaz; K19: service_role TRUNCATE yok). session_replication_role=replica tetiği susturur.
--
-- KAPSAM: apps/site/lib/tazeleme/esleme.ts ESLEME_TABLOLARI (28) − site_settings (kiracısız, 3 mevcut handle_supabase_webhook tetiği var)
--   − bekleme.ts × esleme kurallarından türetilen 3 tüketicisiz tablo (katalog_model_fiyat, katalog_fiyat_listesi, katalog_model_stok:
--   ürettikleri etiket alanlarının tamamı TUKETEN_OKUMA_BEKLEYEN'de) = 24. Eşlik kapısı: apps/site/lib/tazeleme/katalog-tetik.eslik.test.ts
--   (INV-YENI-SITE-TAZELEME-10; iki yön). DELETE tetiği yalnız katalog_kategori_sss'te (katalog_silme_engeli 27 tablonun hepsinde silmeyi reddeder,
--   tek istisna sss'in SİL-YAZ paket yüklemesidir).
--
-- UYGULAMA SIRASI / KAPILAR (geçiş günü kitabı docs/plans/gecis-gunu-kitabi-2026-12-14.md §2 ve §4 09:00 satırı):
--   · Vault: supabase_webhook_secret (var) ve yeni_site_webhook_url (OPS-761, 16 Aralık'ta yazıldı; değer gizli değil ama Vault'ta tutulur).
--   · pg_cron işi 'katalog-tazeleme-bosalt' bu migration'da kurulur (guard'lı: pg_cron YOKSA uyarı verir, migration düşmez;
--     pg_cron var ama cron.schedule reddederse migration düşer ve hiçbir şey uygulanmaz: güvenli başarısızlık); dökümde GELMEZ.
--   · Merge penceresi: 24 tabloda drop/create trigger ACCESS EXCLUSIVE alır (lock_timeout 5 sn). Katalog yüklemesi ya da bakım işi
--     sürerken birleştirilmez.
--   · P0(c) BATCH dumanı (OPS penceresi) bu migration'ın BİRLEŞTİRME KAPISIDIR.
--
-- ⛔ Kural 13: migration'lı PR yalnız Recep onayıyla birleşir (master'a girince prod'a otomatik uygulanır).
-- ⛔ Tip takibi: URUN (src/types/database.types.ts, yeni tablo + 4 fonksiyon) merge'ten sonra aynı saatte; şema tabanı (sema-tabani-uret.yml) aynı gün.
--
-- GERİ ALMA: scripts/db/geri-alma/20261216110000_katalog_tazeleme_kuyrugu.geri-al.sql (ELLE; kuyrukta satır varsa onay ister).
begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ============================================================================================
-- 1 · KUYRUK TABLOSU
-- ============================================================================================
-- surum: her yazımda +1. Onay (silme) YALNIZ gönderilen surum hâlâ güncelse yapılır; uçuştaki satıra gelen yeni yazma silinmez (ENG-1).
-- eski_kayit / yeni_kayit: uç sözleşmesinin old_record / record'u (TAM satır görüntüsü, to_jsonb); olay türü bunlardan türetilir:
--   eski NULL + yeni dolu = INSERT · ikisi dolu = UPDATE · eski dolu + yeni NULL = DELETE · ikisi NULL = net sıfır (hiç gönderilmeden eklenip silindi).
-- eski_kayit upsert'te EZİLMEZ (ilk eski görüntü kalır; tek istisna katalog_tazeleme_kuyrukla içinde yazılıdır: gönderilmiş INSERT'ün DELETE'i).
-- yeni_kayit hep sonuncudur.
create table if not exists public.katalog_tazeleme_kuyrugu (
  id                    bigint generated always as identity primary key,
  tenant_id             uuid        not null,
  tablo                 text        not null,
  kayit_id              uuid        not null,
  surum                 bigint      not null default 1,
  durum                 text        not null default 'bekliyor',
  eski_kayit            jsonb,
  yeni_kayit            jsonb,
  ilk_zaman             timestamptz not null default clock_timestamp(),
  son_zaman             timestamptz not null default clock_timestamp(),
  deneme                integer     not null default 0,
  sonraki_deneme_zamani timestamptz,
  gonderim_zamani       timestamptz,
  istek_id              bigint,
  gonderilen_surum      bigint,
  son_hata              text,
  constraint katalog_tazeleme_kuyrugu_anahtar_uq unique (tenant_id, tablo, kayit_id),
  constraint katalog_tazeleme_kuyrugu_durum_ck check (durum in ('bekliyor', 'gonderildi', 'gecici_hata', 'kalici_hata')),
  constraint katalog_tazeleme_kuyrugu_tablo_ck check (char_length(tablo) between 1 and 128)
);

create index if not exists katalog_tazeleme_kuyrugu_durum_idx on public.katalog_tazeleme_kuyrugu (durum, id);

-- RLS açık, politika YOK: istemci rolleri satır göremez ve yazamaz (tablo yetkisi zaten kapalı); yazan yalnız DEFINER tetik fonksiyonu.
alter table public.katalog_tazeleme_kuyrugu enable row level security;

-- Supabase varsayılan yetkileri yeni tabloya anon dahil her şeyi verir; AÇIKÇA kapatılır (tablo + kimlik sırası).
revoke all on table public.katalog_tazeleme_kuyrugu from public, anon, authenticated;
revoke all on sequence public.katalog_tazeleme_kuyrugu_id_seq from public, anon, authenticated;

comment on table public.katalog_tazeleme_kuyrugu is
  'ALT-313: katalog değişimlerinin yeni siteye toplu (BATCH) tazeleme kuyruğu. (tenant_id, tablo, kayit_id) tekil; satır başına istek YOK. Yalnız tetik ve katalog_tazeleme_bosalt yazar.';

-- ============================================================================================
-- 2 · TETİK FONKSİYONU (kuyruğa yazar) — EXCEPTION'sız FAIL-CLOSED
-- ============================================================================================
create or replace function public.katalog_tazeleme_kuyrukla()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $f$
declare
  v_eski jsonb;
  v_yeni jsonb;
  v_ref  jsonb;
begin
  if tg_op = 'INSERT' then
    v_eski := null;
    v_yeni := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    v_eski := to_jsonb(old);
    v_yeni := null;
  else
    v_eski := to_jsonb(old);
    v_yeni := to_jsonb(new);
  end if;
  v_ref := coalesce(v_yeni, v_eski);

  insert into public.katalog_tazeleme_kuyrugu as k (tenant_id, tablo, kayit_id, eski_kayit, yeni_kayit)
  values ((v_ref ->> 'tenant_id')::uuid, tg_table_name::text, (v_ref ->> 'id')::uuid, v_eski, v_yeni)
  on conflict (tenant_id, tablo, kayit_id) do update
    set surum                 = k.surum + 1,
        durum                 = 'bekliyor',
        deneme                = 0,
        son_zaman             = clock_timestamp(),
        sonraki_deneme_zamani = null,
        son_hata              = null,
        -- Bekleyen satırda ilk zaman kalır (10 dk azami kapısı birikmeyi sınırlar). Gönderilmiş ya da hatalı satıra gelen yazım YENİ olaydır:
        -- eski zamanı taşırsa 24 saat zehir tavanı tek bir geçici hatada onu düşürür ve kuyruk geneli kapıyı erken açar (denetim O-1).
        ilk_zaman             = case when k.durum = 'bekliyor' then k.ilk_zaman else clock_timestamp() end,
        yeni_kayit            = excluded.yeni_kayit,
        -- ilk eski görüntü kalır. Tek istisna: gönderilmiş (uçuştaki ya da denenmiş) bir INSERT'ün DELETE'i; o görüntü işlenmiş olabilir,
        -- DELETE olayı onu eski olarak taşımalı (yoksa net sıfır sayılıp atlanır ve silinen satırın sayfası bayat kalırdı).
        eski_kayit            = case
                                  when excluded.yeni_kayit is null and k.eski_kayit is null and k.gonderim_zamani is not null
                                    then k.yeni_kayit
                                  else k.eski_kayit
                                end;
  return null;
end;
$f$;

revoke all on function public.katalog_tazeleme_kuyrukla() from public, anon, authenticated, service_role;

comment on function public.katalog_tazeleme_kuyrukla() is
  'ALT-313: katalog tablolarının AFTER ROW tetiği; değişimi katalog_tazeleme_kuyrugu''na upsert eder (surum+1). EXCEPTION YOK: hata katalog yazımını geri alır (fail-closed).';

-- ============================================================================================
-- 3 · BOŞALTICI (pg_cron çağırır) — sınıflama + parçalı toplu gönderim
-- ============================================================================================
create or replace function public.katalog_tazeleme_bosalt()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $f$
declare
  -- Ayarlar. Kaynaklı tek veri: KTL-152 slug yazımı 43 sn sürdü (13 işlem, ~3,5 sn aralık) → 60 sn sessizlik bir toplu yazımı tek dalga yapar;
  -- 10 dk azami bekleme sürekli yazımda açlığı önler. Diğerleri tasarım değeridir (ölçülmedi), gerekçeleri yorumda.
  c_sessizlik   constant interval := interval '60 seconds';
  c_azami       constant interval := interval '10 minutes';
  c_zehir       constant interval := interval '24 hours';        -- zehirli tavan YAŞA bağlı
  c_yanit_bekle constant interval := interval '2 minutes';       -- pg_net zaman aşımı 20 sn + işçi gecikmesi payı; sonra yanıtsız sayılır
  c_geri_temel  constant interval := interval '30 seconds';      -- geçici hata beklemesi: 30 sn · 2^deneme, en çok 30 dk
  c_geri_tavan  constant interval := interval '30 minutes';
  c_parca_bayt  constant integer  := 204800;                     -- 200 KB; ucun gövde sınırı 256 KB (apps/site/lib/tazeleme/govde.ts)
  c_zarf_payi   constant integer  := 1024;                       -- zarf (event_id, anahtarlar) + ayraçlar için pay
  c_parca_olay  constant integer  := 100;                        -- uç tekil etiket bütçesi uygulamaz: gönderen küçük tutar (ucun sınırı 500)
  c_tur_parca   constant integer  := 10;                         -- tur başına en çok parça: ucun eşzamanlı yükü sınırlı kalır
  c_timeout_ms  constant integer  := 20000;

  v_simdi       timestamptz := clock_timestamp();
  v_sir         text;
  v_url         text;

  -- yanıt sınıflama
  v_satir       record;
  v_ilk         boolean := true;
  v_son_istek   bigint;
  v_yanit_var   boolean := false;
  v_kod         integer;
  v_zaman_asimi boolean;
  v_hata        text;
  v_icerik      text;
  v_govde       jsonb;
  v_harita      jsonb;
  v_elem        jsonb;
  v_karar       text;
  v_neden       text;
  v_n           integer;
  v_onay        integer := 0;
  v_gecici      integer := 0;
  v_kalici      integer := 0;
  v_zehirli     integer := 0;
  v_bekle       integer := 0;
  v_sifir       integer := 0;

  -- gönderim
  v_bekleyen    bigint;
  v_en_eski     timestamptz;
  v_en_yeni     timestamptz;
  v_kapi        boolean := false;
  v_ev          jsonb;
  v_bayt        integer;
  v_ids         bigint[] := '{}';
  v_evler       jsonb[]  := '{}';
  v_baytlar     integer[] := '{}';
  v_toplam_say  integer;
  v_bas         integer;
  v_son         integer;
  v_toplam      integer;
  v_olaylar     jsonb;
  v_zarf        jsonb;
  v_zaman_sn    text;
  v_imza        text;
  v_istek_id    bigint;
  v_parca_say   integer := 0;
  v_olay_say    integer := 0;
begin
  -- 0) Ortam: pg_net yoksa (CI postgres:16, çıplak kümeler) yapılacak iş yok; uyarı ver, satırlara dokunma.
  if to_regclass('net._http_response') is null
     or not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'net' and p.proname = 'http_post') then
    raise warning '[katalog_tazeleme_bosalt] pg_net yok: kuyruk islenmedi';
    return jsonb_build_object('durum', 'pg_net-yok');
  end if;

  -- 1) Önceki turların yanıtları: uçuştaki satırlar sınıflanır. (Vault yoksa da çalışır: yalnız yanıt okur.)
  for v_satir in
    select k.id, k.istek_id, k.gonderim_zamani, k.gonderilen_surum, k.ilk_zaman
      from public.katalog_tazeleme_kuyrugu k
     where k.durum = 'gonderildi'
     order by k.istek_id, k.id
       for update skip locked
  loop
    if v_ilk or v_satir.istek_id is distinct from v_son_istek then
      v_ilk := false;
      v_son_istek := v_satir.istek_id;
      v_harita := null;
      v_kod := null; v_zaman_asimi := null; v_hata := null; v_icerik := null;
      select r.status_code, coalesce(r.timed_out, false), r.error_msg, r.content
        into v_kod, v_zaman_asimi, v_hata, v_icerik
        from net._http_response r
       where r.id = v_satir.istek_id;
      v_yanit_var := found;
      if v_yanit_var and v_kod between 200 and 299 and v_icerik is not null and pg_input_is_valid(v_icerik, 'jsonb') then
        v_govde := v_icerik::jsonb;
        if jsonb_typeof(v_govde) = 'object' and jsonb_typeof(v_govde -> 'sonuclar') = 'array' then
          select jsonb_object_agg(e ->> 'ref', e)
            into v_harita
            from jsonb_array_elements(v_govde -> 'sonuclar') as e
           where jsonb_typeof(e) = 'object' and (e ->> 'ref') is not null;
        end if;
      end if;
    end if;

    v_karar := null;
    v_neden := null;
    if not v_yanit_var then
      if v_simdi - v_satir.gonderim_zamani >= c_yanit_bekle then
        v_karar := 'gecici'; v_neden := 'yanit-yok';
      else
        v_karar := 'bekle';
      end if;
    elsif v_zaman_asimi or v_hata is not null or v_kod is null then
      v_karar := 'gecici'; v_neden := 'zaman-asimi';
    elsif v_kod < 200 or v_kod > 299 then
      v_karar := 'gecici'; v_neden := 'http-' || v_kod::text;
    elsif v_harita is null then
      v_karar := 'gecici'; v_neden := 'yanit-bozuk';
    else
      v_elem := v_harita -> (v_satir.id::text);
      if v_elem is null then
        v_karar := 'gecici'; v_neden := 'yanitta-yok';
      else
        case v_elem ->> 'sonuc'
          when 'tazelendi' then
            -- etiket_sayisi 0: hiçbir etiket tazelenmedi (revalidated:false eşdeğeri); başarı SAYILMAZ.
            if jsonb_typeof(v_elem -> 'etiket_sayisi') = 'number' and (v_elem -> 'etiket_sayisi')::numeric > 0 then
              v_karar := 'ack';
            else
              v_karar := 'gecici'; v_neden := 'etiket-yok';
            end if;
          when 'ilgisiz' then
            v_karar := 'ack';
          when 'eslesme-yok' then
            v_karar := 'gecici'; v_neden := 'eslesme-yok';
          when 'kayit-yok' then
            v_karar := 'kalici'; v_neden := 'kayit-yok';
          when 'kiraci-yok' then
            v_karar := 'kalici'; v_neden := 'kiraci-yok';
          else
            v_karar := 'gecici'; v_neden := 'bilinmeyen-sonuc';
        end case;
      end if;
    end if;

    if v_karar = 'ack' then
      -- Onay: yalnız GÖNDERİLEN sürüm hâlâ güncelse sil. Uçuşta yeni yazma geldiyse satır 'bekliyor' + surum+1 olmuştur; silinmez.
      delete from public.katalog_tazeleme_kuyrugu k
       where k.id = v_satir.id and k.durum = 'gonderildi' and k.surum = v_satir.gonderilen_surum;
      get diagnostics v_n = row_count;
      v_onay := v_onay + v_n;
    elsif v_karar = 'gecici' then
      if v_simdi - v_satir.ilk_zaman >= c_zehir then
        update public.katalog_tazeleme_kuyrugu k
           set durum = 'kalici_hata', deneme = k.deneme + 1, sonraki_deneme_zamani = null, son_hata = 'zehirli-yas:' || v_neden
         where k.id = v_satir.id and k.durum = 'gonderildi' and k.surum = v_satir.gonderilen_surum;
        get diagnostics v_n = row_count;
        v_zehirli := v_zehirli + v_n;
      else
        update public.katalog_tazeleme_kuyrugu k
           set durum = 'gecici_hata', deneme = k.deneme + 1,
               sonraki_deneme_zamani = v_simdi + least(c_geri_temel * power(2, least(k.deneme, 6)), c_geri_tavan),
               son_hata = v_neden
         where k.id = v_satir.id and k.durum = 'gonderildi' and k.surum = v_satir.gonderilen_surum;
        get diagnostics v_n = row_count;
        v_gecici := v_gecici + v_n;
      end if;
    elsif v_karar = 'kalici' then
      update public.katalog_tazeleme_kuyrugu k
         set durum = 'kalici_hata', deneme = k.deneme + 1, sonraki_deneme_zamani = null, son_hata = v_neden
       where k.id = v_satir.id and k.durum = 'gonderildi' and k.surum = v_satir.gonderilen_surum;
      get diagnostics v_n = row_count;
      v_kalici := v_kalici + v_n;
    else
      v_bekle := v_bekle + 1;
    end if;
  end loop;

  -- 2) Net sıfır satırlar (hiç gönderilmeden eklenip silinmiş): gönderilecek bir şey yok.
  delete from public.katalog_tazeleme_kuyrugu k
   where k.id in (
     select q.id from public.katalog_tazeleme_kuyrugu q
      where q.eski_kayit is null and q.yeni_kayit is null and q.durum in ('bekliyor', 'gecici_hata')
        for update skip locked
   );
  get diagnostics v_sifir = row_count;

  -- 3) Vault: sır ya da adres yoksa satırlar ZEHİRLENMEZ ve deneme sayılmaz (yalnız uyarı).
  if to_regclass('vault.decrypted_secrets') is null then
    raise warning '[katalog_tazeleme_bosalt] vault yok: gonderim yapilmadi';
    return jsonb_build_object('durum', 'vault-yok', 'onaylanan', v_onay, 'gecici', v_gecici, 'kalici', v_kalici, 'zehirli', v_zehirli,
                              'bekleyen_yanit', v_bekle, 'net_sifir', v_sifir);
  end if;
  select ds.decrypted_secret into v_sir from vault.decrypted_secrets ds where ds.name = 'supabase_webhook_secret' limit 1;
  select ds.decrypted_secret into v_url from vault.decrypted_secrets ds where ds.name = 'yeni_site_webhook_url' limit 1;
  if v_sir is null or v_sir = '' or v_url is null or v_url !~ '^https://' then
    raise warning '[katalog_tazeleme_bosalt] Vault sirri supabase_webhook_secret ya da adresi yeni_site_webhook_url YOK/gecersiz: gonderim yapilmadi, satirlar bekliyor';
    return jsonb_build_object('durum', 'sir-ya-da-url-yok', 'onaylanan', v_onay, 'gecici', v_gecici, 'kalici', v_kalici, 'zehirli', v_zehirli,
                              'bekleyen_yanit', v_bekle, 'net_sifir', v_sifir);
  end if;

  -- 4) Kapı: kuyruk geneli 60 sn sessiz kaldı mı ya da en eski bekleyen 10 dk'yı aştı mı? (Yalnız 'bekliyor' satırları kapıya tabidir;
  --    'gecici_hata' satırlar kendi bekleme süresiyle gelir.)
  select count(*), min(k.ilk_zaman), max(k.son_zaman)
    into v_bekleyen, v_en_eski, v_en_yeni
    from public.katalog_tazeleme_kuyrugu k
   where k.durum = 'bekliyor';
  v_kapi := v_bekleyen > 0 and (v_simdi - v_en_yeni >= c_sessizlik or v_simdi - v_en_eski >= c_azami);

  -- 5) Gönderilecek satırlar (kilitli, atlayarak) ve olay görüntüleri.
  for v_satir in
    select k.id, k.surum, k.tablo, k.eski_kayit, k.yeni_kayit
      from public.katalog_tazeleme_kuyrugu k
     where ((v_kapi and k.durum = 'bekliyor') or (k.durum = 'gecici_hata' and k.sonraki_deneme_zamani <= v_simdi))
       and not (k.eski_kayit is null and k.yeni_kayit is null)
     order by k.id
     limit (c_tur_parca * c_parca_olay)
       for update skip locked
  loop
    v_ev := jsonb_build_object(
      'ref', v_satir.id::text,
      'surum', v_satir.surum,
      'type', case when v_satir.eski_kayit is null then 'INSERT' when v_satir.yeni_kayit is null then 'DELETE' else 'UPDATE' end,
      'table', v_satir.tablo,
      'schema', 'public',
      'record', v_satir.yeni_kayit,
      'old_record', v_satir.eski_kayit
    );
    v_bayt := octet_length(v_ev::text);
    if v_bayt + 2 + c_zarf_payi > c_parca_bayt and v_satir.eski_kayit is not null and v_satir.yeni_kayit is not null then
      -- UPDATE iki tam görüntü taşır. Sığmıyorsa eski görüntü düşürülür: uç old_record'suz UPDATE'te yalnız yeni adresi tazeler ve
      -- bunu yanıtta görünür tutar (eskiDegerYok). Kesin kayıp yerine güvenli düşüş (denetim O-3).
      v_ev := jsonb_set(v_ev, '{old_record}', 'null'::jsonb);
      v_bayt := octet_length(v_ev::text);
    end if;
    if v_bayt + 2 + c_zarf_payi > c_parca_bayt then
      -- Tek başına bir parçaya sığmayan olay hiçbir denemede gönderilemez: KALICI ve görünür.
      update public.katalog_tazeleme_kuyrugu k
         set durum = 'kalici_hata', deneme = k.deneme + 1, sonraki_deneme_zamani = null, son_hata = 'olay-cok-buyuk'
       where k.id = v_satir.id;
      v_kalici := v_kalici + 1;
      continue;
    end if;
    v_ids := array_append(v_ids, v_satir.id);
    v_evler := array_append(v_evler, v_ev);
    v_baytlar := array_append(v_baytlar, v_bayt);
  end loop;

  -- 6) Parçalara böl (≤ c_parca_bayt VE ≤ c_parca_olay) ve her parçayı AYRI imza, event_id ve zaman damgasıyla gönder.
  v_toplam_say := coalesce(cardinality(v_ids), 0);
  v_bas := 1;
  while v_bas <= v_toplam_say and v_parca_say < c_tur_parca loop
    v_son := v_bas;
    v_toplam := v_baytlar[v_bas] + 2;
    while v_son < v_toplam_say
          and (v_son - v_bas + 1) < c_parca_olay
          and v_toplam + v_baytlar[v_son + 1] + 2 + c_zarf_payi <= c_parca_bayt loop
      v_son := v_son + 1;
      v_toplam := v_toplam + v_baytlar[v_son] + 2;
    end loop;

    select jsonb_agg(t.e order by t.ord) into v_olaylar from unnest(v_evler[v_bas:v_son]) with ordinality as t(e, ord);
    v_zarf := jsonb_build_object('event_id', gen_random_uuid(), 'type', 'BATCH', 'events', v_olaylar);
    v_zaman_sn := floor(extract(epoch from clock_timestamp()))::bigint::text;
    -- Mesaj `<zaman>.<ham gövde>`; ham gövde pg_net'in ağa yazdığı metinle aynıdır (payload::text; handle_supabase_webhook ile aynı kalıp).
    v_imza := encode(extensions.hmac(v_zaman_sn || '.' || v_zarf::text, v_sir, 'sha256'), 'hex');

    v_istek_id := net.http_post(
      url := v_url,
      body := v_zarf,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-webhook-timestamp', v_zaman_sn,
        'x-webhook-signature', v_imza
      ),
      timeout_milliseconds := c_timeout_ms
    );

    update public.katalog_tazeleme_kuyrugu k
       set durum = 'gonderildi', istek_id = v_istek_id, gonderim_zamani = clock_timestamp(), gonderilen_surum = k.surum, son_hata = null
     where k.id in (select u.i from unnest(v_ids[v_bas:v_son]) as u(i));

    v_parca_say := v_parca_say + 1;
    v_olay_say := v_olay_say + (v_son - v_bas + 1);
    v_bas := v_son + 1;
  end loop;

  return jsonb_build_object('durum', 'tamam', 'kapi', v_kapi, 'onaylanan', v_onay, 'gecici', v_gecici, 'kalici', v_kalici, 'zehirli', v_zehirli,
                            'bekleyen_yanit', v_bekle, 'net_sifir', v_sifir, 'gonderilen_parca', v_parca_say, 'gonderilen_olay', v_olay_say);
end;
$f$;

revoke all on function public.katalog_tazeleme_bosalt() from public, anon, authenticated, service_role;

comment on function public.katalog_tazeleme_bosalt() is
  'ALT-313: pg_cron her dakika çağırır. Önce uçuştaki istek yanıtlarını sınıflar (surum onaylı silme), sonra sessizlik kapısı açıksa bekleyen satırları ≤200 KB ve ≤100 olaylı parçalarla Vault sırrıyla imzalı BATCH olarak yeni siteye yollar.';

-- ============================================================================================
-- 4 · DURUM (salt okuma; alarm girdisi) ve YENİDEN SİLAHLANDIR
-- ============================================================================================
create or replace function public.katalog_tazeleme_durum()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $f$
declare
  v_sir   boolean := false;
  v_url   boolean := false;
  v_cron  boolean := false;
  v_net   boolean;
  v_say   jsonb;
  v_hata  jsonb;
  v_yas   bigint;
begin
  v_net := to_regclass('net._http_response') is not null;
  if to_regclass('vault.secrets') is not null then
    select exists (select 1 from vault.secrets s where s.name = 'supabase_webhook_secret'),
           exists (select 1 from vault.secrets s where s.name = 'yeni_site_webhook_url')
      into v_sir, v_url;
  end if;
  if to_regclass('cron.job') is not null then
    select exists (select 1 from cron.job j where j.jobname = 'katalog-tazeleme-bosalt') into v_cron;
  end if;

  select jsonb_build_object(
           'satir_sayisi', count(*),
           'bekliyor', count(*) filter (where k.durum = 'bekliyor'),
           'gonderildi', count(*) filter (where k.durum = 'gonderildi'),
           'gecici_hata', count(*) filter (where k.durum = 'gecici_hata'),
           'kalici_hata', count(*) filter (where k.durum = 'kalici_hata')
         ),
         floor(coalesce(extract(epoch from clock_timestamp() - min(k.ilk_zaman) filter (where k.durum <> 'kalici_hata')), 0))::bigint
    into v_say, v_yas
    from public.katalog_tazeleme_kuyrugu k;

  select coalesce(jsonb_object_agg(h.son_hata, h.n), '{}'::jsonb)
    into v_hata
    from (select k.son_hata, count(*) as n from public.katalog_tazeleme_kuyrugu k where k.son_hata is not null group by k.son_hata) h;

  return jsonb_build_object(
    'zaman', clock_timestamp(),
    'sayilar', v_say,
    'en_eski_aktif_yas_sn', v_yas,
    'hata_dagilimi', v_hata,
    'pg_net_var', v_net,
    'vault_sir_var', v_sir,
    'vault_url_var', v_url,
    'cron_isi_var', v_cron
  );
end;
$f$;

revoke all on function public.katalog_tazeleme_durum() from public, anon, authenticated, service_role;

comment on function public.katalog_tazeleme_durum() is
  'ALT-313: salt okuma. Kuyruk durum sayıları, en eski aktif satır yaşı (sn), hata dağılımı ve ortam (pg_net, Vault adları, cron işi) varlığı. Nöbetçi/alarm girdisi.';

create or replace function public.katalog_tazeleme_yeniden_silahlandir()
returns integer
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $f$
declare
  v_n integer;
begin
  -- Kalıcı hatalı (zehirli ya da kayit-yok/kiraci-yok) satırlar yeniden bekler; yaş sayacı sıfırlanır ki 24 saatlik tavan hemen yeniden vurmasın.
  update public.katalog_tazeleme_kuyrugu k
     set durum = 'bekliyor', deneme = 0, sonraki_deneme_zamani = null, son_hata = null,
         ilk_zaman = clock_timestamp(), son_zaman = clock_timestamp()
   where k.durum = 'kalici_hata';
  get diagnostics v_n = row_count;
  return v_n;
end;
$f$;

revoke all on function public.katalog_tazeleme_yeniden_silahlandir() from public, anon, authenticated, service_role;

comment on function public.katalog_tazeleme_yeniden_silahlandir() is
  'ALT-313: kalici_hata satırlarını yeniden bekliyor yapar (OPS komutu: select public.katalog_tazeleme_yeniden_silahlandir();). Dönüş: silahlanan satır sayısı.';

-- ============================================================================================
-- 5 · TETİKLER (24 tablo × 2 + sss DELETE)
-- ============================================================================================
-- İki ayrı tetik: UPDATE tetiğinin WHEN koşulu OLD'a bakar, INSERT tetiği OLD'a bakamaz (PostgreSQL). `updated_at` dışında değişmeyen UPDATE
-- (BEFORE UPDATE set_updated_at yalnız damgayı oynatır) kuyruğa GİRMEZ. Liste apps/site/lib/tazeleme/esleme.ts ESLEME_TABLOLARI'ndan türetilir
-- ve eşlik kapısıyla ölçülür (katalog-tetik.eslik.test.ts); geri alma dosyasındaki liste bununla AYNI olmalıdır.
do $kur$
declare
  v_tablolar constant text[] := array[
    'katalog_model',
    'katalog_aile',
    'katalog_ust_aile',
    'katalog_kategori',
    'katalog_marka',
    'uygulama_alani',
    'uygulama_mahal',
    'icerik_yazi',
    'katalog_model_gorsel',
    'katalog_model_kademe',
    'katalog_kategori_sss',
    'katalog_kategori_baglanti',
    'katalog_kategori_aile_baglanti',
    'katalog_aile_uygulama',
    'icerik_yazi_aile',
    'uygulama_kumesi',
    'uygulama_bolumu',
    'uygulama_bolum_kalemi',
    'uygulama_mahal_parca',
    'katalog_ozellik',
    'katalog_ozellik_deger',
    'katalog_ozellik_grup',
    'icerik_yasal',
    'vitrin_ayari'
  ];
  v_tablo text;
begin
  foreach v_tablo in array v_tablolar loop
    execute format('drop trigger if exists katalog_tazeleme_kuyrugu_ekle_tg on public.%I', v_tablo);
    execute format(
      'create trigger katalog_tazeleme_kuyrugu_ekle_tg after insert on public.%I for each row execute function public.katalog_tazeleme_kuyrukla()',
      v_tablo);
    execute format('drop trigger if exists katalog_tazeleme_kuyrugu_guncelle_tg on public.%I', v_tablo);
    execute format(
      'create trigger katalog_tazeleme_kuyrugu_guncelle_tg after update on public.%I for each row '
      || 'when ((to_jsonb(new) - ''updated_at'') is distinct from (to_jsonb(old) - ''updated_at'')) '
      || 'execute function public.katalog_tazeleme_kuyrukla()',
      v_tablo);
  end loop;
end
$kur$;

-- DELETE: yalnız katalog_kategori_sss (paket yüklemesinin SİL-YAZ'ı; katalog_silme_engeli diğer tablolarda silmeyi reddeder).
drop trigger if exists katalog_tazeleme_kuyrugu_sil_tg on public.katalog_kategori_sss;
create trigger katalog_tazeleme_kuyrugu_sil_tg
  after delete on public.katalog_kategori_sss
  for each row execute function public.katalog_tazeleme_kuyrukla();

-- ============================================================================================
-- 6 · pg_cron İŞİ — dakikada bir (Recep onaylı; karar 53) — GUARD'LI
-- ============================================================================================
-- cron.schedule aynı adla çağrılırsa işi günceller (pg_cron ≥ 1.4); migration tekrar uygulanabilir. pg_cron yoksa (CI postgres:16, çıplak küme)
-- migration DÜŞMEZ: uyarı verilir ve iş elle kurulur (geçiş günü kitabı: dökümde pg_cron işleri gelmez).
do $cron$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule(
      'katalog-tazeleme-bosalt',
      '* * * * *',
      $inner$ select public.katalog_tazeleme_bosalt() $inner$
    );
  else
    raise warning '[ALT-313] pg_cron YOK: katalog tazeleme kuyrugu otomatik bosalmayacak. Elle: select cron.schedule(''katalog-tazeleme-bosalt'', ''* * * * *'', ''select public.katalog_tazeleme_bosalt()'');';
  end if;
  if to_regclass('vault.decrypted_secrets') is null or to_regclass('net._http_response') is null then
    raise warning '[ALT-313] vault ya da pg_net YOK: katalog_tazeleme_bosalt() bu ortamda gonderim yapmaz (uyari verip doner).';
  end if;
end
$cron$;

commit;
