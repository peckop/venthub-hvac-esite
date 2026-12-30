import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useContext, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { KiyasBaglam } from '../ds/shell/KiyasBaglam'
import type { QuotePanelUrun } from '../ds/shell/QuotePanel'
import { BANT_ANAHTARLARI } from './bant-menu'
import { bantAyariDilden } from './dilden-metin'
import { KabukKiyasSaglayici, KabukListesiSaglayici, SiteShell, type KabukKiyasi, type KabukListesi } from './index'
import { KIYAS_PANELI_AC, type KiyasPaneliAcDetay } from './kiyas-saglayici'

/** Kabuğun iki alt tepsisi (prototip): kıyas tepsisi ve masaüstü ana sayfada liste tepsisi. */
const yol = vi.hoisted(() => ({ deger: '/tr' }))
vi.mock('next/navigation', () => ({ usePathname: () => yol.deger }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  yol.deger = '/tr'
})

const s = sozluk('tr')
const URUNLER: QuotePanelUrun[] = [
  { sku: 'A-1', ad: 'Fan A', adet: 2 },
  { sku: 'B-2', ad: 'Fan B', adet: 3 },
]
const KIYAS = [
  { sku: 'A-1', ad: 'Fan A', foto: '/a.png' },
  { sku: 'B-2', ad: 'Fan B' },
]

const kiyasTepsi = () => document.querySelector<HTMLElement>('[data-kiyas-tepsi]')
const listeTepsi = () => document.querySelector<HTMLElement>('[data-liste-tepsi]')
const pay = () => document.querySelector('[data-kiyas-pay]')

function telefon() {
  vi.stubGlobal('matchMedia', (sorgu: string) => ({
    matches: sorgu.includes('max-width'),
    media: sorgu,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

function Tuketici() {
  const kb = useContext(KiyasBaglam)
  return (
    <main id="icerik">
      <output>{kb ? `kiyas:${kb.skular.join(',')}` : 'kiyas-yok'}</output>
      <button type="button" onClick={() => kb?.cevir('C-3', { adlar: { tr: 'Fan C', en: null } })}>
        cevir-dene
      </button>
    </main>
  )
}

type Ek = Partial<Pick<KabukKiyasi, 'onKiyasla' | 'panelAdres' | 'cevir'>>

/** Gerçek depo gibi: kaldır ve temizle listeyi değiştirir. */
function Kiyasli({ ek = {}, ogeler: ilk = KIYAS }: { ek?: Ek; ogeler?: KabukKiyasi['ogeler'] }) {
  const [ogeler, setOgeler] = useState(ilk)
  const kiyas: KabukKiyasi = {
    ogeler,
    cevir: (sku) => setOgeler((l) => l.filter((x) => x.sku !== sku)),
    temizle: () => setOgeler([]),
    ...ek,
  }
  return (
    <KabukKiyasSaglayici kiyas={kiyas}>
      <SiteShell bant={bantAyariDilden('tr')}>
        <Tuketici />
      </SiteShell>
    </KabukKiyasSaglayici>
  )
}

function Listeli({ urunler = URUNLER, satis = false, kiyas = false }: { urunler?: QuotePanelUrun[]; satis?: boolean; kiyas?: boolean }) {
  const liste: KabukListesi = { urunler, ekle: () => {}, onAdet: () => {}, onSil: () => {}, onGeriKoy: () => {}, onTemizle: () => {}, onAc: () => {}, iller: ['Ankara'] }
  const bant = bantAyariDilden('tr')
  const govde = (
    <KabukListesiSaglayici liste={liste}>
      <SiteShell bant={satis ? { ...bant, kip: 'satis' } : bant}>
        <Tuketici />
      </SiteShell>
    </KabukListesiSaglayici>
  )
  return kiyas ? <KabukKiyasSaglayici kiyas={{ ogeler: KIYAS, cevir: () => {}, temizle: () => {} }}>{govde}</KabukKiyasSaglayici> : govde
}

describe('kabuk: kıyas tepsisi', () => {
  it('sağlayıcı yoksa bağlam, tepsi ve alt pay yok', () => {
    render(
      <SiteShell bant={bantAyariDilden('tr')}>
        <Tuketici />
      </SiteShell>,
    )
    expect(document.querySelector('main output')?.textContent).toBe('kiyas-yok')
    expect(kiyasTepsi()).toBeNull()
    expect(pay()).toBeNull()
  })

  it('boş depoda tepsi yok, bağlam var', () => {
    render(<Kiyasli ogeler={[]} />)
    expect(document.querySelector('main output')?.textContent).toBe('kiyas:')
    expect(kiyasTepsi()).toBeNull()
    expect(pay()).toBeNull()
  })

  it('bağlam sku listesini verir ve cevir ad/foto bilgisiyle depoya gider', () => {
    const cevir = vi.fn()
    render(<Kiyasli ek={{ cevir }} />)
    expect(document.querySelector('main output')?.textContent).toBe('kiyas:A-1,B-2')
    fireEvent.click(screen.getByRole('button', { name: 'cevir-dene' }))
    expect(cevir).toHaveBeenCalledWith('C-3', { adlar: { tr: 'Fan C', en: null } })
  })

  it('tepsi ad, sayı ve kaldırma düğmeleriyle çizilir; kaldır ve temizle depoya yansır', () => {
    render(<Kiyasli />)
    const t = within(kiyasTepsi()!)
    expect(kiyasTepsi()!.getAttribute('aria-label')).toBe(s['ds.kiyas-tepsi'])
    expect(t.getByText(s['ds.kiyas-n'].replace('{n}', '2'))).toBeTruthy()
    expect(pay()).toBeTruthy()
    fireEvent.click(t.getByRole('button', { name: s['ds.kiyas-kaldir'].replace('{a}', 'Fan A') }))
    expect(within(kiyasTepsi()!).queryByRole('button', { name: s['ds.kiyas-kaldir'].replace('{a}', 'Fan A') })).toBeNull()
    fireEvent.click(within(kiyasTepsi()!).getByRole('button', { name: s['ds.kiyas-tumunu'] }))
    expect(kiyasTepsi()).toBeNull()
    expect(pay()).toBeNull()
  })

  it('onKiyasla ve panelAdres olmadan da 2 modelde "Kıyasla" çizilir: panel kabuğun kendisindedir (URN-327)', () => {
    render(<Kiyasli />)
    expect(within(kiyasTepsi()!).getByRole('button', { name: s['ds.kaydir-kiyasla'] })).toBeTruthy()
  })

  it('URN-434: sayfa gövdesinin "kıyas paneli aç" olayını kabuk üstlenir ve paneli açar; adres değişmez', () => {
    render(<Kiyasli />)
    expect(screen.queryByRole('dialog')).toBeNull()
    const detay: KiyasPaneliAcDetay = { skular: ['A-1', 'B-2'], ustlenildi: false }
    act(() => {
      window.dispatchEvent(new CustomEvent<KiyasPaneliAcDetay>(KIYAS_PANELI_AC, { detail: detay }))
    })
    expect(detay.ustlenildi).toBe(true)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('URN-434: kendi kıyas yüzeyi olan kabuk (onKiyasla) olayda sku listesini alır, panel açılmaz', () => {
    const onKiyasla = vi.fn()
    render(<Kiyasli ek={{ onKiyasla }} />)
    const detay: KiyasPaneliAcDetay = { skular: ['A-1', 'B-2'], ustlenildi: false }
    act(() => {
      window.dispatchEvent(new CustomEvent<KiyasPaneliAcDetay>(KIYAS_PANELI_AC, { detail: detay }))
    })
    expect(detay.ustlenildi).toBe(true)
    expect(onKiyasla).toHaveBeenCalledWith(['A-1', 'B-2'])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('onKiyasla verilince 2 modelde ana düğme sku listesini verir', () => {
    const onKiyasla = vi.fn()
    render(<Kiyasli ek={{ onKiyasla }} />)
    fireEvent.click(within(kiyasTepsi()!).getByRole('button', { name: s['ds.kaydir-kiyasla'] }))
    expect(onKiyasla).toHaveBeenCalledWith(['A-1', 'B-2'])
  })

  it('tek modelde "Kıyasla" yok, "Model ekle" var (KP-6); masaüstünde sayı metni durur', () => {
    render(<Kiyasli ek={{ onKiyasla: vi.fn() }} ogeler={[KIYAS[0]!]} />)
    expect(within(kiyasTepsi()!).queryByRole('button', { name: s['ds.kaydir-kiyasla'] })).toBeNull()
    expect(within(kiyasTepsi()!).getByRole('button', { name: s['ds.kiyas-model-ekle'] })).toBeTruthy()
    expect(within(kiyasTepsi()!).getByText(s['ds.kiyas-n'].replace('{n}', '1'))).toBeTruthy()
  })

  it('tek modelde sayfada model bölümü varsa "Model ekle" çizilir ve bölüme kaydırır (MD-24)', () => {
    const bolum = document.createElement('section')
    bolum.id = 'k-modeller'
    document.body.appendChild(bolum)
    const git = vi.fn()
    window.addEventListener('vh-bolum-git', git)
    render(<Kiyasli ogeler={[KIYAS[0]!]} />)
    fireEvent.click(within(kiyasTepsi()!).getByRole('button', { name: s['ds.kiyas-model-ekle'] }))
    window.removeEventListener('vh-bolum-git', git)
    expect(git).toHaveBeenCalledTimes(1)
  })

  it('telefonda tek modelde sayı metni hiçbir durumda yazılmaz (KP-5)', () => {
    telefon()
    render(
      <KabukKiyasSaglayici kiyas={{ ogeler: [KIYAS[0]!], cevir: () => {}, temizle: () => {} }}>
        <SiteShell bant={bantAyariDilden('en')}>
          <Tuketici />
        </SiteShell>
      </KabukKiyasSaglayici>,
    )
    expect(within(kiyasTepsi()!).queryByText('1 model')).toBeNull()
    expect(within(kiyasTepsi()!).queryByText(/^1 model/)).toBeNull()
    expect(within(kiyasTepsi()!).getByRole('button', { name: sozluk('en')['ds.kiyas-model-ekle'] })).toBeTruthy()
  })

  it('telefonda tepsi sekme çubuğunun üstünde, kısa sayı etiketiyle', () => {
    telefon()
    render(<Kiyasli />)
    expect(kiyasTepsi()!.style.bottom).toContain('86px')
    expect(within(kiyasTepsi()!).getByText(s['ds.kiyas-n-kisa'].replace('{n}', '2'))).toBeTruthy()
  })
})

describe('kabuk: liste tepsisi', () => {
  it('masaüstü ana sayfada liste doluyken çizilir: adet toplamı ve Listeyi aç', () => {
    render(<Listeli />)
    const t = listeTepsi()!
    expect(t.getAttribute('aria-label')).toBe(s['t.teklif-listeniz'])
    expect(within(t).getByText(s['ds.liste-devam-alt'].replace('{n}', '5'))).toBeTruthy()
    fireEvent.click(within(t).getByRole('button', { name: s['ds.liste-ac'] }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(listeTepsi()).toBeNull()
  })

  it('✕ tepsiyi kapatır', () => {
    render(<Listeli />)
    fireEvent.click(within(listeTepsi()!).getByRole('button', { name: s['t.kapat'] }))
    expect(listeTepsi()).toBeNull()
  })

  it('satış kipinde sepet metinleri', () => {
    render(<Listeli satis />)
    const t = listeTepsi()!
    expect(t.getAttribute('aria-label')).toBe(s['t.sepetiniz'])
    expect(within(t).getByRole('button', { name: s['t.sepete-git-2'] })).toBeTruthy()
  })

  it('kıyas tepsisi açıkken onun üstünde durur', () => {
    render(<Listeli kiyas />)
    expect(listeTepsi()!.style.bottom).toContain('--kontrol-56')
  })

  it.each([
    ['liste boş', () => render(<Listeli urunler={[]} />)],
    ['ana sayfa değil', () => ((yol.deger = '/tr/urunler'), render(<Listeli />))],
    ['telefon', () => (telefon(), render(<Listeli />))],
    [
      'sağlayıcı yok',
      () =>
        render(
          <SiteShell bant={bantAyariDilden('tr')}>
            <Tuketici />
          </SiteShell>,
        ),
    ],
  ])('çizilmez: %s', (_ad, ciz) => {
    ciz()
    expect(listeTepsi()).toBeNull()
  })
})

describe('kabuk: tepsi sözlüğü', () => {
  it('tepsi dosyalarındaki her anahtar kabuk metnindedir', () => {
    const kok = path.resolve(process.cwd(), 'components')
    const dosyalar = ['ds/shell/KiyasTepsisi.tsx', 'ds/shell/ListeTepsisi.tsx', 'kabuk/bant-tepsiler.tsx']
    const anahtarlar = dosyalar.flatMap((d) => [...readFileSync(path.join(kok, d), 'utf8').matchAll(/'((?:ds|t)\.[a-zA-Z0-9_-]+)'/g)].map((m) => m[1]!))
    expect(anahtarlar.length).toBeGreaterThan(8)
    expect([...new Set(anahtarlar)].filter((a) => !BANT_ANAHTARLARI.includes(a))).toEqual([])
  })
})
