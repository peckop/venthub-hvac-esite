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
 * Derleme anında katalog hazır mı? Sayfa gövdesi her adres için veritabanından okur. Ortam değişkeni yoksa (CI hızlı işi ve
 * tarayıcı işi değişkensiz derler) ya da katalog tabloları o ortamda okunamıyorsa (imaj işi PR'da canlı değişkenle derler;
 * migration henüz uygulanmamış olabilir) 2668 önceden üretim sayfasının tamamı hata verir ve derleme düşer.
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
