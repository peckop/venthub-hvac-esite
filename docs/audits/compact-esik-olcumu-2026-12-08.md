# Otomatik sıkıştırma eşiği ölçümü, 5–8 Aralık 2026 (ARC-372)

Durum: ölçüm. Önceki ölçümler: `compact-esik-olcumu-2026-11-09.md` (ARC-192) ve `compact-olcumu-arc249-2026-11-09.md` (ARC-249). Kural metni `.claude/rules/filo-ortak.md` "Compact" bölümünde: eşik 500k, uyarı 470k. Tetik: TAKİP raporu `takip-claude-yenilikler-2026-12-06.md` §2. Rapora göre Claude Code 2.1.334'te otomatik sıkıştırma 1M modellerde "yaklaşık 400K"ya iniyor.

## Yöntem

- **Kaynak:** `~/.claude/projects/*/*.jsonl`. Taranan kayıtlar 5 Aralık 00:00Z'den sonra değişmiş olanlar; satır satır okundu, çünkü bazı kayıtlar 1 GB'ı aşıyor.
- **Sıkıştırma olayı:** ana konuşmadaki (alt ajan değil) `system/compact_boundary` satırı; alanlar `compactMetadata.trigger`, `preTokens`, `postTokens` ve satırın `version` alanı.
- **Uyarı:** "COMPACT YAKIN" metnini taşıyan, asistan olmayan ana konuşma satırı. Bu satır `baglam-doluluk.cjs` kancasının çıktısıdır.
- **Eşleme:** iki sıkıştırma arasındaki uyarılar, aynı kayıt dosyası içinde sayıldı.
- **Ortam:** `~/.claude/settings.json` içinde `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50` tanımlı. Masaüstü kayıtlarında sürüm 2.1.334 (17 olay) ve 2.1.335 (27 olay). Terminaldeki `claude` 2.1.323.
- Betik depoda değil; oturumun geçici klasöründe duruyor. Yöntem bu bölümdeki tanımlarla yeniden koşulabilir.

## Sonuç

**1. Eşik 400K değil, yaklaşık 490k.** 44 otomatik sıkıştırmanın hepsi `trigger: auto`. `preTokens` değerleri:

| Ölçü | Değer |
|---|---|
| En düşük | 424.377 |
| Medyan | 490.256 |
| En yüksek | 518.046 |

470k altında kalan olay 2 tane (424k ve 450k). 2.1.334 ile 2.1.335 arasında fark yok. 400K varsayılanı bizde geçerli değil, çünkü `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50` 1M pencerede 500k demek ve sıkıştırma ondan yaklaşık 10k önce tetikleniyor. 9 Kasım'daki ~490k kümesi aynen sürüyor.

Pencere başına olay sayısı: OPS 22, KATALOG 8, ARAÇ 6, MUHASEBE 3, HARİTA 2, ALTYAPI 1, GEO-SEO 1, adsız worktree 1.

**2. Uyarı: 197 kez geldi. Hiç uyarısız sıkıştırma olmadı (0/44), ama 10'unda uyarı işe yaramayacak kadar geç geldi.** İlk uyarı ile sıkıştırma arasındaki süre:

| Ölçü | Süre |
|---|---|
| Medyan | 5,0 dk |
| En kısa | 0 dk |
| En uzun | 63 saat (pencere boşta beklemiş) |

10 olayda ilk uyarı sıkıştırmadan 1 dakikadan az önce geldi; 22 olayda 5 dakikadan az önce. Bir dakikalık sürede durum dosyası yazılamaz. Bu 10 olay fiilen uyarısızdır.

**3. Sebep: uyarı yalnız yeni mesaj gelince basılıyor.** `baglam-doluluk.cjs` yalnız `UserPromptSubmit` olayında çalışıyor; çağıran `defter-tazelik-satiri.cjs`. 470k ile tetik (~490k) arasında yaklaşık 20k tampon var. Uzun, kendi kendine süren bir turda birkaç büyük araç çıktısı bu tamponu mesaj gelmeden tüketiyor. Uyarı ancak sonraki mesajda görünüyor, sıkıştırma ise o mesajla aynı dakikada geliyor. 424k ve 450k olaylarında `preTokens` 470k'nın altında, ama uyarı aynı dakikada basılmış. Yani bağlam o turda tetiği aşmış; `preTokens` kaydı ile kancanın okuduğu son `usage` değeri aynı anı göstermiyor. Bu iki değerin farkı ölçülmedi.

## Öneri (uygulanmadı)

1. **Uyarı eşiği** (`baglam-doluluk.cjs` `YAKIN`, ARAÇ): 470k → 430k. Tampon 20k'dan yaklaşık 60k'ya çıkar. Bedel: uyarı aynı pencerede biraz daha erken ve daha sık görünür.
2. **Uyarı yeri** (kanca kaydı, `settings.json`, OPS kapısı): uyarıyı `PostToolUse`'ta da, oturum başına bir kez basmak. Bu, mesajsız uzun turdaki boşluğu kapatır. Kanca kaydı değişikliği olduğu için OPS üzerinden gider.
3. **Kural metni** (`filo-ortak.md` "Compact", HARİTA): "eşik 500k" yerine "otomatik sıkıştırma ~490k'da (`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=50`); Claude Code'un 400K varsayılanı bizde geçmez". "470k" ifadesi 1. öneri uygulanırsa 430k olur.

## Ölçülmedi

- `preTokens` ile kancanın okuduğu `usage` değeri arasındaki fark.
- `/config` içindeki "Auto-compact penceresi" satırı: masaüstünde açılmadı.
- Alt ajan sıkıştırmaları (`isSidechain`): sayılmadı.
