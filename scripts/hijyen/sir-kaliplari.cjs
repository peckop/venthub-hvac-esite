'use strict'
/**
 * Tam değer sır kalıpları: TEK KAYNAK (ARC-321).
 * Tüketiciler: scripts/hijyen/hafiza-yedek.cjs (yedeği durdurur), scripts/board/recep-sozu-defteri.cjs (maskeler).
 * Kalıplar tam değer arar (kırpılmış "..." parçaları eşleşmez); gevşetilmez, yeni aile eklenir.
 * Kaynaklar bayraksız (non-global) dizgedir: tüketici kendi bayrağını verir, `.test` lastIndex tuzağına düşmez.
 */
const TAM_DEGER = [
  'sk-ant-[A-Za-z0-9_-]{60,}',
  'sk-proj-[A-Za-z0-9_-]{40,}',
  'ghp_[A-Za-z0-9]{36}',
  'gho_[A-Za-z0-9]{36}',
  'lin_api_[A-Za-z0-9]{40}',
  'sbp_[a-f0-9]{40}',
  'xox[abprs]-[A-Za-z0-9-]{20,}',
  'eyJ[A-Za-z0-9_-]{80,}\\.[A-Za-z0-9_-]{20,}',
  'postgres(?:ql)?:\\/\\/[^ ]+:[^ @]+@',
]

module.exports = { TAM_DEGER }
