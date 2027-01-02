/**
 * Marka tanıtımı ve künye verisi (URN-202, KTL-204 bölüm 7.1). Veri deposu `marka-tanitim.json` (sürümlü). Kural: yalnız resmî kaynakla doğrulanmış
 * cümleler girer; her paragraf, kilometre satırı ve künye satırı en az bir kaynak adresi taşır, kaynağı olmayan öğe BURADA elenir (bileşene
 * kaynaksız öğe ulaşmaz). Künye değerleri `katalog_marka` satırından değil bu dosyadan gelir: canlı satırda doğrulanmamış değer (ör. SEAT kuruluş
 * 1968) olabilir ve doğrulanmamış beyan sayfaya yazılmaz. SAF: DB okuması yok.
 */
import type { Dil } from '@/lib/dil'
import veri from './marka-tanitim.json'

export type KunyeAlani = 'mensei' | 'kurulus' | 'merkez' | 'grup'

const KUNYE_ALANLARI: readonly KunyeAlani[] = ['mensei', 'kurulus', 'merkez', 'grup']

export interface TanitimOgesi {
  m: string
  k: string[]
}

export interface TanitimKilometresi extends TanitimOgesi {
  y: string
}

export interface MarkaTanitimi {
  baslik: string
  paragraf: TanitimOgesi[]
  kilometre: TanitimKilometresi[]
}

/** Künye satırı: değer dile göre, kaynak zorunlu. */
export interface KaynakliKunye {
  alan: KunyeAlani
  deger: string
  kaynak: string
}

interface MarkaKaydi {
  kunye: Record<Dil, KaynakliKunye[]>
  tanitim: Record<Dil, MarkaTanitimi | null>
}

type Nesne = Record<string, unknown>

const nesneMi = (x: unknown): x is Nesne => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string' && x.trim() !== ''

/** Kaynak adresi: yalnız http ya da https, kırpılmış. */
function kaynakMi(x: unknown): x is string {
  return typeof x === 'string' && /^https?:\/\/\S+$/.test(x.trim())
}

function kaynaklar(x: unknown): string[] {
  return Array.isArray(x) ? x.filter(kaynakMi).map((u) => u.trim()) : []
}

function ogeler(x: unknown): TanitimOgesi[] {
  if (!Array.isArray(x)) return []
  const sonuc: TanitimOgesi[] = []
  for (const oge of x) {
    if (!nesneMi(oge) || !metinMi(oge.m)) continue
    const k = kaynaklar(oge.k)
    if (k.length === 0) continue
    sonuc.push({ m: oge.m.trim(), k })
  }
  return sonuc
}

function kilometreler(x: unknown): TanitimKilometresi[] {
  if (!Array.isArray(x)) return []
  const sonuc: TanitimKilometresi[] = []
  for (const oge of x) {
    if (!nesneMi(oge) || !metinMi(oge.y)) continue
    const [temel] = ogeler([oge])
    if (temel !== undefined) sonuc.push({ y: oge.y.trim(), ...temel })
  }
  return sonuc
}

function tanitimDili(x: unknown): MarkaTanitimi | null {
  if (!nesneMi(x) || !metinMi(x.baslik)) return null
  const paragraf = ogeler(x.paragraf)
  const kilometre = kilometreler(x.kilometre)
  if (paragraf.length === 0 && kilometre.length === 0) return null
  return { baslik: x.baslik.trim(), paragraf, kilometre }
}

function kunyeSatirlari(x: unknown, dil: Dil): KaynakliKunye[] {
  if (!Array.isArray(x)) return []
  const sonuc: KaynakliKunye[] = []
  for (const alan of KUNYE_ALANLARI) {
    // Alan başına tek satır: ilk geçerli kayıt.
    for (const satir of x) {
      if (!nesneMi(satir) || satir.alan !== alan) continue
      const deger = satir[dil]
      if (!metinMi(deger) || !kaynakMi(satir.kaynak)) continue
      sonuc.push({ alan, deger: deger.trim(), kaynak: satir.kaynak.trim() })
      break
    }
  }
  return sonuc
}

/**
 * Ham JSON'u doğrular ve markaya göre indeksler. Bozuk ya da kaynaksız öğe sessizce elenir (çizilmez); testte iyi ve kötü girdiyle sınanır.
 */
export function tanitimKayitlari(ham: unknown): ReadonlyMap<string, MarkaKaydi> {
  const harita = new Map<string, MarkaKaydi>()
  if (!nesneMi(ham) || !nesneMi(ham.marka)) return harita
  for (const [slug, kayit] of Object.entries(ham.marka)) {
    if (!nesneMi(kayit)) continue
    harita.set(slug, {
      kunye: { tr: kunyeSatirlari(kayit.kunye, 'tr'), en: kunyeSatirlari(kayit.kunye, 'en') },
      tanitim: { tr: tanitimDili(kayit.tr), en: tanitimDili(kayit.en) },
    })
  }
  return harita
}

const KAYITLAR = tanitimKayitlari(veri)

/** Markanın bu dildeki tanıtımı; marka kayıtlı değilse ya da hiçbir öğe kaynaklı değilse `null` (bölüm çizilmez). */
export function markaTanitimi(slug: string, dil: Dil, kayitlar: ReadonlyMap<string, MarkaKaydi> = KAYITLAR): MarkaTanitimi | null {
  return kayitlar.get(slug)?.tanitim[dil] ?? null
}

/** Markanın doğrulanmış künye satırları (menşei, kuruluş, merkez, grup sırasıyla); kayıt yoksa boş. */
export function dogrulanmisKunye(slug: string, dil: Dil, kayitlar: ReadonlyMap<string, MarkaKaydi> = KAYITLAR): KaynakliKunye[] {
  return kayitlar.get(slug)?.kunye[dil] ?? []
}
