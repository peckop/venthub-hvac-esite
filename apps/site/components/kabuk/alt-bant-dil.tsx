'use client'

import { usePathname } from 'next/navigation'
import { esDilaGit } from './dil-gecisi'

/** Prototip `dilEl`: eşit aralıklı yazı, etkin dilde 1 px alt çizgi. */
const DIL_BAGLANTI = 'inline-flex min-h-hedef min-w-hedef items-center justify-center border-b px-bosluk-6 font-mono text-caption font-semibold no-underline'
const DIL_HARF = { letterSpacing: '0.06em' } as const

/**
 * Alt bilginin TR/EN grubu (ALT-491). Sunucu çıktısı dilin ana sayfasına giden düz bağlantıdır (betik kapalıyken de çalışır); tıklanınca sayfanın eşlenik
 * adresine gider (`/tr/hesapla` -> `/en/calculate`). Ctrl/Cmd/Shift/orta tuş ve etkin dil bağlantısı tarayıcıya bırakılır.
 */
export function AltBantDil({ etiket, dil }: { etiket: string; dil: 'TR' | 'EN' }) {
  const sayfaYolu = usePathname()
  return (
    <div role="group" aria-label={etiket} className="-ml-bosluk-6 flex gap-bosluk-4">
      {(['TR', 'EN'] as const).map((d) => (
        <a
          key={d}
          href={`/${d.toLowerCase()}`}
          lang={d.toLowerCase()}
          aria-current={d === dil ? 'true' : undefined}
          className={`${DIL_BAGLANTI} ${d === dil ? 'border-b-text-on-dark text-text-on-dark' : 'border-b-transparent text-text-on-dark-muted'}`}
          style={DIL_HARF}
          onClick={(olay) => {
            if (d === dil || olay.defaultPrevented || olay.button !== 0 || olay.metaKey || olay.ctrlKey || olay.shiftKey || olay.altKey) return
            olay.preventDefault()
            esDilaGit(sayfaYolu, d === 'EN' ? 'en' : 'tr')
          }}
        >
          {d}
        </a>
      ))}
    </div>
  )
}
