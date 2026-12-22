'use client'

import React from 'react'
import { CompareTable } from '@/components/ds/data/CompareTable'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { MedyaImg } from '@/components/ds/photo/MedyaImg'
import { Chip } from '@/components/ds/surface/Chip'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { OlcuCizimi } from '@/lib/katalog/sayfa/olcu-cizimi'

/**
 * Seri sayfası "Ölçüler" bölümü (URN-286, prototip `Aile.dc.html` seri kipi: çizim + harf tablosu). Sol: serinin ölçü çizimleri (görsel bağlantısı
 * yeni sekmede açılır); sağ: harf çipleri + `CompareTable` (satır = ölçü harfi, sütun = model kodu). Harfe basınca tablo yalnız o satırı gösterir,
 * modele (sütun başlığı) basınca sütun vurgulanır; ikincisi tekrar basınca kalkar. Değeri olmayan hücre "veri yok" yazar (uydurma değer yok).
 * Harfin çizimdeki konumu (halka) ayrı bir konum dosyasından gelir; o veri bu sayfaya taşınana kadar çizilmez (URN-286 kalan).
 */

export interface SeriOlcuMetni {
  baslik: string
  harfler: string
  /** "Ölçüler mm. Harfe ya da modele basın: değer vurgulanır." — birimle doldurulmuş. */
  not: string
  veriYok: string
  secili: string
  /** Görsel alt metni. */
  cizimAlt: string
}

const sayiBicim = (n: number, yerel: string): string => n.toLocaleString(yerel, { maximumFractionDigits: 1 })

export function SeriOlcu({ olcu, metin, dil }: { olcu: OlcuCizimi; metin: SeriOlcuMetni; dil: 'tr' | 'en' }) {
  const mobil = React.useContext(OlcuBaglam)
  const [harf, harfSec] = React.useState<string | null>(null)
  const [model, modelSec] = React.useState<string | null>(null)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  const tabloVar = olcu.harf.length > 0 && olcu.modeller.length > 0
  const gorunenHarf = harf === null ? olcu.harf : olcu.harf.filter((h) => h === harf)
  const seciliSira = model === null ? -1 : olcu.modeller.findIndex((m) => m.kod === model)
  return (
    <>
      <SectionHeading baslik={metin.baslik} {...(olcu.kaynak === undefined ? {} : { alt: olcu.kaynak })} mobil={mobil} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--sutun-genis, 22rem)), 1fr))', gap: 'var(--bosluk-20)', alignItems: 'start' }}>
        {olcu.cizimler.length === 0 ? null : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
            {olcu.cizimler.map((c) => (
              <a
                key={c.src}
                href={c.src}
                target="_blank"
                rel="noopener"
                data-olcu-cizim=""
                style={{ position: 'relative', display: 'block', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', padding: 'var(--bosluk-8)' }}
              >
                <MedyaImg src={c.src} alt={metin.cizimAlt} loading="lazy" style={{ display: 'block', width: '100%', height: 'auto' }} />
              </a>
            ))}
          </div>
        )}
        {!tabloVar ? null : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0 }}>
            <div role="group" aria-label={metin.harfler} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-6)' }}>
              {olcu.harf.map((h) => (
                <Chip key={h} secili={harf === h} onClick={() => harfSec(harf === h ? null : h)}>
                  {h}
                </Chip>
              ))}
            </div>
            <CompareTable
              kartIci
              mobil={mobil}
              dil={dil === 'tr' ? 'TR' : 'EN'}
              kolonlar={olcu.modeller.map((m) => ({ kisa: m.kod, onAc: () => modelSec(model === m.kod ? null : m.kod) }))}
              satirlar={gorunenHarf.map((h) => ({
                ad: h,
                birim: olcu.birim,
                degerler: olcu.modeller.map((m) => {
                  const v = m.degerler[h]
                  return v === null || v === undefined ? metin.veriYok : sayiBicim(v, yerel)
                }),
              }))}
              {...(seciliSira < 0 ? {} : { secili: seciliSira, seciliEtiket: metin.secili })}
              not={metin.not}
            />
          </div>
        )}
      </div>
    </>
  )
}
