'use client'

import { useEffect, useRef, useState } from 'react'
import { SearchBox, type SearchBoxGrup } from '@/components/ds/navigation/SearchBox'
import type { ListeyeEklenecek } from '@/components/kabuk/liste-saglayici'

/** `/api/arama/oneri` yanıtından kullandığımız alanlar (şema sunucuda: `OneriYaniti`). */
interface OneriModeli {
  ad: string
  kod: string
  seriAd: string
  adres: string | null
}

const BEKLEME_MS = 250
const EN_AZ = 2

function modelleriOku(ham: unknown): OneriModeli[] {
  if (ham === null || typeof ham !== 'object') return []
  const modeller: unknown = Reflect.get(ham, 'modeller')
  if (!Array.isArray(modeller)) return []
  return modeller.flatMap((m: unknown): OneriModeli[] => {
    if (m === null || typeof m !== 'object') return []
    const ad: unknown = Reflect.get(m, 'ad')
    const kod: unknown = Reflect.get(m, 'kod')
    const seriAd: unknown = Reflect.get(m, 'seriAd')
    const adres: unknown = Reflect.get(m, 'adres')
    if (typeof ad !== 'string' || typeof kod !== 'string' || kod === '') return []
    return [{ ad, kod, seriAd: typeof seriAd === 'string' ? seriAd : '', adres: typeof adres === 'string' ? adres : null }]
  })
}

/**
 * Ürün ekleme araması (TK-11): sitenin arama önerisi ucundan model arar; seçilen model teklif listesine eklenir, kutu temizlenir.
 * Uç anonim ve oran sınırlıdır; ağ ya da uç hatasında liste boş kalır ve "sonuç yok" DENMEZ (`veriYok`), yanlış beyan olmasın.
 * Önceki istek yenisi gelince iptal edilir (yarış: eski yanıt yeni sorguyu ezmez).
 */
export function UrunArama({
  dil,
  metin,
  mobil,
  yerTutucu,
  listedekiler,
  ekle,
  hata = false,
}: {
  dil: 'TR' | 'EN'
  metin: Record<string, string>
  mobil: boolean
  yerTutucu: string
  /** Listede olan ürün kodları ("✓ Listede" göstermek için). */
  listedekiler: ReadonlySet<string>
  ekle: (urun: ListeyeEklenecek) => void
  hata?: boolean
}) {
  const [q, setQ] = useState('')
  const [acik, setAcik] = useState(false)
  const [sonuclar, setSonuclar] = useState<OneriModeli[] | null>(null)
  const iptal = useRef<AbortController | null>(null)
  const dilKodu = dil === 'EN' ? 'en' : 'tr'

  useEffect(() => {
    iptal.current?.abort()
    const sorgu = q.trim()
    if (Array.from(sorgu).length < EN_AZ) return undefined // kısa sorguda eski sonuç aşağıda gösterilmez (efektte setState yok)
    const denetim = new AbortController()
    iptal.current = denetim
    const zamanlayici = setTimeout(() => {
      fetch(`/api/arama/oneri?q=${encodeURIComponent(sorgu)}&lang=${dilKodu}`, { signal: denetim.signal })
        .then((yanit) => (yanit.ok ? yanit.json() : null))
        .then((ham: unknown) => {
          if (!denetim.signal.aborted) setSonuclar(ham === null ? null : modelleriOku(ham))
        })
        .catch(() => {
          if (!denetim.signal.aborted) setSonuclar(null)
        })
    }, BEKLEME_MS)
    return () => {
      clearTimeout(zamanlayici)
      denetim.abort()
    }
  }, [q, dilKodu])

  const sorguYeterli = Array.from(q.trim()).length >= EN_AZ
  const gruplar: SearchBoxGrup[] =
    sorguYeterli && sonuclar !== null && sonuclar.length > 0
      ? [
          {
            seviye: 'model',
            ad: metin['ds.teklif-a-adim-1'] ?? '',
            sinir: 6,
            sonuclar: sonuclar.map((m) => ({
              ad: m.ad,
              alt: [m.kod, m.seriAd].filter((p) => p !== '').join(' · '),
              sag: listedekiler.has(m.kod) ? `✓ ${metin['ds.teklif-listede'] ?? ''}` : `+ ${metin['ds.teklif-ekle'] ?? ''}`,
              onClick: (e) => {
                e.preventDefault()
                ekle({
                  sku: m.kod,
                  adlar: { tr: dilKodu === 'tr' ? m.ad : null, en: dilKodu === 'en' ? m.ad : null },
                  ...(m.adres === null ? {} : { adresler: { tr: dilKodu === 'tr' ? m.adres : null, en: dilKodu === 'en' ? m.adres : null } }),
                })
                setQ('')
                setAcik(false)
                setSonuclar(null)
              },
            })),
          },
        ]
      : []

  return (
    <div data-hata={hata ? '1' : '0'} style={{ flex: 'var(--yazi-esnek)', minWidth: 0, borderRadius: 'var(--radius-dugme)' }}>
      <SearchBox
        mobil={mobil}
        metin={metin}
        dil={dil}
        yerTutucu={yerTutucu}
        gecikme={0}
        deger={q}
        onDeger={(v) => {
          setQ(v)
          setAcik(true)
        }}
        acik={acik && Array.from(q.trim()).length >= EN_AZ}
        onAcik={setAcik}
        veriYok={!sorguYeterli || sonuclar === null}
        gruplar={gruplar}
      />
    </div>
  )
}
