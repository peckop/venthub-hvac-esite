'use client'

import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { OlcuBaglam } from '../ds/shell/KiyasBaglam'
import { BaslikGizliBaglam, useBaslikBoyu, useBaslikGizli } from './baslik-gizleme'
import { ListePaneliBaglam } from './liste-saglayici'
import { useMobil } from './mobil-mi'

/**
 * Vitrin kabuğunun kök öğesi (TSR-144): telefonda `data-olcu="mobil"` (ölçü jetonları, `tokens/olcu.css`) ve `OlcuBaglam`
 * (DS kartlarının yoğun telefon görünümü) sağlar; DS `SiteShell` ile aynı işaretler. Ölçüt `useMobil`: sunucu ve hydrate
 * çıktısı masaüstüdür, telefonda bağlandıktan sonra geçilir (içerik gizlenmez). Çocuklar sunucuda çizilmeye devam eder.
 *
 * TSR-134: kaydırınca gizlenme durumu da buradadır; yapışkan alt öğeler için kökte `--kabuk-ust` (başlık görünürken boyu,
 * gizliyken 0) ve `--kabuk-tam` (başlığın boyu) yazılır, DS `SiteShell` ile aynı adlar.
 */
export function OlcuKoku({ children }: { children: ReactNode }) {
  const mobil = useMobil()
  const kok = useRef<HTMLDivElement>(null)
  const gizleme = useBaslikGizli()
  const boy = useBaslikBoyu(kok)
  const degiskenler = { '--kabuk-ust': `${gizleme.gizli ? 0 : boy}px`, '--kabuk-tam': `${boy}px` } as CSSProperties
  const [listeAcik, setListeAcik] = useState(false)
  const listePaneli = useMemo(() => ({ acik: listeAcik, ayarla: setListeAcik }), [listeAcik])
  return (
    <OlcuBaglam.Provider value={mobil}>
      <BaslikGizliBaglam.Provider value={gizleme}>
        <ListePaneliBaglam.Provider value={listePaneli}>
          <div ref={kok} data-kabuk="vitrin" data-yuz="site" data-olcu={mobil ? 'mobil' : undefined} style={degiskenler} className="flex min-h-screen flex-col bg-surface-page font-sans text-text-body">
            {children}
          </div>
        </ListePaneliBaglam.Provider>
      </BaslikGizliBaglam.Provider>
    </OlcuBaglam.Provider>
  )
}
