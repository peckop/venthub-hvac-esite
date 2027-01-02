import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { AdetHap } from './AdetHap'
import { MODEL_ROW_COLUMNS, ModelRow, type ModelRowUrun } from './ModelRow'
import { Pagination } from './Pagination'
import { ToastBaglam } from '../shell/KiyasBaglam'

/**
 * Listeleme komşuları duman testi (TSR-105, Dalga 1): ModelRow, Pagination, AdetHap ve Performance gerçek hâlleriyle
 * (listing.test.tsx bunları ince çiftle değiştiriyor). Performance ayrı dosyada: listing-komsu-performans.test.tsx.
 */
afterEach(cleanup)

const METIN: Record<string, string> = {
  'ds.kdv-n': 'KDV hariç', 'ds.fiyat-icin-teklif': 'Fiyat için teklif isteyin', 'ds.veri-yok': 'Veri yok',
  't.sayfalar': 'Sayfalar', 'ds.onceki-sayfa': 'Önceki sayfa', 'ds.sonraki-sayfa': 'Sonraki sayfa', 'ds.sayfa-n': 'Sayfa {n} / {N}',
  't.teklif-listesine-ekle': 'Teklif listesine ekle', 't.sepete-ekle': 'Sepete ekle', 't.karsilastir-2': 'Karşılaştır',
  't.yeter-2': 'Yeter', 't.sinirda-2': 'Sınırda', 't.yetmez-2': 'Yetmez',
}

const URUN: ModelRowUrun = {
  sku: 'LQ-150', marka: 'Lineo', ad: 'Quiet 150', kod: 'LQ-150', motor: 'EC', seri: 'Quiet',
  degerler: [{ v: '300', birim: 'm³/h' }, { v: null }], fiyat: 1234.5,
}

describe('MODEL_ROW_COLUMNS', () => {
  it('sabit ızgara: foto 72 · ad · n değer · fiyat 150 · eylem 96; bilgi kipinde fiyat sütunu yok', () => {
    /* URN-422 (11): ad sütunu 170 px'ten 260 px'e kadar genişler (1366'da ~260; 768'de 170), son satırda "LL" tek kalmasın */
    expect(MODEL_ROW_COLUMNS(2)).toBe('72px minmax(clamp(170px,22vw,260px),2fr) repeat(2, minmax(72px,1fr)) 150px 96px')
    expect(MODEL_ROW_COLUMNS(0)).toBe('72px minmax(clamp(170px,22vw,260px),2fr) 150px 96px')
    expect(MODEL_ROW_COLUMNS(3, true)).toBe('72px minmax(clamp(170px,22vw,260px),2fr) repeat(3, minmax(72px,1fr)) 96px')
  })
})

describe('ModelRow', () => {
  it('urun yoksa hiçbir şey çizmez', () => {
    const { container } = render(<ModelRow urun={null as never} />)
    expect(container.firstChild).toBeNull()
  })

  it('satış kipinde fiyatı yazar ve boş değere tire koyar; satıra basış onAc çağırır', () => {
    const onAc = vi.fn()
    render(<ModelRow urun={URUN} kip="satis" metin={METIN} onAc={onAc} />)
    const satir = screen.getByRole('link', { name: 'Lineo Quiet 150 · LQ-150' })
    expect(satir.textContent).toContain('₺1.234,50')
    expect(satir.textContent).toContain('KDV hariç')
    expect(screen.getByLabelText('Veri yok').textContent).toBe('—')
    fireEvent.click(satir)
    fireEvent.keyDown(satir, { key: 'Enter' })
    expect(onAc).toHaveBeenCalledTimes(2)
    expect(onAc).toHaveBeenCalledWith('LQ-150')
  })

  it('masaüstü eylem satırında teklife eklemek de "listeye eklendi, Geri al" bildirimini gösterir (TSR-196: AR 1440 ve TR 375)', () => {
    const goster = vi.fn()
    const metin = { ...METIN, 'ds.tost-eklendi': '{ad} listeye eklendi' }
    render(
      <ToastBaglam.Provider value={{ goster }}>
        <ModelRow urun={URUN} metin={metin} onEkle={vi.fn()} />
      </ToastBaglam.Provider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Teklif listesine ekle/ }))
    expect(goster).toHaveBeenCalledTimes(1)
    expect(goster.mock.calls[0]?.[0]).toMatchObject({ metin: 'Quiet 150 listeye eklendi' })
  })

  it('teklif kipinde fiyat yazmaz; satış kipinde fiyatsız model "Fiyat için teklif isteyin" der', () => {
    const { container, rerender } = render(<ModelRow urun={URUN} metin={METIN} />)
    expect(container.textContent).not.toContain('₺')
    rerender(<ModelRow urun={{ ...URUN, fiyat: null }} kip="satis" metin={METIN} />)
    expect(container.textContent).toContain('Fiyat için teklif isteyin')
    expect(container.textContent).not.toContain('₺')
  })

  it('satırın kendi teklif gerekçesi (teklifNot) üç düzende de varsayılan "fiyat için teklif" metninin yerine yazılır (TSR-128)', () => {
    const NOT = 'Stokta yok, teklif isteyin'
    const fiyatsiz = { ...URUN, fiyat: null }
    const duzenler: Array<[string, { mobil?: boolean; boy?: 'genis' }]> = [['masaüstü', {}], ['mobil sık', { mobil: true }], ['mobil geniş', { mobil: true, boy: 'genis' }]]
    for (const [ad, ek] of duzenler) {
      const dolu = render(<ModelRow urun={{ ...fiyatsiz, teklifNot: NOT }} kip="satis" metin={METIN} {...ek} />)
      expect(dolu.container.textContent, ad).toContain(NOT)
      expect(dolu.container.textContent, ad).not.toContain('Fiyat için teklif isteyin')
      const notEl = Array.from(dolu.container.querySelectorAll('span')).find((e) => e.children.length === 0 && e.textContent === NOT) as HTMLElement
      expect(notEl.style.overflowWrap, ad + ' uzun kırılmaz sözcük satır dışına taşmaz').toBe('anywhere')
      dolu.unmount()
      const yok = render(<ModelRow urun={fiyatsiz} kip="satis" metin={METIN} {...ek} />)
      expect(yok.container.textContent, ad).toContain('Fiyat için teklif isteyin')
      expect(yok.container.textContent, ad).not.toContain(NOT)
      yok.unmount()
      const bos = render(<ModelRow urun={{ ...fiyatsiz, teklifNot: '' }} kip="satis" metin={METIN} {...ek} />)
      expect(bos.container.textContent, ad + ' boş gerekçe').toContain('Fiyat için teklif isteyin')
      bos.unmount()
    }
  })

  it('fiyatlı satırda teklifNot yok sayılır', () => {
    const { container } = render(<ModelRow urun={{ ...URUN, teklifNot: 'Stokta yok, teklif isteyin' }} kip="satis" metin={METIN} />)
    expect(container.textContent).toContain('₺1.234,50')
    expect(container.textContent).not.toContain('Stokta yok')
  })

  it('sonuç etiketi kademeyi ve durum rozetini yazar', () => {
    const { container } = render(<ModelRow urun={URUN} metin={METIN} sonuc={{ metin: '3. hız · 28,5 dB(A)', durum: 'sinirda' }} />)
    expect((container.textContent ?? '').replace(/\u00a0/g, ' ')).toContain('3. hız · 28,5 dB(A)') /* URN-422: birim ve ayraç bölünmez boşlukla bağlı */
    expect(container.textContent).toContain('Sınırda')
  })

  it('kıyas düğmesi onKarsilastir çağırır ve satırın onAc\'ını tetiklemez', () => {
    const onAc = vi.fn(), onKarsilastir = vi.fn()
    render(<ModelRow urun={URUN} metin={METIN} onAc={onAc} onKarsilastir={onKarsilastir} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Karşılaştır/ }))
    expect(onKarsilastir).toHaveBeenCalledWith('LQ-150')
    expect(onAc).not.toHaveBeenCalled()
  })

  it('seçim kipinde tek eylem "+ Ekle" teklif listesine ekler', () => {
    const onEkle = vi.fn()
    render(<ModelRow urun={URUN} secim metin={{ ...METIN, 'ds.teklif-ekle': 'Ekle', 'ds.teklif-listede': 'Listede' }} onEkle={onEkle} />)
    fireEvent.click(screen.getByRole('button', { name: '+ Ekle' }))
    expect(onEkle).toHaveBeenCalledWith('LQ-150', 'teklif')
    expect(screen.getByRole('button', { name: '✓ Listede' })).toBeTruthy()
  })

  it('mobil satır çizilir (sık ve geniş)', () => {
    const { container, rerender } = render(<ModelRow urun={URUN} metin={METIN} mobil />)
    expect((container.textContent ?? '').replace(/\u00a0/g, ' ')).toContain('Quiet 150') /* URN-422: ad sonu bölünmez boşlukla bağlı */
    rerender(<ModelRow urun={URUN} kip="satis" metin={METIN} mobil boy="genis" />)
    expect(container.textContent).toContain('₺1.234,50')
  })

  it('axe: masaüstü satırında ihlal yok', async () => {
    const { container } = render(<ModelRow urun={URUN} kip="satis" metin={METIN} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('Pagination', () => {
  it('tek sayfada çizilmez', () => {
    const { container } = render(<Pagination toplam={20} boyut={24} metin={METIN} />)
    expect(container.firstChild).toBeNull()
  })

  it('ilk, son ve geçerli ±1 sayfayı yazar, arada … koyar; geçerli sayfa aria-current', () => {
    render(<Pagination toplam={100} boyut={10} sayfa={5} metin={METIN} />)
    const nav = screen.getByRole('navigation', { name: 'Sayfalar' })
    expect(nav.textContent).toBe('‹1…456…10›')
    expect(screen.getByRole('button', { name: '5' }).getAttribute('aria-current')).toBe('page')
  })

  it('sınırdaki ok pasif; basınca onSayfa sınırlanmış sayfayı verir; kontrolsüz kipte kendi tutar', () => {
    const onSayfa = vi.fn()
    render(<Pagination toplam={50} boyut={10} metin={METIN} onSayfa={onSayfa} />)
    expect((screen.getByRole('button', { name: 'Önceki sayfa' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    expect(onSayfa).toHaveBeenCalledWith(2)
    expect(screen.getByRole('button', { name: '2' }).getAttribute('aria-current')).toBe('page')
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki sayfa' }))
    expect(onSayfa).toHaveBeenLastCalledWith(3)
  })

  it('kontrollü kipte sayfa dışarıdan gelir ve basış çağıranı bekler', () => {
    render(<Pagination toplam={50} boyut={10} sayfa={2} metin={METIN} onSayfa={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: '3' }))
    expect(screen.getByRole('button', { name: '2' }).getAttribute('aria-current')).toBe('page')
  })

  it('kısa (mobil) biçim "Sayfa n / N" yazar ve axe 0 ihlal', async () => {
    const { container } = render(<Pagination toplam={96} boyut={24} sayfa={2} kisa metin={METIN} />)
    expect(screen.getByText('Sayfa 2 / 4')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('AdetHap', () => {
  const M = (k: string) => k
  const urun = { sku: 'A', ad: 'Quiet 150' }

  it('liste bağlamı yoksa ya da adet 0 iken kapalı hapta bir şey çizmez', () => {
    const bos = render(<AdetHap urun={urun} kip="teklif" M={M} LB={null} onGoster={() => {}} />)
    expect(bos.container.firstChild).toBeNull()
    cleanup()
    const sifir = render(<AdetHap urun={urun} kip="teklif" M={M} LB={{ adet: () => 0, onAdet: () => {} }} onGoster={() => {}} />)
    expect(sifir.container.firstChild).toBeNull()
  })

  it('dolu hap "✓ n" yazar, basınca onGoster çağırır', () => {
    const onGoster = vi.fn()
    render(<AdetHap urun={urun} kip="teklif" M={M} LB={{ adet: () => 3, onAdet: () => {} }} onGoster={onGoster} />)
    fireEvent.click(screen.getByRole('button', { name: /ds\.teklif-adet-et · Quiet 150/ }))
    expect(screen.getByText('✓ 3')).toBeTruthy()
    expect(onGoster).toHaveBeenCalledTimes(1)
  })

  it('açık hapta artır adedi bir artırır; adet 1\'de azalt yerine çıkar: onSil + onKapat', () => {
    const onAdet = vi.fn(), onSil = vi.fn(), onKapat = vi.fn(), onGoster = vi.fn()
    const { rerender } = render(<AdetHap urun={urun} kip="satis" M={M} LB={{ adet: () => 2, onAdet, onSil }} acik onGoster={onGoster} onKapat={onKapat} />)
    fireEvent.click(screen.getByRole('button', { name: /t\.adedi-artir/ }))
    expect(onAdet).toHaveBeenCalledWith('A', 3)
    fireEvent.click(screen.getByRole('button', { name: /t\.adedi-azalt/ }))
    expect(onAdet).toHaveBeenLastCalledWith('A', 1)
    rerender(<AdetHap urun={urun} kip="satis" M={M} LB={{ adet: () => 1, onAdet, onSil }} acik onGoster={onGoster} onKapat={onKapat} />)
    fireEvent.click(screen.getByRole('button', { name: /t\.sepetten-cikar/ }))
    expect(onSil).toHaveBeenCalledWith('A')
    expect(onKapat).toHaveBeenCalledTimes(1)
    expect(onAdet).toHaveBeenCalledTimes(2)
  })
})
