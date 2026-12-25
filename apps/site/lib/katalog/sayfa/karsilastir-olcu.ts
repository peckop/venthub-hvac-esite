import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { olcuCizimiOku } from './olcu-cizimi'
import { sayiYaz } from './model-sayfasi'

/**
 * Karşılaştır "Ölçüler" satırı (URN-387 K4; prototip Karsilastir.dc.html:82 + teknik-degerler `olcu`): modelin ölçü harflerinin HEPSİ tek satırda
 * ("A 210 · B 294,5 · C 639 · ØD 97 … mm"). Teknikte (`size_<harf>_mm`) çoğu zaman yalnız A/B/C vardır; kalan harfler serinin ölçü çizimi
 * tablosundadır (`katalog_aile.olcu_cizimi`, model sayfasının ölçü bölümüyle AYNI kaynak). Harf sırası çizimin sırasıdır; aynı harfte teknik değer kazanır
 * (URN-330 davranışı bozulmaz); çizimde olmayan teknik harf sona eklenir. İkisi de boşsa `null` (satır düşer; uydurma yok).
 */

const TEKNIK_OLCU = /^size_([a-z]+)_mm$/

/** Harf anahtarı: "ØD" ile teknik `size_d_mm` aynı harftir (başındaki çap işareti atılır). */
const harfAnahtari = (h: string): string => h.replace(/^[^A-Za-z]+/, '').toLocaleUpperCase('en-US')

function teknikOlculer(teknik: Json | null | undefined, dil: Dil): Map<string, string> {
  const harita = new Map<string, string>()
  if (typeof teknik !== 'object' || teknik === null || Array.isArray(teknik)) return harita
  for (const [anahtar, d] of Object.entries(teknik)) {
    const e = TEKNIK_OLCU.exec(anahtar)
    if (e === null || typeof d !== 'number' || !Number.isFinite(d)) continue
    harita.set((e[1] ?? '').toLocaleUpperCase('en-US'), sayiYaz(d, dil))
  }
  return harita
}

export function karsilastirOlcuOzeti(teknik: Json | null | undefined, olcuCizimi: unknown, sku: string, dil: Dil): string | null {
  const tek = teknikOlculer(teknik, dil)
  const cizim = olcuCizimiOku(olcuCizimi, dil)
  const kayit = cizim?.modeller.find((m) => m.kod === sku)
  const parcalar: string[] = []
  const kullanilan = new Set<string>()
  if (cizim !== null && kayit !== undefined) {
    for (const h of cizim.harf) {
      const anahtar = harfAnahtari(h)
      const d = kayit.degerler[h]
      const v = tek.get(anahtar) ?? (d === null || d === undefined ? undefined : typeof d === 'number' ? sayiYaz(d, dil) : d)
      if (v === undefined) continue
      kullanilan.add(anahtar)
      parcalar.push(`${h} ${v}`)
    }
  }
  for (const [anahtar, v] of [...tek].sort((a, b) => a[0].localeCompare(b[0], 'en'))) {
    if (!kullanilan.has(anahtar)) parcalar.push(`${anahtar} ${v}`)
  }
  if (parcalar.length === 0) return null
  return `${parcalar.join(' · ')} ${cizim !== null && kayit !== undefined ? cizim.birim : 'mm'}`
}
