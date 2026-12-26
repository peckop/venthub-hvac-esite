# Yeni site: panel girişi için iki adımlı doğrulama (TOTP) planı

Kanban: ALT-472 · Tarih: 26 Aralık 2026 · Yöneten cetvel: `docs/standards/yeni-site-standard.md` (kapı ve oturum satırları) ve `docs/plans/yeni-site-giris-oturum-plani-2026-12-22.md` (K2, K3, §8). Bu belge **plandır**: kod yok, hesap ve Supabase ayarı değişmez.

## 1. Bugünkü durum (okundu, ölçüldü)

- Panel kapısı `apps/site/lib/yetki/kapi.ts` içindeki `panelKarari`dır: doğrulanmış oturum (getUser + getClaims, `sub` eşleşmesi) ve `app_metadata.user_role` içinde yönetici rolü. Kapı yalnız şifre girişine dayanır.
- Oturum güvence seviyesi (`aal`) hiçbir yerde okunmuyor: `apps/site` altında ve migration'larda `aal` kullanan kod yok.
- Giriş eylemi yalnız `signInWithPassword` çağırır; `/auth/callback` yalnız PKCE kod değişimidir. İkinci adım yoktur.
- "Panel girişi kapalı kalır" testi yoktur; kapıyı bilerek açık tutan karar OPS'undur (panel kullanımda).
- Canlı Supabase projesinde TOTP'nin etkin olup olmadığı **ölçülmedi** (§8 ile uyumlu). Belge: TOTP varsayılan açıktır.

## 2. Supabase belgesinden doğrulanan davranış

- İşlevler: `auth.mfa.enroll({ factorType: 'totp' })` (QR ve sır döner), `challenge({ factorId })`, `verify({ factorId, challengeId, code })`, `getAuthenticatorAssuranceLevel()` (`currentLevel`, `nextLevel`), `listFactors()`, `unenroll({ factorId })`.
- Şifre girişi sonrası oturum `aal1`'dir; doğrulanmış faktör varsa `nextLevel = aal2` olur. Doğrulama sonrası oturum yenilenir ve JWT `aal2` taşır.
- `unenroll` için `aal2` oturum gerekir.
- **Kurtarma kodu son kullanıcı API'sinde desteklenmez.** Telefon kaybında kullanıcı tek başına geri dönemez.
- Kısıtlayıcı RLS ile `aal2` zorlanabilir: `restrictive` politika, `auth.jwt()->>'aal' = 'aal2'`.
- Ölçülemedi: `challengeAndVerify` ve `auth.admin.mfa.deleteFactor` belgesi, `getClaims` içinde `aal` bulunduğu, canlı projenin sınırları. Bunlar uygulamadan önce doğrulanır (§7).

## 3. Tasarım kararları

1. **İlk kurulum.** Ayarlar sayfasında oturumu açık kullanıcı faktör ekler: enroll, QR ve elle giriş anahtarı, ilk kodla verify. Kurulum yalnız şifre sonrası `aal1` oturumda başlar.
2. **Giriş akışı.** Şifre doğru ve `nextLevel = aal2` ise kod adımına geçilir (altı hane, prototipteki akışla aynı). Hesap türü şifre doğrulanmadan söylenmez. `next` hedefi korunur ve `guvenliHedef` süzgecinden geçer.
3. **Kapı.** `panelKarari`'ya `aal` kontrolü eklenir, ama yalnız zorunluluk aşamasında (§5). Karar sunucuda verilir, istemciye güvenilmez.
4. **Telefon kaybı ve kurtarma.** Kurtarma kodu olmadığı için iki yol birlikte kurulur: (a) her yönetici **en az iki** doğrulanmış faktör kaydeder (iki ayrı cihaz); (b) başka bir yönetici ya da hizmet tarafı faktörü `deleteFactor` ile silebilir. (b) belgede doğrulanmadığı için zorunluluktan önce **canlıda tek test hesabıyla denenir**. Kanıtlanmadan zorunluluk açılmaz.
5. **Kimse dışarıda kalmaz.** Zorunluluk, yönetici rolündeki her hesabın iki faktörü doğrulanmış olduğu ölçülünce açılır. Ölçüm sorgusu hesap adı yazmadan sayı verir.
6. **Hız sınırı.** Kod doğrulama denemesi için mevcut `oranSiniri` kullanılır (giriş sınırıyla aynı kalıp); Supabase tarafı challenge ve verify için ayrıca sınırlar.
7. **Geri alma.** Her aşamanın geri alma adımı vardır (§5); zorunluluğu kapatmak tek kapı satırıdır.

## 4. Kapsam dışı

- Google ile girişte ikinci adım (ayrı karar).
- Müşteri hesapları: MFA yalnız panele girebilen roller içindir.
- SMS ve e-posta kodu: seçilmedi, TOTP tek yöntemdir.

## 5. Aşamalar

| Aşama | Ne | Kapı değişir mi | Geri alma |
|---|---|---|---|
| 0 | Ölçüm: canlı TOTP ayarı, faktör sayısı, yönetici başına faktör | hayır | gerekmez |
| 1 | İsteğe bağlı kurulum ekranı ve girişte kod adımı | hayır | ekranı kaldırmak |
| 2 | Faktörsüz yöneticiye uyarı | hayır | uyarıyı kapatmak |
| 3 | `panelKarari` içinde `aal2` zorunluluğu; panel tablolarında restrictive RLS | **evet** | kapı satırı ve politika düşürme |

Aşama 3'te RLS politikası migration olur: migration = prod (kural 13), yalnız Recep onayıyla birleşir. Kapı değişimi de OPS üzerinden Recep'e gider.

### Aşama 3 giriş koşulları (çürütücü bulguları; hepsi sağlanmadan açılmaz)

1. **Yönetici faktör silme yolu canlıda tek test hesabıyla kanıtlanır** ve denetim kayıtlı yazılı bir runbook olur. Hizmet anahtarıyla Auth yönetim çağrısı yapan yol kodda var mı: ölçülmedi, önce ölçülür. Tek yöneticili durumda "başka yönetici" yoktur; iki cihaz kuralı da ikisinin birden kaybını çözmez.
2. **Eski site kilitlenmez.** Eski yönetim paneli (`src/views/admin/**`) aynı veritabanını kullanıcı JWT'siyle okur ve ikinci adımı yapmaz. Restrictive politika yalnız yeni sitenin panel tablolarına konur; eski panelin bağımlı olduğu tablolar listelenir ve çakışma sayılır. Geçiş bitene dek yönetici iki panelden birini kaybetmez.
3. **Kapı fail-closed:** `aal` claim'i yok, bozuk tipte ya da `aal2` dışında ise reddedilir (`sahipAlan(yuk, 'aal') === 'aal2'`, başka her şey ret). `getClaims` çıktısında `aal` bulunduğu önce ölçülür; `DogrulanmisKimlik` bugün `aal` taşımaz ve genişletilmesi gerekir.
4. **Şifre kurtarma ve Google yolları ölçülür.** Kurtarma bağlantısı oturumu `aal1` kurar (callback.ts); şifre değiştirmek için `aal2` isteyip istemediği tek test hesabıyla ölçülür, istiyorsa MFA'lı yönetici kilitlenir. Google ile giren yönetici `aal1` kalır; kimlik bağlı yönetici sayısı ölçülür, gerekirse yönetici girişinde Google kapalı tutulur.
5. **Aşama 2 için bitiş tarihi ve sayaç ölçütü** kartta yazılır ("tüm yöneticilerde en az iki doğrulanmış faktör"); süresiz uyarı aşamasında zorunluluk hiç açılmaz.
6. **Kod doğrulama hız sınırı** yalnız IP'ye bağlı olmaz: anahtar faktör ya da kullanıcı kimliğidir (mevcut sayaç bellek içi ve süreç başınadır). Supabase challenge/verify sınır rakamı belgeden alınır.
7. **Faktör yaşam döngüsü:** doğrulanmamış (yarım kalan) faktörün silinip yenilenmesi ve telefon değiştirme (eski faktör silinirken `aal2` gerekir) akışları yazılır ve test edilir.

Ek test ölçütleri: kurtarma oturumu, Google oturumu, `aal` claim'i yok ya da bozuk, süresi dolmuş `aal2` belirteci ve yenilemede `aal` korunması, eski panel senaryosu. Kapı kodu yazılınca mutasyon doğrulaması: `aal2` karşılaştırmasını `aal1` yap, "şifre doğru, kod yok: 404" testi kırmızı olmalı.

## 6. Test ölçütleri (aşama 1 ve 3 için yazılacak)

- Şifre doğru, kod yok: panel 404 (aşama 3'te); aşama 1'de kapı değişmez ve test bunu da sabitler.
- Yanlış kod: oturum `aal1` kalır, sayaç artar, sınır aşılınca 429.
- `next` açık yönlendirme denemesi reddedilir.
- Faktör yoksa kurulum ekranına yönlenir, panel açılmaz (aşama 3).
- Kapı kararı sunucuda; istemci bayrağıyla aşılamaz.

## 7. Uygulamadan önce kapatılacak sorular

1. Canlı proje TOTP ayarı (dashboard salt okuma).
2. `deleteFactor` yolu ve hosted sınırlar (belge ve tek test hesabı).
3. `getClaims` çıktısında `aal` var mı (yoksa `getAuthenticatorAssuranceLevel`).
4. Panele girebilen hesapların listesi, test hesabının kod zorunluluğundaki durumu ve bugünkü şifre deneme sınırının yeterliliği: ayrıntı Kanban kartındadır, depoya yazılmaz.

## 8. Sıra

Plan, ALT-471 (hesap seçimi) dilimiyle birlikte hazırlanır; kod yazımı yalnız aşama 0 ölçümü ve bu planın onayından sonra başlar.
