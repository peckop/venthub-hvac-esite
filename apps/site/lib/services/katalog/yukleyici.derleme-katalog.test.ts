// @vitest-environment node
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// test-destek, `next/cache`i içe alan './yukleyici'den ÖNCE gelir (AsyncLocalStorage kurulumu, test-destek.ts başı).
import { sahteNextOnbellegi, sahteVeritabani, type SatirVerisi, type SahteVeritabani } from './test-destek'

/**
 * ALT-426 (Dilim A): derleme aşamasında (`NEXT_PHASE = phase-production-build`) kategori, seri, üst aile ve model satırı okumaları sayfa ve model sayısıyla artmaz.
 * Kabul: N seri ve M model için `katalog_aile` / `katalog_model` / `katalog_kategori` / `katalog_ust_aile` istek sayısı N ve M'den BAĞIMSIZDIR (yalnız tablonun sayfa
 * sayısı kadar); sonuç çalışma anı yoluyla AYNI; önbellek anahtarı ve etiketleri aynı; çalışma anı (derleme dışı) davranışı değişmez.
 */
const { bellekleyici, okumaIstemcisi } = vi.hoisted(() => {
  const depolar: Array<Array<{ args: unknown[]; sonuc: unknown }>> = []
  return {
    bellekleyici: {
      cache: <A extends unknown[], R>(islev: (...args: A) => R) => {
        const depo: Array<{ args: unknown[]; sonuc: unknown }> = []
        depolar.push(depo)
        return (...args: A): R => {
          const isabet = depo.find((g) => g.args.length === args.length && g.args.every((a, i) => Object.is(a, args[i])))
          if (isabet !== undefined) return isabet.sonuc as R
          const sonuc = islev(...args)
          depo.push({ args, sonuc })
          return sonuc
        }
      },
      temizle: () => {
        for (const depo of depolar) depo.length = 0
      },
    },
    okumaIstemcisi: vi.fn(),
  }
})

vi.mock('react', async (asil) => ({ ...(await asil<typeof import('react')>()), cache: bellekleyici.cache }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: vi.fn() }))
vi.mock('@/lib/supabase/okuma', () => ({ supabaseOkumaIstemcisi: okumaIstemcisi }))

import * as yukleyici from './yukleyici'

const ORTAK = { tenant_id: 'kiraci-1', kaynak: 'ic-kaynak', durum: 'yayinda', created_at: 'x', updated_at: 'x' }
const kategori = (i: number): SatirVerisi => ({
  id: `kat-${i}`, ust_id: null, kademe: 1, kod: `kat-${i}`, baslik: false, slug_tr: `kategori-${i}`, slug_en: `category-${i}`, ad_tr: `K${i}`, ad_en: `C${i}`, kisa_ad_tr: null, kisa_ad_en: null,
  ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: null, sira: i, ...ORTAK,
})
const ustAile = (i: number): SatirVerisi => ({ id: `ust-${i}`, marka_id: 'm', kod: `ust-${i}`, ad: `U${i}`, slug_tr: `ust-tr-${i}`, slug_en: `ust-en-${i}`, sira: i, icerik: null, ...ORTAK })
const aile = (i: number, kategoriSayisi: number, ustSayisi: number): SatirVerisi => ({
  id: `ail-${i}`, marka_id: 'm', kategori_id: `kat-${i % kategoriSayisi}`, ust_aile_id: `ust-${i % ustSayisi}`, kod: `ail-${String(i).padStart(4, '0')}`, seri_kodu: null, ad_tr: `A${i}`, ad_en: `B${i}`,
  kisa_ad_tr: null, kisa_ad_en: null, slug_tr: `seri-${i}`, slug_en: `range-${i}`, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, olcu_cizimi: null, seri_kaydi: null, sira: i, tur_sira: 0, ...ORTAK,
})
const model = (i: number, aileNo: number): SatirVerisi => ({
  id: `mod-${i}`, aile_id: `ail-${aileNo}`, sku: `SKU-${String(i).padStart(5, '0')}`, model_kodu: null, ad_tr: 'M', ad_en: 'M', kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: `m-${i}`, slug_en: `m-${i}`,
  teknik: { n: i }, teklif_modu: false, ekstra: null, kontrol: null, hiz_profili: null, isi_egrisi: null, ...ORTAK,
})

const KATEGORI_SAYISI = 6
const UST_SAYISI = 4

/** N seri, her seride M model: katalog_aile N satır, katalog_model N*M satır. */
function katalog(seriSayisi: number, seriBasinaModel: number): Record<string, SatirVerisi[]> {
  return {
    katalog_kategori: Array.from({ length: KATEGORI_SAYISI }, (_, i) => kategori(i)),
    katalog_ust_aile: Array.from({ length: UST_SAYISI }, (_, i) => ustAile(i)),
    katalog_aile: Array.from({ length: seriSayisi }, (_, i) => aile(i, KATEGORI_SAYISI, UST_SAYISI)),
    katalog_model: Array.from({ length: seriSayisi * seriBasinaModel }, (_, i) => model(i, Math.floor(i / seriBasinaModel))),
  }
}

const kalici = sahteNextOnbellegi()
afterAll(() => kalici.sok())

let sahte: SahteVeritabani

function kur(tablolar: Record<string, SatirVerisi[]>): void {
  sahte = sahteVeritabani({ tablolar })
  okumaIstemcisi.mockImplementation(() => sahte.istemci)
}

function temizle(): void {
  bellekleyici.temizle()
  kalici.temizle()
  yukleyici.derlemeBelleginiSifirla()
}

beforeEach(() => {
  temizle()
  okumaIstemcisi.mockReset()
})
afterEach(() => vi.unstubAllEnvs())

const sayac = (tablo: string): number => sahte.istekler.filter((t) => t === tablo).length

/** Bir sayfa derlemesinin çağırdığı tek satır yükleyicileri: her seri için iki dilde seri, model listesi, kategori, üst aile ve SKU listesi. */
async function butunSayfalariUret(seriSayisi: number, seriBasinaModel: number): Promise<void> {
  for (let k = 0; k < KATEGORI_SAYISI; k += 1) {
    for (const dil of ['tr', 'en'] as const) await yukleyici.kategoriYukle(dil === 'tr' ? `kategori-${k}` : `category-${k}`, dil)
    await yukleyici.kategoriSerileriYukle(`kat-${k}`)
  }
  for (let u = 0; u < UST_SAYISI; u += 1) {
    for (const dil of ['tr', 'en'] as const) await yukleyici.ustAileYukle(dil === 'tr' ? `ust-tr-${u}` : `ust-en-${u}`, dil)
    await yukleyici.ustAileKimlikleYukle(`ust-${u}`)
    await yukleyici.ustAileSerileriYukle(`ust-${u}`)
  }
  for (let i = 0; i < seriSayisi; i += 1) {
    for (const dil of ['tr', 'en'] as const) await yukleyici.aileYukle(dil === 'tr' ? `seri-${i}` : `range-${i}`, dil)
    await yukleyici.aileModelleriYukle(`ail-${i}`)
    await yukleyici.yayindakiSkularYukle(Array.from({ length: seriBasinaModel }, (_, m) => `SKU-${String(i * seriBasinaModel + m).padStart(5, '0')}`))
  }
}

const TABLOLAR = ['katalog_aile', 'katalog_model', 'katalog_kategori', 'katalog_ust_aile'] as const

describe('derleme katalog anlık görüntüsü (ALT-426)', () => {
  it('istek sayısı N ve M\'den BAĞIMSIZDIR: 20 seri x 3 model ile 80 seri x 8 model aynı tablo başına istek sayısını verir (yalnız model sayfa sayısı artar)', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    kur(katalog(20, 3))
    await butunSayfalariUret(20, 3)
    const kucuk = Object.fromEntries(TABLOLAR.map((t) => [t, sayac(t)]))
    expect(kucuk).toEqual({ katalog_aile: 2, katalog_model: 1, katalog_kategori: 1, katalog_ust_aile: 1 })

    temizle()
    kur(katalog(80, 8))
    await butunSayfalariUret(80, 8)
    const buyuk = Object.fromEntries(TABLOLAR.map((t) => [t, sayac(t)]))
    // 80 x 8 = 640 model satırı: 500'lük iki sayfa; seri (80), kategori ve üst aile tek sayfa. Seri ve model sayısı 4 ve 2,7 kat arttı, aile / kategori / üst aile isteği DEĞİŞMEDİ. Seri tablosu İKİ okumadır (ALT-460): liste anlık görüntüsü ve ağır alanlar (olcu_cizimi, seri_kaydi), ikisi de süreç başına bir kez.
    expect(buyuk).toEqual({ katalog_aile: 2, katalog_model: 2, katalog_kategori: 1, katalog_ust_aile: 1 })
    // Hiçbir sorgu tek satır süzgeci (slug / kimlik eşitliği) taşımaz: hepsi tam tablo sayfası.
    expect(sahte.cagrilar.filter((c) => c.suzgecler.some((s) => s.kolon !== 'durum'))).toEqual([])
  })

  it('menü okumaları (kategori ağacı, kategori model sayıları) bu dilimde DEĞİŞMEZ: derlemede de eski doğrudan sorgu, anlık görüntüye girmez', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    kur(katalog(12, 2))
    await yukleyici.kategoriAgaciYukle()
    await yukleyici.menuKategoriAgaciYukle()
    await yukleyici.kategoriModelSayilariYukle()
    // Ağaç: iki ayrı önbellek girdisi, her biri kendi tek sorgusu (aralıksız); sayımlar: gömülü model kimlikli, kendi sayfalı sorgusu. Model tablosuna ayrıca dokunulmaz.
    expect(sahte.istekler).toEqual(['katalog_kategori', 'katalog_kategori', 'katalog_aile'])
    expect(sahte.cagrilar.map((c) => c.aralik)).toEqual([undefined, undefined, { bas: 0, son: 499 }])
    expect(sahte.cagrilar[2]?.gomulu).toEqual(['katalog_model'])
  })

  it('model sayfası yükleyicileri (SKU ve adresle) de sayfalı tek okumadır; SKU sayısından bağımsızdır', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    kur(katalog(30, 4))
    for (let i = 0; i < 120; i += 1) {
      const sku = `SKU-${String(i).padStart(5, '0')}`
      expect((await yukleyici.modelYukle(sku))?.id).toBe(`mod-${i}`)
      expect((await yukleyici.modelAdresiyleYukle(`m-${i}-p-${sku.toLowerCase()}`, 'tr'))?.id).toBe(`mod-${i}`)
    }
    expect(sayac('katalog_model')).toBe(1)
    expect(sayac('katalog_aile')).toBe(0)
  })

  it('sonuç çalışma anı yoluyla BİREBİR aynıdır (aynı veri, iki yol): seri, kategori, üst aile, model listesi, SKU listesi, ağaç, sayımlar', async () => {
    const veri = katalog(25, 3)
    const oku = async () => ({
      agac: await yukleyici.kategoriAgaciYukle(),
      menuAgac: await yukleyici.menuKategoriAgaciYukle(),
      sayimlar: await yukleyici.kategoriModelSayilariYukle(),
      kategori: await yukleyici.kategoriYukle('category-2', 'en'),
      kategoriSerileri: await yukleyici.kategoriSerileriYukle('kat-3'),
      ustAile: await yukleyici.ustAileYukle('ust-tr-1', 'tr'),
      ustAileKimlik: await yukleyici.ustAileKimlikleYukle('ust-2'),
      ustAileSerileri: await yukleyici.ustAileSerileriYukle('ust-1'),
      aile: await yukleyici.aileYukle('range-7', 'en'),
      aileModelleri: await yukleyici.aileModelleriYukle('ail-7'),
      skular: await yukleyici.yayindakiSkularYukle(['SKU-00003', 'SKU-00010', 'YOK']),
      model: await yukleyici.modelYukle('SKU-00005'),
      modelAdresi: await yukleyici.modelAdresiyleYukle('m-5-p-sku-00005', 'tr'),
    })
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    kur(veri)
    const derlemeSonucu = await oku()
    vi.unstubAllEnvs()
    temizle()
    kur(veri)
    const calismaSonucu = await oku()
    expect(derlemeSonucu).toEqual(calismaSonucu)
    expect(derlemeSonucu.aileModelleri).toHaveLength(3)
  })

  it('önbellek anahtarı ve etiketleri iki yolda aynıdır (anlık görüntü yalnız `oku` içindedir)', async () => {
    const veri = katalog(10, 2)
    const kayit = async () => {
      await butunSayfalariUret(10, 2)
      return kalici.yazimlar.map((y) => ({ ham: y.ham.replace(/^.*?(vh-katalog)/s, '$1'), etiketler: [...y.etiketler].sort(), revalidate: y.revalidate })).sort((a, b) => (a.ham < b.ham ? -1 : 1))
    }
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    kur(veri)
    const derlemede = await kayit()
    vi.unstubAllEnvs()
    temizle()
    kur(veri)
    const calismada = await kayit()
    expect(derlemede.length).toBeGreaterThan(30)
    expect(derlemede).toEqual(calismada)
  })

  it('derleme DIŞINDA (çalışma anı) eski davranış: her tek satır okuma kendi süzgeçli sorgusudur, anlık görüntü yok', async () => {
    kur(katalog(10, 2))
    await yukleyici.aileYukle('seri-1', 'tr')
    await yukleyici.aileYukle('seri-2', 'tr')
    await yukleyici.aileModelleriYukle('ail-1')
    await yukleyici.kategoriYukle('kategori-1', 'tr')
    await yukleyici.ustAileYukle('ust-tr-1', 'tr')
    expect(sahte.istekler).toEqual(['katalog_aile', 'katalog_aile', 'katalog_model', 'katalog_kategori', 'katalog_ust_aile'])
    expect(sahte.cagrilar.every((c) => c.aralik === undefined && c.suzgecler.some((s) => s.kolon !== 'durum'))).toBe(true)
  })

  it('okuma hatası yutulmaz, yarım anlık görüntü saklanmaz: hata yükselir, düzelince sonraki çağrı yeniden okur', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    sahte = sahteVeritabani({ tablolar: katalog(5, 2), hatalar: { katalog_aile: { message: 'timeout', code: '57014' } } })
    okumaIstemcisi.mockImplementation(() => sahte.istemci)
    await expect(yukleyici.aileYukle('seri-1', 'tr')).rejects.toThrow()
    temizle()
    kur(katalog(5, 2))
    expect((await yukleyici.aileYukle('seri-1', 'tr'))?.id).toBe('ail-1')
  })
})
