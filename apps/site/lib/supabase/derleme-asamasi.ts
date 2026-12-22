/**
 * `next build` içinde mi? ALT-361 toplu okuması bunu kullanır. Ortam okuması yükleyici dosyasında YASAKTIR (kiracı kaynak kapısı,
 * kiraci-kaynak.test.ts); bu yüzden ayrı küçük modüldedir. `yeniden-dene.ts` eski sitenin birebir kopyası olduğundan ona dokunulmaz.
 */
export const derlemeAsamasiMi = (): boolean => process.env.NEXT_PHASE === 'phase-production-build'

/**
 * Derleme aşamasında VE adres kendi makinesini gösteriyorsa (127.0.0.1, localhost, [::1]) true. CI hızlı işi ve tarayıcı işi ALT-290'dan beri
 * sahte 127.0.0.1 adresiyle derler: orada okuma ağa gider ve düşer. Okuması fırlayan menü (URN-254) bu derlemeyi düşürmesin diye menü
 * burada "ortam kurulu değil" gibi davranır; gerçek adreste ve çalışma anında hiçbir şey değişmez.
 */
export const derlemedeSahteAdresMi = (): boolean => {
  if (!derlemeAsamasiMi()) return false
  try {
    const ana = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname
    return ana === '127.0.0.1' || ana === 'localhost' || ana === '[::1]' || ana === '::1'
  } catch {
    return false
  }
}
