'use client'

import type { CSSProperties } from 'react'
import { Panel } from '@/components/ds/surface/Panel'
import type { YasalBlok, YasalBolum, YasalParca } from '@/lib/yasal/metin'

/**
 * KVKK aydınlatma metni katmanı (kabul turu D · DS-30): prototipte destek formundaki "KVKK aydınlatma metnini…" bağlantısı sayfadan
 * ayrılmaz; sayfa içi katman (DS `Panel`) açar ve onay kutusunu işaretlemez. Metin yasal sayfanın verisidir (`yasalIcerigi('kvkk')`,
 * sunucuda hesaplanıp düz veri olarak gelir; burada yazı uydurulmaz). İstemci dosyası sözlük almaz: başlık, durum notu ve kapat
 * yazısı çağırandan gelir.
 */
export interface KvkkKatmanVerisi {
  baslik: string
  /** Yasal sayfadaki "metin yok" durum notu (varsa); katmanda da aynen gösterilir. */
  durum?: { etiket: string; metin: string }
  bolumler: readonly YasalBolum[]
  /** `t.kapat`: Panel'in ✕ düğmesi bu anahtardan okur. */
  kapat: string
}

const METIN: CSSProperties = { margin: 0, color: 'hsl(var(--text-body))' }
const PARAGRAF: CSSProperties = { ...METIN, fontSize: 'var(--size-body-small)', lineHeight: 1.6, textWrap: 'pretty' }
const KUCUK: CSSProperties = { ...METIN, fontSize: 'var(--size-caption)', lineHeight: 1.55 }
const BOS_ALAN: CSSProperties = {
  fontSize: 'var(--size-caption)',
  fontVariantNumeric: 'tabular-nums',
  padding: 'var(--cizgi-ince) var(--bosluk-6)',
  whiteSpace: 'nowrap',
  border: 'var(--cizgi-ince) solid hsl(var(--border-control))',
  background: 'hsl(var(--surface-card))',
  color: 'hsl(var(--brand-cyan-ink))',
  borderRadius: 'var(--radius-kart)',
}

function Parcalar({ parcalar }: { parcalar: readonly YasalParca[] }) {
  return parcalar.map((p, i) => {
    if (p.tur === 'kalin') {
      return (
        <strong key={i} style={{ fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {p.metin}
        </strong>
      )
    }
    if (p.tur === 'etiket') {
      return (
        <span key={i} data-bos-alan="" style={BOS_ALAN}>
          {p.metin}
        </span>
      )
    }
    return <span key={i}>{p.metin}</span>
  })
}

function Blok({ blok }: { blok: YasalBlok }) {
  if (blok.tur === 'liste') {
    return (
      <ul className="m-0 flex list-disc flex-col gap-bosluk-6" style={{ ...PARAGRAF, paddingLeft: 'var(--bosluk-22)' }}>
        {blok.maddeler.map((madde, i) => (
          <li key={i}>
            <Parcalar parcalar={madde} />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <p style={blok.tur === 'kucuk' ? KUCUK : PARAGRAF}>
      <Parcalar parcalar={blok.parcalar} />
    </p>
  )
}

export function KvkkKatmani({ veri, acik, onKapat }: { veri: KvkkKatmanVerisi; acik: boolean; onKapat: () => void }) {
  return (
    <Panel acik={acik} onKapat={onKapat} baslik={veri.baslik} metin={{ 't.kapat': veri.kapat }} sorma>
      <div data-destek="kvkk-katman" className="flex flex-col gap-bosluk-16">
        {veri.durum === undefined ? null : (
          <p role="note" style={{ ...PARAGRAF, fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
            {veri.durum.etiket}: <span style={{ fontWeight: 400, color: 'hsl(var(--text-body))' }}>{veri.durum.metin}</span>
          </p>
        )}
        {veri.bolumler.map((bolum, i) => (
          <section key={i} className="flex flex-col gap-bosluk-10">
            {bolum.baslik === undefined ? null : (
              <h3 style={{ ...METIN, fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{bolum.baslik}</h3>
            )}
            {bolum.bloklar.map((blok, j) => (
              <Blok key={j} blok={blok} />
            ))}
          </section>
        ))}
      </div>
    </Panel>
  )
}
