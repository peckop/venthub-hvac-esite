# apps/site — yeni site (vitrin + panel/ERP)

Plan ve geçici cetvel: `docs/plans/yeni-site-ortak-temel-2026-12-10.md` (ALT-260). Dalga 0 kartı: ALT-261.

Bu klasör kökteki eski siteden **ayrıdır**:

- kök `tsc`, kök ESLint ve canlı imaj (`.dockerignore`) bu klasörü taramaz; bugün burada test yok, ilk test
  kök Vitest dışlamasıyla birlikte gelir (yoksa kök kurulumla toplanır);
- bu klasörün kendi ESLint'i (any yasağı dahil) henüz yok: sonraki dilimin ilk işi, o gelene kadar gerçek kod girmez;
- tip denetimi `.github/workflows/yeni-site.yml` işinde koşar ve her PR'da çalışır;
- şema tipleri tek dosyadan okunur (`src/types/database.types.ts`); kopya yok.

Dalga 0'ın ilk adımında burada yalnız tip denetimi kanıtı için küçük bir çekirdek var; Next 16 uygulaması,
`package.json` ve kendi test/lint ayarları sonraki PR'larda gelir.
