import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useContext } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ListeBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bantAyariDilden } from '@/components/kabuk/dilden-metin'
import { SiteShell } from '@/components/kabuk'
import { sozluk } from '@/i18n'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'

/**
 * URN-353 (TSR-198 teklif listesi): paneli GERÇEK depo (`localStorage`) ve gerçek kabuk bağlamasıyla uçtan uca sürer.
 * Her satır, panelin kullanıcıya gösterdiği düğmeden başlar; sahte depo yoktur.
 */
const ADRES = {
  tr: { karsilastir: '/tr/karsilastir', teklifIste: '/tr/teklif-iste' },
  en: { karsilastir: '/en/compare', teklifIste: '/en/request-quote' },
} as const

function Sayfa() {
  const lb = useContext(ListeBaglam)
  return (
    <main id="icerik">
      <button type="button" onClick={() => lb?.ekle?.({ sku: 'VRT-1', adlar: { tr: 'Kanal Fanı', en: 'Duct Fan' }, adresler: { tr: '/tr/urun/fan', en: '/en/product/fan' } })}>
        ekle-1
      </button>
      <button type="button" onClick={() => lb?.ekle?.({ sku: 'VRT-2', adlar: { tr: 'Çatı Fanı', en: 'Roof Fan' } })}>
        ekle-2
      </button>
    </main>
  )
}

function Kurulum({ dil, gitAction }: { dil: 'tr' | 'en'; gitAction?: (adres: string) => void }) {
  return (
    <TeklifKabugu dil={dil} adresler={ADRES[dil]} {...(gitAction ? { gitAction } : {})}>
      <SiteShell bant={bantAyariDilden(dil)}>
        <Sayfa />
      </SiteShell>
    </TeklifKabugu>
  )
}

const sayacDugmesi = () => {
  const dugme = document.querySelector<HTMLButtonElement>('[data-kabuk-baslik] button[data-vh-ucus-hedef="teklif"]')
  if (!dugme) throw new Error('header sayaç düğmesi yok')
  return dugme
}
const panel = () => screen.getByRole('dialog')
const depo = (anahtar: string): unknown => JSON.parse(window.localStorage.getItem(anahtar) ?? 'null')
const skular = (anahtar: string): string[] => ((depo(anahtar) as { sku: string }[] | null) ?? []).map((k) => k.sku)

beforeEach(() => window.localStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

/** Sayfadan ürün ekler, paneli açar. */
function panelAc(dil: 'tr' | 'en', ikisi = true, gitAction?: (adres: string) => void) {
  render(<Kurulum dil={dil} {...(gitAction ? { gitAction } : {})} />)
  fireEvent.click(screen.getByRole('button', { name: 'ekle-1' }))
  if (ikisi) fireEvent.click(screen.getByRole('button', { name: 'ekle-2' }))
  fireEvent.click(sayacDugmesi())
  return within(panel())
}

describe.each(['tr', 'en'] as const)('teklif paneli bağlaması (%s)', (dil) => {
  const s = sozluk(dil)
  const ad1 = dil === 'tr' ? 'Kanal Fanı' : 'Duct Fan'

  it('TL-21: "Tümünü kaldır" onay sorar; "Boşalt" listeyi boşaltır, "Geri al" aynı satırları geri koyar', () => {
    const p = panelAc(dil)
    fireEvent.click(p.getByRole('button', { name: s['ds.liste-tumunu-kaldir'] }))
    expect(p.getByText(s['ds.liste-bosalt-soru'])).toBeTruthy()
    fireEvent.click(p.getByRole('button', { name: s['ds.liste-bosalt'] }))
    expect(skular('vh-liste')).toEqual([])
    expect(p.getByText(s['ds.liste-bosaltildi'])).toBeTruthy()
    fireEvent.click(p.getByRole('button', { name: s['ds.teklif-geri-al'] }))
    expect(skular('vh-liste').sort()).toEqual(['VRT-1', 'VRT-2'])
  })

  it('TL-21: "Sakla ve boşalt" tüm satırları saklananlara taşır; "Geri al" hepsini listeye döndürür, saklananlar boşalır', () => {
    const p = panelAc(dil)
    fireEvent.click(p.getByRole('button', { name: s['ds.liste-tumunu-kaldir'] }))
    fireEvent.click(p.getByRole('button', { name: s['ds.liste-sakla-bosalt'] }))
    expect(skular('vh-liste')).toEqual([])
    expect(skular('vh-sakla').sort()).toEqual(['VRT-1', 'VRT-2'])
    expect(p.getByText(s['ds.liste-hepsi-saklandi'])).toBeTruthy()
    fireEvent.click(p.getByRole('button', { name: s['ds.teklif-geri-al'] }))
    expect(skular('vh-liste').sort()).toEqual(['VRT-1', 'VRT-2'])
    expect(skular('vh-sakla')).toEqual([])
  })

  it('TL-21: Vazgeç onayı kapatır, liste dokunulmaz', () => {
    const p = panelAc(dil)
    fireEvent.click(p.getByRole('button', { name: s['ds.liste-tumunu-kaldir'] }))
    fireEvent.click(p.getByRole('button', { name: s['t.vazgec'] }))
    expect(p.queryByText(s['ds.liste-bosalt-soru'])).toBeNull()
    expect(skular('vh-liste').sort()).toEqual(['VRT-1', 'VRT-2'])
  })

  it('TL-26/30: "Sonraya sakla" satırı saklananlara alır, "Geri al" döndürür; saklanan satır "Saklananlardan sil" ile silinir', () => {
    const p = panelAc(dil)
    fireEvent.click(p.getAllByRole('button', { name: s['ds.liste-sonraya-sakla'] })[0]!)
    expect(skular('vh-liste')).toEqual(['VRT-2'])
    expect(skular('vh-sakla')).toEqual(['VRT-1'])
    fireEvent.click(p.getByRole('button', { name: s['ds.teklif-geri-al'] }))
    expect(skular('vh-liste').sort()).toEqual(['VRT-1', 'VRT-2'])
    expect(skular('vh-sakla')).toEqual([])
    fireEvent.click(p.getAllByRole('button', { name: s['ds.liste-sonraya-sakla'] })[0]!)
    fireEvent.click(p.getByRole('button', { name: s['ds.liste-saklananlar'].replace('{n}', '1') }))
    fireEvent.click(p.getByRole('button', { name: new RegExp(`^${s['ds.liste-saklanandan-sil']}: `) }))
    expect(skular('vh-sakla')).toEqual([])
    // Geri alınan satır listenin sonuna döndüğü için ilk "Sonraya sakla" VRT-2'yi aldı: kalan VRT-1'dir.
    expect(skular('vh-liste')).toEqual(['VRT-1'])
  })

  it('TL-22: ürün adı o dilin ürün sayfasına gider; adresi olmayan satırda adres uydurulmaz', () => {
    const git = vi.fn()
    const p = panelAc(dil, true, git)
    fireEvent.click(p.getByRole('button', { name: ad1 }))
    expect(git).toHaveBeenCalledExactlyOnceWith(dil === 'tr' ? '/tr/urun/fan' : '/en/product/fan')
    fireEvent.click(p.getByRole('button', { name: dil === 'tr' ? 'Çatı Fanı' : 'Roof Fan' }))
    expect(git).toHaveBeenCalledTimes(1)
  })

  it('TL-18/19: Genel liste çipi seçili gelir; "+ Yeni proje" ad ister, Enter ekler ve projeyi açar (kendi boş listesi), "Genel liste" geri getirir', () => {
    const p = panelAc(dil)
    expect(p.getByRole('button', { name: s['ds.proje-genel'] }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(p.getByRole('button', { name: `+ ${s['ds.proje-yeni']}` }))
    const giris = p.getByRole('textbox', { name: s['ds.proje-adi'] })
    fireEvent.change(giris, { target: { value: '  Okul  ' } })
    fireEvent.keyDown(giris, { key: 'Enter' })
    expect(p.getByRole('button', { name: 'Okul' }).getAttribute('aria-pressed')).toBe('true')
    expect(p.getByRole('button', { name: s['ds.proje-genel'] }).getAttribute('aria-pressed')).toBe('false')
    expect(p.queryByText(ad1)).toBeNull()
    expect(skular('vh-liste').sort()).toEqual(['VRT-1', 'VRT-2'])
    fireEvent.click(p.getByRole('button', { name: s['ds.proje-genel'] }))
    expect(p.getByText(ad1)).toBeTruthy()
  })

  it('TL-18/19: boş proje adı eklenmez (Enter ve "Ekle")', () => {
    const p = panelAc(dil)
    fireEvent.click(p.getByRole('button', { name: `+ ${s['ds.proje-yeni']}` }))
    const giris = p.getByRole('textbox', { name: s['ds.proje-adi'] })
    fireEvent.change(giris, { target: { value: '   ' } })
    fireEvent.keyDown(giris, { key: 'Enter' })
    fireEvent.click(p.getByRole('button', { name: s['ds.proje-ekle'] }))
    expect(depo('vh-projeler')).toBeNull()
    expect(p.getByRole('button', { name: s['ds.proje-genel'] }).getAttribute('aria-pressed')).toBe('true')
  })

  it('kayma yok: ürünü kaldırıp başka projeye geçince "Geri al" ürünü SİLİNDİĞİ listeye döndürür, açık projenin listesine değil', () => {
    const p = panelAc(dil)
    fireEvent.click(p.getAllByRole('button', { name: new RegExp(`^${s['t.listeden-cikar']}: ${ad1}`) })[0]!)
    expect(skular('vh-liste')).toEqual(['VRT-2'])
    fireEvent.click(p.getByRole('button', { name: `+ ${s['ds.proje-yeni']}` }))
    const giris = p.getByRole('textbox', { name: s['ds.proje-adi'] })
    fireEvent.change(giris, { target: { value: 'Okul' } })
    fireEvent.keyDown(giris, { key: 'Enter' })
    const proje = (depo('vh-projeler') as { id: string }[])[0]!.id
    fireEvent.click(p.getByRole('button', { name: s['ds.teklif-geri-al'] }))
    expect(skular('vh-liste').sort()).toEqual(['VRT-1', 'VRT-2'])
    expect(skular(`vh-liste:${proje}`)).toEqual([])
  })

  it('TL-20: "Listeyi paylaş" adresi panoya kopyalar ve "bağlantı kopyalandı" der', async () => {
    const yaz = vi.fn(async () => {})
    vi.stubGlobal('navigator', { clipboard: { writeText: yaz } })
    const p = panelAc(dil)
    await act(async () => {
      fireEvent.click(p.getByRole('button', { name: s['ds.liste-paylas'] }))
    })
    expect(yaz).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}${ADRES[dil].teklifIste}?liste=VRT-1:1,VRT-2:1`)
    expect(p.getByRole('button', { name: s['ds.liste-baglanti-kopyalandi'] })).toBeTruthy()
  })

  it('TL-20: pano ve paylaşım menüsü yoksa hata atmaz, geri bildirim çıkmaz', async () => {
    vi.stubGlobal('navigator', {})
    const p = panelAc(dil)
    await act(async () => {
      fireEvent.click(p.getByRole('button', { name: s['ds.liste-paylas'] }))
    })
    expect(p.queryByRole('button', { name: s['ds.liste-baglanti-kopyalandi'] })).toBeNull()
    expect(p.getByRole('button', { name: s['ds.liste-paylas'] })).toBeTruthy()
  })

  it('TL-2/14: Teklif düğmesi paneli açar; ✕ kapatır', () => {
    const p = panelAc(dil)
    expect(p.getByText(s['t.teklif-listeniz'])).toBeTruthy()
    fireEvent.click(p.getByRole('button', { name: s['t.kapat'] }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('axe: dolu panel (proje çipleri, paylaş, tümünü kaldır, saklananlar) erişilebilirlik ihlali vermez', async () => {
    const p = panelAc(dil)
    fireEvent.click(p.getAllByRole('button', { name: s['ds.liste-sonraya-sakla'] })[0]!)
    fireEvent.click(p.getByRole('button', { name: s['ds.liste-saklananlar'].replace('{n}', '1') }))
    expect(p.getByRole('button', { name: s['ds.liste-paylas'] })).toBeTruthy()
    expect((await axe(panel())).violations).toEqual([])
  })
})
