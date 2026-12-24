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
const loopbackAdresMi = (): boolean => {
  try {
    const ana = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname
    return ana === '127.0.0.1' || ana === 'localhost' || ana === '[::1]' || ana === '::1'
  } catch {
    return false
  }
}

export const derlemedeSahteAdresMi = (): boolean => derlemeAsamasiMi() && loopbackAdresMi()

/**
 * Test sunucusu bayrağı (URN-254): CI'ın tarayıcı işi derlenmiş uygulamayı sahte 127.0.0.1 adresiyle BAŞLATIR ve çalışma anında menü okuması
 * ağa gidip düşer (axe sayfaları 500 alır). Çalışma anında karar adrese göre VERİLMEZ (kendi sunucumuzda yerel adres gerçek olabilir):
 * yalnız sunucuyu başlatan yer `E2E_SAHTE_SUPABASE=1` verirse menü okumayı atlar. Bayrak yoksa çalışma anında hata fırlamaya devam eder.
 * Bayrak YETMEZ, adres de loopback olmalı (bağımsız denetim): canlıya yanlışlıkla sızan bayrak gerçek adreste etkisiz kalır, sessiz boş menü olmaz.
 */
export const sahteOrtamBayragiVarMi = (): boolean => process.env.E2E_SAHTE_SUPABASE === '1' && loopbackAdresMi()
