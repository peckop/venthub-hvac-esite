/// <reference types="next/image-types/global" />
import eposta from './kanal/ui-eposta.svg'
import iletisim from './kanal/ui-iletisim.svg'
import telefon from './kanal/ui-telefon.svg'

/**
 * İletişim sayfası "Hızlı ulaşım" kartlarının sol simgeleri: prototip `assets/icons/ui/ui-iletisim|ui-telefon|ui-eposta.svg`
 * dosyaları değiştirilmeden alındı (Design K23: elle çizilmez). Next içe aktarımı `{src}`, vitest düz adres verir.
 */
const adres = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)

export type KanalSimgeKimligi = 'whatsapp' | 'telefon' | 'eposta'

const KANAL_SIMGELERI: Readonly<Record<KanalSimgeKimligi, string>> = {
  whatsapp: adres(iletisim),
  telefon: adres(telefon),
  eposta: adres(eposta),
}

/** Kanal kimliği → 24 px simge adresi. */
export function kanalSimgesi(kimlik: KanalSimgeKimligi): string {
  return KANAL_SIMGELERI[kimlik]
}
