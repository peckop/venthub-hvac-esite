'use client'

import { cerezBandiniAc } from './cerez-olayi'

export type CerezTetikGorunumu = 'telefon' | 'masaustu'

/** Alt bilgi satırındaki öteki bağlantılarla aynı görünüm (yerleşime göre). */
const SINIF: Record<CerezTetikGorunumu, string> = {
  telefon: 'min-h-hedef cursor-pointer border-0 bg-transparent p-0 text-left text-body-small text-text-on-dark underline underline-offset-4',
  masaustu: 'relative min-h-bosluk-32 cursor-pointer border-0 bg-transparent p-0 text-left text-caption text-text-on-dark-muted hover:text-text-on-dark',
}

/** Alt bilgideki "Çerez tercihleri": bandı yeniden açar. */
export function CerezTetik({ ad, gorunum }: { ad: string; gorunum: CerezTetikGorunumu }) {
  return (
    <button type="button" onClick={cerezBandiniAc} className={SINIF[gorunum]}>
      {gorunum === 'masaustu' ? <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-hedef -translate-y-1/2" /> : null}
      {ad}
    </button>
  )
}
