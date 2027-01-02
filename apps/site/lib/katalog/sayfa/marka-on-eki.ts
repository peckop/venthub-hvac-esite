import type { Dil } from '@/lib/dil'
import { adBicim } from '@/lib/katalog/ad-bicim'

/**
 * Başlığa marka ön eki (URN-245): prototip ön eki ad verisinde yazıyorsa gösterir, yeni veride yazmaz; bu yüzden kural kalıcı olarak
 * aile bazında koddadır (ürün verisine yazılmaz) (20 Aralık, 1297 modelde ölçüldü). Vortice ailelerinde var, iki aile hariç; diğer markalarda
 * yalnız dört ailede. Ad markayla başlıyorsa ikinci kez yazılmaz.
 *
 * Ana sayfa kartı ve teklif listesine giden `adlar` (TL-23) bu tek yerden okunur: liste kalemi her sayfada kartla aynı markalı adı taşır.
 */
const ON_EKSIZ_VORTICE_AILELERI: ReadonlySet<string> = new Set(['vortice-vort-qbk-sal-kc-evo', 'vortice-vorticent-cms-atex'])
const ON_EKLI_DIGER_AILELER: ReadonlySet<string> = new Set([
  'seat-serisi',
  'avens-hiz-anahtarlari',
  'avens-dikdortgen-kanal-radyal',
  'avens-isi-geri-kazanim',
])

/** Ad marka adıyla başlıyor mu: marka adı tam sözcük olarak baştadır (ardından boşluk, tire ya da hiçbir şey). Marka adları Latindir: karşılaştırma `en` yereliyle. */
export function markaylaBaslar(ad: string, marka: string): boolean {
  const a = ad.toLocaleLowerCase('en')
  const b = marka.toLocaleLowerCase('en')
  return a.startsWith(b) && !/^[\p{L}\p{N}]/u.test(a.slice(b.length))
}

/** Model sekme başlığı (URN-252): ad markayla başlıyorsa aynen, başlamıyorsa marka başa eklenir; aile kuralı yok (her model). Marka yoksa ad aynen. */
export function sekmeBasligiMarkali(ad: string, marka: string | undefined): string {
  return marka === undefined || marka.trim() === '' || markaylaBaslar(ad, marka.trim()) ? ad : `${marka.trim()} ${ad}`
}

export function markaOnEkli(ad: string, marka: string | undefined, aileKodu: string): string {
  if (marka === undefined || markaylaBaslar(ad, marka)) return ad
  const onEkli =
    marka.toLocaleLowerCase('en') === 'vortice' ? !ON_EKSIZ_VORTICE_AILELERI.has(aileKodu) : ON_EKLI_DIGER_AILELER.has(aileKodu)
  return onEkli ? `${marka} ${ad}` : ad
}

/** Modelin her iki dildeki liste adı: marka ön ekli, harf düzeni düzeltilmiş; o dilde ad yoksa `null`. */
export function modelListeAdlari(
  model: { ad_tr: string | null; ad_en: string | null },
  markaAdi: string | undefined,
  aileKodu: string,
): { tr: string | null; en: string | null } {
  const bir = (dil: Dil): string | null => {
    const ham = (dil === 'tr' ? model.ad_tr : model.ad_en)?.trim() ?? ''
    return ham === '' ? null : adBicim(markaOnEkli(ham, markaAdi, aileKodu), dil)
  }
  return { tr: bir('tr'), en: bir('en') }
}
