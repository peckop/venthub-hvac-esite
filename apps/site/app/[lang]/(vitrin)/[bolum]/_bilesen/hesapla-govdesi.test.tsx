import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { ListeBaglam, ToastBaglam, type ListeDeger } from '@/components/ds/shell/KiyasBaglam'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { hesaplaSecIsle, secHesapla } from '@/lib/hesaplayici/hesapla-sec'
import { BAS, fanSorgusu } from './hesapla-durum'
import { aracGec, HesaplaGovdesi, type GovdeProps } from './hesapla-govdesi.fikstur'
import type { OneriYaniti } from './hesapla-oneri'
import { aracSayfasiMetni, haMetinSuz } from './hesapla-ortak'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

/**
 * TSR-311 dilim 2b: Hesapla aracı gövdesi (şartname HS2-1…HS2-98). Metin gerçek sözlükten süzülür (yalnız test; gövde sözlük almaz). Fan önerisi ucu
 * çekirdek işleviyle (`hesaplaSecIsle`) ve 35 modellik fikstürle sahte `fetch` üzerinden yanıtlanır; ilk öneri, sunucunun yaptığı gibi `ilkOneri` ile gelir.
 * Beklenen sayılar altın vektörlerdendir (oda 325 m³/h 85 Pa; perde 3.600 m³/h, zeminde 3,56 m/s; jet 18.000 m³/h).
 */
const metinOku = (dil: 'tr' | 'en'): Record<string, string> => aracSayfasiMetni(haMetinSuz(sozluk(dil), dil), 'jet') /* üretimle aynı süzgeç (TSR-340): tam sözlükle denemek ham ⟦⟧'yi gizlemişti */
const SERIT = { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' }

const ilkSorgu = fanSorgusu(BAS, 'tr')
const ilkYanit = ilkSorgu ? secHesapla(FAN_FIKSTUR, ilkSorgu) : null
const ILK: OneriYaniti | null = ilkSorgu && ilkYanit ? { sorgu: ilkSorgu, yanit: ilkYanit } : null

const taban: GovdeProps = {
  dil: 'TR',
  mobil: false,
  anasayfaHref: '/tr',
  metin: metinOku('tr'),
  serit: SERIT,
  urunler: { 'VRT-65198': { ad: 'Perde 198', href: '/tr/urunler/vrt-65198' }, 'VRT-65158': { ad: 'Perde 158', href: '/tr/urunler/vrt-65158' }, 'VRT-65197': { ad: 'Perde 197', href: '/tr/urunler/vrt-65197' } },
  veri: HESAP_VERISI,
  teklifHref: '/tr/teklif-iste',
  ilkOneri: ILK,
}

const cagrilar: string[] = []
function fetchKur(mod: 'ok' | 'hata' = 'ok'): void {
  vi.stubGlobal('fetch', vi.fn(async (adres: string) => {
    cagrilar.push(adres)
    if (mod === 'hata') return { ok: false, status: 503, json: async () => ({ durum: 'veri-yok' }) }
    const s = await hesaplaSecIsle(new URL(adres, 'http://x').searchParams, async () => FAN_FIKSTUR)
    return { ok: s.durum === 200, status: s.durum, json: async () => s.govde }
  }))
}

beforeEach(() => {
  fetchKur()
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
})
afterEach(() => {
  cleanup()
  push.mockClear()
  cagrilar.length = 0
  vi.unstubAllGlobals()
  sahneKabi.forEach((s) => s.mockRestore())
  sahneKabi = []
  window.history.replaceState({}, '', '/')
})

/* jsdom'da kap ölçüsü 0'dır ve sahne çizilmez; çizimi okuyan testler ölçü verir. Azaltılmış hareket: çizim hedefine geçişsiz, anında gelir (OPS-1016). */
let sahneKabi: Array<{ mockRestore: () => void }> = []
const sahneCiz = (): void => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
  sahneKabi = [
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640),
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(372),
  ]
}

const aside = (): HTMLElement => {
  const e = document.querySelector<HTMLElement>('aside.ha-sonuc')
  if (!e) throw new Error('sonuç kartı yok')
  return e
}
const h1 = (): string | null => screen.getByRole('heading', { level: 1 }).textContent
/* Bölünmeyen boşluk (U+00A0, TSR-323) karşılaştırmada normal boşluk sayılır. */
const metin = (): string => (document.body.textContent ?? '').replace(/\u00A0/g, ' ')
const sayiKutusu = { selector: 'input:not([type="range"])' }

describe('Hesapla gövdesi: ilk çizim (HS2-3, 6, 7, 9, 11, 13, 14)', () => {
  it('başlık, "Bütün hesaplar" bağlantısı, anlatım anahtarı, test kancaları; varsayılan sonuçlar ve ilk öneriler ağa çıkmadan gelir', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    /* HS3-12: h1 = araç adı (eskiden "Hesapla"); "Hesapla" girişe bağlantıdır. */
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Oda için fan')
    expect(screen.getByRole('link', { name: 'Hesapla' }).getAttribute('href')).toBe('/tr/hesapla')
    expect(document.querySelector('[data-vh-hesapla]')?.className).toBe('ha')
    expect(document.querySelector('[data-vh-hesapla]')?.getAttribute('lang')).toBe('tr')
    /* TSR-332: araçlar arası geçiş şeridi yok; başlığın yanında girişe dönen tek "Bütün hesaplar" bağlantısı, adresi rota tablosundan. */
    expect(Array.from(document.querySelectorAll('.ha-ust a')).map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Bütün hesaplar', '/tr/hesapla']])
    expect(document.querySelectorAll('a[href^="/tr/hesapla/"]')).toHaveLength(0)
    expect(screen.queryByRole('tablist')).toBeNull()
    /* TSR-325: Sade/Mühendis anahtarı yok; tek görünüm, ayrıntı "Detaylı seçim" düğmesinde */
    expect(screen.queryByRole('tab', { name: 'Sade' })).toBeNull()
    expect(screen.queryByRole('tab', { name: 'Mühendis' })).toBeNull()
    expect(screen.queryByText('Anlatım')).toBeNull()
    expect(screen.getByRole('button', { name: 'Detaylı seçim' }).getAttribute('aria-expanded')).toBe('false')
    expect(metin()).toContain('325 m³/h')
    expect(metin()).toContain('85 Pa')
    expect(within(aside()).getByText('Lineo 200 Quiet')).toBeTruthy()
    expect(cagrilar).toHaveLength(0)
    expect(document.querySelectorAll('[data-hat-satir]')).toHaveLength(0)
    expect(document.querySelectorAll('[data-etkin="secim"]')).toHaveLength(6)
  })

  it('sunucu çıktısı (HS2-5): varsayılan ekran, sonuçlar ve ilk öneriler HTML içindedir; eksik anahtar ve NaN yok', () => {
    const html = renderToStaticMarkup(<HesaplaGovdesi {...taban} />)
    expect(html).toContain('data-vh-hesapla')
    expect(html).toContain('325 m³/h')
    expect(html).toContain('85 Pa')
    expect(html).toContain('Lineo 200 Quiet')
    expect(html).not.toContain('⟦')
    expect(html).not.toContain('NaN')
  })

  it('kap sitenin içerik sınırında durur; şerit ile başlık arası --kapak-ust (URN-331); yol şeridinde Anasayfa', () => {
    render(<HesaplaGovdesi {...taban} />)
    const icerik = document.querySelector<HTMLElement>('[data-vh-hesapla]')
    const serit = document.querySelector<HTMLElement>('[data-hesapla-serit]')
    expect(icerik?.style.maxWidth).toBe('var(--icerik-max)')
    expect(serit?.style.maxWidth).toBe('var(--icerik-max)')
    expect(serit?.style.marginTop).toBe('calc(-1 * var(--kapak-ust))')
    expect(serit?.style.marginBottom).toBe('calc(var(--kapak-ust) - var(--bosluk-20))')
    expect(screen.getByRole('link', { name: 'Anasayfa' }).getAttribute('href')).toBe('/tr')
  })

  it('telefon bayrağı: kök "ha mob"; kesit girdinin üstünde (HS2-15, 96)', () => {
    render(<HesaplaGovdesi {...taban} mobil />)
    expect(document.querySelector('[data-vh-hesapla]')?.className).toBe('ha mob')
    expect((document.querySelector('.ha-tezgah')?.firstElementChild as HTMLElement).className).toContain('ha-sahne')
  })
})

describe('Hesapla gövdesi: mekân ve çıkış kuralları (HS2-20…HS2-34)', () => {
  it('banyo: kaynaklı 85 m³/h kutusu, ölçü alanı yok, kanal çapı Ø125 ile uç sorgusu', async () => {
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('radio', { name: /Banyo, WC/ }))
    expect(metin()).toContain('Banyo, WC için en az 85 m³/h')
    expect(metin()).toContain('ASHRAE 62.2')
    expect(screen.queryByLabelText(/^Oda alanı/, sayiKutusu)).toBeNull()
    await waitFor(() => expect(cagrilar.length).toBeGreaterThan(0))
    const q = new URL(cagrilar[cagrilar.length - 1] ?? '', 'http://x').searchParams
    expect(q.get('kul')).toBe('banyo-tuvalet')
    expect(q.get('cap')).toBe('125')
    expect(q.get('q')).toBe('85')
    fireEvent.click(screen.getByRole('button', { name: 'Odama göre kendim hesaplayayım' }))
    expect(screen.getByLabelText(/^Oda alanı/, sayiKutusu)).toBeTruthy()
  })

  it('evin tamamı: alan BOŞ, "Evin toplam alanını girin."; hava değişimi 0,5; depo: alan ve tavan boş', () => {
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('radio', { name: /Evin tamamı/ }))
    expect(screen.getByLabelText(/^Evin toplam alanı/, sayiKutusu)).toHaveProperty('value', '')
    expect(screen.getByLabelText(/^Hava değişimi/, sayiKutusu)).toHaveProperty('value', '0,5')
    expect(metin()).toContain('Evin toplam alanını girin.')
    expect(aside().textContent).toContain('Sonuç burada yazılır.')
    fireEvent.click(screen.getByRole('radio', { name: /Depo, atölye/ }))
    expect(metin()).toContain('Depo alanını ve tavan yüksekliğini girin.')
    expect(screen.getByLabelText(/^Depo alanı/, sayiKutusu)).toHaveProperty('value', '')
  })

  it('elle girilen ölçü mekân değişince korunur', () => {
    render(<HesaplaGovdesi {...taban} />)
    const alan = (): HTMLInputElement => screen.getByLabelText(/^(Oda alanı|Evin toplam alanı|Depo alanı)/, sayiKutusu) as HTMLInputElement
    fireEvent.change(alan(), { target: { value: '30' } })
    fireEvent.click(screen.getByRole('radio', { name: /Evin tamamı/ }))
    expect(alan().value).toBe('30')
  })

  it('sıfır girdi alt hata verir, sonuç –; boş girdi hata vermez (HS2-26)', () => {
    render(<HesaplaGovdesi {...taban} />)
    const alan = screen.getByLabelText(/^Oda alanı/, sayiKutusu)
    fireEvent.change(alan, { target: { value: '0' } })
    expect(metin()).toContain('Oda alanı 0’dan büyük bir sayı olmalı.')
    expect(aside().textContent).toContain('İhtiyacı girin. Sonuç burada yazılır.')
    fireEvent.change(alan, { target: { value: '' } })
    expect(metin()).not.toContain('0’dan büyük')
  })

  it('kanalla dışarı: boy, dirsek ve çap alanları adım 2\'de yinelenmez (yalnız "Detaylı seçim" bağlantısı); duvardan dışarı: kanal yok notu ve çap seçici (HS2-30, 31)', () => {
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('button', { name: /Hava nasıl çıkacak/ }))
    const girdi = document.querySelector('.ha-girdi') as HTMLElement
    expect(within(girdi).queryByLabelText(/^Kanal kaç metre/, sayiKutusu)).toBeNull()
    expect(within(girdi).queryByLabelText(/^Dirsek/, sayiKutusu)).toBeNull()
    expect(within(girdi).getByRole('button', { name: 'Detaylı seçim' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Duvardan dışarı/ }))
    expect(metin()).toContain('Kanal yok; yalnız duvar geçişindeki giriş ve çıkış kaybı hesaplanır.')
    expect(within(girdi).queryByRole('button', { name: 'Detaylı seçim' })).toBeNull()
  })

  it('elle dar çapta hız mekânın sınırını aşarsa uyarı ve "Ø… yap" bağlantısı; tıklanınca uyarı kalkar (HS2-32, HS2-127)', () => {
    window.history.replaceState({}, '', '/?alan=60&cap=200&adim=2')
    render(<HesaplaGovdesi {...taban} />)
    /* 60 × 2,7 × 6 = 972 → 975 m³/h; Ø200'de 8,6 m/s, tek kişilik ofis kolu en çok 6 m/s */
    expect(metin()).toContain('Kanal hızı 8,6 m/s, 6 m/s sınırını aşıyor.')
    fireEvent.click(screen.getByRole('button', { name: 'Ø250 yap' }))
    expect(metin()).not.toContain('sınırını aşıyor')
  })

  it('hesaplanan çap hiçbir kabul alanında sınırı aşmaz; çizimdeki menfez ve kol sayısı özetle aynıdır', () => {
    sahneCiz()
    render(<HesaplaGovdesi {...taban} />)
    const alan = screen.getByLabelText(/^Oda alanı/, sayiKutusu)
    for (const a of ['20', '60', '200', '1000']) {
      fireEvent.change(alan, { target: { value: a } })
      expect(metin()).not.toContain('sınırını aşıyor')
      const adet = Number(/ · (\d+) menfez/.exec((document.querySelector('.ha-hat-bas > span')?.textContent ?? '').replace(/\u00A0/g, ' '))?.[1])
      expect(document.querySelectorAll('[data-menfez]')).toHaveLength(adet)
      expect(document.querySelectorAll('[data-kanal="kol"]')).toHaveLength(adet > 1 ? adet : 0)
    }
  })

  it('ticari mutfak (HS2-126): davlumbaz debisi istenir; 1.500 m³/h Ø280, çizimde davlumbaz var, menfez yok', () => {
    sahneCiz()
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('radio', { name: /Mutfak/ }))
    expect(screen.getByRole('option', { name: 'Ev mutfağı' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Kullanım'), { target: { value: 'ticari-mutfak' } })
    expect(aside().textContent).toContain('Davlumbaz debisini girin.')
    fireEvent.change(screen.getByLabelText(/^Davlumbaz debisi/, sayiKutusu), { target: { value: '1500' } })
    expect(document.querySelector('[data-kanal="ana"]')?.getAttribute('data-cap')).toBe('280')
    expect(document.querySelectorAll('[data-ha="davlumbaz"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-menfez]')).toHaveLength(0)
    expect(metin()).not.toContain('⟦')
  })

  it('URN-443: uç "yedek" (en yakın üç) döndürse de ticari davlumbazda yedek listesi çıkmaz, "teklif isteyin" ekranı gelir', async () => {
    sahneCiz()
    vi.stubGlobal('fetch', vi.fn(async (adres: string) => {
      const g = await hesaplaSecIsle(new URL(adres, 'http://x').searchParams, async () => FAN_FIKSTUR)
      const y = g.govde as { satirlar: unknown[]; yedek: boolean }
      const ornek = y.satirlar[0] ?? (await hesaplaSecIsle(new URLSearchParams('lang=tr&q=170&p=100&cikis=kanal'), async () => FAN_FIKSTUR).then((r) => (r.govde as { satirlar: unknown[] }).satirlar[0]))
      return { ok: true, status: 200, json: async () => ({ ...y, yedek: true, satirlar: [ornek] }) }
    }))
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('radio', { name: /Mutfak/ }))
    fireEvent.change(screen.getByLabelText('Kullanım'), { target: { value: 'ticari-mutfak' } })
    fireEvent.change(screen.getByLabelText(/^Davlumbaz debisi/, sayiKutusu), { target: { value: '1500' } })
    await waitFor(() => { if (!document.querySelector('[data-teklif-isteyin]')) throw new Error('teklif ekranı henüz yok') })
    expect(document.querySelectorAll('article.ha-model')).toHaveLength(0)
  })

  it('URN-443: ticari davlumbazda belgesi olan model çıkmazsa boş liste değil "teklif isteyin" ekranı gelir; ihtiyaç bağlantıda taşınır, kanal önerisi yazmaz', async () => {
    sahneCiz()
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('radio', { name: /Mutfak/ }))
    fireEvent.change(screen.getByLabelText('Kullanım'), { target: { value: 'ticari-mutfak' } })
    fireEvent.change(screen.getByLabelText(/^Davlumbaz debisi/, sayiKutusu), { target: { value: '1500' } })
    const kutu = await waitFor(() => {
      const e = document.querySelector<HTMLElement>('[data-teklif-isteyin]')
      if (!e) throw new Error('teklif ekranı henüz yok')
      return e
    })
    expect(kutu.textContent).toContain('davlumbaz egzozuna uygun, belgesi olan bir model yok')
    const bag = within(kutu).getByRole('link', { name: 'Bu hatla teklif iste' })
    expect(bag.getAttribute('href')).toMatch(/^\/tr\/teklif-iste\?ihtD=1500(&ihtP=\d+)?$/)
    expect(kutu.textContent).not.toContain('basınç kaybını düşürün')
    expect(document.querySelectorAll('article.ha-model')).toHaveLength(0)
  })
})

describe('Hesapla gövdesi: kollu hat tablosu (HS2-125, HS2-128)', () => {
  const ac = (props: GovdeProps = taban): void => {
    sahneCiz()
    window.history.replaceState({}, '', '/?alan=200&yuk=4&detay=1')
    render(<HesaplaGovdesi {...props} />)
  }
  const satirAdlari = (): Array<string | null> => [...document.querySelectorAll('[data-hat-satir]')].map((r) => r.getAttribute('data-hat-satir'))

  it('200 m² × 4 m: menfez, kol, ana kanal, panjur satırları; 4 menfezde ara kanal satırı da gelir', () => {
    ac()
    expect(satirAdlari()).toEqual(['menfez', 'kol', 'yuvarlak', 'panjur'])
    expect(metin()).toContain('2 kol, eşit')
    fireEvent.change(screen.getByLabelText('Menfez adedi'), { target: { value: '4' } })
    expect(satirAdlari()).toEqual(['menfez', 'kol', 'ara', 'yuvarlak', 'panjur'])
    expect(document.querySelectorAll('[data-menfez]')).toHaveLength(4)
    expect(metin()).toContain('4 kol, eşit')
    fireEvent.change(screen.getByLabelText('Menfez adedi'), { target: { value: '' } })
    expect(document.querySelectorAll('[data-menfez]')).toHaveLength(2)
  })

  it('çap ve menfez boyutu kutusunda yalnız ölçü yazar, "hesaplanan" etiketi kutunun altındadır; elle seçilince etiket kalkar (HS2-125)', () => {
    ac()
    const secili = (el: HTMLElement): string => (el as HTMLSelectElement).selectedOptions[0]?.textContent ?? ''
    const kaplar = [...document.querySelectorAll<HTMLElement>('.ha-secim')]
    expect(kaplar).toHaveLength(3)
    for (const k of kaplar) {
      const s = k.querySelector('select') as HTMLSelectElement, adlar = [...s.options].map((o) => o.textContent)
      expect(secili(s)).toMatch(/^(Ø\d+|\d+ × \d+ mm)$/)
      expect(new Set(adlar).size).toBe(adlar.length)
      expect(k.querySelector('small')?.textContent).toBe('hesaplanan')
    }
    const boy = screen.getByLabelText('Menfez boyutu')
    fireEvent.change(boy, { target: { value: '500x300' } })
    expect(secili(boy)).toBe('500 × 300 mm')
    const cap = within(document.querySelector('[data-hat-satir="yuvarlak"]') as HTMLElement).getByLabelText('Çap')
    fireEvent.change(cap, { target: { value: '1120' } })
    expect(secili(cap)).toBe('Ø1120')
    expect(document.querySelectorAll('.ha-secim small')).toHaveLength(1)
    expect([...(cap as HTMLSelectElement).options][0]?.textContent).toBe('Hesaplanan değer')
  })

  it('yetmeyen elle adet gizlenmez: uyarı yazılır; ses satırı "fan hariç" der, parçalar "teklifte belirlenir"', () => {
    ac()
    expect(metin()).toContain('Odada menfez sesi, fan hariç')
    expect(metin()).toContain('teklifte belirlenir')
    expect(metin()).not.toContain('Bu menfezler ses hedefini')
    fireEvent.change(screen.getByLabelText('Menfez adedi'), { target: { value: '1' } })
    expect(metin()).toContain('Bu menfezler ses hedefini')
  })

  const menfezSonucu = (): string => (document.querySelector('[data-ha="menfez-sonucu"]')?.textContent ?? '').replace(/\u00A0/g, ' ')

  it('menfez sonucu "Detaylı seçim" kapalıyken ve fan önerisi hiç gelmese de görünür (HS2-129)', async () => {
    fetchKur('hata')
    window.history.replaceState({}, '', '/?alan=200&yuk=4')
    render(<HesaplaGovdesi {...taban} ilkOneri={null} />)
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Öneri yüklenemedi'))
    expect(document.querySelectorAll('.ha-model')).toHaveLength(0)
    /* MVZ-42 örnek 2: 2 menfez 595×595, 2.400 m³/h, 4 Pa; oturan kişide 14,8 dB(A), katalog tabanının altında */
    expect(menfezSonucu()).toBe('Menfez2 adet, 595 × 595 mm (yaygın boyut)Menfez başına debi2.400 m³/hMenfezin basınç kaybı≈ 4,0 PaOdada menfez sesi, fan hariç< 20 dB(A)')
  })

  it('oda hacmi bilinmiyorsa (banyo, kaynaklı debi) odadaki ses yerine menfezin ses gücü; debi yokken ve duvardan çıkışta satır yok', () => {
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('radio', { name: /Banyo/ }))
    expect(menfezSonucu()).toContain('Bir menfezin ses gücü, fan hariç< 20 dB(A)')
    fireEvent.click(screen.getByRole('radio', { name: /Depo, atölye/ }))
    expect(menfezSonucu()).toBe('')
    cleanup()
    window.history.replaceState({}, '', '/?cikis=duvar')
    render(<HesaplaGovdesi {...taban} />)
    expect(menfezSonucu()).toBe('')
  })

  it('tablo role=table, her satır role=row; menfez satırında boyut ve adet kutusu aynı kapta yan yana, sayı hücreleri telefon etiketi taşır (HS2-65)', () => {
    ac()
    const tablo = screen.getByRole('table')
    expect(within(tablo).getAllByRole('row')).toHaveLength(5)
    const kap = tablo.querySelector('[data-hat-satir="menfez"] .ha-mf') as HTMLElement
    expect(kap.children).toHaveLength(3)
    expect(kap.children[0]?.contains(within(kap).getByLabelText('Menfez boyutu'))).toBe(true)
    expect(kap.children[1]?.contains(within(kap).getByLabelText('Menfez adedi'))).toBe(true)
    for (const s of tablo.querySelectorAll('[data-hat-satir="kol"], [data-hat-satir="yuvarlak"]')) expect(s.querySelectorAll('[data-et]')).toHaveLength(7)
  })

  it.each([['tr', 'Satır', 'Sil'], ['en', 'Row', 'Remove']] as const)('tablo (%s): 11 sütun adı dolu; her satırın çocukları hücre, sütun toplamı 11, girdiler hücrenin içinde (TSR-341)', (dil, ilk, son) => {
    ac({ ...taban, dil: dil === 'en' ? 'EN' : 'TR', metin: metinOku(dil) })
    fireEvent.click(screen.getByRole('button', { name: dil === 'en' ? /Add row/i : /Satır ekle/ }))
    const tablo = screen.getByRole('table')
    const basliklar = within(tablo).getAllByRole('columnheader').map((b) => b.textContent?.trim() ?? '')
    expect(basliklar).toHaveLength(11)
    expect(basliklar.filter((b) => b === '')).toEqual([])
    expect([basliklar[0], basliklar[10]]).toEqual([ilk, son])
    const satirlar = [...tablo.querySelectorAll('[data-hat-satir]')]
    expect(satirlar.length).toBeGreaterThan(4)
    for (const s of satirlar) {
      const cocuk = [...s.children]
      expect(cocuk.map((c) => c.getAttribute('role')).filter((r) => r !== 'cell'), s.getAttribute('data-hat-satir') ?? '').toEqual([])
      expect(cocuk.reduce((n, c) => n + Number(c.getAttribute('aria-colspan') ?? 1), 0)).toBe(11)
    }
  })

  it('EN: aynı satırlar İngilizce, eksik anahtar yok; ekranda marka ve "zorunlu/yürürlükte" iddiası yok', () => {
    ac({ ...taban, dil: 'EN', metin: metinOku('en') })
    expect(metin()).toContain('2 equal branches')
    expect(metin()).toContain('fan excluded')
    expect(metin()).not.toContain('⟦')
    cleanup()
    ac()
    expect(metin()).not.toMatch(/Lindab|zorunlu|yürürlük/i)
  })
})

describe('Hesapla gövdesi: tek görünüm ve "Detaylı seçim" (HS2-10, 27, 60…67; TSR-325)', () => {
  const detayDugme = (): HTMLElement => screen.getByRole('button', { name: /^(Detaylı seçim|Kapat)$/ })

  it('kanal hattı tablosu kapalı başlar; "Detaylı seçim" açar: 3 satır; "+ Satır ekle" yeni kanal satırını panjurdan ÖNCE ekler; satır silinir', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(document.querySelectorAll('[data-hat-satir]')).toHaveLength(0)
    fireEvent.click(detayDugme())
    expect(document.querySelectorAll('[data-hat-satir]')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: /Satır ekle/ }))
    const satirlar = [...document.querySelectorAll<HTMLElement>('[data-hat-satir]')]
    expect(satirlar).toHaveLength(4)
    expect(satirlar[3]?.textContent).toContain('Sabit kayıp')
    expect(satirlar[2]?.textContent).not.toContain('Sabit kayıp')
    fireEvent.click(within(satirlar[2] as HTMLElement).getAllByRole('button').slice(-1)[0] as HTMLElement)
    expect(document.querySelectorAll('[data-hat-satir]')).toHaveLength(3)
  })

  it('tek içerik: tablo kapalıyken yok, cümle "saatte 325 m³"; "Detaylı seçim" açılınca sonuç cümlesi değişmez', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(screen.queryByRole('table')).toBeNull()
    expect((aside().querySelector('.ha-cumle')?.textContent ?? '').replace(/\u00A0/g, ' ')).toContain('Odanız için saatte 325 m³ hava çeken')
    expect(aside().querySelector('.ha-cumle')?.textContent).toContain('dakikada bir yenileyen')
    fireEvent.click(detayDugme())
    expect(screen.getByRole('table')).toBeTruthy()
    expect(aside().querySelector('.ha-cumle')?.textContent).toContain('dakikada bir yenileyen')
    expect(aside().querySelector('.ha-cumle')?.textContent).not.toContain('54,0 m³ × 6 1/h')
  })

  it('düğme: aria-expanded açık/kapalıyı söyler, aria-controls bölümü gösterir, yazısı Kapat olur; odak düğmede kalır', () => {
    render(<HesaplaGovdesi {...taban} />)
    const d = detayDugme()
    d.focus()
    expect(d.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(d)
    const acik = detayDugme()
    expect(acik).toBe(d)
    expect(acik.textContent).toBe('Kapat')
    expect(acik.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(acik)
    const bolum = document.getElementById(acik.getAttribute('aria-controls') ?? '')
    expect(bolum?.querySelector('[data-hat-satir]')).not.toBeNull()
    fireEvent.click(acik)
    expect(detayDugme().getAttribute('aria-expanded')).toBe('false')
    expect(detayDugme().textContent).toBe('Detaylı seçim')
    expect(document.activeElement).toBe(d)
    expect(document.getElementById(acik.getAttribute('aria-controls') ?? '')?.children).toHaveLength(0)
  })

  it('açık/kapalı hâl adreste saklanır: açınca ?detay=1, kapatınca parametre kalkar; diğer parametreler korunur', () => {
    window.history.replaceState({}, '', '/tr/hesapla?mekan=ev&alan=100')
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(detayDugme())
    expect(new URLSearchParams(window.location.search).get('detay')).toBe('1')
    expect(new URLSearchParams(window.location.search).get('alan')).toBe('100')
    fireEvent.click(detayDugme())
    expect(new URLSearchParams(window.location.search).has('detay')).toBe(false)
    expect(new URLSearchParams(window.location.search).get('mekan')).toBe('ev')
  })

  it('adres ?detay=1 bölümü açık getirir; eski ?gor=muh bağlantısı da; ?gor=sade açmaz', () => {
    window.history.replaceState({}, '', '/tr/hesapla?detay=1')
    const a = render(<HesaplaGovdesi {...taban} />)
    expect(detayDugme().getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('[data-hat-satir]')).toHaveLength(3)
    a.unmount()
    window.history.replaceState({}, '', '/tr/hesapla?gor=muh')
    const b = render(<HesaplaGovdesi {...taban} />)
    expect(detayDugme().getAttribute('aria-expanded')).toBe('true')
    b.unmount()
    window.history.replaceState({}, '', '/tr/hesapla?gor=sade')
    render(<HesaplaGovdesi {...taban} />)
    expect(detayDugme().getAttribute('aria-expanded')).toBe('false')
  })

  it('adım 2 "Detaylı seçim" bağlantısı bölümü açar', () => {
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('button', { name: /Hava nasıl çıkacak/ }))
    fireEvent.click(within(document.querySelector('.ha-girdi') as HTMLElement).getByRole('button', { name: 'Detaylı seçim' }))
    expect(within(document.querySelector('.ha-hat') as HTMLElement).getByRole('button', { name: 'Kapat' }).getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('[data-hat-satir]')).toHaveLength(3)
  })

  it('adım 2 bağlantısı klavyeyle (detail 0) basılınca odak kartın başlığına geçer; fareyle odak taşınmaz; aria-expanded ve aria-controls korunur; kart kaydırılır', async () => {
    const kaydir = vi.fn()
    vi.stubGlobal('scrollBy', kaydir)
    Object.defineProperty(window, 'scrollBy', { value: kaydir, configurable: true, writable: true })
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('button', { name: /Hava nasıl çıkacak/ }))
    const kartDugme = (): HTMLElement => within(document.querySelector(".ha-hat") as HTMLElement).getByRole("button", { name: /^(Detaylı seçim|Kapat)$/ })
    const girdi = document.querySelector('.ha-girdi') as HTMLElement
    fireEvent.click(within(girdi).getByRole('button', { name: 'Detaylı seçim' }), { detail: 1 })
    await new Promise((r) => setTimeout(r, 5))
    expect(document.activeElement?.id).not.toBe('ha-detay-baslik')
    expect(kartDugme().getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(kartDugme().getAttribute('aria-controls') ?? '')?.querySelector('[data-hat-satir]')).not.toBeNull()
    fireEvent.click(kartDugme())
    fireEvent.click(within(girdi).getByRole('button', { name: 'Detaylı seçim' }), { detail: 0 })
    await waitFor(() => expect(document.activeElement?.id).toBe('ha-detay-baslik'))
    expect(document.getElementById('ha-detay-karti')?.contains(document.activeElement)).toBe(true)
    expect(kartDugme().getAttribute('aria-expanded')).toBe('true')
  })

  it('aç/kapatta düğmenin ekrandaki yeri korunur (sayfa zıplamaz): düğme 60 px kayarsa aynı kadar kaydırılır', () => {
    const kaydir = vi.fn()
    Object.defineProperty(window, 'scrollBy', { value: kaydir, configurable: true, writable: true })
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const top = this.tagName === 'BUTTON' && this.getAttribute('aria-controls') ? (document.querySelector('.ha-hat-ic') ? 560 : 500) : 0
      return { top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON: () => ({}) }
    })
    try {
      render(<HesaplaGovdesi {...taban} />)
      fireEvent.click(detayDugme())
      expect(kaydir).toHaveBeenCalledWith({ top: 60, behavior: 'auto' })
      kaydir.mockClear()
      fireEvent.click(detayDugme())
      expect(kaydir).toHaveBeenCalledWith({ top: -60, behavior: 'auto' })
    } finally {
      rect.mockRestore()
    }
  })

  it('elle girilen hat debisi kapalı özette de yazılır (TR); boşken ya da geçersizken yazılmaz', () => {
    render(<HesaplaGovdesi {...taban} />)
    const ozet = (): string => (document.querySelector('.ha-hat-bas > span')?.textContent ?? '').replace(/\u00A0/g, ' ')
    expect(ozet()).toBe('Kanal hattı: Ø200, 10 m, 2 dirsek · 1 menfez')
    fireEvent.click(detayDugme())
    const kutu = screen.getByLabelText(/^Hat debisi/, sayiKutusu)
    fireEvent.change(kutu, { target: { value: '500' } })
    fireEvent.click(detayDugme())
    expect(detayDugme().getAttribute('aria-expanded')).toBe('false')
    /* Kanal çapı yeni debiden yeniden hesaplanır (TSR-336) */
    expect(ozet()).toBe('Kanal hattı: Ø250, 10 m, 2 dirsek · 1 menfez · hat debisi 500 m³/h (elle)')
    fireEvent.click(detayDugme())
    fireEvent.change(screen.getByLabelText(/^Hat debisi/, sayiKutusu), { target: { value: 'abc' } })
    expect(ozet()).toBe('Kanal hattı: Ø200, 10 m, 2 dirsek · 1 menfez')
  })

  it('boş ve yanlış girişte özet satırı doğru kalır: debi 0 iken kanal hattı özeti, kanal satırı silinince "yok"; NaN ve eksik anahtar yok', () => {
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.change(screen.getByLabelText(/^Oda alanı/, sayiKutusu), { target: { value: '0' } })
    const ozet = (): string => (document.querySelector('.ha-hat-bas > span')?.textContent ?? '').replace(/\u00A0/g, ' ')
    expect(ozet()).toBe('Kanal hattı: Ø200, 10 m, 2 dirsek')
    fireEvent.click(detayDugme())
    const satirlar = [...document.querySelectorAll<HTMLElement>('[data-hat-satir]')]
    fireEvent.click(within(satirlar[1] as HTMLElement).getAllByRole('button').slice(-1)[0] as HTMLElement)
    expect(ozet()).toBe('Kanal hattı: yok, duvardan çıkış')
    expect(metin()).not.toContain('NaN')
    expect(metin()).not.toContain('⟦')
  })

  it('araç değişince formül kapanır; girdiler korunur (HS2-8); fan formülü "Detaylı seçim" içindedir', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(screen.queryByRole('button', { name: /Nasıl hesapladık/ })).toBeNull()
    fireEvent.click(detayDugme())
    fireEvent.click(screen.getByRole('button', { name: /Nasıl hesapladık/ }))
    expect(document.querySelector('.ha-formul-ic')).not.toBeNull()
    aracGec('perde')
    expect(document.querySelector('.ha-formul-ic')).toBeNull()
    aracGec('fan')
    expect(metin()).toContain('325 m³/h')
  })
})

describe('Hesapla gövdesi: model bölümü ve seçim (HS2-68…HS2-84)', () => {
  it('başlık, en çok beş seri, "Önerilen model"; karta tıklayınca "Seçtiğiniz model"', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Size uygun fanlar' })).toBeTruthy()
    const kartlar = document.querySelectorAll('.ha-model')
    expect(kartlar.length).toBeGreaterThan(1)
    expect(kartlar.length).toBeLessThanOrEqual(5)
    expect(aside().textContent).toContain('Önerilen model')
    const ikinci = kartlar[1]?.querySelector<HTMLElement>('.ha-model-sec')
    if (!ikinci) throw new Error('ikinci kart yok')
    fireEvent.click(ikinci)
    expect(ikinci.getAttribute('aria-pressed')).toBe('true')
    expect(aside().textContent).toContain('Seçtiğiniz model')
  })

  it('tür çipi: tıklanınca uç tür parametresiyle sorulur', async () => {
    render(<HesaplaGovdesi {...taban} />)
    /* URN-443: varsayılan odada duman egzoz ve özel amaçlı seriler artık listede yok, tek grup kalır; çip için iki gruplu çıkış (duvardan dışarı: kanal tipi + aksiyel) seçilir */
    fireEvent.click(screen.getByRole('button', { name: /Hava nasıl çıkacak/ }))
    fireEvent.click(screen.getByRole('radio', { name: /Duvardan dışarı/ }))
    await waitFor(() => expect(document.querySelectorAll('.ha-cip button').length).toBeGreaterThan(1))
    const cipler = document.querySelectorAll('.ha-cip button')
    expect(cipler.length).toBeGreaterThan(1)
    fireEvent.click(cipler[1] as HTMLElement)
    await waitFor(() => expect(cagrilar.some((a) => a.includes('tur='))).toBe(true))
  })

  it('uç hata verirse "yüklenemedi" ve Tekrar; sonuç sayıları geçerli kalır; tekrar dene çalışır', async () => {
    fetchKur('hata')
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.change(screen.getByLabelText(/^Oda alanı/, sayiKutusu), { target: { value: '25' } })
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Öneri yüklenemedi'))
    expect(metin()).toContain('m³/h')
    fetchKur('ok')
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    await waitFor(() => expect(document.querySelectorAll('.ha-model').length).toBeGreaterThan(0))
  })

  it('uygun model yoksa kesik çizgili boş durum ve yedek (gereğinden büyük) satırlar', async () => {
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('radio', { name: /Depo, atölye/ }))
    /* 18.000 m³/h, 185 Pa: fikstürde bu noktayı veren model yok */
    fireEvent.change(screen.getByLabelText(/^Depo alanı/, sayiKutusu), { target: { value: '600' } })
    fireEvent.change(screen.getByLabelText(/^Tavan yüksekliği/, sayiKutusu), { target: { value: '5' } })
    await waitFor(() => expect(document.querySelector('.ha-bos')).not.toBeNull())
    expect(document.querySelector('.ha-bos')?.textContent).toContain('model yok')
    expect(screen.getByRole('button', { name: 'Bütün modellere bak' })).toBeTruthy()
  })

  it('teklif listesine ekleme kabuk bağlamına yazar; "Bu hatla teklif iste" ihtD ve ihtP taşır (HS2-58)', () => {
    const ekle = vi.fn()
    const liste: ListeDeger = { adet: () => 0, onAdet: vi.fn(), ekle }
    render(<ListeBaglam.Provider value={liste}><HesaplaGovdesi {...taban} /></ListeBaglam.Provider>)
    fireEvent.click(within(aside()).getByRole('button', { name: /Teklif listesine ekle/ }))
    expect(ekle).toHaveBeenCalledTimes(1)
    expect(ekle.mock.calls[0]?.[0]).toMatchObject({ sku: 'VRT-17164', adlar: { tr: 'Lineo 200 Quiet' } })
    expect(within(aside()).getByRole('link', { name: 'Bu hatla teklif iste' }).getAttribute('href')).toBe('/tr/teklif-iste?ihtD=325&ihtP=85')
  })

  it('listede olan model için ikinci tıklama teklif sayfasına gider', () => {
    const liste: ListeDeger = { adet: () => 1, onAdet: vi.fn(), ekle: vi.fn() }
    render(<ListeBaglam.Provider value={liste}><HesaplaGovdesi {...taban} /></ListeBaglam.Provider>)
    fireEvent.click(within(aside()).getByRole('button', { name: /Teklif listesinde/ }))
    expect(push).toHaveBeenCalledWith('/tr/teklif-iste')
  })

  /* STS-168: üzerine yazma yalnız otopark eyleminde (hesapla-otopark-eylem.ts). Üç mevcut araç HS2-58 aynen: ikinci basış adedi DEĞİŞTİRMEZ, tost yok, teklif sayfasına gider. */
  it.each([
    ['oda için fan', 'fan'],
    ['hava perdesi', 'perde'],
    ['jet fan', 'jet'],
  ] as const)('%s: listedeyken ikinci basış adedi değiştirmez (ekle/onAdet yok), tost yok, teklif sayfasına gider', (_ad, arac) => {
    const goster = vi.fn()
    const liste: ListeDeger = { adet: () => 4, onAdet: vi.fn(), ekle: vi.fn() }
    render(<ToastBaglam.Provider value={{ goster }}><ListeBaglam.Provider value={liste}><HesaplaGovdesi {...taban} /></ListeBaglam.Provider></ToastBaglam.Provider>)
    aracGec(arac)
    fireEvent.click(within(aside()).getAllByRole('button', { name: /Teklif listesinde/ })[0] as HTMLElement)
    expect(push).toHaveBeenCalledWith('/tr/teklif-iste')
    expect(liste.onAdet).not.toHaveBeenCalled()
    expect(liste.ekle).not.toHaveBeenCalled()
    expect(goster).not.toHaveBeenCalled()
  })

  it.each([
    ['oda için fan', 'fan'],
    ['hava perdesi', 'perde'],
    ['jet fan', 'jet'],
  ] as const)('%s: listede yokken ekler, tost yok, sayfaya gitmez', (_ad, arac) => {
    const goster = vi.fn()
    const liste: ListeDeger = { adet: () => 0, onAdet: vi.fn(), ekle: vi.fn() }
    render(<ToastBaglam.Provider value={{ goster }}><ListeBaglam.Provider value={liste}><HesaplaGovdesi {...taban} /></ListeBaglam.Provider></ToastBaglam.Provider>)
    aracGec(arac)
    fireEvent.click(within(aside()).getAllByRole('button', { name: /teklif listesine ekle/i })[0] as HTMLElement)
    expect(liste.ekle).toHaveBeenCalledTimes(1)
    expect(goster).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })
})

describe('Hesapla gövdesi: perde ve jet fan (HS2-85…HS2-90)', () => {
  it('perde: altın değerler, model adları, cümle; kendi "Detaylı seçim"inde teknik tablo', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('perde')
    /* hazır girdi 1,5 × 2,5 m: 1 × VRT-65198, 3.600 m³/h; v = 2,4 · 11 · √(0,0455 / 2,5) = 3,56 m/s; hedef 3 m/s */
    expect(aside().querySelector('.ha-buyuk')?.textContent).toContain('3.600')
    expect(aside().querySelector('.ha-buyuk')?.textContent).toContain('≈ 3,56')
    expect(aside().querySelector('.ha-cumle')?.textContent?.replace(/\u00A0/g, ' ')).toBe('Kapınızdan inen hava zemine ≈ 3,56 m/s ile ulaşır; bu kapı yüksekliğinde hedef 3 m/s. Sonuç: hava zemine yeterli hızda iniyor, ama rüzgâr için perde tek başına yetmez.')
    expect(metin()).toContain('Perde 198')
    expect(metin()).toContain('Perde 197')
    /* ısıtıcılı model yalnız "ısıtıcılı" seçilince listelenir */
    expect(metin()).not.toContain('Perde 158')
    expect(aside().textContent).toContain('En yakın uygun model')
    expect(aside().querySelector('dl.ha-dl')).toBeNull()
    const d = within(aside()).getByRole('button', { name: 'Detaylı seçim' })
    expect(d.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(d)
    expect(within(aside()).getByRole('button', { name: 'Kapat' }).getAttribute('aria-expanded')).toBe('true')
    expect(aside().querySelector('dl.ha-dl')).not.toBeNull()
    const duz = (e: Element | null): string => (e?.textContent ?? '').replace(/\u00A0/g, ' ')
    const satir = Object.fromEntries(Array.from(aside().querySelectorAll('dl.ha-dl dt')).map((e) => [duz(e), duz(e.nextElementSibling)]))
    expect(satir).toEqual({
      'Zeminde hedef hız': '3 ± 0,5 m/s', 'Çıkış hızı (katalog)': '11 m/s', 'Cihaz boyu': '2 m', 'Ağız genişliği (katalogdan türetilmiş)': '≈ 45 mm',
      'Motor gücü (en yüksek hızda)': '350 W', 'Cephedeki rüzgâr basıncı': '≈ 6,0 Pa',
    })
    expect(new URLSearchParams(window.location.search).get('detay')).toBe('1')
  })

  const yaz = (ad: RegExp, deger: string): void => { fireEvent.change(screen.getByLabelText(ad, sayiKutusu), { target: { value: deger } }) }
  const sec = (ad: string, deger: string): void => { fireEvent.change(screen.getByRole('combobox', { name: ad }), { target: { value: deger } }) }
  const sonuc = (): string => (aside().textContent ?? '').replace(/\u00A0/g, ' ')

  it.each([
    ['1', '2.2', '3,56', '2,5', 'yeter'],
    ['2', '3', '3,25', '3', 'sınırda, teklifte kesinleşir'],
    ['3', '3.5', '2,89', '3', 'sınırda, teklifte kesinleşir'],
  ])('perde, MVZ-43 örneği %s × %s m ekranda: ≈ %s m/s, hedef %s, %s (HS2-131, HS2-132)', (en, boy, z, hedef, hukum) => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('perde')
    yaz(/^Kapı eni/, en); yaz(/^Kapı yüksekliği/, boy); yaz(/^Tasarım rüzgârı/, '2')
    expect(sonuc()).toContain(`≈ ${z} m/s ile ulaşır; bu kapı yüksekliğinde hedef ${hedef} m/s. Sonuç: ${hukum}.`)
  })

  it.each([
    ['tr', /^Kapı eni/, /^Kapı yüksekliği/, /^Tasarım rüzgârı/, 'Sonuç: yeter.', 'Sonuç: sınırda, teklifte kesinleşir.', 'hava zemine yeterli hızda iniyor, ama rüzgâr için perde tek başına yetmez', 'zemindeki hız sınırda, teklifte kesinleşir; rüzgâr için perde tek başına yetmez'],
    ['en', /^Door width/, /^Door height/, /^Design wind speed/, 'Result: enough.', 'Result: borderline, settled in the quote.', 'the air reaches the floor fast enough, but a curtain alone is not enough against the wind', 'the speed at the floor is borderline, settled in the quote; a curtain alone is not enough against the wind'],
  ] as const)('perde (%s): ana cümle zemin hızı, hedef ve rüzgârın birlikte hükmüdür (TSR-341)', (dil, enAd, boyAd, ruzgarAd, yeter, sinirda, yeterRuzgar, sinirdaRuzgar) => {
    render(<HesaplaGovdesi {...taban} dil={dil === 'en' ? 'EN' : 'TR'} metin={metinOku(dil)} ilkOneri={null} arac="perde" />)
    const cumle = (): string => (aside().querySelector('.ha-cumle')?.textContent ?? '').replace(/\u00A0/g, ' ')
    expect(cumle()).toContain(yeterRuzgar)
    expect(cumle()).not.toContain(yeter)
    yaz(ruzgarAd, '2')
    expect(cumle()).toContain(yeter)
    yaz(enAd, '2'); yaz(boyAd, '3')
    expect(cumle()).toContain(sinirda)
    yaz(ruzgarAd, '5')
    expect(cumle()).toContain(sinirdaRuzgar)
    expect(metin()).not.toContain('⟦')
  })

  it.each([
    ['tr', /^Kapı yüksekliği/, 'Bu yükseklik için katalogda model yok: üretici en çok 4 m montaj yüksekliği öneriyor.'],
    ['en', /^Door height/, 'No model in the catalogue for this height: the manufacturer recommends mounting at 4 m at most.'],
  ] as const)('perde (%s): 4 m üstünde hız cümlesi yerine tek hüküm, model yok (TSR-341)', (dil, boyAd, hukum) => {
    render(<HesaplaGovdesi {...taban} dil={dil === 'en' ? 'EN' : 'TR'} metin={metinOku(dil)} ilkOneri={null} arac="perde" />)
    yaz(boyAd, '5')
    expect((aside().querySelector('.ha-cumle')?.textContent ?? '').replace(/\u00A0/g, ' ')).toBe(hukum)
    expect(sonuc().split(hukum)).toHaveLength(2)
    expect(sonuc()).not.toMatch(/bu cihazlar yetmez|these units are not enough/)
  })

  it('perde: 4 m üstünde öneri ve teklif düğmesi yok; en hızlı cihazın sayıları kalır', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('perde')
    yaz(/^Kapı yüksekliği/, '5')
    expect(within(aside()).queryByRole('button', { name: /teklif listesine ekle/i })).toBeNull()
    expect(aside().querySelector('.ha-buyuk')?.textContent).toContain('≈')
  })

  it('perde: sıcaklık eşitse Dm sayısı yerine yönlendirme; soğuk oda (eksi derece) hesaplanır; Dm hüküm vermez (HS2-133)', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('perde')
    expect(sonuc()).toContain('Sıcak-soğuk direnci (Dm): ≈ 1,23.')
    yaz(/^Dış sıcaklık/, '-20')
    expect(sonuc()).toMatch(/Sıcak-soğuk direnci \(Dm\): ≈ 0,\d\d\./)
    expect(sonuc()).toContain('hava zemine yeterli hızda iniyor')
    yaz(/^Dış sıcaklık/, '20')
    expect(sonuc()).toContain('birbirinden farklı iki sıcaklık girin')
  })

  it('perde: rüzgâr ya da basınç sınırı geçilince uyarır, içindeyse uyarmaz (HS2-134)', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('perde')
    expect(aside().querySelector('.ha-uyari')?.textContent).toContain('hava kilidi ya da döner kapı')
    yaz(/^Tasarım rüzgârı/, '2')
    expect(aside().querySelector('.ha-uyari')).toBeNull()
    expect(sonuc()).toContain('sınırın (3 m/s, 3 Pa) içinde')
    /* açık cephe: 0,7 · 0,5 · 1,204 · 2,8² = 3,3 Pa > 3 Pa (rüzgâr 3 m/s altında) */
    yaz(/^Tasarım rüzgârı/, '2.8'); sec('Cephe rüzgâra ne kadar açık?', 'acik')
    expect(aside().querySelector('.ha-uyari')?.textContent?.replace(/\u00A0/g, ' ')).toContain('≈ 3,3 Pa')
  })

  it.each([
    ['tr', 'Cephe rüzgâra ne kadar açık?', /^Tasarım rüzgârı/, 'Korunaklı cephede sınır yalnız basınçtır (3 Pa)', 'Basınç 3 Pa’yı geçince perde tek başına yetmez'],
    ['en', 'How exposed is the façade to wind?', /^Design wind speed/, 'On a sheltered façade only the pressure limit applies (3 Pa)', 'Once the pressure passes 3 Pa, a curtain alone is not enough'],
  ] as const)('perde (%s): korunaklı cephede 5 m/s uyarmaz, 10 m/s uyarır; metin 3 m/s sınırından söz etmez (HS2-134)', (dil, cephe, ruzgar, uygun, yetmez) => {
    render(<HesaplaGovdesi {...taban} dil={dil === 'en' ? 'EN' : 'TR'} metin={metinOku(dil)} ilkOneri={null} arac="perde" />)
    sec(cephe, 'korunakli')
    expect(aside().querySelector('.ha-uyari')).toBeNull()
    expect(sonuc()).toContain(uygun)
    yaz(ruzgar, '10')
    const uyari = (aside().querySelector('.ha-uyari')?.textContent ?? '').replace(/\u00A0/g, ' ')
    expect(uyari).toContain(yetmez)
    expect(uyari).not.toContain('3 m/s')
  })

  it('perde: "Isıtıcılı" seçilince yalnız ısıtıcılı modeller (HS2-135)', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('perde')
    sec('Isıtma', 'var')
    expect(metin()).toContain('Perde 158')
    expect(metin()).not.toContain('Perde 197')
  })

  it.each(['tr', 'en'] as const)('perde metni (%s): kaynaksız sayı, yürürlük ya da zorunluluk iddiası yok; eksik anahtar yok', (dil) => {
    render(<HesaplaGovdesi {...taban} dil={dil === 'en' ? 'EN' : 'TR'} metin={metinOku(dil)} ilkOneri={null} arac="perde" />)
    fireEvent.click(screen.getByRole('button', { name: dil === 'en' ? /source/i : /kaynak/i }))
    expect(document.querySelectorAll('.ha-kay > div')).toHaveLength(20)
    expect(metin()).not.toMatch(/zorunlu|yürürlük|kaynaksız|mandatory|in force|no source|unsourced/i)
    expect(metin()).not.toMatch(/⟦|undefined|NaN/)
  })

  it('perde: ölçü sınır dışıysa büyük sayılar çizilmez', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('perde')
    fireEvent.change(screen.getAllByLabelText(/Kapı eni|Perde eni|^Kapı genişliği/i, sayiKutusu)[0] as HTMLElement, { target: { value: '0' } })
    expect(aside().querySelector('.ha-buyuk')).toBeNull()
  })

  it('jet fan: 18.000 m³/h; cümle otopark; kendi "Detaylı seçim"inde itki ve belirleyen satırı', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('jet')
    expect(aside().textContent).toContain('18.000')
    expect(aside().querySelector('.ha-cumle')?.textContent).toContain('Otoparkınızın havasını temiz tutmak için')
    expect(aside().querySelector('dl.ha-dl')).toBeNull()
    fireEvent.click(within(aside()).getByRole('button', { name: 'Detaylı seçim' }))
    const dt = Array.from(aside().querySelectorAll('dl.ha-dl dt')).map((e) => e.textContent)
    expect(dt).toContain(sozluk('tr')['jf.itki'])
    expect(dt).toContain(sozluk('tr')['jf.belirleyen'])
    expect(aside().querySelector('.ha-cumle')?.textContent).not.toContain(sozluk('tr')['jf.belirleyen'])
  })

  it('jet fan otopark: sonuç kartı, cümle, model satırı, çizim ve çizimin alt satırı aynı adedi yazar (TSR-335; 50 × 20 m, 2.175 araç, hepsi hareketli → kat planındaki gibi 4)', () => {
    const en = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(696), boy = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(540)
    render(<HesaplaGovdesi {...taban} arac="jet" />)
    for (const [ad, deger] of [['jf.kapasite', '2175'], ['ha.ot-pay', '100']] as const) fireEvent.change(screen.getByLabelText((t) => t.startsWith(sozluk('tr')[ad] ?? '⟦'), sayiKutusu), { target: { value: deger } })
    expect(aside().querySelector('.ha-buyuk')?.textContent).toContain('Jet fan4')
    expect(aside().querySelector('.ha-cumle')?.textContent?.replace(/\u00A0/g, ' ')).toContain('4 jet fan')
    expect(aside().textContent).toContain('4 × ')
    expect(metin()).toContain('4 adet; sayıyı itki belirler.')
    expect(document.querySelectorAll('.ha-sahne [data-fan]')).toHaveLength(4)
    expect(document.querySelector('.ha-sahne-ic')?.textContent?.replace(/\u00A0/g, ' ')).toContain('50 m × 20 m · 4 jet fan')
    en.mockRestore(); boy.mockRestore()
  })

  it('jet fan tüneli (TSR-340): dumanda yangın gücü ve karşı basınç sorulur; kritik hız, yan değer ve kayıplar yazılır; adet alt sınırdır; sabit 3 m/s metni yok', () => {
    render(<HesaplaGovdesi {...taban} arac="jet" />)
    const kutu = (ad: RegExp) => screen.queryByLabelText(ad, sayiKutusu), sec = (ad: RegExp, v: string) => fireEvent.change(screen.getByRole('combobox', { name: ad }), { target: { value: v } })
    expect(kutu(/^Hareket eden araç/)).not.toBeNull()
    expect(metin()).toContain('1996 filosu')
    expect(metin()).toContain('İtki boyutlandırma ölçütü değildir')
    sec(/^Uygulama/, 'tunel')
    expect([kutu(/^Pik saatte/), kutu(/^Saatlik trafik/) === null, screen.queryByRole('combobox', { name: /^Yangın gücü/ })]).toEqual([null, false, null])
    sec(/^Çalışma/, 'duman')
    for (const [ad, v] of [[/^Uzunluk/, '200'], [/^Genişlik/, '10'], [/^Yükseklik/, '5']] as const) fireEvent.change(kutu(ad) as HTMLElement, { target: { value: v } })
    const yazi = () => (aside().textContent ?? '').replace(/\u00A0/g, ' ')
    expect(Array.from((screen.getByRole('combobox', { name: /^Yangın gücü/ }) as HTMLSelectElement).options).map((o) => o.textContent).filter(Boolean)).toEqual(['30 MW', '200 MW'])
    expect(yazi()).toContain('30 MW yangının dumanını')
    expect(yazi()).toMatch(/en az \d+ jet fan/)
    expect(yazi()).toContain('Bu adet alt sınırdır')
    expect(yazi()).not.toContain('sabit 3 m/s')
    fireEvent.click(within(aside()).getByRole('button', { name: 'Detaylı seçim' }))
    for (const t of ['≈ 3,01 m/s', '≈ 2,52 m/s', '≈ 10,9 Pa', '20 Pa', '≈ 30,9 Pa']) expect(yazi()).toContain(t)
    expect(yazi()).not.toContain('kaynaklı bir basınç kaybı bulunamadı')
    sec(/^Yangın gücü/, '200')
    expect(yazi()).toContain('100 Pa')
    expect(yazi()).not.toContain('kaynaklı bir basınç kaybı bulunamadı') /* 5 ve 50 MW seçenekleri kaldırıldı (kaynaksız sayı yok) */
    fireEvent.change(kutu(/^Rüzgârın karşı basıncı/) as HTMLElement, { target: { value: '-5' } })
    expect(yazi()).toContain('Karşı basınç 0 ya da daha büyük')
    expect(metin()).not.toContain('⟦')
  })

  it('formül bölümü: perde için kaynak listesi 20 satır, jet için 31 satır', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('perde')
    fireEvent.click(screen.getByRole('button', { name: /kaynak/i }))
    expect(document.querySelectorAll('.ha-kay > div')).toHaveLength(20)
    aracGec('jet')
    fireEvent.click(screen.getByRole('button', { name: /kaynak/i }))
    expect(document.querySelectorAll('.ha-kay > div')).toHaveLength(31)
  })
})

describe('Hesapla gövdesi: adres parametreleri (HS2-12)', () => {
  it('araç yoldan gelir (HS3-7): ?detay=1 ve eski ?gor=muh Detaylı seçimi açık getirir; adresteki ?arac= okunmaz', () => {
    window.history.replaceState({}, '', '/tr/hesapla/hava-perdesi?detay=1')
    const a = render(<HesaplaGovdesi {...taban} arac="perde" />)
    expect(h1()).toBe('Hava perdesi')
    expect(aside().querySelector('dl.ha-dl')).not.toBeNull()
    a.unmount()
    window.history.replaceState({}, '', '/tr/hesapla/jet-fan?gor=muh')
    const b = render(<HesaplaGovdesi {...taban} arac="jet" />)
    expect(h1()).toBe('Jet fan')
    expect(aside().querySelector('dl.ha-dl')).not.toBeNull()
    b.unmount()
    window.history.replaceState({}, '', '/tr/hesapla/oda-icin-fan?arac=jet')
    render(<HesaplaGovdesi {...taban} />)
    expect(h1()).toBe('Oda için fan')
  })

  it('?mekan=ev&alan=100 elle girildi sayılır', () => {
    window.history.replaceState({}, '', '/tr/hesapla?mekan=ev&alan=100')
    render(<HesaplaGovdesi {...taban} />)
    expect((screen.getByLabelText(/^Evin toplam alanı/, sayiKutusu) as HTMLInputElement).value).toBe('100')
  })
})

describe('Hesapla gövdesi: EN (sayı biçimi, "duct" terimi)', () => {
  const en = { ...taban, dil: 'EN' as const, metin: metinOku('en'), ilkOneri: null }
  it('perde sayıları en-GB: 3,600 ve 3.56; eksik anahtar yok', () => {
    render(<HesaplaGovdesi {...en} />)
    aracGec('perde')
    expect(aside().textContent).toContain('3,600')
    expect(aside().querySelector('.ha-cumle')?.textContent?.replace(/\u00A0/g, ' ')).toContain('≈ 3.56 m/s; the target for this door height is 3 m/s. Result: the air reaches the floor fast enough, but a curtain alone is not enough against the wind.')
    expect(document.querySelector('[data-vh-hesapla]')?.getAttribute('lang')).toBe('en')
    expect(metin()).not.toContain('⟦')
  })
  it('Detaylı seçim EN: "Selection details" / "Close" (üretilmiş sözlükteki "Detailed selection" yinelenmez, INV-YENI-SITE-SOZLUK-2), özet "Duct run", aria-expanded; perde ve jet aynı davranır', () => {
    render(<HesaplaGovdesi {...en} />)
    expect(screen.queryByRole('link', { name: /Engineer|Compact/ })).toBeNull()
    expect((document.querySelector('.ha-hat-bas > span')?.textContent ?? '').replace(/\u00A0/g, ' ')).toBe('Duct run: Ø200, 10 m, 2 bends · 1 grille')
    const d = screen.getByRole('button', { name: 'Selection details' })
    expect(d.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(d)
    expect(screen.getByRole('button', { name: 'Close' }).getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('[data-hat-satir]')).toHaveLength(3)
    fireEvent.change(screen.getByLabelText(/^Line flow|^Run flow|flow/i, sayiKutusu), { target: { value: '500' } })
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect((document.querySelector('.ha-hat-bas > span')?.textContent ?? '').replace(/\u00A0/g, ' ')).toBe('Duct run: Ø250, 10 m, 2 bends · 1 grille · run flow 500 m³/h (manual)')
    fireEvent.click(screen.getByRole('button', { name: 'Selection details' }))
    for (const arac of ['perde', 'jet'] as const) {
      aracGec(arac)
      expect(within(aside()).getByRole('button', { name: 'Close' }).getAttribute('aria-expanded')).toBe('true')
      expect(aside().querySelector('dl.ha-dl')).not.toBeNull()
    }
    expect(metin()).not.toContain('⟦')
  })
  it('TSR-328: giriş kutuları EN ondalık nokta, TR ondalık virgül gösterir; "2.7" ve "2,7" aynı sonucu verir', () => {
    render(<HesaplaGovdesi {...en} />)
    const yuk = (): HTMLInputElement => screen.getByLabelText(/^Ceiling height/, sayiKutusu) as HTMLInputElement
    expect(yuk().value).toBe('2.7')
    fireEvent.change(yuk(), { target: { value: '2,7' } })
    expect(yuk().value).toBe('2.7')
    const a = aside().textContent
    fireEvent.change(yuk(), { target: { value: '2.7' } })
    expect(yuk().value).toBe('2.7')
    expect(aside().textContent).toBe(a)
    aracGec('perde')
    for (const k of [screen.getByLabelText(/^Door width/, sayiKutusu), screen.getByLabelText(/^Door height/, sayiKutusu)]) expect((k as HTMLInputElement).value).toMatch(/^\d+\.\d$/)
    cleanup()
    render(<HesaplaGovdesi {...taban} ilkOneri={null} />)
    fireEvent.change(screen.getByLabelText(/^Tavan yüksekliği/, sayiKutusu), { target: { value: '2.7' } })
    expect((screen.getByLabelText(/^Tavan yüksekliği/, sayiKutusu) as HTMLInputElement).value).toBe('2,7')
  })
  it('fan: "duct" kullanılır, "boru" ve eksik anahtar yok', () => {
    render(<HesaplaGovdesi {...en} />)
    fireEvent.click(screen.getByRole('button', { name: /How will the air leave|exit|Step 2|^2/i }))
    expect(metin().toLowerCase()).toContain('duct')
    expect(metin()).not.toContain('⟦')
    expect(metin().toLowerCase()).not.toContain('boru')
  })
})

describe('Hesapla gövdesi: telefon özet çubuğu ve hareket (HS2-91, 37)', () => {
  it('özet çubuğu çizilir (CSS yalnız ≤900 px gösterir): seçili modelin özeti, sabit konum', () => {
    render(<HesaplaGovdesi {...taban} />)
    const cubuk = document.querySelector<HTMLElement>('.ha-ozet')
    expect(cubuk?.textContent).toContain('325 m³/h · 85 Pa')
    expect(cubuk?.textContent).toContain('Lineo 200 Quiet')
    expect(cubuk?.style.position).toBe('fixed')
  })
  it('reduced-motion akış ve pervaneyi durdurur, geçişleri kapatır', () => {
    const kok = path.join(process.cwd(), 'app', '[lang]', '(vitrin)', '[bolum]', '_bilesen')
    const arac = readFileSync(path.join(kok, 'hesapla-arac.css'), 'utf8')
    const sahne = readFileSync(path.join(kok, 'hesapla-sahne.css'), 'utf8')
    expect(arac).toContain('@media (prefers-reduced-motion:reduce){.ha *{transition:none!important}}')
    expect(sahne).toMatch(/prefers-reduced-motion:reduce\)\{\.ha-akis,\.ha-don\{animation:none\}\}/)
  })
})

describe('Hesapla gövdesi: girdi üst sınırı (TSR-330)', () => {
  const alanKutusu = (): HTMLInputElement => screen.getByLabelText(/^Oda alanı/, sayiKutusu) as HTMLInputElement
  const en = { ...taban, dil: 'EN' as const, metin: metinOku('en'), ilkOneri: null }

  it('kutu: 100.000 m² geçerli (hata yok, sonuç var); 100.001 hata: "En çok 100.000 m²", aria-invalid, sonuç boş, değer kırpılmaz', () => {
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.change(alanKutusu(), { target: { value: '100000' } })
    expect(alanKutusu().getAttribute('aria-invalid')).toBeNull()
    expect(metin()).not.toContain('En çok')
    expect(aside().textContent).not.toContain('İhtiyacı girin')
    fireEvent.change(alanKutusu(), { target: { value: '100001' } })
    expect(alanKutusu().value).toBe('100001')
    expect(alanKutusu().getAttribute('aria-invalid')).toBe('true')
    expect(metin()).toContain('En çok 100.000 m²')
    expect(aside().textContent).toContain('İhtiyacı girin. Sonuç burada yazılır.')
    expect(metin()).not.toContain('NaN')
    fireEvent.change(alanKutusu(), { target: { value: '1e9' } })
    expect(alanKutusu().value).toBe('1e9')
    expect(metin()).toContain('En çok 100.000 m²')
    expect(aside().textContent).toContain('İhtiyacı girin. Sonuç burada yazılır.')
  })

  it('tavan 100 m ve değişim 1.000: tam sınır geçerli, üstü "En çok" (TR)', () => {
    render(<HesaplaGovdesi {...taban} />)
    const yuk = screen.getByLabelText(/^Tavan yüksekliği/, sayiKutusu) as HTMLInputElement
    fireEvent.change(yuk, { target: { value: '100' } })
    expect(yuk.getAttribute('aria-invalid')).toBeNull()
    fireEvent.change(yuk, { target: { value: '100,5' } })
    expect(yuk.getAttribute('aria-invalid')).toBe('true')
    expect(metin()).toContain('En çok 100 m')
    fireEvent.change(yuk, { target: { value: '2,7' } })
    const deg = screen.getByLabelText(/^Hava değişimi/, sayiKutusu) as HTMLInputElement
    fireEvent.change(deg, { target: { value: '1000' } })
    expect(deg.getAttribute('aria-invalid')).toBeNull()
    fireEvent.change(deg, { target: { value: '1001' } })
    expect(deg.getAttribute('aria-invalid')).toBe('true')
    expect(metin()).toContain('En çok 1.000 1/h')
  })

  it('"2.7" ve "2,7" ikisi de geçerli ve aynı sonucu verir', () => {
    render(<HesaplaGovdesi {...taban} />)
    const yuk = screen.getByLabelText(/^Tavan yüksekliği/, sayiKutusu) as HTMLInputElement
    fireEvent.change(yuk, { target: { value: '2.7' } })
    expect(yuk.getAttribute('aria-invalid')).toBeNull()
    expect(metin()).toContain('325 m³/h')
    fireEvent.change(yuk, { target: { value: '2,7' } })
    expect(yuk.getAttribute('aria-invalid')).toBeNull()
    expect(metin()).toContain('325 m³/h')
  })

  it('adres: alan=100001 kutuda aynen görünür, hata ve boş sonuç; alan=100000 geçerli', () => {
    window.history.replaceState({}, '', '/tr/hesapla?alan=100001')
    render(<HesaplaGovdesi {...taban} />)
    expect(alanKutusu().value).toBe('100001')
    expect(alanKutusu().getAttribute('aria-invalid')).toBe('true')
    expect(metin()).toContain('En çok 100.000 m²')
    expect(aside().textContent).toContain('İhtiyacı girin. Sonuç burada yazılır.')
    cleanup()
    window.history.replaceState({}, '', '/tr/hesapla?alan=100000')
    render(<HesaplaGovdesi {...taban} />)
    expect(alanKutusu().getAttribute('aria-invalid')).toBeNull()
  })

  it('EN: "At most 100,000 m²"', () => {
    render(<HesaplaGovdesi {...en} />)
    fireEvent.change(screen.getByLabelText(/^Floor area/, sayiKutusu), { target: { value: '100001' } })
    expect(metin()).toContain('At most 100,000 m²')
    expect(metin()).not.toContain('⟦')
  })

  it('jet fan: yükseklik 100 geçerli, 100,5 hata ve sonuç hesaplanmaz; kapasite için en çok 100.000 araç', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('jet')
    const yuk = screen.getByLabelText(/^Yükseklik/, sayiKutusu) as HTMLInputElement
    fireEvent.change(yuk, { target: { value: '100' } })
    expect(yuk.getAttribute('aria-invalid')).toBeNull()
    fireEvent.change(yuk, { target: { value: '100,5' } })
    expect(yuk.getAttribute('aria-invalid')).toBe('true')
    expect(metin()).toContain('En çok 100 m')
    expect(aside().textContent).toContain('izin verilen üst sınırı aşıyor')
    expect(aside().textContent).not.toContain('18.000')
    fireEvent.change(yuk, { target: { value: '3' } })
    const kap = screen.getByLabelText(/^Araç kapasitesi/, sayiKutusu) as HTMLInputElement
    fireEvent.change(kap, { target: { value: '100001' } })
    expect(kap.getAttribute('aria-invalid')).toBe('true')
    expect(metin()).toContain('En çok 100.000 araç')
  })

  it('hava perdesi: kapı eni 10 m geçerli, 10,5 "En çok 10 m" (eski sınır korunur)', () => {
    render(<HesaplaGovdesi {...taban} />)
    aracGec('perde')
    const en10 = screen.getByLabelText(/^Kapı eni/, sayiKutusu) as HTMLInputElement
    fireEvent.change(en10, { target: { value: '10' } })
    expect(en10.getAttribute('aria-invalid')).toBeNull()
    fireEvent.change(en10, { target: { value: '10,5' } })
    expect(en10.getAttribute('aria-invalid')).toBe('true')
    expect(metin()).toContain('En çok 10 m')
  })

  it('hava perdesi alt sınırı (TSR-334): 0,5 m kırpılmaz, "En az 0,9 m" yazar, hesap ve öneri yok; 0,9 m hesaplanır; kaydırıcı aynı sınırdan başlar', () => {
    render(<HesaplaGovdesi {...taban} arac="perde" />)
    const kutu = screen.getByLabelText(/^Kapı eni/, sayiKutusu) as HTMLInputElement
    expect(kutu.closest('[data-vh-metin-girisi]')?.querySelector('input[type="range"]')?.getAttribute('min')).toBe('0.9')
    fireEvent.change(kutu, { target: { value: '0,5' } })
    expect(kutu.value).toBe('0,5')
    expect(kutu.getAttribute('aria-invalid')).toBe('true')
    expect(metin()).toContain('En az 0,9 m')
    expect(aside().textContent?.replace(/\u00A0/g, ' ')).toBe('Kapı eni 0,9–10 m, yüksekliği 1,5–6 m arasında olmalı.')
    expect(metin()).not.toContain('⟦')
    fireEvent.change(kutu, { target: { value: '0,9' } })
    expect(kutu.getAttribute('aria-invalid')).toBeNull()
    expect(metin()).not.toContain('En az 0,9 m')
    expect(aside().textContent).toContain('m³/h')
  })

  it('hava perdesi alt sınırı EN: "At least 0.9 m" (ondalık nokta)', () => {
    render(<HesaplaGovdesi {...en} arac="perde" />)
    const kutu = screen.getByLabelText(/^Door width/, sayiKutusu) as HTMLInputElement
    fireEvent.change(kutu, { target: { value: '0.5' } })
    expect(kutu.value).toBe('0.5')
    expect(metin()).toContain('At least 0.9 m')
    expect(aside().textContent?.replace(/\u00A0/g, ' ')).toBe('Door width must be 0.9–10 m and height 1.5–6 m.')
  })
})

describe('ham anahtar yok: her araç sayfası, TR ve EN (TSR-340)', () => {
  const ARACLAR = ['fan', 'perde', 'jet'] as const
  it.each(ARACLAR.flatMap((a) => (['tr', 'en'] as const).map((dil) => [a, dil] as const)))('%s · %s: açılış ekranında ⟦ yok', (arac, dil) => {
    render(<HesaplaGovdesi {...taban} dil={dil === 'en' ? 'EN' : 'TR'} metin={metinOku(dil)} ilkOneri={null} arac={arac} />)
    expect(metin()).not.toContain('⟦')
  })
  it.each(['tr', 'en'] as const)('jet · %s: tünel normal ve duman kipinde de ⟦ yok', (dil) => {
    render(<HesaplaGovdesi {...taban} dil={dil === 'en' ? 'EN' : 'TR'} metin={metinOku(dil)} ilkOneri={null} arac="jet" />)
    const sec = (ad: RegExp, v: string) => fireEvent.change(screen.getByRole('combobox', { name: ad }), { target: { value: v } })
    sec(/^(Uygulama|Application)/, 'tunel')
    expect(metin()).not.toContain('⟦')
    sec(/^(Çalışma|Operation|Mode)/, 'duman')
    expect(metin()).not.toContain('⟦')
  })
})
