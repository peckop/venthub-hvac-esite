# Bağımlılık güvenlik taraması — 2026-12-12 · **üretim ağacında yüksek 0, orta 0; geliştirme ağacında yüksek 1 (kabul)**

**Şerit:** ALTYAPI · **Kart:** ALT-270 (OPS, 12 Aralık: açılıştaki BAGIMLILIK satırı 28 günlük kayda dayanıyordu; ALT-287 sırasında geliştirme ağacında 2 yüksek kayıt görüldü) · **Cetvel:** `docs/standards/bagimlilik-guvenlik-yukseltme-standard.md`, kabul listesi `docs/standards/bagimlilik-kararlari.md`.
**Önceki ölçüm:** `bagimlilik-2026-11-14.md` (üretim ağacında 0, geliştirme ağacında 1 yüksek, kabul).

## 1 · SAYILAR (üretim ağacı, `pnpm audit --prod --json`; ölçüm 2026-12-12)

| Ölçüt | Değer | 11-14 ölçümü |
|---|---:|---:|
| Yüksek önemde güvenlik kaydı (prod) | **0** | 0 |
| Orta (prod) | 0 | 0 |
| Düşük | 0 | 0 |
| Kritik | **0** | 0 |

> ⛔**İLK SATIRIN YAZILIŞI BİR SÖZLEŞMEDİR** (`defter-tazelik-satiri.cjs` sayıyı bu tablodan okur).

Kapı sınaması (aynı ölçümün kayıtlı çıktısıyla, `node scripts/hijyen/bagimlilik-denetimi.cjs --json <çıktı>`): **çıkış 0, TEMİZ** (yüksek/kritik 0, kabul listesinde 0, yeni 0, bayat kabul 0).

## 2 · GELİŞTİRME AĞACI (`pnpm audit`, `--prod` YOK; ölçüm 2026-12-12)

Bu PR'dan önce (master kilidi) iki yüksek kayıt vardı:

| GHSA | paket | önem | düzeltme | yol | çalışma zamanı | karar |
|---|---|---|---|---|---|---|
| `GHSA-37g9-w4hg-h9qr` | ws (kilitli 8.21.0) | yüksek | ≥8.23.0 | `.` → `@next/bundle-analyzer` → `webpack-bundle-analyzer` → `ws`; `happy-dom` → `ws` | yalnız geliştirme ve derleme | **kapatıldı** (ALT-270, bu PR): override `>=8.23.0 <9.0.0`, kilit 8.23.2 |
| `GHSA-mrhx-c7xc-m3w5` | zod (kilitli 3.25.76) | yüksek | ≥4.6.6 | `.` → `eslint-plugin-react-compiler` → `zod` | yalnız geliştirme (lint eklentisi) | **kabul**, `bagimlilik-kararlari.md` OPS-225 ALTINCI DURUM (değişmedi) |

Bu PR'dan sonra: yüksek 1 (zod, kabul), kritik 0, orta 0, düşük 0.

zod için ölçülen kapatma yolu (kabulün kaldırma şartı): `react-compiler/react-compiler` kuralını `eslint-plugin-react-hooks` 7.1.1'in derleyici kurallarına taşımak. Aynı kaynak kümesinde (`src/**/*.{ts,tsx}`, testler hariç, 753 dosya) eski eklenti 6 hata veriyor, yeni kuralların hepsi hata düzeyinde 77 dosyada 117 hata veriyor (84'ü `set-state-in-effect`). Kapatma kararı OPS'ta.

## 3 · BU TURDA DEĞİŞENLER

- `ws` override'ı yükseltildi, kilit farkı 12 satır.
- 11-14'ten bu yana 28 gün kayıt yazılmadı; tazelik satırı 14 günde uyarı veriyordu ama `ws` kaydı satırda görünmedi. Sebebi: satır kaydın kendi tablosunu okur, kayıt yenilenmedikçe yeni bir geliştirme ağacı kaydı hiçbir yüzeye çıkmaz. Haftalık `bagimlilik-denetimi.yml` yalnız üretim ağacını tarar ve kayıt dosyası yazmaz.

## 4 · ÖLÇÜM NOTU

- Ham çıktılar: `pnpm audit --prod --json` (kapı betiğine verildi) ve `pnpm audit --json`, pnpm 10.34.10 (CI'nin sürümü), aynı gün.
- Bu kayıt `outdated` taraması İÇERMEZ.
- Bir sonraki kayıt en geç **2026-12-26** (eşik 14 gün).
