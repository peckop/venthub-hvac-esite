# `omitClaudeMd` pilotu ölçümü (HRT-152) — 7 Aralık 2026

Kart: ARC-359 (OPS emri, 6 Aralık). Pilot: HRT-152, PR 2773 (9600908cd); alan `harita-arastirmaci` ve `harita-dogrulayici` tanımlarında `omitClaudeMd: true`.
Ortam: Claude Code CLI 2.1.323 (native), masaüstü uygulamasında koşan ARAÇ penceresinden açılan arka plan alt ajanları.
Defter: ölçüldü (bu belge). Tek koşum; eğilim değildir.

## Yöntem

Aynı departmandan, ikisi de salt okuma iki ajan karşılaştırıldı:

- Alanlı ajan: `harita-arastirmaci` (`omitClaudeMd: true`).
- Alansız ajan: `harita-curutucu` (alan yok).

Her ikisi `name` verilmeden açıldı ve aynı görevi aldı.

- **Sonda 1:** Ajan önce hiçbir araç kullanmadan bağlamında ne olduğunu söyledi, sonra aynı okuma görevini yaptı (`execution-method-standard.md` §10.3).
- **Sonda 2:** Ajan hiçbir araç kullanmadı. Yalnız bağlam soruldu: CLAUDE.md'de yalnız orada geçen bir ayrıntı (`deno check` bayrağı), o metnin bağlama hangi çerçeveyle geldiği, ajan hafızası bölümü ve `.claude/CLAUDE.md`.

## Bulgular

| Soru | Alanlı (`harita-arastirmaci`) | Alansız (`harita-curutucu`) |
|---|---|---|
| Proje CLAUDE.md bağlamda mı | **Evet**: "Contents of …\CLAUDE.md (project instructions, checked into the codebase):" çerçevesi birebir | Evet, aynı çerçeve |
| CLAUDE.md'ye özgü ayrıntı (`--node-modules-dir=none`) | Doğru | Doğru |
| `.claude/CLAUDE.md` (graphify) | Evet | Evet |
| `.claude/rules/filo-ortak.md` | Evet | Evet |
| Ajan hafızası (`## MEMORY.md`) | Evet (sonda 2'de birebir ilk iki satır); sonda 1'de yanlış okundu | Evet |
| Rol kartı (Görev satırı) | Yok, yalnız departman adı ve hafızadaki alan listesi | Aynı |
| §10.3 okuma görevi | Doğru: başlık, kural, satır numaralı üç olgu | Doğru |
| Belirteç, sonda 2 (araçsız) | 118.903 | 126.041 |
| Belirteç, sonda 1 (araçlı) | 140.295 (3 araç) | 155.267 (4 araç; bağlama ayrıca bir skill gövdesi girdi) |

## Hüküm

**`omitClaudeMd` bu sürümde CLAUDE.md'yi düşürmüyor.** Alanı taşıyan ajanın bağlamına proje CLAUDE.md'si ve `.claude/CLAUDE.md` alansız ajandakiyle aynı çerçeveyle geliyor. Alan, pilotun hedeflediği belirteç tasarrufunu sağlamıyor; kural kaybı riski de gerçekleşmiyor.

Araçsız sondada alanlı ajan yaklaşık 7.100 belirteç daha az harcadı. Farkın kaynağı ölçülmedi. Çıktı uzunluğu ve ajan tanımı farkı (rol metni, hafıza dosyası) adaylardır. Tek koşum olduğu için bu fark alana bağlanamaz.

**Öneri: geri al.** Alan etkisiz ama tanımda duruyor ve tanım üreticisinde (`scripts/belge/ajan-tanimi-uret.cjs`) bir pilot kolu ile bir conformance testi (`ajan-tanimlari.test.ts`) taşıyor. Okuyanı "bu ajan CLAUDE.md görmüyor" diye yanıltır. Geri alma PR'ını HARİTA açar (emir). Alan, CLI sürüm notlarında davranış değişikliği görülürse yeniden ölçülür.

Ölçülmeyenler:

- Alan, ön planda (foreground) açılan ya da ana pencere olarak başlatılan ajanda farklı davranıyor olabilir.
- Belgelerde alanın yalnız belirli CLAUDE.md katmanlarını (kullanıcı, proje, yerel) düşürdüğü yazıyor olabilir; resmi belge okunmadı.
