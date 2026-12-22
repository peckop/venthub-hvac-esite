/**
 * `next build` içinde mi? ALT-361 toplu okuması bunu kullanır. Ortam okuması yükleyici dosyasında YASAKTIR (kiracı kaynak kapısı,
 * kiraci-kaynak.test.ts); bu yüzden ayrı küçük modüldedir. `yeniden-dene.ts` eski sitenin birebir kopyası olduğundan ona dokunulmaz.
 */
export const derlemeAsamasiMi = (): boolean => process.env.NEXT_PHASE === 'phase-production-build'
