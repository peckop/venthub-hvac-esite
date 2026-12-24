import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useContext, useState, useSyncExternalStore } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { ListeBaglam, type ListeyeEklenecek } from '../ds/shell/KiyasBaglam'
import { QuotePanel, type QuotePanelUrun } from '../ds/shell/QuotePanel'
import { SiteShell as DsSiteShell } from '../ds/shell/SiteShell'
import { BANT_ANAHTARLARI, NASIL_ADIM_ANAHTARLARI } from './bant-menu'
import { bantAyariDilden } from './dilden-metin'
import { KabukListesiSaglayici, SiteShell, type KabukListesi } from './index'

/** Deneme vitrini "Teklif listesine ekle" bağlantısı (STS-40 ön parçası): kabuk listesi sağlayıcısı ve dolu panel. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const URUNLER: QuotePanelUrun[] = [
  { sku: 'A-1', ad: 'Fan A', kod: 'A-1', adet: 2 },
  { sku: 'B-2', ad: 'Fan B', adet: 3 },
]

interface Izler {
  ekle?: (u: ListeyeEklenecek) => void
  onGonder?: KabukListesi['onGonder']
  onTamamla?: KabukListesi['onTamamla']
  gonderimKapali?: boolean
}

function Tuketici() {
  const lb = useContext(ListeBaglam)
  return (
    <main id="icerik">
      <output>{lb ? `adet:${lb.adet('B-2')};yok:${lb.adet('Z')}` : 'baglam-yok'}</output>
      <button type="button" onClick={() => lb?.ekle?.({ sku: 'C-3', adlar: { tr: 'Fan C', en: null } })}>
        ekle-dene
      </button>
    </main>
  )
}

/** Gerçek depo gibi: adet, sil, geri koy ve temizle listeyi değiştirir. */
function Depolu({ dil, izler, satis = false }: { dil: 'tr' | 'en'; izler: Izler; satis?: boolean }) {
  const [urunler, setUrunler] = useState(URUNLER)
  const liste: KabukListesi = {
    urunler,
    ekle: (u) => izler.ekle?.(u),
    onAdet: (sku, adet) => setUrunler((l) => l.map((x) => (x.sku === sku ? { ...x, adet } : x))),
    onSil: (sku) => setUrunler((l) => l.filter((x) => x.sku !== sku)),
    onGeriKoy: (sku, adet) => setUrunler((l) => [...l, { sku, ad: sku, adet }]),
    onTemizle: () => setUrunler([]),
    onAc: () => {},
    onGonder: izler.onGonder,
    onTamamla: izler.onTamamla,
    ...(izler.gonderimKapali ? { gonderimKapali: true } : {}),
    iller: ['Ankara', 'İzmir'],
  }
  const bant = bantAyariDilden(dil)
  return (
    <KabukListesiSaglayici liste={liste}>
      <SiteShell bant={satis ? { ...bant, kip: 'satis' } : bant}>
        <Tuketici />
      </SiteShell>
    </KabukListesiSaglayici>
  )
}

/** Masaüstü başlığındaki "Teklif" sayaç düğmesi (alt çubuktaki ayrı ölçülür). */
const sayacDugmesi = () => {
  const dugme = document.querySelector<HTMLButtonElement>('[data-kabuk-baslik] button[data-vh-ucus-hedef="teklif"]')
  if (!dugme) throw new Error('header sayaç düğmesi yok')
  return dugme
}
const baglamYazisi = () => document.querySelector('main output')?.textContent
const panel = () => screen.getByRole('dialog')
const sizmaYok = () => expect(document.body.textContent + [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' ')).not.toContain('⟦')

describe('KabukListesiSaglayici', () => {
  it('sağlayıcı yoksa bugünkü davranış: bağlam yok, panel boş ve ana düğme yok', () => {
    render(
      <SiteShell bant={bantAyariDilden('tr')}>
        <Tuketici />
      </SiteShell>,
    )
    expect(baglamYazisi()).toBe('baglam-yok')
    expect(sayacDugmesi().textContent?.trim()).toBe('Teklif')
    fireEvent.click(sayacDugmesi())
    expect(within(panel()).getByText(sozluk('tr')['t.listeniz-bos-model-kartlarindaki-teklif-listesin'])).toBeTruthy()
    expect(within(panel()).queryByRole('button', { name: sozluk('tr')['t.talebi-tamamla'] })).toBeNull()
  })

  it('ListeBaglam adet ve ekle verir', () => {
    const ekle = vi.fn()
    render(<Depolu dil="tr" izler={{ ekle }} />)
    expect(screen.getByText('adet:3;yok:0')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'ekle-dene' }))
    expect(ekle).toHaveBeenCalledWith({ sku: 'C-3', adlar: { tr: 'Fan C', en: null } })
  })

  it('başlık ve alt çubuk sayacı adet toplamını gösterir', () => {
    render(<Depolu dil="tr" izler={{}} />)
    expect(sayacDugmesi().textContent?.trim()).toBe('Teklif5')
    expect(document.querySelector('button[data-vh-ucus-hedef="teklif"]')?.textContent).toContain('5')
  })

  it.each(['tr', 'en'] as const)('%s: dolu panelde liste, bilgi ve alındı adımları ⟦ üretmez', async (dil) => {
    const s = sozluk(dil)
    const onGonder = vi.fn(() => 'T-100')
    render(<Depolu dil={dil} izler={{ onGonder }} />)
    fireEvent.click(sayacDugmesi())
    const d = within(panel())
    expect(d.getByText('Fan A')).toBeTruthy()
    sizmaYok()
    fireEvent.click(d.getByRole('button', { name: s['ds.liste-tumunu-kaldir'] }))
    sizmaYok()
    fireEvent.click(d.getByRole('button', { name: s['t.vazgec'] }))
    fireEvent.click(d.getAllByRole('button', { name: new RegExp(`^${s['t.listeden-cikar']}: `) })[0]!)
    expect(d.getByRole('button', { name: s['ds.teklif-geri-al'] })).toBeTruthy()
    sizmaYok()

    fireEvent.click(d.getByRole('button', { name: s['t.talebi-tamamla'] }))
    sizmaYok()
    fireEvent.click(within(panel()).getByRole('button', { name: s['tf.gonder'] }))
    expect(within(panel()).getAllByRole('alert').length).toBeGreaterThan(0)
    sizmaYok()

    const yaz = (tur: string, v: string) => fireEvent.change(panel().querySelector(`input[autocomplete="${tur}"]`)!, { target: { value: v } })
    yaz('name', 'Deneme Kişi')
    yaz('email', 'bozuk')
    fireEvent.blur(panel().querySelector('input[autocomplete="email"]')!)
    sizmaYok()
    yaz('email', 'deneme@example.com')
    const sehir = panel().querySelector<HTMLInputElement>('select, input[list]')
    await act(async () => {})
    fireEvent.change(sehir ?? panel().querySelector('select')!, { target: { value: 'Ankara' } })
    fireEvent.click(panel().querySelector<HTMLInputElement>('input[type="checkbox"]')!)
    fireEvent.click(within(panel()).getByRole('button', { name: s['tf.gonder'] }))
    expect(onGonder).toHaveBeenCalledTimes(1)
    expect(within(panel()).getByText('T-100')).toBeTruthy()
    sizmaYok()
  })

  it.each(['tr', 'en'] as const)('%s: gönderim kapalıyken Gönder uyarı verir, talep gitmez, Alındı çizilmez, girilen bilgi kalır (STS-51, TL-45)', async (dil) => {
    const s = sozluk(dil)
    const onGonder = vi.fn(() => 'T-100')
    render(<Depolu dil={dil} izler={{ onGonder, gonderimKapali: true }} />)
    fireEvent.click(sayacDugmesi())
    fireEvent.click(within(panel()).getByRole('button', { name: s['t.talebi-tamamla'] }))
    const yaz = (tur: string, v: string) => fireEvent.change(panel().querySelector(`input[autocomplete="${tur}"]`)!, { target: { value: v } })
    yaz('name', 'Deneme Kişi')
    yaz('email', 'deneme@example.com')
    await act(async () => {})
    fireEvent.change(panel().querySelector('select, input[list]') ?? panel().querySelector('select')!, { target: { value: 'Ankara' } })
    fireEvent.click(panel().querySelector<HTMLInputElement>('input[type="checkbox"]')!)
    fireEvent.click(within(panel()).getByRole('button', { name: s['tf.gonder'] }))
    expect(onGonder).not.toHaveBeenCalled()
    expect(within(panel()).getByRole('alert').textContent).toContain(s['teklifIste.hata-kapali'])
    expect(within(panel()).queryByText('T-100')).toBeNull()
    expect(panel().querySelector<HTMLInputElement>('input[autocomplete="name"]')?.value).toBe('Deneme Kişi')
    expect(panel().querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true)
    sizmaYok()
  })

  it.each(['tr', 'en'] as const)('%s: "Nasıl çalışır" dolu listede kapalı kart olarak çizilir, adımları ve "1 iş günü" notu sözlükten gelir (STS-51, TL-32)', (dil) => {
    const s = sozluk(dil)
    render(<Depolu dil={dil} izler={{ onGonder: () => null }} />)
    fireEvent.click(sayacDugmesi())
    const dugme = within(panel()).getByRole('button', { name: s['t.nasil-calisir'] })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    expect(panel().querySelector('[data-qp-nasil]')).toBeNull()
    fireEvent.click(dugme)
    const kart = panel().querySelector('[data-qp-nasil]')
    expect(kart).toBeTruthy()
    for (const anahtar of [...NASIL_ADIM_ANAHTARLARI, 'ds.duyuru-teklif'] as const) expect(kart?.textContent).toContain(s[anahtar])
    for (const eski of ['ds.nasil-1-ne', 'ds.nasil-2-ne', 'ds.nasil-3-ne'] as const) expect(kart?.textContent).not.toContain(s[eski])
    sizmaYok()
  })

  it('onTamamla (STS-42, yedek yol): onGonder yokken "Talebi tamamla" görünür ve onTamamla\'yı çağırır; verilmezse çizilmez', () => {
    const onTamamla = vi.fn()
    const s = sozluk('tr')
    const { unmount } = render(<Depolu dil="tr" izler={{ onTamamla }} />)
    fireEvent.click(sayacDugmesi())
    fireEvent.click(within(panel()).getByRole('button', { name: s['t.talebi-tamamla'] }))
    expect(onTamamla).toHaveBeenCalledTimes(1)
    unmount()
    render(<Depolu dil="tr" izler={{}} />)
    fireEvent.click(sayacDugmesi())
    expect(within(panel()).queryByRole('button', { name: s['t.talebi-tamamla'] })).toBeNull()
  })

  it('satış kipi: ara toplam ve KDV notu sözlükten gelir', () => {
    render(<Depolu dil="tr" izler={{}} satis />)
    fireEvent.click(document.querySelector<HTMLButtonElement>('button[data-vh-ucus-hedef="teklif"]')!)
    expect(within(panel()).getByText(sozluk('tr')['ds.liste-ara-toplam'])).toBeTruthy()
    sizmaYok()
  })

  it('dolu panelin kaynak dosyalarındaki her sözlük anahtarı kabuk metnindedir', () => {
    const kok = path.resolve(process.cwd(), 'components/ds')
    const dosyalar = ['shell/QuotePanel.tsx', 'surface/Panel.tsx', 'data/QuantityStepper.tsx', 'data/bicim.ts', 'form/TextField.tsx']
    const anahtarlar = dosyalar.flatMap((d) => [...readFileSync(path.join(kok, d), 'utf8').matchAll(/(?:\b[MT]\(|metin\[|\?\s|:\s|,\s|\[)'((?:ds|t|tx|qp|qr|tf|pf|pnl)\.[a-zA-Z0-9_-]+)'/g)].map((m) => m[1]!))
    expect(anahtarlar.length).toBeGreaterThan(60)
    expect([...new Set(anahtarlar)].filter((a) => !BANT_ANAHTARLARI.includes(a))).toEqual([])
  })
})

/** Depo yalnız tarayıcıda okunur: sunucu ve ilk çizim boş liste, bağlandıktan sonra dolu. */
function SonradanDolan() {
  const bagli = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  const urunler = bagli ? URUNLER : []
  return (
    <KabukListesiSaglayici
      liste={{ urunler, ekle: () => {}, onAdet: () => {}, onSil: () => {}, onGeriKoy: () => {}, onTemizle: () => {}, onAc: () => {}, iller: ['Ankara'] }}
    >
      <SiteShell bant={bantAyariDilden('tr')}>
        <Tuketici />
      </SiteShell>
    </KabukListesiSaglayici>
  )
}

describe('KabukListesiSaglayici: sunucu çizimi ve hidrasyon', () => {
  it('uyuşmazlık yok; liste sonradan dolunca sayaç, bağlam ve panel güncellenir', async () => {
    const kap = document.createElement('div')
    kap.innerHTML = renderToString(<SonradanDolan />)
    document.body.appendChild(kap)
    expect(sayacDugmesi().textContent?.trim()).toBe('Teklif')
    const uyusmazlik: unknown[] = []
    const konsol = vi.spyOn(console, 'error')
    const kok = await act(async () => hydrateRoot(kap, <SonradanDolan />, { onRecoverableError: (e) => uyusmazlik.push(e) }))
    expect(uyusmazlik).toEqual([])
    expect(konsol).not.toHaveBeenCalled()
    expect(sayacDugmesi().textContent?.trim()).toBe('Teklif5')
    expect(screen.getByText('adet:3;yok:0')).toBeTruthy()
    fireEvent.click(sayacDugmesi())
    expect(within(panel()).getByText('Fan B')).toBeTruthy()
    act(() => kok.unmount())
    konsol.mockRestore()
  })
})

describe('QuotePanel ana düğmesi', () => {
  const METIN = Object.fromEntries(BANT_ANAHTARLARI.map((a) => [a, a]))
  const ana = () => screen.queryByRole('button', { name: 't.talebi-tamamla' })

  it('onGonder ve onTamamla yoksa çizilmez, biri varsa çizilir', () => {
    const { rerender } = render(<QuotePanel urunler={URUNLER} metin={METIN} />)
    expect(ana()).toBeNull()
    rerender(<QuotePanel urunler={URUNLER} metin={METIN} onTamamla={() => {}} />)
    expect(ana()).toBeTruthy()
    rerender(<QuotePanel urunler={URUNLER} metin={METIN} onGonder={() => null} />)
    expect(ana()).toBeTruthy()
  })
})

describe('DS SiteShell: liste.ekle', () => {
  it('ListeBaglam değerine aynen geçer', () => {
    const ekle = vi.fn()
    render(
      <DsSiteShell liste={{ urunler: URUNLER, onAdet: () => {}, ekle }} metin={bantAyariDilden('tr').metin}>
        <Tuketici />
      </DsSiteShell>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'ekle-dene' }))
    expect(ekle).toHaveBeenCalledTimes(1)
  })
})
