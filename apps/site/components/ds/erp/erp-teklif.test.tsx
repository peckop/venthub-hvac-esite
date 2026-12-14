import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { TeklifTablosu, kurusYaz, type TeklifTablosuSatir } from './TeklifTablosu'

/** TSR-111 son grup: teklif tablosu. */
afterEach(() => { cleanup(); localStorage.clear() })

const ANAHTAR = ['grupla', 'grupAc', 'grupKapa', 'sekmeTeklifler', 'komut', 'menu', 'modulMenu', 'bildirim', 'sekmeler', 'baslik', 'ozetAria', 'acik', 'kabulOran', 'ortKar', 'dolacak', 'bekleyen', 'payAria', 'yeni', 'ara', 'kapsam', 'hepsi', 'benim', 'suresiDolan', 'gorunumAria', 'tablo', 'kart', 'pano', 'onizleme', 'gonder', 'pdf', 'sorumluDegistir', 'sil', 'suzgecler', 'kayitli', 'tumTeklifler', 'acil', 'durumlar', 'sorumlu', 'tumu', 'tarih', 'g7', 'g30', 'karAralik', 'kar18', 'kar20', 'tabloAria', 'tumunuSec', 'cNo', 'cMusteri', 'cDurum', 'cTutar', 'cKar', 'cSor', 'doldu', 'onAria', 'net', 'maliyet', 'kar', 'ilk4', 'son3', 'gorusmeYok', 'detay', 'sorumluYok']
const METIN: Record<string, string> = {
  ...Object.fromEntries(ANAHTAR.map((k) => ['tt.' + k, k])),
  'tt.adet': '{n} adet', 'tt.secili': '{n} seçili', 'tt.karTumu': 'Tümü ({a})', 'tt.satirSec': '{no} seç', 'tt.kalemAlt': '{n} kalem', 'tt.gun': '{n} gün', 'tt.ortKarKisa': 'Ort. {o}', 'tt.sayac': '{n}/{g}', 'tt.toplam': 'Toplam: {t} · {o}', 'tt.toplamKarsiz': 'Toplam: {t}',
  ...Object.fromEntries(['taslak', 'onay', 'gonderildi', 'kabul', 'siparis', 'kaybedildi', 'iptal', 'suresi-doldu'].map((k) => ['tt.d_' + k, 'D ' + k])),
}

const SATIR = (o: Partial<TeklifTablosuSatir>): TeklifTablosuSatir => ({ id: 't1', no: 'TK-1', rev: 'r0', musteri: 'Acme', proje: 'AVM · B', dk: 'taslak', durumAd: 'Taslak', gec: false, gecerli: 0, acik: true, bitti: false, kazanildi: false, sahip: 'RV', sorumlu: 'R V', sorumluKisa: 'R.', genel: 0, net: 0, maliyet: null, karTutar: null, oran: null, kalem: 1, kalemler: [{ ad: 'Fan', tutar: 100000 }], gorusmeler: [], bekle: 0, yas: 1, adim: 'adım', arama: 'tk-1 acme', ...o })
const L = [SATIR({}), SATIR({ id: 't2', no: 'TK-2', musteri: 'İzmir AŞ', dk: 'gonderildi', durumAd: 'Gönderildi', genel: 1234567, net: 1000000, oran: 18.25, sahip: 'AB', sorumlu: 'A B', arama: 'tk-2 izmir' })]
const satirlar = () => within(screen.getByRole('table')).queryAllByRole('checkbox', { name: /TK-\d seç/ })

describe('kurusYaz', () => {
  it('kuruştan iki ondalıklı yazım; sıfır "0,00"; yerel', () => {
    expect(kurusYaz(0)).toBe('0,00 ₺')
    expect(kurusYaz(1234567)).toBe('12.345,67 ₺')
    expect(kurusYaz(1234567, 'en-US')).toBe('12,345.67 ₺')
    expect(kurusYaz(100000, 'tr-TR', true)).toBe('1.000 ₺')
    expect(kurusYaz(100050, 'tr-TR', true)).toBe('1.000,50 ₺')
  })
})

describe('TeklifTablosu', () => {
  it('sözlük yokken yalnız meşgul kutusu: adsız düğme yok', () => {
    const { container } = render(<TeklifTablosu teklifler={L} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy()
  })

  it('toplamlar ve sıfır tutar; grupla seçimi sunucuda okunmaz, istemcide uygulanır; axe temiz', async () => {
    localStorage.setItem('vh-tt-grupla', '0')
    const sunucu = renderToString(<TeklifTablosu teklifler={L} metin={METIN} />)
    expect(sunucu).toContain('pt-grup-satir')
    const { container } = render(<TeklifTablosu teklifler={L} metin={METIN} />)
    expect(container.querySelector('.pt-grup-satir')).toBeNull()
    expect(screen.getByText('Toplam: 12.345,67 ₺ · %18,3')).toBeTruthy()
    expect(screen.getAllByText('0,00 ₺').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'grupla' }))
    expect(localStorage.getItem('vh-tt-grupla')).toBe('1')
    expect(container.querySelector('.pt-grup-satir')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('arama yerele göre küçültür; kapsam ve durum süzer; grup başlığı kapanır', () => {
    render(<TeklifTablosu teklifler={L} ben="RV" metin={METIN} />)
    expect(satirlar()).toHaveLength(2)
    fireEvent.change(screen.getByRole('textbox', { name: 'ara' }), { target: { value: 'İZMİR' } })
    expect(satirlar()).toHaveLength(1)
    fireEvent.change(screen.getByRole('textbox', { name: 'ara' }), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'benim' }))
    expect(satirlar()).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'hepsi' }))
    fireEvent.click(screen.getByRole('button', { name: /D taslak \(1\)/ }))
    expect(satirlar()).toHaveLength(1)
  })

  it('seçim eylemleri; sorumlu listesi Esc ile kapanır ve odak döner; belge düğmesi önizlemeyi seçer', () => {
    const gonder = vi.fn(), sorumlu = vi.fn(), ac = vi.fn()
    render(<TeklifTablosu teklifler={L} kullanicilar={[{ ad: 'Ali' }]} metin={METIN} on={{ gonder, sorumlu, ac }} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'TK-2 seç' }))
    expect(screen.getByText('1 seçili')).toBeTruthy()
    const tetik = screen.getByRole('button', { name: 'sorumluDegistir' })
    tetik.focus()
    fireEvent.click(tetik)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Ali' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Ali' })).toBeNull()
    expect(document.activeElement).toBe(tetik)
    fireEvent.click(tetik)
    fireEvent.click(screen.getByRole('button', { name: 'Ali' }))
    expect(sorumlu).toHaveBeenCalledWith(['t2'], 'Ali')
    fireEvent.click(screen.getByRole('button', { name: 'TK-2' }))
    fireEvent.click(screen.getByRole('button', { name: 'detay' }))
    expect(ac).toHaveBeenCalledWith('t2')
  })

  it('sorumlu düğmesi açık listeyi kapatır', () => {
    render(<TeklifTablosu teklifler={L} kullanicilar={[{ ad: 'Ali' }]} metin={METIN} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'TK-2 seç' }))
    const tetik = screen.getByRole('button', { name: 'sorumluDegistir' })
    fireEvent.click(tetik)
    fireEvent.mouseDown(tetik)
    fireEvent.click(tetik)
    expect(screen.queryByRole('button', { name: 'Ali' })).toBeNull()
  })

  it('yüzde yuvarlaması ve eksi işaretinin yeri arşivle aynı', () => {
    render(<TeklifTablosu teklifler={[SATIR({ oran: 1.45 }), SATIR({ id: 't2', no: 'TK-2', oran: -5 })]} metin={METIN} />)
    expect(screen.getAllByText('%1,5').length).toBeGreaterThan(0)
    expect(screen.getAllByText('%-5,0').length).toBeGreaterThan(0)
  })

  it('T kısayolu: yazı alanında ve değiştiriciyle çalışmaz; dinleyici sökülünce kalkar', () => {
    const yeni = vi.fn()
    const { unmount } = render(<TeklifTablosu teklifler={L} metin={METIN} on={{ yeni }} />)
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'ara' }), { key: 't' })
    fireEvent.keyDown(document.body, { key: 't', ctrlKey: true })
    expect(yeni).not.toHaveBeenCalled()
    fireEvent.keyDown(document.body, { key: 't' })
    expect(yeni).toHaveBeenCalledTimes(1)
    unmount()
    fireEvent.keyDown(document.body, { key: 't' })
    expect(yeni).toHaveBeenCalledTimes(1)
  })
})
