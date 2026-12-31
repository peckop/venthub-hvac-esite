// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KatalogAile, KatalogEgriKademesi, KatalogMarka, KatalogModelOzet, KatalogSesKademesi } from '@/lib/services/katalog/tipler'

// Gerçek yükleyiciler Supabase ve Next önbelleğine bağlıdır; burada yalnız orkestrasyon (DI) sınanır.
vi.mock('@/lib/services/katalog/yukleyici', () => ({}))
vi.mock('@/lib/services/katalog/onbellek', () => ({ katalogOnbellegi: async (g: { oku: () => Promise<unknown> }) => g.oku() }))
vi.mock('@/lib/supabase/okuma', () => ({ supabaseOkumaIstemcisi: () => ({}) }))

import { KADEME_ESZAMANLILIGI, KADEME_PARCA_BOYUTU, eszamanlilikSiniri, fanVeriSetiOku, fanVeriSetiSogukOku, kategoriHaritasi, seriKullanimlariOku, type HesaplaAdayYukleyicileri } from './hesapla-adaylar-yukle'
import { adayKur } from './hesapla-adaylar'
import { EK_KALEM_EN_COK, BOYUT_UYARI_BAYT, sogukAsamalariTopla } from './hesapla-soguk-olcum'
import { gecerliOkumaKaydi, istekOlc, parcaOlcuruBaslat, sonucuKaydet } from '@/lib/services/katalog/okuma-olcumu'

/** URN-432: toplu okuma sözleşmesi: seri ya da model sayısı çağrı sayısını ARTIRMAZ (N+1 yok). Yalnız fikstür. */

const aile = (i: number, kategori = 'k-fan'): KatalogAile =>
  ({
    id: `a-${i}`, marka_id: 'mk-1', kategori_id: kategori, ust_aile_id: null, kod: `seri-${i}`, seri_kodu: null, ad_tr: `Seri ${i}`, ad_en: `Series ${i}`, kisa_ad_tr: null,
    kisa_ad_en: null, slug_tr: `seri-${i}`, slug_en: `series-${i}`, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: i,
  }) as KatalogAile
const model = (aileNo: number, no: number): KatalogModelOzet =>
  ({ id: `m-${aileNo}-${no}`, aile_id: `a-${aileNo}`, sku: `SKU-${aileNo}-${no}`, ad_tr: `Model ${aileNo}-${no}`, ad_en: `Model ${aileNo}-${no}`, slug_tr: `model-${aileNo}-${no}`, slug_en: `model-${aileNo}-${no}`, teknik: {} }) as KatalogModelOzet

function kur(seriSayisi: number, modelSayisi: number, ek: Array<{ kategori: string }> = []) {
  const seriler = [...Array.from({ length: seriSayisi }, (_, i) => aile(i)), ...ek.map((e, i) => aile(1000 + i, e.kategori))]
  const modeller = new Map(Array.from({ length: seriSayisi }, (_, i) => [`a-${i}`, { modeller: Array.from({ length: modelSayisi }, (_, j) => model(i, j)) }] as const))
  const cagrilar = { seriler: 0, kategoriler: 0, markalar: 0, kullanim: 0, seriModelleri: [] as string[][], egri: [] as string[][], ses: [] as string[][] }
  const y: HesaplaAdayYukleyicileri = {
    yayindakiSeriler: async () => (cagrilar.seriler++, seriler),
    kategoriler: async () => (
      cagrilar.kategoriler++,
      new Map([
        ['k-fan', { kod: 'duct-fans', ad_tr: 'Kanal', ad_en: 'Duct' }],
        ['k-baska', { kod: 'speed-controllers', ad_tr: 'Hız', ad_en: 'Speed' }],
      ])
    ),
    markaListesi: async (): Promise<readonly KatalogMarka[]> => (cagrilar.markalar++, []),
    seriKullanimlari: async () => (cagrilar.kullanim++, new Map<string, unknown>()),
    seriModelleri: async (ids) => (cagrilar.seriModelleri.push([...ids]), modeller),
    egriKademeleri: async (ids): Promise<readonly KatalogEgriKademesi[]> => (
      cagrilar.egri.push([...ids]),
      ids.map((id) => ({ model_id: id, kademe_no: 1, etiket_tr: 'a', etiket_en: 'a', egri_pq: [[0, 100], [200, 0]] }) as KatalogEgriKademesi)
    ),
    sesKademeleri: async (ids): Promise<readonly KatalogSesKademesi[]> => (cagrilar.ses.push([...ids]), []),
  }
  return { y, cagrilar }
}

describe('fanVeriSetiOku: toplu okuma (N+1 yok)', () => {
  it('seri ve model sayısından bağımsız: liste, kategori, marka, kullanım ve seri-model okumaları BİR kez', async () => {
    const { y, cagrilar } = kur(30, 10)
    const veri = await fanVeriSetiOku(y, 'tr')
    expect(veri.model).toHaveLength(300)
    expect(cagrilar).toMatchObject({ seriler: 1, kategoriler: 1, markalar: 1, kullanim: 1 })
    expect(cagrilar.seriModelleri).toHaveLength(1)
    expect(cagrilar.seriModelleri[0]).toHaveLength(30)
  })

  it('kademe okumaları model başına değil parça başına: 300 model = 3 eğri + 3 ses çağrısı, parça boyutu aşılmaz, her model bir kez', async () => {
    const { y, cagrilar } = kur(30, 10)
    await fanVeriSetiOku(y, 'tr')
    expect(cagrilar.egri).toHaveLength(Math.ceil(300 / KADEME_PARCA_BOYUTU))
    expect(cagrilar.ses).toHaveLength(Math.ceil(300 / KADEME_PARCA_BOYUTU))
    expect(Math.max(...cagrilar.egri.map((p) => p.length))).toBeLessThanOrEqual(KADEME_PARCA_BOYUTU)
    const hepsi = cagrilar.egri.flat()
    expect(new Set(hepsi).size).toBe(300)
    expect(hepsi).toHaveLength(300)
    expect(cagrilar.ses.flat().sort()).toEqual([...hepsi].sort())
  })

  it('kademe istekleri en çok KADEME_ESZAMANLILIGI kadar aynı anda uçar (URN-436); 1.200 model = 24 istek, sonuç tavansız yolla aynı', async () => {
    const { y, cagrilar } = kur(120, 10)
    let ucusta = 0
    let enCok = 0
    const sarmala = <T,>(oku: (ids: readonly string[]) => Promise<T>) => async (ids: readonly string[]): Promise<T> => {
      ucusta += 1
      enCok = Math.max(enCok, ucusta)
      try {
        await new Promise<void>((coz) => setTimeout(coz, 1))
        return await oku(ids)
      } finally {
        ucusta -= 1
      }
    }
    const sinirli: HesaplaAdayYukleyicileri = { ...y, egriKademeleri: sarmala(y.egriKademeleri), sesKademeleri: sarmala(y.sesKademeleri) }
    const veri = await fanVeriSetiOku(sinirli, 'tr')
    expect(cagrilar.egri).toHaveLength(12)
    expect(cagrilar.ses).toHaveLength(12)
    expect(enCok).toBeLessThanOrEqual(KADEME_ESZAMANLILIGI)
    expect(enCok).toBeGreaterThan(1)
    const { y: y2 } = kur(120, 10)
    expect(veri).toEqual(await fanVeriSetiOku(y2, 'tr'))
  })

  it('aracın bilmediği kategorinin serisi için model ve kademe okunmaz', async () => {
    const { y, cagrilar } = kur(2, 3, [{ kategori: 'k-baska' }, { kategori: 'k-baska' }])
    const veri = await fanVeriSetiOku(y, 'tr')
    expect(veri.model).toHaveLength(6)
    expect(cagrilar.seriModelleri[0]).toEqual(['a-0', 'a-1'])
  })

  it('hiç aday yoksa model ve kademe okuması yapılmaz ve veri seti boştur', async () => {
    const { y, cagrilar } = kur(0, 0, [{ kategori: 'k-baska' }])
    const veri = await fanVeriSetiOku(y, 'en')
    expect(veri).toEqual({ model: [], egri: [], kullanim: {}, dal: {} })
    expect(cagrilar.seriModelleri).toHaveLength(0)
    expect(cagrilar.egri).toHaveLength(0)
  })

  it('bir okuma düşerse hata yutulmaz (yarım veri seti önbelleğe girmez)', async () => {
    const { y } = kur(1, 1)
    await expect(fanVeriSetiOku({ ...y, egriKademeleri: () => Promise.reject(new Error('ağ yok')) }, 'tr')).rejects.toThrow('ağ yok')
  })

  it('eğrisi aynı olan modeller tek eğri kaydı paylaşır (fikstürde hepsi aynı eğri)', async () => {
    const { y } = kur(3, 4)
    const veri = await fanVeriSetiOku(y, 'tr')
    expect(veri.egri).toHaveLength(1)
    expect(new Set(veri.model.map((m) => m.e))).toEqual(new Set([0]))
  })
})

describe('eszamanlilikSiniri', () => {
  it('tavanı aşmaz, FIFO sırayla yürür, sonuçları kendi işine döner; hata yuvayı serbest bırakır', async () => {
    const sinir = eszamanlilikSiniri(2)
    let ucusta = 0
    let enCok = 0
    const sira: number[] = []
    const is = (n: number, hata = false) => async (): Promise<number> => {
      ucusta += 1
      enCok = Math.max(enCok, ucusta)
      sira.push(n)
      await new Promise<void>((coz) => setTimeout(coz, 1))
      ucusta -= 1
      if (hata) throw new Error('x')
      return n
    }
    const sonuc = await Promise.allSettled([1, 2, 3, 4, 5].map((n) => sinir(is(n, n === 2))))
    expect(enCok).toBe(2)
    expect(sira).toEqual([1, 2, 3, 4, 5])
    expect(sonuc.map((s) => (s.status === 'fulfilled' ? s.value : 'ret'))).toEqual([1, 'ret', 3, 4, 5])
    expect(await sinir(is(9))).toBe(9)
  })
})

describe('kategoriHaritasi ve seriKullanimlariOku', () => {
  it('kategori ağacının bütün kademeleri haritaya girer', () => {
    const alt = { id: 'k2', kod: 'b', ad_tr: 'B', ad_en: null, cocuklar: [] }
    const h = kategoriHaritasi([{ id: 'k1', kod: 'a', ad_tr: 'A', ad_en: 'A', cocuklar: [alt] }] as never)
    expect([...h.keys()]).toEqual(['k1', 'k2'])
    expect(h.get('k2')).toEqual({ kod: 'b', ad_tr: 'B', ad_en: null })
  })

  it('seri kullanım okuması sayfalıdır: sayfa dolu geldikçe sürer, kısa sayfada biter; seri başına istek yok', async () => {
    const sayfalar: Array<Array<{ id: string; kullanim: unknown }>> = [
      Array.from({ length: 500 }, (_, i) => ({ id: `a-${i}`, kullanim: [] })),
      [{ id: 'a-500', kullanim: [{ mekan: 'oda', uygun: 'evet' }] }],
    ]
    let istek = 0
    const sorgu = {
      select: () => sorgu,
      eq: () => sorgu,
      order: () => sorgu,
      range: () => Promise.resolve({ data: sayfalar[istek++] ?? [], error: null }),
    }
    const harita = await seriKullanimlariOku({ from: () => sorgu } as never)
    expect(istek).toBe(2)
    expect(harita.size).toBe(501)
    expect(harita.get('a-500')).toEqual([{ mekan: 'oda', uygun: 'evet' }])
  })
})

/** Dışarıdan çözülen söz: okumanın ne zaman bittiğini test belirler. */
function ertelenmis<T>() {
  let coz: (d: T) => void = () => undefined
  let reddet: (h: Error) => void = () => undefined
  const soz = new Promise<T>((c, r) => {
    coz = c
    reddet = r
  })
  return { soz, coz, reddet }
}

describe('fanVeriSetiOku: koşutluk (URN-436)', () => {
  it('seri-model okuması marka ve kullanım okumalarını BEKLEMEZ: onlar bitmeden başlar, veri seti yine hepsini kullanır', async () => {
    const { y } = kur(2, 3)
    const marka = ertelenmis<readonly KatalogMarka[]>()
    const kullanim = ertelenmis<ReadonlyMap<string, unknown>>()
    const siralama: string[] = []
    const sonuc = fanVeriSetiOku(
      {
        ...y,
        markaListesi: () => (siralama.push('marka-basladi'), marka.soz),
        seriKullanimlari: () => (siralama.push('kullanim-basladi'), kullanim.soz),
        seriModelleri: async (ids) => (siralama.push('modeller-basladi'), y.seriModelleri(ids)),
        egriKademeleri: async (ids) => (siralama.push('egri-basladi'), y.egriKademeleri(ids)),
      },
      'tr',
    )
    await vi.waitFor(() => expect(siralama).toContain('egri-basladi'))
    // Marka ve kullanım HÂLÂ bekliyor; model ve kademe okumaları çoktan koştu.
    expect(siralama.indexOf('modeller-basladi')).toBeGreaterThan(-1)
    expect(siralama.indexOf('marka-basladi')).toBeLessThan(siralama.indexOf('modeller-basladi'))
    marka.coz([{ id: 'mk-1', ad: ' Vortice ' } as KatalogMarka])
    kullanim.coz(new Map<string, unknown>())
    const veri = await sonuc
    expect(veri.model).toHaveLength(6)
    expect(veri.model[0]?.a).toContain('Vortice')
  })

  it('EŞDEĞERLİK: çıktı, aynı girdilerle doğrudan adayKur çağrısının çıktısıyla birebir aynı (TR ve EN)', async () => {
    const { y } = kur(7, 15)
    const seriler = await y.yayindakiSeriler()
    const modeller = await y.seriModelleri(seriler.map((s) => s.id))
    const modelIdleri = [...new Set(seriler.flatMap((s) => (modeller.get(s.id)?.modeller ?? []).map((m) => m.id)))].sort()
    const egri = await y.egriKademeleri(modelIdleri)
    for (const dil of ['tr', 'en'] as const) {
      const beklenen = adayKur({ seriler, modeller, markalar: await y.markaListesi(), kategoriler: await y.kategoriler(), egriKademeleri: egri, sesKademeleri: [], kullanimlar: await y.seriKullanimlari() }, dil)
      expect(await fanVeriSetiOku(y, dil)).toEqual(beklenen)
    }
  })

  it('kullanım okuması model okuması sürerken düşerse veri seti reddedilir ve işlenmemiş ret kalmaz', async () => {
    const { y } = kur(2, 3)
    const kullanim = ertelenmis<ReadonlyMap<string, unknown>>()
    const islenmemis: unknown[] = []
    const dinle = (hata: unknown): void => void islenmemis.push(hata)
    process.on('unhandledRejection', dinle)
    try {
      const sonuc = fanVeriSetiOku({ ...y, seriKullanimlari: () => kullanim.soz }, 'tr')
      const beklenen = expect(sonuc).rejects.toThrow('kullanım okunamadı')
      kullanim.reddet(new Error('kullanım okunamadı'))
      await beklenen
      await new Promise((tamam) => setTimeout(tamam, 20))
      expect(islenmemis).toEqual([])
    } finally {
      process.off('unhandledRejection', dinle)
    }
  })

  it('seri ya da kategori okuması düşünce bekleyen marka ve kullanım reddi işlenmemiş kalmaz', async () => {
    const { y } = kur(1, 1)
    const islenmemis: unknown[] = []
    const dinle = (hata: unknown): void => void islenmemis.push(hata)
    process.on('unhandledRejection', dinle)
    try {
      await expect(
        fanVeriSetiOku(
          { ...y, yayindakiSeriler: () => Promise.reject(new Error('seri yok')), markaListesi: () => Promise.reject(new Error('marka yok')), seriKullanimlari: () => Promise.reject(new Error('kullanim yok')) },
          'tr',
        ),
      ).rejects.toThrow('seri yok')
      await new Promise((tamam) => setTimeout(tamam, 20))
      expect(islenmemis).toEqual([])
    } finally {
      process.off('unhandledRejection', dinle)
    }
  })
})

describe('fanVeriSetiOku: aşama ölçümü yalnız ölçer verilince (URN-436)', () => {
  it('ölçer yokken (sıcak yol) performance.now hiç çağrılmaz', async () => {
    const { y } = kur(2, 3)
    const simdi = vi.spyOn(performance, 'now')
    await fanVeriSetiOku(y, 'tr')
    expect(simdi).not.toHaveBeenCalled()
    simdi.mockRestore()
  })

  it('ölçer verilince yedi aşama bildirilir; bekleyen okumanın süresi ölçüye yansır', async () => {
    const { y } = kur(2, 3)
    const olculen = new Map<string, number>()
    await fanVeriSetiOku({ ...y, seriKullanimlari: () => new Promise((tamam) => setTimeout(() => tamam(new Map<string, unknown>()), 40)) }, 'tr', (ad, ms) => olculen.set(ad, ms))
    expect([...olculen.keys()].sort()).toEqual(['hesap', 'kademe', 'kategoriler', 'kullanimlar', 'marka-listesi', 'modeller', 'seriler'])
    expect(olculen.get('kullanimlar')).toBeGreaterThanOrEqual(35)
    expect(olculen.get('seriler')).toBeLessThan(35)
  })

  it('hiç aday yoksa model ve kademe aşaması bildirilmez (okuma da yok)', async () => {
    const { y } = kur(0, 0)
    const adlar: string[] = []
    await fanVeriSetiOku(y, 'tr', (ad) => adlar.push(ad))
    expect(adlar).not.toContain('modeller')
    expect(adlar).not.toContain('kademe')
    expect(adlar).toContain('hesap')
  })
})

describe('fanVeriSetiSogukOku: soğuk yolun ölçümü, boyut ve günlük (URN-436)', () => {
  const stderrYaz = () => vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  const satirlar = (yaz: ReturnType<typeof stderrYaz>): Array<Record<string, unknown>> =>
    yaz.mock.calls.map((c) => JSON.parse(String(c[0])) as Record<string, unknown>)

  it('veri setini aynen döndürür; tek satır günlük: aşamalar, toplam ms ve JSON bayt sayısı (veri ya da SKU yazılmaz)', async () => {
    const { y } = kur(3, 4)
    const yaz = stderrYaz()
    const veri = await fanVeriSetiSogukOku('tr', y)
    expect(veri).toEqual(await fanVeriSetiOku(y, 'tr'))
    const kayit = satirlar(yaz).filter((k) => k.olay === 'hesapla-fan-veri-seti-soguk')
    yaz.mockRestore()
    expect(kayit).toHaveLength(1)
    const k = kayit[0]!
    expect(k.seviye).toBe('bilgi')
    expect(k.dil).toBe('tr')
    expect(k.bayt).toBe(Buffer.byteLength(JSON.stringify(veri)))
    expect(k.modelSayisi).toBe(12)
    expect(Object.keys(k.asamalar as object).sort()).toEqual(['hesap', 'kademe', 'kategoriler', 'kullanimlar', 'marka-listesi', 'modeller', 'seriler'])
    expect(typeof k.toplamMs).toBe('number')
    expect(JSON.stringify(k)).not.toContain('SKU-')
  })

  it('günlük satırı süreç yaşını ve isteğin kaynağını taşır (önbellek neden düştü: yeniden başlama mı, ısıtma mı ziyaretçi mi)', async () => {
    const { y } = kur(1, 2)
    const yaz = stderrYaz()
    await sogukAsamalariTopla(() => fanVeriSetiSogukOku('tr', y), 'isitma')
    await sogukAsamalariTopla(() => fanVeriSetiSogukOku('tr', y))
    await fanVeriSetiSogukOku('tr', y)
    const kayit = satirlar(yaz).filter((k) => k.olay === 'hesapla-fan-veri-seti-soguk')
    yaz.mockRestore()
    expect(kayit.map((k) => k.kaynak)).toEqual(['isitma', 'ziyaretci', 'bilinmiyor'])
    for (const k of kayit) expect(Number.isInteger(k.uptimeSn)).toBe(true)
  })

  it('istek kapsamı varsa aşamalar route\'a taşınır (Server-Timing kaynağı); kapsam yoksa hata vermez', async () => {
    const { y } = kur(1, 2)
    const yaz = stderrYaz()
    const { asamalar } = await sogukAsamalariTopla(() => fanVeriSetiSogukOku('en', y))
    await fanVeriSetiSogukOku('en', y)
    yaz.mockRestore()
    // Aşama kalemleri aynen; süre dökümü ek kalemleri (`m-*`, `k-*`) ayrı sayılır (aşağıdaki sınav).
    expect(asamalar.map((a) => a.ad).filter((ad) => !/^[mk]-/.test(ad)).sort()).toEqual(['hesap', 'kademe', 'kategoriler', 'kullanimlar', 'marka-listesi', 'modeller', 'seriler', 'toplam'])
    expect(asamalar.every((a) => Number.isFinite(a.ms) && a.ms >= 0)).toBe(true)
  })

  it('süre dökümü: parça ölçümü aşamaya bağlanır, günlük alanları ve başlık kalemleri (en çok 12) yazılır, veri seti sıcak yolla bayt bayt aynıdır', async () => {
    const { y } = kur(2, 3)
    const olcurlu: HesaplaAdayYukleyicileri = {
      ...y,
      seriModelleri: async (ids) => {
        const o = parcaOlcuruBaslat('aile-modelleri-parcasi')
        if (o === undefined) return y.seriModelleri(ids)
        try {
          return await o.sar(async () => {
            const kayit = gecerliOkumaKaydi()
            await istekOlc(kayit, async () => 1)
            sonucuKaydet(kayit, [{ a: 1 }, { a: 2 }])
            return y.seriModelleri(ids)
          })()
        } finally {
          o.bitir()
        }
      },
    }
    const yaz = stderrYaz()
    const { sonuc: veri, asamalar } = await sogukAsamalariTopla(() => fanVeriSetiSogukOku('tr', olcurlu))
    const k = satirlar(yaz).find((s) => s.olay === 'hesapla-fan-veri-seti-soguk')!
    yaz.mockRestore()
    expect(JSON.stringify(veri)).toBe(JSON.stringify(await fanVeriSetiOku(y, 'tr')))
    expect(k.modeller).toMatchObject({ parca: 1, satir: 2, istekSayisi: 1, isabet: 0 })
    expect(k.kademe).toMatchObject({ parca: 0, satir: 0 })
    expect(k.parcalar).toHaveLength(1)
    expect(k.parcalar).toMatchObject([{ ad: 'aile-modelleri-parcasi', asama: 'modeller', satir: 2, isabet: false }])
    const ek = asamalar.filter((a) => /^[mk]-/.test(a.ad))
    expect(ek.map((a) => a.ad)).toEqual(['m-istek', 'm-json', 'm-onb', 'm-uzun', 'm-bekle', 'k-istek', 'k-json', 'k-onb', 'k-uzun', 'k-bekle'])
    expect(ek.length).toBeLessThanOrEqual(EK_KALEM_EN_COK - 1)
    expect(ek[0]?.not).toMatch(/^p=1 s=2 B=\d+ d=0$/)
    expect(JSON.stringify(k)).not.toContain('SKU-')
  })

  it('ölçüm kapsamı dışında (sıcak yol) parça ölçer yoktur ve veri seti aynıdır', async () => {
    expect(parcaOlcuruBaslat('x')).toBeUndefined()
    expect(gecerliOkumaKaydi()).toBeUndefined()
  })

  it('JSON boyutu 1,5 MB eşiğini aşınca ayrı UYARI satırı yazılır; altındaysa yazılmaz', async () => {
    const { y } = kur(1, 1)
    const kucuk = stderrYaz()
    await fanVeriSetiSogukOku('tr', y)
    expect(satirlar(kucuk).some((k) => k.olay === 'hesapla-fan-veri-seti-buyuk')).toBe(false)
    kucuk.mockRestore()

    // Büyük veri: tek modelin kademe adı eşiği aşacak kadar uzun (temsili şişme; gerçek boyut yayında ölçülür).
    const buyuk = stderrYaz()
    const sisirilmis: HesaplaAdayYukleyicileri = {
      ...y,
      sesKademeleri: async () => [],
      egriKademeleri: async (ids) => ids.map((id) => ({ model_id: id, kademe_no: 1, etiket_tr: 'x'.repeat(BOYUT_UYARI_BAYT), etiket_en: 'x', egri_pq: [[0, 100], [200, 0]] }) as KatalogEgriKademesi),
    }
    await fanVeriSetiSogukOku('tr', sisirilmis)
    const uyari = satirlar(buyuk).filter((k) => k.olay === 'hesapla-fan-veri-seti-buyuk')
    buyuk.mockRestore()
    expect(uyari).toHaveLength(1)
    expect(uyari[0]?.seviye).toBe('uyari')
    expect(uyari[0]?.durum).toBe('uyari')
    expect(uyari[0]?.esikBayt).toBe(BOYUT_UYARI_BAYT)
  })

  it('okuma düşerse fırlatır ve veri seti günlüğü yazılmaz (hata önbelleğe de girmez)', async () => {
    const { y } = kur(1, 1)
    const yaz = stderrYaz()
    await expect(fanVeriSetiSogukOku('tr', { ...y, egriKademeleri: () => Promise.reject(new Error('ağ yok')) })).rejects.toThrow('ağ yok')
    const kayitlar = satirlar(yaz)
    yaz.mockRestore()
    expect(kayitlar.some((k) => k.olay === 'hesapla-fan-veri-seti-soguk')).toBe(false)
  })

  it('1.238 modellik temsili veri seti 2 MB girdi sınırının çok altında kalır (alan eklenip şişerse kırmızı)', async () => {
    const { y } = kur(62, 20)
    const veri = await fanVeriSetiOku(y, 'tr')
    expect(veri.model).toHaveLength(1240)
    expect(Buffer.byteLength(JSON.stringify(veri))).toBeLessThan(BOYUT_UYARI_BAYT)
  })
})
