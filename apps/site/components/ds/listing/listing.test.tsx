import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { aramaBul, aramaEslesir, aramaKayit, aramaNorm, aramaOner, aramaSinif, aramaVurgula, arama } from './arama'
import { FilterChips, FilterGroups, ModelList, useYanFiltre, type FiltreGrubu, type ModelListUrun } from './ModelList'
import { ProductCard, type ProductCardUrun } from './ProductCard'

/**
 * Listeleme grubu duman testi (TSR-105, Dalga 2 bağımlıları): arama yardımcıları, ProductCard, ModelList, FilterGroups,
 * FilterChips ve yan süzgeç kanalı. ModelRow, Pagination ve AdetHap bu işin atamasında değil (başka dosya kümesi);
 * ModelList/ProductCard'ın dayandığı bu üç komşu burada ince çift ile değiştirilir. Gerçekleri yerleşince bu çiftler kaldırılabilir.
 */
vi.mock('./ModelRow', () => ({
  MODEL_ROW_COLUMNS: (n: number, bilgi?: boolean) => `1fr repeat(${n}, 1fr)${bilgi ? '' : ' auto'}`,
  ModelRow: ({ urun }: { urun: { sku: string; ad: string } }) => <div data-model-row="">{urun.ad}</div>,
}))
vi.mock('./Pagination', () => ({ Pagination: ({ toplam, sayfa }: { toplam: number; sayfa: number }) => <nav aria-label="Sayfalar" data-sayfa={sayfa}>{toplam}</nav> }))
vi.mock('./AdetHap', () => ({ AdetHap: () => null }))

afterEach(cleanup)

const METIN: Record<string, string> = {
  't.karsilastir-2': 'Karşılaştır', 'ds.karsilastirmadan-cikar': 'Karşılaştırmadan çıkar', 't.teklif-listesine-ekle': 'Teklif listesine ekle', 't.sepete-ekle': 'Sepete ekle', 'ds.teklif-listesinde': 'Teklif listesinde', 'ds.sepette': 'Sepette',
  'ds.seri-gorseli': 'Seri görseli', 'ds.kdv-n': 'KDV hariç', 'pf.kdv-dahil': 'KDV dahil', 'kol.debi': 'Debi',
  'ds.n-model': '{n} model', 'ds.sayfa-n': 'Sayfa {n} / {N}', 'ds.filtrele': 'Filtrele', 'ds.filtrele-n': 'Filtrele ({n})', 't.temizle': 'Temizle', 't.tumu': 'Tümü', 't.modeller': 'Modeller', 'ds.model-sutun': 'Model', 'ds.secimle-model-yok': 'Seçime uyan model yok', 'ds.n-modeli-goster': '{n} modeli göster',
}

describe('arama yardımcıları', () => {
  it('aramaNorm Türkçe harf farkını siler, aramaSinif sayı / metin / kod ayırır', () => {
    expect(aramaNorm('İSTANBUL ŞEHİR Çığ')).toBe('istanbul sehir cig')
    expect(aramaNorm(null)).toBe('')
    expect(aramaSinif('1.250,5')).toBe('sayi')
    expect(aramaSinif('kanal fanı')).toBe('metin')
    expect(aramaSinif('LQ-150')).toBe('kod')
    expect(aramaSinif('   ')).toBe('')
  })

  it('aramaBul yerleri döner, 4+ harfli kelimede bir harf yazım hatasını tolere eder, 3 harften kısa kelimede etmez', () => {
    expect(aramaBul('Lineo Quiet 150', 'quiet')).toEqual([{ i: 6, n: 5 }])
    expect(aramaBul('Santrifüj fan', 'santrifuj')).toEqual([{ i: 0, n: 9 }])
    expect(aramaBul('Santrifüj fan', 'santrifj')).not.toBeNull()
    expect(aramaBul('Lineo', 'lino')).toEqual([{ i: 0, n: 4 }])
    expect(aramaBul('Lineo', 'lnx')).toBeNull()
    expect(aramaBul('Lineo', '   ')).toEqual([])
    expect(aramaEslesir('Debi 1.250 m³/h', '1250')).toBe(true)
    expect(aramaEslesir('Debi 1.250 m³/h', 'olmayan')).toBe(false)
  })

  it('aramaVurgula bulunan yeri <mark> ile sarar; metin olmayanı olduğu gibi döner', () => {
    const { container } = render(<p>{aramaVurgula('Lineo Quiet', 'quiet')}</p>)
    expect(container.querySelector('mark')?.textContent).toBe('Quiet')
    expect(container.textContent).toBe('Lineo Quiet')
    expect(aramaVurgula('Lineo', '')).toBe('Lineo')
    expect(aramaVurgula(42, 'x')).toBe(42)
  })

  it('aramaOner alan sırasını yazılanın sınıfına göre kurar; aramaKayit seçili alana ya da hepsine bakar', () => {
    const alanlar = [
      { id: 'belge', tur: 'sayi', deger: (k: unknown) => (k as { no: number }).no },
      { id: 'musteri', tur: 'metin', deger: (k: unknown) => (k as { m: string }).m },
      { id: 'kod', tur: ['kod'], deger: () => 'LQ-1' },
    ]
    expect(aramaOner('150', alanlar).map((a) => a.id)).toEqual(['belge'])
    expect(aramaOner('acme', alanlar).map((a) => a.id)).toEqual(['musteri', 'kod'])
    expect(aramaOner('', alanlar)).toEqual([])
    const kayit = { no: 4141, m: 'Acme Havalandırma' }
    expect(aramaKayit(kayit, 'acme', alanlar)).toBe(true)
    expect(aramaKayit(kayit, 'acme', alanlar, 'belge')).toBe(false)
    expect(aramaKayit(kayit, '', alanlar)).toBe(true)
    expect(aramaKayit(kayit, 'acme', undefined)).toBe(false)
    expect(arama.norm).toBe(aramaNorm)
  })
})

describe('ProductCard', () => {
  const URUN: ProductCardUrun = { sku: 'LQ-150', ad: 'Lineo 150 Quiet', marka: 'Venthub', seri: 'Lineo Quiet', deger: { v: '300', birim: 'm³/h' }, gorseller: ['/a.jpg', '/b.jpg'], fiyat: 1250 }

  it('teklif kipinde ad, etiket, ana değer ve eylemler çizilir, fiyat çizilmez; axe ihlali yok', async () => {
    const ekle = vi.fn(), karsilastir = vi.fn(), ac = vi.fn()
    const { container } = render(<ProductCard urun={URUN} onEkle={ekle} onKarsilastir={karsilastir} onAc={ac} metin={METIN} />)
    expect(screen.getByText('Lineo 150 Quiet')).toBeTruthy()
    expect(screen.getByText('Lineo Quiet')).toBeTruthy()
    expect(screen.queryByText('Venthub')).toBeNull()
    expect(screen.getByText('300 m³/h')).toBeTruthy()
    expect(container.textContent).not.toContain('₺')
    fireEvent.click(screen.getByRole('button', { name: /Teklif listesine ekle/ }))
    expect(ekle).toHaveBeenCalledWith('LQ-150', 'teklif')
    expect(ac).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox', { name: /Karşılaştır/ }))
    expect(karsilastir).toHaveBeenCalledWith('LQ-150')
    fireEvent.click(screen.getByRole('link'))
    expect(ac).toHaveBeenCalledWith('LQ-150')
    expect((await axe(container)).violations).toEqual([])
  })

  it('seri satırı ürün adında geçse de yazılır, markaya düşmez; seri yoksa adda geçmeyen marka yazılır (Recep kararı 20 Ara)', () => {
    render(<ProductCard urun={{ ...URUN, ad: 'Vortice Lineo Quiet 150', marka: 'Vortice', seri: 'Lineo Quiet' }} metin={METIN} />)
    expect(screen.getByText('Lineo Quiet')).toBeTruthy()
    expect(screen.queryByText('Vortice')).toBeNull()
    cleanup()
    const serisiz: ProductCardUrun = { sku: 'LQ-150', ad: 'Lineo 150 Quiet', marka: 'Venthub', gorseller: [] }
    render(<ProductCard urun={serisiz} metin={METIN} />)
    expect(screen.getByText('Venthub')).toBeTruthy()
  })

  it('seri satırı TEK SATIR: taşan yer üç nokta, tam metin title ve DOM metninde (OPS kararı 26 Ara, 20 Ara üç satır kararının yerine)', () => {
    const UZUN = 'Vortice Lineo Quiet Sessiz Kanal Fanları · Kanal Fanı'
    const { container } = render(<ProductCard urun={{ ...URUN, seri: UZUN, onSeri: vi.fn() }} metin={METIN} />)
    const satir = container.querySelector('[data-etiket-satiri]') as HTMLElement
    expect(satir.style.whiteSpace, 'satır kabı kırpmaz; kırpma iç parçada').toBe('')
    const ic = screen.getByText(UZUN)
    expect(ic.style.getPropertyValue('-webkit-line-clamp'), 'üç satır kırpması kalktı').toBe('')
    expect(ic.style.whiteSpace).toBe('nowrap')
    expect(ic.style.textOverflow).toBe('ellipsis')
    expect(ic.style.overflow).toBe('hidden')
    expect(ic.style.minWidth, 'flex çocuğunda üç nokta için').toBe('0px')
    expect(ic.getAttribute('title'), 'tam metin erişilebilir').toBe(UZUN)
    expect(ic.textContent, 'metin DOM’da kesilmeden durur').toBe(UZUN)
  })

  it('seri bağlantısı yokken (düz etiket) ve seri yokken marka etiketi de tek satır ve title taşır', () => {
    const { container } = render(<ProductCard urun={{ ...URUN, seri: 'Çok Uzun Bir Seri Adı · Kanal Fanı' }} metin={METIN} />)
    const ic = container.querySelector('[data-etiket-satiri] span') as HTMLElement
    expect(ic.style.textOverflow).toBe('ellipsis')
    expect(ic.getAttribute('title')).toBe('Çok Uzun Bir Seri Adı · Kanal Fanı')
    cleanup()
    render(<ProductCard urun={{ sku: 'X', ad: 'Ad', marka: 'Venthub', gorseller: [] }} metin={METIN} />)
    expect(screen.getByText('Venthub').getAttribute('title')).toBe('Venthub')
  })

  it('URN-336: etiket satırında sabit yer (min-height) yok; seri bağlantısının basma alanı dolgu ve negatif marjla aynı kalır (4 + 18 + 22)', () => {
    const { container } = render(<ProductCard urun={{ ...URUN, seri: 'Lineo Quiet', onSeri: vi.fn() }} metin={METIN} />)
    const satir = container.querySelector('[data-etiket-satiri]') as HTMLElement
    expect(satir.style.minHeight).toBe('')
    const baglanti = screen.getByText('Lineo Quiet').closest('a') as HTMLElement
    expect(baglanti.style.padding).toBe('var(--bosluk-4) 0 var(--bosluk-22)')
    expect(baglanti.style.margin).toBe('calc(-1 * var(--bosluk-4)) 0 calc(-1 * var(--bosluk-22))')
  })

  it('satış kipinde fiyat ve KDV etiketi, fiyatsız üründe fiyat yok; sepete ekle sepet eylemi verir', () => {
    const ekle = vi.fn()
    const { container, rerender } = render(<ProductCard urun={URUN} kip="satis" onEkle={ekle} metin={METIN} />)
    expect(container.textContent).toContain('₺1.250,00')
    fireEvent.click(screen.getByRole('button', { name: /Sepete ekle/ }))
    expect(ekle).toHaveBeenCalledWith('LQ-150', 'sepet')
    rerender(<ProductCard urun={{ ...URUN, fiyat: null }} kip="satis" metin={METIN} />)
    expect(container.textContent).not.toContain('₺')
  })

  it('satış kipinde fiyatsız kart teklifNot varsa gerekçeyi yazar; teklif kipinde, fiyatlıda ve gerekçesizde yazmaz (TSR-128)', () => {
    const NOT = 'Stokta yok, teklif isteyin'
    const ara = (u: ProductCardUrun, kip: 'teklif' | 'satis') => render(<ProductCard urun={u} kip={kip} metin={METIN} />).container
    const dolu = ara({ ...URUN, fiyat: null, teklifNot: NOT }, 'satis')
    expect(dolu.querySelector('[data-ds-teklif-not]')?.textContent).toBe(NOT)
    expect((dolu.querySelector('[data-ds-teklif-not]') as HTMLElement).style.overflowWrap, 'uzun kırılmaz sözcük kart dışına taşmaz').toBe('anywhere')
    cleanup()
    expect(ara({ ...URUN, fiyat: null }, 'satis').querySelector('[data-ds-teklif-not]')).toBeNull()
    cleanup()
    expect(ara({ ...URUN, fiyat: null, teklifNot: '' }, 'satis').querySelector('[data-ds-teklif-not]')).toBeNull()
    cleanup()
    expect(ara({ ...URUN, fiyat: null, teklifNot: NOT }, 'teklif').textContent).not.toContain(NOT)
    cleanup()
    const fiyatli = ara({ ...URUN, teklifNot: NOT }, 'satis')
    expect(fiyatli.querySelector('[data-ds-teklif-not]')).toBeNull()
    expect(fiyatli.textContent).toContain('₺1.250,00')
  })

  it('ürün yoksa null; ayrıntılı kart ilk değerleri yazar; serinin bağlantısı kartı açmaz', () => {
    const git = vi.fn(), ac = vi.fn()
    const { container, rerender } = render(<ProductCard urun={undefined as never} metin={METIN} />)
    expect(container.firstChild).toBeNull()
    rerender(<ProductCard urun={{ ...URUN, marka: undefined, degerler: [{ k: 'debi', v: '300', birim: 'm³/h' }], onSeri: git }} ayrinti onAc={ac} metin={METIN} />)
    expect(screen.getByText('Debi')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Lineo Quiet' }))
    expect(git).toHaveBeenCalledTimes(1)
    expect(ac).not.toHaveBeenCalled()
  })
})

describe('ModelList', () => {
  const GRUPLAR: FiltreGrubu[] = [{ id: 'motor', baslik: 'Motor', secenekler: [{ deger: 'AC', ad: 'AC' }, { deger: 'EC', ad: 'EC' }] }]
  const modeller = (n: number): ModelListUrun[] => Array.from({ length: n }, (_, i) => ({ sku: 'M-' + i, ad: 'Model ' + i, suz: { motor: i % 2 ? 'EC' : 'AC' } }))

  it('verilen sırayı korur, sayfa boyutu kadar satır çizer ve toplamı yazar; axe ihlali yok', async () => {
    const { container } = render(<ModelList modeller={modeller(30)} sayfaBoyutu={10} gruplar={GRUPLAR} metin={METIN} />)
    expect(container.querySelectorAll('[data-model-row]')).toHaveLength(10)
    expect(container.querySelector('[data-model-row]')?.textContent).toBe('Model 0')
    expect(screen.getByRole('status').textContent).toContain('30 model')
    expect((await axe(container)).violations).toEqual([])
  })

  it('süzgeç çipi grubu açar, işaret çağırana bildirilir ve listeyi daraltır; secili verilirse onunla süzülür', () => {
    const sec = vi.fn()
    const { container, rerender } = render(<ModelList modeller={modeller(6)} gruplar={GRUPLAR} onSecili={sec} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: /Motor/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /EC/ }))
    expect(sec).toHaveBeenCalledWith({ motor: ['EC'] })
    expect(container.querySelectorAll('[data-model-row]')).toHaveLength(3) /* seçili verilmediği için ModelList kendi durumuyla daraltır */
    rerender(<ModelList modeller={modeller(6)} gruplar={GRUPLAR} secili={{ motor: ['EC'] }} metin={METIN} />)
    expect(container.querySelectorAll('[data-model-row]')).toHaveLength(3)
  })

  it('seçime uyan model yoksa uyarı satırı Temizle ile süzgeci sıfırlar', () => {
    const sec = vi.fn()
    render(<ModelList modeller={modeller(4)} gruplar={GRUPLAR} secili={{ motor: ['EC'], seri: ['yok'] }} onSecili={sec} metin={METIN} />)
    expect(screen.getByText('Seçime uyan model yok')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Temizle' })[0]!)
    expect(sec).toHaveBeenCalledWith({})
  })

  it("katlı kipte kapalıyken içerik DOM'da kalır ama etkileşime kapalıdır (inert)", () => {
    const { container, rerender } = render(<ModelList modeller={modeller(3)} baslik="Modeller" acik={false} onAcik={() => {}} metin={METIN} />)
    expect(container.querySelectorAll('[data-model-row]')).toHaveLength(3)
    expect(container.querySelector('[inert]')).toBeTruthy()
    rerender(<ModelList modeller={modeller(3)} baslik="Modeller" acik onAcik={() => {}} metin={METIN} />)
    expect(container.querySelector('[inert]')).toBeNull()
  })

  it('mobilde Filtrele düğmesi ve seri çip şeridi çizilir; boş model listesi hata vermez', () => {
    const { container, rerender } = render(<ModelList mobil filtreDugmesi serit="motor" modeller={modeller(5)} gruplar={GRUPLAR} secili={{ motor: ['EC'] }} metin={METIN} />)
    expect(screen.getByRole('button', { name: 'Filtrele (1)' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Tümü' })).toBeTruthy()
    rerender(<ModelList modeller={[]} metin={METIN} />)
    expect(container.querySelectorAll('[data-model-row]')).toHaveLength(0)
  })
})

describe('FilterGroups ve FilterChips', () => {
  const GRUPLAR: FiltreGrubu[] = [
    { id: 'motor', baslik: 'Motor', secenekler: [{ deger: 'AC', ad: 'AC' }, { deger: 'EC', ad: 'EC' }] },
    { id: 'tek', baslik: 'Tek seçenek', secenekler: [{ deger: 'x', ad: 'X' }] },
  ]
  const MODELLER: ModelListUrun[] = [{ sku: '1', ad: 'a', suz: { motor: 'AC' } }, { sku: '2', ad: 'b', suz: { motor: 'EC' } }, { sku: '3', ad: 'c', suz: { motor: 'EC' } }]

  it('iki seçenekten az olan grup çizilmez, sayılar canlı hesaplanır, işaret değişimi çağırana gider; axe ihlali yok', async () => {
    const degis = vi.fn()
    const { container } = render(<FilterGroups gruplar={GRUPLAR} modeller={MODELLER} onDegis={degis} />)
    expect(screen.queryByText('Tek seçenek')).toBeNull()
    expect(screen.getByRole('checkbox', { name: /EC/ }).textContent).toContain('2')
    fireEvent.click(screen.getByRole('checkbox', { name: /AC/ }))
    expect(degis).toHaveBeenCalledWith({ motor: ['AC'] })
    expect((await axe(container)).violations).toEqual([])
  })

  it('seçili değer işaretli görünür ve ikinci tıkla kalkar', () => {
    const degis = vi.fn()
    render(<FilterGroups gruplar={GRUPLAR} modeller={MODELLER} secili={{ motor: ['AC'] }} onDegis={degis} />)
    expect(screen.getByRole('checkbox', { name: /AC/ }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('checkbox', { name: /AC/ }))
    expect(degis).toHaveBeenCalledWith({ motor: [] })
  })

  it('FilterChips: seçiliyken çipte değer yazar, × ve Temizle kaldırır', () => {
    const degis = vi.fn()
    render(<FilterChips gruplar={GRUPLAR} modeller={MODELLER} secili={{ motor: ['EC'] }} onDegis={degis} metin={METIN} />)
    expect(screen.getByRole('button', { name: /Motor: EC/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Temizle · Motor/ }))
    expect(degis).toHaveBeenCalledWith({ motor: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Temizle' }))
    expect(degis).toHaveBeenLastCalledWith({})
  })
})

describe('useYanFiltre', () => {
  it('yayın yokken null, kanal yayın yapınca değeri döner, kapatınca yine null', () => {
    const kanal = () => (window as Window & { __vhYanFiltre?: { koy: (v: unknown) => void } }).__vhYanFiltre
    const { result } = renderHook(() => useYanFiltre())
    expect(result.current).toBeNull()
    const veri = { gruplar: [], secili: {}, onDegis: () => {}, n: 3 }
    act(() => { kanal()?.koy(veri) })
    expect(result.current).toBe(veri)
    act(() => { kanal()?.koy(null) })
    expect(result.current).toBeNull()
  })
})
