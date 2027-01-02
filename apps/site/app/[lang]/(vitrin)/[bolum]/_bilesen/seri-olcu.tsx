'use client'

import React from 'react'
import { CompareTable } from '@/components/ds/data/CompareTable'
import { MedyaImg } from '@/components/ds/photo/MedyaImg'
import { Chip } from '@/components/ds/surface/Chip'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { ModelOzellikIzgarasi } from './model-tablolar'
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
  /** Seçim yokken ipucu (`ds.olcu-ipucu`): "Harfe basın: sütun ve çizimdeki etiket adı; modele basın: satır." Yoksa ipucu satırı çizilmez. */
  ipucu?: string
  /** Harf seçiliyken satır (`ds.olcu-harf-sec`, `{h}` harf, `{c}` çizimdeki etiket): "Seçili harf ØD (çizimde "Ø D")". */
  harfSec?: string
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

/**
 * Tablonun üstündeki seçim satırı (SR-74; prototip `Aile.dc.html` `secimMetin`): seçim yokken ipucu; harf seçiliyse "Seçili harf ØD (çizimde "Ø D")",
 * modelle birlikte seçiliyse " · model adı: değer birim"; yalnız model seçiliyse model adı. Metin yoksa (`ipucu` verilmemiş) satır çizilmez.
 */
export function olcuSecimMetni(girdi: { harf: string | null; ad: string | null; deger: string | null; birim: string; metin: SeriOlcuMetni }): string | null {
  const { harf, ad, deger, birim, metin } = girdi
  if (harf !== null && metin.harfSec !== undefined) {
    const ana = metin.harfSec.split('{h}').join(harf).split('{c}').join(harf.replace(/^Ø/, 'Ø '))
    return ad === null ? ana : `${ana} · ${ad}: ${deger === null ? metin.veriYok : `${deger} ${birim}`}`
  }
  if (ad !== null) return ad
  return metin.ipucu ?? null
}

export function SeriOlcu({ olcu, metin, dil, adlar }: { olcu: OlcuCizimi; metin: SeriOlcuMetni; dil: 'tr' | 'en'; /** Model kodu (SKU) → görünen ad: sütun başlığı modelin adıdır, kod altında durur (SR-77). */ adlar?: Readonly<Record<string, string>> }) {
  const mobil = React.useContext(OlcuBaglam)
  const [harf, harfSec] = React.useState<string | null>(null)
  const [model, modelSec] = React.useState<string | null>(null)
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-GB'
  const tabloVar = olcu.harf.length > 0 && olcu.modeller.length > 0
  const gorunenHarf = harf === null ? olcu.harf : olcu.harf.filter((h) => h === harf)
  const konumUyari = konumMetni(olcu.cizimler, harf, metin)
  const seciliSira = model === null ? -1 : olcu.modeller.findIndex((m) => m.kod === model)
  const adOf = (kod: string): string => adlar?.[kod] ?? kod
  const seciliModel = seciliSira < 0 ? undefined : olcu.modeller[seciliSira]
  const seciliDeger = seciliModel === undefined || harf === null ? undefined : seciliModel.degerler[harf]
  const secimMetni = olcuSecimMetni({
    harf,
    ad: seciliModel === undefined ? null : adOf(seciliModel.kod),
    deger: seciliDeger === null || seciliDeger === undefined ? null : typeof seciliDeger === 'number' ? sayiBicim(seciliDeger, yerel) : seciliDeger,
    birim: olcu.birim,
    metin,
  })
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
            {secimMetni === null ? null : (
              <p role="status" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>
                {secimMetni}
              </p>
            )}
            <div role="group" aria-label={metin.harfler} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-6)' }}>
              {olcu.harf.map((h) => (
                <Chip key={h} secili={harf === h} onClick={() => harfSec(harf === h ? null : h)}>
                  {h}
                </Chip>
              ))}
            </div>
            {/* Tek modelde (model sayfası, MD-31) karşılaştırma tablosu çizilmez (DS en az iki sütun ister): harf → değer listesi. */}
            {olcu.modeller.length === 1 ? (
              <ModelOzellikIzgarasi
                kod
                // Tasarım 24 Aralık / OPS: verisi olmayan harf satırı çizilmez (prototip: değeri olan harf yazılır; "veri yok" satırı yok).
                satirlar={gorunenHarf.flatMap((h) => {
                  const v = olcu.modeller[0]?.degerler[h]
                  return v === null || v === undefined ? [] : [{ ad: h, v: typeof v === 'number' ? sayiBicim(v, yerel) : v }]
                })}
              />
            ) : (
            <CompareTable
              kartIci
              mobil={mobil}
              dil={dil === 'tr' ? 'TR' : 'EN'}
              kolonlar={olcu.modeller.map((m) => ({ kisa: adOf(m.kod), ...(adlar?.[m.kod] === undefined ? {} : { kod: m.kod.replace(/^[A-Z]+-/, '') }), onAc: () => modelSec(model === m.kod ? null : m.kod) }))}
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
            )}
          </div>
        )}
      </div>
    </>
  )
}
