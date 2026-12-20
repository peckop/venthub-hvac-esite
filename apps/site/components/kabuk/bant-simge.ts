/// <reference types="next/image-types/global" />
import uiTelefon from './varlik/ui-telefon.svg'
import uiHesapla from './varlik/venthub-ui-hesapla-22.svg'
import uiIletisim from './varlik/venthub-ui-iletisim-22.svg'
import uiIndir from './varlik/venthub-ui-indir-22.svg'
import uiYardim from './varlik/venthub-ui-yardim-22.svg'

/* Simge dosyaları prototipten değiştirilmeden alındı (Design K23: elle çizilmez). Next içe aktarımı {src}, vitest düz adres verir. */
const adres = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)

/** Başlığın ikinci katındaki sağ bağlantıların simgeleri (prototip dosya adlarıyla). */
export const BANT_SIMGELERI = {
  'ui-telefon.svg': adres(uiTelefon),
  'venthub-ui-hesapla-22.svg': adres(uiHesapla),
  'venthub-ui-iletisim-22.svg': adres(uiIletisim),
  'venthub-ui-indir-22.svg': adres(uiIndir),
  'venthub-ui-yardim-22.svg': adres(uiYardim),
} as const
