'use server'

import type { MagazaYazmaSonucu } from '@/lib/panel/ayar/magaza-yazma'
import { panelOlcumKapisi } from './ortam'

/**
 * Panel ÖLÇÜM yolu Site bilgileri "yeni seri açarken marka zorunlu" kaydet eylemi (OPS-988; kalıp `firma-eylem.ts`): ölçüm yolu anahtarı kilitsiz çizip yapışık
 * "Kaydedilmemiş değişiklik" çubuğunu ölçebilsin diye. Bu eylem YAZMAZ: veritabanı, istemci, ağ yok; girdiyi görmez, yalnız başarılı döner. Üretim yetki kapısını
 * çağırmaz; ölçüm kilitleri (`ortam.ts`) ilk işte koşar, kapalıysa 404.
 */
export async function panelOlcumMarkaZorunluKaydet(): Promise<MagazaYazmaSonucu> {
  await panelOlcumKapisi()
  return { ok: true, guncelleme: '' }
}
