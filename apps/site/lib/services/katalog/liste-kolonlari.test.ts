// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  AILE_AGIR_KOLONLARI,
  AILE_AGIR_SATIR_KOLONLARI,
  AILE_HAFIF_KOLONLARI,
  AILE_KOLONLARI,
  AILE_LISTE_KOLONLARI,
  AILE_SAYIM_KOLONLARI,
  AILE_TUR_KOLONLARI,
  MARKA_SERI_KOLONLARI,
  UST_AILE_KOLONLARI,
} from './tipler'

/**
 * LİSTE OKUMASI AĞIR jsonb KOLON TAŞIMAZ (ALT-460). Cetvel: docs/standards/rendering-cache-standard.md "Liste okuması ağır kolon taşımaz".
 *
 * Neden: yeni site bütün serileri `olcu_cizimi` ve `seri_kaydi` ile birlikte her liste okumasında çekiyordu (yanıt sıkıştırılmış ~395-435 KB, günde ~950 kez);
 * ağır alanlar yalnız TEK serinin okumasında (seri sayfası; model ve karşılaştır sayfaları için `aileAgirGetir`) gerekir. Üst ailenin `icerik` kolonu da aynı
 * türdendir (≤ 64 KB, `ustAileIcerikGetir` ayrı okuma).
 *
 * Bu dosya kodu OKUR (çalıştırmaz) ve üç şeyi kilitler:
 *  1. Liste kolon sabitleri ağır ham kolon taşımaz (yalnız `seri_kaydi->kisaAd` JSON yolu serbest).
 *  2. Her `katalog_aile` okuması beklenen sabiti kullanır: liste okurları liste sabitlerini, ağır okumalar yalnız `aile.ts`teki üç adlı işlevde ağır sabitleri.
 *  3. Sabotaj kolu: ağır kolon eklenmiş bir sahte sabit ve ağır sabiti kullanan bir sahte kaynak kırmızı verir (bekçinin kendisi sağlam).
 */

const KLASOR = path.dirname(fileURLToPath(import.meta.url))
const SITE_KOKU = path.resolve(KLASOR, '..', '..', '..')

const AGIR_KOLONLAR = ['olcu_cizimi', 'seri_kaydi', 'icerik'] as const
/** Serbest tek biçim: yalnız `seri_kaydi` içindeki `kisaAd` (kısa ad yedeği; ağır kayıt değil). */
const KISA_AD_YOLU = /^\w+:seri_kaydi->kisaAd$/

/** Girdi (kolon adı, takma adlı JSON yolu ya da gömülü parça) ağır bir ham kolonu mu okuyor? */
function agirKolonVarMi(girdi: string): boolean {
  if (KISA_AD_YOLU.test(girdi)) return false
  const takmasiz = girdi.includes(':') ? girdi.slice(girdi.indexOf(':') + 1) : girdi
  const kolon = takmasiz.split('->')[0] ?? ''
  return (AGIR_KOLONLAR as readonly string[]).includes(kolon)
}

const ihlaller = (kolonlar: readonly string[]): string[] => kolonlar.filter(agirKolonVarMi)

/** Dosyadaki ilk `export const AD = [ ... ]` dizisinin dizgi girdileri (dışa aktarılan sabiti içe almadan kaynaktan okur). */
function kaynaktanKolonlar(kaynak: string, ad: string): string[] {
  const eslesme = new RegExp(`export const ${ad} = \\[([\\s\\S]*?)\\]`).exec(kaynak)
  if (eslesme === null) throw new Error(`${ad} bulunamadı`)
  return [...(eslesme[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1] as string)
}

const kaynakOku = (...parcalar: string[]): string => readFileSync(path.join(SITE_KOKU, ...parcalar), 'utf8')

/** Yorumlar çıkarılır: kural kodu ölçer, açıklama metni sabit adını anabilir. */
const yorumsuz = (kaynak: string): string => kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

/** `.from('katalog_aile')` zincirlerinin `select(secim(AD))` sabiti, kapsayan dışa verilen işlev adıyla birlikte. */
function aileSecimleri(kaynak: string): Array<{ islev: string; sabit: string }> {
  const islevler = [...kaynak.matchAll(/export (?:async )?function (\w+)/g)].map((m) => ({ ad: m[1] as string, konum: m.index ?? 0 }))
  const sonuc: Array<{ islev: string; sabit: string }> = []
  for (const m of kaynak.matchAll(/from\('katalog_aile'\)\s*\.select\(secim\((\w+)\)/g)) {
    const konum = m.index ?? 0
    const islev = [...islevler].reverse().find((f) => f.konum <= konum)?.ad ?? '(modül)'
    sonuc.push({ islev, sabit: m[1] as string })
  }
  return sonuc
}

const LISTE_SABITLERI = ['AILE_LISTE_KOLONLARI', 'AILE_TUR_KOLONLARI', 'AILE_SAYIM_KOLONLARI', 'MARKA_SERI_KOLONLARI', 'SITE_HARITASI_SERI_KOLONLARI']
const AGIR_SABITLER = ['AILE_KOLONLARI', 'AILE_AGIR_KOLONLARI', 'AILE_AGIR_SATIR_KOLONLARI']

/** Kaynağın `katalog_aile` okumalarından, beklenenin dışında sabit kullananlar (boş = temiz). `aile.ts` dışında hiçbir dosyada ağır sabit olamaz. */
function sabitIhlalleri(dosya: string, kaynak: string, agirIzinli: Readonly<Record<string, string>>): string[] {
  const bulunan: string[] = []
  for (const { islev, sabit } of aileSecimleri(kaynak)) {
    if (LISTE_SABITLERI.includes(sabit)) continue
    if (agirIzinli[islev] === sabit) continue
    bulunan.push(`${dosya}: ${islev} -> ${sabit}`)
  }
  return bulunan
}

/** Ağır okumaya izinli tek yer: `aile.ts` içindeki üç adlı işlev, her biri kendi sabitiyle. */
const AGIR_IZINLI_AILE_TS = { aileGetir: 'AILE_KOLONLARI', aileAgirGetir: 'AILE_AGIR_KOLONLARI', tumAileAgirlari: 'AILE_AGIR_SATIR_KOLONLARI' } as const

/** Her dosyada beklenen liste sabiti kümesi (liste okurlarının TAMAMI). */
const LISTE_OKURLARI: ReadonlyArray<{ dosya: string[]; sabitler: string[] }> = [
  { dosya: ['lib', 'services', 'katalog', 'mahal.ts'], sabitler: ['AILE_LISTE_KOLONLARI'] },
  { dosya: ['lib', 'services', 'katalog', 'ust-aile.ts'], sabitler: ['AILE_LISTE_KOLONLARI'] },
  { dosya: ['lib', 'services', 'katalog', 'marka.ts'], sabitler: ['MARKA_SERI_KOLONLARI'] },
  { dosya: ['lib', 'site-haritasi', 'veri.ts'], sabitler: ['SITE_HARITASI_SERI_KOLONLARI'] },
]

function kaynakDosyalari(klasor: string, bulunan: string[] = []): string[] {
  for (const ad of readdirSync(klasor)) {
    if (ad === 'node_modules' || ad === '.next') continue
    const tam = path.join(klasor, ad)
    if (statSync(tam).isDirectory()) kaynakDosyalari(tam, bulunan)
    else if (/\.(ts|tsx)$/.test(ad) && !/\.test\.tsx?$/.test(ad)) bulunan.push(tam)
  }
  return bulunan
}

describe('liste kolon sabitleri ağır jsonb kolon taşımaz', () => {
  it.each([
    ['AILE_LISTE_KOLONLARI', AILE_LISTE_KOLONLARI],
    ['AILE_HAFIF_KOLONLARI', AILE_HAFIF_KOLONLARI],
    ['AILE_TUR_KOLONLARI', AILE_TUR_KOLONLARI],
    ['MARKA_SERI_KOLONLARI', MARKA_SERI_KOLONLARI],
    ['AILE_SAYIM_KOLONLARI', AILE_SAYIM_KOLONLARI],
    ['UST_AILE_KOLONLARI', UST_AILE_KOLONLARI],
  ] as ReadonlyArray<readonly [string, readonly string[]]>)('%s ham olcu_cizimi, seri_kaydi ya da icerik içermez', (_ad, kolonlar) => {
    expect(ihlaller(kolonlar)).toEqual([])
  })

  it('site haritası seri sabiti (kaynaktan okunur) ağır ham kolon taşımaz', () => {
    const kolonlar = kaynaktanKolonlar(kaynakOku('lib', 'site-haritasi', 'veri.ts'), 'SITE_HARITASI_SERI_KOLONLARI')
    expect(kolonlar.length).toBeGreaterThan(5)
    expect(ihlaller(kolonlar)).toEqual([])
  })

  it('kısa ad yedeği liste kolonlarında JSON yoluyla tek kez bulunur (ham seri_kaydi yerine, çıktı aynı kalsın diye)', () => {
    for (const kolonlar of [AILE_LISTE_KOLONLARI, AILE_TUR_KOLONLARI, MARKA_SERI_KOLONLARI] as ReadonlyArray<readonly string[]>) {
      expect(kolonlar.filter((k) => k === 'kisa_ad_kayit:seri_kaydi->kisaAd')).toHaveLength(1)
    }
  })

  it('tek seri kolonları = hafif kolonlar + ağır iki kolon (ayrışma tam: ne düşer ne fazla kalır)', () => {
    expect([...AILE_KOLONLARI].sort()).toEqual([...AILE_HAFIF_KOLONLARI, ...AILE_AGIR_KOLONLARI].sort())
    expect([...AILE_AGIR_SATIR_KOLONLARI]).toEqual(['id', ...AILE_AGIR_KOLONLARI])
    expect([...AILE_AGIR_KOLONLARI].sort()).toEqual(['olcu_cizimi', 'seri_kaydi'])
  })
})

describe('katalog_aile okurları beklenen sabiti kullanır', () => {
  it('aile.ts: tek seri ve ağır okumalar yalnız üç adlı işlevde ve kendi sabitiyle; kategori serileri, tüm seriler ve sayım okumaları liste sabitleriyle', () => {
    const okumalar = aileSecimleri(kaynakOku('lib', 'services', 'katalog', 'aile.ts'))
    const agir = Object.fromEntries(okumalar.filter((o) => AGIR_SABITLER.includes(o.sabit)).map((o) => [o.islev, o.sabit]))
    expect(agir).toEqual(AGIR_IZINLI_AILE_TS)
    const liste = Object.fromEntries(okumalar.filter((o) => LISTE_SABITLERI.includes(o.sabit)).map((o) => [o.islev, o.sabit]))
    expect(liste).toEqual({ kategoriSerileri: 'AILE_TUR_KOLONLARI', tumAileler: 'AILE_TUR_KOLONLARI', kategoriModelSayilari: 'AILE_SAYIM_KOLONLARI' })
  })

  it.each(LISTE_OKURLARI)('%j liste sabitini kullanır; ağır sabit yok', ({ dosya, sabitler }) => {
    const okumalar = aileSecimleri(kaynakOku(...dosya))
    expect(okumalar.length).toBeGreaterThan(0)
    expect([...new Set(okumalar.map((o) => o.sabit))].sort()).toEqual([...sabitler].sort())
  })

  it('ağır kolon sabitleri (AILE_KOLONLARI, AILE_AGIR_*) `tipler.ts`, `aile.ts` ve bu bekçi dışında hiçbir kaynakta geçmez: yeni liste okuru yanlışlıkla ağır sabite bağlanamaz', () => {
    const arama = /\bAILE_(?:KOLONLARI|AGIR_KOLONLARI|AGIR_SATIR_KOLONLARI)\b/
    const serbest = new Set(['tipler.ts', 'aile.ts'].map((ad) => path.join(KLASOR, ad)))
    const kullananlar = [...kaynakDosyalari(path.join(SITE_KOKU, 'lib')), ...kaynakDosyalari(path.join(SITE_KOKU, 'app'))].filter(
      (dosya) => !serbest.has(dosya) && arama.test(yorumsuz(readFileSync(dosya, 'utf8'))),
    )
    expect(kullananlar.map((d) => path.relative(SITE_KOKU, d))).toEqual([])
  })
})

describe('bekçinin kendisi sağlam (sabotaj kolu)', () => {
  it('ağır kolon eklenmiş sahte sabit kırmızı verir; kısa ad yolu ve sıradan kolonlar temiz kalır', () => {
    expect(ihlaller([...AILE_LISTE_KOLONLARI, 'olcu_cizimi'])).toEqual(['olcu_cizimi'])
    expect(ihlaller([...AILE_LISTE_KOLONLARI, 'seri_kaydi'])).toEqual(['seri_kaydi'])
    expect(ihlaller([...AILE_LISTE_KOLONLARI, 'tum_kayit:seri_kaydi->bloklar'])).toEqual(['tum_kayit:seri_kaydi->bloklar'])
    expect(ihlaller([...AILE_LISTE_KOLONLARI, 'seri_kaydi->sss'])).toEqual(['seri_kaydi->sss'])
    expect(ihlaller([...UST_AILE_KOLONLARI, 'icerik'])).toEqual(['icerik'])
    expect(ihlaller(['id', 'ad_tr', 'kisa_ad_kayit:seri_kaydi->kisaAd'])).toEqual([])
  })

  it('ağır sabite bağlanmış sahte liste okuru ve izinsiz işlevdeki ağır okuma kırmızı verir; izinli kullanım temiz', () => {
    const mahalBenzeri = "export async function yayindakiSeriler(s) {\n  return listeOku('katalog_aile', s.from('katalog_aile').select(secim(AILE_KOLONLARI)).eq('durum', YAYINDA))\n}"
    expect(sabitIhlalleri('mahal.ts', mahalBenzeri, {})).toEqual(['mahal.ts: yayindakiSeriler -> AILE_KOLONLARI'])
    const baskaIslevde = "export async function tumAileler(s) {\n  return s.from('katalog_aile').select(secim(AILE_AGIR_KOLONLARI))\n}"
    expect(sabitIhlalleri('aile.ts', baskaIslevde, AGIR_IZINLI_AILE_TS)).toEqual(['aile.ts: tumAileler -> AILE_AGIR_KOLONLARI'])
    const izinli = "export async function aileAgirGetir(s) {\n  return s.from('katalog_aile').select(secim(AILE_AGIR_KOLONLARI))\n}\nexport async function kategoriSerileri(s) {\n  return s.from('katalog_aile').select(secim(AILE_TUR_KOLONLARI))\n}"
    expect(sabitIhlalleri('aile.ts', izinli, AGIR_IZINLI_AILE_TS)).toEqual([])
  })
})
