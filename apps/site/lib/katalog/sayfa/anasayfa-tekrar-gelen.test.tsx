import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MahalSecici, type MahalSeciciProps } from '@/app/[lang]/(vitrin)/_bilesen/mahal-secici'
import { secimYaz } from '@/components/kabuk/cerez-kayit'
import { urunKartiMetniDilden } from './anasayfa-metin'
import type { UrunKartiVerisi } from './anasayfa'
import type { UrunSeridiVerisi } from './anasayfa-yukle'
import { SON_GEZILENLER, type SonGezilenUrun } from './son-gezilen'

/**
 * URN-262 AN-4/5, AN-38/39/81, AN-46/48: tekrar gelen ziyaretçi. Sunucu çıktısı HER ZAMAN ilk gelen hâlidir; kayıt tarayıcıdadır (teklif listesi
 * `vh-liste` ya da `vh-son-gez`). Karar sayfa açılışında bir kez verilir; "Son baktıklarınız" şeridi canlıdır. Gerçek tarayıcı deposu (jsdom) kullanılır;
 * sahte olan yalnız şerit verisidir (sunucu yükleyicisi `anasayfa-yukle.test.ts`'te sınanır).
 */

const kart = (sku: string): UrunKartiVerisi => ({
  urun: { sku, ad: `Ürün ${sku}`, adlar: { tr: `Ürün ${sku}`, en: `Product ${sku}` }, adresler: { tr: `/tr/urunler/u-p-${sku.toLowerCase()}`, en: `/en/products/p-p-${sku.toLowerCase()}` } },
  href: `/tr/urunler/u-p-${sku.toLowerCase()}`,
})
const serit = (kod: string, ad: string): UrunSeridiVerisi => ({
  id: `as-g-${kod}`,
  kod,
  ad,
  href: `/tr/urunler/${kod}`,
  kartlar: [kart(`${kod}-1`), kart(`${kod}-2`), kart(`${kod}-3`)],
})
const SERITLER = [serit('ticari-fan', 'Ticari fanlar'), serit('konut', 'Konut ürünleri'), serit('igk', 'Isı geri kazanım')]
const SERI_GRUBU = { lineo: 'ticari-fan', punto: 'konut', phantom: 'igk' }

function ozellik(ek: Partial<MahalSeciciProps> = {}): MahalSeciciProps {
  return {
    veri: null,
    metin: {
      etiket: 'Mekân', genel: 'Genel', mekanlar: 'Mekânlar:', sik: 'Sık aranan:', atla: 'Bu sayfadaki bölümler:', tumCozum: '{ad} için tüm çözümler →',
      tumu: 'Tümü →', tumuAriaSablonu: 'Tümü: {hedef}', baslik: 'Kimlik başlığı', alt: undefined,
      agac: 'Tüm ürün ağacı →', sonBaktiklariniz: 'Son baktıklarınız', sonAlt: 'Bu cihazda saklanır.', temizle: 'Temizle',
    },
    kartMetni: urunKartiMetniDilden('tr'),
    oklar: { onceki: 'Önceki', sonraki: 'Sonraki' },
    yerel: 'tr-TR',
    dil: 'tr',
    genel: SERITLER,
    sonSeritKartli: true,
    agacHref: '/tr/urunler',
    seriGrubu: SERI_GRUBU,
    nasil: null,
    markalar: null,
    ...ek,
  }
}

const SON = (sku: string, seriSlug: string): SonGezilenUrun => ({
  sku,
  adlar: { tr: `Son ${sku}`, en: `Last ${sku}` },
  adresler: { tr: `/tr/urunler/s-p-${sku.toLowerCase()}`, en: `/en/products/s-p-${sku.toLowerCase()}` },
  seriSlug,
  marka: 'Vortice',
})

// URN-422: ad sonu bölünmez boşlukla bağlanır (U+00A0); görünen metin boşluk türü dışında aynı, karşılaştırma düz boşlukla.
const duz = (s: string | null | undefined) => (s ?? '').replace(/\u00a0/g, ' ')
const baglanti = (ad: string | RegExp) => screen.queryAllByRole('link', { name: (n) => (typeof ad === 'string' ? duz(n) === ad : ad.test(duz(n))) })
const bolumTurleri = () => [...document.querySelectorAll('section[data-as]')].map((s) => s.getAttribute('data-as'))
const serilerinSirasi = () => [...document.querySelectorAll('[data-serit]')].map((s) => s.id)

beforeEach(() => {
  window.localStorage.clear()
  secimYaz({ islevsel: true }) // ALT-488: "Son baktıklarınız" İşlevsel çerez grubundandır; bu dosya İşlevsel açıkken koşar
  window.history.replaceState(null, '', '/tr')
})
afterEach(() => {
  cleanup()
})

describe('ilk gelen ziyaretçi (kayıt yok)', () => {
  it('şerit sırası ticari, konut, igk; "Tüm ürün ağacı →" yalnız SON şeritte; "Son baktıklarınız" yok', () => {
    render(<MahalSecici {...ozellik()} />)
    expect(serilerinSirasi()).toEqual(['as-g-ticari-fan', 'as-g-konut', 'as-g-igk'])
    expect(bolumTurleri()).toEqual(['grup1', 'grup', 'grup'])
    const agac = baglanti('Tüm ürün ağacı →')
    expect(agac).toHaveLength(1)
    expect(agac[0]?.getAttribute('href')).toBe('/tr/urunler')
    expect(document.querySelector('#as-g-igk')?.closest('section')?.contains(agac[0] ?? null)).toBe(true)
    expect(screen.queryByText('Son baktıklarınız')).toBeNull()
  })

  it('son aday kartsızsa "Tüm ürün ağacı →" HİÇ çizilmez ("son çizilene koyma" yok; OPS kararı)', () => {
    render(<MahalSecici {...ozellik({ genel: SERITLER.slice(0, 2), sonSeritKartli: false })} />)
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(0)
  })

  it('"Tümü →" her şeritte çizilir ve kendi kategori adresine gider', () => {
    render(<MahalSecici {...ozellik()} />)
    expect(baglanti('Tümü: Ticari fanlar').map((a) => a.getAttribute('href'))).toEqual(['/tr/urunler/ticari-fan'])
    expect(baglanti(/^Tümü:/).map((a) => a.getAttribute('href'))).toEqual(['/tr/urunler/ticari-fan', '/tr/urunler/konut', '/tr/urunler/igk'])
  })
})

describe('tekrar gelen ziyaretçi', () => {
  it('teklif listesi doluysa: ağaç bağlantısı yok (şerit sırası aynı), "Son baktıklarınız" yok', () => {
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'ABC-1', adet: 2 }]))
    render(<MahalSecici {...ozellik()} />)
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(0)
    expect(serilerinSirasi()).toEqual(['as-g-ticari-fan', 'as-g-konut', 'as-g-igk'])
    expect(screen.queryByText('Son baktıklarınız')).toBeNull()
  })

  it('son baktıklarınız doluysa: şerit kapağın ÜSTÜNDE, başlık + açıklama + Temizle; ağaç bağlantısı yok; kartlar gerçek bağlantı', () => {
    SON_GEZILENLER.ekle(SON('A-1', 'lineo'))
    SON_GEZILENLER.ekle(SON('B-2', 'lineo'))
    render(<MahalSecici {...ozellik()} />)
    expect(bolumTurleri()[0]).toBe('kisisel')
    const kok = document.querySelector('#as-son')
    expect(kok).not.toBeNull()
    expect(document.querySelector('section[data-as="kisisel"]')?.compareDocumentPosition(document.querySelector('[data-as="kim"]') ?? document.body)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getByRole('heading', { name: 'Son baktıklarınız' })).toBeTruthy()
    expect(screen.getByText('Bu cihazda saklanır.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Temizle' })).toBeTruthy()
    // En yeni başta: B-2 sonra A-1; ad o dilin adı, bağlantı o dilin adresi.
    const adlar = [...(kok?.querySelectorAll(':scope > [data-kart] a[href]') ?? [])].map((a) => duz(a.textContent))
    expect(adlar.filter((a) => a.startsWith('Son '))).toEqual(['Son B-2', 'Son A-1'])
    expect(baglanti('Son B-2')[0]?.getAttribute('href')).toBe('/tr/urunler/s-p-b-2')
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(0)
  })

  it('EN: kart adı ve adresi İngilizce kayıttan', () => {
    SON_GEZILENLER.ekle(SON('A-1', 'lineo'))
    render(<MahalSecici {...ozellik({ dil: 'en', yerel: 'en-GB' })} />)
    expect(baglanti('Last A-1')[0]?.getAttribute('href')).toBe('/en/products/s-p-a-1')
  })

  it('son bakılan ürünün grubu şeridin BAŞINA alınır, kalanlar sırasıyla (en çok 3 şerit)', () => {
    SON_GEZILENLER.ekle(SON('P-1', 'punto'))
    render(<MahalSecici {...ozellik()} />)
    expect(serilerinSirasi().filter((id) => id.startsWith('as-g-'))).toEqual(['as-g-konut', 'as-g-ticari-fan', 'as-g-igk'])
    expect(bolumTurleri().filter((t) => t !== 'kisisel')).toEqual(['grup1', 'grup', 'grup'])
  })

  it('son bakılan grup hazır şeritlerde yoksa ya da seri tanınmıyorsa sıra değişmez', () => {
    SON_GEZILENLER.ekle(SON('X-1', 'bilinmeyen-seri'))
    render(<MahalSecici {...ozellik()} />)
    expect(serilerinSirasi().filter((id) => id.startsWith('as-g-'))).toEqual(['as-g-ticari-fan', 'as-g-konut', 'as-g-igk'])
  })

  it('"Temizle": kayıt "[]" olur, şerit kalkar; açılışta verilen tekrar-gelen kararı değişmez (ağaç bağlantısı geri GELMEZ)', () => {
    SON_GEZILENLER.ekle(SON('A-1', 'punto'))
    render(<MahalSecici {...ozellik()} />)
    expect(serilerinSirasi()[0]).toBe('as-son')
    fireEvent.click(screen.getByRole('button', { name: 'Temizle' }))
    expect(window.localStorage.getItem('vh-son-gez')).toBe('[]')
    expect(document.querySelector('#as-son')).toBeNull()
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(0)
    // Grup sırası son bakılana göre idi: kayıt boşalınca eski sıraya döner (prototip `sonG` canlı).
    expect(serilerinSirasi()).toEqual(['as-g-ticari-fan', 'as-g-konut', 'as-g-igk'])
  })
})

describe('karar açılışta bir kez verilir', () => {
  it('açılışta kayıt yokken sonradan teklif listesine ürün eklemek düzeni DEĞİŞTİRMEZ; son baktıklarınız ise canlıdır', () => {
    render(<MahalSecici {...ozellik()} />)
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(1)
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'ABC-1', adet: 1 }]))
    act(() => {
      SON_GEZILENLER.ekle(SON('A-1', 'punto'))
    })
    // Karar donuk: hâlâ ilk gelen (ağaç bağlantısı durur, sıra aynı); şerit ise canlı geldi.
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(1)
    expect(serilerinSirasi().filter((id) => id.startsWith('as-g-'))).toEqual(['as-g-ticari-fan', 'as-g-konut', 'as-g-igk'])
    expect(document.querySelector('#as-son')).not.toBeNull()
  })

  it('sayfa kapanıp yeniden açılınca (bileşen yeniden bağlanınca) karar yeniden verilir', () => {
    const ilk = render(<MahalSecici {...ozellik()} />)
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(1)
    ilk.unmount()
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'ABC-1', adet: 1 }]))
    render(<MahalSecici {...ozellik()} />)
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(0)
  })

  it('sunucu çıktısı kayıt olsa bile İLK GELEN hâlidir (statik sayfa; hidrasyon uyuşmazlığı yok, kişisel veri sunucuya gitmez)', () => {
    SON_GEZILENLER.ekle(SON('A-1', 'punto'))
    window.localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'ABC-1', adet: 1 }]))
    const html = renderToString(<MahalSecici {...ozellik()} />)
    expect(html).toContain('Tüm ürün ağacı →')
    expect(html).not.toContain('Son baktıklarınız')
    expect(html.indexOf('as-g-ticari-fan')).toBeLessThan(html.indexOf('as-g-konut'))
  })

  it('bozuk ya da yabancı kayıt tekrar gelen SAYILMAZ ve sayfayı bozmaz', () => {
    window.localStorage.setItem('vh-son-gez', '{bozuk')
    window.localStorage.setItem('vh-liste', '"x"')
    render(<MahalSecici {...ozellik()} />)
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(1)
    expect(within(document.body).queryByText('Son baktıklarınız')).toBeNull()
  })
})
