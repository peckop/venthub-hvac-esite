# Yeni site: giriş kod adımı (6 hane) şartnamesi, ALT-472 aşama 1

Kanban: ALT-472 · Tarih: 26 Aralık 2026 · Cetvel: `docs/standards/yeni-site-sayfa-yapim-standard.md`, `docs/plans/yeni-site-giris-oturum-plani-2026-12-22.md` (K2), `docs/plans/yeni-site-mfa-plani-2026-12-26.md` (aşamalar, aşama 3 koşulları). Bu belge **şartnamedir**: kod yok, canlı ayar, veritabanı ve hesap değişikliği yok. Onaydan sonra kod; ölçüm (1366 ve 375) TASARIM'ındır.

Kaynak: prototip `vitrin/templates/_kart/giris.js` (53 satır) ve `vitrin/templates/giris/Giris.dc.html` (91 satır), önizleme yayınından okundu (26 Aralık 2026). Sütun "bugün arka ucu" = yeni sitede bu davranışı destekleyen kod ya da canlı altyapı.

## 1. Prototipten satır numaralı döküm

| Prototip | Davranış | Bugün arka ucu (yeni site / canlı) |
|---|---|---|
| giris.js:2 | Çalışan e-postası → 6 haneli kod (ayrı adım) → panel; birden çok hesap varsa kodun ardından hesap seçimi | Sıra ALT-471'de "şifre → hesap seçimi" (PR #3975). **Kod adımı yok.** `aal` kavramı `apps/site` içinde hiçbir yerde okunmuyor (ölçüldü) |
| giris.js:3 | Aynı e-postada 5 hatalı deneme → 15 dk kilit; hesap türü şifre doğrulanmadan gösterilmez | Şifre tarafı var (ALT-471, `eposta-kilidi.ts`); kod tarafında paylaşım kuralı yok (§3 madde 5) |
| giris.js:4 | Önizlemede kod üretilip kartta gösterilir; canlıda `mfa.challenge` + `verify`, TOTP 30 sn | Önizlemeye özgü kısım yeni sitede **yoktur ve yazılmaz**. Supabase SDK işlevleri var (belgeden doğrulandı: plan §2); `challengeAndVerify` belgesi ölçülmedi |
| giris.js:10 | `ESIK=5`, `SURE=15 dk` | Aynı sabitler `eposta-kilidi.ts`'te; kod sayacı için §3 madde 5 |
| giris.js:23 | Çalışan hesabı `kod:true` taşır | `panelKarari` = 'gec' çalışan demek; kod adımının tetikleyicisi rol değil **faktör varlığıdır** (`nextLevel = aal2`), §2 madde 1 |
| giris.js:31 | `kodUret`: kod sunucuda üretilir, `sessionStorage`'a yazılır | Yeni sitede kod **uygulamadan** gelir (TOTP); sunucu kod üretmez, saklamaz |
| giris.js:39 | Hesaplarda `kod:true` olan varsa `adim:'kod'` | Girişte `getAuthenticatorAssuranceLevel`: `nextLevel='aal2'` ve `currentLevel='aal1'` ise kod adımı |
| giris.js:42 | `kodYenile` (yeni kod üret) | **Karşılığı yok** (§4 madde 2) |
| giris.js:44-49 | `kodDene`: kilit kontrolü; 6 hane biçimi (`kod-eksik`); doğruysa hesap ya da son; yanlışsa sayaç, kalan deneme ya da kilit | `challenge` + `verify`; hatalı kodda `kod` hatası ve kalan sayı bizim sayaçtan (Supabase hata ayrıntısı vermez) |
| giris.js:47 | Kod doğruysa hesap listesi tek ise `son`, çok ise `hesap` | `hesapListesiKur` ALT-471'de var; kod sonrası aynı akışa bağlanır |
| giris.js:51 | `bitir`: sayaç ve kod temizlenir, seçilen hesap oturuma yazılır | Kod doğrulanınca sayaç sıfırlanır; hesap işareti çerezi (`vh-hesap`) **kod doğrulanmadan yazılmaz** |
| Giris.dc.html:10, 71 | Dört adımlı sütun: giriş, kod, hesap, son; etkin adım vurgusu | Adım sütunu var (`auth-serit.tsx`); "Adım 2" metni sözlükte hazır (`gr.a2-a`, `gr.a2-b`) |
| Giris.dc.html:24 | Kod formu: başlık `gr.kod-baslik`, ipucu `gr.kod-ipucu`, e-posta satırı | Sayfa yok; sözlük anahtarları var |
| Giris.dc.html:26, 66, 78 | Kutu başlığı + geri sayım ("30 sn") `30 - (now/1000 % 30)` | Saf görsel ipucu; sunucuya bağlı değil. İstemci saatiyle hesaplanır (render'da `Date.now` lint ile yasak, efekt ya da sayaç bileşeni gerekir) |
| Giris.dc.html:26, 79 | Altı ayrı kutu (`inputMode=numeric`, `autoComplete=one-time-code`), tek rakam, otomatik ilerleme | İstemci bileşeni; sunucuya 6 haneli düz metin gider |
| Giris.dc.html:79 | Telefon kod önerisi/yapıştırma: 6 rakam tüm kutulara; Backspace önceki kutuya; oklar | Aynen alınır (erişilebilirlik; `Giris.dc.html:80` yapıştırma) |
| Giris.dc.html:56 | Hatalı kod/kilit: kutular boşalır, odak ilk kutuya; `role=alert` | Aynen |
| Giris.dc.html:28 | "Kodu Onayla" düğmesi; kilitliyken pasif; kutular da pasif | Aynen |
| Giris.dc.html:29, 82 | Önizleme kodu kartta (`onizlemeKod`) | **Yazılmaz** (yalnız önizleme) |
| Giris.dc.html:30, 84 | Alt satır: "← geri" ve "Kod sıfırlama" | "Geri": mevcut çıkış yolu (`signout?donus=giris`, ALT-471). "Kod sıfırlama": §4 madde 2 |
| Giris.dc.html:45-46 | Hesap kartından "kod adımından sürsün" akışı | Yeni sitede karşılığı oturumdur (kod adımı `aal` durumundan gelir, saklı durum gerekmez) |

## 2. Davranış kararı

1. **Tetikleyici faktör varlığıdır, rol değil.** Şifre doğru ve `getAuthenticatorAssuranceLevel()` = (`aal1`, nextLevel `aal2`) ise kod adımı. Faktörü olmayan yönetici bugünkü gibi girer (aşama 1 isteğe bağlı). Canlıda panel rollü 3 hesabın doğrulanmış faktörü 0'dır (ölçüldü, ALT-472 notu): **faktör kurulmadan kod adımı canlıda hiç görünmez.**
2. **Dürüst sınır: aşama 1'de kod adımı güvenlik kazancı getirmez.** Planın tablosu gereği aşama 1'de `panelKarari` değişmez; şifre sonrası oturum `aal1` olarak kurulur ve kapı onu geçirir. Kod adımını atlayıp doğrudan `/panel` adresine giden bir kullanıcı içeri girer. Kazanç aşama 3'te (`aal2` kapısı) gelir. Aşama 1'in değeri akışı, ekranı ve sayaçları üretimde denemektir; bu şartname bunu bilerek böyle yazıyor, "daha güvenli" diye sunulmaz.
3. **Kod sonrası sıra:** doğru kod → hesap listesi (`hesapListesiKur`) → tek ise hedef, çok ise `hesap-sec`. `vh-hesap` çerezi kod doğrulanmadan yazılmaz. `next` korunur ve `guvenliHedef`'ten geçer.
4. **Sayfa:** `/{dil}/auth/kod` (sunucu bileşeni, oturum şart; oturumsuz ya da `aal2` zaten sağlanmışsa girişe/hedefe döner). Yeni rota rota tablosuna (`lib/rota/site-eki.ts`), `e2e/sayfalar.ts`'e (VERI_ISTEYEN_SABLONLAR) ve proxy alt ad tablosuna birlikte girer: ALT-471'de hesap-sec için yaşanan eşlik testi kırmızısı tekrarlanmaz.
5. **Çıkış** kod adımında da oturumu ve `vh-hesap`'ı siler ("← geri").
6. **Erişilebilirlik:** altı kutuya `aria-label` (`gr.kod-hane`), grup etiketi (`gr.kod-kutu`), hata `role=alert`, yeni kod bildirimi `role=status`.

## 3. Sert kurallar (denetçi bunları okur)

1. Kod hesap türünü sızdırmaz: sayfaya yalnız şifresi doğrulanmış, oturumu açık kişi gelir; aynı hata iletisi ve aynı biçim.
2. Karar sunucuda: istemci "kod doğru" diyemez. `verify` sunucu eyleminden çağrılır; oturum çerezi güncellemesi yalnız başarıda yapılır.
3. Hatalı kod: oturum `aal1` kalır, sayaç artar, "kalan deneme" gösterilir (`gr.h-kod`); eşikte kilit (`gr.h-kilit`) ve kutular pasif.
4. Kod eksik/biçimsiz (6 rakam değil): sunucuya gitmeden `gr.h-kod-eksik`; sunucu da aynı kontrolü yapar.
5. **Sayaç anahtarı:** şifre kilidiyle **aynı e-posta sayacı** (prototip giris.js:14, 45-48 tek `KD` kaydı kullanır) ve ayrıca kullanıcı kimliği anahtarlı kod sayacı (plan aşama 3 koşulu 6: yalnız IP'ye bağlı olmaz). Bellek içi/süreç başına sınır ALT-471'dekiyle aynı bilinen eksiktir. **Karar OPS'un:** tek ortak sayaç mı (prototip), ayrı kod sayacı mı.
6. Kod doğrulama eylemine `oranSiniri` ayrıca uygulanır (kalıp: hesap-sec 30/15 dk); Supabase challenge/verify sınırı belgeden alınır ve ölçülür.
7. Yetki `app_metadata`/doğrulanmış kimlikten; `raw_user_meta_data` yasak (kural 12). `aal` okuması tek yerden olur (`panelKarari`'nın yanındaki işlev); ikinci okuma yazılmaz.
8. Hata yolları: `listFactors`/`challenge` ağ hatası, faktör bulunamadı, faktör doğrulanmamış (yarım kurulum), challenge süresi dolmuş, Supabase 429: hepsi ortak sunucu hatası; giriş **açık bırakılmaz** (aşama 1'de kapı yine açık olduğu için bu, kullanıcıyı kod adımında tutar, panele düşürmez).

## 4. Bugün olmayan ya da karar gerektiren parçalar

1. **Faktör kurulum ekranı prototipte bulunamadı** (QR, giriş anahtarı, ilk kod): `Giris.dc.html` ve `giris.js` yalnız doğrulama adımını çizer. Kurulum olmadan kod adımı canlıda hiç tetiklenmez. Önce prototipte karşılığı aranır (Hesap/Ayarlar şablonları, ölçülmedi); yoksa TASARIM'dan ayrı şartname gerekir. Bu şartnamenin kapsamı dışındadır.
2. **"Kod sıfırlama" (giris.js:42, Giris.dc.html:30, 83):** prototipte yeni kod üretir ve "firma yöneticinize iletildi" der. Canlıda karşılığı yoktur: son kullanıcı API'sinde kurtarma kodu yok; yönetici silmesi (`auth.admin.mfa.deleteFactor`) kodda ve belgede **ölçülmedi** (plan aşama 3 koşulu 1). Öneri: düğme dilim 1'de **çizilmez**; yerine yalnız "telefonuma erişemiyorum" metni olmadan bırakılır. Karar TASARIM/OPS'un; uydurma bildirim ("yöneticinize iletildi") yazılmaz.
3. **Canlı Supabase TOTP ayarı ölçülmedi** (dashboard salt okuma); belge varsayılan açık der. Ölçülmeden kod yazılabilir, canlıda açılmadan önce ölçülür.
4. **`getClaims` içinde `aal` var mı** ölçülmedi; yoksa `getAuthenticatorAssuranceLevel` (ağ çağrısı) kullanılır. Uygulamadan önce kapatılacak soru.
5. **Google girişi** kod adımını atlar (aşama 3 öncesi karar; giriş hesap seçimini de atladığı gibi).
6. **E2E yönetici hesabı**: aşama 1'de etkilenmez (faktörü yok, kod adımı çıkmaz). Aşama 3'te ayrı çözüm gerekir (plan koşulu).

## 5. Canlı ayar, veritabanı ya da hesap değişikliği gerektirenler (OPS Recep'e sorar; bu işte yapılmaz)

- Canlı Supabase'de TOTP'nin etkin olduğunun ölçülmesi/açılması (dashboard).
- Panel rollü hesaplara faktör kurdurmak (her yönetici kendi cihazıyla; en az iki faktör kuralı aşama 2-3).
- `deleteFactor` yolunu canlıda tek test hesabıyla denemek (aşama 3 koşulu 1).
- Aşama 3: `panelKarari` içinde `aal2` zorunluluğu ve restrictive RLS migration'ı (migration = prod, yalnız Recep onayıyla birleşir).

## 6. Dosya ayrımı

- ALTYAPI: `apps/site/lib/yetki/**` (kod eylemi, `aal` okuması, sayaç), `apps/site/app/auth/**`, `auth/kod` sayfası ve eylemi, rota tablosu satırı, proxy eşliği.
- TASARIM/URUN: altı kutulu bileşenin görünüşü ve ölçümü; adım sütunu metinleri. Tek uygulayıcı; bağımsız doğrulayıcı ve `security-reviewer` okur; `mutasyon-testi` (aşama 3 için plan §5'teki `aal2` karşılaştırması).
- Bağımlılık: #3975 (hesap seçimi) birleşmeden kod adımı yazılmaz (aynı eylem ve rota dosyaları).

## 7. Test ölçütleri

- Faktör yok: bugünkü akış değişmez (kod adımı çıkmaz).
- Faktör var, şifre doğru: `auth/kod`; şifre yanlış: ortak hata, kod adımı hiç gösterilmez.
- Doğru kod: oturum `aal2`, sayaç sıfır, hesap listesi tek ise hedef, çok ise `hesap-sec`; `vh-hesap` yalnız bundan sonra.
- Yanlış kod: oturum `aal1` kalır, kalan deneme azalır, eşikte kilit, 429 sınırı.
- Biçimsiz kod (5 hane, harf): sunucuda reddedilir.
- Oturumsuz `auth/kod`: girişe döner; `next` dış adres denemesi varsayılana düşer.
- Yapıştırma, Backspace, ok tuşları, otomatik ilerleme (bileşen testi).
- Rota tablosu, `e2e/sayfalar.ts` ve proxy alt ad eşlik testleri yeşil.
- Aşama 1'de `panelKarari` değişmediğini sabitleyen test: "şifre doğru, kod yok" hâlâ panele girer (bilerek; aşama 3'te tersine döner).
