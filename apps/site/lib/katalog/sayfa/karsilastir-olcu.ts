import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { sayiYaz } from './model-sayfasi'
import { modelCizimleri, olcuCizimiOku, type OlcuCizimi, type OlcuDegeri } from './olcu-cizimi'

/**
 * Karşılaştırmanın harfli ölçü bölümü (URN-447; şartname OPS-967/1017 örneği "Ölçü bölümleri"). Kaynak model sayfasının ölçü bölümüyle AYNIDIR: serinin ölçü çizimi
 * (`katalog_aile.olcu_cizimi`) ve teknikteki `size_<harf>_mm`. Kurallar:
 * - Aynı çizimi paylaşan modeller TEK bölümdür, ayrı çizim ayrı bölümdür: aynı harf başka çizimde başka yeri gösterebilir.
 * - Aynı harfte teknik değer kazanır (URN-330); teknikte olup çizimde olmayan harf sona eklenir (URN-387 K4).
 * - Değeri olmayan harf `null` kalır (sıfır değildir); çizimde de değerde de olmayan harf o çizimin harfi değildir, yazılmaz.
 * Değerler dilin sayı biçimiyle metindir: istemci yeniden biçimlemez.
 */

export interface KarsilastirOlcuSatiri {
  harf: string
  /** Bölümün `uye` sırasıyla. */
  degerler: Array<string | null>
  /** Çizim kaydı "çizimde yok" diyor (konumu hiç ölçülmemiş harften ayrıdır). */
  cizimdeYok?: true
}

export interface KarsilastirOlcuCizimi {
  src: string
  /** Harf → görsele oranla [x, y] (0–1). */
  konum: Record<string, readonly [number, number]>
  /** Aynı harfin çizimdeki öteki yerleri. */
  ek: Record<string, ReadonlyArray<readonly [number, number]>>
}

export interface KarsilastirOlcuBolumu {
  cizimler: KarsilastirOlcuCizimi[]
  seriAdi: string
  birim: string
  kaynak?: { belge: string; sayfa: string }
  /** Karşılaştırılan modellerin sırası (0'dan). */
  uye: number[]
  satirlar: KarsilastirOlcuSatiri[]
  /** Hiçbir çizimde harf konumu kayıtlı değil. */
  konumYok?: true
  /** Ölçü değerleri çizimin üstünde yazılı (`olcuYeri: 'cizim'`). */
  degerCizimde?: true
}

export interface CizimsizOlculer {
  uye: number
  birim: string
  olculer: Array<{ harf: string; deger: string }>
}

export interface OlcuBolumGirdisi {
  sku: string
  teknik: Json | null | undefined
  olcuCizimi: unknown
  seriAdi: string
}

/** Ölçü alanlarının teknik anahtarı (`size_a_mm`). */
export const TEKNIK_OLCU = /^size_([a-z]+)_mm$/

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

const degerYaz = (d: OlcuDegeri | undefined, dil: Dil): string | undefined => (d === null || d === undefined ? undefined : typeof d === 'number' ? sayiYaz(d, dil) : d)

/** Modelin bütün ölçüleri: önce çizimin harf sırası, sonra çizimde olmayan teknik harfler. */
function harfliOlculer(teknik: Json | null | undefined, cizim: OlcuCizimi | null, sku: string, dil: Dil): Map<string, string> {
  const tek = teknikOlculer(teknik, dil)
  const kayit = cizim?.modeller.find((m) => m.kod === sku)
  const cikti = new Map<string, string>()
  const kullanilan = new Set<string>()
  for (const h of cizim?.harf ?? []) {
    const anahtar = harfAnahtari(h)
    const v = tek.get(anahtar) ?? degerYaz(kayit?.degerler[h], dil)
    if (v === undefined) continue
    kullanilan.add(anahtar)
    cikti.set(h, v)
  }
  for (const [anahtar, v] of [...tek].sort((a, b) => a[0].localeCompare(b[0], 'en'))) if (!kullanilan.has(anahtar)) cikti.set(anahtar, v)
  return cikti
}

/** "belge · s.59, 63" satırının belgesi ve sayfası; çizimlerin kendi sayfası kayıtlıysa o yazılır (serinin bütün sayfaları değil). */
function bolumKaynagi(o: OlcuCizimi, sayfalar: readonly number[]): { belge: string; sayfa: string } | undefined {
  if (o.kaynak === undefined) return undefined
  const e = /^(.*) · [sp]\.(.*)$/u.exec(o.kaynak)
  return { belge: e?.[1] ?? o.kaynak, sayfa: sayfalar.length > 0 ? [...new Set(sayfalar)].join(', ') : (e?.[2] ?? '') }
}

interface Grup {
  o: OlcuCizimi
  seriAdi: string
  harfler: string[]
  cizimler: ReturnType<typeof modelCizimleri>
  uye: number[]
  olcu: Array<Map<string, string>>
}

function bolumKur(g: Grup): KarsilastirOlcuBolumu {
  const cizimler = g.cizimler.map((c): KarsilastirOlcuCizimi => {
    const konum: KarsilastirOlcuCizimi['konum'] = {}
    for (const [h, k] of Object.entries(c.konum ?? {})) if (typeof k !== 'string') konum[h] = k
    return { src: c.src, konum, ek: { ...(c.etiketEk ?? {}) } }
  })
  const konumlu = (h: string): boolean => cizimler.some((c) => c.konum[h] !== undefined)
  const satirlar = g.harfler
    .map((harf): KarsilastirOlcuSatiri => ({
      harf,
      degerler: g.olcu.map((m) => m.get(harf) ?? null),
      ...(!konumlu(harf) && g.cizimler.some((c) => c.konum?.[harf] === 'cizimde-yok') ? { cizimdeYok: true as const } : {}),
    }))
    .filter((s) => konumlu(s.harf) || s.degerler.some((d) => d !== null))
  const kaynak = bolumKaynagi(g.o, g.cizimler.flatMap((c) => c.kaynakSayfa ?? []))
  return {
    cizimler,
    seriAdi: g.seriAdi,
    birim: g.o.birim,
    ...(kaynak === undefined ? {} : { kaynak }),
    uye: g.uye,
    satirlar,
    ...(cizimler.every((c) => Object.keys(c.konum).length === 0) ? { konumYok: true as const } : {}),
    ...(g.o.olcuYeri === 'cizim' ? { degerCizimde: true as const } : {}),
  }
}

/**
 * Modelleri çizimlerine göre böler. Çizim `modelCizimleri` kuralıyla seçilir: modelin adıyla anılan sürüm çizimi varsa o (harf konumu da onundur), yoksa serinin genel
 * çizimi. Çizimi olmayan model `cizimsiz` listesine, kayıtlı ölçüleriyle girer.
 */
export function olcuBolumleri(girdiler: readonly OlcuBolumGirdisi[], dil: Dil): { bolumler: KarsilastirOlcuBolumu[]; cizimsiz: CizimsizOlculer[] } {
  const gruplar: Grup[] = []
  const sonGrup = new Map<string, Grup>()
  const cizimsiz: CizimsizOlculer[] = []
  girdiler.forEach((g, i) => {
    const o = olcuCizimiOku(g.olcuCizimi, dil)
    const cizimler = o === null ? [] : modelCizimleri(o, g.sku)
    const olcu = harfliOlculer(g.teknik, o, g.sku, dil)
    if (o === null || cizimler.length === 0) {
      cizimsiz.push({ uye: i, birim: o?.birim ?? 'mm', olculer: [...olcu].map(([harf, deger]) => ({ harf, deger })) })
      return
    }
    const anahtar = cizimler.map((c) => c.src).join('|')
    // Pano tablo sütunlarına oturur: aynı çizimi paylaşan modeller yalnız YAN YANA ise tek bölümdür (1 ve 3 aynı, 2 başka çizimdeyse 1,3,2 dizilip sütunlardan kayılmaz).
    let grup = sonGrup.get(anahtar)
    if (grup === undefined || grup.uye[grup.uye.length - 1] !== i - 1) {
      grup = { o, seriAdi: g.seriAdi, harfler: [], cizimler, uye: [], olcu: [] }
      gruplar.push(grup)
      sonGrup.set(anahtar, grup)
    }
    for (const h of [...o.harf, ...olcu.keys()]) if (!grup.harfler.includes(h)) grup.harfler.push(h)
    grup.uye.push(i)
    grup.olcu.push(olcu)
  })
  return { bolumler: gruplar.map(bolumKur), cizimsiz }
}
