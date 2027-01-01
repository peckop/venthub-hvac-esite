import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ActivityFeed, type ActivityItem } from './ActivityFeed'
import { ActivityQuickAdd, GorevAlanlari, akisKaynak, gorevTarihIso } from './ActivityQuickAdd'
import { CommandPalette, type CommandPaletteGroup } from './CommandPalette'
import { CommandRibbon } from './CommandRibbon'
import { InfoBox } from './InfoBox'
import { KISAYOLLAR, ModuleShell } from './ModuleShell'
import { Timeline } from './Timeline'

/**
 * ERP grubu duman testi (TSR-105, Dalga 2 bağımlıları): her bileşen örnek proplarla çizilir, temel davranış çalışır,
 * axe 0 ihlal (jsdom'un ölçemediği kontrast hariç). Metin sözlüğü testte elle verilir; eksik anahtar ⟦anahtar⟧ çizilir.
 */
afterEach(cleanup)

const METIN: Record<string, string> = {
  'cp.baslik': 'Tek kutu', 'cp.yer-tutucu': 'Ara', 'cp.sonuc-yok': 'Sonuç yok', 'cp.ipucu-sec': 'Yön tuşları seçer', 'cp.ipucu-ac': 'Enter açar', 'cp.ipucu-kapat': 'Esc kapatır', 'cp.kapat': 'Kapat', 'pn.yakinda': 'Yakında',
  'ak.tur': 'Tür', 'ak.t-not': 'Not', 'ak.t-gorusme': 'Görüşme', 'ak.t-gorev': 'Görev', 'ak.t-degisiklik': 'Değişiklik', 'ak.m-not': 'Not metni', 'ak.m-gorusme': 'Görüşme metni', 'ak.m-gorev': 'Görev metni',
  'ak.y-not': 'Notu yazın', 'ak.y-gorusme': 'Görüşmeyi yazın', 'ak.y-gorev': 'Görevi yazın', 'ak.ekle-not': 'Notu ekle', 'ak.ekle-gorusme': 'Görüşmeyi ekle', 'ak.ekle-gorev': 'Görevi ekle', 'ak.s2-hepsi': 'Hepsi', 'ak.s2-not': 'Notlar', 'ak.s2-gorev': 'Görevler',
  'ak.bos': 'Kayıt yok', 'ak.bitti': 'Bitti', 'ak.tarih': 'Tarih', 'ak.kime': 'Kime', 'ak.h-baslik': 'Hızlı kayıt', 'ak.h-kim': 'Kayıt', 'ak.h-ara': 'Kayıt ara', 'ak.h-yok': 'Bulunamadı', 'ak.h-degistir': 'Değiştir', 't.vazgec': 'Vazgeç',
}

const GRUPLAR: CommandPaletteGroup[] = [
  { id: 'e', ad: 'Eylemler', satirlar: [{ id: 'e1', ad: 'Yeni teklif', eylem: true, onSec: vi.fn() }, { id: 'e2', ad: 'Yeni görüşme', alt: 'G' }, { id: 'e3', ad: 'Raporlar', yakinda: true }] },
  { id: 's', ad: 'Sayfalar', satirlar: [{ id: 's1', ad: 'Teklifler', aciklama: 'Satış' }] },
]

describe('CommandPalette', () => {
  it('kapalıyken hiçbir şey çizmez', () => {
    const { container } = render(<CommandPalette acik={false} metin={METIN} />)
    expect(container.firstChild).toBeNull()
  })

  it('açıkken gruplar ve seçenekler çizilir, axe ihlali yok', async () => {
    const { container } = render(<CommandPalette acik bos={GRUPLAR} metin={METIN} />)
    expect(screen.getByRole('dialog', { name: 'Tek kutu' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Tek kutu' })).toBeTruthy()
    expect(screen.getAllByRole('option')).toHaveLength(4)
    expect(screen.getByText('Yakında')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('Enter seçili satırı çalıştırır ve kutuyu kapatır; yakında satırı atlanır; Esc kapatır', () => {
    const sec = vi.fn(), kapat = vi.fn()
    const gruplar: CommandPaletteGroup[] = [{ ad: 'Eylemler', satirlar: [{ id: 'a', ad: 'Yakın', yakinda: true }, { id: 'b', ad: 'Açık', onSec: sec }] }]
    render(<CommandPalette acik bos={gruplar} onKapat={kapat} metin={METIN} />)
    const kutu = screen.getByRole('combobox')
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(sec).toHaveBeenCalledTimes(1)
    expect(kapat).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(kutu, { key: 'Escape' })
    expect(kapat).toHaveBeenCalledTimes(2)
  })

  it('yazınca ara() sonucu gösterilir, sonuç yoksa metin yazılır; kalıp kipi de çizilir', () => {
    const ara = vi.fn((q: string): CommandPaletteGroup[] => (q === 'x' ? [] : GRUPLAR))
    const { rerender } = render(<CommandPalette acik ara={ara} metin={METIN} />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'x' } })
    expect(ara).toHaveBeenCalledWith('x')
    expect(screen.getByText('Sonuç yok')).toBeTruthy()
    rerender(<CommandPalette acik kalip bos={GRUPLAR} metin={METIN} />)
    expect(screen.getAllByRole('option').length).toBeGreaterThan(0)
  })
})

describe('CommandPalette yerleşim ölçümü', () => {
  function kutuKur() {
    const b = document.createElement('button')
    b.setAttribute('aria-keyshortcuts', 'Control+K')
    document.body.appendChild(b)
    const olc = vi.spyOn(b, 'getBoundingClientRect').mockReturnValue({ width: 200, height: 30, top: 10, bottom: 40, left: 700, right: 900, x: 700, y: 10, toJSON: () => ({}) })
    return { b, olc }
  }
  afterEach(() => { document.body.querySelectorAll('[aria-keyshortcuts]').forEach((e) => e.remove()) })

  it('kapalıyken ölçmez; açılışta ölçer ve pencere kutunun altına oturur', () => {
    const { olc } = kutuKur()
    const { rerender } = render(<CommandPalette acik={false} bos={GRUPLAR} metin={METIN} />)
    expect(olc).toHaveBeenCalledTimes(0)
    rerender(<CommandPalette acik bos={GRUPLAR} metin={METIN} />)
    expect(olc.mock.calls.length).toBeGreaterThan(0)
    const katman = screen.getByRole('dialog') as HTMLElement
    // jsdom var() içeren padding kısayolunu ayrıştırmaz; yazılan değer style özniteliğinden okunur
    expect(katman.getAttribute('style')).toContain('padding: 46px ' + Math.max(16, Math.round(window.innerWidth - 900)) + 'px')
  })

  it('aynı proplarla yeniden çizim fazladan ölçüm üretmez', () => {
    const { olc } = kutuKur()
    const { rerender } = render(<CommandPalette acik bos={GRUPLAR} metin={METIN} />)
    const n = olc.mock.calls.length
    for (let k = 0; k < 5; k++) rerender(<CommandPalette acik bos={GRUPLAR} metin={METIN} yerTutucu={'Ara ' + k} />)
    expect(olc.mock.calls.length).toBe(n)
  })

  it('acik ya da mobil değişince yeniden ölçer; mobilde ölçmez', () => {
    const { olc } = kutuKur()
    const { rerender } = render(<CommandPalette acik bos={GRUPLAR} metin={METIN} />)
    const n1 = olc.mock.calls.length
    rerender(<CommandPalette acik={false} bos={GRUPLAR} metin={METIN} />)
    rerender(<CommandPalette acik bos={GRUPLAR} metin={METIN} />)
    expect(olc.mock.calls.length).toBeGreaterThan(n1)
    const n2 = olc.mock.calls.length
    rerender(<CommandPalette acik mobil bos={GRUPLAR} metin={METIN} />)
    expect(olc.mock.calls.length).toBe(n2)
    rerender(<CommandPalette acik bos={GRUPLAR} metin={METIN} />)
    expect(olc.mock.calls.length).toBeGreaterThan(n2)
  })
})

describe('Timeline', () => {
  const ADIMLAR = [
    { id: 'a', ad: 'Talep', durum: 'tamam' as const },
    { id: 'b', ad: 'Teklif', alt: 'TK-1', durum: 'sirada' as const, onClick: vi.fn() },
    { id: 'c', ad: 'Sipariş', durum: 'bos' as const },
  ]

  it('işin hayatı: adımlar, sıradaki adım bandı ve açık adım işareti; axe ihlali yok', async () => {
    const git = vi.fn()
    const { container } = render(<Timeline baslik="İşin hayatı" adimlar={ADIMLAR} sonraki={{ etiket: 'Sıradaki adım:', metin: 'teklifi gönder', eylem: { ad: 'Gönder', onClick: git } }} />)
    expect(screen.getByRole('status').textContent).toContain('teklifi gönder')
    expect(container.querySelector('[aria-current="step"]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Gönder' }))
    expect(git).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: /Teklif/ }))
    expect(ADIMLAR[1]!.onClick).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })

  it("sık kip (belge aşama çubuğu) çizilir; boş adım listesi hata vermez", async () => {
    const { container, rerender } = render(<Timeline kip="sik" baslik="Aşamalar" adimlar={ADIMLAR} />)
    expect(container.querySelector('[data-erp-timeline="sik"]')).toBeTruthy()
    expect(container.textContent).toContain('✓')
    expect((await axe(container)).violations).toEqual([])
    rerender(<Timeline adimlar={[]} />)
    expect(container.querySelectorAll('li')).toHaveLength(0)
  })
})

describe('InfoBox', () => {
  const KARTLAR = [
    { id: 'eksik', baslik: 'Eksikler', sag: '2 eksik', uyari: true, satirlar: [{ ad: 'Müşteri', uyari: true, onClick: vi.fn() }, { ad: 'Kalem', ok: true }, { ad: 'Tutar', deger: '1.200 ₺' }], eylem: { ad: 'Düzelt', onClick: vi.fn() } },
    { id: 'kar', baslik: 'Kâr', metin: 'Marj hesabı', cubuk: { oran: 130, yazi: '%30', etiket: 'Kâr oranı' } },
  ]

  it('kartlar, satır düğmesi ve eylem çizilir; boş kartlar atlanır; axe ihlali yok', async () => {
    const { container } = render(<InfoBox etiket="Bilgi" kartlar={[...KARTLAR, undefined as never]} />)
    expect(screen.getByRole('complementary', { name: 'Bilgi' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: /Müşteri/ }))
    expect(KARTLAR[0]!.satirlar![0]!.onClick).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: /Düzelt/ }))
    expect(KARTLAR[0]!.eylem!.onClick).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('img', { name: 'Kâr oranı' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('şerit kipi ve katlanır kutular (başlıktan kapanır) çalışır', () => {
    localStorage.clear()
    const { container, rerender } = render(<InfoBox kip="serit" etiket="Durum" kartlar={KARTLAR} />)
    expect(container.querySelector('[data-bilgi-kutusu="serit"]')).toBeTruthy()
    rerender(<InfoBox katlanir="deneme-ekrani" kartlar={KARTLAR} />)
    const baslik = screen.getByRole('button', { name: /Eksikler/ })
    expect(baslik.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(baslik)
    expect(screen.getByRole('button', { name: /Eksikler/ }).getAttribute('aria-expanded')).toBe('false')
  })

  it('katlanır başlık düğmesi harf aralığını h3\'ten devralmaz; eylem düğmesi satır yüksekliği geçersiz kılmasından etkilenmez (TSR-344)', () => {
    localStorage.clear()
    render(<InfoBox katlanir="deneme-ekrani-2" kartlar={KARTLAR} />)
    expect(screen.getByRole('button', { name: /Eksikler/ }).style.letterSpacing).toBe('normal')
    const eylem = screen.getByRole('button', { name: /Düzelt/ })
    expect(eylem.style.minHeight).toBe('var(--bosluk-32, 32px)')
    expect(eylem.style.minHeight).not.toContain('--kontrol-32')
  })

  it('kartsız çağrılınca boş kutu çizer', () => {
    const { container } = render(<InfoBox kartlar={[]} />)
    expect(container.querySelectorAll('section')).toHaveLength(0)
  })
})

describe('CommandRibbon', () => {
  it('komutlar gruplu çizilir, tıklama çağırana gider, pasif komut çalışmaz; axe ihlali yok', async () => {
    const kaydet = vi.fn(), sil = vi.fn(), pasif = vi.fn()
    const { container } = render(
      <CommandRibbon
        etiket="Belge işleri"
        sag={<span>Taslak</span>}
        gruplar={[
          { ad: 'Belge', komutlar: [{ id: 'kaydet', ad: 'Kaydet', tur: 'ana', onClick: kaydet }, { id: 'yazdir', ad: 'Yazdır', onClick: pasif, disabled: true, ipucu: 'Önce kaydedin' }] },
          { ad: 'Değiştir', komutlar: [{ id: 'sil', ad: 'Sil', tur: 'tehlike', onClick: sil }] },
        ]}
      />,
    )
    expect(screen.getByRole('toolbar', { name: 'Belge işleri' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))
    expect(kaydet).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Yazdır' }))
    expect(pasif).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sil' }))
    expect(sil).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Taslak')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('mobil kip çizilir; komutsuz ve sağ içeriksiz çağrıda null döner', () => {
    const { container, rerender } = render(<CommandRibbon mobil etiket="Mobil" gruplar={[{ ad: 'Belge', komutlar: [{ ad: 'Gönder', tur: 'ana' }] }]} />)
    expect(screen.getByRole('button', { name: 'Gönder' })).toBeTruthy()
    rerender(<CommandRibbon gruplar={[]} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('ActivityQuickAdd yardımcıları', () => {
  it('gorevTarihIso GG.AA.YYYY biçimini ISO yapar, öteki değeri olduğu gibi bırakır', () => {
    expect(gorevTarihIso('03.12.2026')).toBe('2026-12-03')
    expect(gorevTarihIso('3/1/2027')).toBe('2027-01-03')
    expect(gorevTarihIso('2026-12-03')).toBe('2026-12-03')
    expect(gorevTarihIso(undefined)).toBe('')
  })

  it('akisKaynak verileni döner, verilmezse boş nesne', () => {
    const k = { ben: 'ali' }
    expect(akisKaynak(k)).toBe(k)
    expect(akisKaynak()).toEqual({})
  })

  it('GorevAlanlari: görevde tarih ve saat alanları, görüşmede yalnız ilgili kişi; axe ihlali yok', async () => {
    const setV = vi.fn()
    const { container, rerender } = render(<GorevAlanlari v={{ tarih: '', kime: '' }} setV={setV} metin={METIN} />)
    expect(container.querySelectorAll('input').length).toBeGreaterThan(1)
    fireEvent.change(container.querySelector('#akh-saat') as HTMLInputElement, { target: { value: '9.30' } })
    expect(setV).toHaveBeenCalledWith(expect.objectContaining({ saat: '9:30' }))
    expect((await axe(container)).violations).toEqual([])
    rerender(<GorevAlanlari v={{ tarih: '' }} setV={setV} gorev={false} metin={METIN} />)
    expect(container.querySelectorAll('input')).toHaveLength(0)
  })
})

describe('ActivityFeed', () => {
  const OGELER: ActivityItem[] = [
    { id: '1', tur: 'not', t: '2026-12-01T10:00:00', kim: 'Ali', metin: 'İlk not' },
    { id: '2', tur: 'gorev', t: '2026-12-02T09:00:00', metin: 'Müşteriyi ara', tarih: '2026-12-05', kime: 'Ayşe' },
  ]

  it('akış öğeleri tarih sırasıyla çizilir ve görev bitirme çağırana gider; axe ihlali yok', async () => {
    const bitti = vi.fn()
    const { container } = render(<ActivityFeed ogeler={OGELER} onBitti={bitti} metin={METIN} />)
    const satirlar = container.querySelectorAll('[data-akis-satir]')
    expect(satirlar).toHaveLength(2)
    expect(satirlar[0]!.textContent).toContain('Müşteriyi ara')
    fireEvent.click(screen.getByRole('button', { name: 'Bitti' }))
    expect(bitti).toHaveBeenCalledWith('2')
    expect((await axe(container)).violations).toEqual([])
  })

  it('boş not eklenmez, dolu not onEkle ile gider ve kutu temizlenir', () => {
    const ekle = vi.fn()
    render(<ActivityFeed ogeler={[]} onEkle={ekle} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: 'Notu ekle' }))
    expect(ekle).not.toHaveBeenCalled()
    const kutu = screen.getByLabelText(/Not metni/) as HTMLTextAreaElement
    fireEvent.change(kutu, { target: { value: '  Yeni not  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Notu ekle' }))
    expect(ekle).toHaveBeenCalledWith(expect.objectContaining({ tur: 'not', metin: 'Yeni not' }))
    expect((screen.getByLabelText(/Not metni/) as HTMLTextAreaElement).value).toBe('')
    expect(screen.getByText('Kayıt yok')).toBeTruthy()
  })

  it('kısa görünüş yazma kutusunu çizmez; kalıp akışı gün gruplarıyla çizilir', () => {
    const { container, rerender } = render(<ActivityFeed ogeler={OGELER} kisa={1} metin={METIN} />)
    expect(container.querySelector('textarea')).toBeNull()
    expect(container.querySelectorAll('[data-akis-satir]')).toHaveLength(1)
    rerender(<ActivityFeed ogeler={OGELER} kalip metin={METIN} />)
    expect(container.querySelectorAll('[data-kayit-tur]')).toHaveLength(2)
  })
})

describe('ActivityQuickAdd', () => {
  it('kapalıyken görünmez; açıkken panel çizilir, kayıt seçilmeden kaydedilmez', () => {
    const kaydet = vi.fn()
    const { rerender } = render(<ActivityQuickAdd acik={false} onKaydet={kaydet} metin={METIN} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    rerender(<ActivityQuickAdd acik onKaydet={kaydet} metin={METIN} />)
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Görüşmeyi ekle' }))
    expect(kaydet).not.toHaveBeenCalled()
  })

  it('önceden seçili kayıtla metin yazılıp kaydedilir ve panel kapanır', () => {
    const kaydet = vi.fn(), kapat = vi.fn()
    render(<ActivityQuickAdd acik tur="not" kayit={{ ref: 'cari:1', ad: 'Acme', alt: 'İstanbul' }} onKaydet={kaydet} onKapat={kapat} metin={METIN} />)
    fireEvent.change(screen.getByLabelText(/Not metni/), { target: { value: 'Arandı' } })
    fireEvent.click(screen.getByRole('button', { name: 'Notu ekle' }))
    expect(kaydet).toHaveBeenCalledWith(expect.objectContaining({ tur: 'not', metin: 'Arandı' }), { ref: 'cari:1', ad: 'Acme', alt: 'İstanbul' })
    expect(kapat).toHaveBeenCalledTimes(1)
  })
})

describe('ModuleShell', () => {
  const MODULLER = [
    { id: 'masa', ad: 'Masa', ana: true },
    { id: 'satis', ad: 'Satış', menu: [{ id: 'teklifler', ad: 'Teklifler' }, { id: 'siparisler', ad: 'Siparişler' }, { id: 'rapor', ad: 'Raporlar', yakinda: true }] },
    { id: 'ayarlar', ad: 'Ayarlar', alt: true, menu: [{ id: 'firma', ad: 'Firma' }] },
  ]
  const SHELL_METIN: Record<string, string> = { ...METIN, 'pn.moduller': 'Modüller', 'pn.belgeler': 'Açık belgeler', 'pn.sekme-yok': 'Açık kayıt yok', 'pn.menu-katla': 'Menüyü katla', 'pn.menu-ac': 'Menüyü aç', 'pn.menu-kisa': 'Menü', 'pn.yakinda': 'Yakında', 'pn.daralt': 'Daralt', 'pn.serit-daralt': 'Şeridi daralt', 'pn.serit-ac': 'Şeridi aç', 'cp.kutu': 'Ara', 'pn.hesap-menu': 'Hesap' }

  it('VE-151: 1280 → 390 → 1280 geçişinde kanca sırası bozulmaz (React #310 yok), içerik korunur', () => {
    const hata = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const ciz = (mobil: boolean) => <ModuleShell moduller={MODULLER} secili="teklifler" metin={SHELL_METIN} mobil={mobil}><main><h1>Teklifler</h1></main></ModuleShell>
      const { rerender } = render(ciz(false))
      rerender(ciz(true))
      expect(screen.getByRole('heading', { level: 1, name: 'Teklifler' })).toBeTruthy()
      rerender(ciz(false))
      expect(screen.getByRole('heading', { level: 1, name: 'Teklifler' })).toBeTruthy()
      expect(hata).not.toHaveBeenCalled()
    } finally {
      hata.mockRestore()
    }
  })

  it('masaüstü: şerit, seçili modülün menüsü ve içerik çizilir; aria-current seçili sayfayı işaretler; axe ihlali yok', async () => {
    const { container } = render(<ModuleShell moduller={MODULLER} secili="teklifler" metin={SHELL_METIN}><main><h1>Teklifler</h1></main></ModuleShell>)
    expect(screen.getByRole('navigation', { name: 'Modüller' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Teklifler' })).toBeTruthy()
    const secili = container.querySelector('[data-erp-menu="teklifler"]')
    expect(secili?.getAttribute('aria-current')).toBe('page')
    expect(container.querySelector('[data-erp-menu="rapor"]')?.getAttribute('aria-disabled')).toBe('true')
    expect((await axe(container)).violations).toEqual([])
  })

  it('masaüstü yan şerit "Siteyi gör" aynı sekmede açılır: target ve rel yok, ↗ yok, ad ve açıklamada "yeni sekme" geçmez (STS-142)', () => {
    const { container } = render(<ModuleShell moduller={MODULLER} secili="teklifler" metin={SHELL_METIN} siteHref="/tr"><main><h1>Teklifler</h1></main></ModuleShell>)
    const bag = container.querySelector('a[data-erp-site-gor]')
    expect(bag?.getAttribute('href')).toBe('/tr')
    expect(bag?.hasAttribute('target')).toBe(false)
    expect(bag?.hasAttribute('rel')).toBe(false)
    expect(bag?.textContent ?? '').not.toContain('\u2197')
    expect(bag?.textContent ?? '').not.toContain('\u2302')
    expect(bag?.querySelector('[data-erp-mod-ad]')).not.toBeNull()
    expect(`${bag?.getAttribute('title') ?? ''} ${bag?.getAttribute('aria-label') ?? ''}`.toLowerCase()).not.toContain('yeni sekme')
  })

  it('daralmış şeritte "Siteyi gör" yalnız ⌂ taşır, adı aria-label\'dadır (prototip, STS-142)', () => {
    localStorage.setItem('vh-serit-dar', '1')
    try {
      const { container } = render(<ModuleShell moduller={MODULLER} secili="teklifler" metin={SHELL_METIN} siteHref="/tr"><main><h1>Teklifler</h1></main></ModuleShell>)
      const bag = container.querySelector('a[data-erp-site-gor]')
      expect(bag?.textContent).toBe('\u2302')
      expect(bag?.getAttribute('aria-label')).toBeTruthy()
      expect(bag?.hasAttribute('target')).toBe(false)
    } finally {
      localStorage.removeItem('vh-serit-dar')
    }
  })

  it('mobil üst çubuk "Vitrin" aynı sekmede açılır: target ve rel yok, ↗ yok (STS-142)', () => {
    const { container } = render(<ModuleShell mobil tekKutu={{ bos: [] }} moduller={MODULLER} secili="teklifler" metin={SHELL_METIN} siteHref="/tr"><main><h1>Teklifler</h1></main></ModuleShell>)
    const bag = container.querySelector('a[data-erp-vitrin]')
    expect(bag?.getAttribute('href')).toBe('/tr')
    expect(bag?.hasAttribute('target')).toBe(false)
    expect(bag?.hasAttribute('rel')).toBe(false)
    expect(bag?.textContent ?? '').not.toContain('\u2197')
  })

  it('belge sekmeleri liste olarak çizilir (kapat düğmesiyle tablist olmaz), açık olan aria-current; kaydedilmemiş nokta adlı simge; axe 0', async () => {
    const { container } = render(<ModuleShell moduller={MODULLER} secili="teklifler" metin={{ ...SHELL_METIN, 'pn.sekme-degisti': 'Kaydedilmemiş değişiklik' }} tekKutu={{ bos: [] }} belgeler={[{ id: 'b1', ad: 'TK-0141' }, { id: 'b2', ad: 'TK-0142', nokta: true }]} belgeSecili="b1" onBelgeKapat={() => {}}><main><h1>Teklifler</h1></main></ModuleShell>)
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.getByRole('list', { name: 'Açık belgeler' }).querySelectorAll('[role="listitem"]')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'TK-0141' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: /TK-0142/ }).getAttribute('aria-current')).toBeNull()
    expect(screen.getByRole('img', { name: 'Kaydedilmemiş değişiklik' }).textContent).toBe('')
    expect((await axe(container)).violations).toEqual([])
  })

  it('hesap ve tek kutu düğmelerinin erişilebilir adı görünen yazıyı içerir', () => {
    render(<ModuleShell moduller={MODULLER} secili="teklifler" metin={{ ...SHELL_METIN, 'cp.kutu': 'Ara ya da yaz', 'pn.hesap-menu': 'Hesap ve firma' }} tekKutu={{ bos: [] }} kullaniciHarf="RV" kullaniciAd="Örnek">{null}</ModuleShell>)
    expect(screen.getByRole('button', { name: 'RV · Örnek · Hesap ve firma' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ara ya da yaz' }).getAttribute('aria-keyshortcuts')).toBe('Control+K')
  })

  it('hesap çekmecesi satırları verilen sırayla çizer; ham ⟦…⟧ anahtar ve önizleme görünüş seçicisi yok; sözlükte olmayan satır adı yazılmaz', () => {
    const tikla = vi.fn()
    const satirlar = [{ id: 'a', ad: 'Ayarlar', href: '/ayar' }, { id: 'b', ad: 'Abonelik', onClick: tikla }, { id: 'c', ad: 'Çıkış yap', yakinda: true }]
    render(<ModuleShell yeniGorunum moduller={MODULLER} secili="teklifler" metin={SHELL_METIN} kullaniciHarf="RV" kullaniciAd="Örnek" hesap={{ baslik: 'Hesap', satirlar }}>{null}</ModuleShell>)
    fireEvent.click(screen.getByRole('button', { name: /RV/ }))
    const cekmece = screen.getByRole('dialog')
    expect([...cekmece.querySelectorAll('a')].map((a) => a.textContent?.replace('Yakında', ''))).toEqual(['Ayarlar', 'Abonelik', 'Çıkış yap'])
    expect(cekmece.textContent).not.toContain('\u27E6')
    expect(cekmece.querySelector('[data-hesap-onizleme]')).toBeNull()
    expect(cekmece.querySelectorAll('button[aria-pressed]')).toHaveLength(0)
    fireEvent.click(screen.getByText('Abonelik'))
    expect(tikla).toHaveBeenCalledTimes(1)
  })

  it('belge sekmeleri çizilir, kapatma çağırana gider; sekme yokken açık kayıt yok yazılır', () => {
    const kapat = vi.fn()
    const { container, rerender } = render(<ModuleShell moduller={MODULLER} secili="teklifler" metin={SHELL_METIN} tekKutu={{ bos: [] }} belgeler={[{ id: 'b1', ad: 'TK-0141' }, { id: 'b2', ad: 'TK-0142', nokta: true }]} belgeSecili="b1" onBelgeKapat={kapat}>{null}</ModuleShell>)
    expect(container.querySelectorAll('[data-erp-sekme]')).toHaveLength(2)
    fireEvent.click(container.querySelector('[data-vh-kapat]') as HTMLElement)
    expect(kapat).toHaveBeenCalledWith('b1')
    rerender(<ModuleShell moduller={MODULLER} secili="teklifler" metin={SHELL_METIN} tekKutu={{ bos: [] }} belgeler={[]}>{null}</ModuleShell>)
    expect(screen.getByText('Açık kayıt yok')).toBeTruthy()
  })

  it('Ctrl K tek kutuyu açar', () => {
    render(<ModuleShell moduller={MODULLER} secili="teklifler" metin={SHELL_METIN} tekKutu={{ bos: [{ ad: 'Örnekler', satirlar: [{ id: 'o1', ad: 'Yeni teklif' }] }] }}>{null}</ModuleShell>)
    expect(screen.queryByRole('dialog', { name: 'Tek kutu' })).toBeNull()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(screen.getByRole('dialog', { name: 'Tek kutu' })).toBeTruthy()
  })

  it('mobil kip çizilir; kısayol listesi tanımlı', () => {
    render(<ModuleShell mobil moduller={MODULLER} secili="teklifler" metin={SHELL_METIN}><main><h1>Mobil</h1></main></ModuleShell>)
    expect(screen.getByRole('heading', { level: 1, name: 'Mobil' })).toBeTruthy()
    expect(KISAYOLLAR.length).toBeGreaterThan(5)
    expect(KISAYOLLAR.every((k) => typeof k.ad === 'string')).toBe(true)
  })
})
