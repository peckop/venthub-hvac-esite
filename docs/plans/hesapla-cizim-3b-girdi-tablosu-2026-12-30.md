# Hesapla çizimi: derinlikli (3/4 perspektif, kutu oda) görünüm, girdi → çizim tablosu

> TSR-326 / OPS-997. Tarih 2026-12-30. Cetvel: `docs/standards/yeni-site-sayfa-yapim-standard.md` (S11 sapma, S11a hareket/çizim işinde önce birlikte oynayan parçalar ve son hâl yazılır) + şartname HS2-35…HS2-50.
> Görünüm kaynağı (onaylı, dördüncü tur): NK `cizim-3b-1366.html` (kap 696×540) ve `cizim-3b-375.html` (kap 341×236); üreten betik `cizim3b.cjs`.
> Durum: AŞAMA 1 (plan). Kod yok. PR 1 = "Oda için fan" (altı mekân), PR 2 = hava perdesi + jet fan.

## 1. Çizim dili (üç sahnede ortak)

Tek kaçış noktalı perspektif, kutu oda (ön yüz açık), saf SVG + CSS. Yüzeyler: `pq-ton` türevleri, kesit yüzleri `url(#hatch)` taramalı, tek ışık yönü sol-üst. Renkler yalnız jeton (HS2-36 aynen). Gölge bulanıklık süzgeciyle DEĞİL, üst üste üç küçülen elips (telefonda yeniden boyama maliyeti yok). Yazı: `--size-caption`, ölçü tablosuyla yerleşim, kılavuz çizgisi üst bantta (masaüstü). `textLength` kullanılmaz (harf bozulmaz); yerleşim ölçüsü 12 px aralık payıyla hesaplanır. Kamera: aday (D, ze, xe) arasında kabı en çok dolduran seçilir; `bbox` kaba sığar (taşma 0).

## 2. Hangi girdi çizimde neyi değiştirir (bugün ve yeni son hâl)

| Girdi | Bugünkü etkisi (kod) | Yeni çizimde son hâl |
|---|---|---|
| Mekân (banyo/WC, mutfak, oda/ofis, evin tamamı, depo/atölye, başka yer) | `Esya` çizgi ikonu (5 tür), insan konumu, kaynaklı debi (banyo 85, mutfak 170) | Her mekânın kendi eşyası aynı dilde (bölüm 4). Başka yer: eşya yok, insan ayakta (HS2-40 aynen). |
| Alan (`a`), tavan (`h`) | oda dikdörtgeni `√A` ve `h` ile ölçeklenir, kıskaçlar 150/104 ve 62 px | Oran formülü (bölüm 3). Boşsa 20 m² / 2,7 m çizilir, altta "ölçüyü girin". |
| Kaynaklı debi (`kay`) | alan 8 m², tavan 2,5 m çizilir, etiket "{mekân} · saatte {Q} m³" | Aynı (8 m² / 2,5 m); etiket aynen. |
| Hava değişimi (`d`) | "↻ {n} dk’da bir" hapı (kaynaklıda ve hacimsizde yok) | Aynı koşul; masaüstünde arka duvar sol üstte hap, telefonda alt satırda yazı (karar O3). |
| Debi (`HQ`) ve hacim (`V`) | oda akışı süresi `kis(5/(HQ/V), .5, 5)` | `kis(7/(HQ/V), .6, 6)` (onaylı kare; HS2-38 güncellenir). Debi YOKSA akış ve pervane DURUR (hız 0; karar O2). |
| Çıkış: kanalla / doğrudan duvardan (`cikis`) | iki ayrı çizim yolu | Kanalla: menfez + hat + fan + panjur kutu oda üstünde. Duvardan: sağ duvarda delik + fan + dışa akış, kanal ve menfez yok. |
| Hat satırı tipi: menfez / panjur | ilk satır menfezse oda çıkışında plaka, son satır panjursa dış uçta panjur | Tavanda menfez plakası (5 oluk), çatıda/duvarda panjur kutusu + yağmur şapkası. Satır SİLİNMİŞSE plaka/panjur çizilmez: boğaz halkası, uç açık keser (HS2-42 aynen). |
| Hat satırı tipi: bdd, g4Filtre, aktifKarbon, elektrikliIsitici, davlumbaz | 26×34 petrol kutu, üç çizgi | Kanal üstünde kutu (üç yüz), üç dikey çizgi; davlumbaz mutfakta ocağın üstüne oturur. |
| Kanal tipi: yuvarlak / dikdörtgen | kalınlık `kis(8 + çap/26, 10, 26)` px | Yuvarlak: silindir görünümlü boru, çap = gerçek m (0,10-0,80 arası kıskaç, en az 6 px/telefonda 5 px). Dikdörtgen: a×b kutu kanal (a yatay, b dikey; aynı kıskaç). Birden çok kanal satırı: her satır kendi kalınlığında. |
| Kanal çapı / a×b | kalınlık + etiket "Ø{c} · {boy} m" / "{a}×{b} · {boy} m" | Kalınlık + aynı etiket (parça >70 px ise). Etiket üst bantta kılavuzla. |
| Kanal boyu (`boy`) | parça genişliği payı (satırlar arası oran), etiket | Aynı pay; toplam boy çizilen aralığın 1,25 katını aşarsa en uzun yatay parçada kesinti işareti (//) + etiket gerçek boyu söyler. Boy 0 → kanal kısalır (en az 46 px). |
| Dirsek sayısı (`dirsek`, toplam `top`) | top≥1 yükselen kanal; top≥2 çift ise çatıdan çıkış; kalan çift/2 kadar kıvrım (en çok 6) | Aynı durum makinesi (kural aynen taşınır). Dirsekler boru dirseği (silindir dönüşü), kıvrımlar tavan boşluğunda z yönünde ±0,28 m. Etiket "{n} dirsek · %{pay}". |
| T parçası, damper, giriş/çıkış (`te`, `damper`, `gc`) | çizimi etkilemez (yalnız basınç) | Aynı: çizimi etkilemez. |
| Debi boşken ve ölçü boşken | yazı yok, çizim varsayılan | Aynı; yüzdeler/Pa/hız yazılmaz, akış durur. |
| Seçili fan tipi (`secO.tip`: kanal, duvar, cati; yoksa bilinmiyor) | yalnız çatı: çatı fanı, `tavan` 56'ya iner | Kanal: hat içi silindir gövde + bağlantı kutusu + kesit penceresinde pervane. Çatı: çatıda mantar gövde, kapak, iki ok. Duvar (kanalla dışarıda): kanalın dış ucunda cephede duvar fanı. Duvardan dışarı çıkışta: delikte duvar fanı. Bilinmiyor: kanal tipi. |
| Hat yüzdesi, Pa, hız | masaüstü çizimde yüzde + Pa + hız; telefonda yalnız şeritte (TSR-325) | Aynı: masaüstünde üst bant etiketi, telefonda yalnız şerit. |
| Fana tıklama (`git('model')`) | `<g onClick>` | Fan gövdesi + pervane üstünde şeffaf tıklama alanı, aynı davranış. |
| Telefon (`mob`) | yazılar kısalır, etiketler gizlenir | Üstte boş bant YOK (bölüm 5), yazı yalnız tavan ölçüsü + alt satır; Pa ve hız şeritte. |
| Erişilebilirlik | `role="img"` + `aria-label` (sözlük) | Aynen; çizim içi dekor `aria-hidden`; sözlük anahtarı değişmez. |

## 3. Oran formülü ve sınırları

Çizilen ölçü (gerçek ölçü değil, "makul sınır"): `sik(x, lo, hi, p)` = aralıkta `x`, dışında `lo·(x/lo)^p` ya da `hi·(x/hi)^p`.
- Alan: `sik(A, 8, 60, 0,5)`; tavan: `sik(h, 2,4, 3,4, 0,35)`. Genişlik `a=√(1,4·Ad)`, derinlik `b=Ad/a`.
- Tavan arası: `bosluk = max(0,68; kanalKalınlığı+0,5)`; çatı döşemesi `zr = h+0,04+bosluk+0,2`.
- İnsan: gerçek 1,72 m, çizilen px en az 26 (masaüstü) / 18 (telefon) (HS2-40 alt kıskacı).
- Eşya ölçeği `ke = kis(min(a/4,2; b/3,0), 0,55; 1,15)`; sığmayan eşya sondan atılır.
- Kamera aday kümesi `D∈{2; 2,4; 2,8; 3,4}`, `ze∈h·{1,15; 1,45; 1,8; 2,2}+0,3`, `xe∈a·{0,35…0,85}`; en çok alan dolduran seçilir.

Sayısal doğrulama (betik `oran.cjs`, yalnız kabuk + insan; kap 696×540 ve 341×236):

| Alan, tavan | çizilen Ad, hd | genişlik doldurma | yükseklik doldurma | insan px (1366 / 375) |
|---|---|---|---|---|
| 5 m², 2,2 m | 6,3 m², 2,33 m | %69 / %67 | %100 | 148 / 70 |
| 5 m², 8 m | 6,3 m², 4,59 m | %42 / %40 | %100 | 99 / 47 |
| 200 m², 2,2 m | 109,5 m², 2,33 m | %100 | %62 / %64 | 27 / 13 → kıskaçla 26 / 18 |
| 200 m², 8 m | 109,5 m², 4,59 m | %100 | %97 / %100 | 27 / 13 → kıskaçla 26 / 18 |
| 20 m², 2,7 m | 20, 2,70 (sıkışmaz) | %100 / %98 | %98 / %100 | 106 / 51 |

Taşma 0 (bbox kaba sığar). Bilinen sınır: çok dar-yüksek oda (≤8 m², ≥6 m) yatayda %40 civarı doldurur, iki yanı boş kalır; çok geniş-alçak oda (200 m², 2,2 m) dikeyde %62 doldurur.

## 4. Altı mekân eşyası (aynı dil: kutular, üç ton, yumuşak gölge)

| Mekân | Eşya (arkadan öne) | İnsan |
|---|---|---|
| Banyo, WC | küvet (1,7×0,75×0,55, iç oyuk), klozet + sifon hazneli, lavabo + ayna (arka duvar), havlu askısı | ayakta, lavabo önü |
| Mutfak | arka duvarda tezgâh + alt dolap (3 m), üst dolap, ocak (iki göz), davlumbaz (trapez kutu; hat davlumbaz satırıyla aynı yere), buzdolabı, küçük masa + 2 sandalye | ayakta, tezgâh önü |
| Oda, ofis | onaylı kare: masa, monitör, klavye, sandalye, kitaplık, pencere, halı | oturan, masaya dönük |
| Evin tamamı | kanepe (L), sehpa, TV ünitesi + TV (sol duvar), kapı boşluğu (arka duvar) ve yarım bölme duvarı, halı, lamba | oturan, kanepede |
| Depo, atölye | üç gözlü raf + koli (arka duvar), palet + koli yığını, tezgâh + mengene (sol), rulo kapı (sağ duvar) | ayakta, raf önü |
| Başka yer | eşya YOK (HS2-40) | ayakta, ortada |

## 5. 375 çizim kabı

Kap yüksekliği 236 (HS2-35 aynen). Üstte yazı bandı YOK; `ky0 = m` (m = 6). Alt satır 18 px (oda ölçüsü + gerekirse dakikada bir). Ölçüm: sahne `bbox` üst boşluğu ≤ 12 px, sağ/sol ≤ 12 px (onaylı karede 8/6/6). Fan sahnesinde yazı yalnız dikey tavan ölçüsü; Pa ve hız şeritte (TSR-325). Perde: hız şeritte; jet: üstte 16 px bant (iki yön sözcüğü).

## 6. Hareket

| Kural | Değer |
|---|---|
| Kanal akışı | süre `kis(1,2 / v, 0,12; 1,6)` sn, `v` = hattaki en büyük gerçek hız; debi 2 katına çıkarsa hız 2 katı, süre yarı |
| Oda akışı | `kis(7 / (HQ/V), 0,6; 6)` sn |
| Pervane | `kis(260 / HQ, 0,35; 2,5)` sn |
| Debi yok | üçü de durur |
| Ekran dışı | `IntersectionObserver` (eşik 0) → `.ha-sahne[data-dur]` içinde `animation-play-state:paused`; `visibilitychange` ile sekme gizliyken de |
| `prefers-reduced-motion` | `animation:none` (HS2-37 aynen) |
| Telefon | hareketli öğe sayısı en çok 12 (kanal 1, oda akışı 4, pervane 1, çıkış 2...), süzgeç YOK, yalnız `stroke-dashoffset` ve `transform` animasyonu, JS karesi (rAF) YOK |

## 7. Kodlama planı

PR 1 (Oda için fan), dal `tasarim/tsr326-cizim`, TSR-325 ucunun üstünde:
- Güncel yapı (OPS-1016 ve TSR-341 sonrası, 1 Ocak 2027): `hesapla-oda-veri.ts` (hesap sonucu → iki görünüşün ortak çizim verisi; oda kenarları `lib/hesaplayici/hat-agaci.ts` `odaKenarlari`, örnek alan aynı dosyadaki `ORNEK_ALAN`); `hesapla-sahne-olcu.ts` (kamera, izdüşüm, yazı eni); `hesapla-sahne-3b.tsx` (çizim ilkelleri, çap yazısı); `hesapla-sahne-fan.tsx` (3 boyutlu görünüş); `hesapla-sahne-oda.tsx` (üstten ölçekli görünüş); `hesapla-oda-gorunus.tsx` (görünüş düğmesi ve geçiş); `hesapla-sahne-esya.tsx` (mekân eşyası); `hesapla-sahne-ortak.tsx` (`Sahne`, görünürlük); `hesapla-sahne.css`. İlk planda ayrı duran hat dosyası ve oda ölçüsü işlevi kaldırıldı: hat `hat-agaci.ts`te hesaplanır.
- `hesapla-govdesi.tsx`'e tek satır: `fanTip={secO?.tip ?? null}` (paylaşılan dosya, ÜRÜN/TASARIM ortak; TSR-325 ile çakışma yoksa).
- Testler (jsdom, dar): `hesapla-sahne-3b.test.tsx` (iki görünüş aynı hesabı çizer, taşma, uç girdi), `hesapla-sahne-oda.test.tsx` (ölçek, çap yazısı), `hesapla-oda-gorunus.test.tsx` (görünüş düğmesi, geçiş, duvardan çıkış), `hesapla-sahne.test.tsx` (perde ve ortak kap), `lib/hesaplayici/hat-agaci.test.ts`.
- Şartname (aynı PR): HS2-35 (kap boyu aynı), HS2-38 (oda akışı 7), HS2-39 (ölçek → oran formülü), HS2-40 (eşya), HS2-41 (rozet yeri), HS2-42/43/44/45 (3B yol), HS2-37 (durma).
PR 2: `hesapla-sahne-perde.tsx`, `hesapla-sahne-jet.tsx` aynı ilkellerle; HS2-46/47/50 güncellenir (HS2-50 jet notu: "Çizim ölçekli değildir." çünkü artık üstten görünüş değil; sözlük `ha.jet-sahne-not`).

## 8. OPS kararına açık noktalar

- O1: jet notundaki "Üstten görünüş" cümlesi kalkar (görünüm artık perspektif).
- O2: debi yokken hareket durur (bugün sabit hızla akıyor).
- O3: "↻ dk’da bir" hapı telefonda alt satırda düz yazı olur (pil için yer yok).
- O4: duvar tipi fan kanalla dışarı çıkışta kanalın dış ucuna oturur (bugün hep hat içi pervane).
- O5: gölge bulanıklığı kalkar, üst üste üç elips olur (görünüm onaylı kareye çok yakın, birebir değil).
