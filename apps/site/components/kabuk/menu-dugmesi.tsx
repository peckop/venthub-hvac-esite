'use client'

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

/**
 * Kabuğun tek etkileşimli ucu: dar ekranda gezinme alanını açıp kapatan düğme.
 * Geniş ekranda (md ve üstü) gezinme her zaman görünür, düğme gizlenir. Gezinme içeriği sunucudan gelir (children);
 * bu bileşen yalnız görünürlüğü yönetir. Esc kapatır ve odağı düğmeye geri verir. Odak halkası taban.css'deki tek
 * yerden gelir (:focus-visible, token'lı); burada yeniden yazılmaz.
 *
 * `etiket` sözlükten gelen erişilebilir addır (düz metin yazılmaz). Metni olmayan düğmede ad zorunludur.
 */
export function MenuDugmesi({ etiket, children }: { etiket: string; children: ReactNode }) {
  const [acik, setAcik] = useState(false)
  const kimlik = useId()
  const dugme = useRef<HTMLButtonElement>(null)

  function tusaBasildi(olay: KeyboardEvent<HTMLElement>) {
    if (olay.key !== 'Escape' || !acik) return
    setAcik(false)
    dugme.current?.focus()
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center" onKeyDown={tusaBasildi}>
      <button
        ref={dugme}
        type="button"
        aria-label={etiket}
        aria-expanded={acik}
        aria-controls={kimlik}
        onClick={() => setAcik((onceki) => !onceki)}
        className="flex h-hedef w-hedef items-center justify-center self-start rounded-kucuk border border-border-control bg-surface-card text-primary-navy transition-colors duration-hizli ease-hareket hover:bg-surface-inset md:hidden"
      >
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="h-bosluk-24 w-bosluk-24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          {acik ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      <div id={kimlik} className={acik ? 'block' : 'hidden md:block'}>
        {children}
      </div>
    </div>
  )
}
