import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ProductPicker } from './ProductPicker'
import { ProductQuickAdd, hizliYaziCoz } from './ProductQuickAdd'
import { QuoteLineTable, iskontoDagit, type QuoteLine } from './QuoteLineTable'

/** TSR-111 son grup: hızlı ürün, ürün seçici, teklif satırları. */
afterEach(cleanup)

const METIN: Record<string, string> = {
  'pq.coklu': '{n} satır ekle', 'pq.serbest': 'Serbest satır: {a}', 'pq.serbest-sor': 'Emin misiniz: {a}', 'pq.yok': 'Ürün yok', 'pq.katalogda-ara': 'Katalogda ara', 'pq.hizli-urun': 'Hızlı ürün: {a}',
  'ps.baslik': 'Ürün seç', 'ps.kapat': 'Kapat', 'ps.kategori': 'Kategori', 'ps.ara': 'Ara', 'ps.ara-ipucu': 'Kod ya da ad', 'ps.uyan': '{n} model', 'ps.secilen': 'Seçilen {n}', 'ps.ekle': '{n} ürün ekle', 'ps.hepsi': 'Hepsini seç', 'ps.tumu': 'Tümü ({n})', 'ps.daha': '{n} daha', 'ps.secim-yok': 'Seçim yok',
  'ql.urun': 'Ürün', 'ql.adet': 'Adet', 'ql.fiyat': 'Fiyat', 'ql.isk': 'İsk', 'ql.kdv': 'KDV', 'ql.tutar': 'Tutar', 'ql.ad': 'Ürün adı', 'ql.ad-ipucu': 'Ad yazın', 'ql.sec': 'Seç', 'ql.hepsini-sec': 'Hepsini seç', 'ql.tur-hizmet': 'Hizmet', 'ql.tur-diger': 'Diğer', 'ql.aciklama-ekle': 'Açıklama ekle', 'ql.alternatif': 'Alternatif', 'ql.kapat': 'Kapat', 'ql.toplu': 'Toplu işlem', 'ql.secili-n': '{n} seçili', 'ql.secimi-kaldir': 'Seçimi kaldır', 'ql.bolum-n': '{n} kalem', 'ql.bolum-eylem': '{b} işlemleri', 'dt.eylemler': 'İşlemler', 'ql.iz-siparis': 'Sipariş', 'ql.stok': 'Stok',
}

describe('ProductQuickAdd', () => {
  it('yazı çözümü arşivdeki gibi: sonda ya da başta adet', () => {
    expect(hizliYaziCoz('AVE-20200 × 2')).toEqual({ q: 'AVE-20200', n: 2 })
    expect(hizliYaziCoz('2 lineo')).toEqual({ q: 'lineo', n: 2 })
    expect(hizliYaziCoz('lineo x0')).toEqual({ q: 'lineo', n: 1 })
    expect(hizliYaziCoz('QE60')).toEqual({ q: 'QE60', n: 1 })
  })

  function Sar(p: Omit<Parameters<typeof ProductQuickAdd>[0], 'deger' | 'onDeger'>) {
    const [v, setV] = useState('')
    return <ProductQuickAdd {...p} deger={v} onDeger={setV} />
  }

  it('↓ ve Enter seçili öneriyi adetle ekler; Esc kapatır; axe temiz', async () => {
    const sec = vi.fn()
    const { container } = render(<Sar etiket="Ürün" oneriler={[{ id: 'a', ad: 'Fan A' }, { id: 'b', ad: 'Fan B' }]} onSec={sec} metin={METIN} />)
    const kutu = screen.getByRole('combobox', { name: 'Ürün' })
    fireEvent.change(kutu, { target: { value: 'fan × 3' } })
    expect(kutu.getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(kutu, { key: 'ArrowDown' })
    expect(kutu.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: 'Fan B' }).id)
    expect((await axe(container)).violations).toEqual([])
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(sec).toHaveBeenCalledWith('b', 3)
    fireEvent.change(kutu, { target: { value: 'fan' } })
    fireEvent.keyDown(kutu, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('eşleşme yokken ilk Enter sorar, ikinci serbest satır ekler; çoklu yazı parçalanır', () => {
    const serbest = vi.fn(), coklu = vi.fn()
    render(<Sar etiket="Ürün" onSerbest={serbest} onCoklu={coklu} metin={METIN} />)
    const kutu = screen.getByRole('combobox')
    fireEvent.change(kutu, { target: { value: 'montaj' } })
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(serbest).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('Emin misiniz: montaj')
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(serbest).toHaveBeenCalledWith('montaj', 1)
    fireEvent.change(kutu, { target: { value: '4 QE60 + montaj' } })
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(coklu).toHaveBeenCalledWith([{ q: 'QE60', n: 4 }, { q: 'montaj', n: 1 }])
  })

  it('pencere satırları klavyeyle de seçilir; sözlük boşken adsız düğme yok', async () => {
    const pencere = vi.fn()
    const { container } = render(<Sar etiket="Ürün" pencere={{ ad: 'Ürün ekle', onClick: pencere }} metin={METIN} />)
    const kutu = screen.getByRole('combobox')
    fireEvent.change(kutu, { target: { value: 'xy' } })
    fireEvent.keyDown(kutu, { key: 'ArrowDown' })
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(pencere).toHaveBeenCalledWith('xy')
    fireEvent.change(kutu, { target: { value: 'xyz' } })
    expect((await axe(container)).violations).toEqual([])
    cleanup()
    render(<Sar yeni={{ ad: '+ Yeni ürün', onClick: () => {} }} />)
    expect(screen.getByRole('button', { name: 'Yeni ürün' })).toBeTruthy()
  })

  it('bulanıklaşma zamanlayıcısı sökülünce temizlenir', () => {
    vi.useFakeTimers()
    const { unmount } = render(<Sar etiket="Ürün" metin={METIN} />)
    fireEvent.blur(screen.getByRole('combobox'))
    unmount()
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
  })
})

describe('ProductPicker', () => {
  const SATIR = [{ id: 'a', ad: 'Fan A', kod: 'A1', foto: 'javascript:x', hucreler: { d: '0' }, fiyat: '0' }]

  it('çekmece: odak içeride, sayfa kilitli, seçim ve sıralama bildirilir, Esc kapatır; axe temiz', async () => {
    const ac = document.createElement('button')
    ac.textContent = 'aç'
    document.body.appendChild(ac)
    ac.focus()
    const kapat = vi.fn(), secim = vi.fn(), sirala = vi.fn()
    const { rerender } = render(<ProductPicker acik onKapat={kapat} sutunlar={[{ id: 'd', ad: 'Debi' }]} satirlar={SATIR} onSecim={secim} onSirala={sirala} siralama={{ id: 'ad', yon: 'artan' }} metin={METIN} />)
    const pencere = screen.getByRole('dialog', { name: 'Ürün seç' })
    expect(document.activeElement).toBe(pencere)
    expect(document.body.style.overflow).toBe('hidden')
    const satir = screen.getByRole('row', { name: /Fan A/ })
    expect(within(satir).getAllByText('0')).toHaveLength(2)
    fireEvent.click(within(satir).getByRole('checkbox'))
    expect(secim).toHaveBeenCalledWith({ a: 1 })
    fireEvent.click(screen.getByRole('button', { name: /^Ürün/ }))
    expect(sirala).toHaveBeenCalledWith('ad')
    expect((await axe(document.body, { rules: { region: { enabled: false } } })).violations).toEqual([])
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(kapat).toHaveBeenCalledTimes(1)
    rerender(<ProductPicker onKapat={kapat} metin={METIN} />)
    expect(document.activeElement).toBe(ac)
    expect(document.body.style.overflow).not.toBe('hidden')
    ac.remove()
  })

  it('mobil kart görünümü ve seçim çubuğu; sözlük boşken adsız düğme yok', () => {
    const ekle = vi.fn()
    render(<ProductPicker acik mobil satirlar={SATIR} secim={{ a: 2 }} secilenler={[{ id: 'a', ad: 'Fan A', adet: 2 }]} onEkle={ekle} />)
    expect(screen.getAllByRole('button').filter((b) => !(b.textContent || b.getAttribute('aria-label'))).map((b) => b.outerHTML)).toEqual([])
  })
})

describe('QuoteLineTable', () => {
  const SATIRLAR: QuoteLine[] = [
    { id: 'r1', ad: 'Fan', kod: 'F1', miktar: 2, fiyat: 8962.05, kdv: 20, tutar: '17.924,10', alternatif: true },
    { id: 'r2', ad: 'Montaj', miktar: '1', fiyat: 0, kdv: 0, tutar: '0,00' },
  ]

  it('kademeli iskonto arşivdeki gibi dağılır ve yuvarlanır', () => {
    expect(iskontoDagit(undefined, 0, '10+5+2', 1)).toEqual(['16.21', 0, 0])
    expect(iskontoDagit([0, 0, 0], 0, '10+5+2', 3)).toEqual(['10', '5', '2'])
    expect(iskontoDagit(undefined, 0, '10+5+2', 2)).toEqual(['10', '6.9', 0])
    expect(iskontoDagit([7], 0, '12', 1)).toEqual(['12'])
  })

  it('kilitli: TR biçimi, sıfır "0,00" görünür; EN yerelinde nokta ondalık', () => {
    const { rerender } = render(<QuoteLineTable satirlar={SATIRLAR} kilit etiket="Kalemler" metin={METIN} />)
    expect(screen.getByText('8.962,05')).toBeTruthy()
    expect(screen.getAllByText('0,00').length).toBeGreaterThanOrEqual(2)
    rerender(<QuoteLineTable satirlar={SATIRLAR} kilit yerel="en-US" etiket="Kalemler" metin={METIN} />)
    expect(screen.getByText('8,962.05')).toBeTruthy()
  })

  it('düzenleme: virgül noktaya çevrilir; Enter alt satırın aynı hücresine geçer; alternatif satır alfa ile soldurulmaz; axe temiz', async () => {
    const degis = vi.fn()
    const { container } = render(<QuoteLineTable satirlar={SATIRLAR} onDegis={degis} onSecili={() => {}} secili={[]} eylemler={() => [{ ad: 'Sil' }]} etiket="Kalemler" metin={METIN} />)
    const adet = screen.getAllByRole('textbox', { name: 'Adet' }) as HTMLInputElement[]
    fireEvent.change(adet[0] as HTMLInputElement, { target: { value: '3,5' } })
    expect(degis).toHaveBeenCalledWith('r1', { miktar: '3.5' })
    ;(adet[0] as HTMLInputElement).focus()
    fireEvent.keyDown(adet[0] as HTMLInputElement, { key: 'Enter' })
    expect(document.activeElement).toBe(adet[1])
    expect((container.querySelector('[data-satir-id="r1"]') as HTMLElement).style.opacity).toBe('')
    expect((await axe(container)).violations).toEqual([])
  })

  it('görsel adresi düz img; bölüm daraltılır', () => {
    render(<QuoteLineTable satirlar={[{ ...(SATIRLAR[0] as QuoteLine), bolum: 'Kat 1' }]} etiket="Kalemler" metin={METIN} />)
    const bas = screen.getByRole('button', { name: /Kat 1/ })
    fireEvent.click(bas)
    expect(bas.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('F1')).toBeNull()
  })

  it('telefonda kalem paneli: odak panele, Esc kapatır, odak geri döner; axe temiz', async () => {
    const { container } = render(<QuoteLineTable satirlar={SATIRLAR} mobil etiket="Kalemler" metin={METIN} />)
    const ac = screen.getByRole('button', { name: /Fan/ })
    ac.focus()
    act(() => { fireEvent.click(ac) })
    const panel = screen.getByRole('dialog', { name: 'Fan' })
    expect(document.activeElement).toBe(panel)
    expect((await axe(container)).violations).toEqual([])
    fireEvent.keyDown(panel, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(ac)
  })

  it('boş tablo yazı ve eylem; sözlük boşken adsız düğme yok', () => {
    const ekle = vi.fn()
    const { rerender } = render(<QuoteLineTable satirlar={[]} bos="Kalem yok" bosEylem={{ ad: 'Ürün ekle', onClick: ekle }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ürün ekle' }))
    expect(ekle).toHaveBeenCalled()
    rerender(<QuoteLineTable satirlar={SATIRLAR} eylemler={() => []} />)
    expect(screen.getAllByRole('button').filter((b) => !(b.textContent || b.getAttribute('aria-label'))).map((b) => b.outerHTML)).toEqual([])
  })
})

describe('QuoteLineTable seçim', () => {
  it('Ctrl tık ekler, Shift tık aralığı seçer', () => {
    const satirlar: QuoteLine[] = ['a', 'b', 'c'].map((id) => ({ id, ad: id, kod: id, miktar: 1, fiyat: 1, kdv: 0, tutar: '1' }))
    function Sar() {
      const [s, setS] = useState<string[]>([])
      return <><QuoteLineTable satirlar={satirlar} secili={s} onSecili={setS} etiket="K" metin={METIN} /><output>{s.join(',')}</output></>
    }
    const { container } = render(<Sar />)
    const satir = (id: string) => container.querySelector('[data-satir-id="' + id + '"] td:nth-child(2)') as HTMLElement
    fireEvent.click(satir('a'), { ctrlKey: true })
    fireEvent.click(satir('c'), { shiftKey: true })
    expect(container.querySelector('output')?.textContent).toBe('a,b,c')
  })
})

/** Tuş tuş yazım: her karakter kutudaki güncel değere eklenir. */
const yaz = (el: () => HTMLInputElement, metin: string) => { for (const c of metin) fireEvent.change(el(), { target: { value: el().value + c } }) }

function Canli({ ilk, son, ...p }: { ilk: QuoteLine; son: (r: QuoteLine) => void } & Partial<Parameters<typeof QuoteLineTable>[0]>) {
  const [r, setR] = useState(ilk)
  return <QuoteLineTable {...p} satirlar={[r]} etiket="K" metin={METIN} onDegis={(_id, patch) => { const y = { ...r, ...patch }; setR(y); son(y) }} />
}

describe('QuoteLineTable yazım', () => {
  const SATIR: QuoteLine = { id: 'r1', ad: 'Fan', kod: 'F1', miktar: 1, fiyat: '', kdv: 20, tutar: '0' }
  const kutu = (ad: string) => () => screen.getByRole('textbox', { name: ad }) as HTMLInputElement

  it('kademeli iskonto tuş tuş yazılır, odaktan çıkınca dağılır', () => {
    const son = vi.fn()
    render(<Canli ilk={SATIR} son={son} kademe={1} />)
    const isk = kutu('İsk 1')
    act(() => isk().focus())
    yaz(isk, '10+15')
    expect(isk().value).toBe('10+15')
    fireEvent.blur(isk())
    expect(son.mock.lastCall?.[0].isk).toEqual(['23.5', 0, 0])
    expect(isk().value).toBe('23.5')
  })

  it('kademeli iskonto Enter ile dağılır (son satırda da)', () => {
    const son = vi.fn()
    render(<Canli ilk={SATIR} son={son} kademe={3} />)
    const isk = kutu('İsk 1')
    act(() => isk().focus())
    yaz(isk, '1+5')
    expect(son).not.toHaveBeenCalledWith(expect.objectContaining({ isk: ['15', 0, 0] }))
    fireEvent.keyDown(isk(), { key: 'Enter' })
    expect(son.mock.lastCall?.[0].isk).toEqual(['1', '5', 0])
  })

  it('tr yerelinde binlik noktalı fiyat tuş tuş yazılır; tek nokta ondalık kalır', () => {
    const son = vi.fn()
    render(<Canli ilk={SATIR} son={son} />)
    const fiyat = kutu('Fiyat')
    act(() => fiyat().focus())
    yaz(fiyat, '1.234,5')
    expect(son.mock.lastCall?.[0].fiyat).toBe('1234.5')
    fireEvent.blur(fiyat())
    expect(fiyat().value).toBe('1234,5')
    fireEvent.change(fiyat(), { target: { value: '' } })
    yaz(fiyat, '1.5')
    expect(son.mock.lastCall?.[0].fiyat).toBe('1.5')
  })

  it('en yerelinde binlik virgül çözülür', () => {
    const son = vi.fn()
    render(<Canli ilk={SATIR} son={son} yerel="en-US" />)
    yaz(kutu('Fiyat'), '1,234.5')
    expect(son.mock.lastCall?.[0].fiyat).toBe('1234.5')
  })

  it('teslim yer tutucusu yerelden ya da sözlükten gelir', () => {
    const { rerender } = render(<QuoteLineTable satirlar={[SATIR]} teslim yerel="en-US" />)
    expect(screen.getByPlaceholderText('DD.MM.YYYY')).toBeTruthy()
    rerender(<QuoteLineTable satirlar={[SATIR]} teslim metin={{ ...METIN, 'ql.teslim': 'Teslim', 'ql.teslim-ipucu': 'gün.ay.yıl' }} />)
    expect(screen.getByPlaceholderText('gün.ay.yıl')).toBeTruthy()
  })

  it('telefon panelinden açılan görsel üstte: Tab içinde gezer, Esc yalnız görseli kapatır', () => {
    render(<QuoteLineTable satirlar={[{ ...SATIR, gorsel: '/x.png' }]} mobil etiket="K" metin={{ ...METIN, 'ql.gorsel-buyut': 'Büyüt {a}', 't.kapat': 'Görseli kapat' }} />)
    act(() => { fireEvent.click(screen.getByRole('button', { name: /Fan/ })) })
    const kucuk = screen.getByRole('button', { name: 'Büyüt Fan' })
    kucuk.focus()
    act(() => { fireEvent.click(kucuk) })
    const kapa = screen.getByRole('button', { name: 'Görseli kapat' })
    expect(document.activeElement).toBe(kapa)
    fireEvent.keyDown(kapa, { key: 'Tab' })
    expect(document.activeElement).toBe(kapa)
    act(() => { fireEvent.keyDown(kapa, { key: 'Escape' }) })
    expect(screen.queryByRole('button', { name: 'Görseli kapat' })).toBeNull()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(document.activeElement).toBe(kucuk)
    act(() => { fireEvent.keyDown(kucuk, { key: 'Escape' }) })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('ProductPicker adet yazımı', () => {
  function Sar({ son }: { son: (n: number) => void }) {
    const [s, setS] = useState<Record<string, number>>({ a: 1 })
    return <ProductPicker acik satirlar={[{ id: 'a', ad: 'Fan A' }]} secim={s} onSecim={(y) => { setS(y); son(y.a ?? 0) }} metin={METIN} />
  }
  const kutu = () => screen.getByRole('textbox', { name: 'Adet' }) as HTMLInputElement

  it.each([['2,5', 2], ['2.5', 2], ['1.000', 1000], ['1,000', 1000], ['12', 12]])('%s → %i', (girdi, beklenen) => {
    const son = vi.fn()
    render(<Sar son={son} />)
    act(() => kutu().focus())
    fireEvent.change(kutu(), { target: { value: '' } })
    fireEvent.change(kutu(), { target: { value: girdi.charAt(0) } })
    yaz(kutu, girdi.slice(1))
    expect(son.mock.lastCall?.[0]).toBe(beklenen)
    fireEvent.blur(kutu())
    expect(kutu().value).toBe(String(beklenen))
  })
})

describe('ProductQuickAdd Esc', () => {
  it('liste açıkken Esc tüketilir, kapalıyken dışarıya geçer', () => {
    render(<ProductQuickAdd deger="fan" oneriler={[{ id: 'a', ad: 'Fan A' }]} etiket="Ürün" metin={METIN} />)
    const kutu = screen.getByRole('combobox')
    fireEvent.focus(kutu)
    expect(fireEvent.keyDown(kutu, { key: 'Escape' })).toBe(false)
    expect(fireEvent.keyDown(kutu, { key: 'Escape' })).toBe(true)
  })
})
