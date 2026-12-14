import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'

/* otoBaglanti — metindeki katalog adlarını bağlantıya çevirir (her sayfada tek tek yazılmasın). Adlar veriden gelir (grup · tür · seri adı + adres);
 * her ad metinde ilk geçtiği yerde bağlanır, Türkçe ekler (serisi, serisine…) bağlantıya dahil. haric: bulunulan sayfanın kimliği (kendine bağlanmaz).
 * Metin değişmez; yalnız eşleşen parça gerçek <a> olur (sunucu çıktısında da). Arşivde window.VHKatalog okunuyordu. */
export interface KatalogBaglantisi {
  id: string
  ad: string
  href: string
}
export interface OtoBaglantiSecenek {
  baglantilar?: KatalogBaglantisi[]
  haric?: string
  dil?: 'TR' | 'EN'
}

const kac = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const EK = '(?:\\s+serisi(?:ne|nin|ni|nde|nden)?|\\s+series)?'
/* kısa satır içi bağlantıya görünmez 24 px basma katmanı (görünür boy aynı) */
const KATMAN: React.CSSProperties = { position: 'absolute', left: '50%', top: '50%', minWidth: '100%', width: 'var(--bosluk-24)', height: 'var(--bosluk-24)', transform: 'translate(-50%,-50%)' }
const BAG: React.CSSProperties = { position: 'relative', display: 'inline', color: 'hsl(var(--primary-navy))', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '2px' }

export function otoBaglanti(metin: React.ReactNode, { baglantilar = [], haric, dil = 'TR' }: OtoBaglantiSecenek = {}): React.ReactNode {
  if (typeof metin !== 'string' || !metin) return metin
  const L = baglantilar.filter((x) => x.id !== haric && x.ad && guvenliAdres(x.href)).sort((a, b) => b.ad.length - a.ad.length)
  if (!L.length) return metin
  const re = new RegExp('(?<![\\p{L}\\p{N}])(' + L.map((x) => kac(x.ad) + EK).join('|') + ')(?![\\p{L}\\p{N}])', 'giu')
  const P = metin.split(re)
  if (P.length < 2) return metin
  const yerel = dil === 'EN' ? 'en' : 'tr'
  const kullanildi = new Set<string>()
  return P.map((p, i) => {
    if (i % 2 === 0 || !p) return p
    const low = p.toLocaleLowerCase(yerel)
    const x = L.find((y) => low.startsWith(y.ad.toLocaleLowerCase(yerel)))
    if (!x || kullanildi.has(x.id)) return p
    kullanildi.add(x.id)
    return (
      <a key={i} href={x.href} style={BAG}>
        <span aria-hidden="true" style={KATMAN}></span>
        {p}
      </a>
    )
  })
}
