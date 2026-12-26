# Yeni site: giriş dilim 1 (hesap seçimi) şartnamesi

Kanban: ALT-471 (ilgili ALT-395) · Tarih: 26 Aralık 2026 · Cetvel: `docs/standards/yeni-site-sayfa-yapim-standard.md`, `docs/plans/yeni-site-giris-oturum-plani-2026-12-22.md` (K2, K3). Bu belge **şartnamedir**: kod yok. Ölçüm (1366 ve 375) TASARIM'ındır.

Kaynak: prototip `vitrin/templates/_kart/giris.js` (53 satır) ve `vitrin/templates/giris/Giris.dc.html` (91 satır), Vitrin bölmesi kopyası.

## 1. Prototipten satırlar

| Prototip | Davranış | Yeni sitede |
|---|---|---|
| giris.js:2 | Tek form; e-postadan hesaplar; çalışan → kod; müşteri/kurumsal/bayi → Hesabım; birden çok hesap → seçim | Giriş sonrası sunucu hesap listesini kurar (§3) |
| giris.js:3 | Kilit: 5 hatalı deneme, 15 dk; hesap türü **şifre doğrulanmadan gösterilmez** | Mevcut `GIRIS_SINIRI` korunur; tür yalnız doğrulanmış oturumdan okunur (§2 madde 1) |
| giris.js:17-27 | Hesap türleri: çalışan (panelli rol), kurumsal/bayi (cari bağı), bireysel | Sunucu listesi: `panelKarari` = 'gec' ise çalışan; cari bağı ve bireysel için kaynak tablo **ölçülmedi** (§6) |
| giris.js:38 | Kapalı/davetli hesap ve yanlış şifre aynı ortak hata | `giris` hatası tek ileti olarak kalır |
| giris.js:39-40 | Çalışan varsa kod adımı; birden çok hesapta `hesap`; tek hesapta `son` | Kod adımı = ALT-472 (dilim 2); bu dilimde yalnız `hesap` ve `son` |
| giris.js:51 | `bitir`: seçilen hesap oturuma yazılır, hedef rota döner | §4 |
| Giris.dc.html:31-32 | Hesap seçimi: liste, seçili satır, "Seç / Devam" düğmesi, simge türü (kişi, firma, çalışan) | `hesap-sec` sayfası, aynı yapı |
| Giris.dc.html:15, 71 | Dört adımlı sütun (giriş, kod, hesap, son) | Adım sütunu aynı; kod adımı dilim 2'ye dek gizli kalır |

## 2. Sert kurallar (denetçi bunları okur)

1. **Hesap türü şifre doğrulanmadan söylenmez.** Hesap listesi yalnız `signInWithPassword` başarısından sonra, doğrulanmış kimlikten (`dogrulanmisKimlik`) üretilir. Yanlış şifre, bilinmeyen e-posta ve kapalı hesap aynı hata ve aynı süre tabanıyla döner (mevcut `sureTabani`).
2. **Yetki sunucudan.** Seçilen hesap istemci verisiyle belirlenmez: her istekte seçim, sunucuda yeniden doğrulanan hesap listesiyle eşleştirilir; listede olmayan seçim 404 ya da varsayılan hesap olur.
3. **`next` korunur.** `guvenliHedef` süzgeci değişmez; `IZINLI_HEDEF_KIMLIKLERI` genişletilecekse (panel hedefi) bilinçli karar ve test ister.
4. **Panel yetkisi tek işlevden okunur:** `panelKarari` (`apps/site/lib/yetki/kapi.ts`). Yeni bir "panel yetkisi var mı" okuması yazılmaz; Satış (üst bant baş harfi, Hesabım "Yönetim paneli" satırı) aynı işlevi çağırır.
5. Rol `app_metadata` üzerinden; `raw_user_meta_data` yasak (kural 12).
6. Hata yolları: hesap listesi okunamazsa (ağ, boş, yetkisiz) giriş **tamamlanmaz** ve varsayılan Hesabım'a düşmez; ortak sunucu hatası gösterilir.

### 2a. Kişisel hesap ne zaman listelenir (OPS kararı)

Prototipte (giris.js:23-25) yalnız çalışan olan kişide kişisel hesap yoktur. Kural: panel yetkisi olan kişinin **aynı e-postada sipariş, iade ya da adres kaydı** varsa "Kişisel hesap" da listelenir; yoksa tek hesap sayılır ve doğrudan panele gider. Panel yetkisi olmayan müşteri her zaman Hesabım'a gider. Kayıt varlığı sorgusu doğrulanmış kimlik kimliğiyle, kiracı kapsamlı ve salt okuma yapılır.

### 2b. Hesaplar arası geçiş yeniden giriş istemez

Panelde "Siteyi gör", sitede "Yönetim paneli" (STS-142) seçimden bağımsız çalışır ve yeniden giriş istemez. Seçim yalnız **girişten sonraki ilk durağı** belirler; sonraki gezinme `panelKarari` ve oturumla yürür, `vh-hesap` çerezi yetki taşımaz.

### 2c. E-posta başına deneme kilidi (OPS kararı; prototip giris.js:3)

Şifre denemesi bugün yalnız IP anahtarlıdır (`GIRIS_SINIRI`, 15 dakikada 10) ve panel hesaplarına yetmez. IP sınırının yanına **aynı e-postada 5 hatalı deneme → 15 dakika kilit** eklenir. Şartlar:

1. Kilit iletisi e-postanın kayıtlı olup olmadığını belli etmez: kayıtsız e-posta da aynı sayılır ve aynı ileti çıkar.
2. Sayaç anahtarında e-posta düz metin durmaz; anahtar e-postanın özetidir (anahtarlı özet, HMAC; sır ortam değişkeninde).
3. Başkasının kasıtlı kilitlemesine karşı, kilit sürerken **şifre sıfırlama yolu açık kalır**; başarılı şifre yenileme kilidi açar ve başarılı giriş sayacı sıfırlar. Netleştirme (bağımsız denetçi): kilit sürerken **doğru şifre de reddedilir** (aksi kilit işlevsiz kalırdı); "doğru şifre kilidi saymaz" ifadesi bunu değil, kilidi kuran sayaca doğru girişin hata olarak yazılmadığını anlatır. GoTrue'dan gelen 429 hata sayılmaz.
4. Sayaç bellek içi ve süreç başınadır (çok kopyalı çalışmada sınır kopya sayısı kadar katlanır; 10.000 anahtar tavanı dolarsa tahliye edilen az hatalı girdiler sayaçtan düşer). Bu bilinen sınırdır; kalıcı paylaşımlı depo ayrı iştir. Kilit yalnız sitenin giriş eylemini korur: GoTrue'nun kendi giriş ucu doğrudan çağrılabilir; asıl kapanış ALT-472 aşama 3'tür (panelde `aal2`) ve Supabase tarafı hız sınırı ya da CAPTCHA. Kilitlenme olayı günlüğe e-posta ya da özet YAZILMADAN düşer. `security-reviewer` bu maddeyi okudu (ENGEL YOK).

## 3. Akış

1. `girisYap` başarılı → sunucu hesap listesini kurar.
2. Liste tek: doğrudan hedef (çalışan ise panel kararı `panelKarari`; aksi Hesabım), `next` süzgeçle.
3. Liste çok: `hesap-sec` sayfası (sunucu bileşeni, oturum şart; oturumsuz erişim girişe döner). Seçim sunucu eyleminde doğrulanır.
4. Çıkış (`cikis.ts`) seçimi de siler.

## 4. Seçimin saklanması (çerez adı Satış'a bildirilir)

Seçim `vh-hesap` adlı, `HttpOnly`, `Secure`, `SameSite=Lax`, yola bağlı bir çerezde **yalnız yardımcı ipucu** olarak tutulur (tür ve cari kimliği, imzalı). Yetki kararı çerezden verilmez; çerez yok ya da geçersizse sunucu listenin ilk satırını varsayılan alır. Oturum çerezine alan eklenmez.

## 5. Dosya ayrımı

- ALTYAPI: `apps/site/lib/yetki/**` (hesap listesi, çerez, eylem), `apps/site/app/auth/**`, `.../auth/login` eylem bağlaması.
- URUN/TASARIM: `hesap-sec` sayfasının görünüşü (ds bileşenleri), `giris-formlari.tsx` görsel değişiklikleri; ALT-395 (giriş sayfası prototiple aynı, hesap türü rozeti) buraya girer.
- SATIŞ: üst bant göstergesi, Hesabım "Yönetim paneli" satırı, "Siteyi gör" aynı sekme; `panelKarari` çağırır, yetki mantığına dokunmaz.
- Tek uygulayıcı; `security-reviewer` farkı okur; auth/RLS'e dokunan fark olduğu için bağımsız doğrulayıcı.

## 6. Ölçülmemiş (uygulamadan önce kapatılır)

1. **Ölçüldü (26 Aralık 2026, canlı salt okuma sayımı):** `cari` tablosunda 0 satır, `cari_yetkili` tablosunda 0 satır, bağlı kullanıcı 0. Kurumsal/bayi hesap kaynağı canlıda bugün yoktur: bu satırlar **üretilmez** (uydurma veri yok); sözleşmede (hesap türü `kurumsal`/`bayi`, `cari` alanı) yeri durur ve firma bağı gelen dilimde bağlanır. Bugün canlıda çıkabilecek satırlar yalnız "Yönetim paneli" (`panelKarari` = 'gec') ve "Kişisel hesap"tır.
2. Çok hesaplı gerçek kişi sayısı bugün en çok bir; seçim sayfası örnek (gölge) veriyle testlenir.
3. Prototipteki "varsayılan firma en üstte" sıralaması (giris.js:27) ürün kararıdır (OPS-581) ve aynen alınır; bugün firma bağı olmadığı için etkisi yoktur, firma bağı gelen dilimde uygulanır.
4. Kod adımı bu dilimde yoktur (ALT-472 planı, aşama 1).

## 7. Test ölçütleri

- Yanlış şifre, bilinmeyen e-posta, kapalı hesap: aynı ileti, aynı süre aralığı, hesap türü sızmaz.
- Tek hesap: doğrudan hedef; çok hesap: seçim sayfası; oturumsuz seçim sayfası girişe döner.
- Listede olmayan hesap seçimi reddedilir; çerez elle değiştirilince yetki genişlemez.
- `next` dış adres, `//`, ters eğik çizgi, dil değişimi: varsayılana düşer (mevcut test sürer).
- Listeyi kuran okuma hatası: giriş tamamlanmaz, ortak hata.
- `panelKarari` tek işlev: ikinci bir panel yetkisi okuması bulunmadığını sabitleyen test.
