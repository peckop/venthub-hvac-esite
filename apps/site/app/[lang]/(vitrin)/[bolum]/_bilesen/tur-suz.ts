/**
 * Tür sayfasında seçimin (Motor, Kanal çapı, Koruma, Marka, Seri) Seriler kartlarını ve Seriler arasındaki fark tablosunu da süzmesi (TR-47, TSR-176).
 * SAF ve hafif: istemci paketine girer, sözlük ya da servis içe almaz. Süzülmüş küme `turSuz` çıktısıdır (Liste, Kart, kartlar, tablo AYNI kümeyi
 * görür); sayı biçimi sunucudaki fark tablosuyla aynıdır (`aralikYazisi`: en çok bir ondalık, "65–335", sayı yoksa "–").
 */
import type { TurSecili } from '@/lib/katalog/sayfa/tur-sayfasi-suz'

export interface TurFarkSatiriVerisi {
  tur: 'model' | 'debi' | 'basinc' | 'ses' | 'cap'
  ad: string
  birim?: string
  /** Seri sütunlarıyla aynı sırada; süzgeç yokken sunucunun yazdığı değerler. */
  degerler: string[]
}

export interface TurFarkVerisi {
  kolonlar: Array<{ slug: string; kisa: string; tam: string; href?: string }>
  satirlar: TurFarkSatiriVerisi[]
}

interface OlcuModeli {
  seriSlug: string
  olcu: { debi: number | null; basinc: number | null; ses: number | null; cap: number | null }
}

/** En az bir süzgeç grubunda seçim var mı (boş grup süzmez; `turSuz` ile aynı kural). */
export function secimVar(secili: TurSecili): boolean {
  return Object.values(secili).some((v) => v.length > 0)
}

/** Süzülmüş kümede en az bir modeli olan serilerin kartları; seçim yokken hepsi (sıra korunur). */
export function seriKartlariSuz<T extends { slug: string }>(kartlar: readonly T[], uyan: readonly { seriSlug: string }[], secili: TurSecili): T[] {
  if (!secimVar(secili)) return [...kartlar]
  const kalan = new Set(uyan.map((m) => m.seriSlug))
  return kartlar.filter((k) => kalan.has(k.slug))
}

function aralik(degerler: readonly number[], dil: 'TR' | 'EN'): string {
  if (degerler.length === 0) return '–'
  const bicim = new Intl.NumberFormat(dil === 'TR' ? 'tr-TR' : 'en-GB', { maximumFractionDigits: 1 })
  const alt = Math.min(...degerler)
  const ust = Math.max(...degerler)
  return alt === ust ? bicim.format(alt) : `${bicim.format(alt)}–${bicim.format(ust)}`
}

/**
 * Süzülmüş kümeye göre fark tablosu: modeli kalmayan seri sütunu düşer, "Model" satırı kalan model sayısını, ölçü satırları kalan modellerin
 * aralığını yazar. İki sütundan azı kalırsa tablo çizilmez (sunucudaki "tek seri varsa tablo yok" kuralı). Seçim yokken veri aynen döner.
 */
export function farkSuz(fark: TurFarkVerisi | null, uyan: readonly OlcuModeli[], secili: TurSecili, dil: 'TR' | 'EN'): TurFarkVerisi | null {
  if (fark === null || !secimVar(secili)) return fark
  const sira = fark.kolonlar.flatMap((k, i) => (uyan.some((m) => m.seriSlug === k.slug) ? [i] : []))
  if (sira.length < 2) return null
  const kolonlar = sira.map((i) => fark.kolonlar[i]).filter((k): k is TurFarkVerisi['kolonlar'][number] => k !== undefined)
  const satirlar = fark.satirlar.map((s): TurFarkSatiriVerisi => {
    if (s.tur === 'model') return { ...s, degerler: kolonlar.map((k) => String(uyan.filter((m) => m.seriSlug === k.slug).length)) }
    const olcu = s.tur
    return {
      ...s,
      degerler: kolonlar.map((k) => aralik(uyan.flatMap((m) => (m.seriSlug === k.slug && m.olcu[olcu] !== null ? [m.olcu[olcu] as number] : [])), dil)),
    }
  })
  return { kolonlar, satirlar }
}
