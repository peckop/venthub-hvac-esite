# STS-46 — Siteden gelen talep kaydı (plan v4, 22 Aralık 2026)

> Durum: **PLAN v4, onay bekliyor** (iki plan-challenger turu işlendi; v1 teklif tablosunu genişletmekti ve OPS kararıyla düştü: siteden gelen talep TEKLİF DEĞİL, ayrı kayıttır, teklif ondan türetilir, prototip kararı 7 Kasım). Kod ve migration yazılmadı. Bu belge tek geçerli metindir; eski sürümler `git log` içinde.

**YÖNTEM:** önce plan + plan-challenger (iki tur; migration ve kişisel veri), sonra yerel dal, sonra PR; çünkü migration = prod (kural 13).

## KAYNAK / CETVEL

- Prototip (SSOT): `site/satis/templates/_kart/belge.js` (`B.talep`, `TALEP_KAYNAK/KANAL/RED`, `TALEP0`, `talepten`, `talepIsle`), `katalog.js` `talepKaydet`, `panel-talepler/PanelTalepler.dc.html`.
- Cetveller: `quote-standard.md` (§2.5 kimlik üçlüsü: **dokunulmuyor**), `edge-function-security-standard.md` (§3.1, §3.2, §3.6, §3.7, §3.12), `migration-safety-standard.md`, `rls-yetki-karari-standard.md` §1, `document-numbering-standard.md` §talep (numarasız, referans kimliğin son 8 hanesi), `form-submission-standard.md` §4/§6, `legal-compliance-standard.md` §3.4, `depoya-giremeyecek-veri-standard.md`, `email-template-standard.md`, `yeni-site-sayfa-yapim-standard.md`.
- Şartname: `sartname-TK-teklif-iste.md` (TK-1…44).
- Ölçüm tazeliği: 22 Aralık 2026; kaynak, şema tabanı (`supabase/baselines/2026-12-17_public_schema.sql`) ve migration'lar okundu. **Canlı veritabanına sorgu atılmadı.**

## ÖNCEKİ ÇALIŞMA

- Şemada talep karşılığı ölçüldü: tablo yok. `contact_messages` genel iletişim formu (kalem ve yapılandırılmış alan yok), `data_subject_requests` KVKK hakları; ikisi de yetmez. Yeni tablo gerekir.
- Kanban/git: REC-295 (atomik teklif yazımı; bu işte kullanılmıyor), STS-3 (seçim bağlamı), REC-117 (misafir akışı, KVKK ispat borcu), STS-45 (sayfa), ERP-0 `contact_messages` sınırlama migration'ı (kalıp), ERP-1a/1b (yetki ve anonimleştirme). docs/plans: `rec117-misafir-teklif-akisi-2026-09-08.md`.

## 1. Karar çerçevesi (OPS, 22 Aralık)

1. Site formu **talep kaydı** yazar. A yolu kalemli, B yolu yalnız ihtiyaç metni; ikisi geçerli.
2. `venthub_quotes` ve telefon kısıtına **dokunulmaz** (1 Eylül kararı korunur). Telefon isteğe bağlılığı talep tablosunda; "telefonla dönün" seçilirse DB kısıtıyla zorunlu.
3. "Beni arayın" aynı tabloda `tur` olarak.
4. İlk aşamada panelde salt okunur "Siteden gelen talepler" listesi (içerik tam) + satıcıya e-posta bildirimi. Talepten teklif türetme ERP ekranları entegre olunca. **Form gönderimi bu liste canlıya çıkmadan açılmaz** (STS-47).
5. Eski `quote-request-guest` ve `venthub_quotes` yazım yolu **değişmez**.

## 2. Tablo: `public.satis_talep`

| Alan | Tür / kural |
|---|---|
| `id` | uuid pk `gen_random_uuid()`; **görünen referans = id'nin son 8 hanesi** (cetvel yolu; sayaç ve `erp_sayac`'a dokunulmaz) |
| `tenant_id` | uuid not null, FK `tenants` |
| `tur` | `teklif` \| `geri-arama` |
| `kaynak` | `site` varsayılan; küme `site/eposta/telefon/whatsapp/fuar` (prototip `TALEP_KAYNAK`) |
| `durum` | `alindi` varsayılan; `teklif_hazirlaniyor/teklif_gonderildi/reddedildi/kapandi`; `red_nedeni` prototip `TALEP_RED` kümesi |
| `yol` | `a` \| `b`; `tur='teklif'` ise zorunlu |
| `ad`, `eposta`, `telefon`, `firma`, `rol` | ad zorunlu; eposta ya da telefondan en az biri; `tur='geri-arama'` ise telefon zorunlu |
| `donus_kanallari` | text[] (`eposta/telefon/whatsapp`); telefon ya da whatsapp içeriyorsa **telefon zorunlu** (CHECK) |
| `il`, `sektorler[]`, `proje_durumu`, `zaman`, `proje_adi`, `not`, `muadil`, `montaj`, `siklik` | yapılandırılmış alanlar |
| `ihtiyac`, `teknik` jsonb `{debi,basinc,ses}` | B yolunda `ihtiyac` zorunlu (CHECK) |
| `urunler` | jsonb dizi ≤50 `[{sku, adet, not, ad, cozuldu, secimBaglami?}]`; A yolunda en az 1 |
| `kvkk_aydinlatma_surumu`, `kvkk_onay_zamani` | not null; zaman uçta `now()`, istemciden okunmaz |
| `saklama_bitis` | not null; öneri 24 ay (MEVZUAT onayı; STS-48) |
| `bildirim_durumu` | `beklemede/gitti/hata` (bildirim defteri bu kolon; uç yalnız bu kolonu günceller) |
| `created_at` | timestamptz default now() |

Bu aşamada **yok:** `cari_id`, `teklif_id`, sayaç/`sira` kolonu (türetme işinin migration'ında gelir; FK `venthub_quotes`'ta kilit alacağı için bu migration'a konmadı).

**RLS ve yetki:** RLS açık. INSERT/UPDATE/DELETE için `anon` ve `authenticated`'a RESTRICTIVE `false`. SELECT: `tenant_id = (select erp_kiracim()) and (select erp_yetki_k('satis','gor'))`. `revoke all … from anon, public, authenticated; grant select … to authenticated; grant all … to service_role`. Yazım yalnız uçtan (service_role).
**OPS sorusu:** `erp_yetki_k('satis','gor')` firma rolünde `siparis/lojistik/iade` görme yetkisi olanı da kapsıyor; depo ve servis rolleri de talebin tam kişisel verisini görür. Öneri: bu aşamada kabul (tek kiracı, küçük ekip), daralt kararı satıcı rolleri tanımlanınca.

**Sınırlar (service_role RLS atladığı için DB'de):** her `text` alanına `char_length`, her dizi alanına `cardinality`, `urunler`/`teknik` için `octet_length` CHECK; küme CHECK'leri sıkı (tür, kaynak, durum, yol, kanal); il ve sektör uygulamada. En kötü kaydın boyutu testte hesaplanıp sınırın altı kanıtlanır.

**SKU çözümü** (sunucuda): `katalog_model (tenant_id, sku)` üzerinden, sku büyük harfe çevrilir; `durum='yayinda'` ise `ad` katalogdan yazılır, değilse `cozuldu=false` ve satır **düşmez**. Ürün UUID'sine gerek yok.

## 3. Uç: yeni `satis-talep-guest` (eski uca tür eklenmez)

Gerekçe: eski çağıran ve INV-MISAFIR-YAZIM-1 değişmez; geri alma yalnız yeni ucu kapatır. **Bedel:** `config.toml` bloğu (`verify_jwt=false`, §3.1 gerekçesi yazılır) bütün uçları yeniden dağıtır (`deploy-functions.yml`); PR-B önkoşulu: prod–master fark (drift) ölçümü; toplu yeniden dağıtım geri almaya yazılır.

Davranış:
- honeypot (sahte `ok`); `kvkkOnay===true` zorunlu; uçta doğrulama (istemci güvenilmez); tenant `DEFAULT_TENANT_ID` env'inden (**env yoksa 500**, kod içi sabit kopyalanmaz; Faz 2 park); tablo yoksa 503.
- Hız limiti ve idempotency: `bump_rate_limit`; anahtarlarda **e-posta/telefon ham ya da düz özet değil, sunucu sırrıyla HMAC** (sır adı PR-B önkoşulunda ölçülür, sır yoksa fail-closed 503). Damga, INSERT düşerse geri alınır (`damgayiGeriAl`).
- IP: `cf-connecting-ip → x-forwarded-for[son]`, `x-real-ip` kullanılmaz; yardımcı uç dizininde tutulur. **Çağrı yolu açık ölçüm:** istemci doğrudan Edge'e mi, site sunucusu (Coolify) üzerinden mi gidecek; sunucu üzerinden giderse Edge her ziyaretçiyi tek IP görür ve saatte 10 sınırı bütün siteyi kapatır. PR-B'den önce iki ağdan ölçülür (ALT-333 tarifi). Ölçüm eski uçtaki `x-real-ip` iddiasını da kanıtlarsa o iş için ayrı kart açılır.
- Tek INSERT. Bildirim: commit sonrası uç **yalnız satıcıya iç e-posta** gönderir (`quote-notification-webhook` yardımcıları, kiracı başına saatte 30 tavan, ayrı anahtar, Idempotency-Key, alıcı boşsa fail-closed, serbest metin kaçışlı). **İlk aşamada müşteriye e-posta GİTMEZ** (onay sonuç ekranında); böylece doğrulanmamış adrese oltalama ve Resend kotası riski açılmaz. Başarısız bildirim talebi düşürmez, `bildirim_durumu='hata'`; tekrar deneme STS-49.
- Geri arama: aynı uç, `tur='geri-arama'` (ad, telefon, KVKK); ayrı hız limiti anahtarı.
- Kişisel veri loglanmaz.

## 4. Panel listesi (STS-47, ADMIN alanı; sahibini OPS belirler)

Mevcut panele salt okunur "Siteden gelen talepler": tablo (referans, tür, ad/firma, iletişim, ürün sayısı/ihtiyaç özeti, durum, tarih), satır açılınca tam içerik, süzgeç tür+durum; türetme düğmeleri pasif. SELECT RLS yeter. **Kapı:** PR-D bu kart canlıya çıkmadan birleşmez (Kanban bağımlılığı + merge ritüeli notu).

## 5. PR dizisi, dağıtım ve geri alma

1. **PR-A migration** (**Recep onayı**): yalnız `create table satis_talep` + CHECK'ler + RLS + GRANT/REVOKE; ayrıca izin listesi (INV-ALT173-1), `anon-yazma-politika-ilani.json`, `database.types.ts` ve şema tabanı tazelemesi, geri alma dosyası (`scripts/db/geri-alma/`, tablo doluysa `raise exception`), `scripts/db/checks/satis_talep.sql` (+ `siparis-tetik-pg.yml` yol listesi). **Başka hiçbir canlı nesneye dokunmaz** (fonksiyon, sayaç, cron YOK); davranış değiştirmez, boş tablodur.
2. **PR-B Edge** (**Recep onayı**, deploy): önkoşullar (drift, sır adı, çağrı yolu ölçümü); PR-A'nın migrate koşusu yeşil olmadan birleşmez (tablo yoksa 503).
3. **STS-47 panel listesi** (ADMIN).
4. **STS-48 KVKK kapanışı:** misafir silme yolu (`anonymize_user_personal_data` auth kullanıcısına bağlı, misafiri kapsamaz), saklama imhası (pg_cron), aydınlatma sürümü tek sabit + site↔Edge bağ testi. (1)-(3) bitmeden ya da Recep'in yazılı kabulü olmadan gönderim açılmaz.
5. **PR-D site:** `misafir-talep.ts` istemcisi, `gonderimAcik` açılır, sonuç ekranı (TK-37; referans id son 8 hane, ardışık numara gösterilmez), bağ testi; STS-47 ve STS-48 canlıdayken birleşir. Başarı dalında `taslakSil()` çağrılır.
6. **STS-49:** bildirim tekrar deneme + `durum` monoton geçiş tetiği.

Geri alma tersidir: PR-D (bayrak kapanır) → Edge fonksiyonu kaldırılır → guard'lı `drop table` (yalnız boşken; doluysa önce depo dışı dışa aktarma, çünkü kişisel veri içerir ve depo herkese açık). PR-A hiçbir canlı nesneyi değiştirmediği için geri alması yalnız tablodur.

## 6. Test ve bekçiler

- **INV-SATIS-TALEP-1:** migration metni (RLS açık, üç RESTRICTIVE kapı, SELECT koşulu, REVOKE/GRANT, CHECK dalları, hiçbir canlı fonksiyon/sayaç/cron değişmez, `venthub_quotes` ve `quote-request-guest` dosyalarına dokunulmaz); Edge kaynağı (service_role yalnız burada, honeypot, hız limiti `try` içinde, KVKK, tenant env, IP sırası, UPDATE yalnız `bildirim_durumu`, müşteri e-postası yok, HMAC); örnek↔zod↔CHECK bağı (`selection_context` kalıbı). Sabotaj denemeleri: revoke silinince, RESTRICTIVE silinince, honeypot silinince, hız limiti `try` dışına alınınca bekçi kırmızı olmalı.
- R5 muafiyet tablosuna ve §3.1 listesine `satis-talep-guest` gerekçesiyle yazılır.
- Edge testleri: A kalemli, B ihtiyaç metniyle, B ihtiyaçsız red, telefon kuralı, geri arama, SKU çözülemedi (satır düşmez), honeypot, 10 dk aynı gövde 409, yazım düştü → yeniden denenebilir, tablo yok → 503, env yok → 500, sır yok → 503, eski uç değişmeden.
- Yerel gölge veritabanında `set role anon/authenticated` ile okuma/yazma reddi (CI'da `scripts/db/checks/satis_talep.sql`); `begin … rollback` ile migration ölçümü.

## 7. Açık noktalar

- OPS: satış rolü görünürlüğü (§2, geniş yetki kabulü), saklama süresi (MEVZUAT, STS-48), satıcı bildirim e-posta adresi kaynağı (kiracı ayarı).
- Ölçümler (PR-B önkoşulu): drift, sır adları (`supabase secrets list`, yalnız adlar), çağrı yolu ve IP başlık düzeni, panelde mevcut talep listesiyle çakışma (STS-47 ilk adımı).
- Dosya yükleme bu plan dışında, ayrı aşama (özel kova, tür/boyut, saklama).
