# Yeni site giriş, kayıt, şifre yenileme: oturum ve uçlar planı

Kart: ALT-371 (ALTYAPI) · Emir: OPS 22 Aralık 2026 · Durum: **PLAN v2 — kod yok; v1'e security-reviewer hükmü (3 engelleyici, 22 önemli, 10 düşük) işlendi (§11); OPS onayı bekliyor**
Yazan: ALTYAPI · Tarih: 2026-12-22 · Girdi: Tasarım şartnamesi `sartname-GS-giris-sifre.md` (GS-1..GS-64, GB-1..GB-17, SAPMA 1-3); salt okuma kod araştırması (yeni site `apps/site`, eski site `src/`, `supabase/migrations`, `@supabase/auth-js` 2.119.0, `@supabase/ssr` 0.12.7).
Ekranı Satış kodlar; uçlar, oturum ve güvenlik ALTYAPI'dadır.

**Yöneten cetvel:** giriş için yeni sitede cetvel YOK; bu plan onu kapsar ve onaylanınca §9'daki maddeler `docs/standards/yeni-site-standard.md`'ye taşınır. Eski site cetveli `docs/standards/auth-account-standard.md` (A1-A11) taban alınır (A8 ve A10 yeni sitede GEÇERSİZ: §4 ve §6); migration için `migration-safety-standard.md`.
**Ölçüm tazeliği:** hepsi kod okumasıdır (22 Aralık, master `aae0a0cbb`). Canlı Supabase Dashboard ayarları, GoTrue limitleri, MFA, canlı tablo varlığı **ölçülmedi** (§8). Next 16.5.1 bu makinede kurulu değildi, Origin davranışı 15.5.28 kodundan okundu (§4, Ö18).

## 1. Bugün ne var (okundu)

- **Oturum okuma:** `lib/yetki/oturum.ts` `dogrulanmisKimlik`: önce `auth.getUser()`, sonra `getClaims()`; `claims.sub` ile `user.id` eşleşmezse `null`; rol yalnız `app_metadata.user_role`. `getSession` kullanılmıyor. Sunucu istemcisi `sunucu.ts` (`createServerClient`, `setAll` hatayı yutar: Server Component çerez yazamaz), tarayıcı istemcisi `tarayici.ts` (ürün kodunda bugün çağıranı yok).
- **Oturum yenileme YOK:** `sunucu.ts` yorumu "yenilemeyi proxy üstlenir" diyor, `proxy.ts` hiç Supabase çağırmıyor. Giriş açılınca belirteç süresi dolan kullanıcı "rastgele çıkış" yaşar: planın birinci maddesi.
- **Hesap ve panel:** `hesap/page.tsx` oturum yoksa giriş bağlantısı gösterir (`/tr/auth/login`); `panelKapisi` oturum yok/rol yetkisiz ise `notFound()`; `hesap/eylemler.ts` çerezden istemci kurar, asıl kapı RLS.
- **Uç yok:** `apps/site`'ta `signIn*`, `signUp`, `resetPasswordForEmail`, `exchangeCodeForSession`, `verifyOtp`, `updateUser` yok (grep); `app/` altında `auth` yok; `/tr/auth/login` bugün `[...yakala]` ile 404. Rota tablosunda dört adres hazır, hepsi `noindex`.
- **Kök rota boşluğu:** `/auth/*` dilsiz kök rotası `proxy.ts`'te muaf değil: `/auth/callback` `/tr/auth/callback`'e 307 verir, oturum dönüşü kırılır.
- **Eski site:** `signInWithPassword`, `signUp` (`options.data {full_name, tenant_id}`), `resetPasswordForEmail`, `updateUser`, `exchangeCodeForSession`, Google, çıkış iki katman. Çalışan MFA kodu YOK. Hız sınırı GoTrue'ya emanet (A8). Kayıtta KVKK onayı ve onay tablosu YOK. Şifre: 8 + dört kural + sızmış şifre denetimi.
- **Veritabanı (migration dosyaları):** `user_profiles`, `tenants`, `tenant_roles`, `rate_limits`, `custom_access_token_hook`, `kvkk_data_subject_requests`; yeni kullanıcı tetikleyicilerinde **kiracı ataması gözden geçirilecek** (ayrıntı ALT-371 kartında, ayrı kart; depo herkese açık olduğundan burada yazılmaz). **`create table` olarak yok:** onay kaydı, davet, firma-kullanıcı-cari, giriş deneme/kilit.
- **Prod Auth şifre kuralı repoda:** `supabase/config.toml:99-106`: en az 8 + küçük + büyük + rakam + sembol.

## 2. İlkeler

1. **Tek kaynak Supabase Auth çerezi** (`@supabase/ssr`; eski site ile AYNI proje ve kullanıcı tablosu).
2. **Sunucuda `getUser` + `getClaims`; `getSession` ve `user_metadata` güvenilmez.** Rol ve kiracı yalnız `app_metadata`.
3. **Tek ortak ileti, sınırı dürüst:** uygulama katmanı hesap varlığını yalnız KENDİ arayüzünde saklar. Anon anahtar herkese açık olduğundan GoTrue doğrudan çağrılabilir; ileti, HIBP, onay kutusu ve oran sınırı yalnız arayüz yoludur. **Asıl kapılar Dashboard ayarları (§8) ve veritabanı tetikleyicileridir (§6).**
4. **Gizli veri günlüğe girmez:** şifre, düz e-posta, belirteç, `code`; günlükte yalnız hata kodu ve **HMAC** kısaltması (ortam sırrıyla; sabit tuz değil, depo herkese açık). Traefik ve Sentry erişim kayıtlarında callback sorgusu (`code`) maskelenir.
5. **DB'siz proxy:** veritabanı sorgusu yok; yalnız sınırlı, oran-sınırlı Auth yenilemesi (§3.2).
6. **Açık yönlendirme yok:** `next` yalnız sabit değer kümesinden (`reset-password`, `hesap`) ya da `/tr/`·`/en/` ile başlayan göreli yol; `new URL(next, kök).origin === kök`; ters eğik çizgi ve denetim karakterleri reddedilir; `/auth/*` hedefleri döngü olmasın diye dışlanır. **Tüm yönlendirme kökleri (callback, signout, redirectTo) tek yardımcıdan, ortam değerinden gelir**, `request.url`'den değil (vekil arkasında iç adres olur).
7. **Varsayılan hedef** `rotaAdresi('sabit','hesap',lang)` (`/en/hesap` iç yoldur, 404 verir).

## 3. Oturum kurulumu

### 3.1 Çerez
- Çerez adı SDK varsayılanı; kod sabitlemez. Okuma yalnız **tam proje anahtarı** ve `.0`/`.1` parçaları birleştirilerek yapılır (`sb-*` joker kalıbı `-code-verifier` ve eski sitenin `sb-claims-cache` çerezini yakalar); bozuk çerezde ağ çağrısı yapılmaz.
- Bayraklar (SDK varsayılanı: `httpOnly:false`, `sameSite:lax`, 400 gün, `secure` yok): `secure` canlıda **zorunlu**, sunucu/tarayıcı/proxy aynı `cookieOptions`. `httpOnly:true` bütün uçlar sunucuda olduğu için mümkün; eski site tarayıcı istemcisi bu çerezi JS ile okuduğundan aynı alan adında birlikte yaşama onu engeller → **K7**: geçişten sonra `httpOnly:true`; geçişe kadar belirteçsiz ayrı bayrak çerezi (§3.3) ve karar tarihi plana yazılır.

### 3.2 Oturum yenileme (proxy)
- `sb-*` (tam anahtar) çerezi yoksa dal hiç çalışmaz. Varsa erişim belirteci `exp`'i **yerelde** (imza denetlenmeden) okunur; kalan süre **120 sn'den az** ise yenilenir (SDK'nın kendi payı 90 sn: eşik ondan büyük olmalı, aksi hâlde Server Component yeniler, `setAll` yutulur ve yeni yenileme belirteci kaybolur; sabitin büyüklüğünü bir test kilitler).
- **Doğrulanmamış `exp`'in kötüye kullanımı (E1):** sahte, süresi geçmiş çerezle yenileme dalını tetikleyip ortak GoTrue IP kovasını (sunucu tek IP görünür: A8 1800/saat varsayımı artık tüm site için ortak) doldurmak engellenir: yenileme dalına **`x-real-ip` anahtarlı ayrı oran sınırı** (ayrı sabit uç literali); sınır aşılırsa yenileme yapılmaz, istek **anonim** devam eder, **çereze dokunulmaz**.
- **Çerez silme yalnız kesin retlerde** (`refresh_token_not_found`, `refresh_token_already_used`, `session_not_found` sınıfı). 429, 5xx, zaman aşımı, ağ hatasında istek anonim sayılır, çerez kalır (fail-closed olan yetki kararıdır, çerezin varlığı değil).
- **Zaman aşımı 2 sn:** Auth kesintisi statik vitrini bekletmesin.
- Yenilenen çerez **aynı isteğe de** yazılır (`request.cookies.set` + `NextResponse.next({ request })`) ve 307/308/404/410 dönüşlerine taşınır (test yazılır).
- `Set-Cookie` taşıyan her yanıt `Cache-Control: private, no-store` alır (SDK `setAll` ikinci parametresi); `next.config` başlıklarıyla hangisinin kazandığı ölçülür.
- Kural 12 farkı: Auth HTTP çağrısı DB sorgusu değildir; `exp` kapısı ve oran sınırıyla nadirdir; cetvele yazılır, `sunucu.ts` yorumu doğrulanır.
- E1 bu maddelerle kapanmadan aşama 1 uygulanmaz. GoTrue'ya gerçek istemci IP'si iletme (gizli anahtar gerektirebilir, "yeni sitede gizli anahtar yok" kuralıyla çelişir) ayrı karar: **K8**.

### 3.3 Statik sayfalarda oturum görünümü (GB-17)
- Üst çubuk için `layout`'ta `cookies()` OKUNMAZ (vitrin ISR'ı dinamiğe düşer; kural 5, URN-25).
- Tarayıcı istemcisi `autoRefreshToken:false`, `detectSessionInUrl:false` (SDK tarayıcıda varsayılan açık: `getSession` ağa çıkıp proxy ile yarışır). Oturum görünümü **belirteçsiz bayrak çerezinden** (`vh-oturum=1`, sunucu eylemi/proxy yazar, kimlik taşımaz) okunur; sunucu HTML'i her zaman "Giriş yap" basar, hidrasyondan sonra "Hesabım". Titreme kabul; edilmezse yalnız üst çubuk ayrı dinamik parça (ölçülerek).

## 4. Uçlar

Tümü **sunucu eylemi** (`app/[lang]/(vitrin)/auth/eylemler.ts`, `hesap/eylemler.ts` kalıbı) ya da dilsiz kök **route handler**; istemciden doğrudan `supabase.auth.signIn*` YOK. **Sınır:** bu, GoTrue'nun doğrudan çağrılmasını engellemez (§2-3). Sunucu eylemi HTTP durum/`Retry-After` ayarlayamaz: 429 testleri sonuç nesnesiyle ifade edilir; durum kodu gereken yerde route handler.

| Uç | Davranış | Güvenlik |
|---|---|---|
| Giriş | `signInWithPassword`; başarı → `next` (§2-6) ya da `rotaAdresi('sabit','hesap')`; yok/yanlış/kapalı aynı ileti `gr.h-giris` (yeni anahtar). `email_not_confirmed` şifre DOĞRULANDIKTAN sonra dönüyorsa (ölçülecek) "e-postanızı doğrulayın, yeniden gönder" gösterilir (sızıntı değil); aksi hâlde ortak iletiye herkese görünen "doğrulama e-postasını yeniden iste" yolu | §5 oran sınırı + üç eylemde ortak süre tabanı (aşağıda); GoTrue hata metni istemciye geçmez |
| Kayıt | **ÖN KOŞUL: Dashboard'da e-posta onayı AÇIK** (kapalıysa `signUp` oturum döner ve mevcut e-postada `user_already_exists` verir: varlık sızar, e-posta sahipliği kanıtlanmaz, başkası adına KVKK başvurusu açılabilir). Şifre kuralı (§7) `signUp`'tan ÖNCE sunucuda denetlenir, ihlalde açık ileti (varlık sızdırmaz, aksi hâlde zayıf şifre sessizce reddedilir ve e-posta hiç gelmez). `full_name` uzunluk sınırı, bağlantı/denetim karakteri reddi. Yanıt her zaman "doğrulama e-postası gönderildi" | `user_metadata`'ya yalnız `full_name` ve onay belgesi/sürümü (§6); kiracı/rol YAZILMAZ |
| Çıkış | `POST /auth/signout` (dilsiz route handler): olağan düğme `scope:'local'`; ayrı "tüm cihazlardan çık" `global`. Çıkıştan sonra erişim belirteci `exp`'e (≤1 saat) kadar RLS'te geçerli kalır: bilinen sınır | `Origin` yoksa/`null` ise RED, `Sec-Fetch-Site: same-origin` ikinci sinyal; yanıt `no-store` |
| Şifremi unuttum | `resetPasswordForEmail` (redirectTo ortamdan); her zaman aynı ileti; e-posta ekranda yankılanmaz (GS-13 `{e}` yankısı kalkar, Tasarım onayı) | §5; **bağlantı aynı tarayıcıda açılmalı** (PKCE doğrulayıcısı isteyen tarayıcıdadır): bu sınır ileti metnine yazılır ("aynı tarayıcıda açın"); alternatif `token_hash` + `verifyOtp` (GET belirteci tüketmez, ara ekranda POST, hesap e-postası gösterilir) K6'da değerlendirilir |
| `/auth/callback` | PKCE `?code=` → `exchangeCodeForSession`; **kurtarma kararı adres parametresinden değil `redirectType === 'recovery'` sonucundan**; `next` sabit küme; `?error` giriş sayfasında ileti. **Hash (implicit) akışı plandan ÇIKTI** (SDK ve `@supabase/ssr` implicit'i reddeder; elle `setSession` oturum sabitlemeye açar) | `proxy.ts` matcher muafiyeti ZORUNLU (`/auth/callback` ve `/auth/signout`; `lib/dil-oneki.ts` `MUAF_ILK_PARCALAR`'a `auth` ikinci savunma); yanıt `no-store`, `Referrer-Policy: no-referrer`; `code` günlüğe girmez |
| Şifre yenile | `updateUser({password})`. **Yalnız kurtarma oturumu:** callback kurtarma değişiminde kısa ömürlü (10-15 dk), `httpOnly`, imzalı, kullanıcı kimliğine bağlı, **tek kullanımlık** işaret çerezi yazar; eylem bunu şart koşar (sıradan/çalınmış oturumla eski şifre sorulmadan değişim engellenir). Başarıda `signOut({scope:'others'})` (hata yutulmaz, günlüğe) ve "şifreniz değişti" bildirim e-postası; sonrası "Girişe git" (GS-61) mı oturum açık mı: K9 | işaret yoksa "süresi dolmuş" hâli; şifre günlüğe girmez |
| Google | `signInWithOAuth` → `/auth/callback`; sağlayıcı Dashboard'da kapalıysa düğme çizilmez | Google ile gelen kullanıcı onaysızdır: ilk girişte onay adımı (§6) |

**Çıkış ucu uygulandı (23 Aralık, aşama 2a):** `POST /auth/signout` (`lib/yetki/cikis.ts`), çerezsiz istemciyle `auth.admin.signOut(jwt, kapsam)`, göreli `Location`, uç oran sınırı (IP başına 10 dk'da 20; aşılırsa yalnız sunucu iptali atlanır, yerel çerez silme sürer). **Bilinen sınır:** süresi dolmuş erişim belirteciyle yerel çıkışta sunucudaki oturum (yenileme belirteci) iptal edilmez (uç proxy yenilemesinden muaf; çerez `httpOnly` olmadığından K7 geçişine kadar sürer); günlüğe `cikis-sunucu-iptali-yok` yazılır. `?cikis=hata` (tüm cihazlardan çıkış yapılamadı, çerez kaldı) ve `?cikis=giris` (bu oturum sunucuda yok, diğer cihazlar çıkarılmadı, yeniden giriş gerekir) iletileri **çıkış düğmesiyle aynı PR'da** (Satış ekranı) gelir; çıkış düğmesi gövdesiz `<form method="post" action="/auth/signout">` olmalıdır (GET bağlantı değil).

**Ortak süre tabanı:** giriş, kayıt, şifre-unuttum üçünde hata/başarı yolları aynı alt süreyi (1-1,5 sn + küçük rastgelelik) bekler; 429 dahil bütün GoTrue hataları aynı sonuca iner. `after()` ile arka plana atma YOK (PKCE doğrulayıcı çerezi yazılamaz). CI'da gecikme eşiği testi kararsızdır: sahte saatle "taban uygulandı" testi.

**Başlıklar ve sayfa kuralları:** auth sayfaları `HTML_OZEL_KAYNAKLARI` içinde (private, no-store), noindex, `frame-ancestors 'none'`. **`Referrer-Policy`: sayfalarda `same-origin`** (adreste belirteç yok; `no-referrer` klasik form gönderiminde `Origin: null` yapar ve Server Action reddi/CSRF denetimi sorunu doğurur; `allowedOrigins`'e `null` EKLENMEZ: sandbox iframe de `null` gönderir). `no-referrer` yalnız callback yanıtında. Satış'a şart: formlar `method="post"` ya da `action={eylem}` (hidrasyondan önce Enter şifreyi adrese ve günlüğe düşürmesin); testle: çizilen HTML'de form GET değil; e2e'de JS kapalı giriş gönderimi.

## 5. Hız sınırı

- **Katmanlar:** GoTrue limitleri yeni sitede tek IP altında paylaşılır (E1): "asıl savunma" DEĞİL, ortak kaynak. Asıl savunma: uygulama katmanı + Dashboard ayarları.
- **Uygulama katmanı:** `lib/yetki/oran-siniri.ts` bugün `(ayar, basliklar)` imzalı, anahtar yalnız `x-real-ip`, `uc` sabit literal (64 uç tavanı), her istek sayılır: e-posta anahtarı veremez. Eklenecek: yardımcıya açık bir **`anahtar`** girişi (test + Y25 cetvel satırıyla).
- **Sert e-posta kilidi KALDIRILDI (E2):** "e-posta başına 5/15 dk, doğru şifre de reddedilir" başkasının hesabını kilitletir (saldırgan yöneticinin e-postasıyla 5 istek atar; kendisi anon anahtarla GoTrue'ya doğrudan gidip kilidi atlar). Yerine: anahtar **HMAC(e-posta) + IP (/64)** çifti ve IP başına genel sınır (giriş/kayıt/şifre-unuttum için ayrı uç literali, IP başına 10/15 dk); yalnız e-postaya bağlı sayaç reddetmez, gecikme ya da günlük uyarısı üretir.
- **Sınır (dürüst):** bellek içi sayaç tek konteynerde çalışır; süreç yeniden başlarsa sıfırlanır; çok örnekte etkin sınır × örnek sayısı. Paylaşımlı sayaç (Postgres `rate_limits`) ayrı kart. `oran-siniri.ts:30`'daki "ÖLÇÜLMEDİ" yorumu bayat (ALT-333 ölçtü).
- CAPTCHA v1'de YOK (A9). İleti "çok fazla deneme, daha sonra deneyin" (dakika sayısı yazılmaz, GB-3).

## 6. KVKK onayı ve kiracı

- **Gereksinim:** kayıt formunda **ayrı** iki öğe: aydınlatma metni bağlantısı (bilgilendirme, kutusuz) ve üyelik sözleşmesi/açık rıza kutusu (aydınlatma rıza değildir; belge adları ve metinleri MEVZUAT'tan ayrı ayrı; hukuki yargı MEVZUAT'ındır).
- **Tablo `kullanici_onaylari`** (migration): `user_id`, **`tenant_id` (kural 12; `user_profiles.tenant_id`'den türetilir, istemciden alınmaz)**, `belge` (CHECK listesi), `surum`, `onaylandi_at`, `kaynak`; **IP yok**; `(user_id, belge, surum)` tekil. RLS: `authenticated` yalnız SELECT (`user_id = auth.uid() AND tenant_id = jwt_tenant_id()`); UPDATE/DELETE **tetikleyiciyle yasak** (service_role RLS'i atladığı için yalnız RLS yetmez); hesap silinince davranış (CASCADE kanıtı da siler) MEVZUAT'tan saklama süresiyle kararlaştırılır.
- **Yazma yolu (E3):** `service_role` yeni sitede yasak (`ortam.ts`, `kaynak-kapisi.test.ts`); `SECURITY DEFINER` + `revoke … from anon` yolu e-posta onayı açıkken çağıran `anon` kaldığı için çalışmaz; anon'a açmak herkese başkası adına kanıt uydurtur. **Çözüm:** `auth.users` INSERT **tetikleyicisi aynı işlemde** yazar (`handle_new_user_profile` kalıbı): `signUp` `options.data` yalnız belge+sürüm taşır; tetikleyici sürümü sunucudaki geçerli sürüm listesine karşı denetler, zamanı `now()` ile kendisi yazar; kullanıcı sonradan `user_metadata`'yı değiştirse satır değişmez. Atomiktir (kayıt başarılı + onay düştü olmaz, sahte `user.id` FK hatası ile varlık sızmaz).
- **Onaysız gelenler** (doğrudan GoTrue kaydı, Google, eski site üyeleri): ilk girişte onay adımı; `authenticated` rolüne açık, `auth.uid()` kullanan, `user_id` parametresi ALMAYAN RPC (`revoke … from public, anon`).
- **Zorunlu KVKK kutusu (23 Aralık, OPS; prototip kayıt ekranı "KVKK aydınlatma metnini okudum.", metne bağlantılı):** onayın **zamanı ve metin sürümü** yukarıdaki `kullanici_onaylari` satırında saklanır (`onaylandi_at` tetikleyicide `now()`, `surum` sunucudaki geçerli sürüm listesinden). **Mevcut tabloda yer ölçüldü (23 Aralık, yalnız okuma, canlı şema):** kayıtlı kullanıcı için onay kolonu yok (`user_profiles`: id, role, full_name, phone, created_at, updated_at, organization_id, tenant_id); benzer kolonlar başka işe ait (`satis_talep.kvkk_onay_zamani` + `kvkk_aydinlatma_surumu` satış talebine, `contact_messages.kvkk_consent`/`consent_at` iletişim formuna, `venthub_orders.legal_consents` siparişe bağlı). Kolon eklemek yerine **tek tablo** (`kullanici_onaylari`) önerisi geçerli: onay belge+sürüm başına çok satırdır, `user_profiles`'a sığmaz ve yeni sürümde kanıt silinmez. Ayrı migration açılmaz; K1 migration'ı (aşama 3) ile gelir. **Kutu işaretsizken kayıt gönderilmez:** istemcide gönder düğmesi kapalı, **sunucu eyleminde de** denetlenir (alan yok ya da `true` değil → kayıt `signUp`'a hiç gitmez, tek ortak iletiyle döner; varlık sızmaz). Giriş denemesi iletisi tektir (ortak `gr.h-giris`), formda e-posta yankı alanı yoktur.
- **Kiracı ataması:** kayıt sırasında kiracının nasıl atandığı gözden geçirilecek; ayrıntı ve düzeltme ayrı kartta (ALT-371 kartı + ayrı kart), burada yazılmaz. `auth-account-standard.md` A10 satırı o kartla birlikte düzeltilir.
- **Migration gerekir: EVET** (tablo + tetikleyiciler + RPC; kiracı ataması düzeltmesi ayrı kartta). Kural 13: yalnız Recep sözüyle birleşir; PR gövdesinde `⚠ MIGRATION İÇERİR`; `database.types.ts` aynı saatte; şema tabanı aynı gün; `create-migration` kapıları (NOT VALID kalıbı, REVOKE, golge DB).

## 7. Şifre kuralı

Prod Auth sunucu kuralı (`supabase/config.toml`): en az 8 + küçük + büyük + rakam + sembol. Ekran bunu söyler ("en az 8 karakter" yazıp `parola123`'ü sunucuda sessizce reddettirmek yok); aynı kural (`src/utils/passwordRules.ts` ile) kayıtta ve kurtarmada `signUp`/`updateUser`'dan ÖNCE sunucu eyleminde denetlenir, ihlalde açık ileti. Sızmış şifre denetimi: HIBP k-anonim aralık sorgusu sunucuda (tam şifre dışarı çıkmaz). **K5 kapandı (öneri):** eski site politikası; şartnamedeki "8 karakter" ekran metni bu kurala göre Tasarım'la düzeltilir.

## 8. Ölçülecekler (uygulamadan ÖNCE; Dashboard salt okuma)

1. **E-posta onayı: AÇIK, kayıt açık (OPS ölçtü, 22 Aralık, Dashboard salt okuma; aşama 3 ön koşulu karşılandı).** Hâlâ ölçülecek: `email_not_confirmed` şifreden sonra mı dönüyor.
2. Redirect allowlist: tam adres `https://venthub.com.tr/auth/callback`, önizleme `https://yeni.venthub.com.tr/auth/callback` (joker YOK; geçişten sonra önizleme kaldırılır).
3. GoTrue limitleri ve **sunucu IP'sine göre yeniden hesap** (E1); "secure password change" ayarı.
4. **Google sağlayıcısı: AÇIK (OPS ölçtü, 22 Aralık).** MFA (TOTP) etkin mi: ölçülmedi (v1 dışı, K2).
5. Çerez uyumu: eski sitede girilmiş oturum yeni sitede `getUser` verir mi (alan adı geçişinden sonra; önizlemede ayrı alan adı).
6. Yeni kullanıcı tetikleyicilerinin (`user_profiles` dahil) canlıdaki hâli (ayrıntı kartta); `tenant_roles`, davet, firma-kullanıcı tabloları (ALTER ile) var mı.
7. Next 16.5.1'in `Origin: null` davranışı (kurulu kod 15.5.28'di); JWT `amr` içinde `recovery` değeri; yüzde kodlu yol (`/tr/tekl%69f`) başlık eşlemesi.

## 9. Test ve kapılar

- Sunucu eylemi: tek ileti (yok/yanlış/kapalı aynı metin ve durum), açık yönlendirme (`//evil`, `https://`, `/\evil`, `/auth/*` döngüsü), onaysız kayıt reddi, şifre kuralı açık ileti, oran sınırı sonuç nesnesi, sahte saatle süre tabanı.
- Proxy: sahte süresi dolmuş çerezle N istek → Auth çağrısı sınırlı; yenilemede 429/5xx → çerez silinmez; kesin ret → silinir; yenilenen çerez 307/308/404/410 dönüşlerinde taşınır; eşik > SDK payı (120 > 90) kilitli; `Set-Cookie` yanıtı `private, no-store`.
- Conformance: `INV-YENI-SITE-AUTH-CALLBACK-1` (matcher `/auth/callback` ve `/auth/signout`'u dışlar); auth sayfaları `HTML_OZEL_KAYNAKLARI` + `same-origin`/`no-referrer` doğru yerde + noindex + `frame-ancestors`; form GET değil; `service_role` istemciye girmez (mevcut).
- Güvenlik senaryoları: başka IP'den 5 yanlış giriş → doğru şifre yine geçer; sıradan oturumla şifre yenile → reddedilir; `next=reset-password` → yenileme sayfası; İngilizce girişte varsayılan hedef `/en/account`.
- Sabotaj: callback muafiyeti, tek ileti ayrıştırması, `next` kontrolü, kurtarma işareti şartı kaldırılır → hepsi kırmızı.
- e2e (CI duman): iki dilde giriş sayfası 200, yanlış şifre tek ileti, callback `?error`, JS kapalı giriş gönderimi.
- Kanca/kapı etkisi: yok (yalnız `apps/site` ve test); migration yalnız §6.

## 10. Kararlar (OPS üzerinden) ve aşamalar

- **K1 KVKK migration (§6):** tablo + tetikleyiciler + RPC; Recep onayı (migration = prod); OPS: aşama 3'e kadar bekler, migration PR'ı hazır olunca OPS Recep'e sorar. Aydınlatma/rıza metinleri MEVZUAT'tan şimdiden istenir.
- **K2 Çalışan 6 haneli kod: v1'de YOK (OPS kararı); DÜZELTME 26 Aralık:** 22 Aralık metni "panel girişi kapalı kalır, giriş uçları açılınca panelin kendiliğinden açılmadığını bir test kilitler" diyordu; GERÇEK: `panelKapisi` (apps/site/lib/yetki, #2876, 11 Aralık) hiçbir kapalı bayrağı taşımaz, kapı **şifre + yönetici rolü**dür ve giriş uçları açılınca (ALT-371 2b, #3470) panel rolü olan hesaba açıldı; "kapalı kalır" testi YOKTUR. Panel kapısı bilinçli olarak olduğu gibi bırakıldı (OPS, 26 Aralık: panel kullanımda). Çalışan kodu (Supabase MFA TOTP, aal2) = kart ALT-472 (plan: docs/plans/yeni-site-mfa-plani-2026-12-26.md); zorunluluk açılana dek kapı yalnız şifre + rol.
- **K3 Hesap türü çözümü/hesap seçimi (GS-27..30): v1 DIŞI (OPS kararı); 26 Aralık'ta SIRAYA ALINDI (Recep isteği):** dilim 1 = kart ALT-471 (şifre doğrulandıktan sonra panel yetkisi olan kişiye Yönetim paneli / Kişisel hesap seçimi; hesap türü şifre doğrulanmadan söylenmez, `next` korunur, yetki sunucudan okunur).
- **K4 Google: kayıtta ve girişte aynı, prototipteki gibi (OPS kararı).** Sağlayıcı açık (§8-4).
- **K5 Şifre: kabul (OPS kararı)**; ekran metni sunucu kuralını söyler (§7), Tasarım'a iletilir.
- **K6 "Yeni bağlantı iste"/`/forgot-password`: ayrı sayfa (OPS kararı); `token_hash` + `verifyOtp` TERCİH edilir** (başka cihazda açılan bağlantı da çalışır; GET belirteci tüketmez, ara ekranda POST ile doğrulanır, ara ekranda hesap e-postası gösterilir). Bir engel ölçülürse PKCE'ye dönülür ve buraya yazılır.
- **K7 Çerez httpOnly: alan adı geçişinden sonra (OPS kararı).** **K8 GoTrue'ya gerçek IP iletme: HAYIR** (gizli anahtar yeni siteye girmez; IP sınırı §3.2/§5 yeter). **K9 Kurtarma sonrası: prototipteki gibi "Girişe git" (GS-61); kurtarma oturumu kapanır** (§4).
- Tasarım'a tek mesajla (OPS emri): GS-13 `{e}` yankısı kalkar; GS-24 "önizleme kodu" kodlanmaz; K5 ekran metni (sunucu şifre kuralı); yeni `gr.h-giris` (ortak giriş hata iletisi) anahtarı; genel "Yükleniyor…" anahtarı (`tx.yukleniyor-genel` önerisi).

**Aşamalar (her biri ayrı küçük PR; ALTYAPI uçlar, Satış ekran). OPS onayı 22 Aralık: aşama 1 ve 2 ONAYLI; sıra: durum sayfaları → canonical/hreflang → aşama 1 (birleşmeden önce security-reviewer farkı okur) → aşama 2:**
1. proxy: `/auth/*` muafiyeti + oturum yenileme (§3.2, E1 maddeleri) + testler. Ekransız.
2. Uçlar: giriş, çıkış, callback, şifre-unuttum, şifre-yenile, **önbellek/`no-store` başlıkları uçlarla birlikte** (migration yok).
3. Kayıt ucu + KVKK/kiracı migration'ı (K1 ve §8-1 ön koşulu sonrası; migration'lı PR).
4. Ekranlar (Satış): GS-1..64 uçlara bağlanır.
5. Ayrı kartlar: MFA/çalışan kodu, hesap seçimi/davet, paylaşımlı oran sınırı, tarayıcı çerezi httpOnly.

## 11. Hüküm (security-reviewer, 22 Aralık, salt okuma) ve işlenenler

**v1 hükmü: 3 engelleyici** (E1 sahte çerezle ortak GoTrue kovasını doldurup girişi/yenilemeyi durdurma; E2 e-posta kilidi mağduru kilitler, saldırganı durdurmaz, yardımcı da e-posta anahtarı veremez; E3 KVKK satırı yazma yolu çalışmıyor). **Hepsi v2'de kapatıldı** (§3.2, §5, §6). 22 önemli ve 10 düşük bulgunun hepsi plan metnine işlendi: oturum/proxy (Ö1-Ö6 → §3), hesap varlığı ve zamanlama (Ö7-Ö11 → §2-3, §4, §7), callback/kurtarma/yönlendirme (Ö12-Ö17 → §2-6, §4), CSRF ve Origin (Ö18-Ö19 → §4), KVKK/kiracı (Ö20-Ö22 → §6), D1-D10 (§2-4, §5, §10-K2). Reviewer sınırı: hiçbir şey çalıştırmadı, canlıya bakmadı; PLAUSIBLE etiketli maddeler §8'de ölçülecek (E1 limit değeri, Ö1 etkisi, Ö7, Ö9, Ö10, Ö13 `amr`, Ö18 Next 16 davranışı, D7).
**Kalan zayıf noktalar (bilinçli):** bellek içi oran sınırı çok örnekte zayıf; GoTrue doğrudan çağrılabilir (§2-3); statik sayfada oturum görünümü titremesi; iki site çerez uyumu ölçülmedi; çıkıştan sonra erişim belirteci `exp`'e kadar geçerli. v2 yeniden okuma: OPS ister ya da aşama 1 başlamadan önce.
