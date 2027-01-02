import { guvenliAdres } from '@/components/ds/listing/guvenliAdres'

/**
 * Görsel adresi çözücüsü: SİTENİN kullandığıyla aynıdır. Vitrin `katalog_model_gorsel.yol` değerini `yol.trim()` ile alır ve tasarım sisteminin
 * `guvenliAdres` süzgecinden geçirir (ProductCover, DataTable `gorsel`); tablo kısıtı `yol`u `https://medya.venthub.com.tr/...` ile sınırlar
 * (M1 `katalog_model_gorsel_yol_medya_ck`). İkinci bir çözücü YAZILMAZ: bu işlev yalnız aynı iki adımı (kırp, süz) ve "https mi" denetimini yapar.
 * Boş, süzgeçten geçmeyen (şema dışı, `//host`) ya da https olmayan adres `null` döner: çağıran önizleme yerine BOŞ kutu çizer, adres uydurmaz.
 */
export function gorselAdresi(yol: string | null | undefined): string | null {
  const kirpik = typeof yol === 'string' ? yol.trim() : ''
  if (kirpik === '') return null
  const guvenli = guvenliAdres(kirpik)
  return guvenli !== undefined && /^https:\/\//i.test(guvenli) ? guvenli : null
}

/** Dosya adı: adresin son yol parçası (sorgu ve parça atılır, yüzde kodu çözülür). Çözülemezse parçanın kendisi; boşsa boş dizge. */
export function dosyaAdiOku(yol: string): string {
  const yolKismi = yol.trim().split(/[?#]/)[0] ?? ''
  const parcalar = yolKismi.split('/').filter((p) => p !== '')
  const son = parcalar[parcalar.length - 1] ?? ''
  try {
    return decodeURIComponent(son)
  } catch {
    return son
  }
}

/** Yükleme tarihi (tablodaki `created_at`): gün, ay, yıl; saat dilimi sabit (sunucu ve tarayıcı aynı yazar). Geçersizse `null`. */
export function tarihYaz(iso: string, dil: 'tr' | 'en'): string | null {
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return null
  return new Intl.DateTimeFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Istanbul' }).format(new Date(t))
}

/** Alt metin dolu mu (boşluk dolu sayılmaz). */
export const altMetniVarMi = (alt: string | null): boolean => alt !== null && alt.trim() !== ''

/** Alt metni EKSİK: Türkçe ya da İngilizce boş (şartname GM-2). */
export const altMetniEksikMi = (altTr: string | null, altEn: string | null): boolean => !altMetniVarMi(altTr) || !altMetniVarMi(altEn)
