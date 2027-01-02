import { beforeEach, describe, expect, it, vi } from 'vitest'
import { secGirdisiOku } from '@/lib/hesaplayici/hesapla-sec'
import { hazirMi, hazirlikiSifirla } from './hazirlik'
import { hesaplaIsit, ISITMA_BASLIGI, ISITMA_SORGULARI, isitmaGerekli, sorguyuIsit, type IsitmaBagimliliklari } from './isitma'

const bagimlilik = (durumlar: Array<number | Error>): IsitmaBagimliliklari & { adresler: string[] } => {
  const adresler: string[] = []
  let i = 0
  return {
    adresler,
    getir: vi.fn(async (adres: string) => {
      adresler.push(adres)
      const d = durumlar[Math.min(i++, durumlar.length - 1)]!
      if (d instanceof Error) throw d
      return { status: d }
    }),
    bekle: vi.fn(async () => undefined),
  }
}

describe('hesapla ısıtması (URN-436)', () => {
  beforeEach(() => {
    hazirlikiSifirla()
  })

  it('ısıtma sorguları ucun kendi doğrulamasından geçer ve iki dili kapsar', () => {
    for (const s of ISITMA_SORGULARI) {
      const sp = new URL(`http://x${s}`).searchParams
      expect(secGirdisiOku(sp).tamam).toBe(true)
    }
    expect(ISITMA_SORGULARI.map((s) => /lang=(\w+)/.exec(s)?.[1])).toEqual(['tr', 'en'])
  })

  const uretici = (dil: 'tr' | 'en'): string[] => [`/api/hesapla-sec?lang=${dil}&q=1&p=1`, `/api/hesapla-sec?lang=${dil}&q=2&p=2`]

  it('zengin üretici verilince her dilin veri seti ve varsayılan SKU sorgusu önce koşar (tr, tr-varsayılan, en, en-varsayılan), kalan mekân sorguları sonra; verilmezse yalnız veri seti', async () => {
    const acik = bagimlilik([200])
    await hesaplaIsit('4321', acik, 0, uretici)
    const diller = acik.adresler.map((a) => /lang=(\w+)/.exec(a)?.[1])
    expect(diller).toEqual(['tr', 'tr', 'en', 'en', 'tr', 'en'])
    // varsayılan sorgu (üreticinin ilki, q=1) ikinci aşamadakinden (q=2) önce gider
    expect(acik.adresler.filter((a) => a.includes('q=1&p=1'))).toHaveLength(2)
    expect(acik.adresler.slice(-2).every((a) => a.includes('q=2&p=2'))).toBe(true)
    const kapali = bagimlilik([200])
    await hesaplaIsit('4321', kapali, 0)
    expect(kapali.adresler).toHaveLength(ISITMA_SORGULARI.length)
  })

  it('bir zengin sorgu düşerse ötekiler yine koşar', async () => {
    const b = bagimlilik([200, 503, 503, 503, 503, 503, 503, 200])
    await expect(hesaplaIsit('4321', b, 0, uretici)).resolves.toBeUndefined()
    expect(b.adresler.length).toBeGreaterThan(ISITMA_SORGULARI.length + 1)
  })

  it('hazır bayrağı: veri setleri + varsayılan sorgular bitince kalkar, kalan mekân sorgularını BEKLEMEZ (ALT-494)', async () => {
    const gorulen: boolean[] = []
    const b = bagimlilik([200])
    const getir = b.getir
    b.getir = vi.fn(async (adres, ayar) => {
      gorulen.push(hazirMi(true, 1))
      return getir(adres, ayar)
    })
    await hesaplaIsit('4321', b, 0, uretici)
    // 6 istek: tr, tr-varsayılan, en, en-varsayılan (bayrak kapalı), sonra tr-kalan, en-kalan (bayrak açık)
    expect(gorulen).toEqual([false, false, false, false, true, true])
  })

  it('ısıtma tümüyle düşse de (veritabanı kapalı, tüm denemeler 503) bayrak kalkar ve hata fırlatılmaz', async () => {
    expect(hazirMi(true, 1)).toBe(false)
    await expect(hesaplaIsit('4321', bagimlilik([503]), 0)).resolves.toBeUndefined()
    expect(hazirMi(true, 1)).toBe(true)
  })

  it('ısıtma sırasında beklenmedik hata olsa da bayrak kalkar', async () => {
    const bozuk: IsitmaBagimliliklari = { getir: async () => ({ status: 200 }), bekle: async () => { throw new Error('zamanlayıcı') } }
    await hesaplaIsit('3000', bozuk)
    expect(hazirMi(true, 1)).toBe(true)
  })

  it('ısıtma isteği başlıkla işaretlenir (günlükte kaynak: isitma)', async () => {
    const b = bagimlilik([200])
    await sorguyuIsit('http://127.0.0.1:3000', '/api/x', b)
    expect(b.getir).toHaveBeenCalledWith('http://127.0.0.1:3000/api/x', expect.objectContaining({ headers: { [ISITMA_BASLIGI]: '1' } }))
  })

  it('sunucu henüz dinlemiyorsa bağlantı hatasında yeniden dener, sonra ısınır', async () => {
    const b = bagimlilik([new Error('ECONNREFUSED'), new Error('ECONNREFUSED'), 200])
    expect(await sorguyuIsit('http://127.0.0.1:3000', '/api/x', b)).toBe(true)
    expect(b.getir).toHaveBeenCalledTimes(3)
  })

  it('400 de ısınma sayılır (yükleyici seçimden önce koşar); 429 ve 503 yeniden denenir', async () => {
    expect(await sorguyuIsit('http://k', '/x', bagimlilik([400]))).toBe(true)
    const b = bagimlilik([429, 503, 200])
    expect(await sorguyuIsit('http://k', '/x', b)).toBe(true)
    expect(b.getir).toHaveBeenCalledTimes(3)
  })

  it('hiç ısınmazsa deneme sayısı sınırlıdır ve false döner (sonsuz döngü yok)', async () => {
    const b = bagimlilik([503])
    expect(await sorguyuIsit('http://k', '/x', b)).toBe(false)
    expect(b.getir).toHaveBeenCalledTimes(6)
  })

  it('hesaplaIsit yalnız yerel adrese, her dil için sırayla gider ve hata fırlatmaz', async () => {
    const b = bagimlilik([200])
    await expect(hesaplaIsit('4321', b)).resolves.toBeUndefined()
    expect(b.adresler).toHaveLength(2)
    expect(b.adresler.every((a) => a.startsWith('http://127.0.0.1:4321/api/hesapla-sec?'))).toBe(true)
    const bozuk: IsitmaBagimliliklari = { getir: async () => ({ status: 200 }), bekle: async () => { throw new Error('zamanlayıcı') } }
    await expect(hesaplaIsit('3000', bozuk)).resolves.toBeUndefined()
  })

  it('her dil için günlük satırı {sorgu, tamam} ile birlikte ms ve uptimeSn (tamsayı) taşır', async () => {
    const yazilan: string[] = []
    const yaz = vi.spyOn(process.stderr, 'write').mockImplementation((parca: string | Uint8Array) => {
      yazilan.push(String(parca))
      return true
    })
    try {
      await hesaplaIsit('4321', bagimlilik([200]), 0)
    } finally {
      yaz.mockRestore()
    }
    const satirlar = yazilan.map((s) => JSON.parse(s) as Record<string, unknown>).filter((s) => s.olay === 'hesapla-isitma')
    expect(satirlar.map((s) => s.sorgu)).toEqual(['/api/hesapla-sec?lang=tr', '/api/hesapla-sec?lang=en'])
    for (const s of satirlar) {
      expect(s.tamam).toBe(true)
      expect(Number.isInteger(s.ms) && (s.ms as number) >= 0).toBe(true)
      expect(Number.isInteger(s.uptimeSn) && (s.uptimeSn as number) >= 0).toBe(true)
    }
  })

  it('yalnız üretim sunucusunda koşar: derleme, geliştirme ve kapatma anahtarı dışarıda', () => {
    expect(isitmaGerekli({ NODE_ENV: 'production' })).toBe(true)
    expect(isitmaGerekli({ NODE_ENV: 'production', NEXT_PHASE: 'phase-production-build' })).toBe(false)
    expect(isitmaGerekli({ NODE_ENV: 'development' })).toBe(false)
    expect(isitmaGerekli({ NODE_ENV: 'production', VENTHUB_ISITMA: '0' })).toBe(false)
  })
})
