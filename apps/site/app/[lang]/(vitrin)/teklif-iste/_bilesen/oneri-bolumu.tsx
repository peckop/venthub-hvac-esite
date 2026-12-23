'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { ModelRow } from '@/components/ds/listing/ModelRow'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import type { ListeyeEklenecek } from '@/components/kabuk/liste-saglayici'
import { modelOnerileri, oneriSayisi, type OneriAdayi } from '@/lib/katalog/sayfa/oneri'
import type { BolumOrtak } from './ortak'

/**
 * B yolu model önerisi (TK-14, TK-15; prototip `TeklifFormu.dc.html:29-30`, `katalog.js` `oneri`): "Teknik ihtiyacım var" yolunda girilen
 * debiye (ve varsa basınca) uyan en çok üç model, en sessizi önde; model satırı ("+ Ekle") teklif listesine ekler. Uyan model yoksa bilgi kutusu.
 *
 * Veri: model listesi sayfada değil, `/api/urun-bulucu?lang=` ucundadır (ürünler kökü bulucusuyla ortak, dil başına bir kez, CDN önbellekli).
 * Uç YALNIZ debi girilince çağrılır (statik sayfa ağırlaşmaz, kural 5); okuma düşerse öneri çizilmez, "uyan model yok" denmez (bilinmeyen,
 * "yok" değildir): bilgi kutusu yalnız başarılı okumada, eşleşme çıkmayınca yazılır. Sıralama ve eşik `lib/katalog/sayfa/oneri.ts`.
 */

const BEKLEME_MS = 400

const sayi = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const yazi = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)
const adYazisi = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const kayit = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** `/api/urun-bulucu` yanıtından öneri adayları; biçimi bozuk kayıt atılır, yanıt kurulamıyorsa `null`. */
export function adaylariOku(ham: unknown): OneriAdayi[] | null {
  if (!kayit(ham) || ham['durum'] !== 'ok' || !kayit(ham['veri'])) return null
  const urunler = ham['veri']['urunler']
  if (!Array.isArray(urunler)) return null
  return urunler.flatMap((u: unknown): OneriAdayi[] => {
    if (!kayit(u)) return []
    const sku = yazi(u['sku'])
    const ad = yazi(u['ad'])
    if (sku === undefined || ad === undefined) return []
    const adlar = kayit(u['adlar']) ? { tr: adYazisi(u['adlar']['tr']), en: adYazisi(u['adlar']['en']) } : { tr: null, en: null }
    const adresler = kayit(u['adresler']) ? { tr: adYazisi(u['adresler']['tr']), en: adYazisi(u['adresler']['en']) } : { tr: null, en: null }
    const debi = sayi(u['debi'])
    const basinc = sayi(u['basinc'])
    const ses = sayi(u['ses'])
    const seri = yazi(u['seri'])
    const href = yazi(u['href'])
    const gorsel = yazi(u['gorsel'])
    return [
      {
        sku,
        ad,
        adlar,
        adresler,
        ...(seri === undefined ? {} : { seri }),
        ...(href === undefined ? {} : { href }),
        ...(gorsel === undefined ? {} : { gorsel }),
        ...(debi === undefined ? {} : { debi }),
        ...(basinc === undefined ? {} : { basinc }),
        ...(ses === undefined ? {} : { ses }),
      },
    ]
  })
}

type Okuma = { durum: 'bos' } | { durum: 'yuklu'; adaylar: OneriAdayi[] } | { durum: 'hata' }

export interface OneriBolumuProps {
  /** Form dili (VerdictBox kodu). */
  dil: 'TR' | 'EN'
  debi: string
  basinc: string
  listedekiler: ReadonlySet<string>
  ekle: (urun: ListeyeEklenecek) => void
  m: BolumOrtak['m']
  metin: Record<string, string>
  mobil: boolean
}

export function OneriBolumu({ dil, debi, basinc, listedekiler, ekle, m, metin, mobil }: OneriBolumuProps) {
  const dilKodu = dil === 'TR' ? 'tr' : 'en'
  const debiVar = oneriSayisi(debi) > 0
  const [okuma, setOkuma] = useState<Okuma>({ durum: 'bos' })
  // Aday listesi dil başına bir kez çekilir; debi yazıldıkça yeniden çekilmez (sonuç aynıdır, hesap istemcide).
  const istendi = useRef(false)
  const denetim = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!debiVar) return undefined
    const zamanlayici = setTimeout(() => {
      if (istendi.current) return
      istendi.current = true
      const d = new AbortController()
      denetim.current = d
      fetch(`/api/urun-bulucu?lang=${dilKodu}`, { signal: d.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((ham: unknown) => {
          const adaylar = adaylariOku(ham)
          setOkuma(adaylar === null ? { durum: 'hata' } : { durum: 'yuklu', adaylar })
        })
        .catch(() => {
          if (!d.signal.aborted) setOkuma({ durum: 'hata' })
        })
    }, BEKLEME_MS)
    return () => clearTimeout(zamanlayici)
  }, [debiVar, debi, dilKodu])

  // Sayfadan çıkılırken uçuşta olan okuma bırakılır.
  useEffect(() => () => denetim.current?.abort(), [])

  const oneriler = useMemo(() => (okuma.durum === 'yuklu' ? modelOnerileri(okuma.adaylar, debi, basinc) : []), [okuma, debi, basinc])

  if (!debiVar || okuma.durum !== 'yuklu') return null
  if (oneriler.length === 0) {
    return (
      <VerdictBox hal="bilgi" etiket={m('ds.teklif-oneri-baslik')} dil={dil}>
        {m('ds.teklif-oneri-yok')}
      </VerdictBox>
    )
  }
  return (
    <div data-teklif-oneri="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <SectionHeading seviye={3} baslik={m('ds.teklif-oneri-baslik')} alt={m('ds.teklif-oneri-not')} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        {oneriler.map((o) => (
          <ModelRow
            key={o.sku}
            secim
            mobil={mobil}
            yerel={dil === 'TR' ? 'tr-TR' : 'en-GB'}
            metin={metin}
            degerSayisi={1}
            urun={{
              sku: o.sku,
              ad: o.ad,
              kod: o.sku,
              ...(o.seri === undefined ? {} : { seri: o.seri }),
              ...(o.href === undefined ? {} : { href: o.href }),
              ...(o.gorsel === undefined ? {} : { gorseller: [o.gorsel] }),
              degerler: [{ v: typeof o.debi === 'number' ? o.debi.toLocaleString(dil === 'TR' ? 'tr-TR' : 'en-GB') : null, birim: 'm³/h' }],
            }}
            listede={listedekiler.has(o.sku)}
            onEkle={() => ekle({ sku: o.sku, adlar: o.adlar, adresler: o.adresler, ...(o.gorsel === undefined ? {} : { foto: o.gorsel }) })}
          />
        ))}
      </div>
    </div>
  )
}
