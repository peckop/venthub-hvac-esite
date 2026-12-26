// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { HesapOkumaSonucu } from '@/lib/yetki/hesap-okuma'

/**
 * Hesap seçimi sunucu eylemi (ALT-471; şartname §2 madde 2, §3, §4): kabuk bağı. Karar `lib/yetki/hesap-secimi.test.ts`'te sınanır; burada
 * yönlendirme, çerez yazımı ve hata yolları (liste okunamıyor, oturum yok, ortam eksik) ölçülür. Değerler SAHTEDİR.
 */
class Yonlendirme extends Error {
  constructor(readonly hedef: string) {
    super(`NEXT_REDIRECT:${hedef}`)
  }
}
const depo = vi.hoisted(() => ({
  okuma: { tur: 'hata' } as unknown,
  yazilan: [] as { ad: string; secenek: unknown }[],
  silinen: [] as string[],
  basliklar: new Headers(),
  istemciHatasi: false,
}))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    set: (ad: string, _deger: string, secenek: unknown) => depo.yazilan.push({ ad, secenek }),
    delete: (ad: string) => depo.silinen.push(ad),
  }),
  headers: async () => depo.basliklar,
}))
vi.mock('next/navigation', () => ({
  redirect: (hedef: string) => {
    throw new Yonlendirme(hedef)
  },
}))
vi.mock('@/lib/supabase/sunucu', () => ({
  supabaseSunucuIstemcisi: async () => {
    if (depo.istemciHatasi) throw new Error('ortam')
    return {}
  },
}))
vi.mock('@/lib/yetki/hesap-okuma', () => ({ girisHesapListesi: async () => depo.okuma }))

import { hesapSec } from './eylem'

const KOK = 'https://yeni.venthub.com.tr'
const KIMLIK = 'kimlik-ornek-1'
const PANEL = { tur: 'panel', cari: null, anahtar: 'panel' } as const
const KISISEL = { tur: 'kisisel', cari: null, anahtar: 'kisisel' } as const
const IKI: HesapOkumaSonucu = { tur: 'tamam', kimlikId: KIMLIK, eposta: null, hesaplar: [PANEL, KISISEL] }

const formu = (alanlar: Record<string, string>): FormData => {
  const f = new FormData()
  for (const [ad, deger] of Object.entries(alanlar)) f.set(ad, deger)
  return f
}
const calistir = async (alanlar: Record<string, string>): Promise<string> => {
  try {
    await hesapSec(formu(alanlar))
  } catch (e) {
    if (e instanceof Yonlendirme) return e.hedef
    throw e
  }
  throw new Error('yönlendirme beklendi')
}

beforeEach(() => {
  depo.okuma = IKI
  depo.yazilan.length = 0
  depo.silinen.length = 0
  depo.istemciHatasi = false
  depo.basliklar = new Headers({ origin: KOK, referer: `${KOK}/tr/auth/hesap-sec` })
  vi.stubEnv('NEXT_PUBLIC_SITE_KOKU', KOK)
  vi.stubEnv('AUTH_ISARET_ANAHTARI', 'test-isaret-anahtari-yalniz-ci-icin-0123456789')
})

describe('hesapSec', () => {
  it('panel seçimi panele yönlendirir ve `vh-hesap` ipucunu HttpOnly Secure Lax çerez olarak yazar', async () => {
    expect(await calistir({ hesap: 'panel' })).toBe('/tr/panel')
    expect(depo.yazilan).toHaveLength(1)
    expect(depo.yazilan[0]).toMatchObject({ ad: 'vh-hesap', secenek: { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } })
  })

  it("kişisel seçimi Hesabım'a yönlendirir (EN sayfadan EN adres)", async () => {
    expect(await calistir({ hesap: 'kisisel' })).toBe('/tr/hesap')
    depo.basliklar.set('referer', `${KOK}/en/auth/hesap-sec`)
    expect(await calistir({ hesap: 'kisisel' })).toBe('/en/account')
  })

  it('listede olmayan seçim seçim sayfasına hata ile döner; çerez yazılmaz', async () => {
    depo.okuma = { tur: 'tamam', kimlikId: KIMLIK, eposta: null, hesaplar: [KISISEL] }
    expect(await calistir({ hesap: 'panel' })).toBe('/tr/auth/hesap-sec?hata=gecersiz')
    expect(await calistir({ hesap: '' })).toBe('/tr/auth/hesap-sec?hata=gecersiz')
    expect(await calistir({})).toBe('/tr/auth/hesap-sec?hata=gecersiz')
    expect(depo.yazilan).toEqual([])
  })

  it('liste okunamıyor: hata ile seçim sayfasına döner, hiçbir hesaba gidilmez (varsayılan Hesabım yok), çerez yazılmaz', async () => {
    depo.okuma = { tur: 'hata' }
    expect(await calistir({ hesap: 'kisisel' })).toBe('/tr/auth/hesap-sec?hata=sunucu')
    expect(depo.yazilan).toEqual([])
  })

  it('Supabase ortamı eksik (istemci kurulamaz): ortak hata, çökmez', async () => {
    depo.istemciHatasi = true
    expect(await calistir({ hesap: 'kisisel' })).toBe('/tr/auth/hesap-sec?hata=sunucu')
  })

  it('oturum yok: girişe yönlendirir', async () => {
    depo.okuma = { tur: 'oturumsuz' }
    expect(await calistir({ hesap: 'kisisel' })).toBe('/tr/auth/login')
    depo.basliklar.set('referer', `${KOK}/en/auth/hesap-sec`)
    expect(await calistir({ hesap: 'kisisel' })).toBe('/en/auth/login')
  })

  it('`next` dış adres ise hedefe taşınmaz (kişisel: varsayılan Hesabım); hata dönüşüne de taşınmaz', async () => {
    expect(await calistir({ hesap: 'kisisel', next: 'https://kotu.example' })).toBe('/tr/hesap')
    depo.okuma = { tur: 'hata' }
    expect(await calistir({ hesap: 'kisisel', next: 'https://kotu.example' })).toBe('/tr/auth/hesap-sec?hata=sunucu')
  })

  it('uç sınırı: aynı adresten 30 seçimden sonra liste OKUNMADAN seçim sayfasına hata ile döner; başka adres etkilenmez', async () => {
    const okumalar = { n: 0 }
    const asil = depo.okuma
    Object.defineProperty(depo, 'okuma', { configurable: true, get: () => ((okumalar.n += 1), asil), set: () => undefined })
    depo.basliklar = new Headers({ origin: KOK, referer: `${KOK}/tr/auth/hesap-sec`, 'x-real-ip': '203.0.113.77' })
    for (let i = 0; i < 30; i += 1) expect(await calistir({ hesap: 'kisisel' })).toBe('/tr/hesap')
    expect(okumalar.n).toBe(30)
    expect(await calistir({ hesap: 'kisisel' })).toBe('/tr/auth/hesap-sec?hata=sunucu')
    expect(okumalar.n).toBe(30)
    depo.basliklar = new Headers({ origin: KOK, referer: `${KOK}/tr/auth/hesap-sec`, 'x-real-ip': '203.0.113.78' })
    expect(await calistir({ hesap: 'kisisel' })).toBe('/tr/hesap')
    Object.defineProperty(depo, 'okuma', { configurable: true, writable: true, value: asil })
  })

  it('imza anahtarı yokken ipucu yazılmaz ama seçim yine çalışır (ipucu yetki taşımaz)', async () => {
    vi.stubEnv('AUTH_ISARET_ANAHTARI', '')
    expect(await calistir({ hesap: 'panel' })).toBe('/tr/panel')
    expect(depo.yazilan).toEqual([])
    expect(depo.silinen).toEqual(['vh-hesap'])
  })
})
