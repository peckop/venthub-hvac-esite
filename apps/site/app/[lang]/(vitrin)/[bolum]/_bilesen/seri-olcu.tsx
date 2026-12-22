'use client'

import React from 'react'
import { CompareTable } from '@/components/ds/data/CompareTable'
import { MedyaImg } from '@/components/ds/photo/MedyaImg'
import { Chip } from '@/components/ds/surface/Chip'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { OlcuCizimi, OlcuCizimiGorseli } from '@/lib/katalog/sayfa/olcu-cizimi'

/**
 * Seri sayfası "Ölçüler" bölümü (URN-286, prototip `Aile.dc.html` seri kipi: çizim + harf tablosu). Sol: serinin ölçü çizimleri (görsel bağlantısı
 * yeni sekmede açılır); sağ: harf çipleri + `CompareTable` (satır = ölçü harfi, sütun = model kodu). Harfe basınca tablo yalnız o satırı gösterir,
 * modele (sütun başlığı) basınca sütun vurgulanır; ikincisi tekrar basınca kalkar. Değeri olmayan hücre "veri yok" yazar (uydurma değer yok).
 * Harfin çizimdeki konumu (halka) ayrı bir konum dosyasından gelir; o veri bu sayfaya taşınana kadar çizilmez (URN-286 kalan).
 */

export interface SeriOlcuMetni {
  harfler: string
  /** "Ölçüler mm. Harfe ya da modele basın: değer vurgulanır." — birimle doldurulmuş. */
  not: string
  veriYok: string
  secili: string
  /** Görsel alt metni. */
  cizimAlt: string
  /** "Bu çizimde harf konumu yok." */
  konumYok: string
  /** "Bu harf bu çizimde gösterilmiyor." */
  cizimdeYok: string
}

/** Seçili harfin bu çizimdeki halkaları (ana konum + ek yerler); konum yoksa boş. */
function halkalar(c: OlcuCizimiGorseli, harf: string | null): ReadonlyArray<readonly [number, number]> {
  if (harf === null) return []
  const k = c.konum?.[harf]
  if (k === undefined || typeof k === 'string') return []
  return [k, ...(c.etiketEk?.[harf] ?? [])]
}

/** Harf seçiliyken hiçbir çizimde konumu yoksa gösterilecek metin: hepsi "çizimde yok" diyorsa o, değilse "konum yok" (prototip VE-51). */
function konumMetni(cizimler: readonly OlcuCizimiGorseli[], harf: string | null, metin: SeriOlcuMetni): string | null {
  if (harf === null || cizimler.length === 0) return null
  if (cizimler.some((c) => halkalar(c, harf).length > 0)) return null
  const cizimdeYok = cizimler.some((c) => c.konum?.[harf] === 'cizimde-yok') && !cizimler.some((c) => c.konum?.[harf] === 'veri-yok')
  return cizimdeYok ? metin.cizimdeYok : metin.konumYok
}

const sayiBicim = (n: number, yerel: string): string => n.toLocaleString(yerel, { maximumFractionDigits: 1 })

export function SeriOlcu({ olcu, metin, dil }: { olcu: OlcuCizimi; metin: SeriOlcuMetni; dil: 'tr' | 'en' }) {
  const mobil = React.useContext(OlcuBaglam)
  const [harf, harfSec] = React.useState<string | null>(null)
  const [model, modelSec] = React.useState<string | null>(null)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  const tabloVar = olcu.harf.length > 0 && olcu.modeller.length > 0
  const gorunenHarf = harf === null ? olcu.harf : olcu.harf.filter((h) => h === harf)
  const konumUyari = konumMetni(olcu.cizimler, harf, metin)
  const seciliSira = model === null ? -1 : olcu.modeller.findIndex((m) => m.kod === model)
  return (
    <>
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
                <span style={{ position: 'relative', display: 'block' }}>
                  <MedyaImg src={c.src} alt={metin.cizimAlt} loading="lazy" style={{ display: 'block', width: '100%', height: 'auto' }} />
                  {halkalar(c, harf).map(([x, y], i) => (
                    <span
                      key={i}
                      aria-hidden="true"
                      data-olcu-halka=""
                      style={{
                        position: 'absolute',
                        left: `${(x * 100).toFixed(1)}%`,
                        top: `${(y * 100).toFixed(1)}%`,
                        width: 'var(--olcu-halka, 34px)',
                        height: 'var(--olcu-halka, 34px)',
                        transform: 'translate(-50%,-50%)',
                        border: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))',
                        borderRadius: '50%',
                        boxShadow: '0 0 0 var(--cizgi-kalin) hsl(var(--surface-card) / .85)',
                        pointerEvents: 'none',
                      }}
                    />
                  ))}
                </span>
              </a>
            ))}
            {konumUyari === null ? null : (
              <span role="status" style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
                {konumUyari}
              </span>
            )}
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
                  if (v === null || v === undefined) return metin.veriYok
                  return typeof v === 'number' ? sayiBicim(v, yerel) : v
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
