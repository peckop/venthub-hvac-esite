import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { KabukListeBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import { HesaplaGovdesi, type HesaplaGovdesiProps } from './hesapla-govdesi'
import { HESAPLA_ANAHTARLARI, metinKur, sorguluAdres } from './hesapla-ortak'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

/** TSR-166: Hesapla sunum gövdesi. Metin gerçek sözlükten süzülür (yalnız test; gövde sözlük almaz). */
function metinOku(dil: 'tr' | 'en'): Record<string, string> {
  const S: Readonly<Record<string, string>> = sozluk(dil)
  const sonuc: Record<string, string> = {}
  for (const a of HESAPLA_ANAHTARLARI) { const d = S[a]; if (d !== undefined) sonuc[a] = d }
  return sonuc
}
const SERIT = { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' }

const taban: HesaplaGovdesiProps = {
  dil: 'TR',
  mobil: false,
  anasayfaHref: '/tr',
  metin: metinOku('tr'),
  serit: SERIT,
  urunler: {
    'VRT-65158': { ad: 'Perde 158', href: '/tr/urunler/vrt-65158' },
    'VRT-65197': { ad: 'Perde 197', href: '/tr/urunler/vrt-65197' },
  },
  veri: HESAP_VERISI,
  urunlerHref: '/tr/urunler',
  fanHref: '/tr/urunler/fanlar',
  teklifHref: '/tr/teklif-iste',
}

afterEach(() => { cleanup(); push.mockClear() })

const kart = (ad: 'basinc' | 'hp' | 'jf'): HTMLElement => {
  const e = document.querySelector<HTMLElement>('[data-hesap="' + ad + '"]')
  if (!e) throw new Error('kart yok: ' + ad)
  return e
}

describe('Hesapla sözlük anahtarları', () => {
  it('çizilen her anahtar TR ve EN sözlükte var (eksik anahtar raporu)', () => {
    const tr = sozluk('tr') as Readonly<Record<string, string>>
    const en = sozluk('en') as Readonly<Record<string, string>>
    expect(HESAPLA_ANAHTARLARI.filter((a) => tr[a] === undefined)).toEqual([])
    expect(HESAPLA_ANAHTARLARI.filter((a) => en[a] === undefined)).toEqual([])
  })
  it('eksik anahtar ⟦anahtar⟧, yer tutucular dolar', () => {
    const A = metinKur({ 'a.b': '{n} adet' })
    expect(A('a.b', { n: 2 })).toBe('2 adet')
    expect(A('yok')).toBe('⟦yok⟧')
  })
  it('sorgulu adres: boş değer yazılmaz, mevcut sorguya & eklenir', () => {
    expect(sorguluAdres('/tr/urunler', { ihtD: '325', ihtP: '' })).toBe('/tr/urunler?ihtD=325')
    expect(sorguluAdres('/tr/x?a=1', { ihtD: '5' })).toBe('/tr/x?a=1&ihtD=5')
    expect(sorguluAdres('/tr/x', { ihtD: undefined })).toBe('/tr/x')
  })
})

describe('Hesapla gövdesi: varsayılan sonuç (HS-6, HS-12, HS-21, HS-52, HS-79, HS-98)', () => {
  it('başlık, dört kart ve test kancaları', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(screen.getAllByRole('heading', { level: 1 })[0]?.textContent).toBe('Hesapla')
    expect(document.querySelector('[data-vh-hesapla]')).not.toBeNull()
    expect(document.querySelector('[data-hesap-arac]')).not.toBeNull()
    for (const a of ['basinc', 'hp', 'jf'] as const) expect(kart(a)).toBeTruthy()
    expect(document.querySelectorAll('[data-hat-satir]')).toHaveLength(3)
  })
  it('URN-331: kap 1200 ile sınırlanmaz, sitenin içerik sınırına (--icerik-max) kadar genişler; şerit ve içerik kabı aynı sınırda', () => {
    render(<HesaplaGovdesi {...taban} />)
    const icerik = document.querySelector<HTMLElement>('[data-vh-hesapla]')
    const serit = document.querySelector<HTMLElement>('[data-hesapla-serit]')
    expect(icerik?.style.maxWidth).toBe('var(--icerik-max)')
    expect(serit?.style.maxWidth).toBe('var(--icerik-max)')
    for (const k of [icerik, serit]) expect(k?.style.maxWidth).not.toBe('1200px')
    expect(icerik?.style.width).toBe('100%')
  })
  it('URN-331: şerit ile başlık arası --kapak-ust kadardır (prototip kabuğu: masaüstü 20, telefon 10); alt bant aralığı 20 kalır', () => {
    render(<HesaplaGovdesi {...taban} />)
    const serit = document.querySelector<HTMLElement>('[data-hesapla-serit]')
    expect(serit?.style.marginTop).toBe('calc(-1 * var(--kapak-ust))')
    // Sütun aralığı 20 (--bosluk-20) + bu alt boşluk = --kapak-ust: masaüstünde 0, telefonda -10.
    expect(serit?.style.marginBottom).toBe('calc(var(--kapak-ust) - var(--bosluk-20))')
    expect((serit?.parentElement as HTMLElement).style.gap).toBe('var(--bosluk-20)')
  })
  it('HS-133 ve canlı ölçüm: sayfada tek h1 (kart başlıkları h2); basınç tablosu satırlarının çocukları hücre/başlık rolünde', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(4)
    const izinli = new Set(['cell', 'columnheader', 'gridcell', 'rowheader'])
    for (const satir of document.querySelectorAll('[role="table"] [role="row"]')) {
      for (const cocuk of satir.children) expect(izinli.has(cocuk.getAttribute('role') ?? '')).toBe(true)
    }
  })
  it('debi 325 m³/h ve hacim 54 m³; basınç 130 Pa ve çalışma noktası; perde ve jet altın değerleri', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(document.body.textContent).toContain('54 m³')
    expect(document.body.textContent).toContain('325 m³/h')
    expect(kart('basinc').querySelector('b[aria-live="polite"]')?.textContent).toBe('130 Pa')
    expect(kart('basinc').textContent).toContain('325 m³/h debide')
    const perde = kart('hp').textContent ?? ''
    expect(perde).toContain('≈ 2.121 m³/h')
    expect(perde).toContain('≈ 9,4 m/s')
    expect(perde).toContain('≈ 56 W')
    expect(perde).toContain('Perde 158')
    expect(perde).toContain('Perde 197')
    const jet = kart('jf').textContent ?? ''
    expect(jet).toContain('18.000 m³/h')
    expect(jet).toContain('27.000 m³/h')
  })
  it('EN: sayı biçimi en-GB', () => {
    render(<HesaplaGovdesi {...taban} dil="EN" metin={metinOku('en')} />)
    expect(kart('hp').textContent).toContain('≈ 2,121 m³/h')
    expect(kart('hp').textContent).toContain('≈ 9.4 m/s')
  })
})

describe('Hesapla gövdesi: durumlar ve etkileşim', () => {
  it('hava debisi: sıfır girdi hata mesajı verir, sonuç – ve düğme pasif; boş girdi hata vermez', () => {
    render(<HesaplaGovdesi {...taban} />)
    const alan = screen.getByLabelText(/^Oda alanı/, { selector: 'input:not([type="range"])' })
    fireEvent.change(alan, { target: { value: '0' } })
    expect(document.body.textContent).toContain('Oda alanı 0’dan büyük bir sayı olmalı.')
    expect(screen.getByRole('button', { name: 'Bu debiyle ürün bul' }).hasAttribute('disabled')).toBe(true)
    fireEvent.change(alan, { target: { value: '' } })
    expect(document.body.textContent).not.toContain('0’dan büyük')
  })
  it('"Bu debiyle ürün bul" ürünler adresine ihtD ile gider', () => {
    render(<HesaplaGovdesi {...taban} />)
    const bag = screen.getByRole('link', { name: 'Bu debiyle ürün bul' })
    expect(bag.getAttribute('href')).toBe('/tr/urunler?ihtD=325')
  })
  it('"Uygun fanları göster" ihtD ve ihtP taşır', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(screen.getByRole('link', { name: 'Uygun fanları göster' }).getAttribute('href')).toBe('/tr/urunler/fanlar?ihtD=325&ihtP=130')
  })
  it('"Bu hatla teklif iste" teklif formuna debi ve basınçla geçer; "✓ Eklendi" gösterilmez', () => {
    render(<HesaplaGovdesi {...taban} />)
    const dugme = screen.getByRole('button', { name: 'Bu hatla teklif iste' })
    fireEvent.click(dugme)
    expect(push).toHaveBeenCalledWith('/tr/teklif-iste?ihtD=325&ihtP=130')
    expect(document.body.textContent).not.toContain('✓')
    expect(document.body.textContent).not.toContain('⟦qr.')
  })
  it('hat boşalınca toplam 0 Pa, fan düğmesi pasif, teklif düğmesi etkin ve ihtP yazılmaz', () => {
    render(<HesaplaGovdesi {...taban} />)
    for (let i = 0; i < 3; i++) fireEvent.click(within(kart('basinc')).getAllByRole('button', { name: 'Bu satırı sil' })[0] as HTMLElement)
    expect(document.querySelectorAll('[data-hat-satir]')).toHaveLength(0)
    expect(kart('basinc').querySelector('b[aria-live="polite"]')?.textContent).toBe('0 Pa')
    expect(within(kart('basinc')).getByRole('button', { name: 'Uygun fanları göster' }).hasAttribute('disabled')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Bu hatla teklif iste' }))
    expect(push).toHaveBeenCalledWith('/tr/teklif-iste?ihtD=325')
  })
  it('"+ Satır ekle" kanal satırı ekler (HS-48 varsayılanları) ve odak yeni satıra geçer', () => {
    render(<HesaplaGovdesi {...taban} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Satır ekle' }))
    const satirlar = document.querySelectorAll<HTMLElement>('[data-hat-satir]')
    expect(satirlar).toHaveLength(4)
    const yeni = satirlar[3]
    expect(yeni?.textContent).toContain('04')
    expect(yeni?.contains(document.activeElement)).toBe(true)
  })
  it('hava perdesi: sınır dışı ölçü hata mesajı verir ve öneri "önce ölçü" der', () => {
    render(<HesaplaGovdesi {...taban} />)
    const en = within(kart('hp')).getByLabelText(/^Kapı eni/, { selector: 'input:not([type="range"])' })
    fireEvent.change(en, { target: { value: '0.2' } })
    expect(kart('hp').textContent).toContain('Kapı eni 0,5–10 m, yüksekliği 1,5–6 m arasında olmalı.')
    expect(kart('hp').textContent).toContain('Önce kapı ölçülerini girin.')
  })
  it('veri null: öneri kartları "model verisi okunamadı" der, hesap sonucu yine çizilir', () => {
    render(<HesaplaGovdesi {...taban} veri={null} />)
    expect(kart('hp').textContent).toContain('Model verisi okunamadı; öneri yok.')
    expect(kart('jf').textContent).toContain('Model verisi okunamadı; öneri yok.')
    expect(kart('hp').textContent).toContain('≈ 2.121 m³/h')
  })
  it('kaynak göster/gizle: varsayılan kapalı, aria-expanded', () => {
    render(<HesaplaGovdesi {...taban} />)
    const dugme = within(kart('hp')).getByRole('button', { name: 'Katsayıları ve kaynaklarını göster' })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(dugme)
    expect(within(kart('hp')).getByRole('button', { name: 'Kaynakları gizle' }).getAttribute('aria-expanded')).toBe('true')
    expect(kart('hp').textContent).toContain('Hava yoğunluğu')
  })
  it('jet fan: tünel seçilince araç etiketi değişir ve ana fan satırı kalkar', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(kart('jf').textContent).toContain('Ana fan debisi')
    fireEvent.change(within(kart('jf')).getByLabelText(/^Uygulama/), { target: { value: 'tunel' } })
    expect(kart('jf').textContent).not.toContain('Ana fan debisi')
    expect(kart('jf').textContent).toContain('Sıkışık trafikte tüneldeki araç')
  })
})

describe('Hesapla "Sırada ne var?" bandı: Teklif listesine git (HS-101, HS-146)', () => {
  const bos = () => {}
  const liste = (urunler: KabukListesi['urunler']): KabukListesi => ({ urunler, ekle: bos, onAdet: bos, onSil: bos, onGeriKoy: bos, onTemizle: bos, onAc: bos, iller: [] })
  const sonraki: HesaplaGovdesiProps['sonraki'] = {
    baslik: 'Sırada ne var?',
    durum: '',
    basaDon: 'Başa dön',
    satirBaslik: '',
    satirlar: [],
    liste: { ad: 'Teklif listesine git ({n} ürün)', alt: 'Listenizi gönderin.', bosGizle: true },
    eylemler: [{ ad: 'Ürünler', alt: 'Tüm ürünler', href: '/tr/urunler' }],
  }
  const goster = (urunler: KabukListesi['urunler'] | null) => render(
    <KabukListeBaglam.Provider value={urunler === null ? null : liste(urunler)}>
      <HesaplaGovdesi {...taban} sonraki={sonraki} />
    </KabukListeBaglam.Provider>,
  )

  it('URN-336: masaüstünde bant sarmalayıcısı 36 üst boşluk alır (20 + 36 = prototipteki 56); telefonda boşluk eklenmez', () => {
    const sarmalayici = (): HTMLElement | null => document.querySelector<HTMLElement>('main#icerik > div > div:last-child')
    render(<HesaplaGovdesi {...taban} mobil={false} sonraki={sonraki} />)
    expect(sarmalayici()?.style.marginTop).toBe('var(--bosluk-36)')
    cleanup()
    render(<HesaplaGovdesi {...taban} mobil sonraki={sonraki} />)
    expect(sarmalayici()?.style.marginTop).toBe('0px')
  })
  it('liste boşken (ya da sağlayıcı yokken) kart hiç çizilmez; "0 ürün" yazılmaz', () => {
    const bosDurumlar: Array<KabukListesi['urunler'] | null> = [null, []]
    for (const u of bosDurumlar) {
      goster(u)
      expect(screen.queryByRole('button', { name: /Teklif listesine git/ })).toBeNull()
      expect(document.body.textContent).not.toMatch(/0 ürün/)
      cleanup()
    }
  })
  it('liste doluyken kart ilk sırada ve sayı başlıktaki Teklif düğmesiyle aynı toplamdır (adet toplamı, satır sayısı değil)', () => {
    goster([{ sku: 'A', ad: 'A', adet: 2 }])
    expect(screen.getByRole('button', { name: /Teklif listesine git/ }).textContent).toContain('Teklif listesine git (2 ürün)')
    cleanup()
    goster([{ sku: 'A', ad: 'A', adet: 1 }, { sku: 'B', ad: 'B', adet: 2 }])
    expect(screen.getByRole('button', { name: /Teklif listesine git/ }).textContent).toContain('(3 ürün)')
  })
})
