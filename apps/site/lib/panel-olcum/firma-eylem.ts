'use server'

import type { FirmaYazmaSonucu } from '@/lib/panel/ayar/firma-yazma'
import { panelOlcumKapisi } from './ortam'

/**
 * Panel ÖLÇÜM yolu Firma bilgileri "kaydet" eylemi (TSR-288): üretim eylemi (`panel/ayarlar/firma/eylemler.ts`) kapalıyken (`FIRMA_KAYDI_ACIK`) ölçüm yolu da alanları
 * devre dışı çizip kayıt çubuğunu hiç göstermiyordu; Tasarım alt yapışık çubuğu (Kaydedilmemiş değişiklik / Değişiklikleri geri al / Kaydet) ölçemiyordu.
 * Bu eylem YAZMAZ: veritabanı, istemci, ağ yok; girdiyi görmez, yalnız başarılı döner (çubuk "Kayıtlı"ya geçer). Üretim yetki kapısını çağırmaz; yerine ölçüm kilitleri
 * (`ortam.ts`: NODE_ENV, VENTHUB_OLCUM_PANEL=1, yerel host) ilk işte koşar, kapalıysa 404 (dışa açık her işlev bir uç noktadır).
 */
export async function panelOlcumFirmaKaydet(): Promise<FirmaYazmaSonucu> {
  await panelOlcumKapisi()
  return { ok: true, guncelleme: '' }
}
