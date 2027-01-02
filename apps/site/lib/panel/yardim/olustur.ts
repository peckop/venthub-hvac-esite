import trYardim from '@/i18n/sozluk/panel-yardim.tr.json'
import enYardim from '@/i18n/sozluk/panel-yardim.en.json'
import { sozluk } from '@/i18n'
import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { panelModulleri } from '@/lib/panel/menu'
import { yardimIcerigi } from './coz'
import type { YardimIcerigi, YardimSozlugu } from './tipler'

/**
 * Yardım içeriğini kurar (TSR-279). Kapı YOKTUR: çağıran sunucu eylemi (üretimde `eylem.ts` oturum ve rol kapısından, ölçüm yolunda
 * `lib/panel-olcum/yardim-eylem.ts` üç ölçüm kilidinden) geçirir. Dil ve `secili` istemciden gelir ama doğrulanır (bilinmeyen dil
 * varsayılana düşer, bilinmeyen kimlik bölümsüz kalır ve ekranda `yd.bos` görünür). `kok` yalnız menü adreslerinin kökünü seçer
 * (ölçüm yolunda `/panel-olcum`); hangi ekranın açık sayıldığı adresin varlığından gelir, kökten değil.
 */
export function yardimiKur(dil: string, secili: string, kok?: string): YardimIcerigi {
  const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
  return yardimIcerigi({
    dil: gercekDil,
    secili: typeof secili === 'string' ? secili : '',
    moduller: panelModulleri(gercekDil, kok),
    sozluk: sozluk(gercekDil),
    tr: trYardim as YardimSozlugu,
    en: enYardim as YardimSozlugu,
  })
}
