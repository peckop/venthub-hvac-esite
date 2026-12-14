import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { CostSplit, dagitimToplamlari } from './CostSplit'
import { PartyQuickAdd } from './PartyQuickAdd'
import { SimilarRecords } from './SimilarRecords'
import { SiteQuickAdd } from './SiteQuickAdd'

/** TSR-111 son grup: dağıtım, benzer kayıt, hızlı yer, hızlı cari. */
afterEach(cleanup)

const METIN: Record<string, string> = {
  'cs.baslik': 'Dağıtım', 'cs.tur': 'Tür', 'cs.kayit': 'Kayıt', 'cs.yuzde': 'Yüzde', 'cs.ekle': 'Satır ekle', 'cs.kaldir': 'Kaldır', 'cs.toplam': '{tur}: %{n}',
  'yr.yeni': 'Yeni yer', 'yr.duzenle': 'Yeri düzenle', 'yr.kaydet': 'Kaydet', 'yr.vazgec': 'Vazgeç', 'yr.ad': 'Ad', 'yr.ad-ipucu': 'Yer adı', 'yr.benzer-baslik': 'Benzer yer', 'yr.tur': 'Tür', 'yr.ust': 'Üst yer', 'yr.ust-yok': 'Yok', 'yr.il': 'İl', 'yr.ilce': 'İlçe', 'yr.adres': 'Adres', 'yr.not': 'Not',
  'ca.secilmedi': 'Seçilmedi', 'ca.benzer-kullan': 'Bunu kullan', 'ca.benzer-baslik': 'Benzer kayıt', 'ca.benzer-vergi': 'vergi no aynı', 'ca.tur': 'Tür', 'ca.tur-tuzel': 'Tüzel', 'ca.tur-sahis': 'Şahıs', 'ca.rol': 'Rol', 'ca.rol-musteri': 'Müşteri', 'ca.rol-tedarikci': 'Tedarikçi',
  'ca.unvan': 'Unvan', 'ca.ad-soyad': 'Ad soyad', 'ca.unvan-hata': 'Unvan yazın', 'ca.vergi-no': 'Vergi no', 'ca.tckn': 'TCKN', 'ca.y-tckn': '11 hane', 'ca.y-vergi': '10 hane', 'ca.vergi-gecersiz': 'Vergi no geçersiz', 'ca.vergi-dairesi': 'Vergi dairesi', 'pu.istege': 'isteğe bağlı', 'ca.adres': 'Adres', 'ca.il': 'İl', 'ca.yetkili': 'Yetkili', 'ca.tel': 'Telefon', 'ca.y-tel': '05', 'ca.eposta': 'E-posta', 'ca.y-eposta': 'ad@ornek', 'ca.hizli-not': 'Sonra tamamlanır',
  'ca.hizli-baslik': 'Yeni cari', 'ca.hizli-baslik-musteri': 'Yeni müşteri', 'ca.hizli-baslik-tedarikci': 'Yeni tedarikçi', 'ca.hizli-kaydet': 'Kaydet', 'ca.hizli-kaydet-sec': 'Kaydet ve seç', 'ca.hizli-kaydet-ac': 'Kaydet ve aç', 'ca.tam-form': 'Tam formu aç', 't.vazgec': 'Vazgeç', 't.kapat': 'Kapat', 'pn.kapat': 'Kapat', 'pn.vazgec': 'Vazgeç',
  'ca.bolum-firma': 'Firma', 'ca.bolum-adres': 'Adres bilgisi', 'ca.bolum-yetkili': 'Yetkili kişi', 't.zorunlu': 'Zorunlu',
}

const TURLER = [{ id: 'sube', ad: 'Şube', secenekler: [{ deger: 's1', ad: 'Merkez' }] }]

describe('CostSplit', () => {
  it('tür başına toplam arşivdeki gibi: iki ondalığa yuvarlanır, boş yüzde 0 sayılır', () => {
    expect(dagitimToplamlari([{ tur: 'sube', id: '', yuzde: '33.333' }, { tur: 'sube', id: '', yuzde: '33.333' }, { tur: 'proje', id: '', yuzde: '' }, { tur: '', id: '', yuzde: 5 }])).toEqual({ sube: 66.67, proje: 0 })
  })

  it('sıfır toplam "0" görünür; yüzde girişi virgülü noktaya çevirir; satır kaldırılır ve eklenir; axe temiz', async () => {
    const degis = vi.fn()
    const { container } = render(<CostSplit satirlar={[{ tur: 'sube', id: 's1', yuzde: 0 }]} turler={TURLER} onDegis={degis} metin={METIN} />)
    expect(screen.getByRole('status').textContent).toBe('Şube: %0')
    fireEvent.change(screen.getByRole('textbox', { name: 'Yüzde' }), { target: { value: '12,5x' } })
    expect(degis).toHaveBeenLastCalledWith([{ tur: 'sube', id: 's1', yuzde: '12.5' }])
    fireEvent.click(screen.getByRole('button', { name: 'Kaldır' }))
    expect(degis).toHaveBeenLastCalledWith([])
    fireEvent.click(screen.getByRole('button', { name: 'Satır ekle' }))
    expect(degis).toHaveBeenLastCalledWith([{ tur: 'sube', id: 's1', yuzde: 0 }, { tur: 'sube', id: '', yuzde: '' }])
    expect((await axe(container)).violations).toEqual([])
  })

  it('salt okunurda ekle/kaldır yok; sözlük boşken adsız düğme yok', () => {
    const { rerender } = render(<CostSplit satirlar={[{ tur: 'sube', id: '', yuzde: 5 }]} turler={TURLER} salt metin={METIN} />)
    expect(screen.queryByRole('button', { name: 'Kaldır' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Satır ekle' })).toBeNull()
    rerender(<CostSplit satirlar={[{ tur: 'sube', id: '', yuzde: 5 }]} turler={TURLER} />)
    for (const b of screen.getAllByRole('button')) expect(b.textContent || b.getAttribute('aria-label')).toBeTruthy()
  })
})

describe('SimilarRecords', () => {
  it('kayıt yoksa çizilmez; varsa eylem kimlikle çağrılır', () => {
    const sec = vi.fn()
    const { container, rerender } = render(<SimilarRecords kayitlar={[]} />)
    expect(container.firstChild).toBeNull()
    rerender(<SimilarRecords baslik="Benzer" kayitlar={[{ id: 'c1', ad: 'Acme', alt: 'C-1' }]} eylem="Bunu kullan" onSec={sec} />)
    fireEvent.click(screen.getByRole('button', { name: 'Bunu kullan' }))
    expect(sec).toHaveBeenCalledWith('c1')
  })
})

describe('SiteQuickAdd', () => {
  it('pencere adıyla açılır, alan değişikliği bildirilir, kaydet çalışır, Esc kapatır; axe temiz', async () => {
    const deger = vi.fn(), kaydet = vi.fn(), kapat = vi.fn()
    const { container } = render(<SiteQuickAdd acik deger={{}} onDeger={deger} onKaydet={kaydet} onKapat={kapat} metin={METIN} />)
    expect(screen.getByRole('dialog', { name: 'Yeni yer' })).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText('Yer adı'), { target: { value: 'AVM' } })
    expect(deger).toHaveBeenCalledWith({ ad: 'AVM' })
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    expect(kaydet).toHaveBeenCalled()
    expect((await axe(container)).violations).toEqual([])
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(kapat).toHaveBeenCalled()
  })
})

describe('PartyQuickAdd', () => {
  it('panel: benzer kayıt seçilir; vergi uyarısı çağıranın denetiminden; tek satır alanda Enter kaydeder', () => {
    const benzer = vi.fn(), kaydet = vi.fn()
    render(<PartyQuickAdd acik deger={{ vergiNo: '1' }} vergiGecerli={() => false} iller={['Ankara']} benzer={[{ id: 'c1', ad: 'Acme', kod: 'C-1', neden: 'vergi' }]} onBenzer={benzer} onKaydet={kaydet} metin={METIN} />)
    expect(screen.getByText('Vergi no geçersiz')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Bunu kullan' }))
    expect(benzer).toHaveBeenCalledWith('c1')
    fireEvent.keyDown(screen.getByRole('textbox', { name: /Unvan/ }), { key: 'Enter' })
    expect(kaydet).toHaveBeenCalledTimes(1)
  })

  it('kalıp çekmecesi: odak Unvan alanında, Tab pencerede döner, Esc kapatır, kapanınca odak açana döner; axe temiz', async () => {
    vi.useFakeTimers()
    const ac = document.createElement('button')
    document.body.appendChild(ac)
    ac.focus()
    const kapat = vi.fn()
    const { container, rerender } = render(<PartyQuickAdd acik kalip onKapat={kapat} iller={[]} metin={METIN} />)
    vi.runAllTimers()
    vi.useRealTimers()
    const pencere = screen.getByRole('dialog', { name: 'Yeni cari' })
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /Unvan/ }))
    const son = screen.getByRole('button', { name: 'Kaydet' })
    son.focus()
    fireEvent.keyDown(son, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Kapat' }))
    fireEvent.keyDown(document.activeElement as Element, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(son)
    expect(pencere.textContent).toContain('Adres bilgisi')
    expect((await axe(container)).violations).toEqual([])
    fireEvent.keyDown(son, { key: 'Escape' })
    expect(kapat).toHaveBeenCalledTimes(1)
    rerender(<PartyQuickAdd kalip onKapat={kapat} metin={METIN} />)
    expect(document.activeElement).toBe(ac)
    ac.remove()
  })
})
