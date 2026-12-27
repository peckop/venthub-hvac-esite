// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { gotrueHatasi, KOK, KULLANICI, oturumYaniti, sahteAgKur } from '@/lib/yetki/test-destegi/auth-uclari'
import { ANON } from '@/lib/yetki/test-destegi/auth-uclari'
import { SUPABASE_URL } from '@/lib/yetki/test-destegi/oturum'

const depo = vi.hoisted(() => ({
  cerezler: new Map<string, string>(),
  yazilan: [] as string[],
  silinen: [] as string[],
  basliklar: new Headers(),
}))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [...depo.cerezler].map(([name, value]) => ({ name, value })),
    get: (ad: string) => (depo.cerezler.has(ad) ? { name: ad, value: depo.cerezler.get(ad) } : undefined),
    set: (ad: string, deger: string) => {
      depo.yazilan.push(ad)
      depo.cerezler.set(ad, deger)
    },
    delete: (ad: string) => {
      depo.silinen.push(ad)
      depo.cerezler.delete(ad)
    },
  }),
  headers: async () => depo.basliklar,
}))
vi.mock('next/navigation', () => ({
  redirect: (hedef: string) => {
    throw new Error(`NEXT_REDIRECT:${hedef}`)
  },
}))
vi.mock('@/lib/tazeleme/gunluk', () => ({ gunluk: vi.fn() }))

/** Hesap listesi okuması (ALT-471) ayrı sınanır (`lib/yetki/hesap-okuma.test.ts`); burada kabuk bağı için sonucu testten verilir. */
const listeler = vi.hoisted(() => ({ sonuc: undefined as unknown }))
vi.mock('@/lib/yetki/hesap-okuma', () => ({ girisHesapListesi: async () => listeler.sonuc }))

import { girisEylemi, googleEylemi, kayitEylemi, sifremiUnuttumEylemi, sifreYenileEylemi } from './_eylem-baglama'
import { giris, kayit } from './eylemler'

const BOS = { durum: 'bos' } as const
function formu(alanlar: Record<string, string>): FormData {
  const f = new FormData()
  for (const [ad, deger] of Object.entries(alanlar)) f.set(ad, deger)
  return f
}
const GIRIS_FORMU = { eposta: 'ci-kullanici@example.test', sifre: 'Gizli-Sifre-1!' }

beforeEach(() => {
  depo.cerezler.clear()
  depo.yazilan.length = 0
  depo.silinen.length = 0
  depo.basliklar = new Headers({ 'x-real-ip': '203.0.113.50', origin: KOK, referer: `${KOK}/tr/auth/login` })
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANON)
  vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', KOK)
  vi.stubEnv('AUTH_ISARET_ANAHTARI', 'test-isaret-anahtari-yalniz-ci-icin-0123456789')
  listeler.sonuc = TEK_KISISEL
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const KISISEL = { tur: 'kisisel', cari: null, anahtar: 'kisisel' } as const
const PANEL = { tur: 'panel', cari: null, anahtar: 'panel' } as const
const TEK_KISISEL = { tur: 'tamam', kimlikId: KULLANICI, eposta: null, hesaplar: [KISISEL] } as const

describe('hesap seçimi bağı (kabuk)', () => {
  it('tek hesap, panel: panele yönlenir ve `vh-hesap` ipucu çerezi yazılır (anahtar varken)', async () => {
    vi.stubEnv('AUTH_ISARET_ANAHTARI', 'test-isaret-anahtari-yalniz-ci-icin-0123456789')
    listeler.sonuc = { tur: 'tamam', kimlikId: KULLANICI, eposta: null, hesaplar: [PANEL] }
    sahteAgKur(() => oturumYaniti(KULLANICI))
    await expect(giris(BOS, formu(GIRIS_FORMU))).rejects.toThrow('NEXT_REDIRECT:/tr/panel')
    expect(depo.yazilan).toContain('vh-hesap')
  }, 15_000)

  it('anahtar yokken giriş KAPALI reddedilir (e-posta kilidi fail-closed, ALT-471 §2c): yönlendirme yok, ipucu yazılmaz', async () => {
    vi.stubEnv('AUTH_ISARET_ANAHTARI', '')
    listeler.sonuc = { tur: 'tamam', kimlikId: KULLANICI, eposta: null, hesaplar: [PANEL] }
    sahteAgKur(() => oturumYaniti(KULLANICI))
    await expect(giris(BOS, formu(GIRIS_FORMU))).resolves.toMatchObject({ durum: 'hata', kod: 'sunucu' })
    expect(depo.yazilan).not.toContain('vh-hesap')
  }, 15_000)

  it('çok hesap: seçim sayfasına yönlenir; liste okunamazsa giriş tamamlanmaz (yönlendirme yok, oturum çerezi kalmaz)', async () => {
    listeler.sonuc = { tur: 'tamam', kimlikId: KULLANICI, eposta: null, hesaplar: [PANEL, KISISEL] }
    sahteAgKur(() => oturumYaniti(KULLANICI))
    await expect(giris(BOS, formu(GIRIS_FORMU))).rejects.toThrow('NEXT_REDIRECT:/tr/auth/hesap-sec')

    depo.cerezler.clear()
    listeler.sonuc = { tur: 'hata' }
    sahteAgKur((adres) => (adres.includes('/logout') ? new Response(null, { status: 204 }) : oturumYaniti(KULLANICI)))
    expect(await giris(BOS, formu(GIRIS_FORMU))).toEqual({ durum: 'hata', kod: 'sunucu' })
    expect([...depo.cerezler.keys()].some((a) => a.startsWith('sb-abcdefgh-auth-token'))).toBe(false)
  }, 15_000)
})

describe('sunucu eylemleri (gerçek SDK, sahte ağ)', () => {
  it('giriş başarısı hesap sayfasına yönlendirir ve oturum çerezini yazar', async () => {
    sahteAgKur(() => oturumYaniti(KULLANICI))
    await expect(giris(BOS, formu(GIRIS_FORMU))).rejects.toThrow('NEXT_REDIRECT:/tr/hesap')
    expect(depo.yazilan.some((a) => a.startsWith('sb-abcdefgh-auth-token'))).toBe(true)
  }, 15_000)

  it('İngilizce sayfadan gelen giriş İngilizce hesap adresine yönlendirir', async () => {
    depo.basliklar.set('referer', `${KOK}/en/auth/login`)
    sahteAgKur(() => oturumYaniti(KULLANICI))
    await expect(giris(BOS, formu(GIRIS_FORMU))).rejects.toThrow('NEXT_REDIRECT:/en/account')
  }, 15_000)

  it('yanlış şifre yalnız hata kodu döndürür (yönlendirme yok)', async () => {
    sahteAgKur(() => gotrueHatasi(400, 'invalid_credentials'))
    expect(await giris(BOS, formu(GIRIS_FORMU))).toEqual({ durum: 'hata', kod: 'giris' })
  }, 15_000)

  it('kayıt aşama 3 gelene dek `sunucu` döner', async () => {
    expect(await kayit()).toEqual({ durum: 'hata', kod: 'sunucu' })
  })
})

describe('_eylem-baglama: sayfaların bağlandığı imzalar eylemlere devredilir', () => {
  it('beş eylem dışa açık ve (onceki, form) imzalı; Google varsayılan KAPALI, kayıt `sunucu`', async () => {
    expect(await kayitEylemi()).toEqual({ durum: 'hata', kod: 'sunucu' })
    expect(await googleEylemi({ durum: 'bos' }, formu({}))).toEqual({ durum: 'hata', kod: 'sunucu' })
    expect(await sifreYenileEylemi({ durum: 'bos' }, formu({ sifre: 'Gizli-Sifre-1!', tekrar: 'Gizli-Sifre-1!' }))).toEqual({ durum: 'hata', kod: 'suresi' })
    sahteAgKur(() => Response.json({}))
    expect(await sifremiUnuttumEylemi({ durum: 'bos' }, formu({ eposta: 'ci-kullanici@example.test' }))).toEqual({ durum: 'gonderildi' })
    sahteAgKur(() => gotrueHatasi(400, 'invalid_credentials'))
    expect(await girisEylemi({ durum: 'bos' }, formu(GIRIS_FORMU))).toEqual({ durum: 'hata', kod: 'giris' })
  }, 15_000)
})
