# Edge Function Güvenlik Cetveli (Edge Function Security Standard) — v1.0

> **SSOT.** `supabase/functions/**` altındaki her Deno fonksiyonunun **kimlik doğrulama, yetkilendirme,
> CORS ve deploy** duruşunu sabitler. Fonksiyon *ne yaptığı* burada değil — bu cetvel **kime cevap
> verdiğini** ve **neyi kanıtlaması gerektiğini** tanımlar.
> **Kapsam:** `supabase/functions/**` + `supabase/config.toml` + `.github/workflows/deploy-functions.yml`.
> Sınır: DB tarafı yetki → RLS/`supabase-security` · şema yıkımı → `migration-safety-standard.md`.
> v1.0 · 2026-08-14 — 26 fonksiyonun uçtan uca denetimi ve **4 canlı anonim açığın** kapatılması sonrası ilk sürüm.

---

## 1. Niçin: 26 fonksiyon, 26 farklı güvenlik duruşu

`docs/standards/` altında 19 cetvel vardı; **edge katmanı için hiçbiri yoktu.** Sonuç: her fonksiyon
kendi güvenlik modelini icat etti. 2026-08-14 ölçümü:

| Bulgu | Ölçülen |
|---|---|
| **Canlı anonim açık** (`verify_jwt=false` + gövdede sıfır kontrol) | **4** |
| **Yatay yetki açığı** (`verify_jwt=true` ama rol kontrolü yok) | **2** |
| **`auth.getUser()` argümansız** (edge'de daima 401) | **16** |
| **Elle yazılmış, `Access-Control-Allow-Origin`'i olmayan CORS objesi** | **9** |
| **Yanıltıcı per-fonksiyon `supabase.toml`** (CLI okumaz, no-op) | **6** |
| **`config.toml` ↔ prod çelişkisi** | **3** |
| **Prod'da donmuş sürüm** (CI yalnız 7/26 deploy ediyordu) | **19** |

Dört canlı açığın somut hâli — hepsi kimliksiz `curl` ile erişilebilirdi:

- `admin-order-inspect` v17 → `service_role` ile **tam sipariş satırı** (ad, e-posta, telefon, adres) döndürüyordu.
- `admin-iyzico-reconcile` v20 → bekleyen siparişleri sayıyor **ve ödeme callback'i tetikliyordu** (YAZMA).
- `refund-order-mock` v8 → imzasız `atob(jwt.split('.')[1])` ile **sahte `sub` kabul** → iade + stok iadesi.
- `stock-alert` v13 → toplu **e-posta/SMS** tetiklenebiliyordu.

Sorun tek tek fonksiyonların "dikkatsizliği" değil; **hangi çağıranın hangi kanıtı sunması gerektiği
hiçbir yerde yazılı değildi.** Bu cetvel onu yazar.

---

## 2. Çağıran sınıfları — her kuralın çıkış noktası

Bir fonksiyonun güvenlik duruşu, **kimin çağırdığından** türetilir. Dört sınıf vardır, başka yoktur:

| # | Çağıran | Taşıdığı kanıt | `verify_jwt` | Gövdede zorunlu |
|---|---|---|---|---|
| **a** | Tarayıcı + oturumlu kullanıcı | Kullanıcı JWT'si (`Authorization: Bearer <user jwt>`) | **true** | `getUser(jwt)` + **rol/sahiplik** kontrolü |
| **b** | Sunucu→sunucu (bizim altyapımız) | `Authorization: Bearer <service_role>` | **true** | Anahtarın service_role olduğunun doğrulanması |
| **c** | Harici sistem (ödeme/kargo/iade) | JWT **gönderemez** → HMAC imzası + timestamp | **false** (meşru) | **HMAC + replay guard, fail-closed** |
| **d** | `pg_cron` (DB içi zamanlayıcı) | Hiçbir auth header'ı yok | **false** (meşru) | Yan etkisi idempotent + dışa veri sızdırmaz |

**Fonksiyonun dosya başında, `Deno.serve`'den önce hangi sınıfa ait olduğu yorumla yazılır.**
Sınıfı yazılmamış yeni fonksiyon review'da reddedilir — çünkü sınıf belirlenmeden §3–§6 uygulanamaz.

**Kanonik biçim** (E11/R10 bunu birebir dayatıyor — serbest metin KABUL EDİLMEZ):

```ts
// Çağıran sınıfı: (a) oturumlu admin tarayıcısı — getUser(jwt) + rol kapısı
```

Kural: satır dosyanın **ilk 15 satırı içinde** ve `serve(`/`Deno.serve(` çağrısından **önce** olmalı;
parantez içi tam olarak `a`, `b`, `c` veya `d`. Ardından serbest açıklama gelebilir.
Bugün **26/26 fonksiyonda beyan YOK** — hepsi R10 baseline'ında borç olarak duruyor; yeni fonksiyon
beyansız eklenemez.

---

## 3. Değişmezler (İHLAL ETME)

### 3.1 `verify_jwt` varsayılanı **true** — false yalnız "çağıran JWT gönderemiyorsa"

**KURAL.** Yeni her fonksiyon `verify_jwt = true` ile başlar. `false` yalnız çağıran sınıfı **(c)** veya
**(d)** ise, yani çağıranın teknik olarak JWT üretme imkânı yoksa meşrudur. "Kolay olsun", "test
edemedim", "storefront'tan auth'suz çağrılıyor" gerekçeleri **geçersizdir**.

**Bugün meşru olan tam liste** (bunun dışına çıkmak PR'da gerekçe ister):

| Fonksiyon | Sınıf | Meşruiyet |
|---|---|---|
| `iyzico-callback` | c | Ödeme sağlayıcısı çağırıyor, JWT gönderemez |
| `returns-webhook` | c | Harici kargo/iade sistemi — gövdede HMAC + 5dk replay guard **var** |
| `shipping-webhook`, `shipping-status` | c | Harici kargo sistemi |
| `tcmb-rates-sync` | d | `pg_cron` çağırıyor, hiç auth header'ı yok |
| `satis-talep-guest` | c (kimliksiz ziyaretçi) | Siteden "Teklif iste" / "Beni arayın" formu üyeliksiz çağırır, JWT üretemez (STS-46 PR-B, 2026-12-22). Kimliğin yerini kapılar alır: honeypot, KVKK onayı, uçta alan doğrulaması, HMAC anahtarlı hız limiti, mükerrer damgası; yalnız `satis_talep`'e tek INSERT. Bekçi: `INV-SATIS-TALEP-2` (`sts46-satis-talep-uc.test.ts`). IP varsayımı DOĞRULANMADI (çağrı yolu ölçülecek). |

**NEDEN.** `admin-order-inspect`, `admin-iyzico-reconcile`, `refund-order-mock`, `stock-alert` —
dördü de sınıf (a) çağıranı olan uçlardı ama `verify_jwt=false` ile prod'da duruyordu. Gövdede de
kontrol olmadığı için **kimliksiz istek doğrudan `service_role` verisine ulaştı.**

❌ **İHLAL** — sınıf (a) ucunda:
```toml
[functions."admin-order-inspect"]
verify_jwt = false          # "admin paneli kendi kontrol ediyor"
```
✅ **DOĞRU**:
```toml
[functions."admin-order-inspect"]
verify_jwt = true           # sınıf (a) — oturumlu admin tarayıcısı
```

### 3.2 Gövde yetkisi **ZORUNLU** — kimlik ≠ yetki

**KURAL.** `verify_jwt = true` bir yetkilendirme değildir. Admin/ayrıcalıklı her uçta gövde içinde
**rol kontrolü** (veya — yalnız OKUMA/kendi kaydını güncelleme uçlarında — kaynak sahipliği
kontrolü) yapılır ve başarısızlıkta **403** dönülür.

> ⚠️ **Sahiplik alternatifi PARA/STOK hareketinde GEÇERSİZDİR — bkz. §3.10-G.** Bu parantez
> 2026-08-17'ye kadar sınırsızdı ve gerçek bir açık doğurdu: `iyzico-refund` kapısı
> `isAdmin || isOwner` yazıldı (T053-VH, #558) ve cetvele **uygundu** — müşteri kendi JWT'siyle
> tam iade + stok geri-yazımı tetikleyebiliyordu (T071-B1). Kuralın kendisi izin verdiği için
> hiçbir kapı itiraz etmedi; delik koddan önce METİNDEYDİ.

**NEDEN.** `admin-orders-latest` ve `admin-update-shipping` `verify_jwt=true` idi ama gövdede rol
kontrolü yoktu: **oturum açmış herhangi bir müşteri** tüm siparişleri sayfalayabiliyor, hatta herhangi
bir siparişin kargo bilgisini **yazabiliyordu**. `verify_jwt=true` yalnız "geçerli BİR JWT var" der,
"bu kişi YETKİLİ" demez.

❌ **İHLAL**:
```ts
const { data: userRes } = await supabaseUser.auth.getUser(jwt)
if (!userRes?.user) return json({ error: 'unauthorized' }, 401)
// ...ve doğrudan service_role ile TÜM siparişler
```
✅ **DOĞRU** (kanonik desen — `admin-order-inspect` düzeltilmiş hâli):
```ts
const { data: userRes, error: userErr } = await supabaseUser.auth.getUser(jwt)
if (userErr || !userRes?.user) return json({ error: 'unauthorized' }, 401)

const { data: profile, error: profErr } = await supabaseAdmin
  .from('user_profiles').select('role').eq('id', userRes.user.id).maybeSingle()
const userRole = profile?.role as string | undefined
if (profErr || !userRole || !['admin', 'super_admin'].includes(userRole)) {
  return json({ error: 'forbidden' }, 403)
}
```
> ⚠️ **Rol literali DB sözlüğünden gelir.** Bu örnek 2026-08-17'ye kadar `'superadmin'` yazıyordu
> ve **hata buradan yayıldı**: 15 edge fonksiyonu örneği kopyaladı, R8 bekçisi de aynı ölü yazımı
> arıyordu — yani hem kaynak hem kapı yanlışı öğretiyordu. Canlı `user_profiles_role_check` yalnız
> `{super_admin, admin, moderator, warehouse, sales, viewer, user}` kabul eder; `superadmin` bir
> satıra yazılamaz bile, dolayısıyla o dal hiç eşleşmez ve **en yetkili kullanıcı 403 alır**
> (M4). Sözlük dışına çıkmayı artık `INV-EDGE-ROLE-1` imkânsız kılıyor.
- Rol okuması **`supabaseAdmin` (service_role)** ile yapılır — kullanıcı client'ı RLS altında kendi
  profilini görmeyebilir; ama **okunan `id` daima doğrulanmış JWT'den gelir**, istekten değil.
- İstek gövdesinden gelen `user_id` / `role` / `is_admin` alanları **asla** yetki kaynağı olamaz.

> **Sunucu→sunucu (sınıf b) çağıranın kanıtı: sabit-zamanlı ANAHTAR EŞİTLİĞİ — ve bu bir
> eksiklik değil, ölçülmüş bir zorunluluk (T061-VH, 2026-08-17).** "String eşitliği yerine
> kapı-doğrulamalı `role` claim'i okuyalım" fikri makul görünür ama bugün **uygulanamaz**:
> proje yeni API anahtar ailesine geçti (`sb_publishable_…` / `sb_secret_…`) ve bu anahtarlar
> **JWT değil, opak dizelerdir** — içinde okunacak bir `role` claim'i yoktur. Dolayısıyla
> doğru mekanizma eşitliktir; kusur eşitliğin kendisi değil, **erken-çıkışlı** (`===`) ve
> **her uca kopyalanmış** olmasıdır. Kanonik yol: `_shared/caller.ts::resolveCaller`
> (sabit-zamanlı karşılaştırma + tek sorguda rol/tenant + hata sınıflarının ayrımı).
> Anahtar ailesi tekrar JWT'ye dönerse bu not yeniden ölçülmeli.

### 3.3 `getUser(jwt)` — argümansız çağrı **YASAK**

**KURAL.** `auth.getUser()` daima **token açıkça geçirilerek** çağrılır: `auth.getUser(jwt)`.

**NEDEN.** supabase-js v2'de argümansız `getUser()` önce **oturum deposuna** bakar. Edge runtime'da
oturum deposu **yoktur** → `Auth session missing` → istek 401 alır. Global `Authorization` başlığı bu
yolda kullanılmaz. 16 fonksiyonda bu hata vardı; `order-validate`'de sonucu şuydu: **oturum açmış
kullanıcının checkout doğrulaması prod'da 401 alıyordu** — yani hata sadece güvenlik değil, işlevsel.

❌ **İHLAL**:
```ts
const supabaseUser = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } })
const { data } = await supabaseUser.auth.getUser()      // edge'de DAİMA "Auth session missing"
```
✅ **DOĞRU**:
```ts
const authHeader = req.headers.get('Authorization')
if (!authHeader) return json({ error: 'unauthenticated' }, 401)
const jwt = authHeader.replace(/^Bearer\s+/i, '')
const { data, error } = await supabaseUser.auth.getUser(jwt)
```

**Ek yasak:** JWT'yi **elle çözmek**. `atob(jwt.split('.')[1])` imzayı doğrulamaz — `refund-order-mock`
bu yolla **sahte `sub`** kabul ediyor, iade + stok iadesi yapıyordu. Token doğrulaması yalnız
`auth.getUser(jwt)` ile yapılır.

### 3.4 CORS tek kaynak — elle `cors` objesi **YASAK**

**KURAL.** CORS başlıkları yalnız `_shared/cors.ts` → `getCorsHeaders(req)` ile üretilir.
`OPTIONS` isteği bu başlıklarla 200 döner. Hata cevapları dâhil **her** `Response` bu başlıkları taşır.

**NEDEN.** Bir codemod 9 fonksiyonda `getCorsHeaders` import'unu bırakıp **çağrıyı sildi** ve yerine
elle yazılmış, içinde `Access-Control-Allow-Origin` **bulunmayan** bir obje koydu. Tarayıcıdan çağrılan
her fonksiyon bu hâliyle tamamen kırıktı — ve hiçbir statik kapı bunu görmedi.

❌ **İHLAL**:
```ts
import { getCorsHeaders } from '../_shared/cors.ts'   // import var, çağrı yok
const cors = { 'Access-Control-Allow-Headers': 'authorization, content-type' }  // ACAO YOK
```
✅ **DOĞRU**:
```ts
import { getCorsHeaders } from '../_shared/cors.ts'
Deno.serve(async (req: Request) => {
  const cors = getCorsHeaders(req)
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: cors })
  ...
})
```

### 3.5 Webhook kuralı — HMAC + replay guard, **fail-CLOSED**

**KURAL.** Sınıf (c) fonksiyonlarında `verify_jwt=false` olduğu için **tek kimlik kanıtı gövdededir**:
1. **HMAC-SHA256** imza doğrulaması (`x-signature`, sabit-zamanlı karşılaştırma). İmzalanan metin
   yalnız ham gövde DEĞİLDİR: `<x-timestamp>.<x-event-id>.<ham gövde>` (2026-11-05, #2266, ALT-138).
   Zaman ve olay kimliği imzaya girer; saldırgan geçerli bir gövdeyi yeni zaman ya da yeni olay
   kimliğiyle tekrar gönderemez. İki alan nokta içeremez (bölünme tek olsun); biri boşsa imza geçersizdir.
   Tek uygulama: `supabase/functions/_shared/sabit_zaman.ts::webhookImzaGecerli`; uçta elle HMAC yazılmaz.
2. **Zorunlu** timestamp header'ı + dar pencere (≤5 dk) replay guard,
3. Sır **yoksa** veya imza **yoksa** → **401**. Fonksiyon açılmaz.

**NEDEN.** Sırrın tanımsız olduğu durumda isteği geçiren "değer yoksa uyar-geç" geçiş modu,
`verify_jwt=false` ile birleştiğinde ucu **tam anonim** yapar — bugün kapattığımız 4 açığın mekanik
eşdeğeri. Bu bilinçli bir yasaktır: **yeni bir güvenlik kapısına asla "geçiş modu" konmaz.**

❌ **İHLAL**:
```ts
const secret = Deno.env.get('RETURNS_WEBHOOK_SECRET') || ''
if (!secret) { console.warn('secret yok, atlanıyor'); /* devam */ }   // fail-OPEN
```
✅ **DOĞRU** (`returns-webhook` deseni):
```ts
import { webhookImzaGecerli } from '../_shared/sabit_zaman.ts'

const secret  = Deno.env.get('RETURNS_WEBHOOK_SECRET') || ''
const sign    = req.headers.get('x-signature') || ''
const ts      = (req.headers.get('x-timestamp') || req.headers.get('x-event-time') || '').trim()
const eventId = (req.headers.get('x-id') || req.headers.get('x-event-id') || '').trim()
// İmzalanan metin: `${ts}.${eventId}.${raw}`; zaman ya da olay kimliği boşsa false (fail-closed)
let ok = false
if (secret && sign) ok = await webhookImzaGecerli(secret, ts, eventId, raw, sign)
if (!ok) return json({ error: 'Unauthorized' }, { status: 401 })
if (!ts) return json({ error: 'Missing timestamp header' }, { status: 401 })
if (Math.abs(Date.now() - Date.parse(ts)) > 5 * 60_000) {
  return json({ error: 'Stale or invalid timestamp' }, { status: 401 })
}
```

**Uygulanma durumu (2026-08-15, T025-VH).** `shipping-webhook` aylarca *"başlık varsa uygula"*
ile duruyordu — yani başlığı göndermeyen çağıran için replay guard hiç çalışmıyordu (**fail-OPEN**),
kardeşi `returns-webhook` ise başlığı zaten zorunlu tutuyordu. Asimetri kapatıldı, ikisi de zorunlu.
Kapıyı sıkı kurmanın en ucuz anı buydu: entegre bir kargo sağlayıcısı henüz **yok**, kıracak canlı
çağıran da yok. → **Sağlayıcı bağlanırken `x-timestamp` (veya `x-event-time`) göndermesi
ENTEGRASYON ÖN KOŞULUDUR**; bu, sağlayıcıya iletilecek teknik gerekliliktir, sonradan gevşetilecek
bir kural değil.

Kilit: `tests/e2e/adversarial.test.ts` test 7 — *geçerli imzalı ama timestamp'siz* istek 401 almalı.
Mevcut 5 ve 6 numaralı testler bu hâli **göremiyordu** (5'te imza hiç yok, 6'da timestamp var ama
bayat), fail-open ay boyunca yeşil kaldı. Kilit bilerek-bozularak kanıtlandı: guard geri alınınca
test 7 FAIL etti.

**Adlandırılmış istisna — `SHIPPING_WEBHOOK_TOKEN` (legacy): KALDIRILDI (ALT-166, 2026-11-07).**
`shipping-webhook` (`SHIPPING_WEBHOOK_TOKEN`) ve `returns-webhook` (`RETURNS_WEBHOOK_TOKEN`), HMAC'e ek
olarak statik bir `x-webhook-token` yolu kabul ediyordu. İstisna kaldırıldı: **iki uç da yalnız HMAC ile
kimlik doğrular** (`webhookImzaGecerli`: zaman + olay kimliği + ham gövde birlikte imzalı, §3.5).
Token yolu HMAC'ten zayıftı: sır dönmez, zamanı ve olay kimliğini imzalamaz; token sızarsa saldırgan taze
zaman ve yeni olay kimliğiyle sınırsız sahte durum yazabilirdi.

**Gerekçe (ölçüm, ALT-166, 2026-11-07).** Canlıda `RETURNS_WEBHOOK_TOKEN` tanımlı değildi;
`SHIPPING_WEBHOOK_TOKEN` tanımlıydı ama son 30 günde iki fonksiyona gelen 3 çağrının üçü de 401 aldı.
Token yoluyla başarılı çağrı yoktu, yani kaldırmak kıracak bir canlı çağıran yok.

**Sonuç.** Canlıdaki `SHIPPING_WEBHOOK_TOKEN` sırrı artık hiçbir kod tarafından okunmuyor; silinmesi ayrı
bir canlı işlemdir (OPS), kod değişikliğinin parçası değildir. Kilitler: `webhook-imza-kapsami.test.ts`
("TOKEN YOLU KALDIRILDI" kolu: ortamda token TANIMLI olsa bile yalnız `x-webhook-token` + taze zaman +
olay kimliği gönderen istek 401 alır ve DB'ye yazılmaz; ayrıca iki kaynakta `*_WEBHOOK_TOKEN` okuması
bulunmadığını statik doğrular) ve `tests/e2e/webhooks.test.ts` test 7 (doğru token bile 401).

### 3.6 `service_role` kuralı

**KURAL.**
- `service_role` anahtarı **istemciye asla** dönmez (cevap gövdesinde, hata mesajında, log'da).
- `service_role` client'ı **kimliği doğrulanmamış bir isteğe cevap üretmekte asla** kullanılmaz.
- Sıra sabittir: **önce kimlik (§3.3) → sonra yetki (§3.2) → ancak sonra `supabaseAdmin`.**

**NEDEN.** `admin-order-inspect` kimlik kontrolünden **önce** `service_role` ile RPC çağırıyordu;
tam sipariş satırı (ad/e-posta/telefon/adres) anonim isteğe döndü. RLS'in bütün koruması `service_role`
ile atlanır — bu yüzden o client'a geçiş noktası, fonksiyonun **güvenlik kapısının çıkışı** olmalıdır.

❌ **İHLAL**: `const admin = createClient(url, serviceRoleKey)` → hemen sorgu → sonuç dön.
✅ **DOĞRU**: 401/403 kapıları geçildikten sonra `supabaseAdmin` kullanılır; hata cevaplarında
anahtar veya ham `resp.text()` içeriği sızdırılmaz.

### 3.7 `config.toml` **tek kaynaktır**

**KURAL.**
- `verify_jwt` yalnız `supabase/config.toml` içinde tanımlanır. **Per-fonksiyon
  `supabase/functions/<ad>/supabase.toml` OLUŞTURMA** — Supabase CLI bu dosyaları **okumaz**.
- Her `[functions."<ad>"]` bloğu **tek satırlık gerekçe yorumu** taşır (çağıran sınıfı + kanıtı).
- Bir değeri değiştirmeden önce **prod'daki gerçek değer doğrulanır**
  (`mcp__supabase__list_edge_functions`). Repo değeri prod'dan **daha gevşekse** deploy **koruma düşürür**.

**NEDEN.** 6 adet per-fonksiyon `supabase.toml` vardı; hepsi no-op ve **yanıltıcıydı**:
`order-housekeeping`'te `false` yazıyordu, prod `true` idi; `shipping-notification`'daki
*"storefront'tan auth'suz çağrılıyor"* yorumu **yanlıştı** (uç sunucu-sunucu çağrılıyor). Hepsi silindi.
Ayrıca `config.toml` ↔ prod arasında **3 çelişki** vardı: `admin-orders-latest` prod'da `true`,
config'te `false` — o hâliyle yapılacak deploy **canlı korumayı kaldıracaktı**.

### 3.8 Deploy disiplini — donmuş sürüm = donmuş açık

**KURAL.**
- `deploy-functions.yml` **`supabase/functions/*` altındaki her fonksiyonu** kapsar; elle tutulan
  kısmi liste yasaktır (kapsam dizin taramasından türetilir).
- Yeni fonksiyon eklendiğinde deploy kapsamına girmesi **otomatik** olmalıdır.
- Fonksiyon değişikliği içeren PR merge edilmeden önce §4 doğrulaması yapılır.

**NEDEN.** CI bugüne dek **26 fonksiyondan yalnız 7'sini** deploy ediyordu; kalan **19'u** prod'da
2025-09 / 2026-03 sürümlerinde donmuştu. "Deploy etmiyoruz, o yüzden güvendeyiz" **yanlıştır**:
donmuş sürüm o günün açığını da dondurur — 4 canlı açığın hepsi donmuş sürümlerdeydi. Repo ≠ prod
sapması hem denetimi yanıltır (kaynağa bakan "düzelmiş" sanır) hem düzeltmeyi engeller.

> **Ters yön aynı derecede tehlikelidir:** repo'daki kod prod'dan **fakirse** (codemod hasarı, §3.4)
> deploy bir **regresyon**dur. Bu yüzden §3.7'nin "önce prod'u doğrula" kuralı deploy için de geçerlidir.

### 3.9 `tenant_id` **doğrulanmış** kimlikten türetilir — AÇIK BORÇ

**KURAL.** Bir isteğin hangi tenant'a ait olduğu, **imzası doğrulanmış** JWT'nin
`app_metadata.tenant_id` alanından okunur. Query string / gövde alanı **yalnız** çağıranın JWT
üretemediği sınıf (c)/(d) uçlarında, ve **yalnız** o ucun kendi imza kontrolünden **sonra** kabul edilir.

**BUGÜNKÜ DURUM: bu kural İHLAL EDİLİYOR** — `_shared/tenant_config.ts:16-39` (`resolveTenantId`):

1. `?tenant_id=` query parametresi **her şeyden önce** okunuyor (satır 19-21) → JWT'yi **ezer**;
2. JWT dalı da payload'ı `atob()` ile **imzasız** çözüyor (satır 29) → sahte payload kabul edilir.

Yani tenant sınırı ikisi de **istekten** geliyor. Tek tenant (`DEFAULT_TENANT_ID`) canlıyken sömürü
etkisi sınırlıdır; **Faz 2 (multi-tenant) açılır açılmaz bu doğrudan data-bleeding'dir** —
CLAUDE.md §12'nin ihlali. Fonksiyonlar `tenant_id`'yi PostgREST filtresine koyduğu için etki
"başka tenant'ın satırını oku/yaz"a kadar gider.

**Neden bu PR'da düzeltilmedi:** doğru düzeltme sırayı çevirmek DEĞİL — `atob` kaldıkça saldırı
query-param'dan sahte-JWT'ye taşınır, kapanmaz. Gerçek çözüm `resolveTenantId`'yi **async** yapıp
`auth.getUser(jwt)` ile doğrulanmış `app_metadata`'dan okumaktır; bu 26 fonksiyonun çağrı yerini
etkiler ve kendi doğrulama turunu hak eder. Yarım düzeltme "kapandı" yanılsaması üretirdi.

**Ratchet durumu:** iki kural da CANLI ve ikisinin de baseline'ında bu dosya adıyla duruyor —
`atob` için **R6**, sıralama için **R11** (`_shared/tenant_config.ts:20`). Yeni bir ihlal FAIL eder;
düzeltme yapılınca **iki baseline satırı da silinmelidir** (stale-guard zaten zorlar).
Göç planı: `docs/plans/tenant-id-hardening-2026-08-15.md` (7 adım, ölçülmüş çağıran envanteriyle).

---

### 3.10 Dış para hareketi — **çağır-önce-talep-et** ve sonlanma durumu SOĞURUCU

> Bu bölüm 2026-08-16'da eklendi. Eklenme sebebi bir boşluktu: cetvel webhook'ları (§3.5)
> ve yetkiyi (§3.2) düzenliyordu ama **para hareketi hakkında tek bir değişmez içermiyordu.**
> Boşluk ücretsiz değildi — `iyzico-refund` iki yıl boyunca başlığında *"Idempotent"* yazarak
> durdu ve idempotent değildi. Hiçbir kapı bunu göremedi çünkü ölçecek kural yazılmamıştı.

**KURAL A — PSP'yi çağırmadan ÖNCE talebi yaz.** Dış bir ödeme sistemine (İyzico) para
hareketi isteği gönderen her fonksiyon, isteği **önce** veritabanındaki bir talep defterine
yazmalı; defterdeki **benzersiz kısıt** çakışırsa PSP'ye **hiç gitmemelidir.**

```
1. talebi YAZ   → unique çakıştı mı? → PSP'ye GİTME, mevcut sonucu döndür
2. PSP'yi çağır
3. sonucu aynı satıra işle
```

*Niçin bu sıra:* tersi (önce çağır, sonra yaz) yazma düştüğünde **para hareketinin hiçbir
izini bırakmaz** — bir sonraki çağrı aynı guard'ı geçip parayı ikinci kez gönderir.
`iyzico-refund`'da tam olarak bu vardı: PSP sonrası `PATCH` boş `catch {}` içindeydi ve
fonksiyon yine `200 {status:'refunded'}` dönüyordu.

**KURAL B — `if (durum === 'X') return` bir idempotency mekanizması DEĞİLDİR.** Okuma ile
yazma arasındaki pencereyi uygulama katmanı kapatamaz; iki eşzamanlı istek aynı okumayı
yapar ve ikisi de geçer. Karşılıklı dışlamayı **veritabanı** yapmalıdır (benzersiz indeks
ya da `FOR UPDATE`). Aynı şekilde **yazılıp hiç okunmayan bir bayrak** koruma değildir —
`manual_refund_applied` tam olarak böyleydi.

**KURAL C — belirsizlik OTOMATİK çözülmez.** Talep `in_flight` kalmışsa "para çıktı mı
bilmiyoruz" demektir. Zaman aşımıyla kendiliğinden serbest bırakmak, kapatılan çift-ödeme
penceresini **en kötü anda** (PSP yavaşken) geri açar. Doğru davranış: **409 + alarm**,
yani insan kararı. Ağ hatasında talep `failed` değil **bilerek `in_flight`** bırakılır:
istek PSP'ye ulaşıp cevabı kaybolmuş olabilir.

**KURAL D — para geçtikten sonra hiçbir hata yutulmaz.** `//` para hareketinden sonraki
kod yolunda boş `catch {}` **yasaktır**. Yutulan her hata, bir sonraki çağrıda ikinci kez
para göndermenin izinsiz kapısıdır. Yazma başarısızsa: 5xx + `raiseRevenueAlarm`.

**KURAL E — dış sistem para/ödeme durumu ilan EDEMEZ.** Bir kargo webhook'u `refunded`
yazamaz; `refunded` PSP kanıtıyla ödeme fonksiyonunun yazdığı bir durumdur. Genel biçim:
**dış sinyalin yazabileceği durum kümesi, iç durum makinesinin izin verdiklerinin ALT
KÜMESİDİR.**

**KURAL F — sonlanma (terminal) durumu SOĞURUCUDUR ve sıralamayla ifade edilmez.** İş akışı
statüleri bir sayı ekseni değil, bir geçiş grafiğidir. `returns-webhook` statüleri
`{requested:0 … rejected:1 … refunded:4, cancelled:4}` diye sıralıyordu; sonuç iki kaçaktı:
`rejected` (sonlanma, rütbe 1) kargo firmasının `in_transit` (2) mesajıyla **canlanıyor**,
`refunded`→`cancelled` ise eşit rütbe olduğu için (`4 < 4` yanlış) **geçiyordu**. Geçişler
açık bir tabloda tutulur; sonlanma durumlarından çıkış **yoktur.**

**KURAL G — para/stok hareketini yalnız AYRICALIKLI ROL tetikleyebilir; sahiplik yetmez.**
Bir kaynağın sahibi olmak onu **okuma** yetkisi verir; o kaynak üzerinden **para iade etme
veya stok geri yazma** yetkisi vermez. Bu kararlar tüccarındır. Bu yüzden §3.2'nin "veya
kaynak sahipliği" alternatifi para/stok hareketi yapan uçlarda **geçersizdir**: kapı
`rol ∈ {admin, super_admin}` biçiminde olmalı, `rol || sahiplik` biçiminde **olmamalıdır**.

*Niçin ayrı bir kural gerekti:* §3.10 A–F para hareketinin **nasıl** yapılacağını (talep
defteri, idempotency, belirsizlik, yutulmayan hata, kim ne yazabilir) düzenliyordu ama
**kimin tetikleyebileceğini** hiç sormuyordu; §3.2 ise sahipliği serbestçe alternatif
sunuyordu. İkisi ayrı ayrı doğruydu, kesişimleri açıktı: `iyzico-refund` kapısı
`isAdmin || isOwner` yazıldı (#558) ve **her iki kurala da uyuyordu** — oysa müşteri kendi
JWT'siyle tam iade + stok geri-yazımı tetikleyebiliyordu (T071-B1, 20-madde v2 raporunun tek
lansman-engeli). `service_role` istemcisi kullanıldığı için RLS de yedek değildi.

Müşterinin meşru yolu **talep açmaktır** (`venthub_returns`), kararı admin verir.
Bu sınır kaldırılacaksa (ör. "otomatik iade" ürün kararı), önce burada yazılır: hangi
koşulda, hangi üst sınıra kadar, hangi kaydı bırakarak.

**Kapılar (CANLI, bilerek-bozularak kanıtlandı):**

| Kural | Kapı | Kanıt |
|---|---|---|
| E, F | `INV-RETURN-1` — `src/__tests__/conformance/returns-webhook-transitions.test.ts` | 2026-08-16: 5 sabotaj KIRMIZI (refunded yazımı · terminal kaçışı · istemcide olmayan geçiş · rank haritasının dönüşü · kapının devre dışı bırakılması) + 1 yanlış-pozitif kontrolü YEŞİL |
| G | `INV-PAY-3` (R4) — aynı dosya | 2026-08-17: PSP çağıran fonksiyonun kapısına sahiplik dalı geri eklendi → KIRMIZI; rol kontrolü silindi → KIRMIZI; yanlış-pozitif kontrolü (sahiplik yalnız OKUMA sorgusunda) YEŞİL |
| A–D | `INV-PAY-3` — `src/__tests__/conformance/payment-money-move.test.ts` | 2026-08-16: 5 sabotaj KIRMIZI (talep defteri atlanarak PSP çağrısı · boş `catch{}`'in dönüşü · emekli `refund-order-mock`'un yeniden DB'ye yazması · 410 yerine 200 · iadenin stoğu doğrudan yazması) + 1 yanlış-pozitif kontrolü YEŞİL |

> ⚠️ `INV-RETURN-1` bir dersi kendi içinde de taşır: ilk sürümü `kaynak.includes('canCarrierTransition')`
> diyordu ve sabotaj turunda **yeşil kaldı** — çağrı silinmiş olmasına rağmen `import` satırı
> ismi hâlâ içeriyordu. Bir ismin dosyada geçmesi çağrıldığı anlamına gelmez; kapı çağrıyı
> (`ad\s*\(`) aramalı ve import satırlarını hariç tutmalıdır.

---

### 3.11 Yapılandırma boşluğu **davranış değiştiremez** — fail-CLOSED, ve görünür

**KURAL.** Bir ortam değişkeni eksik ya da geçersizse doğru cevap *"başka bir şey yap"* değil,
**"yapma"**dır. Özellikle: bir env okuması **mutlak bir http(s) adresine** düşürülemez. Adres
varsayılanı, yapılandırma boşluğunu bir **arıza** olmaktan çıkarıp **sessiz bir davranış
değişikliğine** çevirir — istek başarılı olur, yalnızca yanlış yere gider.

**NİÇİN (2026-08-19 · T100-VH, ölçüldü).** Üç ödeme ucunda birden şu satır vardı:

```
Deno.env.get('IYZICO_BASE_URL') || 'https://sandbox-api.iyzipay.com'
```

Hemen alt satırlarda `IYZICO_API_KEY`/`IYZICO_SECRET_KEY` için **fail-CLOSED** kontrol
duruyordu (eksikse `500 CONFIG_ERROR`). Yani **aynı dosyada, aynı yapılandırma ailesi için iki
farklı politika** yaşıyordu: *anahtar* eksikse duruyoruz, *hedef ortam* eksikse sessizce başka
bir ortama gidiyoruz.

Tehlike sıralaması sezgiye aykırıdır ve kuralın çekirdeği budur: **eksik anahtar gürültülüdür**
(istek düşer, biri görür), **eksik adres sessizdir** (istek geçer, yanlış yere gider). Sessiz
olan daha tehlikelidir.

> ⚠️ **ONARIM, ONARDIĞI ŞEYİN ADINI TAŞIYIP KUSURUNU TAŞIMAYA DEVAM EDEBİLİR.**
> `iyzico-callback` içindeki T022-VH yorumu bu tehlikeyi zaten **adıyla** anlatıyordu
> ("prod anahtarları konulduğu an ödeme prod'da başlar ama callback sandbox'a sorar → para
> çekilir, sipariş doğrulanamaz"). O düzeltme sabit-kodlu sandbox'ı env'e taşıdı ama
> **sandbox varsayılanını korudu**. Sınıf kapanmadı, yalnızca **yer değiştirdi** — ve yeni
> yerinde bir daha görülmedi, çünkü üstünde "düzeltildi" etiketi vardı.

**ÜÇ ALT KURAL.**

1. **Fail-closed çözücü.** Kritik adresler `_shared/config_audit.ts::resolveIyzicoBase` gibi
   **varsayılan üretmeyen** bir çözücüden geçer; değer yoksa çağıran uç isteği adıyla düşürür.
2. **Pozitif öz-denetim.** Denetim hata *aramaz*, her kalemin iyi olduğunu **kanıtlamaya**
   çalışır ve kanıtlayamadığını `eksik`/`gecersiz` diye işaretler. Fark pratiktir: hata arayan
   bir denetim hiç okunmamış bir değişken için **sessiz kalır**; kanıt arayan bir denetim onu
   "kanıtlanamadı" diye raporlar.
3. **İLİŞKİ de denetlenir.** En değerli hüküm `tutarsiz`'dir: *üretim sitesi + sandbox ödeme
   ucu*. İki değer de **tek başına geçerli** görünür; kusur değerlerde değil **aralarındaki
   ilişkide** yaşar. Kalemleri tek tek denetleyen hiçbir kapı bunu göremez.

**GÖRÜNÜRLÜK.** Sonuç bir **hükümdür** ve dışarı verilir (`healthz`). Hüküm sır **değeri**
taşımaz; yalnız `ok/eksik/gecersiz/tutarsiz` ve URL'ler için **konak adı** yazılır — konak adı
sır değildir ve teşhisin tamamı ona bağlıdır.

**ÖLÇEMEYEN YEŞİL DÖNEMEZ.** `healthz` eskiden `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` yokken
DB'ye **hiç bakmadan** `200 {ok:true}` dönüyordu: "ölçülemedi" yalnızca bir **etiketti**. Uç artık
üç durum ayırır ve ikisi yeşil değildir: `saglikli` (200) · `bozuk` (503, ölçüldü ve yanlış) ·
`olculemedi` (503, ölçüm yapılamadı). İkisi ayrı tutulur çünkü **onarımları farklıdır** — biri
değeri düzeltmeyi, diğeri ölçüm yolunu onarmayı gerektirir.

**KAPI.** `INV-CONFIG-1` — `src/__tests__/conformance/config-fail-closed.test.ts`.

**AÇIK BORÇ (ölçüldü, çözülmedi).** `healthz`'in repoda **hiçbir çağıranı yok** ve
`verify_jwt = true` olduğu için kimliksiz bir uptime probe'u zaten `401` alır: "izleme ucu"
diye yazılmış ama o işi yapamıyor — yetenek var, çağıran yok (krş. T095). Doğru çözüm bu uca
kapıyı açmak **değildir** (uç artık teşhis içeriği taşıyor); içerik taşımayan ayrı bir canlılık
ucu ya da kimlikli bir izleyici gerekir. **Ürün kararı — Recep'te.**

---

### 3.12 Paylaşılan girdiye dokunan değişiklik, prod'u **master'a karşı ölçmeden** inmez

`supabase/config.toml` ve `supabase/functions/_shared/**` **paylaşılan girdilerdir**: biri
değişince `scripts/edge/select-functions.mjs` **tüm** uçları seçer ve merge 27+ fonksiyonu
yeniden dağıtır. Ölçüldü (2026-08-23, #794'ün dosya listesi seçiciye verildi): **28 fonksiyon
seçildi.**

Toplu yeniden dağıtım, prod'da master'dan **sapmış** bir uç varsa onu **sessizce ezer**.
Bu deponun bu bedeli ödediği kayıtlı: 19 fonksiyon aylarca donmuş kaldı, repoda kapatılmış
dört kimlik-doğrulamasız açık prod'da CANLI kaldı; ters yönde de bir fonksiyonun repo sürümü
prod'dakinden fakirdi ve körlemesine deploy **regresyon** olurdu.

**KURAL:** paylaşılan girdiye dokunan her PR'da CI, prod'u **master'a karşı** ölçer
(`scripts/edge/drift-check.mjs`). Sapma varsa iş **KIRMIZI**, merge durur; bulgu panoya
yazılır ve kararı Recep verir (ezmek mi, önce prod'u incelemek mi).

**Niçin dağıtım işindeki sapma dedektörü YETMEZ.** `deploy-functions.yml` içindeki drift işi
`needs: [deploy]` ile tanımlıdır — prod **zaten ezildikten sonra** koşar. Orada yeşil olması
kaçınılmazdır; ölçtüğü şey *"dağıtım eksiksiz oturdu mu"*, *"önceden sapma var mıydı"* değil.
İkincisi yalnız merge'den **önce** sorulabilir ve cevabı merge'den sonra **artık ölçülemez**.
(2026-08-23'te tam bu yaşandı: #794 merge edildikten sonra istenen sapma ölçümü geçersizleşti;
kurtaran şey 04:53'teki **dağıtımsız** zamanlanmış koşumdu — 27/27, sapma 0 — yani şanstı.)

**Niçin BEYAN değil ÖLÇÜM.** İlk tarif *"PR gövdesinde `DRIFT:` bloğu bulunsun; rapor 24
saatten eskiyse tazele"* idi ve iki kusuru vardı: (1) gövdede bir kelimenin bulunması raporun
okunduğunu da doğru olduğunu da kanıtlamaz — **beyan mekanizma değildir**; (2) *"24 saat"*
**zamanla kayan** bir ölçüdür, aynı kanıt on dakika sonra geçersiz sayılır. Kapı ölçümü PR
anında yaptığı için tazelik sorusu ortadan kalkar.

**İnce nokta — niçin `ref: master`.** `drift-check.mjs` prod'u **çalışma ağacıyla**
karşılaştırır. PR dalında koşarsa PR'ın kendi değişikliği "sapma" görünür ve **yanlış kırmızı**
verir. Bu yüzden checkout PR head'ine değil master'a yapılır: sorulan soru *"prod şu an master
ile aynı mı"* — PR'ın içeriğinden bağımsız.

**Sır yoksa ATLANIR, yeşil DÖNMEZ.** Fork PR'ında `SUPABASE_ACCESS_TOKEN`/`PROJECT_REF`
bulunmaz; ön-yoklama işi kapıyı atlatır ve `::warning` basar. **Atlanmış iş başarılı değildir.**

Uygulama: `.github/workflows/edge-shared-input-drift.yml` · kapı: `INV-EDGE-DRIFT-1`
(bağlanma testi: `src/__tests__/conformance/edge-shared-input-drift.test.ts`).

### 3.13 Köken allowlist'i **JOKER SON EK** içermez

**KURAL.** `_shared/cors.ts` içindeki allowlist yalnız **bizim** kökenlerimizi kabul eder:
kanonik alan adları tam eşleşmeyle, önizleme adresleri **başı ve sonu çivilenmiş** bir kalıpla.
Paylaşılan bir barındırma son ekini (`.vercel.app`, `.netlify.app`, `.pages.dev` …) `endsWith`
ile kabul etmek **YASAKTIR**.

❌ **İHLAL**
```ts
const isVercel = origin.endsWith('.vercel.app')       // herkesin projesi geçer
const isVercel = origin.startsWith('https://venthub') // venthub.evil.example de geçer
```
✅ **DOĞRU**
```ts
const ONIZLEME_KALIBI = /^https:\/\/venthub-hvac-esite-(?:[a-z0-9]{9}|git-[a-z0-9-]+)-peckops-projects\.vercel\.app$/
const isVercel = ONIZLEME_KALIBI.test(origin) || origin === 'https://venthub-hvac-esite.vercel.app'
```

**Ekip kapsamı (C5, güvenlik karnesi 2026-11, 2026-11-04).** Önizleme kalıbı ekip son ekine
(`-peckops-projects`) çivilenir; serbest kuyruklu ön ek (`venthub-hvac-esite[a-z0-9-]*`) başka hesabın
`venthub-hvac-esite-x` projesini kabul ediyordu. Biçim Vercel API'den ölçüldü (son 20 dağıtım, hepsi
`venthub-hvac-esite-<9 hane>-peckops-projects.vercel.app`). `http://localhost:<port>` her çalışma
zamanında yansıtılır (tam köken kalıbı `^http://localhost:\d+$`). C5'in "localhost yalnız yerel edge'de"
kısıtı 2026-11-05'te geri alındı (ALT-156): CI admin-smoke localhost'tan barındırılan edge'i çağırıyor ve
kısıt master'ı kırmızıya çevirdi. Köken tek başına yetki vermez; kimlik bearer token'dır.

**NEDEN.** `.vercel.app` **paylaşılan** bir son ektir — oraya isteyen herkes deploy edebilir.
`endsWith('.vercel.app')` yazan bir allowlist "bizim önizlemelerimiz" değil, **"Vercel'e deploy
eden herkes"** anlamına gelir; o kökenden gelen tarayıcı isteği kimlikli cevabı okuyabilir.
Ölçüldü (2026-09-09): bu yardımcıyı **28 Edge fonksiyondan 21'i** kullanıyor, aralarında admin
uçları da var. Yalnız `iyzico-payment` ve `iyzico-callback` ayrıca env güdümlü katı allowlist'e
(`_shared/origins.ts` → `isOriginAccepted`) tabidir; kalanların tek savunması bu satırdır.

**Kalıp neden sonu da çivilemek zorunda:** `startsWith`'le daraltmak bir güvenlik
**yanılsamasıdır** — `https://venthub-hvac-esite.evil.example` kalıba uyar. `$` olmadan yapılan
daraltma, kusuru kapatmaz yalnız GİZLER.

**Yedek adres kuralı.** Köken reddedildiğinde `Access-Control-Allow-Origin` **kanonik/yedek bir
adrese** düşer, isteğin kendi kökenine ASLA. Canlı ölçüm (OPTIONS, 2026-09-09 08:3xZ):
`evil.example.com` → yedek adres; `venthub.com.tr` ve `venthub-hvac-esite*.vercel.app` → izinli.

⚠**BU KUSURU HİÇBİR STATİK KAPI GÖRMEZ.** `tsc` için `endsWith` kusursuz bir çağrıdır, lint için
de öyle. Kusur tipte değil, kabul edilen **kümenin genişliğinde** — o yüzden kapı konformans
katmanındadır ve **ayırt edici çiftle** ölçer (3 kabul / 7 red); yalnız yeşil tarafı ölçen bir
test, allowlist `() => true` yapılsa da yeşil kalır.

Uygulama: `supabase/functions/_shared/cors.ts` · kapı: `INV-KOKEN-ALLOWLIST-1`
(bağlanma testi: `src/__tests__/conformance/edge-koken-allowlist.test.ts`) · kayıt: REC-296.

### 3.14 İstemci IP'si tek kaynaktan — `x-real-ip` ve `x-forwarded-for` ilk öğesi yasak

Hız sınırı anahtarı ya da kayıtlı IP olarak kullanılan istemci adresi YALNIZ `_shared/istemci_ip.ts`'ten alınır; uçlarda `x-real-ip` okumak ve `x-forwarded-for` ilk öğesini (`split(',')[0]`, `.at(0)`, `const [ip] = …`) almak yasaktır, çünkü ikisi de istemcinin yazabildiği değerlerdir. İki işlev vardır: `istemciIpKova(req.headers)` SAYAÇ ANAHTARI içindir (IPv6 /64'e, IPv4-eşlenmiş IPv6 IPv4'e iner, port atılır, geçersiz/başlıksız `bilinmeyen`; kaba /56 kovası için `istemciIpKovaKaba`), `istemciIpHam(req.headers)` ödeme sağlayıcısına/kayda giden adres içindir (doğrulanmış ham adres, indirgenmez, geçersizde `''`). Sıra `cf-connecting-ip`, sonra `x-forwarded-for` son öğe; kenar başlığı canlıda ÖLÇÜLMEDİ (yardımcının başlık yorumu). Bilinçli istisna: `iyzico-refund` IP'yi kendi `cf-connecting-ip` okumasıyla alır (sayaç anahtarı değil; ayrı kart). `satis-talep-guest/anahtar.ts` artık ortak işlevlerden beslenen ince sarmalayıcıdır (dışa verdiği adlar ve `bilinmiyor` kovası değişmedi). Hız sınırı sayacının RPC yanıtı boş ya da bozuksa `checkRateLimit` `rate_limit_rpc_empty` fırlatır (uydurma `allowed: true` yok); fail-open ya da fail-closed kararı çağıranın `catch` dalındadır ve görünür olmalıdır. Kilit: `_shared/__tests__/istemci_ip*.test.ts`, `rate_limit.test.ts` (STS-59, STS-60).

## 4. Doğrulama — kaynağa bakarak değil, **ÇAĞIRARAK**

**KURAL.** Bir fonksiyonun güvenli olduğu, kodunu okuyarak değil **prod'a istek atarak** kanıtlanır.
Deploy sonrası her fonksiyon için üç çağrı:

```bash
# 1) Kimliksiz istek reddediliyor mu?  Beklenen: 401 (sınıf a/b) · 401 (sınıf c — imza yok)
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$FN_URL" -H 'Content-Type: application/json' -d '{}'

# 2) Geçerli ama YETKİSİZ kullanıcı reddediliyor mu?  Beklenen: 403  (§3.2 yatay yetki)
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$FN_URL" -H "Authorization: Bearer $CUSTOMER_JWT" -d '{}'

# 3) CORS preflight ACAO dönüyor mu?  Beklenen: 200 + Access-Control-Allow-Origin
curl -s -D - -o /dev/null -X OPTIONS "$FN_URL" \
  -H 'Origin: https://venthub-hvac-esite.vercel.app' | grep -i 'access-control-allow-origin'
```

- **200 dönen kimliksiz istek = açık.** Cevabın "boş" olması savunma değildir — `stock-alert` boş
  cevap dönerken e-posta/SMS gönderiyordu; **yan etki cevapta görünmez.**
- Sınıf (d) fonksiyonlarında (1) 200 dönebilir; bu durumda kanıt yükü **idempotentlik + veri
  sızdırmamak**tır ve PR açıklamasında yazılır.
- Statik kapılar bu sınıfı **göremez**: `deno check` tip hatasını yakalar, `verify_jwt=false` +
  boş gövdeyi yakalamaz. Runtime çağrısı zorunludur.

---

## 5. Makine ile denetlenebilir maddeler (conformance testi için liste)

Aşağıdakiler `src/__tests__/conformance/` altında **statik** INV testine dönüşebilir. Testi yazacak
ajan için net kapsam (statik-tarama gotcha'ları → `conformance-test-static-scan-gotchas`:
`import.meta.glob`, tam-literal kök glob, ratchet + stale-guard):

**Durum sütunu = kapı GERÇEKTEN var mı.** Cetvelin master'da olması işin yapıldığı anlamına gelmez;
`CANLI` olanlar `src/__tests__/conformance/edge-security.test.ts` içinde **bilerek-boz-kırmızı-gör**
yöntemiyle kanıtlandı. 2026-08-15: R1/R4/R6 kasten bozuldu (üçü de dosya:satır ile FAIL);
sonra R7/R8/R9/R10/R11 de tek tek bozuldu — R10 hem **yeni-ihlal** hem **bayat-baseline** yönünde
(baseline'dan çıkan bir adı silmeyi de zorluyor). Kanıtsız hiçbir kural CANLI sayılmadı.

| # | Kural | Taranan | FAIL koşulu | Durum |
|---|---|---|---|---|
| **E1** | §3.3 argümansız `getUser()` yasak | `supabase/functions/**/*.ts` | `\.auth\.getUser\(\s*\)` eşleşmesi > 0 | **CANLI — R1** |
| **E2** | §3.3 elle JWT çözme yasak | aynı | `atob(` geçiyor | **CANLI — R6** (baseline: `tenant_config.ts:29`) |
| **E3** | §3.4 CORS tek kaynak | aynı | `getCorsHeaders` **import ediliyor** ama **çağrılmıyor** | **CANLI — R2** |
| **E4** | §3.4 elle cors objesi yasak | aynı | `Access-Control-Allow-` literali `_shared/cors.ts` **dışında** geçiyor | **CANLI — R3** (baseline: `apply-coupon`) |
| **E5** | §3.7 per-fonksiyon toml yasak | `supabase/functions/*/supabase.toml` | dosya sayısı > 0 | **CANLI — R4** |
| **E6** | §3.1 `verify_jwt=false` allow-list | `supabase/config.toml` | `false` olan uçta gövdede kimlik/imza sinyali yok | **CANLI — R5** (baseline: `iyzico-callback`; muaf: `tcmb-rates-sync`, `shipping-status` — emekli uç, 410 döner, `R5_EMEKLI` bekçisine bağlı, 2026-11-05 ALT-138; `satis-talep-guest` — kimliksiz ziyaretçi sınıfı (c), kapıları `INV-SATIS-TALEP-2` çiviler, 2026-12-22 STS-46 PR-B) |
| **E7** | §3.7 config kapsamı | `config.toml` ↔ `functions/*/` dizinleri | dizini olup `[functions."x"]` bloğu olmayan fonksiyon | **CANLI — R7** (baseline: 26'nın 13'ünde blok yok; `healthz` 2026-08-19'da çıktı) |
| **E14** | §3.11 ortam değiştiren sessiz varsayılan yasak | `supabase/functions/**/*.ts` | `Deno.env.get(...)` sonrası `\|\|`/`??` ile **mutlak http(s) adresi** varsayılanı | **CANLI — INV-CONFIG-1** (2026-08-19 kurulduğunda **bilinçli KIRMIZI**: `iyzico-payment:384`, `iyzico-callback:174`) |
| **E13** | §3.11 ölçemeyen yeşil dönemez | `healthz/index.ts` + `config.toml` | koşulsuz `ok: true`, ya da öz-denetim çağrılmıyor, ya da `healthz` toml'da beyan edilmemiş | **CANLI — INV-CONFIG-1** |
| **E8** | §3.8 deploy kapsamı | `.github/workflows/deploy-functions.yml` | elle sabit fonksiyon listesi içeriyor (dizin taraması değil) | **karşılandı** — liste `scripts/edge/select-functions.mjs` ile türetiliyor; ayrıca `scripts/edge/drift-check.mjs` repo↔prod sapmasını CI'da ölçüyor |
| **E9** | §3.2 admin ucu rol kontrolü | `functions/admin-*/index.ts` | dosyada `'admin'`/`'superadmin'` rol kontrolü yok | **CANLI — R8** (baseline BOŞ — 6/6 admin ucu geçiyor) |
| **E10** | §3.5 webhook fail-closed | `functions/*webhook*/index.ts` | HMAC imza doğrulaması **veya** ZORUNLU timestamp guard'ı yok | **CANLI — R9** (baseline BOŞ — `shipping-webhook` T025-VH ile uyumlu hâle geldi) |
| **E11** | §2 çağıran sınıfı beyanı | `functions/*/index.ts` | ilk 15 satırda ve `serve()`'den önce geçerli beyan yok | **CANLI — R10** (baseline: 26/26 — hiçbirinde beyan yok) |
| **E12-C** | §3.9 `tenant_id` **sıralaması** | tüm edge kaynakları | doğrulanmamış `tenant_id` okuması `getUser()`'dan **önce** (ya da `getUser` hiç yok) | **CANLI — R11-C** (baseline BOŞ, T026-VH ile kapandı) |
| **E12-B** | §3.9 **yapısal kilit** | `_shared/tenant*.ts` | dosya `Request`/`req.`/`headers.get`/`searchParams`/`atob(` içeriyor (yorum dahil) | **CANLI — R11-B** (baseline BOŞ) |
| **E12-D** | §3.9 **sınıf (b) kapısı** | `tenantFromServiceBody` çağıran her dosya | aynı dosyada service_role karşılaştırması yok | **CANLI — R11-D** (baseline BOŞ) |
| **E15** | §3.12 paylaşılan girdi → prod≠master | `supabase/config.toml`, `functions/_shared/**` dokunan PR | `drift-check.mjs` **master checkout'uyla** sapma > 0 | **CANLI — INV-EDGE-DRIFT-1** (2026-08-23; ölçülen süre 27 fn / 11 sn) |
| **E16** | §3.9 service_role adresinde tenant filtresi | `supabase/functions/**/*.ts` | tenant kapsamlı tabloya (`venthub_orders`, `venthub_order_items`, `venthub_returns`, `coupons`, `cart_items`, `shopping_carts`, `price_lists`, `product_prices`) giden `/rest/v1/<tablo>?` ifadesinde `tenant_id=eq.` **literali** yok (koşullu `${...Filter}` sayılmaz) | **CANLI — R13** (2026-11-03, OPS-211; kurulduğunda bilinçli KIRMIZI: 11 adres. Kapanan: `order-validate`×4, `iyzico-refund`, `admin-orders-latest`. Taban 5: `_shared/refund_guard`, `iyzico-callback`, `order-housekeeping`, `returns-webhook`×2 — Faz 2 borcu) |
| **E17** | §3.5 sır karşılaştırması sabit zamanlı | `supabase/functions/**/*.ts` | `===`/`!==` ya da gevşek `==`/`!=` (OPS-213, 2026-11-04) iki yanından biri sır adı (secret/token/signature/key/hmac/computed/expected/given/`Bearer ${..}`) ve öbürü düz literal değil | **CANLI — R14** (2026-11-03, OPS-211; gevşek eşitlik eklenince yeni isabet 0; kurulduğunda KIRMIZI: 5 dosya. Kapanan: `shipping-webhook`, `returns-webhook`, `release-expired-reservations`, `order-housekeeping` → `_shared/sabit_zaman.ts`. Taban 1: `_shared/odeme_yazim_kapisi.ts` — ödeme durum makinesi PR'ı çalışıyor) |

> **E12 niçin üçe bölündü (2026-08-15).** Tek kural sıralamaya bakıyordu ve T026'daki
> gerçek açığı **göremedi**: `_shared/tenant_config.ts` modülü `?tenant_id=` okuyordu,
> çağıran `index.ts`'lerde ise ihlal deseni hiç görünmüyordu — kural yeşildi, açık canlıydı.
> Ders: *dolaylı ihlali sıralama testi yakalayamaz.* **E12-B** sıralamaya değil **yeteneğe**
> bakar (modül isteği adlandıramaz bile) ve bu yüzden üçünün en güçlüsüdür; **E12-D** gövde
> yolunun tek meşru kullanımını (service_role kanıtlanmış) kilitler. Üçü de kasıtlı bozmayla
> kanıtlandı: B'ye yorum içinde `req.headers.get` eklemek, D'de `timingSafeEquals` kapısını
> `true` yapmak — ikisi de FAIL verdi, geri alındı.

> **E12 numarası ÖLÜ — yeniden kullanılamaz (2026-08-20).** `E12` artık *tek başına* bir kural
> değil, **`E12-B/C/D` ailesinin kökü**; ailenin tamamı §3.9'a (tenant_id) bağlıdır ve
> `edge-security.test.ts` başlığındaki eşleme de `R11→E12` der. 2026-08-19'da §3.11 kuralını
> yazarken "sırada boş görünen numara" diye `E12`'yi yeniden kullandım: aynı kimlik iki ayrı
> kuralı gösterir hâle geldi ve **cetvel ile testin eşlemesi birbiriyle çelişti**. Hiçbir kapı
> görmedi — kapılar edge KAYNAĞINI ölçüyordu, cetvelin kendisini ölçen bir kapı yoktu.
> Satır `E14`'e taşındı; **`E12` bilerek boş bırakıldı** ki geçmiş kayıtlar
> (`kapanmis-bulgular.md`, `tenant-id-hardening` planı, test yorumları) doğru şeyi göstermeye
> devam etsin. Bunu tekrarlanamaz kılan kapı: `edge-security.test.ts` içindeki **E-kimlik
> ailesi tutarlılığı** testi — aynı sayısal kökü paylaşan tüm satırlar aynı § bölümüne
> bakmak zorunda.

**Makine ile denetlenemeyenler** (insan/runtime kapısı, §4'e bağlıdır):
`config.toml` ↔ **prod** sürüm çelişkisi (canlı sorgu gerektirir) · gerçek 401/403 davranışı ·
sınıf (d) fonksiyonlarının idempotentliği · CORS'un tarayıcıda gerçekten çalışması.

---

## 6. Karar kayıtları (kısa gerekçe)

- **Varsayılan `true`, istisna adla listelenir (§3.1):** "gerekçesi olan false" serbest bırakılsaydı
  bugünkü 4 açığın hepsi gerekçeli görünüyordu (`# admin paneli kontrol ediyor`). İstisna **isimle**
  sayılabilir olmalı ki E6 testi denetleyebilsin.
- **Gövde yetkisi, `verify_jwt`'ye rağmen zorunlu (§3.2):** platform kapısı kimliği doğrular, yetkiyi
  bilmez — `admin-orders-latest` ve `admin-update-shipping` bunun canlı kanıtıdır.
- **"Geçiş modu" yasağı (§3.5):** eksik sırda uyarıp geçmek kapıyı fail-open yapar; kapı ya vardır
  ya yoktur. Karşı taraf uyamıyorsa bypass değil, guard onun şemasına uyarlanır.
- **`config.toml` tek kaynak, per-fonksiyon toml silindi (§3.7):** okunmayan dosya yalnız yanlış
  bilgi üretir; 6 dosyanın bir kısmı prod'la **ters** değer ve **yanlış** çağıran açıklaması taşıyordu.
- **Doğrulama = çağırmak (§4):** bu turda hiçbir statik kapı (tsc, lint, `deno check`) 4 açığın
  birini bile görmedi; hepsi ilk kimliksiz `curl` ile ortaya çıktı.
