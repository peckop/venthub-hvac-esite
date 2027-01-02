import type { Dil } from '@/lib/dil'
import { urunlerAdresi } from './icerik'

/**
 * Kasa serisi ilişkisi (SR-101, OPS-802): prototipte `kart:false` + `ustSeri` + `bolum` (katalog-grup-2026-11-24b.json:166-193).
 * Kasa serisinin KENDİ sayfası ve kartı yoktur: tür/grup kartı ve ana sayfa şeridi onu çizmez (prototip `katalog.js:127`, `AnaSayfa.dc.html:175`);
 * modelleri türün model sayısında kalır; marka sayfası ve arama prototipteki gibi seriyi gösterir; adresi üst serinin kasalar bölümüne
 * kalıcı yönlenir; model sayfasının kırıntısı ve "seriye dön" bağlantısı doğrudan o bölüme gider.
 *
 * GEÇİCİ: ilişki DB'de tutulmuyor (kolon Katalog'un ayrı işi, OPS-802); kolon gelince bu sabit silinir.
 */

export interface KasaIliskisi {
  id: string
  /** Kasa serisinin `katalog_aile.kod` değeri. */
  seriKodu: string
  /** Bölüm adı (prototip `bolum.ad`). */
  baslik: { tr: string; en: string }
}

/** GEÇİCİ eşleme: üst serinin `katalog_aile.kod` değeri → bağlı bölümler. */
export const KASA_ILISKISI: Readonly<Record<string, readonly KasaIliskisi[]>> = {
  'vortice-vort-quadro-evo': [{ id: 'kasalar', seriKodu: 'avens-qe-b-kasa', baslik: { tr: 'Kasalar ve Valf Grupları', en: 'Housings and Valve Units' } }],
}

/** Bölüm bağlantısının sayfa içi çapası: seri sayfasında bölüm kimliği `k-<bölüm id>` (`seri-govdesi.tsx`). */
export const kasaBolumCapasi = (bolumId: string): string => `k-${bolumId}`

/** Kartı çizilmeyen kasa serilerinin kodları (prototip `kart:false`). */
export const KASA_SERI_KODLARI: ReadonlySet<string> = new Set(Object.values(KASA_ILISKISI).flatMap((l) => l.map((i) => i.seriKodu)))

/** Bu seri kasa serisi mi (kartı çizilmez, adresi üst serinin kasalar bölümüne yönlenir). */
export const kasaSerisiMi = (seriKodu: string): boolean => KASA_SERI_KODLARI.has(seriKodu)

/** Kasa serisinin üst serisi ve bölümü; kasa serisi değilse `null`. */
export function kasaUstSerisi(seriKodu: string): { ustKod: string; bolumId: string } | null {
  for (const [ustKod, liste] of Object.entries(KASA_ILISKISI)) {
    const i = liste.find((x) => x.seriKodu === seriKodu)
    if (i !== undefined) return { ustKod, bolumId: i.id }
  }
  return null
}

/** Seri satırlarından yalnız adres için gereken alanlar. */
interface SeriAdresSatiri {
  kod: string
  slug_tr: string | null
  slug_en: string | null
}

/**
 * Kasa serisinin bölüm adresi (`/<dil>/<ürünler>/<üst-seri>#k-kasalar`); kasa serisi değilse, üst seri satırı ya da adresi çözülmüyorsa `undefined`
 * (çağıran seri adresine döner). 308'e uğramaz: üst serinin kendi adresidir.
 */
export function kasaBolumAdresi(dil: Dil, seriKodu: string, seriler: readonly SeriAdresSatiri[]): string | undefined {
  const ust = kasaUstSerisi(seriKodu)
  if (ust === null) return undefined
  const satir = seriler.find((s) => s.kod === ust.ustKod)
  if (satir === undefined) return undefined
  const yol = urunlerAdresi(dil, dil === 'tr' ? satir.slug_tr : satir.slug_en, ['aile'])
  return yol === undefined ? undefined : `${yol}#${kasaBolumCapasi(ust.bolumId)}`
}
