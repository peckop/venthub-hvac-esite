# Supabase'i Türkiye'de kendi barındırmaya taşıma planı (ALT-247)

> Durum: PLAN — uygulanmadı, canlıya yazım ve satın alma yok. Tarih: 2026-12-08.
> Yöneten cetveller: `docs/standards/barindirma-standard.md`, `docs/standards/migration-safety-standard.md`.
> Karar kaydı: `docs/olcum/kvkk-yurt-disi-aktarim.md` "Karar ve gidişat" (PR 2820), ana kart OPS-647.
> Önceki taşıma: `docs/plans/tasima-do-coolify-2026-11-15.md`.
> Kural: ölçülmemiş süre yazılmaz; ölçülmeyen her şey "ölçülmedi" diye işaretlidir.

## 0. Neden ve sınır

Müşteri verisi (sipariş, üye, auth) Türkiye'de duracak. Bugün veritabanı Supabase bulutunda Frankfurt'ta
(eu-central-1). Hedef: Supabase yığını Türkiye'deki bir sunucuda, Coolify üstünde, resmi docker-compose ile.

ALT-245 M1/M2 migration'ları (PR 2807, PR 2816) **9 Aralık 2026'da sahip onayıyla master'a birleşti** ve
`supabase-migrate.yml` iki koşuda da başarıyla bitti (birleşme 10:23 ve 10:38 UTC, koşu bitişi 10:30 ve 10:44 UTC): yeni katalog tabloları ve yazma kapısı
bugün Frankfurt'taki veritabanında. Türkiye'ye taşımada bunlar da şema ve veriyle birlikte gelir; ayrı bir uygulama
adımı gerekmez. (8 Aralık sürümünde "ikisi açık bekler" yazıyordu; bayatladı.)

## 1. Bugünkü durum (ölçüldü, 2026-12-08, yalnız SELECT)

| Ne | Değer | Kaynak |
|---|---|---|
| Veritabanı boyutu | 281 MB (public 61 tablo, 14 MB) | canlı SELECT |
| auth.users | 3 (2'sinde parola özeti) | canlı SELECT |
| storage.objects | 1191 (product-images 1188 / 36 MB, category-images 3) | canlı SELECT |
| Uzantılar | pg_cron 1.6.4 (3 iş), pg_net 0.19.5, supabase_vault 0.3.1, pgroonga 3.2.5, pgcrypto, pg_trgm, fuzzystrmatch, hypopg, index_advisor, pg_stat_statements, uuid-ossp | canlı SELECT |
| Migration | 276 dosya = 276 ledger kaydı (`public._migration_ledger`); 9 Aralık M1/M2 ile depoda 278 dosya (canlı ledger yeniden ölçülmedi) | depo + canlı SELECT |
| Edge function | 29 fonksiyon + healthz + `_shared` | `supabase/functions/` |
| Migration uygulama | psql, `secrets.SUPABASE_DB_URL` | `.github/workflows/supabase-migrate.yml` |
| Yedek | gece `pg_dump -Fc` + AES-256-GCM → Google Drive, 14 gün | `scripts/hijyen/canli-db-yedek.cjs`, ALT-188 |

## 2. Hedef sunucu ve kaynak

- Resmi Supabase self-hosting belgesi: asgari 4 GB / 2 çekirdek / 40 GB; önerilen 8 GB+ / 4 çekirdek+ / 80 GB+
  (https://supabase.com/docs/guides/self-hosting/docker).
- Aday: İlkbyte Enterprise I, 16 GB / 6 vCPU / 120 GB NVMe, İstanbul (KVKK defteri). Önerinin üstünde.
  Site kapsayıcısı aynı makinede olursa çalışma zamanı ek ~2 GB / 2 çekirdek (derleme GitHub Actions'ta,
  barindirma §B6). Toplam 16 GB içinde kalır; **yük altında kapasite ölçülmedi.**
- OPS kararı (2026-12-08): sahibe giden soru şimdilik tek sunucu (İlkbyte Enterprise I) ve önce yalnız site;
  ayrı veritabanı sunucusu önerisi veritabanı adımının karar sorusuna yazılır.
- Önerim: veritabanı ile site ayrı sunucuda (bir sunucu düşerse ikisi birden gitmesin). Tek sunucu bütçe
  kararıdır; Recep'e OPS sorar.

## 3. Kurulum adımları (Coolify, resmi compose)

1. Sunucu: Ubuntu LTS, SSH yalnız anahtarla, güvenlik duvarı: 22 (yalnız yönetim IP'leri), 80/443. **5432 dışa kapalı.**
2. Coolify kurulumu; Supabase servis şablonu (https://coolify.io/docs/services/supabase) ya da resmi
   `supabase/docker` compose. Şablonun içeriği ve sürümü **ölçülmedi** → kurulumdan önce resmi compose ile karşılaştırılır.
3. Servisler:
   - Gerekli: Postgres, Auth (GoTrue), PostgREST, Storage, Edge Runtime (`functions`), API ağ geçidi (Kong/Envoy), postgres-meta.
   - Kapatılabilir aday (src kullanımı **ölçülmedi**, kapatmadan önce sayılır): Realtime, imgproxy,
     Logflare/Vector, Supavisor, Studio (yönetim için yalnız tünelden açık tutulabilir).
4. Anahtarlar: yeni JWT secret, anon ve service_role (`utils/generate-keys.sh`). Sırlar Coolify'da;
   depoya, karta, PR'a yazılmaz.
5. Uzantılar: resmi imajda pg_cron, pg_net, supabase_vault, pgroonga varlığı **ölçülmedi**. İlk ölçüm budur
   (adım 4.1); biri yoksa webhook (pg_net, 11 migration), vault (8), cron (3) hattı sessiz çalışmaz.

## 4. Şemanın kurulması

4.1. **İlk ölçüm (yerelde, canlıya dokunmaz):** resmi Supabase Postgres imajında boş veritabanına 276 dosyalık
zincir. 2026-09-16'da `supabase db reset` 233 dosyanın 2'sinde düşmüştü (`golge-kur.mjs` başlığı:
`202508241205_rpc_admin_orders.sql`, `type "venthub_orders" does not exist`). Bugünkü zincirde (8 Aralık 276, 9 Aralık'tan beri 278 dosya) **ölçülmedi.**
4.2. Zincir kırıksa iki yol:
   - (a) Taban + sonrası: `supabase/baselines/` ve `golge-kur.mjs` yöntemi (gölgede kanıtlı).
   - (b) Canlıdan şema dökümü (`pg_dump --schema-only`) + ledger'ın olduğu gibi taşınması.
   Seçilen (b), OPS kararı 2026-12-08: canlıyla birebir şema, ledger paritesi korunur; (a) yedek yol.
   Sıfırdan zincir denemesi kuru koşuda yalnız ölçüm olarak kalır.
4.3. ALT-245 M1/M2 9 Aralık'ta canlıya uygulandı; yol (b) ile canlı şema döküldüğü için yeni hedefe ayrıca uygulanmaz.

## 5. Veri taşıma

- Döküm: `canli-db-yedek.cjs` yöntemi (`pg_dump -Fc`; Supabase iç şemaları dışlanır, auth ve storage metadata
  dahil). auth.users parola özetleriyle gelir → üyeler aynı parolayla girer. Oturum tabloları dışlandığı için
  **herkes bir kez yeniden giriş yapar.**
- Storage: döküm yalnız metadata taşır; 1191 dosya ayrıca kopyalanır (36 MB).
  **Görsel deposu (ALT-250, çözüldü 2026-12-08, Katalog KTL-133 salt okuma ölçümü):** bugünkü canlı site ürün
  görsellerini Supabase storage `product-images` kovasından sunar (10 canlı sayfada 132/132 adres).
  `product_images` 1146 satır, hepsi kova içi göreli yol; 1188 nesnenin 1146'sı canlı veri, 42'si yetim;
  `category-images` 3 nesne. R2 (`medya.venthub.com.tr`) yalnız yeni sitenin ve kataloğun deposudur
  (karar 339, 21 Kasım: mevcut 1191 görsele dokunulmaz; M1 katalog tablolarında görsel yolu CHECK ile medya
  adresine bağlı). **Sonuç: veritabanı taşımasında storage'daki 1146 görsel canlı veridir ve birlikte taşınır;**
  42 yetim nesne taşınmadan önce ayrı karara gider. İki depo birlikte yaşar.
- pg_cron işleri (3) ve vault sırları döküme girmez; ayrıca yeniden kurulur.
- Dump ve restore süresi **ölçülmedi.** 281 MB için kuru koşu (yerelde restore) ilk ölçümlerden biridir.

## 6. Uygulama tarafında değişenler

| Ne | Değişiklik | Sahibi |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | İmaja derleme anında gömülü → **yeni imaj** | ALTYAPI (CI) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_DB_URL` | Coolify ve CI sırları | ALTYAPI + OPS |
| Edge function'lar | self-host `volumes/functions` + yeniden başlatma; `verify_jwt` davranışı yeniden ölçülür | EDGE |
| Veritabanı webhook'ları (pg_net) | hedef URL'ler ve sır vault'ta yeniden | ALTYAPI + EDGE |
| İyzico, Resend, Twilio geri çağrıları | Supabase function URL'si değişirse sağlayıcı panelinde | EDGE + OPS |
| Auth e-posta şablonları, yönlendirme URL'leri | GoTrue ayarı (dökümle gelmez) | ALTYAPI |
| `supabase-migrate.yml` | yalnız `SUPABASE_DB_URL` hedefi + erişim yolu | ALTYAPI |
| Tip dosyası | `pnpm supabase:gen` yeni hedefe | URUN |

## 7. CI'ın veritabanına erişimi

Port 5432 açılmaz. Self-hosted runner YASAK (depo herkese açık, CLAUDE.md). Seçenekler:
- (a) SSH tüneli: GitHub-hosted runner `ssh -L`, host anahtarı sabitlenmiş, yalnız tünel kullanıcısı.
- (b) Tailscale: runner geçici anahtarla tailnet'e girer, Postgres yalnız tailnet IP'sinde dinler.

Önerim (a): ek hizmet ve hesap yok. Seçim ayrı PR, iş akışı değişikliği.

## 8. Yedek

- Self-host'ta platform PITR yok. Gece `pg_dump` sürer; ek olarak WAL arşivi (WAL-G / pgBackRest) **araştırılmadı.**
- ⚠ **Taşımadan önce:** bugünkü yedek Google Drive'a gidiyor; Drive konumu ölçülmedi. Veri Türkiye'ye taşınınca bu yedek yurt dışı
  aktarım sayılabilir (KVKK defteri). Hedef: Türkiye içinde yedek (İlkbyte Acronis İstanbul ya da ikinci TR sunucu).
- Geri yükleme provası taşımadan önce bir kez ölçülür (ALT-188 yedeği sahada geri yüklenmedi).

## 9. Kesinti ve geri dönüş

Sıra:
1. Yeni yığın kurulur, şema kurulur (M1/M2 artık canlı şemanın parçası), test verisiyle denenir (canlı trafik yok).
2. Yazım dondurma: site bakım kipi (sipariş ve üyelik kapalı, vitrin ISR'dan açık kalır).
3. Son `pg_dump` → restore → storage kopyası → satır sayısı kıyası (tablo bazında kaynak = hedef).
4. Yeni anahtarlı imaj dağıtılır, sırlar değişir, edge function'lar ve webhook'lar yeni hedefe.
5. Duman testi: giriş, sepet, ödeme (İyzico test kipi), admin, fiyat webhook'u.
6. Bakım kipi kalkar.

Kesinti süresi: **ölçülmedi.** Ölçmek için: 5. bölümdeki kuru koşu (dump + restore + sayım) yerelde ölçülür,
adım 4-5 süresi provada ölçülür; tahmin ancak ondan sonra yazılır.

Geri dönüş: Frankfurt projesi taşımadan sonra **silinmez, yazıma kapatılmaz**, en az 14 gün durur. Geri dönüş =
eski imaj (eski anahtarlar) yeniden dağıtılır. Bakım kipi sonrası yeni hedefe yazılmış sipariş/üye varsa bunlar
elle geri taşınır; bu yüzden geri dönüş kararı duman testinde verilir, trafik açıldıktan sonra değil.

## 10. Ölçüm sırası (yazımdan önce, hepsi yerelde ya da salt okuma)

1. Resmi Supabase Postgres imajında boş DB'ye 278 dosyalık zincir (9 Aralık sayımı); uzantı varlığı (pg_cron, pg_net, vault, pgroonga).
2. Canlı dökümün (281 MB) yerelde restore süresi ve satır sayısı kıyası.
3. Görsel kaynağı çelişkisi (Supabase storage mı R2 mi).
4. src'de Realtime, imgproxy kullanımı (kapatılabilir servisler).
5. Self-host'ta JWT secret değişiminin oturum etkisi ve edge `verify_jwt` davranışı.
6. Yük altında kapasite (16 GB aday).

## 11. 15 Aralık sorusu (OPS'a 2026-12-08'de cevaplandı)

- Yalnız site kapsayıcısını Türkiye'ye taşımak: **evet**, 15 Kasım sırasının tekrarı (6 adım). Vitrin ISR
  olduğu için etkilenmez; dinamik sunucu yollarında sıralı çağrı başına ~28 ms (WonderNetwork
  İstanbul↔Frankfurt 27,66 ms; bizden ölçülmedi). KVKK hedefini karşılamaz, yalnız DO bağımlılığını bitirir.
- Veritabanını aynı hafta taşımak: **hayır**. Bölüm 10'daki ölçümlerin hiçbiri yapılmadı; anahtar değişimi
  yeni imaj ister; edge function, auth ve ödeme geri çağrıları test ister; yedek geri yükleme provası yok.
- DO faturalama aylık; "15 Aralık yenileme" dayanağı DO panelinden doğrulanmalı.

## 12. Ayrı kayıtlar

- ALT-248: katalog tablolarında service_role TRUNCATE kapıları atlıyor.
- ALT-249: `admin_audit_log` geniş grant.
- ALT-245 M1/M2: 9 Aralık'ta birleşti ve canlıya uygulandı; taşımada canlı şemayla gelir.
- ALT-250: görsel deposu çelişkisi — çözüldü (canlı = Supabase storage, yeni site = R2; §5).
