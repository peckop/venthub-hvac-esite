/**
 * e-Belge kare kodu. Metin (GİB içeriğini entegratör üretir) verilince gerçek QR, yoksa kaynaktaki yer tutucu kutu basılır.
 */
import React from 'react'
import qrcode from 'qrcode-generator'

export function KareKod({ metin, not }: { metin?: string; not: string }) {
  if (!metin) return <div className="vh-bc-kare vh-bc-kare-bos">{not}</div>
  const qr = qrcode(0, 'M')
  qr.addData(metin)
  qr.make()
  const n = qr.getModuleCount()
  const yol: string[] = []
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) yol.push(`M${c} ${r}h1v1h-1z`)
  return (
    <div className="vh-bc-kare">
      <svg viewBox={`0 0 ${n} ${n}`} role="img" aria-label={not} shapeRendering="crispEdges">
        <path d={yol.join('')} />
      </svg>
    </div>
  )
}
