import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import Sayfa from '@/app/[lang]/(vitrin)/[bolum]/page'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { sozluk } from '@/i18n'
import { baglamSatirlari, modelAdiBul, type DestekBaglamMetni } from './destek-baglam'
import { destekBaglaminiOku } from './destek-istek'

/**
 * URN-352 A14: H1 altı giriş cümlesi ve "Soruya eklenecek" bağlam kutusu (prototip `Destek.dc.html` satır 17, 32, 83-85, 108). Gerçek sayfa
 * çağrılır; `useSearchParams` sahtedir (adres: `?siparis=`, `?model=`), "son baktıklarınız" (`vh-son-gez`) ve teklif listesi (`vh-liste`)
 * jsdom `localStorage`ına yazılır. Beklenen metinler sözlükten DEĞİL prototipteki düz yazıdan gelir (TR ve EN, iki ölçü: masaüstü ve telefon).
 */
const sahte = vi.hoisted(() => ({ katalogHazirMi: vi.fn(), sorgu: { deger: '' } }))
vi.mock('@/lib/katalog/sayfa/hazirlik', () => ({ katalogHazirMi: sahte.katalogHazirMi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(sahte.sorgu.deger),
}))

const ozellik = (lang: string) => ({ params: Promise.resolve({ lang, bolum: 'destek' }) })
const kutu = () => document.querySelector<HTMLElement>('[data-destek="baglam"]')
const satirlar = () => [...document.querySelectorAll('[data-destek="baglam-satir"]')].map((e) => e.textContent)
// `heading-order` kapalı: sağdaki "Acil mi?" kartı prototipte h2 olmadan h3'tür (SectionHeading seviye 3, URN-241); bu değişiklikten bağımsız, öteki kurallar açık.
const AXE_AYARI = { rules: { 'heading-order': { enabled: false } } }
const SKU = 'TST-FAN-100'
/**
 * Katalog ucu (`/api/arama/oneri`) sahte (ALT-488): `?model=` kodunun adı ve seri kodu İşlevsel izne bağlı olan "son baktıklarınız"dan DEĞİL katalogdan gelir.
 * Bu testlerde İşlevsel izin KAPALIDIR (öntanım); ad yine görünmelidir. `ad === null`: o dilde satır yok.
 */
const katalogUc = (adTr: string | null, adEn: string | null) => {
  const ag = vi.fn(async (adres: string) => {
    const dil = new URL(adres, 'http://x').searchParams.get('lang')
    const ad = dil === 'en' ? adEn : adTr
    const modeller = ad === null ? [] : [{ ad, kod: SKU, seriAd: 'Seri', adres: null, seriKodu: 'tst-seri' }]
    return { ok: true, json: async () => ({ durum: 'ok', modeller }) }
  })
  vi.stubGlobal('fetch', ag)
  return ag
}
const satirBekle = (beklenen: string[]) => waitFor(() => expect(satirlar()).toEqual(beklenen))
const liste = (...skular: string[]) => localStorage.setItem('vh-liste', JSON.stringify(skular.map((sku) => ({ sku, adet: 1, ad_tr: null, ad_en: null }))))

async function ciz(dil: 'tr' | 'en', mobil: boolean) {
  const govde = await Sayfa(ozellik(dil))
  return render(<OlcuBaglam.Provider value={mobil}>{govde}</OlcuBaglam.Provider>)
}

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(false)
  sahte.sorgu.deger = ''
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const OLCULER = [
  ['masaüstü (1366)', false],
  ['telefon (375)', true],
] as const

describe.each(OLCULER)('destek giriş cümlesi ve bağlam kutusu: %s', (_ad, mobil) => {
  it('TR giriş cümlesi H1 altında (prototip: PageTitle alt metni); bağlam yokken kutu ÇİZİLMEZ', async () => {
    await ciz('tr', mobil)
    expect(screen.getByRole('heading', { level: 1, name: 'Teknik destek' })).toBeTruthy()
    expect(screen.getByText('Sorunuzu yazın. Baktığınız model ve hattınızın değerleri soruya kendiliğinden eklenir; aynı şeyi iki kez anlatmazsınız.')).toBeTruthy()
    expect(kutu()).toBeNull()
    expect(screen.queryByText('SORUYA EKLENECEK')).toBeNull()
  })

  it('EN giriş cümlesi; bağlam yokken kutu çizilmez', async () => {
    await ciz('en', mobil)
    expect(screen.getByText(/Write your question\. The model you are viewing/)).toBeTruthy()
    expect(kutu()).toBeNull()
  })

  it('TR dolu: sipariş, model (ad · kod) ve teklif listesi, prototipteki sırayla; kutu konu ile soru arasında', async () => {
    sahte.sorgu.deger = `siparis=SP-2041&model=${SKU}`
    katalogUc('Test Kanal Fanı', 'Test Duct Fan')
    liste(SKU, 'TST-FAN-200', 'TST-FAN-300')
    await ciz('tr', mobil)
    expect(await screen.findByText('SORUYA EKLENECEK')).toBeTruthy()
    await satirBekle(['Sipariş: SP-2041', `Model: Test Kanal Fanı · ${SKU}`, 'Teklif listesi: 3 kalem'])
    const k = kutu()
    expect(k?.getAttribute('role')).toBe('group')
    expect(k?.getAttribute('aria-labelledby')).toBe(k?.querySelector('span')?.id)
    const konu = screen.getByRole('radiogroup', { name: 'Konu' })
    const soru = screen.getByLabelText(/Sorunuz/)
    expect(konu.compareDocumentPosition(k as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(soru.compareDocumentPosition(k as Node) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
  })

  it('EN dolu: İngilizce etiketler ve İngilizce model adı', async () => {
    sahte.sorgu.deger = `siparis=SP-2041&model=${SKU}`
    katalogUc('Test Kanal Fanı', 'Test Duct Fan')
    liste(SKU)
    await ciz('en', mobil)
    expect(await screen.findByText('WILL BE ADDED TO THE QUESTION')).toBeTruthy()
    await satirBekle(['Order: SP-2041', `Model: Test Duct Fan · ${SKU}`, 'Quote list: 1 items'])
  })

  it('yalnız teklif listesi doluysa tek satır; yalnız sipariş doluysa tek satır', async () => {
    liste(SKU, 'TST-FAN-200')
    await ciz('tr', mobil)
    expect(await screen.findByText('SORUYA EKLENECEK')).toBeTruthy()
    expect(satirlar()).toEqual(['Teklif listesi: 2 kalem'])
    cleanup()
    localStorage.clear()
    sahte.sorgu.deger = 'siparis=SP-9'
    await ciz('tr', mobil)
    expect(await screen.findByText('SORUYA EKLENECEK')).toBeTruthy()
    expect(satirlar()).toEqual(['Sipariş: SP-9'])
  })

  it('model adı o dilde yoksa başka dilin adı ÖDÜNÇ ALINMAZ: yalnız kod yazılır', async () => {
    sahte.sorgu.deger = `model=${SKU}`
    katalogUc('Test Kanal Fanı', null)
    await ciz('en', mobil)
    expect(await screen.findByText('WILL BE ADDED TO THE QUESTION')).toBeTruthy()
    await satirBekle([`Model: ${SKU}`])
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1)
  })

  it('İşlevsel KAPALIYKEN ad görünür: katalog ucu kodla ve sayfa diliyle bir kez sorulur; "son baktıklarınız" kaydı (izinsiz) okunmaz', async () => {
    sahte.sorgu.deger = `model=${SKU}`
    // İzinsiz yazılmış kayıt: okunsaydı adı bu olurdu; okunmaz.
    localStorage.setItem('vh-son-gez', JSON.stringify([{ sku: SKU, adlar: { tr: 'Kayıttan Ad', en: null }, adresler: { tr: '/tr/x', en: null } }]))
    const ag = katalogUc('Katalogdan Ad', null)
    await ciz('tr', mobil)
    await satirBekle([`Model: Katalogdan Ad · ${SKU}`])
    expect(ag).toHaveBeenCalledTimes(1)
    const [adres] = ag.mock.calls[0] as [string]
    const url = new URL(adres, 'http://x')
    expect(url.pathname).toBe('/api/arama/oneri')
    expect(url.searchParams.get('q')).toBe(SKU)
    expect(url.searchParams.get('lang')).toBe('tr')
  })

  it('model parametresi yokken katalog isteği atılmaz', async () => {
    sahte.sorgu.deger = 'siparis=SP-9'
    const ag = katalogUc('Ad', 'Name')
    await ciz('tr', mobil)
    await satirBekle(['Sipariş: SP-9'])
    expect(ag).not.toHaveBeenCalled()
  })

  it('uç hata verince, ağ yokken ya da satır eşleşmeyince yalnız kod yazılır (ad uydurulmaz)', async () => {
    sahte.sorgu.deger = `model=${SKU}`
    const durumlar: (() => void)[] = [
      () => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({ durum: 'hata' }) }))),
      () => vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('ag yok')))),
      () => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ durum: 'ok', modeller: [{ ad: 'Başka', kod: 'BASKA-1', seriAd: 'S', adres: null, seriKodu: 'x' }] }) }))),
      () => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ durum: 'ok', modeller: [{ ad: 'Eksik', kod: SKU }] }) }))),
    ]
    for (const kur of durumlar) {
      kur()
      await ciz('tr', mobil)
      await satirBekle([`Model: ${SKU}`])
      await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled())
      expect(satirlar()).toEqual([`Model: ${SKU}`])
      cleanup()
    }
  })

  it('geçersiz adres değeri (uzun, işaretli) atılır; kutu çizilmez', async () => {
    sahte.sorgu.deger = `siparis=${encodeURIComponent('<img src=x onerror=1>')}&model=${'A'.repeat(41)}`
    await ciz('tr', mobil)
    expect(kutu()).toBeNull()
    expect(document.body.innerHTML).not.toContain('onerror')
  })

  it('form alanları ve gönderim davranışı kutudan etkilenmez (kutu salt görünür; ağ çağrısı yok)', async () => {
    sahte.sorgu.deger = 'siparis=SP-2041'
    const ag = vi.fn()
    vi.stubGlobal('fetch', ag)
    await ciz('tr', mobil)
    expect(await screen.findByText('SORUYA EKLENECEK')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Destek iste' })).toBeTruthy()
    expect(kutu()?.querySelector('button, a, input')).toBeNull()
    expect(ag).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('axe: dolu kutu (TR ve EN) 0 ihlal', async () => {
    sahte.sorgu.deger = `siparis=SP-2041&model=${SKU}`
    katalogUc('Test Kanal Fanı', 'Test Duct Fan')
    liste(SKU)
    for (const dil of ['tr', 'en'] as const) {
      const { container } = await ciz(dil, mobil)
      await screen.findByRole('group', { name: dil === 'tr' ? 'SORUYA EKLENECEK' : 'WILL BE ADDED TO THE QUESTION' })
      expect((await axe(container, AXE_AYARI)).violations).toEqual([])
      cleanup()
    }
  })

  it('axe: boş hâl (kutu yok) 0 ihlal', async () => {
    const { container } = await ciz('tr', mobil)
    expect((await axe(container, AXE_AYARI)).violations).toEqual([])
  })
})

describe('destek bağlamı: saf işlevler', () => {
  const METIN: DestekBaglamMetni = { baslik: 'B', siparis: 'S: ', model: 'M: ', liste: 'L: ', kalem: ' k' }
  const gez = [{ sku: 'A1', adlar: { tr: 'Ad TR', en: null }, adresler: { tr: '/tr/a', en: null } }]
  const kalem = (sku: string, ad_tr: string | null, ad_en: string | null) => ({ sku, adet: 1, ad_tr, ad_en })

  it('modelAdiBul: önce son bakılan, sonra teklif listesi; o dilde yoksa null', () => {
    expect(modelAdiBul('A1', 'tr', gez, null)).toBe('Ad TR')
    expect(modelAdiBul('A1', 'en', gez, null)).toBeNull()
    expect(modelAdiBul('B2', 'en', gez, [kalem('B2', 'Bir', 'One')])).toBe('One')
    expect(modelAdiBul('B2', 'tr', [], [kalem('B2', null, 'One')])).toBeNull()
    expect(modelAdiBul('Z', 'tr', gez, [])).toBeNull()
  })

  it('baglamSatirlari: boş girdi boş dizi; liste boşsa satır yok; girdiyi değiştirmez', () => {
    const girdi = { siparis: null, model: null }
    const once = JSON.stringify([girdi, gez])
    expect(baglamSatirlari(girdi, 'tr', METIN, gez, [])).toEqual([])
    expect(baglamSatirlari(girdi, 'tr', METIN, gez, null)).toEqual([])
    expect(baglamSatirlari({ siparis: 'X', model: 'A1' }, 'tr', METIN, gez, [kalem('A1', null, null)])).toEqual(['S: X', 'M: Ad TR \u00B7 A1', 'L: 1 k'])
    expect(JSON.stringify([girdi, gez])).toBe(once)
  })

  it('destekBaglaminiOku: boşluk kırpılır, 40 karakter sınırı, tehlikeli karakter atılır, null güvenli', () => {
    const oku = (q: string) => destekBaglaminiOku(new URLSearchParams(q))
    expect(oku('')).toEqual({ siparis: null, model: null })
    expect(destekBaglaminiOku(null)).toEqual({ siparis: null, model: null })
    expect(oku('siparis=%20SP-1%20&model=AB.12/3')).toEqual({ siparis: 'SP-1', model: 'AB.12/3' })
    expect(oku(`siparis=${'1'.repeat(40)}`).siparis).toBe('1'.repeat(40))
    expect(oku(`siparis=${'1'.repeat(41)}`).siparis).toBeNull()
    for (const kotu of ['<b>', 'a b', 'a"b', "a'b", '-baslar', '']) expect(oku(`model=${encodeURIComponent(kotu)}`).model).toBeNull()
  })

  it('sipariş numarası yalnız harf, rakam ve tire taşır (model kodundaki . _ / # sipariş için geçersiz)', () => {
    const oku = (q: string) => destekBaglaminiOku(new URLSearchParams(q))
    expect(oku('siparis=VH-S-2041').siparis).toBe('VH-S-2041')
    for (const kotu of ['SP.1', 'SP_1', 'SP/1', 'SP#1', 'SP 1', '-SP1', 'SP1<', 'SP1;']) expect(oku(`siparis=${encodeURIComponent(kotu)}`).siparis).toBeNull()
    // model kodu eski kuralıyla kalır
    expect(oku('model=AB.12/3').model).toBe('AB.12/3')
  })

  it('sözlük anahtarları iki dilde dolu (kutu etiketleri)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const s = sozluk(dil)
      for (const k of ['tx.e_soruyaEklenecekN', 'ds.destek-siparis', 'ds.destek-model', 't.teklif-listesi-2', 't.kalem', 'tx.e_destekNot'] as const) expect(s[k].trim()).not.toBe('')
    }
  })
})
