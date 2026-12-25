'use server'

import trYardim from '@/i18n/sozluk/panel-yardim.tr.json'
import enYardim from '@/i18n/sozluk/panel-yardim.en.json'
import { sozluk } from '@/i18n'
import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { panelModulleri } from '@/lib/panel/menu'
import { panelKapisi } from '@/lib/yetki'
import { yardimIcerigi } from './coz'
import type { YardimIcerigi, YardimSozlugu } from './tipler'

/**
 * Panel yardımı (TSR-279): yardım sözlüğü (`panel-yardim.<dil>.json`, 66 sayfa) yalnız SUNUCUDA okunur; istemci paketine girmez. Yardım paneli
 * açılınca kabuk bu eylemi çağırır ve yalnız bulunulan sayfanın bölümlerini ve "Bütün konular" için AÇIK ekranların yardımını alır.
 * Dışa açık her işlev bir uç noktadır: ilk ifade `panelKapisi`; dil ve `secili` istemciden gelir ama doğrulanır (bilinmeyen kimlik → bölümsüz,
 * ekranda `yd.bos`); sonuç yalnız metindir, ham hata ya da sözlük sızmaz.
 */
export async function panelYardimiGetir(dil: string, secili: string): Promise<YardimIcerigi> {
  await panelKapisi()
  const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
  return yardimIcerigi({
    dil: gercekDil,
    secili: typeof secili === 'string' ? secili : '',
    moduller: panelModulleri(gercekDil),
    sozluk: sozluk(gercekDil),
    tr: trYardim as YardimSozlugu,
    en: enYardim as YardimSozlugu,
  })
}
