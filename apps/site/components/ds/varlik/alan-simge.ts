/// <reference types="next/image-types/global" />
import atex from './alan/venthub-sen-atex-24-tamrenk.svg'
import depoLojistik from './alan/venthub-sen-depo-lojistik-24-tamrenk.svg'
import fabrikaUretim from './alan/venthub-sen-fabrika-uretim-24-tamrenk.svg'
import galvaniz from './alan/venthub-sen-galvaniz-24-tamrenk.svg'
import genelBina from './alan/venthub-sen-genel-bina-24-tamrenk.svg'
import havaAritma from './alan/venthub-sen-hava-aritma-24-tamrenk.svg'
import hastaneSaglik from './alan/venthub-sen-hastane-saglik-24-tamrenk.svg'
import ilacKimyaTesisi from './alan/venthub-sen-ilac-kimya-tesisi-24-tamrenk.svg'
import kafe from './alan/venthub-sen-kafe-24-tamrenk.svg'
import kapaliHavuzSpa from './alan/venthub-sen-kapali-havuz-spa-24-tamrenk.svg'
import kimyaLaboratuvari from './alan/venthub-sen-kimya-laboratuvari-24-tamrenk.svg'
import konutHavalandirmasi from './alan/venthub-sen-konut-havalandirmasi-24-tamrenk.svg'
import magazaGirisi from './alan/venthub-sen-magaza-girisi-24-tamrenk.svg'
import okulEgitim from './alan/venthub-sen-okul-egitim-24-tamrenk.svg'
import otel from './alan/venthub-sen-otel-24-tamrenk.svg'
import otopark from './alan/venthub-sen-otopark-24-tamrenk.svg'
import restoran from './alan/venthub-sen-restoran-24-tamrenk.svg'
import siginak from './alan/venthub-sen-siginak-24-tamrenk.svg'
import tarimHayvancilik from './alan/venthub-sen-tarim-hayvancilik-24-tamrenk.svg'
import ticariAlanOfis from './alan/venthub-sen-ticari-alan-ofis-24-tamrenk.svg'
import katFan from './alan/venthub-kat-fan-24-tamrenk.svg'

/**
 * Uygulama alanı (sektör) simgeleri: prototip `brand/icons/venthub-sen-<kimlik>-24-tamrenk.svg` dosyaları değiştirilmeden alındı
 * (Design K23: elle çizilmez). Prototipte `VHKatalog.alanSimge(kimlik, 24)`; listede olmayan kimlik fan simgesine düşer
 * (`venthub-kat-fan`, prototip 11-03 kuralı). Next içe aktarımı `{src}`, vitest düz adres verir.
 */
const adres = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)

const ALAN_SIMGELERI: Readonly<Record<string, string>> = {
  atex: adres(atex),
  galvaniz: adres(galvaniz),
  'hava-aritma': adres(havaAritma),
  'ilac-kimya-tesisi': adres(ilacKimyaTesisi),
  'kapali-havuz-spa': adres(kapaliHavuzSpa),
  'kimya-laboratuvari': adres(kimyaLaboratuvari),
  'konut-havalandirmasi': adres(konutHavalandirmasi),
  'magaza-girisi': adres(magazaGirisi),
  siginak: adres(siginak),
  'ticari-alan-ofis': adres(ticariAlanOfis),
  otel: adres(otel),
  restoran: adres(restoran),
  kafe: adres(kafe),
  'hastane-saglik': adres(hastaneSaglik),
  'okul-egitim': adres(okulEgitim),
  'fabrika-uretim': adres(fabrikaUretim),
  'depo-lojistik': adres(depoLojistik),
  otopark: adres(otopark),
  'tarim-hayvancilik': adres(tarimHayvancilik),
  'genel-bina': adres(genelBina),
}

/** Kimlik → 24 px tam renk simge adresi; kimlik yoksa (`null`/boş) `null`, listede olmayan kimlik fan simgesi. */
export function alanSimgesi(kimlik: string | null | undefined): string | null {
  if (kimlik === null || kimlik === undefined || kimlik === '') return null
  return ALAN_SIMGELERI[kimlik] ?? adres(katFan)
}
