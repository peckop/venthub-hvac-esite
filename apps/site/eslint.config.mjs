// ALT-261 Dalga 0 — yeni sitenin (apps/site) kendi ESLint'i. Kök eslint.config.cjs apps/**'i yok sayar;
// bu dosya `.github/workflows/yeni-site.yml` işinde kökten `--config` ile koşar.
// Kural 3 (tip güvenliği): `any` ve tip susturma yorumları yasak. Satır içi yapılandırma yorumu kapalı:
// kural yorumla kapatılamaz. React: react-hooks ve React Compiler kurallarının HEPSİ error (plan §5.1, OPS-180 şart 1).
// Design token (CLAUDE.md kural 8, plan §2.6): Tailwind sınıflarında keyfi değer ve değer taşıyan varyant error;
// yerel kural `eslint-kurallari/tailwind-keyfi-deger.mjs` (yeni bağımlılık yok; kapsam, istisna ve gerekçe orada).
// Sonraki dilimler (i18n) kurallarını buraya ekler.
//
// Desenler `**/` ile başlar: `--config` ile kökten koşulunca ESLint desenleri çalışma dizinine göre çözer;
// `.next/**` yazılsaydı apps/site/.next taranırdı (ALT-261 denetçi bulgusu).
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'
import { yerelEklenti } from './eslint-kurallari/tailwind-keyfi-deger.mjs'

const KAYNAK = ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx', '**/*.mjs']

/** Eklentinin güncel önerilen setindeki her kural error'a yükseltilir (uyarı düzeyinde bırakılan yok). */
const reactKurallari = Object.fromEntries(
  Object.keys(reactHooks.configs['recommended-latest'].rules).map((kural) => [kural, 'error']),
)

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/.next/**', '**/next-env.d.ts'] },
  ...tseslint.configs.recommended.map((c) => ({ ...c, files: KAYNAK })),
  {
    files: KAYNAK,
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    plugins: { 'react-hooks': reactHooks, venthub: yerelEklenti },
    rules: {
      ...reactKurallari,
      'venthub/tailwind-keyfi-deger': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': ['error', {
        'ts-expect-error': true,
        'ts-ignore': true,
        'ts-nocheck': true,
        'ts-check': false,
      }],
      'no-console': 'error',
    },
  },
)
