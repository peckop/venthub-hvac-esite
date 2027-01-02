import { act, cleanup, render, screen } from '@testing-library/react'
import { useContext, type ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ListeBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukKiyasBaglam } from '@/components/kabuk/kiyas-saglayici'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'
import type { UzerineSonuc } from '@/lib/teklif/liste-deposu'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'

const yonlendir = vi.fn()

/** Sayfa adreslerini sunucu çözer; testte iki dilin gerçek adresleri sabit verilir. */
const ADRES = {
  tr: { karsilastir: '/tr/karsilastir', teklifIste: '/tr/teklif-iste' },
  en: { karsilastir: '/en/compare', teklifIste: '/en/request-quote' },
} as const
function Kabuk(props: Omit<ComponentProps<typeof TeklifKabugu>, 'adresler'>) {
  return <TeklifKabugu adresler={ADRES[props.dil]} {...props} />
}

function Gozlem() {
  const kart = useContext(ListeBaglam)
  const kabuk = useContext(KabukListeBaglam)
  return (
    <>
      <button
        type="button"
        onClick={() => kart?.ekle?.({ sku: 'VRT-1', adlar: { tr: 'Kanal Fanı', en: 'Duct Fan' }, ...({ adresler: { tr: '/urun/fan', en: '//kotu.example' } }) })}
      >
        ekle
      </button>
      <button type="button" onClick={() => kabuk?.onAc('VRT-1')}>
        ac
      </button>
      <button type="button" onClick={() => kabuk?.onSakla?.('VRT-1')}>
        sakla
      </button>
      <button type="button" onClick={() => kabuk?.onSaklaGeri?.('VRT-1')}>
        geri
      </button>
      <output>{kabuk?.urunler.map((u) => `${u.ad}:${u.adet}`).join(',') ?? ''}</output>
      <p data-testid="saklanan">{kabuk?.saklananlar?.map((u) => `${u.ad}:${u.adet}`).join(',') ?? ''}</p>
      <button type="button" onClick={() => kabuk?.onProjeEkle?.('Okul')}>
        proje-ekle
      </button>
      <button type="button" onClick={() => kabuk?.onProjeSec?.('')}>
        proje-genel
      </button>
      <p data-testid="projeler">{(kabuk?.projeler ?? []).map((p) => p.ad).join(',')}|{kabuk?.aktifProje === '' ? 'genel' : 'proje'}</p>
      <p data-testid="iller">{kabuk?.iller.length ?? 0}</p>
      <p data-testid="kapali">{String(kabuk?.gonderimKapali)}</p>
    </>
  )
}

const cizilen = () => screen.getByRole('status').textContent

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

describe('TeklifKabugu', () => {
  it('ilk çizim boştur; depo bağlandıktan sonra okunur, başka sekmenin yazımı da yansır, kapanınca dinleme biter', () => {
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'A', adet: 3, ad_tr: 'Fan', ad_en: 'Fan' }]))
    const ilkCizim: string[] = []
    function Ilk() {
      ilkCizim.push(useContext(KabukListeBaglam)?.urunler.length.toString() ?? '-')
      return null
    }
    const kurulu = render(
      <Kabuk dil="tr">
        <Ilk />
        <Gozlem />
      </Kabuk>,
    )
    expect(ilkCizim[0]).toBe('0')
    expect(cizilen()).toBe('Fan:3')
    act(() => {
      window.localStorage.setItem('vh-liste', '[]')
      window.dispatchEvent(new StorageEvent('storage', { key: 'vh-liste' }))
    })
    expect(cizilen()).toBe('')
    kurulu.unmount()
    window.localStorage.setItem('vh-liste', '[]')
    expect(() => window.dispatchEvent(new StorageEvent('storage', { key: 'vh-liste' }))).not.toThrow()
  })

  it('karşılaştırma: karttan seçilen model tepsiye düşer, dile göre adlanır, yenilemede kalır, temizlenir; "Kıyasla" adresi dile göre karşılaştır sayfasıdır (sayfa yoksa 404 kabul)', () => {
    function Kiyas() {
      const kiyas = useContext(KabukKiyasBaglam)
      return (
        <>
          <button type="button" onClick={() => kiyas?.cevir('VRT-1', { adlar: { tr: 'Kanal Fanı', en: 'Duct Fan' }, foto: '/f.webp' })}>
            sec
          </button>
          <button type="button" onClick={() => kiyas?.temizle()}>
            bosalt
          </button>
          <output aria-label="kiyas">{kiyas?.ogeler.map((o) => `${o.ad}|${o.foto ?? ''}`).join(',') ?? ''}</output>
          <output aria-label="bag">{kiyas?.panelAdres ? kiyas.panelAdres(['A B', 'C']) : 'yok'}</output>
        </>
      )
    }
    const goster = () => screen.getByLabelText('kiyas').textContent
    const ilk = render(
      <Kabuk dil="tr">
        <Kiyas />
      </Kabuk>,
    )
    act(() => screen.getByRole('button', { name: 'sec' }).click())
    expect(goster()).toBe('Kanal Fanı|/f.webp')
    expect(screen.getByLabelText('bag').textContent).toBe('/tr/karsilastir?m=A%20B,C')
    ilk.unmount()
    render(
      <Kabuk dil="en">
        <Kiyas />
      </Kabuk>,
    )
    expect(goster()).toBe('Duct Fan|/f.webp')
    expect(screen.getByLabelText('bag').textContent).toBe('/en/compare?m=A%20B,C')
    act(() => screen.getByRole('button', { name: 'sec' }).click())
    expect(goster()).toBe('')
    act(() => screen.getByRole('button', { name: 'sec' }).click())
    act(() => screen.getByRole('button', { name: 'bosalt' }).click())
    expect(goster()).toBe('')
  })

  it('karttan eklenen ürün kabuğun listesine düşer ve yeniden kurulunca kalır', () => {
    const ilk = render(
      <Kabuk dil="tr">
        <Gozlem />
      </Kabuk>,
    )
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    expect(cizilen()).toBe('Kanal Fanı:2')
    ilk.unmount()
    render(
      <Kabuk dil="en" gitAction={yonlendir}>
        <Gozlem />
      </Kabuk>,
    )
    expect(cizilen()).toBe('Duct Fan:2')
    /* Dış adres saklanmaz; o dilde site içi yol yoksa diğer dilinki açılır. */
    act(() => screen.getByRole('button', { name: 'ac' }).click())
    expect(yonlendir).toHaveBeenCalledExactlyOnceWith('/urun/fan')
  })

  it('urunAdresi (STS-103): listedeki kodun adresini verir (onAc ile aynı), bilinmeyen kod için undefined', () => {
    function Adres() {
      const kabuk = useContext(KabukListeBaglam)
      return <output data-testid="adres">{`${kabuk?.urunAdresi?.('VRT-1')}|${kabuk?.urunAdresi?.('YOK-1')}`}</output>
    }
    render(
      <Kabuk dil="tr" gitAction={yonlendir}>
        <Adres />
        <Gozlem />
      </Kabuk>,
    )
    expect(screen.getByTestId('adres').textContent).toBe('undefined|undefined')
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    const [adres, yok] = (screen.getByTestId('adres').textContent ?? '').split('|')
    expect(adres).toMatch(/^\//)
    expect(yok).toBe('undefined')
    yonlendir.mockClear()
    act(() => screen.getByRole('button', { name: 'ac' }).click())
    expect(yonlendir).toHaveBeenCalledExactlyOnceWith(adres)
  })

  it('Listeyi paylaş: menü yoksa adresi panoya kopyalar; adres yalnız kod ve adet taşır; boş listede kopyalamaz (TL-20)', async () => {
    const yaz = vi.fn(async () => {})
    vi.stubGlobal('navigator', { clipboard: { writeText: yaz } })
    let sonuc: unknown = 'yok'
    function Paylas() {
      const kabuk = useContext(KabukListeBaglam)
      return (
        <button type="button" onClick={() => void kabuk?.onPaylas?.().then((s) => (sonuc = s))}>
          paylas
        </button>
      )
    }
    render(
      <Kabuk dil="tr">
        <Gozlem />
        <Paylas />
      </Kabuk>,
    )
    await act(async () => screen.getByRole('button', { name: 'paylas' }).click())
    expect(sonuc).toBeNull()
    expect(yaz).not.toHaveBeenCalled()
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    await act(async () => screen.getByRole('button', { name: 'paylas' }).click())
    expect(sonuc).toBe('kopyalandi')
    expect(yaz).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}/tr/teklif-iste?liste=VRT-1:2`)
    vi.unstubAllGlobals()
  })

  it('sonraya saklanan satır saklananlara geçer, yeniden kurulunca kalır, "Listeye al" geri getirir; şehir listesi 81 ildir', () => {
    const ilk = render(
      <Kabuk dil="tr">
        <Gozlem />
      </Kabuk>,
    )
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    act(() => screen.getByRole('button', { name: 'sakla' }).click())
    expect(cizilen()).toBe('')
    expect(screen.getByTestId('saklanan').textContent).toBe('Kanal Fanı:2')
    expect(screen.getByTestId('iller').textContent).toBe('81')
    /* Gönderim kapalıyken panel Gönder'de uyarı verir (lib/teklif/gonderim.ts). */
    expect(screen.getByTestId('kapali').textContent).toBe('true')
    ilk.unmount()
    render(
      <Kabuk dil="en">
        <Gozlem />
      </Kabuk>,
    )
    expect(screen.getByTestId('saklanan').textContent).toBe('Duct Fan:2')
    act(() => screen.getByRole('button', { name: 'geri' }).click())
    expect(cizilen()).toBe('Duct Fan:2')
    expect(screen.getByTestId('saklanan').textContent).toBe('')
  })

  it('proje klasörleri (TL-18/19): yeni proje kabuk listesinde açılır, kendi listesi vardır; Genel liste geri getirir', () => {
    render(<Kabuk dil="tr"><Gozlem /></Kabuk>)
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    expect(cizilen()).toBe('Kanal Fanı:1')
    expect(screen.getByTestId('projeler').textContent).toBe('|genel')
    act(() => screen.getByRole('button', { name: 'proje-ekle' }).click())
    expect(screen.getByTestId('projeler').textContent).toBe('Okul|proje')
    expect(cizilen()).toBe('')
    act(() => screen.getByRole('button', { name: 'proje-genel' }).click())
    expect(screen.getByTestId('projeler').textContent).toBe('Okul|genel')
    expect(cizilen()).toBe('Kanal Fanı:1')
  })

  it('uzerineYaz (STS-168, otopark): depoya bağlı; iki ürün TEK yazımla, adet toplanmaz üzerine yazılır; 999 aşımında liste aynı kalır; kart yolu (ekle) toplamaya devam eder', () => {
    const donusler: UzerineSonuc[] = []
    function Tut() {
      const kabuk = useContext(KabukListeBaglam)
      const yaz = (ogeler: { sku: string; adet: number }[]) =>
        donusler.push(kabuk?.uzerineYaz?.(ogeler.map((o) => ({ ...o, adlar: { tr: null, en: null } }))) ?? { tamam: false, hata: 'depo-kapali' })
      return (
        <>
          <button type="button" onClick={() => yaz([{ sku: 'VRT-1', adet: 5 }, { sku: 'EGZ-1', adet: 2 }])}>uzerine-yaz</button>
          <button type="button" onClick={() => yaz([{ sku: 'VRT-1', adet: 9 }, { sku: 'EGZ-1', adet: 1000 }])}>asim</button>
        </>
      )
    }
    render(<Kabuk dil="tr"><Tut /><Gozlem /></Kabuk>)
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    expect(cizilen()).toBe('Kanal Fanı:2')
    const yaz = vi.spyOn(Storage.prototype, 'setItem')
    act(() => screen.getByRole('button', { name: 'uzerine-yaz' }).click())
    expect(donusler[0]).toEqual({ tamam: true, satirlar: [{ sku: 'VRT-1', sonuc: 'guncellendi', adet: 5 }, { sku: 'EGZ-1', sonuc: 'eklendi', adet: 2 }] })
    expect(yaz).toHaveBeenCalledTimes(1)
    yaz.mockClear()
    expect(cizilen()).toBe('Kanal Fanı:5,EGZ-1:2')
    act(() => screen.getByRole('button', { name: 'asim' }).click())
    expect(donusler[1]).toEqual({ tamam: false, hata: 'adet-siniri', sku: 'EGZ-1' })
    expect(yaz).not.toHaveBeenCalled()
    yaz.mockRestore()
    expect(cizilen()).toBe('Kanal Fanı:5,EGZ-1:2')
    act(() => screen.getByRole('button', { name: 'ekle' }).click())
    expect(cizilen()).toBe('Kanal Fanı:6,EGZ-1:2')
  })
})
