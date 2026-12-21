# STS-46 — Siteden gelen talep kaydı (plan v2, 22 Aralık 2026)

> Durum: **PLAN v2, onay bekliyor.** v1 (teklif tablosunu genişletme) OPS kararıyla düştü: siteden gelen talep TEKLİF DEĞİL, ayrı bir kayıttır; teklif ondan türetilir (prototip kararı 7 Kasım). Kod ve migration yazılmadı. Kart: STS-46. Üst iş: STS-45 (Teklif iste sayfası, gönderim kapalı).

## KAYNAK / CETVEL

- Prototip (SSOT): `site/satis/templates/_kart/belge.js` (talep kuyruğu `B.talep`, `TALEP_KAYNAK/KANAL/RED`, `TALEP0` kip ayarı, `talepten`, `talepIsle`), `katalog.js` `talepKaydet`, `panel-talepler/PanelTalepler.dc.html` (Satış › Müşteri talepleri), `teklifler-mantik.js` `talepIsle`.
- Cetveller: `quote-standard.md` (§2.5 kimlik üçlüsü: **dokunulmuyor**, §3.4), `edge-function-security-standard.md` (§3.2, §3.6, §3.8, §3.12), `migration-safety-standard.md`, `yeni-site-sayfa-yapim-standard.md`; KVKK: `data-governance` + mevcut `contact_messages` kalıbı.
- Şartname: `sartname-TK-teklif-iste.md` (TK-1…44).
- Ölçüm tazeliği: 22 Aralık 2026, kaynak ve şema tabanı (`supabase/baselines/2026-12-17_public_schema.sql`) okundu. **Canlı veritabanına sorgu atılmadı.**

## ÖNCEKİ ÇALIŞMA

- Şemada talep karşılığı ölçüldü: 22 Aralık'ta şema tabanında talep/lead/geri-arama tablosu **yok**. Yakın tablolar: `contact_messages` (genel iletişim formu: ad, e-posta, telefon, mesaj; kalemi ve yapılandırılmış alanı yok, `subject/department` yapısı), `data_subject_requests` (KVKK hakları, ilgisiz), `venthub_quotes` (teklif; dokunulmuyor). Sonuç: yeni tablo gerekir.
- Kanban/git: REC-295 (atomik teklif yazımı, bu işte kullanılmıyor), STS-3 (seçim bağlamı), REC-117 (misafir teklif akışı, KVKK ispat borcu), STS-45 (sayfa). v1 planı ve çürütme raporu bu dosyanın önceki sürümüydü (commit 451ed9378); bulguların geçerli kalanları aşağıda taşındı.

## 1. Karar çerçevesi (OPS, 22 Aralık)

1. Site formu **talep kaydı** yazar. A yolu kalemli, B yolu yalnız ihtiyaç metni; ikisi geçerli.
2. `venthub_quotes` ve oradaki telefon kısıtına **dokunulmaz** (1 Eylül kararı korunur). Telefon isteğe bağlılığı talep tablosunda kalır; "telefonla dönün" seçilirse DB kısıtıyla zorunlu.
3. "Beni arayın" aynı tabloda `tur` olarak.
4. İlk aşamada panelde salt okunur "Siteden gelen talepler" listesi (içerik tam) + satıcıya e-posta bildirimi. Talepten teklif türetme ERP ekranları entegre olunca gelir. **Form gönderimi bu liste görünmeden açılmaz.**
5. Mevcut `quote-request-guest` ucu ve davranışı DEĞİŞMEZ.

## 2. Tablo: `public.satis_talep` (prototip `vh-talepler` kaydının karşılığı)

| Alan | Tür / kural | Prototipteki karşılığı |
|---|---|---|
| `id` | uuid pk, `gen_random_uuid()` | — |
| `sira` | bigint identity (görünen no: T-000123) | `no` |
| `tenant_id` | uuid not null, FK `tenants` | tenant kapsamı (kural 12) |
| `tur` | `teklif` \| `geri-arama` | (yeni: "beni arayın") |
| `kaynak` | `site` varsayılan; `site/eposta/telefon/whatsapp/fuar` kümesi | `TALEP_KAYNAK` |
| `durum` | `alindi` varsayılan; `teklif_hazirlaniyor/teklif_gonderildi/reddedildi/kapandi`; `red_nedeni` (`TALEP_RED` kümesi) | `durum` |
| `yol` | `a` \| `b`; `tur='teklif'` ise zorunlu | form yolu |
| `ad`, `eposta`, `telefon`, `firma`, `rol` | ad zorunlu; en az biri: eposta ya da telefon; geri-aramada telefon zorunlu | `iletisim` |
| `donus_kanallari` | text[] (`eposta/telefon/whatsapp`); telefon veya whatsapp içeriyorsa **telefon zorunlu** (CHECK) | cevap kanalı |
| `il`, `sektorler[]`, `proje_durumu`, `zaman`, `proje_adi`, `not`, `muadil`, `montaj`, `siklik` | küme CHECK'leri gevşek (liste uygulamada) | form alanları |
| `ihtiyac`, `teknik` jsonb `{debi,basinc,ses}` | B yolunda ihtiyaç metni zorunlu (CHECK) | — |
| `urunler` | jsonb dizi ≤50 `[{sku, adet, not, ad, cozuldu, secimBaglami?}]`; A yolunda en az 1 | `urunler` |
| `kvkk_aydinlatma_surumu`, `kvkk_onay_zamani` | not null; zaman `now()` ile uçta yazılır, istemciden okunmaz | KVKK ispat borcu kapanır |
| `saklama_bitis` | timestamptz not null; öneri varsayılan 24 ay (MEVZUAT onayı gerekir) | — |
| `bildirim_durumu` | `beklemede/gitti/hata` | satıcı bildirimi izi |
| `cari_id`, `teklif_id` | nullable; ileride türetme ve cari eşleme; `teklif_id` FK `venthub_quotes` | `cari`, `belge` |
| `created_at` | timestamptz default now() | `tarih` |

- **RLS** (`contact_messages` kalıbı): RLS açık; `anon` ve `authenticated` için INSERT/UPDATE/DELETE RESTRICTIVE `false`; SELECT yalnız kiracı yöneticisine (`tenant_id = jwt_tenant_id()` + yönetici rolü); yazım yalnız `service_role` (uç). Anonim okuyamaz.
- SKU çözümü sunucuda **`katalog_model (tenant_id, sku)`** üzerinden (yeni sitenin kaynağı; ürün UUID'sine gerek kalmaz, v1'in SKU→UUID sorunu düşer): sku büyük harfe çevrilir, `durum='yayinda'` ise `ad` katalogdan yazılır, değilse `cozuldu=false` ve satır **düşmez**.
- Boyut: `urunler` ve `teknik` için CHECK nesne/dizi + `octet_length` sınırı; alan başına uzunluk sınırları Edge ve zod'da; en kötü kaydın boyutu testte hesaplanıp sınırın altı kanıtlanır.

## 3. Uç davranışı

**Önerim: yeni, ayrı Edge Function `satis-talep-guest`** (eski `quote-request-guest`'e tür eklemek yerine).

| Ölçüt | Ayrı uç | Eski uca tür ekleme |
|---|---|---|
| Eski çağıranlar | hiç etkilenmez | aynı dosyada iki yol, §3.12 "paylaşılan girdiye dokunan değişiklik" riski |
| Bekçiler | INV-MISAFIR-YAZIM-1 aynen yeşil kalır | K1/K6 kırılır, taşınması gerekir |
| Geri alma | ucu kaldırmak yeter | eski ucu da etkiler |
| Kod tekrarı | ortak yardımcılar `_shared`'dan (cors, hız limiti, kodlama/kaçış) | yok |

Davranış: honeypot (sahte `ok` döner), `verify_jwt=false` (anonim çağıran; §3.1 gerekçesi yazılır), IP + e-posta/telefon hız limiti (`bump_rate_limit`), idempotency (imza = e-posta|telefon + yol + ürün listesi + ihtiyaç özeti, 10 dk, 409), alan doğrulaması uçta (istemci güvenilmez), `kvkkOnay===true` zorunlu, KVKK sürümü ve zamanı yazılır, tenant doğrulanmış kaynaktan (kural 12; `quote-request-guest` ile aynı çözüm), kişisel veri loglanmaz. Yazım tek INSERT (tek satır, atomiklik sorunu yok).

**Bildirim:** uç commit'ten sonra satıcıya iç e-posta gönderir (iç adres kiracı ayarından). Başarısızlık talebi düşürmez; `bildirim_durumu='hata'` kalır (tekrar deneme ayrı iş). Müşteriye onay e-postası **sabit şablon**, serbest metin (firma, not, ihtiyaç) müşteri e-postasına GİRMEZ (09 Eylül açık e-posta rölesi dersi); iç bildirimde kaçışlı.

**Geri arama:** aynı uç, `tur='geri-arama'` (ad, telefon, KVKK); ayrı hız limiti anahtarı.

## 4. Panel listesi (ADMIN alanı; kart sahibini OPS belirler)

- Mevcut panele salt okunur "Siteden gelen talepler": tablo (sıra no, tür, ad/firma, iletişim, ürün sayısı/ihtiyaç özeti, durum, tarih) + satır açılınca **tam içerik** (bütün form alanları, ürün satırları, ihtiyaç metni, KVKK sürümü/zamanı). Süzgeç: tür, durum. RLS select politikası yeter; yeni uç gerekmez.
- Prototipte karşılığı `PanelTalepler` (Satış › Müşteri talepleri); ilk aşamada yalnız liste, türetme düğmeleri YOK (pasif).
- Kapı: PR-D (site gönderimi açılır) bu liste canlıya çıkmadan birleşmez.

## 5. Dağıtım sırası ve geri alma

1. PR-A migration `satis_talep` (**Recep onayı**; boş tablo, davranış değiştirmez).
2. PR-B Edge `satis-talep-guest` + bekçi (**Recep onayı**, deploy).
3. PR-C panel listesi (ADMIN kartı).
4. PR-D site: `misafir-talep.ts` istemcisi, `gonderimAcik` açılır, sonuç ekranı (TK-37), bağ testi.

Geri alma tersidir: PR-D (bayrak kapanır) → Edge fonksiyonu kaldırılır → `drop table public.satis_talep` (yalnız boşken; doluysa önce dışa aktarma, çünkü kişisel veri içerir). Hiçbir adım `venthub_quotes`'a dokunmaz.

## 6. Test ve bekçiler

- Yeni **INV-SATIS-TALEP-1**: migration metni (RLS açık, RESTRICTIVE yazma kapıları, SELECT yalnız yönetici, telefon/ihtiyaç/KVKK CHECK dalları, `quote-request-guest`'e dokunmama), Edge kaynağı (service_role yalnız burada, honeypot, hız limiti, KVKK, tenant kaynağı, müşteri e-postasında serbest metin yok), örnek↔zod↔CHECK üçlü bağı (`selection_context` kalıbı).
- Edge testleri: A kalemli, B ihtiyaç metniyle, B ihtiyaçsız red, telefon kuralı, geri arama, SKU çözülemedi (satır düşmez), honeypot, 10 dk aynı gövde 409, eski uç değişmeden.
- Yerel gölge veritabanında `set role anon/authenticated` ile okuma/yazma reddi; `begin … rollback` ile migration ölçümü (prod'a yazım yok).

## 7. Açık noktalar (OPS/Recep)

- Saklama süresi (24 ay önerisi; MEVZUAT).
- Satıcı bildirim e-posta adresi kaynağı (kiracı ayarı mı).
- `kaynak/durum/red_nedeni` kümelerinin prototiple birebir mi yoksa ilk aşamada daha dar mı alınacağı (öneri: prototip kümeleri aynen).
- Dosya yükleme bu plan dışında, ayrı aşama (özel kova, tür/boyut, saklama).

## 8. Çürütme 1 sonrası revizyon (v3) — bu bölüm §2–§5'in ilgili satırlarının yerine geçer

YÖNTEM: önce plan + plan-challenger (iki tur zorunlu: migration ve kişisel veri), sonra yerel dal; çünkü migration = prod. Ek cetveller: `document-numbering-standard.md` (§ kiracı sayacı), `rls-yetki-karari-standard.md` §1, `form-submission-standard.md` §4/§6, `legal-compliance-standard.md` §3.4, `depoya-giremeyecek-veri-standard.md`, `email-template-standard.md`.

| # | Bulgu | Düzeltme |
|---|---|---|
| D1 | `config.toml` bloğu (`verify_jwt=false`) bütün uçları yeniden dağıtır; "ayrı uç eski çağıranı etkilemez, geri alma ucu kaldırmaktır" yanlış. | PR-B önkoşulu: prod–master fark ölçümü (drift) yapılır; toplu yeniden dağıtım plana ve geri almaya yazılır. Uç, PR-A'nın `supabase-migrate` koşusu yeşil olmadan birleşmez; tablo yoksa 503. |
| D2 | `contact_messages` kalıbı yanlış tarif edilmişti: RESTRICTIVE yalnız INSERT/DELETE'te; yönetici koşulu `user_profiles.role` alt sorgusu; yeni ERP tabloları `erp_kiracim()` + `erp_yetki_k('satis','gor')` kullanıyor. | SELECT: `tenant_id = (select erp_kiracim()) and (select erp_yetki_k('satis','gor'))`. INSERT/UPDATE/DELETE: RESTRICTIVE `false` (üçü de). **OPS sorusu:** satış rolü listeyi görsün mü (öneri: evet, bildirim satıcıya gidiyor). |
| D3 | GRANT/REVOKE yok; varsayılan yetkiler anon'a ALL verir. | `revoke all on public.satis_talep from anon, public, authenticated; grant select … to authenticated; grant all … to service_role`. Aynı PR'a: restrictive izin listesi (INV-ALT173-1), `docs/anon-yazma-politika-ilani.json`, `database.types.ts` ve şema tabanı tazelemesi (INV-TIP-DRIFT-1, INV-TABAN-TAZE-1). |
| D4 | `sira` global identity: kiracılar arası hacim sızıntısı; cetvel yasaklıyor. `teklif_id` FK `venthub_quotes`'ta kilit alır ve "dokunulmaz" ile çelişir; iki kolonu hiçbir PR yazmıyor. | `cari_id`, `teklif_id` ve `sira` ÇIKAR. Görünen numara kiracı sayacından: `erp_sayac_tur_ck`'ye `talep` türü eklenir (aynı migration, `erp_sayac_al` kullanılır). Teklife türetme ve cari eşleme kolonları o işin migration'ında gelir (kart açılır). |
| D5 | Metin alanlarında DB sınırı yok; yalnız Edge. | Her `text` alanına `char_length`, her dizi alanına `cardinality` CHECK (ERP-0 `contact_messages_uzunluk_ck` kalıbı); küme CHECK'leri (kaynak, durum, tür, yol) sıkı, serbest listeler (il, sektör) uygulamada. |
| D6 | Dağıtım sırasını zorlayan kapı yok; geri alma migration'ı da prod'a otomatik iner; dışa aktarma kişisel veri. | Geri alma dosyası `scripts/db/geri-alma/` altında önceden yazılır, tablo doluysa `raise exception` (guard). Dışa aktarma depoya girmez (depo dışı, `depoya-giremeyecek-veri-standard.md`). |
| D7 | İç bildirim yolu mevcut kapıları taşımıyor (kiracı başına saatte 30 tavan, Resend Idempotency-Key + gönderim defteri, alıcı boşsa fail-closed). Müşteri e-postası doğrulanmamış adrese gider. | Bildirim `quote-notification-webhook` kalıbıyla (aynı yardımcılar, aynı tavan). Müşteri onay e-postası sabit şablon, `ad` dahil hiçbir serbest metin girmez. Tekrar deneme için numaralı kart açılır (kart: STS-47, bu planla birlikte). |
| D8 | İdempotency deposu ve damga geri alma yok; telefon özeti kaba kuvvetle geri çıkarılabilir. | `bump_rate_limit` ile damga; INSERT düşerse `damgayiGeriAl` (test kolu: "yazım düştü → yeniden denenebilir"). Anahtarda telefon/e-posta ham değil, sunucu sırrıyla HMAC. |
| D9 | IP sırası `x-real-ip` içeriyor (istemci yazabilir). | IP: `cf-connecting-ip → x-forwarded-for[son]`; yardımcı uç dizininde tutulur (`_shared` değişimi toplu yeniden dağıtım tetikler). |
| D10 | KVKK: imha işi yok; `anonymize_user_personal_data`'ya bağlı değil; teklife dönen kayıt VUK 10 yıl ile çakışır; aydınlatma sürümü kaynağı belirsiz. | `pg_cron` imha işi bu kapsamda (emsal `rate_limits_temizle`) ya da numaralı kart; `satis_talep` anonimleştirme fonksiyonuna eklenir; teklife dönmüş satır silinmez, anonimleştirilir; aydınlatma sürümü tek kaynaktan (sitenin gösterdiği metin sürümü), istemci göndermez. |
| D11 | Tenant "doğrulanmış kaynak" ifadesi gerçeği yansıtmıyor. | Cümle: "env'den gelen varsayılan kiracı (Faz 2 PARK'ta); env yoksa uç 500, kod içi sabit kopyalanmaz." |
| D12 | Davranış testi yalnız yerelde; CI listesinde yok; R5 bekçisi misafir uçları görmüyor. | `scripts/db/checks/satis_talep.sql` + `siparis-tetik-pg.yml` yol listesi; INV-SATIS-TALEP-1'e grant kolu ve sabotaj denemeleri (revoke silinince, RESTRICTIVE silinince, honeypot silinince, hız limiti `try` dışına alınınca kırmızı); `satis-talep-guest` gerekçesiyle R5 muafiyet tablosuna ve §3.1 listesine yazılır. |
| D13 | `durum` geçiş tetiği yok. | Bugün tek yazıcı INSERT, liste salt okunur; UPDATE açılınca monoton tetik şart: numaralı kayıt (STS-47 ile birlikte). |
