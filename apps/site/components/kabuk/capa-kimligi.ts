/**
 * Adres çubuğundaki `#çapa` kısmından öğe kimliği (TSR-181). Bozuk yüzde kodlaması (`/tr/destek#%`) `decodeURIComponent`i
 * `URIError` ile düşürür; çapa düzeltmesi sayfayı hata ekranına düşürmesin diye ham değere dönülür.
 */
export function capaKimligi(hash: string): string {
  const ham = hash.startsWith('#') ? hash.slice(1) : hash
  try {
    return decodeURIComponent(ham)
  } catch {
    return ham
  }
}

/** Ziyaretçi çapa düzeltmesinden önce kendisi bu kadar pikselden fazla kaydırdıysa düzeltme atlanır (onu geri çekmesin). */
export const KAYDIRMA_ESIGI = 40
