import React from 'react'

/**
 * Sade/Mühendis geçişinde yer ve boy değiştirmeyen metin yuvası (TSR-319; şartname HS2-10: "geçişte ortak öğe yer ve boy değiştirmez").
 * İki görünümün içeriği AYNI hücreye üst üste konur (CSS grid, tek hücre); yuvanın boyu ikisinden uzun olanındır ve görünüm değişince değişmez.
 * Etkin olmayan içerik görünmez (`visibility:hidden`) ve ekran okuyucudan gizlidir (`aria-hidden`); bu yüzden okura ve yardımcı teknolojiye yalnız
 * etkin görünümün yazısı görünür. Hiçbir yazı burada yoktur: iki içerik de çağıranın sözlükten kurduğu düğümlerdir.
 */
export interface YuvaProps {
  /** Etkin görünüm: true = Sade, false = Mühendis */
  sade: boolean
  sadeIcerik: React.ReactNode
  muhIcerik: React.ReactNode
}

export function Yuva({ sade, sadeIcerik, muhIcerik }: YuvaProps) {
  return (
    <span className="ha-yuva">
      <span className={'ha-yuva-i' + (sade ? '' : ' ha-yuva-gizli')} aria-hidden={sade ? undefined : true}>{sadeIcerik}</span>
      <span className={'ha-yuva-i' + (sade ? ' ha-yuva-gizli' : '')} aria-hidden={sade ? true : undefined}>{muhIcerik}</span>
    </span>
  )
}

/** Yalnız bir görünümde dolu olan blok için yuva: öbür görünümde aynı içerik görünmez ama yerini tutar. */
export function YerTut({ gorunur, children }: { gorunur: boolean; children: React.ReactNode }) {
  return <div className={'ha-yer' + (gorunur ? '' : ' ha-yuva-gizli')} aria-hidden={gorunur ? undefined : true}>{children}</div>
}
