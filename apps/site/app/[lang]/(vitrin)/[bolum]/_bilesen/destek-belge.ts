import type { SozlukAnahtari } from '@/i18n'

/**
 * Destek formundaki belge talebi kimlik tabloları (TSR-162, şartname J). Şartnameye göre kalıcı yeri `lib/destek/veri.ts`'tir
 * (ÜRÜN'ün dosyası); orada tablo açılana kadar burada durur, taşınınca bu dosya silinir (paylaşılan dosya talebi, rapora yazıldı).
 * Sözlük anahtarlarının hepsi tr.ts ve en.ts'te var; yeni metin yok.
 */
export const BELGE_TURLERI: readonly { id: string; ad: SozlukAnahtari }[] = [
  { id: 'katalog', ad: 'js.Kataloglar' },
  { id: 'foy', ad: 'js.Teknik föyler' },
  { id: 'cad', ad: 'js.CAD çizimleri' },
  { id: 'uygunluk', ad: 'js.Uygunluk beyanları' },
  { id: 'kilavuz', ad: 'js.Kurulum kılavuzları' },
]

/**
 * OPS onayladı (şartname açık soru 1, DS-52): `konu=belge` iken "Belge türü" ek alanı model seçimi olmadan da çizilir
 * (yeni sitede model arama yok) ve `?belge=` kimlikleriyle ön dolar. Karar "çizilmesin" olursa yalnız bu işlev boş dizi döner.
 */
export function belgeKonusuEkAlanlari(): readonly { id: string; etiket: SozlukAnahtari; yerTutucu: SozlukAnahtari }[] {
  return [{ id: 'belge', etiket: 'ds.destek-e-belge', yerTutucu: 'ds.destek-e-belge-ph' }]
}
