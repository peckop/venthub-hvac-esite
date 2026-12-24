import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import { TASLAK_ANAHTARI, TASLAK_OTURUM_ANAHTARI } from '@/lib/teklif/form/taslak-deposu'
import TeklifIsteRotasi, { generateMetadata } from './page'

/**
 * STS-45: `[lang]/(vitrin)/teklif-iste/page.tsx` gerçek sayfa olarak çağrılır; yalnız `next/navigation` sahtedir (404 atış olur).
 * Sözlük, rota tablosu, form durumu, taslak ve çizim GERÇEKTİR. Beklenen metinler düz yazıdır (sözlükten bağımsız): anahtar yanlış
 * bağlanırsa test kırmızı olur. Gönderim kapalı olduğundan "talebiniz alındı" ekranı yoktur ve bu da ölçülür.
 */
/** Adres sorgusu (`?ihtD=...`): test başına `adresSorgusu.deger` ile kurulur (TK-13). */
const adresSorgusu = vi.hoisted(() => ({ deger: '' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(adresSorgusu.deger),
}))
// Kip tek okuma noktasından gelir; bu dosya TEKLİF kipini ölçer (satış kipi: `page.siklik.test.tsx`). Ağ ve ortam okunmaz.
vi.mock('@/lib/kip/satis-kipi', () => ({ satisKipiYukle: async () => ({ acik: false, damga: null }) }))
vi.setConfig({ testTimeout: 30_000 })

const ADRES = {
  tr: { karsilastir: '/tr/karsilastir', teklifIste: '/tr/teklif-iste' },
  en: { karsilastir: '/en/compare', teklifIste: '/en/request-quote' },
}

async function ciz(lang: 'tr' | 'en') {
  const sayfa = await TeklifIsteRotasi({ params: Promise.resolve({ lang }) })
  const sonuc = render(<TeklifKabugu dil={lang} adresler={ADRES[lang]}>{sayfa}</TeklifKabugu>)
  await act(async () => {})
  return sonuc
}

beforeEach(() => {
  adresSorgusu.deger = ''
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.scrollTo = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => cleanup())

describe('teklif iste sayfası (STS-45)', () => {
  it('geçersiz dil 404 atar', async () => {
    await expect(TeklifIsteRotasi({ params: Promise.resolve({ lang: 'de' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('üst veri: arama motoruna girmez, canonical ve hreflang rota tablosundan', async () => {
    const tr = await generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })
    expect(tr.robots).toEqual({ index: false, follow: false })
    expect(tr.alternates?.canonical).toBe('/tr/teklif-iste')
    expect(tr.alternates?.languages).toEqual({ tr: '/tr/teklif-iste', en: '/en/request-quote' })
    expect((await generateMetadata({ params: Promise.resolve({ lang: 'en' }) })).alternates?.canonical).toBe('/en/request-quote')
  })

  it('iki yol seçeneğinin ikisi de simgeli; B yolu proje simgesi (TK-9)', async () => {
    const { container } = await ciz('tr')
    const yollar = container.querySelectorAll('[role="radiogroup"] img')
    expect(yollar.length).toBe(2)
    for (const img of Array.from(yollar)) expect(img.getAttribute('src')).toBeTruthy()
    // vitest svg'yi veri adresi olarak verir: iki yolun simgesi farklı dosyadır (A teklif listesi, B proje)
    expect(yollar[0]?.getAttribute('src')).not.toBe(yollar[1]?.getAttribute('src'))
  })

  it('B yolunda 15 sektör düğmesinin hepsi simgeli (TK-43)', async () => {
    const { container } = await ciz('tr')
    fireEvent.click(screen.getByText('İhtiyacımı anlatacağım'))
    await act(async () => {})
    const grup = container.querySelector('[data-form-alan="sektor"] [role="group"]')
    expect(grup).not.toBeNull()
    const dugmeler = Array.from(grup!.querySelectorAll('button'))
    expect(dugmeler.length).toBe(15)
    for (const d of dugmeler) expect(d.querySelector('img')?.getAttribute('src'), d.textContent ?? '').toBeTruthy()
  })

  it('üç kart, yan sütun ve iki yol seçeneği çizilir (liste boş)', async () => {
    await ciz('tr')
    expect(screen.getByRole('heading', { level: 1, name: 'Teklif talebi' })).toBeTruthy()
    for (const etiket of ['01', '02', '03']) expect(screen.getByText(etiket)).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Ne arıyorsunuz?' })).toBeTruthy()
    expect(screen.getByText('Ürünü biliyorum')).toBeTruthy()
    expect(screen.getByText('İhtiyacımı anlatacağım')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Teklif talebini gönder' })).toBeTruthy()
  })

  it('İngilizce sayfa İngilizce metin çizer', async () => {
    await ciz('en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toBe('Teklif talebi')
    expect(screen.getByRole('button', { name: /send|submit/i })).toBeTruthy()
  })

  it('yol seçilince ilgili alanlar açılır; B yolunda ihtiyaç metni zorunludur', async () => {
    await ciz('tr')
    fireEvent.click(screen.getByText('İhtiyacımı anlatacağım'))
    expect(screen.getByLabelText(/İhtiyacınızı kısaca yazın/)).toBeTruthy()
    expect(screen.getByText('İhtiyaç')).toBeTruthy()
  })

  it('?ihtD ve ?ihtP: ihtiyaç yolu seçili, teknik değerler dolu açılır (TK-13 = HS-144)', async () => {
    adresSorgusu.deger = 'ihtD=325&ihtP=130'
    await ciz('tr')
    await act(async () => {})
    expect(screen.getByLabelText(/İhtiyacınızı kısaca yazın/)).toBeTruthy()
    expect((screen.getByLabelText(/Gereken debi/) as HTMLInputElement).value).toBe('325')
    expect((screen.getByLabelText(/Statik basınç/) as HTMLInputElement).value).toBe('130')
  })

  it('paylaşılan liste adresi (?liste=KOD:ADET) listeye bir kez alınır; listedeki koda dokunmaz, adresten silinir (TL-20)', async () => {
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'VRT-1', adet: 5, ad_tr: 'Kanal Fanı', ad_en: null }]))
    window.history.replaceState(null, '', '/tr/teklif-iste?liste=VRT-1:2,VRT-2:3&x=1')
    adresSorgusu.deger = 'liste=VRT-1:2,VRT-2:3&x=1'
    await ciz('tr')
    await act(async () => {})
    const kayit = JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]') as { sku: string; adet: number }[]
    expect(kayit.map((k) => `${k.sku}:${k.adet}`)).toEqual(['VRT-1:5', 'VRT-2:3'])
    expect(window.location.search).toBe('?x=1')
  })

  it('bozuk paylaşım adresi listeyi değiştirmez', async () => {
    adresSorgusu.deger = 'liste=<script>:1,a b:2'
    await ciz('tr')
    await act(async () => {})
    expect(window.localStorage.getItem('vh-liste')).toBeNull()
  })

  it('?ihtD tek başına: debi dolu, basınç boş kalır', async () => {
    adresSorgusu.deger = 'ihtD=2500'
    await ciz('tr')
    await act(async () => {})
    expect((screen.getByLabelText(/Gereken debi/) as HTMLInputElement).value).toBe('2500')
    expect((screen.getByLabelText(/Statik basınç/) as HTMLInputElement).value).toBe('')
  })

  it('geçersiz ya da eksik ihtiyaç sorgusu yok sayılır: yol seçilmez, alan çizilmez', async () => {
    for (const sorgu of ['ihtD=abc&ihtP=130', 'ihtP=130', 'ihtD=-5', 'ihtD=99999999999', '']) {
      adresSorgusu.deger = sorgu
      await ciz('tr')
      await act(async () => {})
      expect(screen.queryByLabelText(/Gereken debi/), sorgu).toBeNull()
      expect(screen.queryByLabelText(/İhtiyacınızı kısaca yazın/), sorgu).toBeNull()
      cleanup()
    }
  })

  it('?ihtD tek başına gelince eski taslağın basıncı BOŞALIR (başka hesabın basıncı yeni debiyle kalmaz)', async () => {
    window.localStorage.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, v: { yol: 'b', uygulama: 'Otel mutfağı', teknik: 'evet', debi: '999', basinc: '50' } }))
    adresSorgusu.deger = 'ihtD=325'
    await ciz('tr')
    await act(async () => {})
    expect((screen.getByLabelText(/Gereken debi/) as HTMLInputElement).value).toBe('325')
    expect((screen.getByLabelText(/Statik basınç/) as HTMLInputElement).value).toBe('')
  })

  it('adres sorgusu eski taslağı ezer (açık istek kazanır)', async () => {
    window.localStorage.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, v: { yol: 'b', uygulama: 'Otel mutfağı', teknik: 'evet', debi: '999', basinc: '50' } }))
    adresSorgusu.deger = 'ihtD=325&ihtP=130'
    await ciz('tr')
    await act(async () => {})
    expect((screen.getByLabelText(/Gereken debi/) as HTMLInputElement).value).toBe('325')
    expect((screen.getByLabelText(/Statik basınç/) as HTMLInputElement).value).toBe('130')
    expect((screen.getByLabelText(/İhtiyacınızı kısaca yazın/) as HTMLTextAreaElement).value).toBe('Otel mutfağı')
  })

  it('boş formda Gönder eksik listesini gösterir ve talep gitmez', async () => {
    await ciz('tr')
    expect(screen.queryByText('Eksik bilgi')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Teklif talebini gönder' }))
    expect(screen.getByText('Eksik bilgi')).toBeTruthy()
    expect(screen.getByText(/Göndermek için doldurun:/).textContent).toContain('Ad soyad')
    expect(screen.queryByText(/Talebiniz alındı/i)).toBeNull()
  })

  it('"Baştan başla" taslağı siler (soru sorulur, evet denince form sıfırlanır)', async () => {
    await ciz('tr')
    fireEvent.click(screen.getByText('İhtiyacımı anlatacağım'))
    await act(async () => {})
    expect(window.localStorage.getItem(TASLAK_ANAHTARI)).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Baştan başla' }))
    expect(screen.getByRole('alert').textContent).toContain('silinsin mi')
    fireEvent.click(screen.getByRole('button', { name: /Evet/ }))
    await act(async () => {})
    expect(window.localStorage.getItem(TASLAK_ANAHTARI)).toBeNull()
    expect(screen.getByRole('radiogroup', { name: 'Ne arıyorsunuz?' })).toBeTruthy()
  })

  it('kayıtlı taslak sayfa açılınca geri gelir ve bildirilir', async () => {
    window.localStorage.setItem(TASLAK_ANAHTARI, JSON.stringify({ t: Date.now() - 1000, v: { yol: 'b', uygulama: 'Otel mutfağı egzozu' } }))
    window.sessionStorage.setItem(TASLAK_OTURUM_ANAHTARI, JSON.stringify({ ad: 'Ayşe Yılmaz' }))
    await ciz('tr')
    expect((screen.getByLabelText(/Ad soyad/) as HTMLInputElement).value).toBe('Ayşe Yılmaz')
    expect(screen.getByRole('status').textContent).toContain('geri getirildi')
  })
})
