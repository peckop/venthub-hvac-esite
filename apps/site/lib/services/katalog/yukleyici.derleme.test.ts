// @vitest-environment node
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// test-destek, `next/cache`i içe alan './yukleyici'den ÖNCE gelir (AsyncLocalStorage kurulumu, test-destek.ts başı).
import { sahteNextOnbellegi, sahteVeritabani, type SatirVerisi, type SahteVeritabani } from './test-destek'

/**
 * ALT-361: derleme aşamasında (`NEXT_PHASE = phase-production-build`) model galerisi ve hız kademeleri model başına ayrı okunmaz; her biri
 * TEK sayfalı okumayla bir kez alınır ve bellekten dağıtılır. Kabul: N model için istek sayısı sabit kalır (modelle artmaz); sayfa sınırı
 * 1000 satırın üstünde veri kaybı yok; okuma hatası yutulmaz ve yarım harita saklanmaz; çalışma anı (derleme dışı) davranışı değişmez.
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

const ICLER = { tenant_id: 'kiraci-1', durum: 'yayinda', kaynak: 'ic-kaynak', created_at: 'x', updated_at: 'x' }
const gorsel = (n: number, modelNo: number, sira: number): SatirVerisi => ({
  id: `g-${String(n).padStart(5, '0')}`, model_id: `mo-${modelNo}`, yol: `https://medya.venthub.com.tr/${n}.jpg`, foto_turu: 'model', sira, alt_tr: null, alt_en: null, ...ICLER,
})
const kademe = (modelNo: number, no: number): SatirVerisi => ({
  id: `kd-${modelNo}-${no}`, model_id: `mo-${modelNo}`, kademe_no: no, etiket_tr: null, etiket_en: null, guc_w: 10 * no, akim_a: null, devir_dk: null, debi_m3h: 100 * no,
  basinc_pa: null, ses_lp_dba: null, ses_lp_mesafe_m: null, egri_pq: null, egri_pw: null, ses_lw: null, ses_lp: null, basinc_turu: 'statik', kalite: 'B', ...ICLER,
})

const kalici = sahteNextOnbellegi()
afterAll(() => kalici.sok())

let sahte: SahteVeritabani

function kur(gorseller: SatirVerisi[], kademeler: SatirVerisi[], hatalar: Record<string, { message: string; code: string }> = {}): void {
  sahte = sahteVeritabani({ tablolar: { katalog_model_gorsel: gorseller, katalog_model_kademe: kademeler }, hatalar })
  okumaIstemcisi.mockImplementation(() => sahte.istemci)
}

beforeEach(() => {
  bellekleyici.temizle()
  kalici.temizle()
  yukleyici.derlemeBelleginiSifirla()
  okumaIstemcisi.mockReset()
})
afterEach(() => vi.unstubAllEnvs())

describe('derleme toplu okuması (ALT-361)', () => {
  it('N model için istek sayısı sabit kalır: 40 modelin galerisi ve kademesi iki okumadır (model başına istek yok)', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    const gorseller = Array.from({ length: 40 }, (_, i) => gorsel(i, i, 1))
    const kademeler = Array.from({ length: 40 }, (_, i) => kademe(i, 1))
    kur(gorseller, kademeler)
    for (let i = 0; i < 40; i += 1) {
      expect((await yukleyici.modelGorselleriYukle(`mo-${i}`)).map((g) => g.id)).toEqual([`g-${String(i).padStart(5, '0')}`])
      expect((await yukleyici.modelKademeleriYukle(`mo-${i}`)).map((k) => k.kademe_no)).toEqual([1])
    }
    expect(sahte.istekler.filter((t) => t === 'katalog_model_gorsel')).toHaveLength(1)
    expect(sahte.istekler.filter((t) => t === 'katalog_model_kademe')).toHaveLength(1)
    // Model sayısı iki katına çıkınca istek sayısı artmaz.
    bellekleyici.temizle()
    kalici.temizle()
    yukleyici.derlemeBelleginiSifirla()
    kur(
      Array.from({ length: 80 }, (_, i) => gorsel(i, i, 1)),
      Array.from({ length: 80 }, (_, i) => kademe(i, 1)),
    )
    for (let i = 0; i < 80; i += 1) {
      await yukleyici.modelGorselleriYukle(`mo-${i}`)
      await yukleyici.modelKademeleriYukle(`mo-${i}`)
    }
    expect(sahte.istekler).toEqual(['katalog_model_gorsel', 'katalog_model_kademe'])
  })

  it('sayfa sınırı: 1000 satırın üstünde veri kaybı yok (1250 galeri satırı, 3 sayfa); sıra (sira, id) korunur, galerisi olmayan model boş liste', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    const gorseller = Array.from({ length: 1250 }, (_, i) => gorsel(i, i % 5, 5 - (i % 3)))
    kur(gorseller, [])
    const toplam = (await Promise.all([0, 1, 2, 3, 4].map((m) => yukleyici.modelGorselleriYukle(`mo-${m}`)))).reduce((n, l) => n + l.length, 0)
    expect(toplam).toBe(1250)
    expect(sahte.istekler.filter((t) => t === 'katalog_model_gorsel')).toHaveLength(3)
    const ilk = await yukleyici.modelGorselleriYukle('mo-0')
    expect(ilk.map((g) => g.sira)).toEqual([...ilk.map((g) => g.sira)].sort((a, b) => a - b))
    expect(await yukleyici.modelGorselleriYukle('mo-yok')).toEqual([])
  })

  it('kademe sayfa sınırı: 1100 kademe satırı eksiksiz gelir ve her modelde kademe_no sırasıyla', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    const kademeler = Array.from({ length: 1100 }, (_, i) => kademe(Math.floor(i / 4), (i % 4) + 1)).reverse()
    kur([], kademeler)
    const model0 = await yukleyici.modelKademeleriYukle('mo-0')
    expect(model0.map((k) => k.kademe_no)).toEqual([1, 2, 3, 4])
    const son = await yukleyici.modelKademeleriYukle('mo-274')
    expect(son).toHaveLength(4)
    expect(sahte.istekler.filter((t) => t === 'katalog_model_kademe')).toHaveLength(6)
  })

  it('okuma hatası yutulmaz, yarım harita saklanmaz: hata yükselir, düzelince sonraki çağrı yeniden okur', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    kur([gorsel(1, 1, 1)], [], { katalog_model_gorsel: { message: 'timeout', code: '57014' } })
    await expect(yukleyici.modelGorselleriYukle('mo-1')).rejects.toThrow()
    bellekleyici.temizle()
    kalici.temizle()
    kur([gorsel(1, 1, 1)], [])
    expect((await yukleyici.modelGorselleriYukle('mo-1')).map((g) => g.id)).toEqual(['g-00001'])
  })

  it('derleme DIŞINDA (çalışma anı) eski davranış: model başına ayrı okuma, toplu okuma yok', async () => {
    kur([gorsel(1, 1, 1), gorsel(2, 2, 1)], [kademe(1, 1), kademe(2, 1)])
    await yukleyici.modelGorselleriYukle('mo-1')
    await yukleyici.modelGorselleriYukle('mo-2')
    await yukleyici.modelKademeleriYukle('mo-1')
    await yukleyici.modelKademeleriYukle('mo-2')
    expect(sahte.istekler).toEqual(['katalog_model_gorsel', 'katalog_model_gorsel', 'katalog_model_kademe', 'katalog_model_kademe'])
    expect(sahte.cagrilar.every((c) => c.suzgecler.some((s) => s.kolon === 'model_id'))).toBe(true)
  })
})

describe('derleme seri kademe okuması (ALT-364)', () => {
  const ozel = (modelNo: number, no: number, ek: Partial<SatirVerisi>): SatirVerisi => ({ ...kademe(modelNo, no), ...ek })
  const veri = (): SatirVerisi[] => [
    ozel(1, 2, { ses_lp_dba: 41, ses_lp_mesafe_m: 3, etiket_tr: 'orta', etiket_en: 'mid', egri_pq: [[0, 100]] }),
    ozel(1, 1, { ses_lp_dba: 35, ses_lp_mesafe_m: null, etiket_tr: 'düşük', etiket_en: 'low' }),
    ozel(1, 3, {}),
    ozel(2, 1, { ses_lp_dba: 50, ses_lp_mesafe_m: 1, egri_pq: [[0, 200]], etiket_tr: 'tek' }),
    ozel(3, 1, { ses_lp_dba: 60, egri_pq: [[0, 300]] }),
  ]
  const seri = ['mo-2', 'mo-1']

  it('derlemede ses ve eğri okuması ek istek atmaz: seri sayısından bağımsız TEK toplu kademe okuması; alan, süzgeç ve sıra çalışma anı sorgusuyla aynı', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    kur([], veri())
    const ses = await yukleyici.seriSesKademeleriYukle(seri, 'tr')
    const egri = await yukleyici.seriEgriKademeleriYukle(seri, 'tr')
    const ses2 = await yukleyici.seriSesKademeleriYukle(['mo-3'], 'tr')
    const egri2 = await yukleyici.seriEgriKademeleriYukle(['mo-3'], 'en')
    expect(sahte.istekler.filter((t) => t === 'katalog_model_kademe')).toHaveLength(1)
    const derlemeSonucu = { ses, egri, ses2, egri2 }

    // Aynı veri çalışma anı yolundan (derleme dışı) okununca sonuç BİREBİR aynıdır.
    vi.unstubAllEnvs()
    bellekleyici.temizle()
    kalici.temizle()
    yukleyici.derlemeBelleginiSifirla()
    kur([], veri())
    const calisma = {
      ses: await yukleyici.seriSesKademeleriYukle(seri, 'tr'),
      egri: await yukleyici.seriEgriKademeleriYukle(seri, 'tr'),
      ses2: await yukleyici.seriSesKademeleriYukle(['mo-3'], 'tr'),
      egri2: await yukleyici.seriEgriKademeleriYukle(['mo-3'], 'en'),
    }
    expect(derlemeSonucu).toEqual(calisma)
    // içerik: model_id sonra kademe_no sırası, yalnız Lp dolu / eğrisi dolu satırlar, yalnız istenen alanlar
    expect(ses.map((k) => [k.model_id, k.kademe_no])).toEqual([['mo-1', 1], ['mo-1', 2], ['mo-2', 1]])
    expect(Object.keys(ses[0] ?? {}).sort()).toEqual(['etiket_en', 'etiket_tr', 'kademe_no', 'model_id', 'ses_lp', 'ses_lp_dba', 'ses_lp_mesafe_m', 'ses_lp_olcut'])
    expect(egri.map((k) => [k.model_id, k.kademe_no])).toEqual([['mo-1', 2], ['mo-2', 1]])
    expect(Object.keys(egri[0] ?? {}).sort()).toEqual(['egri_pq', 'etiket_en', 'etiket_tr', 'kademe_no', 'model_id'])
  })

  it('derlemede boş kimlik listesi toplu okumayı bile tetiklemez; okuma hatası yutulmaz', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    kur([], veri(), { katalog_model_kademe: { message: 'timeout', code: '57014' } })
    expect(await yukleyici.seriSesKademeleriYukle([], 'tr')).toEqual([])
    expect(await yukleyici.seriEgriKademeleriYukle([], 'tr')).toEqual([])
    expect(sahte.istekler).toEqual([])
    await expect(yukleyici.seriSesKademeleriYukle(seri, 'tr')).rejects.toThrow()
  })

  it('derleme DIŞINDA seri okuması eski davranış: her çağrı kendi sorgusu (model_id süzgeçli), toplu harita yok', async () => {
    kur([], veri())
    await yukleyici.seriSesKademeleriYukle(seri, 'tr')
    await yukleyici.seriEgriKademeleriYukle(seri, 'tr')
    expect(sahte.istekler).toEqual(['katalog_model_kademe', 'katalog_model_kademe'])
    expect(sahte.cagrilar.every((c) => c.suzgecler.some((s) => s.kolon === 'model_id'))).toBe(true)
  })
})
