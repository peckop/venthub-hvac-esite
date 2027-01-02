import type { SozlukAnahtari } from '@/i18n'
import { belgeAyari, belgeDizini, seriKatalogu, type BelgeAyari } from '@/lib/belgeler/veri'
import type { DestekSeriKatalogu } from './destek-belge-kipi'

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

/**
 * Belge kipi için sunucuda hazırlanan düz katalog listesi (URN-352): dizindeki her seri kodu ve aile kimliği için `seriKatalogu` sonucu (model sayfasıyla
 * aynı eşleştirme ve aynı PDF kurucusu). PDF'i olmayan satır, PDF kökü yapılandırılmamış ortam ve boş dizin: boş liste (adres uydurulmaz).
 */
export function destekSeriKataloglari(ham: unknown = belgeDizini(), ayar: BelgeAyari = belgeAyari()): DestekSeriKatalogu[] {
  if (!Array.isArray(ham)) return []
  const kodlar = new Set<string>()
  for (const r of ham) {
    if (r === null || typeof r !== 'object' || Array.isArray(r)) continue
    const { aile, seriler } = r as Record<string, unknown>
    if (typeof aile === 'string' && aile.trim() !== '') kodlar.add(aile.trim())
    if (Array.isArray(seriler)) for (const k of seriler) if (typeof k === 'string' && k.trim() !== '') kodlar.add(k.trim())
  }
  const liste: DestekSeriKatalogu[] = []
  for (const kod of kodlar) {
    const k = seriKatalogu(ham, kod, ayar)
    if (k !== null) liste.push({ kod, ad: k.ad, pdf: k.pdf })
  }
  return liste
}
