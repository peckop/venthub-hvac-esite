// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/tazeleme/gunluk', () => ({ gunluk: vi.fn() }))

import { gunluk } from '@/lib/tazeleme/gunluk'

import {
  dilBelirle,
  epostaDuzelt,
  girisYap,
  GIRIS_SINIRI,
  googleIleDevam,
  kayitKapali,
  SURE_TABANI_MS,
  sifremiUnuttum,
  sifreYenile,
  type EylemBagimliliklari,
  type FormDegerleri,
} from './auth-eylemleri'
import type { HesapSatiri } from './hesap-listesi'
import { EPOSTA_KILIDI, epostaKilitAnahtari } from './eposta-kilidi'
import { isaretAnahtari, isaretTuketiminiSifirla, kurtarmaIsaretiUret } from './kurtarma-isareti'
import { ANAHTAR_UZUNLUK_USTSINIR, oranDeposuKur } from './oran-siniri'
import {
  cerezKavanozu,
  gotrueHatasi,
  istemciKur,
  KOK,
  KULLANICI,
  OTURUM_ANAHTARI,
  oturumYaniti,
  sahteAgKur,
  TEST_ISARET_ANAHTARI,
  type Cerez,
} from './test-destegi/auth-uclari'
import { oturumCerezleri, SUPABASE_URL } from './test-destegi/oturum'

/**
 * Gerçek SDK (`supabaseAuthIstemcisi`) + sahte `fetch` + bellek içi çerez kavanozu + sahte saat. Şifre ve e-posta günlüğe girmez
 * (`gunluk` taklidi ölçülür). Anahtar değeri çıktıya basılmaz.
 */
const EPOSTA = 'ci-kullanici@example.test'
const SIFRE = 'Gizli-Sifre-1!'
const IYI_FORM: FormDegerleri = { eposta: EPOSTA, sifre: SIFRE, tekrar: SIFRE, next: null }
const form = (e: Partial<FormDegerleri> = {}): FormDegerleri => ({ ...IYI_FORM, ...e })
const PANEL_SATIR: HesapSatiri = { tur: 'panel', cari: null, anahtar: 'panel' }
const KISISEL_SATIR: HesapSatiri = { tur: 'kisisel', cari: null, anahtar: 'kisisel' }

interface Test {
  bag: EylemBagimliliklari
  kavanoz: ReturnType<typeof cerezKavanozu>
  bekleme: number[]
  silinenler: string[][]
  kurtarmaSilindi: () => number
  ipucular: Array<[string, HesapSatiri | null]>
  /** E-posta kilidine verilen anahtarlar (düz e-posta içermemeli). */
  anahtarlar: string[]
  depo: ReturnType<typeof oranDeposuKur>
  saat: { t: number }
}

function kur(ek: Partial<EylemBagimliliklari> = {}, baslangicCerezleri: Cerez[] = [], ip = '203.0.113.20'): Test {
  const kavanoz = cerezKavanozu(baslangicCerezleri)
  const saat = { t: Date.now() }
  const depo = oranDeposuKur(100, () => saat.t)
  const bekleme: number[] = []
  const silinenler: string[][] = []
  let kurtarmaSilme = 0
  const ipucular: Array<[string, HesapSatiri | null]> = []
  const anahtarlar: string[] = []
  const bag: EylemBagimliliklari = {
    istemci: () => istemciKur(kavanoz),
    yazilanCerezAdlari: () => new Set(kavanoz.yazimlar.filter((c) => c.value !== '' && c.options?.['maxAge'] !== 0).map((c) => c.name)),
    basliklar: new Headers({ 'x-real-ip': ip, origin: KOK }),
    siteKoku: KOK,
    supabaseUrl: SUPABASE_URL,
    isaretAnahtariHam: TEST_ISARET_ANAHTARI,
    kurtarmaCerezi: undefined,
    googleAcik: true,
    oturumCerezAdlari: kavanoz.liste.map((c) => c.name),
    cerezleriSil: (adlar) => silinenler.push([...adlar]),
    kurtarmaCereziniSil: () => {
      kurtarmaSilme++
    },
    sinirla: (ayar, b) => depo.sinirla(ayar, b),
    epostaKilidiBak: (a) => {
      anahtarlar.push(a)
      return depo.anahtarliRezerve(EPOSTA_KILIDI, a)
    },
    epostaRezervasyonuBirak: (a) => depo.anahtarliRezervasyonuBirak(EPOSTA_KILIDI, a),
    epostaHatasiKaydet: (a) => {
      anahtarlar.push(a)
      return depo.anahtarliHataKaydet(EPOSTA_KILIDI, a)
    },
    epostaKilidiniSifirla: (a) => {
      anahtarlar.push(a)
      depo.anahtarliSifirla(EPOSTA_KILIDI, a)
    },
    hesapListesiOku: async () => ({ tur: 'tamam', kimlikId: KULLANICI, eposta: null, hesaplar: [KISISEL_SATIR] }),
    hesapIpucuYaz: (kimlikId, hesap) => void ipucular.push([kimlikId, hesap]),
    simdiMs: () => saat.t,
    bekle: async (ms) => {
      bekleme.push(ms)
      saat.t += ms
    },
    rastgele: () => 0,
    dil: 'tr',
    ...ek,
  }
  return { bag, kavanoz, bekleme, silinenler, kurtarmaSilindi: () => kurtarmaSilme, ipucular, anahtarlar, depo, saat }
}

const isaretUret = (ek: { anahtarHam?: string; simdiMs?: number; kimlik?: string; omurSn?: number } = {}): string => {
  const s = kurtarmaIsaretiUret({
    kullaniciKimligi: ek.kimlik ?? KULLANICI,
    anahtar: isaretAnahtari(ek.anahtarHam ?? TEST_ISARET_ANAHTARI),
    simdiMs: ek.simdiMs ?? Date.now(),
    ...(ek.omurSn ? { omurSn: ek.omurSn } : null),
  })
  if (s === null) throw new Error('işaret üretilemedi')
  return s
}

const oturumCerezi = (): Cerez[] => oturumCerezleri({ exp: Math.floor(Date.now() / 1000) + 3600 }).map((c) => ({ ...c }))
const oturumSonrasiYaniti = () => Response.json({ id: KULLANICI, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' })

beforeEach(() => {
  isaretTuketiminiSifirla()
  vi.mocked(gunluk).mockClear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('giriş', () => {
  const basari = () => Response.json({ access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: { id: KULLANICI, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } })

  it('başarı: hesap sayfasına yönlendirir, oturum çerezi yazılır, süre tabanı uygulanır', async () => {
    const t = kur()
    sahteAgKur(() => basari())
    expect(await girisYap(form(), t.bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/hesap' })
    expect(t.kavanoz.liste.some((c) => c.name.startsWith(OTURUM_ANAHTARI))).toBe(true)
    expect(t.bekleme).toEqual([SURE_TABANI_MS])
    expect(t.kurtarmaSilindi()).toBe(1)
  })

  it('`next` yalnız guvenliHedef ile: izinli sayfa geçer; dış adres, //, ters eğik çizgi, auth döngüsü varsayılana düşer', async () => {
    for (const [next, beklenen] of [
      ['/tr/hesap', '/tr/hesap'],
      ['https://kotu.example', '/tr/hesap'],
      ['//kotu.example', '/tr/hesap'],
      ['/\\kotu.example', '/tr/hesap'],
      ['/tr/auth/login', '/tr/hesap'],
      ['/en/hesap', '/tr/hesap'],
    ] as const) {
      const t = kur()
      sahteAgKur(() => basari())
      expect(await girisYap(form({ next }), t.bag)).toEqual({ tur: 'yonlendir', hedef: beklenen })
    }
  })

  it('İngilizce girişte varsayılan hedef İngilizce hesap adresidir', async () => {
    const t = kur({ dil: 'en' })
    sahteAgKur(() => basari())
    expect(await girisYap(form(), t.bag)).toEqual({ tur: 'yonlendir', hedef: '/en/account' })
  })

  it('hata ortak kodu: yok, yanlış şifre, onaysız e-posta, kapalı hesap ve GoTrue 429 AYNI sonuç ve AYNI bekleme', async () => {
    const sonuclar: unknown[] = []
    const beklemeler: number[][] = []
    for (const yanit of [gotrueHatasi(400, 'invalid_credentials'), gotrueHatasi(400, 'email_not_confirmed'), gotrueHatasi(403, 'user_banned'), gotrueHatasi(429, 'over_request_rate_limit'), gotrueHatasi(400, 'user_not_found')]) {
      const t = kur()
      sahteAgKur(() => yanit)
      sonuclar.push(await girisYap(form(), t.bag))
      beklemeler.push(t.bekleme)
      expect(t.kavanoz.liste.some((c) => c.name.startsWith(OTURUM_ANAHTARI))).toBe(false)
    }
    expect(new Set(sonuclar.map((s) => JSON.stringify(s)))).toEqual(new Set([JSON.stringify({ tur: 'durum', durum: { durum: 'hata', kod: 'giris' } })]))
    expect(new Set(beklemeler.map((b) => JSON.stringify(b)))).toEqual(new Set([JSON.stringify([SURE_TABANI_MS])]))
  })

  it('başarı ve hata yolları aynı alt süreyi bekler (sahte saat: GoTrue 300 ms sürerse kalan kadar beklenir)', async () => {
    const t = kur()
    sahteAgKur(async () => {
      await Promise.resolve()
      return basari()
    })
    const { bag } = t
    let saat = 0
    const sahte: EylemBagimliliklari = { ...bag, simdiMs: () => saat, bekle: async (ms) => { t.bekleme.push(ms); saat += ms }, istemci: () => { saat += 300; return bag.istemci() } }
    await girisYap(form(), sahte)
    expect(t.bekleme).toEqual([SURE_TABANI_MS - 300])
  })

  it('ağ hatası, zaman aşımı ve 5xx `sunucu` (adresten bağımsız arıza); ortam eksikse de `sunucu`', async () => {
    for (const yanit of [new Error('ag'), gotrueHatasi(503, 'unexpected_failure')]) {
      const t = kur()
      sahteAgKur(() => yanit)
      expect(await girisYap(form(), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'sunucu' } })
    }
    const ortamsiz = kur({ istemci: () => { throw new Error('ortam') } })
    expect(await girisYap(form(), ortamsiz.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'sunucu' } })
  })

  it('boş alan `bos`, bozuk e-posta `eposta`: GoTrue çağrılmaz', async () => {
    const ag = sahteAgKur(() => basari())
    const t = kur()
    expect(await girisYap(form({ sifre: '' }), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'bos' } })
    expect(await girisYap(form({ eposta: '  ' }), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'bos' } })
    expect(await girisYap(form({ eposta: 'bozuk' }), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'eposta' } })
    expect(ag.cagrilar).toEqual([])
  })

  it('oran sınırı: `cok-deneme` YALNIZ kendi sınırımızdan ve GoTrue çağrılmadan ÖNCE; GoTrue 429 bu koda eşlenmez', async () => {
    const ag = sahteAgKur(() => gotrueHatasi(400, 'invalid_credentials'))
    const t = kur()
    // Her deneme FARKLI e-postayla: IP sınırı e-posta kilidinden bağımsız ölçülür (aynı e-posta 5. hatada kilitlenirdi).
    for (let i = 0; i < GIRIS_SINIRI.azami; i++) expect(await girisYap(form({ eposta: `kisi${i}@example.test` }), t.bag)).toMatchObject({ durum: { kod: 'giris' } })
    const oncekiCagri = ag.cagrilar.length
    expect(await girisYap(form({ eposta: 'kisi-yeni@example.test' }), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'cok-deneme' } })
    expect(ag.cagrilar.length).toBe(oncekiCagri)
    expect(t.bekleme.length).toBe(GIRIS_SINIRI.azami)
    // Başka IP etkilenmez.
    expect(await girisYap(form(), kur({}, [], '203.0.113.99').bag)).toMatchObject({ durum: { kod: 'giris' } })
  })

  describe('hesap seçimi (ALT-471)', () => {
    const tamam = (...hesaplar: HesapSatiri[]) => async () => ({ tur: 'tamam' as const, kimlikId: KULLANICI, eposta: null, hesaplar })

    it('tek hesap, panel yetkisi var: doğrudan panele; ipucu yazılır', async () => {
      const t = kur({ hesapListesiOku: tamam(PANEL_SATIR) })
      sahteAgKur(() => basari())
      expect(await girisYap(form(), t.bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/panel' })
      expect(t.ipucular).toEqual([[KULLANICI, PANEL_SATIR]])
    })

    it('tek hesap, panel yetkisi yok: Hesabım (`next` guvenliHedef süzgecinden); ipucu yazılır', async () => {
      const t = kur({ hesapListesiOku: tamam(KISISEL_SATIR) })
      sahteAgKur(() => basari())
      expect(await girisYap(form({ next: '/tr/hesap' }), t.bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/hesap' })
      expect(t.ipucular).toEqual([[KULLANICI, KISISEL_SATIR]])
      const dis = kur({ hesapListesiOku: tamam(KISISEL_SATIR) })
      sahteAgKur(() => basari())
      expect(await girisYap(form({ next: 'https://kotu.example' }), dis.bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/hesap' })
    })

    it('tek hesap, panel yetkisi var: `next` panel hedefine taşınmaz', async () => {
      const t = kur({ hesapListesiOku: tamam(PANEL_SATIR) })
      sahteAgKur(() => basari())
      expect(await girisYap(form({ next: '/tr/hesap' }), t.bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/panel' })
    })

    it('çok hesap: seçim sayfasına yönlenir (İngilizce girişte İngilizce yol); önceki ipucu silinir', async () => {
      const t = kur({ hesapListesiOku: tamam(PANEL_SATIR, KISISEL_SATIR) })
      sahteAgKur(() => basari())
      expect(await girisYap(form(), t.bag)).toEqual({ tur: 'yonlendir', hedef: '/tr/auth/hesap-sec' })
      expect(t.ipucular).toEqual([[KULLANICI, null]])
      const en = kur({ dil: 'en', hesapListesiOku: tamam(PANEL_SATIR, KISISEL_SATIR) })
      sahteAgKur(() => basari())
      expect(await girisYap(form(), en.bag)).toEqual({ tur: 'yonlendir', hedef: '/en/auth/hesap-sec' })
    })

    it('hesap listesi şifre doğrulanmadan ASLA okunmaz: yanlış şifre, kapalı hesap, 429 ve ağ hatasında okuma çağrılmaz', async () => {
      for (const yanit of [gotrueHatasi(400, 'invalid_credentials'), gotrueHatasi(403, 'user_banned'), gotrueHatasi(429, 'over_request_rate_limit'), gotrueHatasi(503, 'unexpected_failure')]) {
        const oku = vi.fn(tamam(PANEL_SATIR, KISISEL_SATIR))
        const t = kur({ hesapListesiOku: oku })
        sahteAgKur(() => yanit)
        const s = await girisYap(form(), t.bag)
        expect(s.tur).toBe('durum')
        expect(oku).not.toHaveBeenCalled()
        expect(t.ipucular).toEqual([])
      }
    })

    it('yanlış şifre, bilinmeyen e-posta ve kapalı hesap: AYNI ileti ve AYNI süre tabanı, hesap türü sızmaz', async () => {
      const sonuclar: string[] = []
      const beklemeler: string[] = []
      for (const yanit of [gotrueHatasi(400, 'invalid_credentials'), gotrueHatasi(400, 'user_not_found'), gotrueHatasi(403, 'user_banned')]) {
        const t = kur({ hesapListesiOku: tamam(PANEL_SATIR, KISISEL_SATIR) })
        sahteAgKur(() => yanit)
        sonuclar.push(JSON.stringify(await girisYap(form(), t.bag)))
        beklemeler.push(JSON.stringify(t.bekleme))
      }
      expect(new Set(sonuclar)).toEqual(new Set([JSON.stringify({ tur: 'durum', durum: { durum: 'hata', kod: 'giris' } })]))
      expect(new Set(beklemeler)).toEqual(new Set([JSON.stringify([SURE_TABANI_MS])]))
      for (const s of sonuclar) expect(s).not.toMatch(/panel|kisisel|hesap/)
    })

    it.each([
      ['tamam değil (hata)', async () => ({ tur: 'hata' as const })],
      ['oturumsuz (kimlik doğrulanamadı)', async () => ({ tur: 'oturumsuz' as const })],
      ['boş liste', async () => ({ tur: 'tamam' as const, kimlikId: KULLANICI, eposta: null, hesaplar: [] })],
      ['okuma fırlatır', async () => Promise.reject(new Error('ag'))],
    ])('liste okunamıyor: %s → giriş TAMAMLANMAZ (ortak sunucu hatası, oturum kapatılır, ipucu yazılmaz, Hesabım\'a düşülmez)', async (_ad, oku) => {
      const t = kur({ hesapListesiOku: oku })
      const ag = sahteAgKur((adres) => (adres.includes('/logout') ? new Response(null, { status: 204 }) : basari()))
      expect(await girisYap(form(), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'sunucu' } })
      expect(ag.cagrilar.some((c) => c.adres.includes('/logout'))).toBe(true)
      expect(t.ipucular).toEqual([])
      expect(t.kurtarmaSilindi()).toBe(0)
      expect(t.silinenler.flat().some((ad) => ad.startsWith(OTURUM_ANAHTARI))).toBe(true)
    })

    it('liste okunamayınca süre tabanı yine uygulanır (başarı yolu tabandan kısa dönmez)', async () => {
      const t = kur({ hesapListesiOku: async () => ({ tur: 'hata' }) })
      sahteAgKur((adres) => (adres.includes('/logout') ? new Response(null, { status: 204 }) : basari()))
      await girisYap(form(), t.bag)
      expect(t.bekleme).toEqual([SURE_TABANI_MS])
    })
  })

  it('oturum sabitleme: başarılı girişte eski oturum çerezlerinden yeni oturumun YAZMADIKLARI silinir, yazılanların üzerine yazılır', async () => {
    const t = kur({}, [...oturumCerezi(), { name: `${OTURUM_ANAHTARI}.7`, value: 'eski-parca', options: {} }])
    sahteAgKur(() => basari())
    await girisYap(form(), t.bag)
    expect(t.silinenler).toEqual([[`${OTURUM_ANAHTARI}.7`]])
  })

  it('yanlış şifre ya da Auth arızası var olan oturumu DÜŞÜRMEZ (çerez silinmez)', async () => {
    for (const yanit of [gotrueHatasi(400, 'invalid_credentials'), gotrueHatasi(500, 'unexpected_failure')]) {
      const t = kur({}, oturumCerezi())
      sahteAgKur(() => yanit)
      await girisYap(form(), t.bag)
      expect(t.silinenler).toEqual([])
    }
  })

  it('şifre günlüğe, hata sonucuna ve ağ yoluna e-posta dışında yazılmaz; günlük çağrılarında e-posta/şifre yok', async () => {
    const t = kur()
    sahteAgKur(() => gotrueHatasi(400, 'invalid_credentials'))
    const sonuc = await girisYap(form(), t.bag)
    expect(JSON.stringify(sonuc)).not.toContain(SIFRE)
    expect(JSON.stringify(vi.mocked(gunluk).mock.calls)).not.toMatch(/Gizli-Sifre|ci-kullanici/)
  })
})

describe('şifremi unuttum', () => {
  const recover = (a: string) => a.includes('/recover')

  it('hesap var, hesap yok, GoTrue 400/429/500 ve ağ hatası: HEPSİ `gonderildi` ve aynı bekleme', async () => {
    const sonuclar: string[] = []
    const beklemeler: string[] = []
    for (const yanit of [Response.json({}), Response.json({}), gotrueHatasi(400, 'validation_failed'), gotrueHatasi(429, 'over_email_send_rate_limit'), gotrueHatasi(500, 'unexpected_failure'), new Error('ag')]) {
      const t = kur()
      sahteAgKur(() => yanit)
      sonuclar.push(JSON.stringify(await sifremiUnuttum(form(), t.bag)))
      beklemeler.push(JSON.stringify(t.bekleme))
    }
    expect(new Set(sonuclar)).toEqual(new Set([JSON.stringify({ tur: 'durum', durum: { durum: 'gonderildi' } })]))
    expect(new Set(beklemeler)).toEqual(new Set([JSON.stringify([SURE_TABANI_MS])]))
  })

  it('geri dönüş adresi ortamdan (siteKoku) ve dilden kurulur; istekten gelen başlık adrese girmez', async () => {
    const ag = sahteAgKur(() => Response.json({}))
    const t = kur({ dil: 'en', basliklar: new Headers({ 'x-real-ip': '203.0.113.21', host: 'kotu.example', 'x-forwarded-host': 'kotu.example' }) })
    await sifremiUnuttum(form(), t.bag)
    const cagri = ag.cagrilar.find((c) => recover(c.adres))
    const redirectTo = new URL(cagri?.adres ?? '').searchParams.get('redirect_to')
    expect(redirectTo).toBe(`${KOK}/auth/callback?dil=en`)
  })

  it('istemci SİLMESİZ çerez deposuyla istenir (hata hâlinde doğrulayıcı çerez silmesi yanıta sızmaz; hesap varlığı Set-Cookie ile sızmaz)', async () => {
    const secenekler: unknown[] = []
    const t = kur()
    const temel = t.bag.istemci
    sahteAgKur(() => gotrueHatasi(429, 'over_email_send_rate_limit'))
    await sifremiUnuttum(form(), { ...t.bag, istemci: (s) => (secenekler.push(s), temel(s)) })
    expect(secenekler).toEqual([{ silmesiz: true }])
  })

  it('PKCE doğrulayıcı çerezi yazılır (aynı tarayıcıda açılmalı sınırı)', async () => {
    const t = kur()
    sahteAgKur(() => Response.json({}))
    await sifremiUnuttum(form(), t.bag)
    expect(t.kavanoz.liste.some((c) => c.name === `${OTURUM_ANAHTARI}-code-verifier`)).toBe(true)
  })

  it('`cok-deneme` yalnız kendi sınırımızdan ve GoTrue ÖNCESİ; bozuk e-posta `eposta`', async () => {
    const ag = sahteAgKur(() => gotrueHatasi(429, 'over_email_send_rate_limit'))
    const t = kur()
    expect(await sifremiUnuttum(form({ eposta: 'bozuk' }), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'eposta' } })
    for (let i = 0; i < 5; i++) expect(await sifremiUnuttum(form(), t.bag)).toMatchObject({ durum: { durum: 'gonderildi' } })
    const once = ag.cagrilar.length
    expect(await sifremiUnuttum(form(), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'cok-deneme' } })
    expect(ag.cagrilar.length).toBe(once)
  })

  it('yanıtta e-posta yankılanmaz; günlüğe yalnız hata KODU gider (e-posta yok)', async () => {
    const t = kur()
    sahteAgKur(() => gotrueHatasi(429, 'over_email_send_rate_limit'))
    const sonuc = await sifremiUnuttum(form(), t.bag)
    expect(JSON.stringify(sonuc)).not.toContain('example.test')
    const gunlukler = JSON.stringify(vi.mocked(gunluk).mock.calls)
    expect(gunlukler).toContain('over_email_send_rate_limit')
    expect(gunlukler).not.toContain('example.test')
  })
})

describe('şifre yenile', () => {
  const put = (c: { yontem: string; adres: string }) => c.yontem === 'PUT' && c.adres.endsWith('/user')

  function ag(updateYaniti: () => Response = () => oturumSonrasiYaniti()) {
    return sahteAgKur((adres, _g, yontem) => {
      if (adres.endsWith('/user') && yontem === 'GET') return oturumSonrasiYaniti()
      if (adres.endsWith('/user') && yontem === 'PUT') return updateYaniti()
      if (adres.includes('/logout')) return new Response(null, { status: 204 })
      return gotrueHatasi(404, 'beklenmedik')
    })
  }
  const hazir = (ek: Partial<EylemBagimliliklari> = {}) => kur({ kurtarmaCerezi: isaretUret(), ...ek }, oturumCerezi())
  const HATA = (kod: string, ek: object = {}) => ({ tur: 'durum', durum: { durum: 'hata', kod, ...ek } })

  it('başarı: şifre güncellenir, diğer oturumlar ve yerel oturum kapanır, işaret çerezi silinir', async () => {
    const a = ag()
    const t = hazir()
    expect(await sifreYenile(form(), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'basari' } })
    const guncelleme = a.cagrilar.find(put)
    expect(JSON.parse(guncelleme?.govde ?? '{}')).toMatchObject({ password: SIFRE })
    const kapanislar = a.cagrilar.filter((c) => c.adres.includes('/logout')).map((c) => new URL(c.adres).searchParams.get('scope'))
    expect(kapanislar).toEqual(['others', 'local'])
    expect(t.kurtarmaSilindi()).toBe(1)
  })

  it('kullanıcı doğrulaması geçici arızada (5xx) işaret SİLİNMEZ: `sunucu`, aynı bağlantıyla yeniden denenir; kesin retle silinir', async () => {
    for (const [yanit, beklenen, silinir] of [
      [gotrueHatasi(503, 'unexpected_failure'), HATA('sunucu'), 0],
      [gotrueHatasi(429, 'over_request_rate_limit'), HATA('sunucu'), 0],
      [gotrueHatasi(401, 'bad_jwt'), HATA('suresi'), 1],
    ] as const) {
      sahteAgKur((adres) => (adres.endsWith('/user') ? yanit : new Response(null, { status: 204 })))
      const t = hazir()
      expect(await sifreYenile(form(), t.bag)).toEqual(beklenen)
      expect(t.kurtarmaSilindi()).toBe(silinir)
    }
  })

  it('yerel oturum kapatma hatası da günlüğe yazılır (sessiz değil)', async () => {
    sahteAgKur((adres, _g, yontem) => {
      if (adres.endsWith('/user')) return yontem === 'GET' ? oturumSonrasiYaniti() : oturumSonrasiYaniti()
      if (adres.includes('/logout')) return new URL(adres).searchParams.get('scope') === 'local' ? gotrueHatasi(500, 'unexpected_failure') : new Response(null, { status: 204 })
      return gotrueHatasi(404, 'beklenmedik')
    })
    expect(await sifreYenile(form(), hazir().bag)).toEqual({ tur: 'durum', durum: { durum: 'basari' } })
    expect(vi.mocked(gunluk).mock.calls.some((c) => c[1] === 'auth-sifre-yenile-yerel-oturum-kapanmadi')).toBe(true)
  })

  it('tek kullanımlık: başarıdan sonra aynı işaretle ikinci deneme `suresi`', async () => {
    ag()
    const isaret = isaretUret()
    expect(await sifreYenile(form(), kur({ kurtarmaCerezi: isaret }, oturumCerezi()).bag)).toMatchObject({ durum: { durum: 'basari' } })
    const a = ag()
    expect(await sifreYenile(form(), kur({ kurtarmaCerezi: isaret }, oturumCerezi()).bag)).toEqual(HATA('suresi'))
    expect(a.cagrilar.some(put)).toBe(false)
  })

  it('anahtar YOK ya da 32 bayttan kısa: geçerli görünen işaret bile reddedilir (`suresi`), GoTrue çağrılmaz', async () => {
    const a = ag()
    for (const ham of [undefined, '', 'kisa-anahtar']) {
      const t = hazir({ isaretAnahtariHam: ham })
      expect(await sifreYenile(form(), t.bag)).toEqual(HATA('suresi'))
    }
    expect(a.cagrilar).toEqual([])
  })

  it('işaret çerezi yok, kurcalanmış, başka anahtarla imzalı ya da süresi dolmuş: `suresi`, şifre DEĞİŞMEZ', async () => {
    const a = ag()
    const iyi = isaretUret()
    const parcalar = iyi.split('.')
    const kurcali = [parcalar[0], Buffer.from('22222222-2222-4222-8222-222222222222').toString('base64url'), ...parcalar.slice(2)].join('.')
    const eski = isaretUret({ simdiMs: Date.now() - 3_600_000 })
    const baskaAnahtar = isaretUret({ anahtarHam: 'baska-bir-test-anahtari-yalniz-ci-icin-9876543210' })
    for (const isaret of [undefined, '', kurcali, eski, baskaAnahtar]) {
      expect(await sifreYenile(form(), hazir({ kurtarmaCerezi: isaret }).bag)).toEqual(HATA('suresi'))
    }
    expect(a.cagrilar.some(put)).toBe(false)
  })

  it('işaret başka bir kullanıcıya bağlıysa (taşınmış işaret) `suresi`; işaret çerezi silinir, şifre değişmez', async () => {
    const a = ag()
    const t = hazir({ kurtarmaCerezi: isaretUret({ kimlik: '33333333-3333-4333-8333-333333333333' }) })
    expect(await sifreYenile(form(), t.bag)).toEqual(HATA('suresi'))
    expect(a.cagrilar.some(put)).toBe(false)
    expect(t.kurtarmaSilindi()).toBe(1)
  })

  it('kurtarma oturumu yoksa (çerez yok) şifre değişmez', async () => {
    const a = sahteAgKur(() => gotrueHatasi(401, 'bad_jwt'))
    const t = kur({ kurtarmaCerezi: isaretUret() }, [])
    expect(await sifreYenile(form(), t.bag)).toEqual(HATA('suresi'))
    expect(a.cagrilar.some(put)).toBe(false)
  })

  it('doğrulamalar GoTrue ÖNCESİ: farklı şifreler `ayni`, kısa `kisa`, eksik sınıflar `kural` + liste', async () => {
    const a = ag()
    const t = hazir()
    expect(await sifreYenile(form({ tekrar: 'Baska-Sifre-1!' }), t.bag)).toEqual(HATA('ayni'))
    expect(await sifreYenile(form({ sifre: 'Ab1!', tekrar: 'Ab1!' }), t.bag)).toEqual(HATA('kisa'))
    expect(await sifreYenile(form({ sifre: 'parola123', tekrar: 'parola123' }), t.bag)).toEqual(HATA('kural', { kurallar: ['buyuk', 'sembol'] }))
    expect(a.cagrilar).toEqual([])
  })

  it('GoTrue weak_password `kural`; oturum hatası `suresi`; GoTrue 429 `cok-deneme` DEĞİL `sunucu`', async () => {
    for (const [yanit, beklenen] of [
      [gotrueHatasi(422, 'weak_password'), HATA('kural')],
      [gotrueHatasi(403, 'session_not_found'), HATA('suresi')],
      [gotrueHatasi(429, 'over_request_rate_limit'), HATA('sunucu')],
      [gotrueHatasi(500, 'unexpected_failure'), HATA('sunucu')],
    ] as const) {
      ag(() => yanit)
      expect(await sifreYenile(form(), hazir().bag)).toEqual(beklenen)
    }
  })

  it('`cok-deneme` kendi sınırımızdan, GoTrue ÖNCESİ', async () => {
    const a = ag(() => gotrueHatasi(422, 'weak_password'))
    const t = hazir()
    for (let i = 0; i < 10; i++) await sifreYenile(form(), hazir({ basliklar: t.bag.basliklar, sinirla: t.bag.sinirla }).bag)
    const once = a.cagrilar.length
    expect(await sifreYenile(form(), hazir({ basliklar: t.bag.basliklar, sinirla: t.bag.sinirla }).bag)).toEqual(HATA('cok-deneme'))
    expect(a.cagrilar.length).toBe(once)
  })

  it('şifre günlüğe girmez', async () => {
    ag(() => gotrueHatasi(500, 'unexpected_failure'))
    await sifreYenile(form(), hazir().bag)
    expect(JSON.stringify(vi.mocked(gunluk).mock.calls)).not.toContain('Gizli-Sifre')
  })
})

describe('Google', () => {
  it('varsayılan KAPALI: `sunucu`, hiçbir ağ çağrısı yok', async () => {
    const a = sahteAgKur(() => Response.json({}))
    expect(await googleIleDevam(form(), kur({ googleAcik: false }).bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'sunucu' } })
    expect(a.cagrilar).toEqual([])
  })

  it('açıkken yalnız kendi Auth sunucumuzun adresine yönlendirir; geri dönüş adresi ve doğrulanmış `next` taşınır', async () => {
    const t = kur()
    const sonuc = await googleIleDevam(form({ next: '/tr/hesap' }), t.bag)
    if (sonuc.tur !== 'yonlendir') throw new Error('yönlendirme bekleniyordu')
    const hedef = new URL(sonuc.hedef)
    expect(hedef.origin).toBe(SUPABASE_URL)
    expect(hedef.searchParams.get('provider')).toBe('google')
    expect(hedef.searchParams.get('redirect_to')).toBe(`${KOK}/auth/callback?dil=tr&next=%2Ftr%2Fhesap`)
    expect(t.kavanoz.liste.some((c) => c.name === `${OTURUM_ANAHTARI}-code-verifier`)).toBe(true)
  })

  it('dış adresli `next` geri dönüş adresine HAM girmez (varsayılana düşer)', async () => {
    const sonuc = await googleIleDevam(form({ next: 'https://kotu.example' }), kur().bag)
    if (sonuc.tur !== 'yonlendir') throw new Error('yönlendirme bekleniyordu')
    expect(new URL(sonuc.hedef).searchParams.get('redirect_to')).not.toContain('kotu.example')
  })

  it('SDK başka kaynağa yönlendirme üretirse reddedilir (`sunucu`); sınır aşılınca `cok-deneme`', async () => {
    const baska = kur({ supabaseUrl: 'https://baska.supabase.co' })
    expect(await googleIleDevam(form(), baska.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'sunucu' } })
    const t = kur()
    for (let i = 0; i < 20; i++) await googleIleDevam(form(), t.bag)
    expect(await googleIleDevam(form(), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'cok-deneme' } })
  })
})

describe('yardımcılar', () => {
  it('kayıt aşama 3 gelene dek sahte başarı üretmez', () => {
    expect(kayitKapali()).toEqual({ tur: 'durum', durum: { durum: 'hata', kod: 'sunucu' } })
  })

  it('dil yalnız aynı kaynaktan gelen Referer yolundan türetilir', () => {
    const b = (referer: string | null, origin: string | null = KOK) => new Headers({ ...(referer ? { referer } : null), ...(origin ? { origin } : null) })
    expect(dilBelirle(b(`${KOK}/en/auth/login`), KOK)).toBe('en')
    expect(dilBelirle(b(`${KOK}/tr/auth/login`), KOK)).toBe('tr')
    expect(dilBelirle(b('https://kotu.example/en/auth/login'), KOK)).toBe('tr')
    expect(dilBelirle(b(null), KOK)).toBe('tr')
    expect(dilBelirle(b('bozuk'), KOK)).toBe('tr')
  })

  it('e-posta kırpılır ve küçültülür; bozuk ya da uzun olan null', () => {
    expect(epostaDuzelt('  Kisi@Example.TEST ')).toBe('kisi@example.test')
    expect(epostaDuzelt('bozuk')).toBeNull()
    expect(epostaDuzelt(`${'a'.repeat(250)}@example.test`)).toBeNull()
  })
})

describe('e-posta kilidi (ALT-471, şartname §2c)', () => {
  const basariYaniti = () => oturumYaniti(KULLANICI)
  const yanlisSifre = () => gotrueHatasi(400, 'invalid_credentials')
  const HATA = (kod: string) => ({ tur: 'durum', durum: { durum: 'hata', kod } })
  const ADIM_MS = 15 * 60_000
  /** `n` yanlış deneme; sonuçların kodlarını döndürür. */
  async function dene(t: Test, n: number, e: Partial<FormDegerleri> = {}): Promise<string[]> {
    const kodlar: string[] = []
    for (let i = 0; i < n; i++) {
      const s = await girisYap(form(e), t.bag)
      kodlar.push(s.tur === 'durum' && s.durum.durum === 'hata' ? s.durum.kod : s.tur)
    }
    return kodlar
  }

  it('aynı e-postada 5 hatalı deneme kilitler: 5. istek `cok-deneme`, 6. istek GoTrue ÇAĞRILMADAN `cok-deneme`', async () => {
    const ag = sahteAgKur(yanlisSifre)
    const t = kur()
    expect(await dene(t, 5)).toEqual(['giris', 'giris', 'giris', 'giris', 'cok-deneme'])
    const once = ag.cagrilar.length
    expect(await girisYap(form(), t.bag)).toEqual(HATA('cok-deneme'))
    expect(ag.cagrilar.length).toBe(once)
  })

  it('kilit iletisi IP sınırının iletisiyle AYNI koddur (`cok-deneme`); e-posta büyük harf ve boşlukla da AYNI kilide düşer', async () => {
    sahteAgKur(yanlisSifre)
    const t = kur()
    await dene(t, 5)
    expect(await girisYap(form({ eposta: '  CI-Kullanici@Example.TEST ' }), t.bag)).toEqual(HATA('cok-deneme'))
  })

  it('kayıtsız e-posta ile kayıtlı hesap AYNI sonuç dizisini ve AYNI beklemeleri verir (hesap varlığı sızmaz)', async () => {
    const diziler: string[] = []
    const beklemeler: string[] = []
    for (const yanit of [gotrueHatasi(400, 'invalid_credentials'), gotrueHatasi(400, 'user_not_found'), gotrueHatasi(403, 'user_banned'), gotrueHatasi(400, 'email_not_confirmed')]) {
      sahteAgKur(() => yanit)
      const t = kur()
      diziler.push(JSON.stringify(await dene(t, 7)))
      beklemeler.push(JSON.stringify(t.bekleme))
    }
    expect(new Set(diziler)).toEqual(new Set([JSON.stringify(['giris', 'giris', 'giris', 'giris', 'cok-deneme', 'cok-deneme', 'cok-deneme'])]))
    expect(new Set(beklemeler).size).toBe(1)
  })

  it('kilit 15 dakika sürer ve SON hatadan itibaren sayılır: 14 dk 59 sn hâlâ kilitli, 15 dk sonra açılır', async () => {
    const ag = sahteAgKur(yanlisSifre)
    const t = kur()
    await dene(t, 5)
    // Kilit 5. hatanın kaydı anında başlar; o istek süre tabanı için 1 sn daha bekler (saat 1 sn ilerlemiştir): kilit bitişine 899 sn - 1 sn kalır.
    t.saat.t += ADIM_MS - 2_000
    expect(await girisYap(form(), t.bag)).toEqual(HATA('cok-deneme'))
    const once = ag.cagrilar.length
    t.saat.t += 2_001
    expect(await girisYap(form(), t.bag)).toEqual(HATA('giris'))
    expect(ag.cagrilar.length).toBeGreaterThan(once)
  })

  it('kilitliyken yeni denemeler kilidi UZATMAZ (GoTrue çağrılmadığı için hata sayılmaz)', async () => {
    sahteAgKur(yanlisSifre)
    const t = kur()
    await dene(t, 5)
    t.saat.t += ADIM_MS / 2
    await dene(t, 3)
    t.saat.t += ADIM_MS / 2 + 1_000
    expect(await girisYap(form(), t.bag)).toEqual(HATA('giris'))
  })

  it('başka e-posta etkilenmez; aynı IP ve farklı e-postada kilit yok', async () => {
    sahteAgKur(yanlisSifre)
    const t = kur()
    await dene(t, 5)
    expect(await girisYap(form({ eposta: 'baska-kisi@example.test' }), t.bag)).toEqual(HATA('giris'))
  })

  it('doğru giriş sayacı SIFIRLAR: 3 hata + başarı + 4 hata kilitlemez (5 ARDIŞIK değil, sıfırdan sayılır)', async () => {
    let yanit = yanlisSifre
    sahteAgKur(() => yanit())
    const t = kur()
    expect(await dene(t, 3)).toEqual(['giris', 'giris', 'giris'])
    yanit = basariYaniti
    expect((await girisYap(form(), t.bag)).tur).toBe('yonlendir')
    yanit = yanlisSifre
    expect(await dene(t, 4)).toEqual(['giris', 'giris', 'giris', 'giris'])
  })

  it('GoTrue 429 e-posta sayacına YAZILMAZ: 8 adet 429 sonrası kilit yok; istemciye yine genel `giris`, kayıtlı/kayıtsız aynı', async () => {
    let yanit: () => Response = () => gotrueHatasi(429, 'over_request_rate_limit')
    sahteAgKur(() => yanit())
    const t = kur()
    expect(await dene(t, 8)).toEqual(Array(8).fill('giris'))
    expect(t.depo.anahtarliBak(EPOSTA_KILIDI, t.anahtarlar[0] ?? 'yok')).toEqual({ izin: true, kalan: 5, retryAfterSn: 0 })
    yanit = basariYaniti
    expect((await girisYap(form(), t.bag)).tur).toBe('yonlendir')
  })

  it('429 kilidi ilerletmez: 4 yanlış + 3 adet 429 + 1 yanlış = 5. SAYILAN hata kilitler (429 sayılsaydı daha erken kilitlenirdi)', async () => {
    const siralama = [400, 400, 400, 400, 429, 429, 429, 400]
    let i = 0
    sahteAgKur(() => ((siralama[i++] ?? 400) === 429 ? gotrueHatasi(429, 'over_request_rate_limit') : yanlisSifre()))
    const t = kur()
    expect(await dene(t, 8)).toEqual(['giris', 'giris', 'giris', 'giris', 'giris', 'giris', 'giris', 'cok-deneme'])
  })

  it('EŞZAMANLILIK: aynı e-postaya 8 paralel yanlış istek, yalnız `azami` (5) kadarı GoTrue\'ya gider; kalanı `cok-deneme`; sonra kilit kalıcıdır', async () => {
    const ag = sahteAgKur(yanlisSifre)
    const t = kur()
    const sonuclar = await Promise.all(Array.from({ length: 8 }, () => girisYap(form(), t.bag)))
    const kodlar = sonuclar.map((s) => (s.tur === 'durum' && s.durum.durum === 'hata' ? s.durum.kod : s.tur))
    expect(ag.cagrilar.filter((c) => c.adres.includes('/token')).length).toBe(5)
    expect(kodlar.filter((k) => k === 'cok-deneme').length).toBe(4)
    expect(kodlar.filter((k) => k === 'giris').length).toBe(4)
    const once = ag.cagrilar.length
    expect(await girisYap(form(), t.bag)).toEqual(HATA('cok-deneme'))
    expect(ag.cagrilar.length).toBe(once)
  })

  it('EŞZAMANLILIK: ağ/5xx arızasında rezervasyon bırakılır (arıza hak yemez); paralel arızalardan sonra 5 yanlış deneme hakkı tam', async () => {
    let yanit: () => Response = () => gotrueHatasi(503, 'unexpected_failure')
    sahteAgKur(() => yanit())
    const t = kur()
    await Promise.all(Array.from({ length: 5 }, () => girisYap(form(), t.bag)))
    yanit = yanlisSifre
    expect(await dene(t, 5)).toEqual(['giris', 'giris', 'giris', 'giris', 'cok-deneme'])
  })

  it('EŞZAMANLILIK: istemci kurulamazsa (ortam eksik) rezervasyon bırakılır', async () => {
    sahteAgKur(yanlisSifre)
    const t = kur({
      istemci: () => {
        throw new Error('ortam yok')
      },
    })
    for (let i = 0; i < 8; i++) expect(await girisYap(form(), t.bag)).toEqual(HATA('sunucu'))
  })

  it('ağ ve 5xx arızaları SAYILMAZ: 6 arıza sonrası kilit yok ve doğru şifre girer', async () => {
    let yanit: () => Response = () => gotrueHatasi(503, 'unexpected_failure')
    sahteAgKur(() => yanit())
    const t = kur()
    expect(await dene(t, 6)).toEqual(['sunucu', 'sunucu', 'sunucu', 'sunucu', 'sunucu', 'sunucu'])
    yanit = basariYaniti
    expect((await girisYap(form(), t.bag)).tur).toBe('yonlendir')
  })

  it('sayaç anahtarı düz e-posta İÇERMEZ: `e1.` + opak özet, uzunluk sınırı altında, e-postaya göre kararlı ve ayırt edici', async () => {
    sahteAgKur(yanlisSifre)
    const t = kur()
    await dene(t, 2)
    await girisYap(form({ eposta: 'baska-kisi@example.test' }), t.bag)
    const hepsi = new Set(t.anahtarlar)
    expect(hepsi.size).toBe(2)
    for (const a of hepsi) {
      expect(a).toMatch(/^e1\.[A-Za-z0-9_-]{43}$/)
      expect(a.length).toBeLessThanOrEqual(ANAHTAR_UZUNLUK_USTSINIR)
      for (const parca of ['ci-kullanici', 'baska-kisi', 'example', '@']) expect(a).not.toContain(parca)
    }
    expect(t.depo.boyut(EPOSTA_KILIDI.uc)).toBe(2)
  })

  it('anahtar imza anahtarına bağlıdır: başka sırla aynı e-posta başka özet verir', () => {
    const a = epostaKilitAnahtari('kisi@example.test', isaretAnahtari(TEST_ISARET_ANAHTARI))
    const b = epostaKilitAnahtari('kisi@example.test', isaretAnahtari('baska-bir-test-anahtari-yalniz-ci-icin-9876543210'))
    expect(a).not.toBeNull()
    expect(a).not.toBe(b)
    expect(epostaKilitAnahtari('kisi@example.test', isaretAnahtari(TEST_ISARET_ANAHTARI))).toBe(a)
    expect(epostaKilitAnahtari('kisi@example.test', null)).toBeNull()
    expect(epostaKilitAnahtari('', isaretAnahtari(TEST_ISARET_ANAHTARI))).toBeNull()
  })

  it('imza anahtarı yok ya da kısa: giriş REDDEDİLİR (`sunucu`), GoTrue ÇAĞRILMAZ, günlüğe sebep yazılır (kapalı karar)', async () => {
    for (const ham of [undefined, 'kisa']) {
      const ag = sahteAgKur(basariYaniti)
      const t = kur({ isaretAnahtariHam: ham })
      expect(await girisYap(form(), t.bag)).toEqual(HATA('sunucu'))
      expect(ag.cagrilar).toEqual([])
      expect(t.ipucular).toEqual([])
    }
    expect(vi.mocked(gunluk)).toHaveBeenCalledWith('uyari', 'auth-giris-eposta-kilidi-anahtari-yok')
  })

  it('kilit kurulunca sabit olay günlüğe yazılır (tek kez); günlükte e-posta, özet ya da anahtar YOK', async () => {
    sahteAgKur(yanlisSifre)
    const t = kur()
    await dene(t, 4)
    expect(vi.mocked(gunluk).mock.calls.filter((c) => c[1] === 'auth-giris-eposta-kilitlendi')).toHaveLength(0)
    await dene(t, 1)
    await dene(t, 3)
    const cagrilar = vi.mocked(gunluk).mock.calls.filter((c) => c[1] === 'auth-giris-eposta-kilitlendi')
    expect(cagrilar).toEqual([['uyari', 'auth-giris-eposta-kilitlendi']])
    const hepsi = JSON.stringify(vi.mocked(gunluk).mock.calls)
    expect(hepsi).not.toMatch(/ci-kullanici|example\.test/)
    for (const anahtar of t.anahtarlar) expect(hepsi).not.toContain(anahtar)
  })

  it('liste okunamayınca oturum kapatma `error` döndürürse günlüğe yazılır (yalnız hata kodu); çerezler yine silinir ve sonuç `sunucu`', async () => {
    sahteAgKur((adres) => (adres.includes('/logout') ? gotrueHatasi(500, 'unexpected_failure') : basariYaniti()))
    const t = kur({ hesapListesiOku: async () => ({ tur: 'hata' }) })
    expect(await girisYap(form(), t.bag)).toEqual(HATA('sunucu'))
    const kapanmadi = vi.mocked(gunluk).mock.calls.filter((c) => c[1] === 'auth-giris-liste-oturum-kapanmadi')
    expect(kapanmadi).toHaveLength(1)
    expect(JSON.stringify(kapanmadi)).not.toMatch(/ci-kullanici|example\.test|Gizli-Sifre/)
  })

  it('şifre sıfırlama yolu kilit SIRASINDA açıktır: bağlantı istenir ve yanıt `gonderildi`', async () => {
    const ag = sahteAgKur((adres) => (adres.includes('/recover') ? Response.json({}) : yanlisSifre()))
    const t = kur()
    await dene(t, 5)
    expect(await girisYap(form(), t.bag)).toEqual(HATA('cok-deneme'))
    expect(await sifremiUnuttum(form(), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'gonderildi' } })
    expect(ag.cagrilar.some((c) => c.adres.includes('/recover'))).toBe(true)
  })

  it('şifre yenileme başarısı kilidi AÇAR (kasıtlı kilitleme mağduru yeni şifreyle hemen girebilir)', async () => {
    const ag = sahteAgKur((adres, _g, yontem) => {
      if (adres.endsWith('/user') && yontem === 'GET') return Response.json({ id: KULLANICI, email: EPOSTA, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' })
      if (adres.endsWith('/user') && yontem === 'PUT') return oturumSonrasiYaniti()
      if (adres.includes('/logout')) return new Response(null, { status: 204 })
      return yanlisSifre()
    })
    const t = kur({ kurtarmaCerezi: isaretUret() }, oturumCerezi())
    await dene(t, 5)
    expect(await girisYap(form(), t.bag)).toEqual(HATA('cok-deneme'))
    expect(await sifreYenile(form(), t.bag)).toEqual({ tur: 'durum', durum: { durum: 'basari' } })
    const once = ag.cagrilar.length
    expect(await girisYap(form(), t.bag)).toEqual(HATA('giris'))
    expect(ag.cagrilar.length).toBeGreaterThan(once)
  })

  it('şifre yenileme başarısızsa kilit AÇILMAZ', async () => {
    sahteAgKur((adres, _g, yontem) => {
      if (adres.endsWith('/user') && yontem === 'GET') return Response.json({ id: KULLANICI, email: EPOSTA, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' })
      if (adres.endsWith('/user') && yontem === 'PUT') return gotrueHatasi(422, 'weak_password')
      return yanlisSifre()
    })
    const t = kur({ kurtarmaCerezi: isaretUret() }, oturumCerezi())
    await dene(t, 5)
    expect(await sifreYenile(form(), t.bag)).toEqual(HATA('kural'))
    expect(await girisYap(form(), t.bag)).toEqual(HATA('cok-deneme'))
  })
})
