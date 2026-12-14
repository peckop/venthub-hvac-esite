/**
 * Önceden üretim kapısının bağımlılıkları (URN-189 D0). Gerçek bağlama `yukleyiciler.ts`'te; DI ile verilir ki mantık saf
 * ve sahtesiz test edilebilsin.
 */
export interface HazirlikBagimliliklari {
  /** Supabase okuma ortamı (halka açık URL ve anahtar) kurulu mu? */
  ortamHazirMi(): boolean
  /** Katalog okunabiliyor mu diye tek ucuz okuma; okunamıyorsa fırlatır. */
  sondaj(): Promise<unknown>
}

/**
 * Derleme anında katalog hazır mı? Sayfa gövdesi her adres için veritabanından okur. Ortam değişkeni yoksa (yerel derleme) ya da
 * katalog okunamıyorsa (CI hızlı işi ve tarayıcı işi ALT-290'dan beri sahte 127.0.0.1 adresiyle derler, okuma 'fetch failed' ile
 * düşer; imaj işi PR'da canlı değişkenle derler ve migration henüz uygulanmamış olabilir) önceden üretilecek 2668 sayfanın
 * hepsi hata verir ve derleme düşer. Sondaj (`kategoriAgaciYukle`) URN-193'ten beri `unstable_cache`'ten geçer: hata önbelleğe
 * yazılmaz, aynen yükselir ve burada yakalanır.
 *
 * Bu durumda `false` döner (çağıran boş liste verir, sayfalar üretilmez) ve neden `process.emitWarning` ile derleme
 * çıktısına YAZILIR: hata yutulur ama görünmez kalmaz. Katalog hazırsa `true`; satır eksikliği (yayında olmayan kayıt)
 * hazırlık sorunu değildir, sayfa o adres için 404 verir.
 */
export async function katalogHazirMi(bagimliliklar: HazirlikBagimliliklari): Promise<boolean> {
  if (!bagimliliklar.ortamHazirMi()) {
    process.emitWarning('URN-189: Supabase ortamı kurulu değil; katalog sayfaları (ürünler ve uygulama alanları) önceden üretilmiyor.')
    return false
  }
  try {
    await bagimliliklar.sondaj()
    return true
  } catch (hata) {
    const neden = hata instanceof Error ? hata.message : 'bilinmeyen hata'
    process.emitWarning(`URN-189: katalog okunamadı (${neden}); katalog sayfaları önceden üretilmiyor.`)
    return false
  }
}
