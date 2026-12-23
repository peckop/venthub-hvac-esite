import type { MekanIzi } from '@/lib/katalog/sayfa/mekan-izi'
import type { FormDegerleri } from './form-durumu'

/**
 * Teklif iste formunun başlangıç durumu mekân izinden (URN-351; prototip `templates/teklif-formu/TeklifFormu.dc.html` 78: başlangıç durumu `vh-mekan`dan).
 * Uygulama alanı (bina türü, mekân) sayfası ya da ana sayfadaki mekân seçimi oturuma `{ id, ad }` yazar (`mekanIziYaz`); form açılınca iz bir sektör
 * kimliğiyle örtüşüyorsa (örn. `konut`) o çip seçili gelir. SAF: depoya erişmez, izi çağıran okur.
 *
 * Kurallar: iz yoksa ya da bozuksa (çağıran `null` verir) hiçbir şey seçilmez; iz sektör listesinde olmayan bir mekânsa (örn. `banyo-tuvalet`) hiçbir şey
 * seçilmez; form zaten sektör taşıyorsa (taslak ya da kullanıcı seçimi) ONUN seçimi kalır, iz ezmez.
 */
export function mekanBaslangici(form: FormDegerleri, iz: MekanIzi | null, sektorKimlikleri: readonly string[]): FormDegerleri {
  if (iz === null || form.sektor.length > 0 || !sektorKimlikleri.includes(iz.id)) return form
  return { ...form, sektor: [iz.id] }
}
