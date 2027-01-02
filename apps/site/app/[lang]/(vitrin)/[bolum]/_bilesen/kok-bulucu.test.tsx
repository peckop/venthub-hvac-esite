import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GrupIcerigi, GrupModeli } from '@/lib/katalog/sayfa/grup'
import { TASLAK_BULUCU_VERISI } from '@/lib/katalog/sayfa/grup-bulucu-veri'
import { bulucuMetni } from '@/lib/katalog/sayfa/grup-metin'
import { bulucuHesapla } from '@/lib/katalog/sayfa/grup-bulucu'
import { kokBulucuPaketi, kokBulucuProps } from '@/lib/katalog/sayfa/kok-bulucu'
import { ihtDOku, KokBulucu, markaSayimi, markalariOku, secimiCoz, secimiKodla } from './kok-bulucu'
import { agirSifirla } from './kok-bulucu-yukle'
import { KokAltSatir, KokSayimSaglayici } from './kok-sayim'
import type { KokBulucuAgirVeri, KokBulucuSayfaVerisi } from './kok-bulucu-veri'

/**
 * Ürünler kökü ürün bulucu istemci ucu (URN-314, UK-9..11, 18, 21, 26/27). Beklenen değerler düz yazıdır: adres biçimi `b=is.<kimlik>~<soru>.<değer>`,
 * "24 ve altı ürün, çoksa tür kartı" eşiği prototip `katalog.js` kurIs kuralından (en çok 24 model ya da tek tür).
 */

const UC = '/api/urun-bulucu?lang=tr'
let agirYanit: KokBulucuAgirVeri = { modeller: [], urunler: [], turler: [], gruplar: [] }
const getir = vi.fn()

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
beforeEach(() => {
  window.history.replaceState(null, '', '/tr/urunler')
  agirSifirla()
  getir.mockReset()
  getir.mockImplementation(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ durum: 'ok', veri: agirYanit }) }))
  vi.stubGlobal('fetch', getir)
})

/** Ağır veri gelene dek bekler (yükleniyor göstergesi kalkar). */
const bekle = () => waitFor(() => expect(document.querySelector('[data-kok-sonuc="yukleniyor"]')).toBeNull())

const model = (sku: string, tur: string, ek: Partial<GrupModeli> = {}): GrupModeli => ({
  sku, ad: sku, seri: 'Seri', tur, marka_suz: 'Vortice', degerler: [], adlar: { tr: sku, en: sku }, adresler: { tr: null, en: null }, ...ek,
})

function grup(id: string, ad: string, turKod: string, turId: string, modeller: GrupModeli[]): GrupIcerigi {
  return {
    id, kod: id, ad, tanim: null, turSayisi: 1, modelSayisi: modeller.length, sutunlar: [], turAdlari: { [turId]: `${ad} türü` },
    turler: [{ id: turId, kod: turKod, slug: turKod, ad: `${ad} türü`, modelSayisi: modeller.length, markalar: '', seriler: [], href: `/tr/urunler/${turKod}` }],
    ilgili: [], modeller, sss: [],
  }
}

const METIN = bulucuMetni('tr')
const KART: Record<string, string> = {}
const MARKA_METNI = { 'ds.marka-suz': 'Marka: {m}', 'ds.marka-suz-kaldir': 'Marka süzgecini kaldır' }

/** Sunucunun iki parçası: sayfaya gömülen hafif veri (model listesi yok) ve uçtan gelen ağır veri (kurulum `agirYanit`a yazılır). */
function veri(banyoSayisi: number): KokBulucuSayfaVerisi {
  const banyo = Array.from({ length: banyoSayisi }, (_, i) => model(`B${i + 1}`, 't-banyo', { marka: i === 0 ? 'Vortice' : 'Seat', debi: 600 }))
  const asit = [model('A1', 't-asit', { motor: 'AC', debi: 300 }), model('A2', 't-asit', { motor: 'EC', debi: 300 })]
  const A = grup('g-ticari', 'Ticari ve Endüstriyel Fanlar', 'acid-resistant-fans', 't-asit', asit)
  const B = grup('g-konut', 'Konut Fanları', 'bathroom-toilet-fans', 't-banyo', banyo)
  const k = kokBulucuPaketi([A, B], TASLAK_BULUCU_VERISI, 'tr', () => null)
  if (k === null) throw new Error('paket yok')
  agirYanit = {
    modeller: k.paket.modeller,
    urunler: [...asit, ...banyo].map((m) => ({ sku: m.sku, ad: m.ad, seri: m.seri, tur: m.tur, adlar: m.adlar, adresler: m.adresler, ...(m.marka === undefined ? {} : { marka: m.marka }), degerler: m.sku === 'B1' ? [{ k: 'debi', v: '600', birim: 'm³/h' }] : [], ...(m.marka === 'Vortice' ? { markaKodlari: ['vrt-kod', 'vortice'] } : {}) })),
    turler: [
      { id: 't-asit', ad: 'Asit türü', grupId: 'g-ticari', href: '/tr/urunler/acid-resistant-fans' },
      { id: 't-banyo', ad: 'Banyo türü', grupId: 'g-konut', href: '/tr/urunler/bathroom-toilet-fans' },
    ],
    gruplar: [
      { id: 'g-ticari', ad: 'Ticari ve Endüstriyel Fanlar', href: '/tr/urunler/ticari' },
      { id: 'g-konut', ad: 'Konut Fanları', href: '/tr/urunler/konut' },
    ],
  }
  return { bulucu: { ...k, paket: { ...k.paket, modeller: [] } }, ilk: kokBulucuProps(k, bulucuHesapla(k.paket, {}, METIN, 'tr-TR').props), agirUc: UC }
}

const cizim = (v: KokBulucuSayfaVerisi) => render(<KokBulucu veri={v} bulucuMetin={METIN} kartMetin={KART} yerel="tr-TR" markaMetin={MARKA_METNI} durumMetin={{ yukleniyor: 'Yükleniyor', hata: 'Model verisi okunamadı', yeniden: 'Yeniden dene' }} varsayilan={<p data-testid="grup-kartlari">gruplar</p>} />)

describe('?b= kodu', () => {
  it('seçim koda, kod seçime gidiş-dönüşle döner', () => {
    expect(secimiKodla({ t: 'is', id: 'banyo', c: { cap: '160', debi: null } })).toBe('is.banyo~cap.160')
    expect(secimiCoz('is.banyo~cap.160')).toEqual({ t: 'is', id: 'banyo', c: { cap: '160' } })
    expect(secimiKodla({})).toBeNull()
    expect(secimiCoz(null)).toEqual({})
  })

  it('işsiz seçimde baştaki boş parça yazılır (~motor.EC), tür sayfasının bAdresiniOku biçimiyle aynı (E2)', () => {
    expect(secimiKodla({ c: { motor: 'EC' } })).toBe('~motor.EC')
    expect(secimiKodla({ c: { motor: 'EC', cap: '160' } })).toBe('~motor.EC~cap.160')
    expect(secimiCoz('~motor.EC')).toEqual({ c: { motor: 'EC' } })
    expect(secimiCoz(secimiKodla({ c: { debi: '500' } }))).toEqual({ c: { debi: '500' } })
  })

  it('?ihtD= yuvarlanmış pozitif sayıdır, aksi hâlde yok (Hesapla bağlantısı)', () => {
    expect(ihtDOku('?ihtD=499.6')).toBe('500')
    expect(ihtDOku('?ihtD=0')).toBeNull()
    expect(ihtDOku('?ihtD=abc')).toBeNull()
    expect(ihtDOku('')).toBeNull()
  })

  it('bozuk parça atılır, hata fırlatmaz', () => {
    expect(secimiCoz('....~x.~.y~is')).toEqual({})
    expect(secimiCoz('bilinmeyen.x')).toEqual({ c: { bilinmeyen: 'x' } })
  })

  it('#marka= çok markayı küçük harf, boşluk tire ile okur', () => {
    expect(markalariOku('#marka=Vortice,Seat')).toEqual(['vortice', 'seat'])
    expect(markalariOku('#marka=Sistem%20Air')).toEqual(['sistem-air'])
    expect(markalariOku('#baska=1')).toEqual([])
    expect(markalariOku('')).toEqual([])
  })
})

describe('KokBulucu', () => {
  it('seçim yokken grup kartları görünür, sonuç bölümü yok', () => {
    const { container } = cizim(veri(3))
    expect(screen.getByTestId('grup-kartlari')).toBeTruthy()
    expect(container.querySelector('[data-kok-sonuc]')).toBeNull()
  })

  it('adreste ?b= iş seçimi varsa en çok 24 modelde ürün bölümü (tür başına), grup kartları kalkar', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=is.banyo')
    const { container } = cizim(veri(3))
    await bekle()
    expect(container.querySelector('[data-kok-sonuc="urun"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-kok-sonuc="urun"] section')).toHaveLength(1)
    expect(screen.queryByTestId('grup-kartlari')).toBeNull()
  })

  it('24 üstü modelde ürün yerine tür kartları çizilir', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=is.banyo')
    const { container } = cizim(veri(30))
    await bekle()
    // Tek türe uyan seçimde 24 sınırı aşılsa da ürün bölümü (tek tür kuralı) çizilir.
    expect(container.querySelector('[data-kok-sonuc="urun"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-kok-sonuc="urun"] [data-vh-izgara] > *').length).toBeLessThanOrEqual(24)
  })

  it('ürün kartı türün ilk 3 değerini taşır (UK-11a)', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=is.banyo')
    const { container } = cizim(veri(2))
    await bekle()
    expect(container.querySelector('[data-kok-sonuc="urun"]')?.textContent).toContain('600 m³/h')
  })

  it('marka KODU da eşleşir (UK-26): #marka=vrt-kod adı Vortice olan modelleri süzer', async () => {
    window.history.replaceState(null, '', '/tr/urunler#marka=vrt-kod')
    const { container } = cizim(veri(3))
    await bekle()
    expect(container.querySelectorAll('[data-kok-sonuc="grup"] [data-vh-izgara] > *')).toHaveLength(1)
  })

  it('marka süzgeci: #marka= çipi çizilir, ürünler markaya göre süzülür, çip süzgeci kaldırır', async () => {
    window.history.replaceState(null, '', '/tr/urunler#marka=vortice')
    const { container } = cizim(veri(3))
    await bekle()
    const cip = container.querySelector('[data-marka-suz] button')
    expect(cip).not.toBeNull()
    expect(cip?.textContent).toContain('Marka: Vortice')
    expect(cip?.getAttribute('aria-label')).toBe('Marka süzgecini kaldır')
    // Süzgeç tek başına grup kartlarını markaya göre süzer (UK-26): Vortice yalnız B1 (Konut); Ticari grubunun modelleri markasız, kart yok.
    const kartlar = container.querySelectorAll('[data-kok-sonuc="grup"] [data-vh-izgara] > *')
    expect(kartlar).toHaveLength(1)
    expect(kartlar[0]?.textContent).toContain('Konut Fanları')
    expect([...(kartlar[0]?.querySelectorAll('a') ?? [])].map((x) => x.getAttribute('href')).concat(kartlar[0]?.getAttribute('href') ?? [])).toContain('/tr/urunler/bathroom-toilet-fans#marka=vortice')
    fireEvent.click(cip as Element)
    expect(container.querySelector('[data-marka-suz]')).toBeNull()
    expect(window.location.hash).toBe('')
    expect(screen.getByTestId('grup-kartlari')).toBeTruthy()
  })

  it('URN-317: marka süzgecinde başlık altı "N grup · M model" süzülmüş modellerden yeniden hesaplanır; süzgeç kalkınca varsayılan sunucu metni döner', async () => {
    window.history.replaceState(null, '', '/tr/urunler#marka=vortice')
    const v = veri(3)
    const { container } = render(
      <KokSayimSaglayici>
        <p data-testid="alt-satir"><KokAltSatir varsayilan="2 ürün grubu · 5 model" sablon="{g} ürün grubu · {n} model" yerel="tr-TR" /></p>
        <KokBulucu veri={v} bulucuMetin={METIN} kartMetin={KART} yerel="tr-TR" markaMetin={MARKA_METNI} durumMetin={{ yukleniyor: 'Yükleniyor', hata: 'Model verisi okunamadı', yeniden: 'Yeniden dene' }} varsayilan={<p data-testid="grup-kartlari">gruplar</p>} />
      </KokSayimSaglayici>,
    )
    await bekle()
    // Vortice yalnız B1 (Konut): bir grup, bir model; boş kalan Ticari grup sayılmaz.
    await waitFor(() => expect(screen.getByTestId('alt-satir').textContent).toBe('1 ürün grubu · 1 model'))
    fireEvent.click(container.querySelector('[data-marka-suz] button') as Element)
    await waitFor(() => expect(screen.getByTestId('alt-satir').textContent).toBe('2 ürün grubu · 5 model'))
  })

  it('markaSayimi: modeli olmayan grup ve tür sayılmaz', () => {
    const gruplar = [{ id: 'g1' }, { id: 'g2' }] as KokBulucuAgirVeri['gruplar']
    const turler = [{ id: 't1', grupId: 'g1' }, { id: 't2', grupId: 'g1' }, { id: 't3', grupId: 'g2' }] as KokBulucuAgirVeri['turler']
    expect(markaSayimi(gruplar, turler, { t1: 2, t2: 3 })).toEqual({ grup: 1, model: 5 })
    expect(markaSayimi(gruplar, turler, {})).toEqual({ grup: 0, model: 0 })
  })

  it('debi koşulu (~debi.500): en yüksek debisi 500 ve üstü modeller; debi çipi yazılır, ham koşul her modeli uyan saymaz (E3)', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=~debi.500')
    const { container } = cizim(veri(3))
    await bekle()
    // yalnız 3 banyo modeli (debi 600); asit modelleri (300) elenir
    expect(container.querySelectorAll('[data-kok-sonuc="urun"] [data-vh-izgara] > *')).toHaveLength(3)
    expect(container.textContent).toContain('debi ≥ 500 m³/h')
  })

  it('?ihtD= (Hesapla) debi koşulu olur; boş sonuçta "Debi süzgecini kaldır" adresten ihtD ve b\'yi siler (UK-11c)', async () => {
    window.history.replaceState(null, '', '/tr/urunler?ihtD=99999')
    const { container } = cizim(veri(3))
    await bekle()
    expect(container.querySelector('[data-kok-sonuc="bos"]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: METIN['ds.bul-debi-kaldir'] ?? '' }))
    expect(window.location.search).toBe('')
    expect(container.querySelector('[data-kok-sonuc]')).toBeNull()
    expect(screen.getByTestId('grup-kartlari')).toBeTruthy()
  })

  it('tanınmayan anahtar (~foo.bar) yok sayılır: hiçbir şeyi uyan saymaz, grup kartları kalır (E5)', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=~foo.bar')
    const { container } = cizim(veri(3))
    await bekle()
    expect(container.querySelector('[data-kok-sonuc]')).toBeNull()
    expect(screen.getByTestId('grup-kartlari')).toBeTruthy()
  })

  it.each(['is.yokboyle', 'sorun.yokboyle', 'ihtiyac.yokboyle'])('E1: tanınmayan kimlik (?b=%s) yok sayılır, veri gelince grup kartları geri gelir', async (kimlik) => {
    window.history.replaceState(null, '', `/tr/urunler?b=${kimlik}`)
    const { container } = cizim(veri(3))
    await bekle()
    await waitFor(() => expect(screen.getByTestId('grup-kartlari')).toBeTruthy())
    expect(container.querySelector('[data-kok-sonuc]')).toBeNull()
  })

  it('tanınmayan değer (~motor.XX) ve bilinmeyen marka: boş başlık ve boş ızgara yerine boş sonuç ve çıkış düğmesi (E5)', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=~motor.XX')
    const { container, unmount } = cizim(veri(3))
    await bekle()
    expect(container.querySelector('[data-kok-sonuc="bos"]')).not.toBeNull()
    expect(container.querySelector('[data-kok-sonuc="tur"]')).toBeNull()
    unmount()
    window.history.replaceState(null, '', '/tr/urunler#marka=olmayan')
    const ikinci = cizim(veri(3))
    await bekle()
    expect(ikinci.container.querySelector('[data-kok-sonuc="bos"]')).not.toBeNull()
    expect(ikinci.container.querySelector('[data-marka-suz]')).not.toBeNull()
  })

  it('geri tuşu (popstate): adres seçimi geri getirir ve kaldırır', async () => {
    const { container } = cizim(veri(3))
    await bekle()
    expect(container.querySelector('[data-kok-sonuc]')).toBeNull()
    await act(async () => {
      window.history.pushState(null, '', '/tr/urunler?b=is.banyo')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await bekle()
    expect(container.querySelector('[data-kok-sonuc="urun"]')).not.toBeNull()
    await act(async () => {
      window.history.replaceState(null, '', '/tr/urunler')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(container.querySelector('[data-kok-sonuc]')).toBeNull()
  })

  it('24 üstü model ve en az iki tür: ürün yerine tür kartları; kartların adresi seçimi taşır (UK-11b)', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=~debi.100')
    const { container } = cizim(veri(30))
    await bekle()
    expect(container.querySelector('[data-kok-sonuc="urun"]')).toBeNull()
    const kartlar = container.querySelectorAll('[data-kok-sonuc="tur"] [data-vh-izgara] a')
    expect(kartlar.length).toBe(2)
    for (const k of Array.from(kartlar)) expect(k.getAttribute('href')).toContain('b=~debi.100')
  })

  it('seçim yokken ağır veri istenmez: sayfa model listesini taşımaz, hafif veride model yok (ağırlık)', async () => {
    const v = veri(3)
    expect(v.bulucu.paket.modeller).toEqual([])
    cizim(v)
    await bekle()
    expect(getir).not.toHaveBeenCalled()
    expect(screen.getByTestId('grup-kartlari')).toBeTruthy()
  })

  it('seçimle ağır veri bir kez istenir; gelene dek "Yükleniyor" görünür, ProductFinder çizilmiş kalır', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=is.banyo')
    let bitir: (() => void) | undefined
    getir.mockImplementation(() => new Promise((coz) => { bitir = () => coz({ ok: true, json: () => Promise.resolve({ durum: 'ok', veri: agirYanit }) }) }))
    const { container } = cizim(veri(3))
    expect(container.querySelector('[data-kok-sonuc="yukleniyor"]')?.textContent).toBe('Yükleniyor')
    expect(container.querySelector('[data-kok-sonuc="urun"]')).toBeNull()
    await act(async () => bitir?.())
    await bekle()
    expect(container.querySelector('[data-kok-sonuc="urun"]')).not.toBeNull()
    expect(getir).toHaveBeenCalledTimes(1)
    expect(getir).toHaveBeenCalledWith(UC)
  })

  it('uç düşerse hata ve "Yeniden dene": basınca yeniden istenir, bu sefer gelir', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=is.banyo')
    getir.mockImplementationOnce(() => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({ durum: 'hata' }) }))
    const { container } = cizim(veri(3))
    await waitFor(() => expect(container.querySelector('[data-kok-sonuc="hata"]')).not.toBeNull())
    expect(container.querySelector('[data-kok-sonuc="hata"]')?.textContent).toContain('Model verisi okunamadı')
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    await waitFor(() => expect(container.querySelector('[data-kok-sonuc="urun"]')).not.toBeNull())
    expect(getir).toHaveBeenCalledTimes(2)
  })

  it('bozuk uç yanıtı da hata sayılır (bileşen çökmez)', async () => {
    window.history.replaceState(null, '', '/tr/urunler?b=is.banyo')
    getir.mockImplementation(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ durum: 'ok', veri: { modeller: 1 } }) }))
    const { container } = cizim(veri(3))
    await waitFor(() => expect(container.querySelector('[data-kok-sonuc="hata"]')).not.toBeNull())
  })
})
