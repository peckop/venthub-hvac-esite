import { ADRES_ONEKI } from '@/lib/panel/liste/adres'

import { type HizliKimlik, hizliCoz } from './gorunum'

/**
 * Sayfanın `searchParams`'ından Teklifler ekranının başlangıç durumu (STS-141): `?hz=` hızlı görünüm, `?tarih=7|30`, `?kaynak=site`, `?g=pano`. Tanınmayan
 * değer varsayılana düşer (tümü, tarih sınırı yok, kaynak sınırı yok, liste). Liste kalıbının `lk-` parametreleri ayrıca `sorgu` olarak taşınır (öteki parametreler değil).
 */
export type AdresParametreleri = Record<string, string | string[] | undefined> | undefined

export interface TeklifSorgusu {
  readonly hizli: HizliKimlik
  readonly tarih: '' | '7' | '30'
  readonly site: boolean
  readonly gor: 'liste' | 'pano'
  /** Liste kalıbının başlangıç sorgusu (yalnız `lk-` parametreleri). */
  readonly sorgu: string
}

const ilk = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

export function teklifSorgusu(ham: AdresParametreleri): TeklifSorgusu {
  const tarih = ilk(ham?.tarih)
  const p = new URLSearchParams()
  for (const [anahtar, deger] of Object.entries(ham ?? {})) {
    if (!anahtar.startsWith(ADRES_ONEKI)) continue
    const i = ilk(deger)
    if (i !== undefined) p.set(anahtar, i)
  }
  return {
    hizli: hizliCoz(ham?.hz),
    tarih: tarih === '7' || tarih === '30' ? tarih : '',
    site: ilk(ham?.kaynak) === 'site',
    gor: ilk(ham?.g) === 'pano' ? 'pano' : 'liste',
    sorgu: p.toString(),
  }
}
