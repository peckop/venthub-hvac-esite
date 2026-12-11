// ALT-261 Dalga 0 — yeni sitenin (apps/site) kendi ESLint'i. Kök eslint.config.cjs apps/**'i yok sayar;
// bu dosya `.github/workflows/yeni-site.yml` işinde `apps/site` klasöründen koşar.
// Kural 3 (tip güvenliği): `any` ve tip susturma yorumları yasak. Satır içi yapılandırma yorumu kapalı:
// kural yorumla kapatılamaz. Sonraki dilimler (React, i18n, design token) kurallarını buraya ekler.
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['node_modules/**', '.next/**'] },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    rules: {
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
