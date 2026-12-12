'use client'

import { cerezBandiniAc } from './cerez-olayi'

/** Alt bilgideki "Çerez tercihleri": bandı yeniden açar. */
export function CerezTetik({ ad }: { ad: string }) {
  return (
    <button
      type="button"
      onClick={cerezBandiniAc}
      className="min-h-hedef cursor-pointer border-0 bg-transparent p-0 text-left text-body-small text-text-on-dark-muted hover:text-text-on-dark"
    >
      {ad}
    </button>
  )
}
