import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { birimSatiriHam, diziyiKes, GIZLI_AYRINTI, type KayitliIstek, kullanimSatiriHam, sahteIstemci, type YanitSaglayici } from '@/lib/panel/ortak-listeler/test-destek'

import OrtakListelerSayfasi from './page'

/**
 * URN-413 B: panel › Ayarlar › Ortak listeler (salt okunur). Ağ yok: kapı ve kimlik sahte; Supabase istemcisi GERÇEK istemcidir, `fetch` sahte PostgREST'e yönlenir
 * (`lib/panel/ortak-listeler/test-destek.ts`). Okuma gerçek `olcuBirimleriniOku`dur: kayıt yok / tamam / okunamadı / yetkisiz ayrı durumlar çizilir.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const kimlik = vi.hoisted(() => vi.fn<() => Promise<{ oturumRolu: string | null; kiraciId: string | null; benimId: string | null }>>())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: kimlik }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/tr/panel/ayarlar/ortak-listeler',
}))

const KIRACI = '11111111-1111-4111-8111-111111111111'
let istekler: KayitliIstek[] = []

const BIRIMLER = [
  birimSatiriHam('metre', { ad_tr: 'Metre', ad_en: null }),
  birimSatiriHam('adet', { ad_tr: 'Adet', ad_en: 'Piece', tam_sayi: true }),
  birimSatiriHam('kutu', { ad_tr: 'Kutu', ad_en: 'Box', tam_sayi: true, pasif: true }),
]
const KULLANIMLAR = [kullanimSatiriHam('adet', 12), kullanimSatiriHam('metre', 1)]
const veriVar: YanitSaglayici = (istek) => (istek.kaynak === 'birim' ? diziyiKes(BIRIMLER, istek) : istek.kaynak === 'kullanim' ? diziyiKes(KULLANIMLAR, istek) : undefined)
const veriYok: YanitSaglayici = (istek) => (istek.kaynak === 'birim' ? diziyiKes([], istek) : undefined)

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir, sonra tek ağaç çizilir. */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseleriBul(dugum: ReactNode, bulunan: Array<ReactElement<{ fallback?: ReactNode }>> = []): Array<ReactElement<{ fallback?: ReactNode }>> {
  if (!isValidElement(dugum)) return bulunan
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) bulunan.push(el)
  for (const c of Children.toArray(el.props.children)) suspenseleriBul(c, bulunan)
  return bulunan
}

interface Secenek {
  sorgu?: Record<string, string>
  lang?: string
  rol?: string | null
  kiraci?: string | null
  saglayici?: YanitSaglayici
}

async function ac({ sorgu = {}, lang = 'tr', rol = 'super_admin', kiraci = KIRACI, saglayici = veriYok }: Secenek = {}) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(saglayici, istekler))
  kimlik.mockResolvedValue({ oturumRolu: rol, kiraciId: kiraci, benimId: 'k-1' })
  const el = await OrtakListelerSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })
  return render(await coz(el))
}

const kartlar = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('[data-ol-kart]'))

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  kimlik.mockReset()
  istekler = []
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
})
afterEach(() => cleanup())

describe('Ortak listeler sayfası: kapı ve dil', () => {
  it('kapı ilk ifadedir: fırlatırsa hiçbir şey çizilmez, dil okunmaz, istemci kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(OrtakListelerSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('kaynak: `await panelKapisi()` fonksiyonun ilk ifadesidir (params ve istemciden önce)', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'app/[lang]/(panel)/panel/ayarlar/ortak-listeler/page.tsx'), 'utf8')
    const govde = kaynak.slice(kaynak.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('supabaseSunucuIstemcisi()'))
  })

  it('bilinmeyen dil 404 verir', async () => {
    await expect(OrtakListelerSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: tek Suspense sınırı yalnız veri bölümünü sarar (başlık hemen gelir); etiketli iskelet', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci(veriYok, istekler))
    const el = await OrtakListelerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })
    const sinirlar = suspenseleriBul(el)
    expect(sinirlar).toHaveLength(1)
    render(<div>{sinirlar[0]?.props.fallback}</div>)
    expect(screen.getByLabelText('Liste yükleniyor…')).toBeTruthy()
  })
})

describe('Ortak listeler sayfası: kabuk ve kartlar', () => {
  it('kabuk: ortak liste sayfası kalıbı (ListeSayfasi), başlık ve alt satır sözlükten; "Ana sayfa /" kırıntısı panel ana sayfasına gider; Kaydet ve Vazgeç yok', async () => {
    await ac()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ortak listeler')
    expect(screen.getByText('Belgelerde ve kartlarda seçilen beş liste bir arada.')).toBeTruthy()
    const ana = document.querySelector('main#icerik') as HTMLElement
    expect(ana.getAttribute('style')).toContain('var(--bosluk-24)')
    const kirinti = screen.getByRole('link', { name: /Ana sayfa/ })
    expect(kirinti.getAttribute('href')).toBe('/tr/panel')
    // Prototip `desen="detay"`: masaüstünde başlık ve kırıntı --size-h2 (20), satır 1,2 (`baslikBoyu="kucuk"`).
    expect(screen.getByRole('heading', { level: 1 }).style.fontSize).toBe('var(--size-h2)')
    expect(kirinti.style.fontSize).toBe('var(--size-h2)')
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Vazgeç' })).toBeNull()
    expect(document.querySelector('[data-ol-kural]')?.textContent).toBe(sozluk('tr')['ol.kural'])
  })

  it('beş kart bu sırayla ve 3. seviye başlıkla: ödeme, teslim, ölçü birimleri, para, proje', async () => {
    await ac()
    expect(kartlar().map((k) => k.getAttribute('data-ol-kart'))).toEqual(['odeme', 'teslim', 'birim', 'para', 'proje'])
    const basliklar = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(basliklar).toEqual(['Ödeme şekilleri', 'Teslim şekilleri', 'Ölçü birimleri', 'Para birimleri', 'Proje türleri', 'Ayar yedeği'])
    for (const [tur, ac] of [['odeme', 'ol.odeme-ac'], ['teslim', 'ol.teslim-ac'], ['birim', 'ol.birim-ac'], ['para', 'ol.para-ac'], ['proje', 'ol.proje-ac']] as const) {
      expect(document.querySelector(`[data-ol-kart="${tur}"]`)?.textContent).toContain(sozluk('tr')[ac])
    }
  })

  it('İngilizce: başlıklar ve açıklamalar İngilizce, aynı adres şeması (ayrı yol yok)', async () => {
    await ac({ lang: 'en' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Common lists')
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)[0]).toBe(sozluk('en')['ol.odeme'])
  })

  it('satır sayıları: ödeme 5, teslim 11, para 3, proje türü 15; değerler kaynaktan', async () => {
    await ac()
    const kodlar = (tur: string): string[] => Array.from(document.querySelectorAll(`[data-ol-kart="${tur}"] [data-ol-satir]`)).map((s) => s.getAttribute('data-kod') ?? '')
    expect(kodlar('odeme')).toEqual(['pesin', 'havale', 'cek', 'senet', 'kart'])
    expect(kodlar('teslim')).toEqual(['EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'])
    expect(kodlar('para')).toEqual(['TRY', 'USD', 'EUR'])
    expect(kodlar('proje')).toHaveLength(15)
    expect(kodlar('proje')[0]).toBe('konut')
    expect(kodlar('proje')[14]).toBe('diger')
  })

  it('temel değerlerde ad "ad · temel değer" metnidir (alan değil); ad sözlükten gelir', async () => {
    await ac()
    const odeme = document.querySelector('[data-ol-kart="odeme"]') as HTMLElement
    expect(odeme.querySelectorAll('input[type="text"], input:not([type])')).toHaveLength(2) // yalnız ekleme formunun iki alanı
    const pesin = odeme.querySelector('[data-kod="pesin"]') as HTMLElement
    expect(pesin.textContent).toContain('Peşin')
    expect(pesin.textContent).toContain('· temel değer')
    expect((document.querySelector('[data-ol-kart="para"] [data-kod="TRY"]') as HTMLElement).textContent).toContain('TL')
    expect((document.querySelector('[data-ol-kart="proje"] [data-kod="konut"]') as HTMLElement).textContent).toContain(sozluk('tr')['ds.teklif-konut-2'])
    expect((document.querySelector('[data-ol-kart="teslim"] [data-kod="EXW"]') as HTMLElement).textContent).toContain('EXW · temel değer')
  })

  it('sabit listelerde her satırda kullanım yerine "Henüz açık değil" (ipucu: sayı okunmuyor); "Kullanılmıyor" ya da 0 yazılmaz; Sil devre dışı', async () => {
    await ac()
    const beklenen = { odeme: 5, teslim: 11, para: 3, proje: 15 } as const
    for (const [tur, adet] of Object.entries(beklenen)) {
      const kart = document.querySelector(`[data-ol-kart="${tur}"]`) as HTMLElement
      const yerler = kart.querySelectorAll<HTMLElement>('[data-ol-satir] [data-ol-kullanim]')
      expect(yerler).toHaveLength(adet)
      for (const y of yerler) {
        expect(y.querySelector('[aria-hidden="true"]')?.textContent).toBe('–')
        expect(y.textContent).toBe('–Kullanım sayısı henüz okunmuyor')
        expect(y.textContent).not.toContain('Henüz açık değil')
        expect(y.getAttribute('title')).toBe('Kullanım sayısı henüz okunmuyor')
      }
      expect(kart.textContent).not.toContain('Kullanılmıyor')
      for (const sil of kart.querySelectorAll('[data-ol-sil] button')) expect((sil as HTMLButtonElement).disabled).toBe(true)
    }
  })

  it('kapalı denetimler prototipin açık rengini taşır (Pasif ve Tam sayı yazısı koyu, Sil ve Ekle teal) ama kapalı kalır; DS kapalı gri rengi satırda kalmaz', async () => {
    await ac()
    const siller = [...document.querySelectorAll<HTMLButtonElement>('[data-ol-sil] button')]
    expect(siller.length).toBeGreaterThan(0)
    for (const s of siller) {
      expect(s.disabled).toBe(true)
      expect(s.style.color).toBe('hsl(var(--primary-navy))')
    }
    const pasifler = [...document.querySelectorAll<HTMLLabelElement>('[data-ol-satir] label')].filter((l) => l.textContent === 'Pasif')
    expect(pasifler.length).toBeGreaterThan(0)
    for (const l of pasifler) {
      expect(l.style.color).toBe('hsl(var(--text-strong))')
      const kutu = l.querySelector('input') as HTMLInputElement
      expect(kutu.disabled).toBe(false)
      expect(kutu.getAttribute('aria-disabled')).toBe('true')
    }
    const indir = [...document.querySelectorAll<HTMLButtonElement>('[data-ol-yedek] button')].filter((b) => /indir/i.test(b.textContent ?? ''))
    expect(indir.length).toBeGreaterThan(0)
    for (const b of indir) {
      expect(b.disabled).toBe(true)
      expect(b.style.color).toBe('hsl(var(--primary-navy))')
    }
    const ekleler = [...document.querySelectorAll<HTMLButtonElement>('[data-ol-kart] button')].filter((b) => b.textContent?.includes('Ekle'))
    expect(ekleler.length).toBeGreaterThan(0)
    for (const b of ekleler) {
      expect(b.disabled).toBe(true)
      expect(b.style.color).toBe('hsl(var(--primary-navy))')
    }
  })

  it('ayar kalıbı kabı: ızgara `data-kalip="ayar"` içinde, en çok --ayar-sayfa (prototipte 1366 ve 1604 px 880 px tek sütun)', async () => {
    await ac({ saglayici: veriVar })
    const kap = document.querySelector('[data-kalip="ayar"]') as HTMLElement
    expect(kap.style.maxWidth).toBe('var(--ayar-sayfa)')
    expect(kap.querySelector(':scope > [data-vh-ortak-liste]')).not.toBeNull()
  })

  it('tam sayı kutusu YALNIZ ölçü birimi satırlarında (prototipin ekleme formunda kutu yok); öbür dört kartta yok', async () => {
    await ac({ saglayici: veriVar })
    for (const tur of ['odeme', 'teslim', 'para', 'proje']) expect(within(document.querySelector(`[data-ol-kart="${tur}"]`) as HTMLElement).queryAllByLabelText('Tam sayı')).toHaveLength(0)
    const birim = within(document.querySelector('[data-ol-kart="birim"]') as HTMLElement)
    expect(birim.getAllByLabelText('Tam sayı')).toHaveLength(BIRIMLER.length)
  })

  it('TRY yerel para: "Yerel para" rozeti ve ipucu; Pasif kutusu ve Sil yok; USD ve EUR Pasif ve Sil taşır', async () => {
    await ac()
    const para = document.querySelector('[data-ol-kart="para"]') as HTMLElement
    const tr = para.querySelector('[data-kod="TRY"]') as HTMLElement
    expect(within(tr).getByText('Yerel para')).toBeTruthy()
    expect(tr.querySelector('[data-ol-yerel]')?.getAttribute('title')).toBe(sozluk('tr')['ol.h-ol-yerel'])
    expect(within(tr).queryByLabelText('Pasif')).toBeNull()
    expect(within(tr).queryByRole('button', { name: 'Sil' })).toBeNull()
    for (const kod of ['USD', 'EUR']) {
      const satir = para.querySelector(`[data-kod="${kod}"]`) as HTMLElement
      expect(within(satir).getByLabelText('Pasif')).toBeTruthy()
      expect(within(satir).getByRole('button', { name: 'Sil' })).toBeTruthy()
      expect(within(satir).queryByText('Yerel para')).toBeNull()
    }
  })

  it('TÜM yazma kontrolleri devre dışı ve "Henüz açık değil" ipucu taşır; hiçbir yazma isteği atılmaz', async () => {
    await ac({ saglayici: veriVar })
    const HAD = sozluk('tr')['pu.henuz-acik-degil']
    const sayfa = document.querySelector('main#icerik') as HTMLElement
    const kontroller = Array.from(sayfa.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button, textarea, select'))
    expect(kontroller.length).toBeGreaterThan(60)
    for (const k of kontroller) expect(k.matches(':disabled') || k.getAttribute('aria-disabled') === 'true', k.outerHTML.slice(0, 120)).toBe(true)
    for (const d of Array.from(sayfa.querySelectorAll('button'))) {
      const ipucu = d.closest('[title]')?.getAttribute('title') ?? ''
      expect(ipucu === HAD || /kayıtta kullanılıyor; silinemez/.test(ipucu), d.textContent ?? '').toBe(true)
    }
    for (const alan of Array.from(sayfa.querySelectorAll('[data-ol-yeni] input'))) expect(alan.closest('[title]')?.getAttribute('title')).toBe(HAD)
    expect(istekler.every((i) => i.yontem === 'GET')).toBe(true)
  })

  it('kilitli onay kutuları (aria-disabled) tıklanınca durumunu değiştirmez ve istek atmaz', async () => {
    await ac({ saglayici: veriVar })
    const kilitliler = Array.from(document.querySelectorAll<HTMLInputElement>('main#icerik input[type="checkbox"][aria-disabled="true"]'))
    expect(kilitliler.length).toBeGreaterThan(0)
    for (const k of kilitliler) {
      const once = k.checked
      fireEvent.click(k)
      expect(k.checked, k.outerHTML.slice(0, 120)).toBe(once)
    }
    expect(istekler.every((i) => i.yontem === 'GET')).toBe(true)
  })

  it('ekleme formu her kartın altında: kod, ad, düğme; yer tutucular tür başına (birimde "ör. rulo")', async () => {
    await ac()
    const T = sozluk('tr')
    const yer = (tur: string): string[] => Array.from(document.querySelectorAll<HTMLInputElement>(`[data-ol-kart="${tur}"] [data-ol-yeni] input[type="text"], [data-ol-kart="${tur}"] [data-ol-yeni] input:not([type])`)).map((i) => i.placeholder)
    expect(yer('odeme')).toEqual([T['ol.yer-odeme'], T['ol.yer-ad-odeme']])
    expect(yer('teslim')).toEqual([T['ol.yer-teslim'], T['ol.yer-ad-teslim']])
    expect(yer('birim')).toEqual([T['st.bi-yeni-yer'], T['ol.yer-ad-birim']])
    expect(yer('para')).toEqual([T['ol.yer-para'], T['ol.yer-ad-para']])
    expect(yer('proje')).toEqual([T['ol.yer-proje'], T['ol.yer-ad-proje']])
    expect(T['st.bi-yeni-yer']).toBe('ör. rulo')
    for (const tur of ['odeme', 'teslim', 'birim', 'para', 'proje']) expect(within(document.querySelector(`[data-ol-kart="${tur}"] [data-ol-yeni]`) as HTMLElement).getByRole('button', { name: T['st.bi-ekle'] })).toBeTruthy()
  })
})

describe('Ortak listeler sayfası: ölçü birimi kartı (birim_sozlugu)', () => {
  it('kiracı yoksa "yetkisiz" ve hiçbir sorgu atılmaz; öbür dört kart yine çizilir', async () => {
    await ac({ kiraci: null })
    const birim = document.querySelector('[data-ol-kart="birim"]') as HTMLElement
    expect(birim.querySelector('[data-ol-durum="yetkisiz"]')?.textContent).toBe('Bu listeyi görme yetkiniz yok.')
    expect(birim.querySelector('[data-ol-satir]')).toBeNull()
    expect(istekler).toHaveLength(0)
    expect(kartlar()).toHaveLength(5)
  })

  it('kayıt yokken: "Liste boş."; başlık, açıklama ve devre dışı form yine görünür; yalnız GET ve kiracı süzgeçli', async () => {
    await ac()
    const birim = document.querySelector('[data-ol-kart="birim"]') as HTMLElement
    expect(within(birim).getByText('Liste boş.')).toBeTruthy()
    expect(within(birim).getByRole('heading', { level: 3 }).textContent).toBe('Ölçü birimleri')
    expect(birim.querySelector('[data-ol-yeni]')).not.toBeNull()
    expect(birim.querySelector('[data-ol-satir]')).toBeNull()
    expect(istekler.length).toBeGreaterThan(0)
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    }
  })

  it('kayıt varken: kod artan; ad ALAN olarak (içinde değer, devre dışı); kullanım, Tam sayı ve Pasif gerçek veriden', async () => {
    await ac({ saglayici: veriVar })
    const birim = document.querySelector('[data-ol-kart="birim"]') as HTMLElement
    expect(Array.from(birim.querySelectorAll('[data-ol-satir]')).map((s) => s.getAttribute('data-kod'))).toEqual(['adet', 'kutu', 'metre'])
    const adet = birim.querySelector('[data-kod="adet"]') as HTMLElement
    const ad = within(adet).getByLabelText('Ad') as HTMLInputElement
    expect(ad.value).toBe('Adet')
    expect(ad.disabled).toBe(true)
    expect(within(adet).getByText('12 kayıtta kullanılıyor')).toBeTruthy()
    expect((within(adet).getByLabelText('Tam sayı') as HTMLInputElement).checked).toBe(true)
    expect((within(adet).getByLabelText('Pasif') as HTMLInputElement).checked).toBe(false)
    expect(adet.textContent).not.toContain('temel değer')
    const kutu = birim.querySelector('[data-kod="kutu"]') as HTMLElement
    expect((within(kutu).getByLabelText('Pasif') as HTMLInputElement).checked).toBe(true)
    expect(within(kutu).getByText('Kullanılmıyor')).toBeTruthy()
    expect((within(birim.querySelector('[data-kod="metre"]') as HTMLElement).getByLabelText('Ad') as HTMLInputElement).value).toBe('Metre')
    expect(within(birim.querySelector('[data-kod="metre"]') as HTMLElement).getByText('1 kayıtta kullanılıyor')).toBeTruthy()
  })

  it('kullanımdaki birimde Sil ÇİZİLMEZ (prototip silVar: !yerel && !K.toplam), yalnız "{n} kayıtta kullanılıyor" yazısı kalır; kullanılmayanda Sil devre dışı ve "Henüz açık değil"', async () => {
    await ac({ saglayici: veriVar })
    const satir = (kod: string): HTMLElement => document.querySelector(`[data-ol-kart="birim"] [data-kod="${kod}"]`) as HTMLElement
    for (const kod of ['adet', 'metre']) {
      expect(within(satir(kod)).queryByRole('button', { name: 'Sil' })).toBeNull()
      expect(satir(kod).querySelector('[data-ol-sil]')).toBeNull()
    }
    expect(within(satir('adet')).getByText('12 kayıtta kullanılıyor')).toBeTruthy()
    const kutuSil = within(satir('kutu')).getByRole('button', { name: 'Sil' }) as HTMLButtonElement
    expect(kutuSil.disabled).toBe(true)
    expect(kutuSil.closest('[title]')?.getAttribute('title')).toBe('Henüz açık değil')
  })

  it('İngilizce adı yoksa Türkçe ad görünür', async () => {
    await ac({ saglayici: veriVar, lang: 'en' })
    const birim = document.querySelector('[data-ol-kart="birim"]') as HTMLElement
    expect((within(birim.querySelector('[data-kod="metre"]') as HTMLElement).getByLabelText('Name') as HTMLInputElement).value).toBe('Metre')
    expect((within(birim.querySelector('[data-kod="adet"]') as HTMLElement).getByLabelText('Name') as HTMLInputElement).value).toBe('Piece')
  })

  it('okunamadı: "Liste okunamadı."; ayrıntı yazılmaz ve "Liste boş." yazılmaz; öbür kartlar çizilir', async () => {
    await ac({ saglayici: () => ({ kod: '57014' }) })
    const birim = document.querySelector('[data-ol-kart="birim"]') as HTMLElement
    expect(birim.querySelector('[role="alert"]')?.textContent).toContain('Liste okunamadı.')
    expect(document.body.textContent ?? '').not.toContain(GIZLI_AYRINTI)
    expect(within(birim).queryByText('Liste boş.')).toBeNull()
    expect(kartlar()).toHaveLength(5)
  })

  it('yetki reddi (42501): "yetkisiz", hata gibi değil boş liste gibi de değil', async () => {
    await ac({ saglayici: () => ({ kod: '42501' }) })
    const birim = document.querySelector('[data-ol-kart="birim"]') as HTMLElement
    expect(birim.querySelector('[data-ol-durum="yetkisiz"]')).not.toBeNull()
    expect(within(birim).queryByText('Liste boş.')).toBeNull()
  })
})

describe('Ortak listeler sayfası: ayar yedeği (yalnız admin ve super_admin)', () => {
  it('super_admin: kart çizilir, yetki metni YOK; indir düğmesi ve yedek dosyası alanı devre dışı ("Seçilenleri yaz" yalnız fark çıkınca belirir, yok)', async () => {
    await ac({ rol: 'super_admin' })
    const yedek = document.querySelector('[data-ol-yedek]') as HTMLElement
    expect(yedek).not.toBeNull()
    expect(within(yedek).getByRole('heading', { level: 3 }).textContent).toBe('Ayar yedeği')
    expect(yedek.textContent).toContain(sozluk('tr')['ol.yd-ac'])
    expect(yedek.querySelector('[data-ol-yd-yetki]')).toBeNull()
    const d = within(yedek).getByRole('button', { name: 'Yedeği indir (JSON)' }) as HTMLButtonElement
    expect(d.disabled).toBe(true)
    expect(d.title).toBe('Henüz açık değil')
    const dosya = yedek.querySelector('input[type="file"]') as HTMLInputElement
    expect(dosya.matches(':disabled')).toBe(true)
    expect(yedek.textContent).toContain('Yedek dosyası')
    expect(yedek.textContent).toContain('Dosya seç')
    // Prototip FileField çağrısı: tek dosya (cok:false), seçili dosya yok, açıklama `ayar-yedegi-….json`.
    expect(dosya.multiple).toBe(false)
    expect(yedek.querySelector('ul')).toBeNull()
    expect(yedek.textContent).toContain(sozluk('tr')['ol.yd-dosya-ac'])
    expect(within(yedek).queryByText('Seçilenleri yaz')).toBeNull()
  })

  it('admin: kart çizilir ve "Yedeği yalnız Firma sahibi yazabilir" metni çıkar', async () => {
    await ac({ rol: 'admin' })
    const yedek = document.querySelector('[data-ol-yedek]') as HTMLElement
    expect(yedek).not.toBeNull()
    expect(yedek.querySelector('[data-ol-yd-yetki]')?.textContent).toBe(sozluk('tr')['ol.yd-yetki'])
  })

  it.each([['moderator'], ['sales'], ['user'], [null]])('rol %s: kart çizilmez (kapalı karar)', async (rol) => {
    await ac({ rol })
    expect(document.querySelector('[data-ol-yedek]')).toBeNull()
    expect(kartlar()).toHaveLength(5)
  })

  it('telefon (< 768 px): iki eylem kartı aynen çizilir (yedeği indir, yedekten geri yükle), hepsi kapalı; "Seçilenleri yaz" yok', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 })
    await ac({ rol: 'super_admin' })
    const yedek = document.querySelector('[data-ol-yedek]') as HTMLElement
    expect(yedek.querySelector('[data-ol-yedek-kart="telefon"]')).not.toBeNull()
    expect(within(yedek).getByText('Bütün ayarları tek dosyada saklayın.')).toBeTruthy()
    expect(within(yedek).getByText(sozluk('tr')['ol.yd-ac'])).toBeTruthy()
    const dugmeler = within(yedek).getAllByRole('button')
    expect(dugmeler.map((d) => d.textContent)).toEqual(['Yedeği indir (JSON)', 'Dosya seç'])
    for (const d of dugmeler) expect((d as HTMLButtonElement).disabled).toBe(true)
    const sec = dugmeler[1] as HTMLButtonElement
    expect(sec.style.background).toContain('--eylem-ana')
    expect(sec.style.color).toBe('hsl(var(--text-on-dark))')
  })
})

describe('Ortak listeler sayfası: ızgara ve bölüme inme', () => {
  it('ızgara prototipteki gibi: auto-fit, minmax(min(100%, 520px), 1fr), aralık --bosluk-16; kural paragrafı tam genişlik', async () => {
    await ac()
    const izgara = document.querySelector('[data-vh-ortak-liste]') as HTMLElement
    expect(izgara.style.gridTemplateColumns).toBe('repeat(auto-fit, minmax(min(100%, 520px), 1fr))')
    expect(izgara.style.gap).toBe('var(--bosluk-16)')
    expect((document.querySelector('[data-ol-kural]') as HTMLElement).style.gridColumn).toBe('1 / -1')
    expect((document.querySelector('[data-ol-yedek]') as HTMLElement).style.gridColumn).toBe('1 / -1')
  })

  it('?bolum=birim: ölçü birimleri kartı `#birim` kimliği ve `data-ol-birim` taşır, kısa gecikmeyle kartın başına iner', async () => {
    vi.useFakeTimers()
    const kaydir = vi.fn()
    Element.prototype.scrollIntoView = kaydir
    try {
      await ac({ sorgu: { bolum: 'birim' } })
      expect(document.getElementById('birim')?.getAttribute('data-ol-kart')).toBe('birim')
      expect(kaydir).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(450)
      expect(kaydir).toHaveBeenCalledTimes(1)
      expect(kaydir.mock.contexts[0]).toBe(document.querySelector('[data-ol-birim]'))
    } finally {
      vi.useRealTimers()
    }
  })

  it('bölüm adı beyaz listede değilse hiçbir şey kaydırılmaz', async () => {
    vi.useFakeTimers()
    const kaydir = vi.fn()
    Element.prototype.scrollIntoView = kaydir
    try {
      await ac({ sorgu: { bolum: 'baska' } })
      await vi.advanceTimersByTimeAsync(1000)
      expect(kaydir).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
