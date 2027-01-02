# Tetiğe bağlı olmayan rol görevleri: liste ve bağlama planı (ARC-159)

Ölçüm: 22 Aralık 2026, master, `scripts/belge/rol-gorevleri.json` `"bagli"` alanı (metin; `"evet"`/`"hayir"`). 48 görevin 39'u `evet`, 9'u `hayir` (8 Aralık ölçümüyle aynı: 9). Yöntem: json okuma, ölçüm betiği yok. Bu belge plandır; hiçbir `bagli` değeri değiştirilmedi, çünkü işaret ancak tetik gerçekten kurulunca `evet` olur ve veri dosyası HARİTA'nındır.

Kural: zamanlayıcı, cron ya da döngü gerektiren her çözüm önce Recep'le konuşulur (karar 53). Bu planda hiçbiri kurulmadı. Aşağıdaki çözümlerin hiçbiri zamanlayıcı kullanmaz; zamanlayıcı seçenek olarak yalnız MEVZUAT satırlarında anılır ve önerilmez.

| # | Rol | Görev (kısa) | Kayıtlı tür | Önerilen tetik | Bedel |
|---|---|---|---|---|---|
| 1 | GEO-SEO | Yayın sonrası dizin isteği | kart-kapisi | Vitrin teslim kancası (ARC-418/421) vitrin kartını Done'a alırken "dizin isteği: <adres>" satırı basar; kapı yeni kanca değil, mevcut kancaya satır | Küçük; mevcut kanca testine bir kol |
| 2 | GEO-SEO | Rehber taslak okuması | kart-kapisi | BLOG kartı Review'a geçince (etiket `rehber`) GEO-SEO'ya hatırlatma satırı; Done kapısı değil, geçiş kancası | Küçük; kart etiket kuralı BLOG ile anlaşılmalı |
| 3 | GEO-SEO | Rakip sayfa kıyası | kart-kapisi | Tetik bir OPS emridir (kart); makine tetiği anlamsız. `bagli` tanımına "emir-tetikli" türü eklenmesi önerilir (HARİTA kararı) | Sıfır kod; yalnız tanım |
| 4 | TAKIP | Claude Code sürümü | istem-tazelik | Açılış bağlamına `WRONGSTACK:` satırı gibi bir `CLAUDE-CODE:` satırı: kurulu ve npm latest, önbellekli (günde bir çağrı) | Küçük; ağ çağrısı önbelleklenir, hata yolunda sessiz (fail-open) |
| 5 | ALTYAPI | Bağımlılık güncelleme PR'ları | actions | Açılış bağlamına "açık dependabot PR: n, en eskisi k gün" satırı (`gh pr list` önbellekli); hüküm yazımı yine ALTYAPI'nın işidir | Küçük; `gh` yoksa satır "ölçülemedi" |
| 6 | TASARIM | Design yorumu okuma | istem-tazelik | `linear-zil` modu zaten Design yorumlarını gösteriyor (açılış rutini). Modun etkinliği bu ölçümde doğrulanmadı; doğrulanırsa `bagli` `evet` yapılabilir | Sıfır, doğrulamaya bağlı |
| 7 | MEVZUAT | Kaydı resmî metne karşı yeniden okuma | istem-tazelik | Açılış bağlamına "mevzuat kaydı son okuma: n gün" satırı (`docs/mevzuat/kayit.json` tarihinden), 30 günü geçince uyarı | Küçük; zamanlayıcı gerekmez |
| 8 | MEVZUAT | Yaklaşan yürürlük tarihleri | istem-tazelik | Aynı satıra "60 gün içinde yürürlüğe girecek: <kalem>" eki (kayıttaki tarih alanından) | Küçük; kayıtta tarih alanı yapılandırılmış olmalı (ölçülmedi) |
| 9 | MEVZUAT | CE belgesi isteği | kart-kapisi | Tetik dış bir istektir (kurum ya da müşteri); makine tetiği yok. #3 gibi "emir-tetikli" türü | Sıfır kod; yalnız tanım |

## Gruplar

- Yeni makine tetiği gerektirmeyen (tanım işi): #3, #9 (ve doğrulanırsa #6).
- Açılış satırıyla bağlanır (tek kanca, tek test kolu her biri): #4, #5, #7, #8.
- Mevcut kancaya kol eklenir: #1, #2.

## Zamanlayıcı konusu (karar 53, Recep'e gidecek)

#7 ve #5 için "haftalık kendiliğinden koş" seçeneği zamanlayıcı ister; bu planda önerilmedi çünkü açılış satırı aynı görünürlüğü zamanlayıcısız verir. Yine de zamanlayıcı istenirse bu OPS üzerinden Recep'e ayrı karar olarak sorulur; ARAÇ kurmaz.

## Sonraki adım

OPS onayı gelirse her grup ayrı küçük kartla açılır (kart açma bu belgenin dışında; ARC-159 kapsamı plan ve liste). Onaydan önce `bagli` değerlerine dokunulmaz.
