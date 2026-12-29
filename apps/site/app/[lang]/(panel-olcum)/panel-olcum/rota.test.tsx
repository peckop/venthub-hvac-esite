import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, render, screen } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PanelOlcumDuzeni from './layout'
import PanelOlcumFirma from './ayarlar/firma/page'
import PanelOlcumOdemeKargo from './ayarlar/odeme-kargo/page'
import PanelOlcumSiteBilgileri from './ayarlar/site-bilgileri/page'
import PanelOlcumYasal from './ayarlar/yasal/page'
import PanelOlcumAramaMotoru from './arama-motoru/page'
import PanelOlcumGorseller from './gorseller/page'
import PanelOlcumAnaSayfaIcerigi from './katalog-icerigi/ana-sayfa/page'
import PanelOlcumBilgiMerkeziIcerigi from './katalog-icerigi/bilgi-merkezi/page'
import PanelOlcumFiyatlar from './fiyatlar/page'
import PanelOlcumIadeler from './iadeler/page'
import PanelOlcumKullanicilar from './kullanicilar/page'
import PanelOlcumKuponlar from './kuponlar/page'
import PanelOlcumMarkalar from './markalar/page'
import PanelOlcumOrtakListeler from './ayarlar/ortak-listeler/page'
import PanelOlcumMasa from './page'
import PanelOlcumPlanSayfasi from './plan/[kimlik]/page'
import PanelOlcumSayfalar from './sayfalar/page'
import PanelOlcumSiteSiparisleri from './site-siparisleri/page'
import PanelOlcumTeknikAlanlar from './teknik-alanlar/page'
import PanelOlcumUrunler from './urunler/page'
import PanelOlcumUrunKarti from './urunler/[kod]/page'
import PanelOlcumUrunlerIceAktar from './urunler/ice-aktar/page'
import PanelOlcumTalepler from './talepler/page'
import PanelOlcumUyeler from './uyeler/page'
import PanelOlcumYazilar from './yazilar/page'
import PanelOlcumYetkisiz from './yetkisiz/page'

/**
 * Panel ölçüm yolu (TSR-257 ek): üç kilit kapalıyken her rota 404; açıkken kabuk, menü (bağlantılar /panel-olcum altında), plan iskeleti ve
 * yetkisiz metin çizilir; üretim yetki kapısına bağımlılık YOK (kaynak taraması). Ağ yok, veritabanı yok.
 */
const durum = vi.hoisted(() => ({ host: 'localhost:3000' as string | null, yonlendirilen: null as string | null }))
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (ad: string) => (ad === 'host' ? durum.host : ad === 'x-forwarded-host' ? durum.yonlendirilen : null) }),
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  redirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
  usePathname: () => '/tr/panel-olcum/plan/s-rapor',
  useRouter: () => ({ yonlendir: () => {} }),
}))

function genislik(px: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (sorgu: string) => ({ matches: sorgu === '(max-width: 767px)' && px <= 767, media: sorgu, addEventListener: () => {}, removeEventListener: () => {} }),
  })
}

const params = (lang = 'tr') => Promise.resolve({ lang })
const planParams = (kimlik: string, lang = 'tr') => Promise.resolve({ lang, kimlik })

/** Her ölçüm giriş noktası: aynı kapı, aynı 404. */
const GIRISLER: ReadonlyArray<[string, () => Promise<unknown>]> = [
  ['layout', () => PanelOlcumDuzeni({ children: null, params: params() })],
  ['masa', () => PanelOlcumMasa()],
  ['plan', () => PanelOlcumPlanSayfasi({ params: planParams('s-rapor') })],
  ['yetkisiz', () => PanelOlcumYetkisiz({ params: params() })],
  ['yazilar', () => PanelOlcumYazilar({ params: params() })],
  ['talepler', () => PanelOlcumTalepler({ params: params(), searchParams: Promise.resolve({}) })],
  ['sayfalar', () => PanelOlcumSayfalar({ params: params() })],
  ['site-siparisleri', () => PanelOlcumSiteSiparisleri({ params: params() })],
  ['iadeler', () => PanelOlcumIadeler({ params: params() })],
  ['kuponlar', () => PanelOlcumKuponlar({ params: params() })],
  ['uyeler', () => PanelOlcumUyeler({ params: params() })],
  ['kullanicilar', () => PanelOlcumKullanicilar({ params: params(), searchParams: Promise.resolve({}) })],
  ['fiyatlar', () => PanelOlcumFiyatlar({ params: params() })],
  ['urunler', () => PanelOlcumUrunler({ params: params() })],
  ['urunler/[kod]', () => PanelOlcumUrunKarti({ params: Promise.resolve({ lang: 'tr', kod: 'ORNEK-A1-125' }), searchParams: Promise.resolve({}) })],
  ['urunler/ice-aktar', () => PanelOlcumUrunlerIceAktar({ params: params(), searchParams: Promise.resolve({}) })],
  ['markalar', () => PanelOlcumMarkalar({ params: params() })],
  ['teknik-alanlar', () => PanelOlcumTeknikAlanlar({ params: params() })],
  ['ayarlar/firma', () => PanelOlcumFirma({ params: params() })],
  ['ayarlar/odeme-kargo', () => PanelOlcumOdemeKargo({ params: params() })],
  ['ayarlar/yasal', () => PanelOlcumYasal({ params: params() })],
  ['ayarlar/site-bilgileri', () => PanelOlcumSiteBilgileri({ params: params() })],
  ['ayarlar/ortak-listeler', () => PanelOlcumOrtakListeler({ params: params(), searchParams: Promise.resolve({}) })],
  ['katalog-icerigi/ana-sayfa', () => PanelOlcumAnaSayfaIcerigi({ params: params() })],
  ['katalog-icerigi/bilgi-merkezi', () => PanelOlcumBilgiMerkeziIcerigi({ params: params() })],
  ['arama-motoru', () => PanelOlcumAramaMotoru({ params: params(), searchParams: Promise.resolve({}) })],
  ['gorseller', () => PanelOlcumGorseller({ params: params(), searchParams: Promise.resolve({}) })],
]

beforeEach(() => {
  genislik(1280)
  durum.host = 'localhost:3000'
  durum.yonlendirilen = null
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('VENTHUB_OLCUM_PANEL', '1')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

/** Sunucu (async) bileşenleri ağaçta çözer (veri bileşeni Suspense içindedir). */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

describe('kilitler kapalıyken her rota notFound', () => {
  it.each(GIRISLER)('%s: üretimde (NODE_ENV=production) değişken ve host doğru olsa bile 404', async (_ad, calistir) => {
    vi.stubEnv('NODE_ENV', 'production')
    await expect(calistir()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each(GIRISLER)('%s: değişken yok ya da yanlışsa 404', async (_ad, calistir) => {
    for (const deger of ['', '0', 'true']) {
      vi.stubEnv('VENTHUB_OLCUM_PANEL', deger)
      await expect(calistir(), deger).rejects.toThrow('NEXT_NOT_FOUND')
    }
    vi.unstubAllEnvs()
    vi.stubEnv('NODE_ENV', 'development')
    delete process.env.VENTHUB_OLCUM_PANEL
    await expect(calistir(), 'tanımsız').rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each(GIRISLER)('%s: host yerel değilse ya da vekil başlığı dışarıyı gösteriyorsa 404', async (_ad, calistir) => {
    for (const host of ['yeni.venthub.com.tr', 'localhost.evil.com', '192.168.1.5:3000', null]) {
      durum.host = host
      await expect(calistir(), String(host)).rejects.toThrow('NEXT_NOT_FOUND')
    }
    durum.host = 'localhost:3000'
    durum.yonlendirilen = 'yeni.venthub.com.tr'
    await expect(calistir()).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('kilitler açıkken', () => {
  it('layout: kabuk çizilir; menü bağlantıları (açık modülün sayfaları ve Masa; 58 sayfanın tamamı menu.test.ts\'te) /panel-olcum altında, gerçek /panel adresine giden yok', async () => {
    const { container } = render((await PanelOlcumDuzeni({ children: <main id="icerik">Sayfa</main>, params: params() })) as ReactElement)
    const baglantilar = Array.from(container.querySelectorAll('a[href]')).map((a) => a.getAttribute('href') ?? '')
    const panelBaglantilari = baglantilar.filter((h) => /\/panel(\/|$|-olcum)/.test(h))
    expect(panelBaglantilari.length).toBeGreaterThanOrEqual(2)
    for (const h of panelBaglantilari) expect(h.startsWith('/tr/panel-olcum'), h).toBe(true)
    expect(baglantilar).toContain('/tr/panel-olcum/plan/takip')
    expect(screen.getByText('Sayfa')).toBeTruthy()
  })

  it('layout: geçersiz dil 404', async () => {
    await expect(PanelOlcumDuzeni({ children: null, params: params('de') })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('plan sayfası: iskelet çizilir (kırıntı ve başlık); kurulu kimlik (talepler) yönlenmez, iskeleti çizilir', async () => {
    render((await PanelOlcumPlanSayfasi({ params: planParams('s-rapor') })) as ReactElement)
    expect(screen.getByRole('navigation')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).not.toBe('')
    cleanup()
    render((await PanelOlcumPlanSayfasi({ params: planParams('talepler') })) as ReactElement)
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('plan sayfası: bilinmeyen kimlik ölçüm girişine yönlenir, geçersiz dil 404', async () => {
    await expect(PanelOlcumPlanSayfasi({ params: planParams('yok') })).rejects.toThrow('NEXT_REDIRECT:/tr/panel-olcum')
    await expect(PanelOlcumPlanSayfasi({ params: planParams('constructor', 'en') })).rejects.toThrow('NEXT_REDIRECT:/en/panel-olcum')
    await expect(PanelOlcumPlanSayfasi({ params: planParams('s-rapor', 'de') })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yetkisiz hâl metni iki dilde sözlükten çizilir (ham anahtar değil)', async () => {
    render((await PanelOlcumYetkisiz({ params: params('tr') })) as ReactElement)
    expect(screen.getByRole('alert').textContent).toMatch(/yetkiniz yok/)
    cleanup()
    render((await PanelOlcumYetkisiz({ params: params('en') })) as ReactElement)
    expect(screen.getByRole('alert').textContent).toMatch(/do not have permission/)
  })

  it('yazılar: üretim gövdesi örnek veriyle çizilir (sahte istemci, ağ yok); geçersiz dil 404', async () => {
    render(await coz(await PanelOlcumYazilar({ params: params('tr') })))
    expect(await screen.findByText('Örnek rehber yazısı bir')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).not.toBe('')
    cleanup()
    await expect(PanelOlcumYazilar({ params: params('de') })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('talepler: üretim gövdesi örnek veriyle çizilir (sahte istemci, ağ yok); geçersiz dil 404', async () => {
    render(await coz(await PanelOlcumTalepler({ params: params('tr'), searchParams: Promise.resolve({}) })))
    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).not.toBe('')
    cleanup()
    await expect(
      PanelOlcumTalepler({ params: params('de'), searchParams: Promise.resolve({}) }),
    ).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('arama-motoru: iki bölüm de üretim gövdesiyle örnek veriden çizilir (SEO listesi boş değil; yönlendirme bölümü ?bolum ile); geçersiz dil 404', async () => {
    render(await coz(await PanelOlcumAramaMotoru({ params: params('tr'), searchParams: Promise.resolve({}) })))
    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).not.toBe('')
    expect((await screen.findAllByRole('status')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('alert'), 'okuma hatası ya da yetkisiz durumu çizilmemeli').toBeNull()
    const seoBasligi = screen.getByRole('heading', { level: 1 }).textContent
    cleanup()
    render(await coz(await PanelOlcumAramaMotoru({ params: params('tr'), searchParams: Promise.resolve({ bolum: 'yonlendirme' }) })))
    expect(screen.getByRole('heading', { level: 1 }).textContent, 'bölüm değişince başlık değişir').not.toBe(seoBasligi)
    cleanup()
    await expect(PanelOlcumAramaMotoru({ params: params('de'), searchParams: Promise.resolve({}) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('gorseller: üretim gövdesi örnek model görselleriyle çizilir (okuma tamam, hata durumu yok); geçersiz dil 404', async () => {
    render(await coz(await PanelOlcumGorseller({ params: params('tr'), searchParams: Promise.resolve({}) })))
    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).not.toBe('')
    expect(document.querySelector('[data-gorsel-ozet]'), 'özet satırı yalnız okuma "tamam" iken çizilir').not.toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    cleanup()
    await expect(PanelOlcumGorseller({ params: params('de'), searchParams: Promise.resolve({}) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each([
    ['urunler', () => PanelOlcumUrunler({ params: params('tr') }), () => PanelOlcumUrunler({ params: params('de') })],
    ['fiyatlar', () => PanelOlcumFiyatlar({ params: params('tr') }), () => PanelOlcumFiyatlar({ params: params('de') })],
    ['markalar', () => PanelOlcumMarkalar({ params: params('tr') }), () => PanelOlcumMarkalar({ params: params('de') })],
    ['teknik-alanlar', () => PanelOlcumTeknikAlanlar({ params: params('tr') }), () => PanelOlcumTeknikAlanlar({ params: params('de') })],
    ['ayarlar/firma', () => PanelOlcumFirma({ params: params('tr') }), () => PanelOlcumFirma({ params: params('de') })],
    ['ayarlar/odeme-kargo', () => PanelOlcumOdemeKargo({ params: params('tr') }), () => PanelOlcumOdemeKargo({ params: params('de') })],
    ['ayarlar/yasal', () => PanelOlcumYasal({ params: params('tr') }), () => PanelOlcumYasal({ params: params('de') })],
    ['ayarlar/site-bilgileri', () => PanelOlcumSiteBilgileri({ params: params('tr') }), () => PanelOlcumSiteBilgileri({ params: params('de') })],
    ['katalog-icerigi/ana-sayfa', () => PanelOlcumAnaSayfaIcerigi({ params: params('tr') }), () => PanelOlcumAnaSayfaIcerigi({ params: params('de') })],
    ['katalog-icerigi/bilgi-merkezi', () => PanelOlcumBilgiMerkeziIcerigi({ params: params('tr') }), () => PanelOlcumBilgiMerkeziIcerigi({ params: params('de') })],
  ])('%s: üretim gövdesi örnek veriyle çizilir (sahte istemci, ağ yok); geçersiz dil 404', async (_ad, tr, de) => {
    render(await coz(await tr()))
    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).not.toBe('')
    cleanup()
    await expect(de()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  describe('yazma ekranları (STS-115): gövde örnek veriyle çizilir, yazma düğmeleri çizilir ama ÇALIŞMAZ (eylem verilmez, hiçbir yazma çağrısı yok)', () => {
    it.each([
      ['site-siparisleri', () => PanelOlcumSiteSiparisleri({ params: params('tr') }), () => PanelOlcumSiteSiparisleri({ params: params('de') }), 'ORNEK-2026-001'],
      ['iadeler', () => PanelOlcumIadeler({ params: params('tr') }), () => PanelOlcumIadeler({ params: params('de') }), 'ORNEK-2026-001'],
      ['kuponlar', () => PanelOlcumKuponlar({ params: params('tr') }), () => PanelOlcumKuponlar({ params: params('de') }), 'ORNEK10'],
      ['uyeler', () => PanelOlcumUyeler({ params: params('tr') }), () => PanelOlcumUyeler({ params: params('de') }), 'Örnek Müşteri'],
      ['kullanicilar', () => PanelOlcumKullanicilar({ params: params('tr'), searchParams: Promise.resolve({}) }), () => PanelOlcumKullanicilar({ params: params('de'), searchParams: Promise.resolve({}) }), 'Örnek satış'],
    ])('%s: örnek kayıt görünür, tüm yazma düğmeleri devre dışı; geçersiz dil 404', async (_ad, tr, de, beklenen) => {
      render(await coz(await tr()))
      expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).not.toBe('')
      expect((await screen.findAllByText(new RegExp(beklenen))).length).toBeGreaterThan(0)
      // "Kullanıcı davet et" listede YOKTUR: turuncu ana düğmedir (Talepler'deki "Talep ekle" gibi), etkin görünür ve basılınca yalnız "Henüz açık değil" der;
      // hiçbir yazma çağrısı yapmadığı `bos-secenegi.test.tsx` kullanicilar bölümünde ölçülür. "Rol ekle" de aynıdır (OPS kararı 12-27, prototip: etkin görünür, basılınca
      // "Henüz açık değil"; `kalip-yuvalari.test.tsx` basılınca yazmadığını ölçer) ve bu yüzden yukarıdaki "devre dışı" süzgecinde YOKTUR.
      const yazmaDugmeleri = screen.queryAllByRole('button').filter((d) => /^(Kaydet|Durdur|Etkinleştir|Onayla|Reddet|\+ Yeni kupon|Hazırlanıyor|Teslim edildi|İptal|Yolda|Teslim alındı|Rolü kaydet|Askıya al)/.test(d.textContent?.trim() ?? ''))
      expect(yazmaDugmeleri.length, 'yazma düğmeleri çizilmeli (boş küme anlamsız geçer)').toBeGreaterThan(0)
      for (const d of yazmaDugmeleri) expect(d.hasAttribute('disabled'), d.textContent ?? '').toBe(true)
      cleanup()
      await expect(de()).rejects.toThrow('NEXT_NOT_FOUND')
    })
  })

  it('sayfalar: üretim gövdesi sabit sayfa listesini çizer (veri tabanı yok); geçersiz dil 404', async () => {
    render(await coz(await PanelOlcumSayfalar({ params: params('tr') })))
    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).not.toBe('')
    cleanup()
    await expect(PanelOlcumSayfalar({ params: params('de') })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('masa: boş ana alan', async () => {
    const { container } = render((await PanelOlcumMasa()) as ReactElement)
    expect(container.querySelector('main#icerik')).not.toBeNull()
  })
})

describe('kaynak taraması: üretim yetki kapısından bağımsız, üretim paketine koşulla girer', () => {
  const burasi = path.dirname(fileURLToPath(import.meta.url))
  const kok = path.resolve(burasi, '..', '..', '..', '..')
  const yorumsuz = (metin: string) => metin.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

  function kaynaklar(klasor: string): string[] {
    return readdirSync(klasor).flatMap((ad) => {
      if (ad === 'node_modules' || ad === '.next') return []
      const tam = path.join(klasor, ad)
      if (statSync(tam).isDirectory()) return kaynaklar(tam)
      return /\.(ts|tsx)$/.test(ad) && !/\.(test|e2e)\.(ts|tsx)$/.test(ad) ? [tam] : []
    })
  }

  const rotaDosyalari = kaynaklar(burasi)
  const kapiDosyalari = kaynaklar(path.join(kok, 'lib', 'panel-olcum'))

  it('rota dosyaları ve kapı bulundu (tarama kendini boşa geçemez)', () => {
    expect(rotaDosyalari.map((d) => path.relative(burasi, d).replace(/\\/g, '/')).sort()).toEqual(['arama-motoru/page.tsx', 'ayarlar/firma/page.tsx', 'ayarlar/odeme-kargo/page.tsx', 'ayarlar/ortak-listeler/page.tsx', 'ayarlar/site-bilgileri/page.tsx', 'ayarlar/yasal/page.tsx', 'fiyatlar/page.tsx', 'gorseller/page.tsx', 'iadeler/page.tsx', 'katalog-icerigi/ana-sayfa/page.tsx', 'katalog-icerigi/bilgi-merkezi/page.tsx', 'kullanicilar/page.tsx', 'kuponlar/page.tsx', 'layout.tsx', 'markalar/page.tsx', 'page.tsx', 'plan/[kimlik]/page.tsx', 'plan/page.tsx', 'sayfalar/page.tsx', 'site-siparisleri/page.tsx', 'talepler/page.tsx', 'teknik-alanlar/page.tsx', 'urun-iliskileri/page.tsx', 'urunler/[kod]/page.tsx', 'urunler/ice-aktar/page.tsx', 'urunler/page.tsx', 'uyeler/page.tsx', 'yazilar/page.tsx', 'yetkisiz/page.tsx'])
    expect(kapiDosyalari.length).toBeGreaterThan(0)
  })

  it('layout ve sayfalar panelKapisi çağırmaz ve lib/yetki içe almaz; kapı dosyası da almaz', () => {
    for (const dosya of [...rotaDosyalari, ...kapiDosyalari]) {
      const metin = yorumsuz(readFileSync(dosya, 'utf8'))
      expect(metin, dosya).not.toMatch(/panelKapisi/)
      expect(metin, dosya).not.toMatch(/lib\/yetki/)
    }
  })

  it('her rota dosyası: ilk iş satır içi NODE_ENV koşulu, ardından kapı dinamik içe alınır; statik içe alma yok', () => {
    for (const dosya of rotaDosyalari) {
      const metin = yorumsuz(readFileSync(dosya, 'utf8'))
      expect(metin, dosya).not.toMatch(/^import .*panel-olcum\/ortam/m)
      const govde = metin.slice(metin.indexOf('export default async function'))
      expect(govde, dosya).toMatch(
        /^export default async function [^\n]*\{\n\s*if \(process\.env\.NODE_ENV === 'production'\) notFound\(\)\n\s*const \{ panelOlcumKapisi \} = await import\('@\/lib\/panel-olcum\/ortam'\)\n\s*await panelOlcumKapisi\(\)/,
      )
    }
  })

  it('kapıyı rota grubu dışında kimse içe almaz (yalnız (panel-olcum), lib/panel-olcum ve Hesabım ölçüm grubu (hesap-olcum), STS-58; onun kaynak taraması hesap-olcum/rota.test.tsx\'te)', () => {
    const disarida: string[] = []
    for (const dosya of [...kaynaklar(path.join(kok, 'app')), ...kaynaklar(path.join(kok, 'lib')), ...kaynaklar(path.join(kok, 'components'))]) {
      if (dosya.includes(`${path.sep}panel-olcum${path.sep}`) || dosya.includes(`${path.sep}(panel-olcum)${path.sep}`) || dosya.includes(`${path.sep}(hesap-olcum)${path.sep}`)) continue
      if (/panel-olcum\/ortam/.test(yorumsuz(readFileSync(dosya, 'utf8')))) disarida.push(path.relative(kok, dosya))
    }
    expect(disarida).toEqual([])
  })

  it('kapı dosyası üretimi kendisi de reddeder ve tarayıcıya giden değişken adı kullanmaz', () => {
    const metin = yorumsuz(readFileSync(path.join(kok, 'lib', 'panel-olcum', 'ortam.ts'), 'utf8'))
    expect(metin).toMatch(/if \(ortam\.NODE_ENV === 'production'\) return false/)
    expect(metin).not.toMatch(/NEXT_PUBLIC_/)
  })
})
