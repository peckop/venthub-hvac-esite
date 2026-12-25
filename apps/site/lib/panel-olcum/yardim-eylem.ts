'use server'

import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { yardimiKur } from '@/lib/panel/yardim/olustur'
import type { YardimIcerigi } from '@/lib/panel/yardim/tipler'
import { panelOlcumKapisi } from './ortam'

/**
 * Panel ÖLÇÜM yolu yardım eylemi (TSR-279): oturumsuz, salt okunur eşi `lib/panel/yardim/eylem.ts`'in. Üretim yetki kapısını çağırmaz; yerine
 * üç ölçüm kilidi (`ortam.ts`: NODE_ENV, VENTHUB_OLCUM_PANEL=1, yerel host) ilk işte koşar, kapalıysa 404. Ölçüm rota düzeni zaten üretimde
 * `notFound()` verir; bu eylem de üretimde kendi kapısında reddeder (dışa açık her işlev bir uç noktadır). Yazma yok, veritabanı yok:
 * yardım metni statik bir sözlükten gelir. Menü adresleri `/panel-olcum` altındadır.
 */
export async function panelOlcumYardimiGetir(dil: string, secili: string): Promise<YardimIcerigi> {
  await panelOlcumKapisi()
  return yardimiKur(dil, secili, PANEL_OLCUM_KOKU)
}
