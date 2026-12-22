/// <reference types="next/image-types/global" />
import yardim from '../../../kabuk/varlik/venthub-ui-yardim-22.svg'
import model from './venthub-ui-model-22.svg'
import onay from './venthub-ui-onay-22.svg'
import proje from './venthub-ui-proje-22.svg'
import seri from './venthub-ui-seri-22.svg'

/**
 * İndirme Merkezi süzgecindeki tür satırlarının 22 px simgeleri: prototip `assets/icons/ui/venthub-ui-{seri,model,proje,yardim,onay}-22.svg`
 * dosyaları değiştirilmeden alındı (Design K23: elle çizilmez; `yardim` kabuğun varlığıyla aynı bayt, ikinci kopya açılmadı).
 * Next içe aktarımı `{src}`, vitest düz adres verir.
 */
const adres = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)

export type BelgeSimgeKimligi = 'seri' | 'model' | 'proje' | 'yardim' | 'onay'

const BELGE_SIMGELERI: Readonly<Record<BelgeSimgeKimligi, string>> = {
  seri: adres(seri),
  model: adres(model),
  proje: adres(proje),
  yardim: adres(yardim),
  onay: adres(onay),
}

/** Simge kimliği → 22 px simge adresi. */
export function belgeSimgesi(kimlik: BelgeSimgeKimligi): string {
  return BELGE_SIMGELERI[kimlik]
}
