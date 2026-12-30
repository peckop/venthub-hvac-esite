import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import AnaSayfa from '@/app/[lang]/(vitrin)/page'
import { bantAyariDilden } from '@/components/kabuk/dilden-metin'
import { SiteShell } from '@/components/kabuk/site-shell'

/**
 * URN-212 D3: ana sayfada mekân (mahal) seçimi, prototip `AnaSayfa.dc.html` ile aynı davranış. `page.tsx` GERÇEK sayfadır; sahte olan yalnız
 * `next/navigation` ve katalog yükleyicileri (DB). Mahal verisinin bileşimi (`mahalVerisi`), seçim kuralları ve istemci ucu GERÇEKTİR; tarayıcı
 * geçmişi ve deposu jsdom'unkidir. Beklenen metin ve sayılar düz yazıdır (bağımsız kaynak: aşağıdaki fikstür ve sözlük).
 * Fikstür: iki bina (Konut: Banyo ve tuvalet 4 kart, Mutfak ve kanal 10 kart; Ofis ve ticari: tek şerit 3 kart), iki mekân (banyo, mutfak).
 */
const sahte = vi.hoisted(() => ({
  // Sayfa modülleri bu yükleyicileri de içe alır; ana sayfa yalnız aşağıdakileri çağırır (yeni gerçek bağlama: `anasayfa-yukleyiciler.ts`).
  kategoriYukle: vi.fn(),
  aileYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  modelAdresiyleYukle: vi.fn(),
  kategoriAgaciYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  aileModelleriYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
  kategoriModelSayilariYukle: vi.fn(),
  mahalListesiYukle: vi.fn(),
  mahalParcalariYukle: vi.fn(),
  uygulamaBolumleriYukle: vi.fn(),
  bolumKalemleriYukle: vi.fn(),
  aileUygulamaEtiketleriYukle: vi.fn(),
  yayindakiSerilerYukle: vi.fn(),
  rehberListesiYukle: vi.fn(),
  rehberAileBaglariYukle: vi.fn(),
  markaListesiYukle: vi.fn(),
  modelGorselleriYukle: vi.fn(),
  fotografliModellerYukle: vi.fn(),
  seriGorselYollariYukle: vi.fn(),
  push: vi.fn(),
  bolumeKaydir: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: sahte.push }),
  usePathname: () => '/tr',
}))
// Kaydırma yardımcısı gerçek kayan kap ve ölçü ister (jsdom'da yok): çağrıldığı yer ve hedef ölçülür.
vi.mock('@/components/ds/shell/SectionRail', async (asil) => ({ ...(await asil<typeof import('@/components/ds/shell/SectionRail')>()), bolumeKaydir: sahte.bolumeKaydir }))

const ozellik = (lang: string) => ({ params: Promise.resolve({ lang }) })

function kategori(o: Record<string, unknown>) {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [],
    sira: 0, cocuklar: [], ...o,
  }
}
function aile(o: Record<string, unknown>) {
  return {
    id: 'a', marka_id: null, kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null,
    sira: 0, ...o,
  }
}
function modeller(seri: string, n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `${seri}-m${i + 1}`, aile_id: `a-${seri}`, sku: `${seri.toUpperCase()}-${i + 1}`, model_kodu: null, ad_tr: `${seri} model ${i + 1}`,
    ad_en: `${seri} model ${i + 1}`, kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: null, slug_en: null, teknik: {}, teklif_modu: true,
  }))
}
function mahal(kod: string, tip: string, o: Record<string, unknown>) {
  return { id: `h-${kod}`, kod, tip, mekanlar: [], baslik_tr: null, baslik_en: null, alt_tr: null, alt_en: null, hikaye_metin_tr: null, hikaye_metin_en: null, ...o }
}
const marka = (id: string, slug: string, ad: string) => ({
  id, kod: slug, slug, ad, grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null, yetkili_distributor: false,
  web_url: null, logo_yol: `https://medya.venthub.com.tr/${slug}.png`, foto_yollari: [], sira: 1,
})

const AGAC = [
  kategori({ id: 'k-ticari', kod: 'ticari-fan', ad_tr: 'Ticari ve Endüstriyel Fanlar', ad_en: 'Commercial and Industrial Fans', slug_tr: 'ticari-ve-endustriyel-fanlar', slug_en: 'commercial-and-industrial-fans', cocuklar: [kategori({ id: 'k-kanal', ust_id: 'k-ticari', kademe: 2, kod: 'duct-fans' })] }),
  kategori({ id: 'k-konut', kod: 'konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products', cocuklar: [kategori({ id: 'k-banyo', ust_id: 'k-konut', kademe: 2, kod: 'bathroom-toilet-fans' })] }),
  kategori({ id: 'k-igk', kod: 'igk', ad_tr: 'Isı Geri Kazanım Cihazları', ad_en: 'Heat Recovery Units', slug_tr: 'isi-geri-kazanim-cihazlari', slug_en: 'heat-recovery-units', cocuklar: [kategori({ id: 'k-hrv', ust_id: 'k-igk', kademe: 2, kod: 'ducted-central-hrv' })] }),
]
const SERILER = [
  aile({ id: 'a-avens', kod: 'avens-hiz-anahtarlari', kategori_id: 'k-kanal', marka_id: 'mk-vortice', ad_tr: 'AVenS Hız Anahtarları', ad_en: 'AVenS Speed Switches' }),
  aile({ id: 'a-punto', kod: 'punto', kategori_id: 'k-banyo', marka_id: 'mk-vortice' }),
  aile({ id: 'a-phantom', kod: 'phantom', kategori_id: 'k-hrv', marka_id: 'mk-seat' }),
]
const MODELLER: Record<string, unknown[]> = { 'a-avens': modeller('avens', 12), 'a-punto': modeller('punto', 4), 'a-phantom': modeller('phantom', 3) }

const ALANLAR = [
  { id: 'u-konut', kod: 'konut', kume_id: null, sira: 0, ad_tr: 'Konut', ad_en: 'Residential', adres_tr: null, adres_en: null },
  { id: 'u-ofis', kod: 'ticari-alan-ofis', kume_id: null, sira: 1, ad_tr: 'Ofis', ad_en: 'Office', adres_tr: null, adres_en: null },
]
const BOLUMLER = [
  { id: 'bo-banyo', alan_id: 'u-konut', kod: 'banyo', sira: 0, ad_tr: 'Banyo ve tuvalet', ad_en: 'Bathroom and toilet', kural_etiket: 'konut', kural_tur: ['bathroom-toilet-fans'], ana_sayfa: true },
  { id: 'bo-kanal', alan_id: 'u-konut', kod: 'kanal', sira: 1, ad_tr: 'Mutfak ve kanal', ad_en: 'Kitchen and duct', kural_etiket: 'konut', kural_tur: ['duct-fans'], ana_sayfa: true },
  { id: 'bo-ofis', alan_id: 'u-ofis', kod: 'igk', sira: 0, ad_tr: 'Isı geri kazanım', ad_en: 'Heat recovery', kural_etiket: 'ticari-alan-ofis', kural_tur: ['ducted-central-hrv'], ana_sayfa: true },
]
const ETIKETLER = [
  { id: 'e-1', aile_id: 'a-punto', alan_id: 'u-konut' },
  { id: 'e-2', aile_id: 'a-avens', alan_id: 'u-konut' },
  { id: 'e-3', aile_id: 'a-phantom', alan_id: 'u-ofis' },
]
const MAHALLER = [
  mahal('konut', 'bina', { ad_tr: 'Konut', ad_en: 'Homes', mekanlar: ['banyo-tuvalet', 'mutfak'], baslik_tr: 'Konutta doğru model', baslik_en: 'The right model for homes', alt_tr: 'Banyo, mutfak ve oda havalandırması.', alt_en: 'Bathroom, kitchen and room ventilation.' }),
  mahal('ofis-ticari', 'bina', { ad_tr: 'Ofis ve ticari', ad_en: 'Office and commercial' }),
  mahal('banyo-tuvalet', 'mekan', { ad_tr: 'Banyo ve tuvalet', ad_en: 'Bathroom and toilet', baslik_tr: 'Banyoda doğru fan', baslik_en: 'The right bathroom fan', hikaye_metin_tr: 'Nem ve koku için sessiz çözümler.', hikaye_metin_en: 'Quiet answers to humidity and odour.' }),
  mahal('mutfak', 'mekan', { ad_tr: 'Mutfak', ad_en: 'Kitchen' }),
]
const PARCALAR = [
  { id: 'p1', mahal_id: 'h-konut', bolum_id: 'bo-banyo', sira: 0 },
  { id: 'p2', mahal_id: 'h-konut', bolum_id: 'bo-kanal', sira: 1 },
  { id: 'p3', mahal_id: 'h-ofis-ticari', bolum_id: 'bo-ofis', sira: 0 },
  { id: 'p4', mahal_id: 'h-banyo-tuvalet', bolum_id: 'bo-banyo', sira: 0 },
  { id: 'p5', mahal_id: 'h-mutfak', bolum_id: 'bo-kanal', sira: 0 },
]

function varsayilanYukleyiciler() {
  sahte.kategoriAgaciYukle.mockResolvedValue(AGAC)
  sahte.kategoriSerileriYukle.mockImplementation(async (id: string) => SERILER.filter((s) => s.kategori_id === id))
  sahte.aileModelleriYukle.mockImplementation(async (id: string) => MODELLER[id] ?? [])
  sahte.modelGorselleriYukle.mockImplementation(async (modelId: string) => [
    { id: `g-${modelId}`, model_id: modelId, yol: `https://medya.venthub.com.tr/${modelId}.webp`, foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null },
  ])
  sahte.markaListesiYukle.mockResolvedValue([marka('mk-vortice', 'vortice', 'Vortice'), marka('mk-seat', 'seat', 'SEAT')])
  sahte.fotografliModellerYukle.mockResolvedValue(Object.values(MODELLER).flat().map((m) => (m as { id: string }).id))
  sahte.kategoriModelSayilariYukle.mockResolvedValue([
    { kategori_id: 'k-ticari', model_sayisi: 1200, kapak_gorsel_yol: null },
    { kategori_id: 'k-konut', model_sayisi: 106, kapak_gorsel_yol: null },
  ])
  sahte.mahalListesiYukle.mockResolvedValue(MAHALLER)
  sahte.mahalParcalariYukle.mockResolvedValue(PARCALAR)
  sahte.uygulamaBolumleriYukle.mockResolvedValue(BOLUMLER)
  sahte.bolumKalemleriYukle.mockResolvedValue([])
  sahte.uygulamaAlanlariYukle.mockResolvedValue(ALANLAR)
  sahte.aileUygulamaEtiketleriYukle.mockResolvedValue(ETIKETLER)
  sahte.yayindakiSerilerYukle.mockResolvedValue(SERILER)
  sahte.seriGorselYollariYukle.mockResolvedValue([])
  sahte.rehberListesiYukle.mockResolvedValue([])
  sahte.rehberAileBaglariYukle.mockResolvedValue([])
}

beforeEach(() => {
  vi.resetAllMocks()
  varsayilanYukleyiciler()
  window.sessionStorage.clear()
  // Açılış ekranı (oturumda bir kez) bu dosyanın konusu değil: görüldü say.
  window.sessionStorage.setItem('vh-acilis-oturum', '1')
  window.localStorage.clear()
  window.history.replaceState(null, '', '/tr')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const bolumler = () => [...document.querySelectorAll('main#icerik > div > section')]
const bolumTurleri = () => bolumler().map((b) => b.getAttribute('data-as'))
const serit = (id: string) => document.getElementById(id)
const kartSayisi = (id: string) => serit(id)?.querySelectorAll(':scope > [data-kart]').length
const adres = () => window.location.pathname + window.location.search
const h1 = () => screen.getByRole('heading', { level: 1 }).textContent
const mekanSekmeleri = () => within(screen.getByRole('navigation', { name: 'Mekân' }))
const seciliSekme = () => [...document.querySelectorAll('nav[aria-label="Mekân"] a[aria-current="true"]')].map((a) => a.textContent)
const cipGrubu = (etiket: string) => screen.getByRole('group', { name: etiket })
const seciliCip = (etiket: string) => [...cipGrubu(etiket).querySelectorAll('a[aria-current="true"]')].map((a) => a.textContent)
/** jsdom gezinmeyi uygulamaz; tıklamanın tarayıcıya bırakılıp bırakılmadığı (engellenmedi) okunur, sonra engellenir. */
function tikla(oge: Element, ek: MouseEventInit = {}): boolean {
  let engellendi = false
  const yakala = (e: Event) => {
    engellendi = e.defaultPrevented
    e.preventDefault()
  }
  window.addEventListener('click', yakala)
  fireEvent.click(oge, ek)
  window.removeEventListener('click', yakala)
  return engellendi
}

describe('Genel (varsayılan): bugünkü düzen + kapak', () => {
  it('sunucu çıktısı HER ZAMAN Genel: kapak h1, mekân sekmeleri (Genel + 2 bina), Genel ürün şeritleri; mahal şeridi yok — adreste ?mekan= olsa bile', async () => {
    window.history.replaceState(null, '', '/tr?mekan=konut')
    const html = renderToString(await AnaSayfa(ozellik('tr')))
    expect(html).toContain('Havalandırmada doğru model, tek seferde teklif.')
    expect(html).toContain('as-g-ticari-fan')
    expect(html).not.toContain('as-m-')
    // Sekme bağlantısı mahal sayfasıdır (URN-262 AN-26); `?mekan=` süzgeci tıklamada kurulur.
    expect(html).toContain('href="/tr/uygulama-alanlari/konut-havalandirmasi"')
    expect(html).toContain('href="/tr/uygulama-alanlari/ofis-ve-ticari-bina-havalandirmasi"')
    expect(html).not.toContain('olmayan')
  })

  it('kapak: tek h1; alt yazı sayılarla ("2 markanın 1.306 modelini ..."); sekmeler Genel, Konut, Ofis ve ticari; Genel seçili; çipler "Sık aranan:"', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(h1()).toBe('Havalandırmada doğru model, tek seferde teklif.')
    expect(document.querySelector('[data-as="kim"]')?.textContent).toContain('2 markanın 1.306 modelini teknik veriyle karşılaştırın')
    expect([...document.querySelectorAll('nav[aria-label="Mekân"] a')].map((a) => a.textContent)).toEqual(['Genel', 'Konut', 'Ofis ve ticari'])
    expect(seciliSekme()).toEqual(['Genel'])
    expect([...cipGrubu('Sık aranan:').querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Banyo ve tuvalet', 'Mutfak'])
    expect(bolumTurleri()).toEqual(['adim', 'marka', 'grup1', 'grup', 'grup'])
    expect([...document.querySelectorAll('[data-serit]')].map((s) => s.id)).toEqual(['as-g-ticari-fan', 'as-g-konut', 'as-g-igk'])
  })

  it('sekmeler ve çipler GERÇEK bağlantıdır (JS yokken sunucu çıktısı yine Genel): Genel "?", bina ve mekân prototipteki gibi MAHAL SAYFASI (rota tablosu; ctrl-tık oraya gider), tıklama ?mekan= süzgecini kurar (URN-262 AN-26)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect([...document.querySelectorAll('nav[aria-label="Mekân"] a')].map((a) => a.getAttribute('href'))).toEqual([
      '?',
      '/tr/uygulama-alanlari/konut-havalandirmasi',
      '/tr/uygulama-alanlari/ofis-ve-ticari-bina-havalandirmasi',
    ])
    expect([...cipGrubu('Sık aranan:').querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/tr/uygulama-alanlari/banyo-havalandirmasi',
      '/tr/uygulama-alanlari/mutfak-havalandirmasi',
    ])
    // Düz tık sayfayı yenilemez: süzgeç kurulur, mekân izi oturuma yazılır (AN-35).
    const konut = mekanSekmeleri().getByRole('link', { name: 'Konut' })
    expect(tikla(konut)).toBe(true)
    expect(adres()).toBe('/tr?mekan=konut')
    expect(JSON.parse(window.sessionStorage.getItem('vh-mekan') ?? 'null')).toEqual({ id: 'konut', ad: 'Konut', dil: 'tr' })
    fireEvent.click(mekanSekmeleri().getByRole('link', { name: 'Genel' }))
    expect(window.sessionStorage.getItem('vh-mekan')).toBeNull()
  })

  it('sunucu HTML\'i ile istemcinin ilk çizimi aynıdır (hidrasyon uyarısı yok); adreste ?mekan= varsa sonra mahale döner', async () => {
    window.history.replaceState(null, '', '/tr?mekan=konut')
    const agac = await AnaSayfa(ozellik('tr'))
    const sunucu = document.createElement('div')
    document.body.appendChild(sunucu)
    sunucu.innerHTML = renderToString(agac)
    const hata = vi.spyOn(console, 'error').mockImplementation(() => {})
    await act(async () => {
      hydrateRoot(sunucu, agac)
    })
    expect(hata.mock.calls.filter((c) => /hydrat|did not match|mismatch/i.test(String(c[0])))).toEqual([])
    hata.mockRestore()
    expect(sunucu.querySelector('h1')?.textContent).toBe('Konutta doğru model')
    expect(sunucu.querySelector('#as-g-konut')).toBeNull()
    expect(sunucu.querySelector('#as-m-konut-banyo')).not.toBeNull()
    sunucu.remove()
  })
})

describe('mahal seçimi: adres, depo ve sekme', () => {
  it('?mekan=konut açılışı: kapak mahalin başlığı ve alt yazısı; mahal şeritleri parça sırasıyla (4 ve 10 kart); Genel şeritleri gizli; sıra: şeritler, Markalar, Nasıl teklif alınır', async () => {
    window.history.replaceState(null, '', '/tr?mekan=konut')
    render(await AnaSayfa(ozellik('tr')))
    expect(h1()).toBe('Konutta doğru model')
    expect(document.querySelector('[data-as="kim"]')?.textContent).toContain('Banyo, mutfak ve oda havalandırması.')
    expect([...document.querySelectorAll('[data-serit]')].map((s) => s.id)).toEqual(['as-m-konut-banyo', 'as-m-konut-kanal'])
    expect(kartSayisi('as-m-konut-banyo')).toBe(4)
    expect(kartSayisi('as-m-konut-kanal')).toBe(10)
    expect(document.querySelector('[id^="as-g-"]')).toBeNull()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Banyo ve tuvalet', 'Mutfak ve kanal', 'Markalar', 'Nasıl teklif alınır'])
    expect(bolumTurleri()).toEqual(['grup1', 'grup', 'marka', 'adim'])
    expect(seciliSekme()).toEqual(['Konut'])
    // "Tüm ürün ağacı →" Genel'e özgüdür.
    expect(screen.queryAllByRole('link', { name: 'Tüm ürün ağacı →' })).toHaveLength(0)
  })

  it('mahal şeridinin başlığında "Tümü →" ve altında "Konut için tüm çözümler →": ikisi de mahalin rota tablosundaki sayfası; "#" yok; sıra şeritler, düğme, Markalar', async () => {
    window.history.replaceState(null, '', '/tr?mekan=konut')
    render(await AnaSayfa(ozellik('tr')))
    const tumu = screen.getAllByRole('link', { name: /^Tümü:/ })
    expect(tumu.map((a) => a.getAttribute('aria-label'))).toEqual(['Tümü: Banyo ve tuvalet', 'Tümü: Mutfak ve kanal'])
    expect(tumu.map((a) => a.getAttribute('href'))).toEqual(['/tr/uygulama-alanlari/konut-havalandirmasi', '/tr/uygulama-alanlari/konut-havalandirmasi'])
    const dugme = screen.getByRole('link', { name: 'Konut için tüm çözümler →' })
    expect(dugme.getAttribute('href')).toBe('/tr/uygulama-alanlari/konut-havalandirmasi')
    const marka = screen.getByRole('heading', { level: 2, name: 'Markalar' })
    expect(dugme.compareDocumentPosition(marka) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.querySelector('a[href="#"]')).toBeNull()
  })

  it('mekân seçiliyken bağlantılar mekânın kendi sayfasıdır; İngilizce düğme metni ve adres İngilizce', async () => {
    window.history.replaceState(null, '', '/en?mekan=banyo-tuvalet')
    render(await AnaSayfa(ozellik('en')))
    const dugme = screen.getByRole('link', { name: 'All solutions for Bathroom and toilet →' })
    expect(dugme.getAttribute('href')).toBe('/en/applications/bathroom-ventilation')
  })

  it('?mekan= ile AÇILIŞ depoyu yazmaz (paylaşılan bağlantı son seçimi ezmez); tıklama yazar', async () => {
    window.localStorage.setItem('vh-mahal', 'ofis-ticari')
    window.history.replaceState(null, '', '/tr?mekan=konut')
    render(await AnaSayfa(ozellik('tr')))
    expect(h1()).toBe('Konutta doğru model')
    expect(window.localStorage.getItem('vh-mahal')).toBe('ofis-ticari')
    fireEvent.click(mekanSekmeleri().getByRole('link', { name: 'Ofis ve ticari' }))
    expect(window.localStorage.getItem('vh-mahal')).toBe('ofis-ticari')
    fireEvent.click(mekanSekmeleri().getByRole('link', { name: 'Konut' }))
    expect(window.localStorage.getItem('vh-mahal')).toBe('konut')
  })

  it('öncelik: adres > depo > Genel; boş ?mekan= açıkça Genel; bilinmeyen kod Genel (sekme, şerit ve h1 Genel)', async () => {
    window.localStorage.setItem('vh-mahal', 'ofis-ticari')
    render(await AnaSayfa(ozellik('tr')))
    expect(h1()).toBe('Ofis ve ticari')
    expect(document.getElementById('as-m-ticari-alan-ofis-igk')).not.toBeNull()
    cleanup()
    window.history.replaceState(null, '', '/tr?mekan=konut')
    render(await AnaSayfa(ozellik('tr')))
    expect(h1()).toBe('Konutta doğru model')
    cleanup()
    window.history.replaceState(null, '', '/tr?mekan=')
    render(await AnaSayfa(ozellik('tr')))
    expect(h1()).toBe('Havalandırmada doğru model, tek seferde teklif.')
    expect(document.getElementById('as-g-konut')).not.toBeNull()
    cleanup()
    window.history.replaceState(null, '', '/tr?mekan=yok-boyle-mahal')
    render(await AnaSayfa(ozellik('tr')))
    expect(h1()).toBe('Havalandırmada doğru model, tek seferde teklif.')
    expect(seciliSekme()).toEqual(['Genel'])
    expect(bolumTurleri()).toEqual(['adim', 'marka', 'grup1', 'grup', 'grup'])
  })

  it('sekme tıklaması: sayfa yeniden yüklenmez (pushState), adres ?mekan=<kod>, h1 ve şeritler döner, seçili sekme işaretlenir; Genel sekmesi parametreyi kaldırır', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const uzunluk = window.history.length
    expect(tikla(mekanSekmeleri().getByRole('link', { name: 'Ofis ve ticari' }))).toBe(true)
    expect(adres()).toBe('/tr?mekan=ofis-ticari')
    expect(window.history.length).toBe(uzunluk + 1)
    expect(h1()).toBe('Ofis ve ticari')
    expect(seciliSekme()).toEqual(['Ofis ve ticari'])
    expect(kartSayisi('as-m-ticari-alan-ofis-igk')).toBe(3)
    expect(document.querySelector('[id^="as-g-"]')).toBeNull()
    fireEvent.click(mekanSekmeleri().getByRole('link', { name: 'Genel' }))
    expect(adres()).toBe('/tr')
    expect(h1()).toBe('Havalandırmada doğru model, tek seferde teklif.')
    expect(seciliSekme()).toEqual(['Genel'])
    expect(document.getElementById('as-g-konut')).not.toBeNull()
    expect(document.querySelector('[id^="as-m-"]')).toBeNull()
  })

  it('ctrl/cmd tık tarayıcıya bırakılır: seçim ve adres değişmez (yeni sekmede açılır)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect(tikla(mekanSekmeleri().getByRole('link', { name: 'Konut' }), { ctrlKey: true })).toBe(false)
    expect(adres()).toBe('/tr')
    expect(window.localStorage.getItem('vh-mahal')).toBeNull()
    expect(h1()).toBe('Havalandırmada doğru model, tek seferde teklif.')
  })

  it('geri tuşu (popstate): önceki seçime döner ve depo adresle eşitlenir', async () => {
    render(await AnaSayfa(ozellik('tr')))
    fireEvent.click(mekanSekmeleri().getByRole('link', { name: 'Konut' }))
    expect(h1()).toBe('Konutta doğru model')
    await act(async () => {
      window.history.replaceState(null, '', '/tr')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(h1()).toBe('Havalandırmada doğru model, tek seferde teklif.')
    expect(window.localStorage.getItem('vh-mahal')).toBe('')
    expect(document.getElementById('as-g-ticari-fan')).not.toBeNull()
  })
})

describe('prototip fV ve bant: şerit seçimi (URN-245)', () => {
  it('ana sayfa bloğunda olmayan büyük serilerin ilk modeli banttadır: Genel ve mahal şeritlerine girmez', async () => {
    sahte.uygulamaBolumleriYukle.mockResolvedValue(BOLUMLER.map((b) => ({ ...b, ana_sayfa: false })))
    render(await AnaSayfa(ozellik('tr')))
    // URN-422: ad sonu bölünmez boşlukla bağlanır (U+00A0); görünen metin boşluk türü dışında aynı.
    const genel = [...document.querySelectorAll('[data-serit]')].map((s) => s.textContent?.replace(/\u00a0/g, ' ')).join(' ')
    expect(genel).not.toMatch(/avens model 1(?![0-9])/)
    expect(genel).toMatch(/avens model 2(?![0-9])/)
    cleanup()
    window.history.replaceState(null, '', '/tr?mekan=konut')
    render(await AnaSayfa(ozellik('tr')))
    expect(kartSayisi('as-m-konut-banyo')).toBe(3)
    expect(serit('as-m-konut-banyo')?.textContent).not.toContain('punto model 1')
  })

  it('öne çıkan serinin ilk modeli (bant) hiçbir şeride girmez; SKU adlı seri fotoğrafı modelin fotoğrafı sayılır ve kapak olur', async () => {
    // Model türünde fotoğraf yok: yalnız AVENS-3 için SKU adlı seri fotoğrafı var, o model serisinin başına geçer.
    sahte.fotografliModellerYukle.mockResolvedValue([])
    sahte.seriGorselYollariYukle.mockResolvedValue([
      { model_id: 'avens-m3', yol: 'https://medya.venthub.com.tr/avens/AVENS-3.webp' },
      { model_id: 'punto-m2', yol: 'https://medya.venthub.com.tr/punto/0123456789abcdef.webp' },
    ])
    sahte.modelGorselleriYukle.mockResolvedValue([])
    window.history.replaceState(null, '', '/tr?mekan=konut')
    render(await AnaSayfa(ozellik('tr')))
    const ilkKart = serit('as-m-konut-kanal')?.querySelector('[data-kart]')?.textContent?.replace(/\u00a0/g, ' ')
    expect(ilkKart).toContain('avens model 3')
    expect(document.querySelector('[data-as="kim"] img')?.getAttribute('src')).toBe('https://medya.venthub.com.tr/avens/AVENS-3.webp')
  })
})

describe('mekân çipleri', () => {
  it('bina seçiliyken çipler o binanın mekânları ("Mekânlar:", mekanlar sırasıyla); mekân seçilince bina sekmesi KORUNUR, çip işaretlenir, kapak mekânın başlığı', async () => {
    window.history.replaceState(null, '', '/tr?mekan=konut')
    render(await AnaSayfa(ozellik('tr')))
    expect([...cipGrubu('Mekânlar:').querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Banyo ve tuvalet', 'Mutfak'])
    expect(seciliCip('Mekânlar:')).toEqual([])
    fireEvent.click(within(cipGrubu('Mekânlar:')).getByRole('link', { name: 'Banyo ve tuvalet' }))
    expect(adres()).toBe('/tr?mekan=banyo-tuvalet')
    expect(h1()).toBe('Banyoda doğru fan')
    // mekân kaydında alt yazı yoksa hikâye metni alt yazıdır (prototip: secM.alt || hikaye.metin)
    expect(document.querySelector('[data-as="kim"]')?.textContent).toContain('Nem ve koku için sessiz çözümler.')
    expect(seciliSekme()).toEqual(['Konut'])
    expect(seciliCip('Mekânlar:')).toEqual(['Banyo ve tuvalet'])
    expect([...document.querySelectorAll('[data-serit]')].map((s) => s.id)).toEqual(['as-m-konut-banyo'])
    expect(kartSayisi('as-m-konut-banyo')).toBe(4)
    expect(window.localStorage.getItem('vh-mahal')).toBe('banyo-tuvalet')
  })

  it('Genel\'den sık aranan çipine tıklamak bina açmaz: Genel sekmesi seçili kalır, çip satırı "Sık aranan:"; sonra bir bina açıp Genel\'e dönünce bina hatırlanmaz', async () => {
    render(await AnaSayfa(ozellik('tr')))
    fireEvent.click(within(cipGrubu('Sık aranan:')).getByRole('link', { name: 'Mutfak' }))
    expect(adres()).toBe('/tr?mekan=mutfak')
    expect(h1()).toBe('Mutfak')
    expect(seciliSekme()).toEqual(['Genel'])
    expect(seciliCip('Sık aranan:')).toEqual(['Mutfak'])
    expect(kartSayisi('as-m-konut-kanal')).toBe(10)
    fireEvent.click(mekanSekmeleri().getByRole('link', { name: 'Konut' }))
    fireEvent.click(mekanSekmeleri().getByRole('link', { name: 'Genel' }))
    fireEvent.click(within(cipGrubu('Sık aranan:')).getByRole('link', { name: 'Banyo ve tuvalet' }))
    expect(seciliSekme()).toEqual(['Genel'])
  })

  it('kapaktaki "Bu sayfadaki bölümler" kısayolu şeridin GÖVDESİNE kaydırır (prototip AN-32: hedef `data-serit` gövdesi; kaydırma yardımcısı o gövdeyle çağrılır)', async () => {
    window.history.replaceState(null, '', '/tr?mekan=konut')
    render(await AnaSayfa(ozellik('tr')))
    const kisayollar = within(screen.getByRole('navigation', { name: 'Bu sayfadaki bölümler:' }))
    expect(kisayollar.getAllByRole('button').map((b) => b.textContent)).toEqual(['Banyo ve tuvalet↓', 'Mutfak ve kanal↓'])
    fireEvent.click(kisayollar.getByRole('button', { name: /Mutfak ve kanal/ }))
    expect(sahte.bolumeKaydir).toHaveBeenCalledTimes(1)
    const hedef = sahte.bolumeKaydir.mock.calls[0]?.[0] as Element
    // TSR-324b: kimlik kart ızgarasındadır (`data-serit`), ama kaydırma hedefi onu saran BÖLÜM (başlık satırı) olur.
    expect(hedef.tagName).toBe('SECTION')
    const izgara = hedef.querySelector('#as-m-konut-kanal')
    expect(izgara?.hasAttribute('data-serit')).toBe(true)
  })
})

describe('İngilizce', () => {
  it('sekmeler, çipler, başlıklar ve kısayol etiketi İngilizce sözlük ve veriden; ad boş olan kayıt çizilmez', async () => {
    window.history.replaceState(null, '', '/en?mekan=konut')
    render(await AnaSayfa(ozellik('en')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('The right model for homes')
    expect([...document.querySelectorAll('nav[aria-label="Space"] a')].map((a) => a.textContent)).toEqual(['Overview', 'Homes', 'Office and commercial'])
    expect([...cipGrubu('Spaces:').querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Bathroom and toilet', 'Kitchen'])
    expect(screen.getByRole('navigation', { name: 'Sections on this page:' })).toBeDefined()
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Bathroom and toilet', 'Kitchen and duct', 'Brands', 'How to get a quote'])
  })
})

describe('veri yok ya da eksik: boş kutu çizilmez, Genel bozulmaz', () => {
  it('mahal tabloları boşken sekme ve çip çizilmez; kapak ve Genel düzeni aynı; ?mekan= yok sayılır', async () => {
    sahte.mahalListesiYukle.mockResolvedValue([])
    sahte.mahalParcalariYukle.mockResolvedValue([])
    window.history.replaceState(null, '', '/tr?mekan=konut')
    render(await AnaSayfa(ozellik('tr')))
    expect(screen.queryByRole('navigation', { name: 'Mekân' })).toBeNull()
    expect(screen.queryByRole('group', { name: /Sık aranan|Mekânlar/ })).toBeNull()
    expect(h1()).toBe('Havalandırmada doğru model, tek seferde teklif.')
    expect(bolumTurleri()).toEqual(['adim', 'marka', 'grup1', 'grup', 'grup'])
    expect(document.getElementById('as-g-konut')).not.toBeNull()
  })

  it('bir mahalin şeridi kalmadıysa (kartı yok) o mahal seçilince kapak gelir, boş şerit çizilmez', async () => {
    sahte.aileModelleriYukle.mockImplementation(async (id: string) => (id === 'a-phantom' ? [] : (MODELLER[id] ?? [])))
    window.history.replaceState(null, '', '/tr?mekan=ofis-ticari')
    render(await AnaSayfa(ozellik('tr')))
    expect(document.querySelector('[id^="as-m-"]')).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Bu sayfadaki bölümler:' })).toBeNull()
    expect(h1()).toBe('Ofis ve ticari')
  })

  it('model sayısı okunamadıysa kapak alt yazısı çizilmez ("0 modelini" yazılmaz)', async () => {
    sahte.kategoriModelSayilariYukle.mockResolvedValue([])
    render(await AnaSayfa(ozellik('tr')))
    expect(document.querySelector('[data-as="kim"]')?.textContent).not.toMatch(/modelini|\b0\b/)
  })

  it('mahal okuması düşerse sayfa düşer (hata yutulmaz; ISR son iyi sayfayı korur)', async () => {
    sahte.mahalListesiYukle.mockRejectedValue(new Error('mahal koptu'))
    await expect(AnaSayfa(ozellik('tr'))).rejects.toThrow('mahal koptu')
  })
})

describe('telefon (375): kapak ve mahal şeritleri', () => {
  it('telefon kipi kabuktan gelir: kapak mobil çizer, sekmeler yatay kayar, mahal şeridinde oklar çizilmez', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
    window.history.replaceState(null, '', '/tr?mekan=konut')
    const sayfa = await AnaSayfa(ozellik('tr'))
    const { container } = render(<SiteShell bant={bantAyariDilden('tr')}>{sayfa}</SiteShell>)
    expect(container.querySelector('[data-kabuk="vitrin"]')?.getAttribute('data-olcu')).toBe('mobil')
    expect(h1()).toBe('Konutta doğru model')
    const sekmeler = container.querySelector<HTMLElement>('nav[aria-label="Mekân"] > div')
    expect(sekmeler?.style.flexWrap).toBe('nowrap')
    expect(sekmeler?.style.overflowX).toBe('auto')
    expect(screen.queryAllByRole('button', { name: 'Sonraki' })).toHaveLength(0)
    expect(document.querySelectorAll('[data-serit]')).toHaveLength(2)
  })
})

describe('erişilebilirlik (axe)', () => {
  it('Genel ve mahal seçili iki durumda ihlal yok', async () => {
    const genel = render(await AnaSayfa(ozellik('tr')))
    expect((await axe(genel.container)).violations).toEqual([])
    cleanup()
    window.history.replaceState(null, '', '/tr?mekan=konut')
    const konut = render(await AnaSayfa(ozellik('tr')))
    expect((await axe(konut.container)).violations).toEqual([])
  }, 30000)
})
