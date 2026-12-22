import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { FeatureSlot } from './FeatureSlot'
import { SoundTable } from './SoundTable'
import { TabbedPanel } from './TabbedPanel'

/** Ürün grubunun Dalga 2 bileşenleri (TSR-111): davranış, axe, hydrate. */
afterEach(cleanup)

async function hydrateHatalari(eleman: ReactElement): Promise<unknown[]> {
  const kap = document.createElement('div')
  kap.innerHTML = renderToString(eleman)
  document.body.appendChild(kap)
  const hatalar: unknown[] = []
  const casus = vi.spyOn(console, 'error').mockImplementation((...a) => { hatalar.push(a) })
  let kok!: ReturnType<typeof hydrateRoot>
  await act(async () => {
    kok = hydrateRoot(kap, eleman, { onRecoverableError: (e) => { hatalar.push(e) } })
  })
  await act(async () => { kok.unmount() })
  casus.mockRestore()
  kap.remove()
  return hatalar
}

const METIN = {
  'ds.ses-en-sessiz': 'En sessiz: {ad}, {db} dB(A)',
  'ds.ses-gunluk-30': 'fısıltı',
  'ds.ses-gunluk-40': 'kütüphane',
  'ds.ses-gunluk-50': 'ofis',
  'ds.ses-gunluk-60': 'konuşma',
  'ds.ses-deger-notu': 'Katalog değeri',
  't.urun-sayfasi': 'Ürün sayfası',
  't.karsilastir-2': 'Karşılaştır',
  'ds.karsilastirmadan-cikar': 'Karşılaştırmadan çıkar',
  't.teklif-listesine-ekle': 'Teklif listesine ekle',
  'ds.teklif-listesinde': 'Teklif listesinde',
  't.sepete-ekle': 'Sepete ekle',
  'ds.sepette': 'Sepette',
}

describe('FeatureSlot', () => {
  it('değer, birim, etiket ve ölçek çizilir; axe 0', async () => {
    const { container } = render(
      <FeatureSlot deger="27,4" birim="dB(A)" etiket="katalog ses seviyesi, 3 m" olcek={{ min: 20, max: 60, etiketler: ['20', '60 dB(A)'] }} isaret={{ tur: 'nokta', deger: 27.4 }} />,
    )
    expect(container.textContent).toContain('27,4')
    expect(container.textContent).toContain('dB(A)')
    expect(container.textContent).toContain('katalog ses seviyesi, 3 m')
    expect(container.textContent).toContain('60 dB(A)')
    expect((await axe(container)).violations).toEqual([])
  })

  it('değer yoksa hiçbir şey çizilmez', () => {
    for (const deger of [undefined, null, '', '  ']) {
      const { container, unmount } = render(<FeatureSlot deger={deger} birim="mm" />)
      expect(container.firstChild).toBeNull()
      unmount()
    }
  })

  it('görsel varyantta başlık yoksa boş h2 çizilmez', () => {
    const { container } = render(<FeatureSlot gorseller={[{ src: '/a.png', alt: 'AC', etiket: 'AC' }]} />)
    expect(container.querySelector('h2')).toBeNull()
  })

  it('görsel varyant: src yoksa o görsel çizilmez; numara yalnız işaretli görselde; axe 0', async () => {
    const { container } = render(
      <FeatureSlot
        baslik="Motor tipini görselden tanıyın"
        atif="Kaynak: üretici kataloğu"
        gorseller={[
          { src: '/a.png', alt: 'AC motor', etiket: 'AC', isaret: { x: 50, y: 50 } },
          { src: '/b.png', alt: 'EC motor', etiket: 'EC' },
          { src: '', etiket: 'yok' },
        ]}
      />,
    )
    expect(screen.getAllByRole('img')).toHaveLength(2)
    expect(container.textContent).not.toContain('yok')
    expect(container.textContent).not.toContain('2')
    expect((await axe(container)).violations).toEqual([])
  })
})

const MODELLER = [
  { sku: 'B', ad: 'Lineo 125', hizlar: [{ ad: 'min', db: 30 }, { ad: 'maks', db: 40 }], fiyat: null },
  { sku: 'A', ad: 'Lineo 100', foto: '/a.png', hizlar: [{ ad: 'min', db: 25 }, { ad: 'maks', db: 33 }], fiyat: null },
]

describe('SoundTable', () => {
  it('en sessiz model cevap cümlesinde ve ilk satırda; axe 0 (kapalı ve açık)', async () => {
    const { container } = render(<SoundTable modeller={MODELLER} metin={METIN} />)
    expect(screen.getByText('En sessiz: Lineo 100, 25 dB(A)')).toBeTruthy()
    const satirlar = screen.getAllByRole('button', { name: /Lineo/ })
    expect(satirlar[0]?.textContent).toContain('Lineo 100')
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(satirlar[0]!)
    expect(satirlar[0]?.getAttribute('aria-expanded')).toBe('true')
    expect(container.textContent).not.toContain('⟦')
    expect((await axe(container)).violations).toEqual([])
  })

  it('açılan kutudaki eylemler sku ile bildirilir; güvensiz foto adresi CSS adresine girmez', () => {
    const ac = vi.fn()
    const ekle = vi.fn()
    const kiyas = vi.fn()
    const kotu = [{ ...MODELLER[1]!, foto: 'javascript:alert(1)' }]
    const { container } = render(<SoundTable modeller={kotu} metin={METIN} onAc={ac} onEkle={ekle} onKarsilastir={kiyas} />)
    fireEvent.click(screen.getByRole('button', { name: /Lineo 100/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Ürün sayfası' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Karşılaştır' }))
    fireEvent.click(screen.getByRole('button', { name: /Teklif listesine ekle/ }))
    expect(ac).toHaveBeenCalledWith('A')
    expect(kiyas).toHaveBeenCalledWith('A')
    expect(ekle).toHaveBeenCalledWith('A')
    expect(container.innerHTML).not.toContain('javascript:')
  })

  it('SR-62: ölçek satırları (rakam, günlük karşılık) ve model satırları kartın 12 px boşluğunu paylaşmaz: bitişik tek sütun', () => {
    const { container } = render(<SoundTable modeller={MODELLER} metin={METIN} />)
    const liste = container.querySelector('ul') as HTMLElement
    const sutun = liste.parentElement as HTMLElement
    // Kart boşluğu (12 px) kartın doğrudan çocukları arasındadır; ölçek + liste ayrı bir boşluksuz sütundadır (prototip: rakam→etiket 21, değil 33).
    expect(sutun.style.gap).toBe('')
    expect(sutun.style.flexDirection).toBe('column')
    expect(sutun.querySelectorAll(':scope > [aria-hidden="true"]')).toHaveLength(2)
    const kart = sutun.parentElement as HTMLElement
    expect(kart.style.gap).toBe('var(--bosluk-12)')
    expect(kart.children).toHaveLength(1)
  })

  it('onAc yoksa ölü düğme çizilmez', () => {
    render(<SoundTable modeller={MODELLER} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: /Lineo 100/ }))
    expect(screen.queryByRole('button', { name: 'Ürün sayfası' })).toBeNull()
  })

  it('hız kademesi verisi yoksa ya da model yoksa çizilmez', () => {
    const tek = render(<SoundTable modeller={[{ sku: 'A', ad: 'A', hizlar: [{ ad: 'tek', db: 30 }] }]} metin={METIN} />)
    expect(tek.container.firstChild).toBeNull()
    tek.unmount()
    const bos = render(<SoundTable modeller={[]} metin={METIN} />)
    expect(bos.container.firstChild).toBeNull()
  })

  it('sunucu ve istemci ilk karesi aynı', async () => {
    expect(await hydrateHatalari(<SoundTable modeller={MODELLER} metin={METIN} />)).toEqual([])
  })
})

const BOLUMLER = [
  { id: 'teknik', baslik: 'Teknik özellikler', icerik: <p>Debi tablosu</p> },
  { id: 'bos', baslik: 'Boş', icerik: null },
  { id: 'belge', baslik: 'Belgeler', icerik: <a href="/f.pdf">Föy</a> },
]

describe('TabbedPanel', () => {
  it('sekmeler: içeriği olmayan çizilmez, tıklama ve ok tuşları sekme değiştirir; axe 0', async () => {
    const etkin = vi.fn()
    const { container } = render(<TabbedPanel bolumler={BOLUMLER} onEtkin={etkin} />)
    const sekmeler = screen.getAllByRole('tab')
    expect(sekmeler.map((s) => s.textContent)).toEqual(['Teknik özellikler', 'Belgeler'])
    expect(sekmeler[0]?.getAttribute('aria-selected')).toBe('true')
    expect(sekmeler[1]?.getAttribute('tabindex')).toBe('-1')
    fireEvent.keyDown(sekmeler[0]!, { key: 'ArrowRight' })
    expect(etkin).toHaveBeenLastCalledWith('belge')
    expect(sekmeler[1]?.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(sekmeler[1])
    fireEvent.keyDown(sekmeler[1]!, { key: 'ArrowRight' })
    expect(sekmeler[0]?.getAttribute('aria-selected')).toBe('true')
    fireEvent.click(sekmeler[1]!)
    expect(screen.getByRole('tabpanel').textContent).toContain('Föy')
    expect(container.textContent).toContain('Debi tablosu')
    expect((await axe(container)).violations).toEqual([])
  })

  it('kontrollü etkin id listede yoksa ilk sekme gösterilir', () => {
    render(<TabbedPanel bolumler={BOLUMLER} etkin="yok" />)
    expect(screen.getByRole('tabpanel').textContent).toContain('Debi tablosu')
  })

  it('mobil: kapalı bölüm inert, basınca açılır; axe 0', async () => {
    const { container } = render(<TabbedPanel bolumler={BOLUMLER} mobil />)
    const dugme = screen.getByRole('button', { name: 'Belgeler' })
    const govde = document.getElementById(dugme.getAttribute('aria-controls')!)!
    expect(govde.hasAttribute('inert')).toBe(true)
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    expect(govde.hasAttribute('inert')).toBe(false)
    expect((await axe(container)).violations).toEqual([])
  })

  it('hiç içerik yoksa çizilmez; hydrate temiz (iki görünüm)', async () => {
    const { container } = render(<TabbedPanel bolumler={[{ id: 'x', baslik: 'X' }]} />)
    expect(container.firstChild).toBeNull()
    expect(await hydrateHatalari(<TabbedPanel bolumler={BOLUMLER} />)).toEqual([])
    expect(await hydrateHatalari(<TabbedPanel bolumler={BOLUMLER} mobil />)).toEqual([])
  })
})
