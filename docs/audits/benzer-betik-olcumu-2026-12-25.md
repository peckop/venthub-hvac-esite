# Benzer betik kapısı: ölçüm (ARC-444, OPS-911), 25 Aralık 2026

Karar: sayı tavanı KURULMAYACAK. Mesele betik sayısı değil, var olanı geliştirmek yerine benzerinin yazılması. Eşik bu ölçümden çıkar, uydurulmaz.

## Yöntem
- Arama modülü: `scripts/hijyen/benzer-betik.cjs`. Girdi: yeni betiğin normalleştirilmiş satırları (boş, yorum ve 6 karakterden kısa satırlar atılır, sayılar `0` yapılır). Skor: yeni betiğin satırlarının adaydaki oranı (`icerik`, kapsama); `baslik`, `ad`, `klasor` bilgi bileşenleridir. Evren: `scripts/**`, `tools/**`, `.claude/hooks/**` altındaki betikler (`cjs/mjs/js/ts/py/sh`), testler hariç.
- Ölçüm 1 (yakalama): `scripts/db/product-data/*-yaz.mjs` 59 betik, her biri doğduğu commit'in EBEVEYN ağacındaki betiklere karşı. Ölçüm 2 (başka betikler): `scripts`, `tools`, `.claude/hooks` altından her 7. betikten 60 örnek, aynı yöntem (ürün verisi `-yaz` olanlar çıkarıldı).
- Yanlış alarm: 25 çiftlik kör etiketleme (13 "diğer" çift ≥0,3 skorlu + 12 ürün verisi çifti skor aralığına yayılmış). Etiketleyici skoru ve anahtarı görmedi; her çifti içerikten GELİŞTİRİLEBİLİRDİ / HAKLI / BELİRSİZ diye etiketledi.

## Dağılım (en yakın betiğin içerik kapsaması)
| küme | n | medyan | ≥0,5 | ≥0,6 | ≥0,8 | ≥0,9 |
|---|---|---|---|---|---|---|
| ürün verisi `*-yaz` | 59 | 0,79 | 44 | 39 | 29 | 19 |
| diğer betikler | 60 | 0,13 | 8 | 6 | 4 | 3 |

Yani bugünkü hâliyle `*-yaz` ailesinin çoğu önceki betiğin yakın kopyası (medyan 0,79); diğer betiklerde benzerlik nadir (medyan 0,13).

## Etiketleme sonucu (25 çift: 9 GELİŞTİRİLEBİLİRDİ, 16 HAKLI, 0 BELİRSİZ)
| eşik | işaretlenen | doğru | yanlış alarm | yakalama (9'dan) | kesinlik |
|---|---|---|---|---|---|
| 0,3 | 23 | 9 | 14 | 1,00 | 0,39 |
| 0,5 | 17 | 9 | 8 | 1,00 | 0,53 |
| 0,6 | 14 | 9 | 5 | 1,00 | 0,64 |
| 0,7 | 12 | 8 | 4 | 0,89 | 0,67 |
| 0,8 | 10 | 6 | 4 | 0,67 | 0,60 |
| 0,9 | 7 | 5 | 2 | 0,56 | 0,71 |

Yalnız içerik eşiği yetmez: yanlış alarmların büyük kısmı çok küçük (9-25 normalleştirilmiş satır) ince "kablo" betikleri (`BAG` yapılandırması + ortak motor çağrısı; hepsi doğru biçimde parametrelenmiş betikler) ve paylaşım yapılmış modüller. Yeni betiğin boyutu eklenince:

| kural | işaretlenen | doğru | yanlış alarm |
|---|---|---|---|
| içerik ≥0,6 ve yeni betik ≥30 normal satır | 11 | 9 | 2 (nº16: sınırda 0,60; nº10: saf hüküm modülünü ayrı dosyaya çıkarma, neden commit mesajında) |

GELİŞTİRİLEBİLİRDİ'nin en küçüğü 61 normal satır; HAKLI'ların küçük kablo grubu 9-25 satır. 41 ve 49 satırlı iki HAKLI betik arada kalır (nº14 skoru 0,44 ile eşiğin altında, nº10 skoru 0,96 ile yanlış alarm olarak kalır); sınır bu yüzden 60 değil 30 seçildi, çünkü 30-60 arasındaki bir tekrarı kaçırmak yanlış alarmdan pahalıdır.

## Seçilen eşik (öneri)
`icerik ≥ 0,6` VE `yeni betik ≥ 30 normalleştirilmiş satır` → merge ritüelinde KIRMIZI; geçmek için PR gövdesine `Benzer: <dosya> · neden geliştirilmedi: <gerekçe>` ya da var olanı geliştir. Altında kalan ama ilk üç aday arasında `icerik ≥ 0,3` olan eşleşme yalnız BİLGİ satırıdır (CI ve elle koşu ilk üç betiği gösterir). Beklenen: bu ölçüm örnekleminde 9 gerçek tekrarın 9'u yakalanır, 2 yanlış alarm gövde satırıyla geçilir.

## Sınırlar (açık)
- Örneklem küçük: 25 çift, 9 pozitif. Kesinlik ve yakalama oranları kaba tahmindir; eşik kapı devreye girdikten sonra gerçek PR'larla yeniden ölçülmelidir.
- Etiketleme tek kör çalışan tarafından, çiftlerin bir kısmında (nº5, 8, 16, 17) yüzeysel okumayla yapıldı; BELİRSİZ 0 çıkması kesinlik değil, çalışanın karar vermiş olmasıdır.
- Skor yalnız satır kapsamasıdır: aynı işi başka yazımla yapan betik (içerik farklı, amaç aynı) yakalanmaz; başlık/ad bileşenleri bilgi amaçlı bırakıldı.
- Evren ürün verisi yazıcılarında doğrulandı; `.claude/hooks` ve `tools` altında örnek az.
- Etiketleme veri dosyaları depoda tutulmadı (oturum geçici dizini); yeniden üretim: `scripts/hijyen/benzer-betik.cjs` modülü ve doğuş commit'inin ebeveyn ağacı.

## Yeniden ölçüm (OPS onayı, 25 Aralık 2026)
Kapı devreye girdikten sonraki ilk 20 PR'da yeniden ölç: kaç kırmızı, kaçı `Benzer:` satırıyla geçti, kaçı gerçekten geliştirilerek çözüldü, kaç yanlış alarm. Eşik (0,6 ve 30 satır) bu sayıya göre ayarlanır; ayarı ARAÇ önerir, OPS onaylar. Mevcut 39 yakın kopyaya (`*-yaz` ailesi) dokunulmaz; listesi KTL-306 kartındadır, birleştirme planının girdisidir.
