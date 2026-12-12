# Envanter dosyası ortak satır düzeni ve bölme önerisi (ARC-158)

Ölçüm tarihi: 12 Aralık 2026 (dosya adı kartın açıldığı günü taşır). Cetvel: `scripts/hijyen/arac-envanteri.cjs` kapısı (INV-ARAC-1..3).

## Ölçüm (`origin/master`, son 14 gün)

| Dosya | Commit | Satır | Not |
|---|---|---|---|
| `docs/audits/arac-envanteri-2026-09-07.md` | 27 (en yoğun gün 9) | 1383 | 16 Ekim'de 74 commit / 1138 satırdı |
| `scripts/ci/test-haritasi.json` | 0 | 947 | 16 Ekim'de 7 commit |

Çakışma sayısı ölçülmedi: birleştirmeler squash olduğundan git geçmişi çakışmayı göstermiyor. Bilinen somut vaka 16 Ekim'deki #1974 (iki PR aynı tablonun sonuna satır ekledi).

## Öneri

1. **Bölme yapılmasın.** Kapı tek belge okuyor; bölmek kapıyı, testlerini ve atıfları değiştirmeyi gerektirir. Trafik ekimdekinin yarısının altında.
2. **Yeni satır tablonun sonuna değil, ilgili satırın yanına (aynı klasör ve ada yakın) eklensin.** Aynı yere yazma çakışmanın yapısal sebebiydi; satır sırası kapı için serbesttir (12 Aralık, PR #2927: ortaya eklenen satırla envanter testi yeşil).
3. PR sahibi satırını kendi PR'ında ekler kuralı aynen kalır (`docs/roller/ARAC-kurallar.md`).
4. `test-haritasi.json` için iş yok: son 14 günde trafik 0.

## Yeniden bakma eşiği

14 günde bu dosyadan 3'ten fazla elle çözülen çakışma OPS'a bildirilirse bölme ayrı kart olarak açılır (öneri: bölüm 3'ün tür başına ayrı dosyaya alınması).
