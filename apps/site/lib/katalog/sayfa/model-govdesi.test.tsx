import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ModelBulunamadi, ModelGovdesi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/model-govdesi'
import { SatinAlCubugu, SatinAlSaglayici } from '@/components/kabuk/satin-al-kaydi'
import { sozluk } from '@/i18n'
import { KiyasBaglam, ListeBaglam, OlcuBaglam, type ListeDeger, type KiyasDeger } from '@/components/ds/shell/KiyasBaglam'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import type { ModelKomsusu, ModelSayfaVerisi } from './model-sayfasi'

const itme = vi.hoisted(() => vi.fn())
const arama = vi.hoisted(() => ({ b: null as string | null }))
/** URN-352 (2): "PDF'i olmayan seri" hâli gerçek dizindeki bir seriye bağlanmaz (KTL-358: JET ve Storm artık PDF'li); testin kendi sahte satırı. `null` = gerçek dizin. */
const sahteDizin = vi.hoisted(() => ({ ham: null as unknown }))
vi.mock('@/lib/belgeler/veri', async (importOriginal) => {
  const gercek = await importOriginal<typeof import('@/lib/belgeler/veri')>()
  return { ...gercek, belgeDizini: () => (sahteDizin.ham === null ? gercek.belgeDizini() : sahteDizin.ham) }
})
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: itme, back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(arama.b === null ? '' : `b=${encodeURIComponent(arama.b)}`),
}))

/**
 * Model gövdesi (TSR-150 MD): sahte olan yalnız veri ve kabuk bağlamları (liste, kıyas); sözlük, rota tablosu ve DS çizimi GERÇEKTİR.
 * Beklenen metinler bilerek düz yazıdır (bağımsız kaynak: şartname ölçümleri ve prototip sözlüğü).
 */

const KOMSU = (sku: string, ad: string, cap: number, debi: string): ModelKomsusu => ({
  sku,
  ad,
  cap,
  debi,
  tablo: { debi, basinc: cap === 100 ? '147,1' : '190', guc: cap === 100 ? '27' : '38', ses: cap === 100 ? '35,3' : null, sesMesafe: null },
  href: `/tr/urunler/${sku.toLowerCase()}`,
  degerler: [{ v: debi, birim: 'm³/h' }, { v: null }, { v: null }],
  adlar: { tr: ad, en: `${ad} EN` },
  adresler: { tr: `/tr/urunler/${sku.toLowerCase()}`, en: `/en/products/${sku.toLowerCase()}` },
})

const VERI: ModelSayfaVerisi = {
  sku: 'VRT-17160',
  ad: 'Lineo 100 Quiet',
  seriAdi: 'Lineo Quiet',
  kod: 'VRT-17160',
  marka: { ad: 'Vortice' },
  konum: [{ ad: 'Kanal Tipi Fanlar', href: '/tr/urunler/kanal-tipi-fanlar' }, { ad: 'Lineo Quiet', href: '/tr/urunler/lineo-quiet' }, { ad: 'Lineo 100 Quiet' }],
  gorseller: ['https://medya.example/a.webp'],
  seriGorseli: false,
  cap: 100,
  kapakDegerleri: [
    { kod: 'debi', v: '260', birim: 'm³/h' },
    { kod: 'basinc', v: '147,1', birim: 'Pa' },
    { kod: 'guc', v: '27', birim: 'W' },
    { kod: 'ses', v: '22,8–35,3', birim: 'dB(A)' },
  ],
  adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' },
  adresler: { tr: '/tr/urunler/vrt-17160', en: '/en/products/vrt-17160' },
  aciklama: 'Sessiz çalışan karışık akışlı kanal fanı.',
  hakkindaSeritte: true,
  sinir: null,
  aksesuarlar: [],
  teknik: [{ kod: 'elektrik', ad: 'Elektrik', satirlar: [{ ad: 'Güç', v: '27 W' }, { ad: 'Akım', v: '0,13 A' }] }],
  olculer: [{ ad: 'A', v: '210' }, { ad: 'B', v: '294,5' }],
  kademeTablosu: [
    { ad: '1. hız', debi: '150', basinc: '88,3', guc: '11', akim: '0,09', devir: '1.455' },
    { ad: '2. hız', debi: '200', basinc: '112,8', guc: '24', akim: '0,11', devir: '1.880' },
  ],
  egri: [{ ad: '1. hız', pq: [[0, 149.7], [130, 75], [260, 0.1]] }],
  ses: {
    lp: {
      kolonlar: ['En düşük', 'Orta', 'En yüksek'],
      satirlar: [
        { kod: 'emis', degerler: ['22,8', '30,8', '35,3'], mesafeler: [null, null, null] },
        { kod: 'ufleme', degerler: ['22,5', '30,3', '35,1'], mesafeler: [null, null, null] },
        { kod: 'govde', degerler: ['16', '23,5', '28,4'], mesafeler: [null, null, null] },
      ],
      mesafe: { tur: 'yok' },
    },
    lw: {
      kolonlar: ['En düşük', 'Orta', 'En yüksek'],
      satirlar: [
        { kod: 'emis', degerler: ['40,3', '48,3', '52,8'], mesafeler: [null, null, null] },
        { kod: 'ufleme', degerler: ['40', '47,8', '52,6'], mesafeler: [null, null, null] },
        { kod: 'govde', degerler: ['36,5', '44', '48,9'], mesafeler: [null, null, null] },
      ],
      mesafe: { tur: 'yok' },
    },
    emisHizlari: [
      { ad: 'En düşük', db: 22.8 },
      { ad: 'Orta', db: 30.8 },
      { ad: 'En yüksek', db: 35.3 },
    ],
    emisMesafe: null,
  },
  komsular: [KOMSU('VRT-17160', 'Lineo 100 Quiet', 100, '260'), KOMSU('VRT-17161', 'Lineo 125 Quiet', 125, '320')],
  sutunlar: ['debi', 'basinc', 'ses'],
  sss: [{ soru: 'Sessiz mi çalışır?', cevap: 'Evet, katalogdaki ses değerleri düşüktür.' }],
  garantiYil: 2,
}

/** Komşu tablosunda da ses değeri olmayan komşular (ses bölümü yok senaryolarında 'Ses' satırı çıkmasın). */
const SESSIZ_KOMSULAR: ModelKomsusu[] = VERI.komsular.map((k) => ({ ...k, tablo: { ...k.tablo, ses: null } }))

const depo = vi.hoisted(() => ({ adetler: new Map<string, number>() }))
const ekle = vi.fn()
const onSil = vi.fn()
const onAdet = vi.fn()
const cevir = vi.fn()

/** Telefon satın alma çubuğunu kabuk çizer (#3177): sayfa yalnız kaydeder; testte kabuğun sağlayıcısı ve çubuğu sayfayı sarar. */
function KabukCubugu({ children }: { children: ReactNode }) {
  return (
    <SatinAlSaglayici>
      {children}
      <SatinAlCubugu metin={sozluk('tr')} />
    </SatinAlSaglayici>
  )
}

function Baglamlar({ mobil, children }: { mobil: boolean; children: ReactNode }) {
  const liste: ListeDeger = { adet: (sku) => depo.adetler.get(sku) ?? 0, onAdet, onSil, ekle }
  const kiyas: KiyasDeger = { skular: [], cevir }
  return (
    <OlcuBaglam.Provider value={mobil}>
      <ListeBaglam.Provider value={liste}>
        <KiyasBaglam.Provider value={kiyas}>
          <KabukCubugu>{children}</KabukCubugu>
        </KiyasBaglam.Provider>
      </ListeBaglam.Provider>
    </OlcuBaglam.Provider>
  )
}

function ciz(veri: ModelSayfaVerisi = VERI, dil: 'tr' | 'en' = 'tr', mobil = false) {
  return render(
    <Baglamlar mobil={mobil}>
      <ModelGovdesi dil={dil} veri={veri} />
    </Baglamlar>,
  )
}

beforeEach(() => {
  depo.adetler.clear()
  arama.b = null
  vi.clearAllMocks()
  vi.unstubAllEnvs()
})
afterEach(() => {
  cleanup()
  sahteDizin.ham = null
})

describe('ModelGovdesi', () => {
  it('tek main ve tek h1 (ürün adı); çözülmemiş sözlük anahtarı yok', () => {
    ciz()
    expect(document.querySelectorAll('main#icerik')).toHaveLength(1)
    expect(document.querySelector('main')?.getAttribute('data-tur')).toBe('urun')
    const h1 = screen.getAllByRole('heading', { level: 1 })
    expect(h1).toHaveLength(1)
    expect(h1[0]?.textContent).toContain('Lineo 100 Quiet')
    expect(document.body.textContent).not.toContain('⟦')
  })

  it('URN-448: model sayfası kapağı "Seri görseli" etiketini çizmez (prototip Urun.dc.html kapak), veri işareti true olsa da', () => {
    ciz({ ...VERI, seriGorseli: true })
    expect(document.body.textContent).not.toContain('Seri görseli')
    expect(document.querySelector('img[alt*="Seri görseli"]')).toBeNull()
  })

  it('MD-11/12/14/15: alt satır "seri · kod", dört değer kartı (debi, statik basınç, güç, ses)', () => {
    ciz()
    expect(document.body.textContent).toContain('Lineo Quiet · VRT-17160')
    for (const metin of ['260', '147,1', '27', '22,8–35,3']) expect(screen.getAllByText(metin).length, metin).toBeGreaterThan(0)
    expect(document.body.textContent).toContain('Statik basınç')
  })

  it('URN-396 (2): kapak değerinde `ek` varsa (EN debi, basınç) kartta çizilir; `ek` yoksa (TR) hiçbir parantezli ek birim çizilmez', () => {
    ciz({ ...VERI, kapakDegerleri: [{ kod: 'debi', v: '260', birim: 'm³/h', ek: '(153 CFM)' }, { kod: 'basinc', v: '147.1', birim: 'Pa', ek: '(0.59 in. wg)' }] }, 'en')
    expect(screen.getAllByText('(153 CFM)').length).toBeGreaterThan(0)
    expect(screen.getAllByText('(0.59 in. wg)').length).toBeGreaterThan(0)
  })

  it('URN-442: kapak etiketi kaydın türünden gelir: en yüksek kayıtta "en yüksek" (TR ve EN), nominal kayıtta bugünkü etiket', () => {
    const enYuksek = [{ kod: 'debi' as const, v: '260', birim: 'm³/h', enYuksek: true as const }, { kod: 'basinc' as const, v: '147,1', birim: 'Pa', enYuksek: true as const }]
    /* Etiket iki satıra iner (URN-442 telefon düzeltmesi): satır sonu metinde "\n", kapak etiketi `pre-line`; getByText boşlukları birleştirdiği için ham metinle aranır. */
    const etiket = (m: string): HTMLElement[] => screen.queryAllByText((_, el) => el?.tagName === 'SPAN' && el.textContent === m && el.getAttribute('style')?.includes('pre-line') === true)
    const { unmount } = ciz({ ...VERI, kapakDegerleri: enYuksek })
    expect(etiket('Debi\nen yüksek').length).toBeGreaterThan(0)
    expect(etiket('Statik basınç\nen yüksek').length).toBeGreaterThan(0)
    unmount()
    const { unmount: u2 } = ciz({ ...VERI, kapakDegerleri: enYuksek }, 'en')
    expect(etiket('Airflow\nhighest').length).toBeGreaterThan(0)
    expect(etiket('Static pressure\nhighest').length).toBeGreaterThan(0)
    u2()
    ciz({ ...VERI, kapakDegerleri: [{ kod: 'debi', v: '100', birim: 'm³/h' }, { kod: 'basinc', v: '353', birim: 'Pa' }] })
    expect(etiket('Debi\nen yüksek')).toHaveLength(0)
    expect(etiket('Statik basınç\nen yüksek')).toHaveLength(0)
  })

  it('değeri olmayan kart çizilmez: ses yoksa yalnız üç kart, uydurma ses aralığı yok', () => {
    ciz({ ...VERI, ses: null, kapakDegerleri: VERI.kapakDegerleri.filter((d) => d.kod !== 'ses'), komsular: SESSIZ_KOMSULAR })
    expect(screen.queryByText('22,8–35,3')).toBeNull()
    expect(screen.queryByText('dB(A)')).toBeNull()
  })

  it('MD-5: bölüm sekmeleri yalnız verisi olan bölümler (açıklama, teknik, ölçüler, performans, modeller, SSS)', () => {
    ciz()
    // Her sekme adı sayfada iki kez geçer: sekme ve bölüm başlığı (Performans sekmesi başlıkta "Fan eğrisi" olur: yalnız sekmede geçer).
    for (const ad of ['Ürün hakkında', 'Teknik özellikler', 'Ölçüler', 'Bu üründeki modeller']) expect(screen.getAllByText(ad).length, ad).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('Performans').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Sık sorulan sorular').length).toBeGreaterThanOrEqual(1)
    cleanup()
    ciz({ ...VERI, aciklama: null, olculer: [], egri: [], ses: null, sss: [], komsular: [VERI.komsular[0] ?? KOMSU('X', 'X', 1, '1')], teknik: [], kademeTablosu: [] })
    // Verisi olmayan bölüm çizilmez (OPS 24 Aralık: 22 Aralık "—" kararı geçersiz, prototip kuralı); yalnız prototipte açık boş hâli olan Aksesuarlar ve Belgeler durur.
    expect([...document.querySelectorAll('section[data-bolum]')].map((b) => b.id)).toEqual(['k-aksesuar', 'k-belge'])
    expect(document.querySelector('#k-olculer, #k-hakkinda, #k-sss')).toBeNull()
    expect(screen.queryByRole('heading', { level: 2, name: 'Fan eğrisi' })).toBeNull()
  })

  it('URN-446: şeritteki "Ürün hakkında" girişi seri özetine bağlı (prototip Urun.dc.html:86); bölüm gövdesi açıklama varken yine çizilir', () => {
    ciz({ ...VERI, hakkindaSeritte: false })
    expect(document.querySelector('#k-hakkinda')).not.toBeNull()
    expect(screen.getAllByText('Ürün hakkında')).toHaveLength(1)
    cleanup()
    ciz({ ...VERI, hakkindaSeritte: true })
    expect(screen.getAllByText('Ürün hakkında').length).toBeGreaterThanOrEqual(2)
  })

  it('MD-27/29/30/31/35/45/52: bölüm başlıkları, kademe tablosu ve ölçü değerleri çizilir', () => {
    ciz()
    for (const baslik of ['Ürün hakkında', 'Teknik özellikler', 'Fan eğrisi', 'Bu üründeki modeller', 'Sık sorulan sorular']) {
      expect(screen.getByRole('heading', { level: 2, name: new RegExp(baslik) }), baslik).toBeTruthy()
    }
    // Prototip (MD-30/31/32): Teknik özellikler içinde önce "Hızlara göre" kademe tablosu, sonra Ölçüler (h3); kaydırma kimliği k-olculer.
    const olcu = screen.getByRole('heading', { level: 3, name: /Ölçüler/ })
    expect(olcu.closest('#k-olculer')?.closest('#k-teknik')).not.toBeNull()
    const teknikAlt = [...document.querySelectorAll('#k-teknik h3')].map((h) => h.textContent ?? '')
    expect(teknikAlt[0]).toMatch(/Hızlara göre/)
    expect(teknikAlt[1]).toMatch(/Ölçüler/)
    expect(screen.getByText('Sessiz çalışan karışık akışlı kanal fanı.')).toBeTruthy()
    for (const hucre of ['88,3', '1.880', '294,5']) expect(screen.getAllByText(hucre).length, hucre).toBeGreaterThan(0)
    expect(screen.getByText('Sessiz mi çalışır?')).toBeTruthy()
  })

  it('Tasarım 24 Aralık: değeri olmayan ölçü harfi için "veri yok" satırı çizilmez (yalnız değeri olan harf yazılır)', () => {
    const olcu = {
      harf: ['A', 'B', 'M'],
      birim: 'mm',
      modeller: [{ kod: 'VRT-17160', degerler: { A: 252, B: 23 } }],
      cizimler: [{ src: 'https://medya.example/olcu/a.png', modeller: ['VRT-17160'] }],
    }
    ciz({ ...VERI, olcu })
    const bolum = document.querySelector('#k-olculer')
    expect(bolum?.textContent).toContain('252')
    expect(bolum?.textContent).not.toContain('veri yok')
  })

  it('MD-31/32: serinin ölçü çizimi varsa çizim, harf çipleri ve bu modelin değerleri çizilir (çizimli iki dil); çizimsizde bugünkü satırlar', () => {
    const olcu = {
      harf: ['A', 'B', 'C'],
      birim: 'mm',
      modeller: [{ kod: 'VRT-17160', degerler: { A: 252, B: 23, C: 106.5 } }],
      cizimler: [{ src: 'https://medya.example/olcu/a.png', modeller: ['VRT-17160'] }],
    }
    ciz({ ...VERI, olcu })
    const bolum = document.querySelector('#k-olculer')
    expect(bolum?.querySelector('a[href="https://medya.example/olcu/a.png"]')).not.toBeNull()
    expect(bolum?.textContent).toContain('252')
    expect(bolum?.querySelector('[data-bos]')).toBeNull()
    cleanup()
    ciz({ ...VERI, olcu }, 'en')
    expect(document.querySelector('#k-olculer a[href="https://medya.example/olcu/a.png"]')).not.toBeNull()
    cleanup()
    ciz(VERI)
    expect(document.querySelector('#k-olculer a[href^="https://medya"]')).toBeNull()
    expect(document.querySelector('#k-olculer')?.textContent).toContain('294,5')
  })

  it('olcuYeri cizim: çizim ve "değerler çizimin üstünde" notu çizilir, harf çipi/ölçü tablosu ve teknik ölçü satırları yok; olcuYeri tablo ya da alan yoksa bugünkü not', () => {
    const cizimli = { harf: [], birim: 'mm', modeller: [], cizimler: [{ src: 'https://medya.example/olcu/n.png', modeller: [] }], olcuYeri: 'cizim' as const }
    ciz({ ...VERI, olcu: cizimli })
    const bolum = document.querySelector('#k-olculer')
    expect(bolum?.querySelector('a[href="https://medya.example/olcu/n.png"]')).not.toBeNull()
    expect(bolum?.querySelector('[role="group"]')).toBeNull()
    expect(bolum?.textContent).not.toContain('294,5')
    expect(document.body.textContent).toContain('Ölçüler mm; değerler çizimin üstünde')
    cleanup()
    ciz({ ...VERI, olcu: cizimli }, 'en')
    expect(document.body.textContent).toContain('Dimensions in mm, shown on the drawing')
    cleanup()
    const tablolu = { harf: ['A'], birim: 'mm', modeller: [{ kod: 'VRT-17160', degerler: { A: 252 } }], cizimler: [{ src: 'https://medya.example/olcu/a.png', modeller: ['VRT-17160'] }] }
    ciz({ ...VERI, olcu: { ...tablolu, olcuYeri: 'tablo' as const } })
    expect(document.body.textContent).toContain('Ölçüler mm; harfler yandaki çizimde')
    expect(document.body.textContent).not.toContain('değerler çizimin üstünde')
    cleanup()
    ciz({ ...VERI, olcu: tablolu })
    expect(document.body.textContent).toContain('Ölçüler mm; harfler yandaki çizimde')
  })

  it('kademe verisi yoksa tablo ve "Hızlara göre" başlığı çizilmez (MD-30 koşullu)', () => {
    ciz({ ...VERI, kademeTablosu: [] })
    expect(screen.queryByRole('heading', { level: 3, name: /Hızlara göre/ })).toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: 'Elektrik' })).toBeTruthy()
  })

  it('MD-18: "Teklif listesine ekle" kabuk liste bağlamına iki dilin adı ve adresiyle yazar; listedeyken ikinci basış çıkarır', () => {
    ciz()
    fireEvent.click(screen.getByRole('button', { name: 'Teklif listesine ekle' }))
    expect(ekle).toHaveBeenCalledWith({
      sku: 'VRT-17160',
      adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' },
      adresler: { tr: '/tr/urunler/vrt-17160', en: '/en/products/vrt-17160' },
      foto: 'https://medya.example/a.webp',
    })
    expect(onAdet).not.toHaveBeenCalled()
    cleanup()
    depo.adetler.set('VRT-17160', 1)
    ciz()
    const dugme = screen.getByRole('button', { name: /Teklif listesinde/ })
    expect(dugme.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(dugme)
    expect(onSil).toHaveBeenCalledWith('VRT-17160')
  })

  it('MD-17: adet artırılınca ekleme o adetle listeye taşınır', () => {
    ciz()
    fireEvent.click(screen.getByRole('button', { name: /Adedi artır/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Teklif listesine ekle' }))
    expect(ekle).toHaveBeenCalledTimes(1)
    expect(onAdet).toHaveBeenCalledWith('VRT-17160', 2)
  })

  it('MD-20: Karşılaştır kabuk kıyas bağlamını çağırır (sku, adlar, adresler, foto)', () => {
    ciz()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Karşılaştır' }))
    expect(cevir).toHaveBeenCalledWith('VRT-17160', expect.objectContaining({ adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' }, adresler: VERI.adresler }))
  })

  it('MD-22: WhatsApp numarası yoksa stok bağlantısı iletişim konu formuna gider (numara uydurulmaz); varsa ürün adı ve SKU\'lu mesajla; garanti yılı yoksa öğe hiç çizilmez', () => {
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '')
    ciz({ ...VERI, garantiYil: null })
    const yedek = screen.getByRole('link', { name: /Stok ve teslim süresi için sorun/ })
    expect(yedek.getAttribute('href')).toMatch(/\/tr\/iletisim#il-konu$/)
    expect(yedek.getAttribute('href')).not.toContain('wa.me')
    expect(screen.queryByText(/Garanti süresi/)).toBeNull()
    expect(screen.queryByText(/yıl garanti/)).toBeNull()
    cleanup()
    // Süre kaydı varsa (kaynak doğrulanınca) yıl yazılır.
    ciz()
    expect(screen.getByText('2 yıl garanti')).toBeTruthy()
    cleanup()
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '+90 212 555 01 01')
    ciz()
    const bag = screen.getByRole('link', { name: /Stok ve teslim süresi için sorun/ })
    expect(bag.getAttribute('href')).toContain('https://wa.me/902125550101?text=')
    expect(decodeURIComponent(bag.getAttribute('href') ?? '')).toContain('Lineo 100 Quiet (SKU: VRT-17160)')
  })

  it('MD-16: çap seçici birden çok modelde çizilir; seçim o modelin adresine gider', () => {
    ciz()
    fireEvent.click(screen.getByRole('button', { name: /Çap/ }))
    fireEvent.click(screen.getByRole('option', { name: /Ø125/ }))
    expect(itme).toHaveBeenCalledWith('/tr/urunler/vrt-17161')
  })

  it('URN-266: model satırı düğmeleri (teklif, kıyas) basılınca da ham anahtar (⟦) yok; yalnız metin değil etiket/başlık özellikleri de taranır', () => {
    ciz()
    for (const d of screen.getAllByRole('button', { name: 'Teklif listesine ekle' })) fireEvent.click(d)
    for (const c of screen.queryAllByRole('checkbox', { name: 'Karşılaştır' })) fireEvent.click(c)
    const html = document.body.innerHTML
    const i = html.indexOf('⟦')
    expect(i === -1 ? '' : html.slice(Math.max(0, i - 80), i + 60)).toBe('')
    cleanup()
    ciz(VERI, 'en')
    for (const d of screen.getAllByRole('button', { name: /Add to quote list/i })) fireEvent.click(d)
    expect(document.body.innerHTML).not.toContain('⟦')
  })

  it('URN-264: fotoğraflı komşu satırlarında ham anahtar (⟦) yok; satırda "Seri görseli" etiketi çizilmez', () => {
    const foto = (k: ModelKomsusu): ModelKomsusu => ({ ...k, gorsel: 'https://medya.example/k.webp' })
    ciz({ ...VERI, komsular: VERI.komsular.map(foto) })
    expect(document.body.textContent).not.toContain('⟦')
    expect(document.body.textContent).not.toContain('ds.seri-gorseli')
  })

  it('tek modelli seride çap seçici ve "Bu üründeki modeller" yok', () => {
    ciz({ ...VERI, komsular: [VERI.komsular[0] ?? KOMSU('X', 'X', 1, '1')] })
    expect(screen.queryByText(/Ø125/)).toBeNull()
    expect(screen.queryByRole('heading', { level: 2, name: 'Bu üründeki modeller' })).toBeNull()
  })

  it('EN (MD-40/41, EK-1b): Türkçe kalıntı ve ham anahtar yok; başlıklar İngilizce sözlükten', () => {
    ciz(VERI, 'en')
    expect(screen.getByRole('heading', { level: 2, name: /Technical/i })).toBeTruthy()
    expect(document.body.textContent).not.toContain('⟦')
    for (const tr of ['en düşük', 'en yüksek', 'Teknik özellikler', 'Ürün hakkında', 'Sık sorulan']) expect(document.body.textContent).not.toContain(tr)
  })

  it('telefon: kapak, bölüm şeridi ve listeler çizilir; çökmez, tek h1', () => {
    ciz(VERI, 'tr', true)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(document.body.textContent).not.toContain('⟦')
  })

  it('telefon (MD-17/18/25): alt çubukta adet ve "Teklif listesine ekle" çalışır; ekle yüzeyi tektir', () => {
    ciz(VERI, 'tr', true)
    expect(screen.getAllByRole('button', { name: 'Teklif listesine ekle' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /Adedi artır/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Teklif listesine ekle' }))
    expect(ekle).toHaveBeenCalledWith(expect.objectContaining({ sku: 'VRT-17160', adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' } }))
    expect(onAdet).toHaveBeenCalledWith('VRT-17160', 2)
  })

  it('telefon (MD-18): listedeyken alt çubuk "Teklif listesinde" der, ikinci basış çıkarır', () => {
    depo.adetler.set('VRT-17160', 1)
    ciz(VERI, 'tr', true)
    fireEvent.click(screen.getByRole('button', { name: /Teklif listesinde/ }))
    expect(onSil).toHaveBeenCalledWith('VRT-17160')
  })

  it('URN-288: aynı çapta iki model — seçenek "Ø100 mm · KOD" (mm çapın arkasında, kodun değil)', () => {
    const ikinci = { ...KOMSU('VRT-17143', 'Lineo 100 T', 100, '280'), href: '/tr/urunler/vrt-17143' }
    ciz({ ...VERI, komsular: [...VERI.komsular, ikinci] })
    fireEvent.click(screen.getByRole('button', { name: /Çap/ }))
    const secenekler = screen.getAllByRole('option').map((o) => o.textContent ?? '')
    expect(secenekler.some((t) => t.includes('Ø100 mm · VRT-17143'))).toBe(true)
    expect(secenekler.some((t) => /VRT-\d+ mm/.test(t))).toBe(false)
  })

  it('MD-4: ana sayfadan mekân seçilerek gelindiyse konumda "‹ mekân" (ana sayfaya, o mekân seçili); iz başka dildeyse ya da yoksa yok', () => {
    window.sessionStorage.setItem('vh-mekan', JSON.stringify({ id: 'konut', ad: 'Konut', dil: 'tr' }))
    try {
      // Kısa konum (DS uzun zinciri "…"ya katlar): Anasayfa › ‹ Konut › Ürünler › model.
      const kisa = { ...VERI, konum: [{ ad: 'Lineo 100 Quiet' }] }
      ciz(kisa)
      // jsdom'da genişlik ölçülemez: DS konumu katlar; gizli seviyeler menüsü açılır.
      fireEvent.click(screen.getByRole('button', { name: sozluk('tr')['ds.konum-gizli-seviyeler'] ?? '' }))
      const bag = screen.getAllByRole('link', { name: '\u2039 Konut' })[0]
      expect(bag?.getAttribute('href')).toBe('/tr?mekan=konut')
      cleanup()
      ciz({ ...VERI, konum: [{ ad: 'Lineo 100 Quiet' }] }, 'en')
      expect(screen.queryAllByRole('link', { name: '\u2039 Konut' })).toHaveLength(0)
    } finally {
      window.sessionStorage.removeItem('vh-mekan')
    }
  })

  it('MD-16/25: seri çap × motor ise seçici iki eksendir (çap listesi + Motor AC/EC); motor değişince aynı çaplı modelin adresine gider; telefon çipi "Ø100 · AC"', () => {
    const komsular = [
      { ...KOMSU('VRT-1', 'Lineo 100 AC', 100, '260'), motor: 'AC' },
      { ...KOMSU('VRT-2', 'Lineo 100 EC', 100, '270'), motor: 'EC' },
      { ...KOMSU('VRT-3', 'Lineo 125 AC', 125, '320'), motor: 'AC' },
      { ...KOMSU('VRT-4', 'Lineo 125 EC', 125, '330'), motor: 'EC' },
    ]
    ciz({ ...VERI, sku: 'VRT-1', komsular })
    const motorlar = screen.getByRole('radiogroup', { name: 'Motor' })
    expect(within(motorlar).getAllByRole('radio').map((r) => r.textContent)).toEqual(['AC', 'EC'])
    fireEvent.click(within(motorlar).getByRole('radio', { name: 'EC' }))
    expect(itme).toHaveBeenCalledWith('/tr/urunler/vrt-2')
    cleanup()
    ciz({ ...VERI, sku: 'VRT-1', komsular }, 'tr', true)
    expect(screen.getAllByRole('button', { name: /Ø100 · AC/ }).length).toBeGreaterThan(0)
  })

  it('çekmece ve bölüm alt başlığı: "n model · AC" (bu modelin motor türü), başlıkta TAM seri adı; sayı yalnız aynı motorlu modelleri sayar', () => {
    const ac = [{ ...KOMSU('VRT-1', 'Lineo 100 AC', 100, '260'), motor: 'AC', debiSayi: 260 }, { ...KOMSU('VRT-3', 'Lineo 125 AC', 125, '320'), motor: 'AC', debiSayi: 320 }]
    const ec = [{ ...KOMSU('VRT-2', 'Lineo 100 EC', 100, '270'), motor: 'EC', debiSayi: 270 }]
    ciz({ ...VERI, sku: 'VRT-1', komsular: [...ac, ...ec], seriAdi: 'Lineo Quiet', seriTamAdi: 'Lineo Quiet Sessiz Kanal Fanları' })
    expect(document.body.textContent).toContain('2 model · AC')
    expect(document.body.textContent).not.toContain('3 model · ')
  })

  it('MD-54: Sırada ne var? bandında "<Tür>: öteki seriler" satırı (prototip katalog.js:776-781; "bütün N seri" eylemi çizilmez); tür yoksa satır çizilmez', () => {
    const tur = { ad: 'Kanal Tipi Fanlar', href: '/tr/urunler/kanal-tipi-fanlar', seriSayisi: 6, otekiler: [{ slug: 'ca-es', ad: 'CA ES', modelSayisi: 8, href: '/tr/urunler/ca-es' }, { slug: 'ca-in', ad: 'CA-IN-LINE', kisaAd: 'CA-IN', modelSayisi: 3, href: '/tr/urunler/ca-in' }] }
    ciz({ ...VERI, tur })
    expect(screen.getByText('Kanal Tipi Fanlar: öteki seriler')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /CA ES/ }))
    expect(itme).toHaveBeenLastCalledWith('/tr/urunler/ca-es')
    fireEvent.click(screen.getByRole('button', { name: /CA-IN/ }))
    expect(itme).toHaveBeenLastCalledWith('/tr/urunler/ca-in')
    expect(screen.queryByRole('button', { name: /bütün \d+ seri/ })).toBeNull()
    cleanup()
    ciz({ ...VERI, tur: null })
    expect(screen.queryByText(/öteki seriler/)).toBeNull()
  })

  it('URN-410 (AVE-13034): türde öteki seri yoksa "Sırada ne var?" grubun öteki türlerini "<Grup> grubundaki öteki türler" başlığıyla verir (prototip katalog.js:781); öteki tür de yoksa başlık çizilmez', () => {
    const tur = { ad: 'Kanal Isıtıcıları', href: '/tr/urunler/kanal-isiticilari', seriSayisi: 1, otekiler: [] }
    const turler = [{ slug: 'su', ad: 'Sulu Isıtıcılar', href: '/tr/urunler/sulu', modelSayisi: 12, seriler: [] }, { slug: 'el', ad: 'Elektrikli', href: '/tr/urunler/elektrikli', modelSayisi: 1, seriler: [] }]
    render(<Baglamlar mobil={false}><ModelGovdesi dil="tr" veri={{ ...VERI, tur }} grupOtekiTurleri={{ grup: 'Isıtma', turler }} /></Baglamlar>)
    expect(screen.getByText('Isıtma grubundaki öteki türler')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Sulu Isıtıcılar/ }))
    expect(itme).toHaveBeenLastCalledWith('/tr/urunler/sulu')
    expect(screen.queryByText(/öteki seriler/)).toBeNull()
    cleanup()
    ciz({ ...VERI, tur })
    expect(screen.queryByText(/grubundaki öteki türler/)).toBeNull()
  })

  it('telefon (MD-16): çap çipi alttan paneli açar; seçim o modelin adresine gider', () => {
    ciz(VERI, 'tr', true)
    const capCipi = screen.getAllByRole('button', { name: /Ø100/ }).find((b) => b.closest('table') === null)
    if (capCipi === undefined) throw new Error('çap çipi yok')
    fireEvent.click(capCipi)
    expect(screen.getByText('Model seçin')).toBeTruthy()
    expect(document.body.textContent).not.toContain('⟦')
    const secenek = screen.getAllByText(/Ø125/).find((e) => e.closest('table') === null)
    if (secenek === undefined) throw new Error('çap seçeneği yok')
    fireEvent.click(secenek)
    expect(itme).toHaveBeenCalledWith('/tr/urunler/vrt-17161')
  })

  it('telefon (MD-20, MD-45): kapakta ve sayfada Karşılaştır düğmesi yok (prototip ProductCover telefonda çizmez, satır içi liste yok); kıyas "Tümü" çekmecesindeki model satırından kabuk bağlamını çağırır', () => {
    const dortModel = [...VERI.komsular, KOMSU('VRT-17162', 'Lineo 150 Quiet', 150, '400'), KOMSU('VRT-17163', 'Lineo 160 Quiet', 160, '450')]
    ciz({ ...VERI, komsular: dortModel }, 'tr', true)
    // Telefonda pencere 3 model: dördüncü model "Tümü →" ile çekmecede; sayfada hiçbir Karşılaştır düğmesi çizilmez.
    expect(screen.queryAllByRole('checkbox', { name: /Karşılaştır/ })).toHaveLength(0)
    fireEvent.click(screen.getByRole('link', { name: /Ürünün bütün modelleri/ }))
    const kiyaslar = within(screen.getByRole('dialog')).getAllByRole('checkbox', { name: /Karşılaştır/ })
    const satir = kiyaslar[0]
    if (satir === undefined) throw new Error('çekmecedeki model satırında Karşılaştır düğmesi yok')
    fireEvent.click(satir)
    expect(cevir).toHaveBeenCalled()
  })

  it('telefon: tek modelli seride çap çipi yok, ekle ve adet var', () => {
    ciz({ ...VERI, komsular: [VERI.komsular[0] ?? KOMSU('X', 'X', 1, '1')] }, 'tr', true)
    expect(screen.queryByRole('button', { name: /Ø100/ })).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Teklif listesine ekle' })).toHaveLength(1)
  })

  it('telefon (MD-18, gerçek kabuk): alt çubuktan ekleme TeklifKabugu liste deposuna (vh-liste) adet 1 ve adresle yazar', () => {
    window.localStorage.removeItem('vh-liste')
    render(
      <OlcuBaglam.Provider value>
        <TeklifKabugu dil="tr" adresler={{ karsilastir: '/tr/karsilastir' }}>
          <KabukCubugu>
            <ModelGovdesi dil="tr" veri={VERI} />
          </KabukCubugu>
        </TeklifKabugu>
      </OlcuBaglam.Provider>,
    )
    act(() => screen.getByRole('button', { name: 'Teklif listesine ekle' }).click())
    const kayit = JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]') as { sku: string; adet: number }[]
    expect(kayit).toHaveLength(1)
    expect(kayit[0]).toMatchObject({ sku: 'VRT-17160', adet: 1, ad_tr: 'Lineo 100 Quiet', adres_tr: '/tr/urunler/vrt-17160' })
  })

  it('MD-18 (gerçek kabuk): "Teklif listesine ekle" TeklifKabugu liste deposuna (vh-liste) sku, iki dilin adı ve adresiyle, adet 1 yazar', () => {
    window.localStorage.removeItem('vh-liste')
    render(
      <TeklifKabugu dil="tr" adresler={{ karsilastir: '/tr/karsilastir' }}>
        <ModelGovdesi dil="tr" veri={VERI} />
      </TeklifKabugu>,
    )
    const dugme = screen.getAllByRole('button', { name: 'Teklif listesine ekle' })[0]
    if (dugme === undefined) throw new Error('Teklif listesine ekle düğmesi yok')
    act(() => dugme.click())
    const kayit = JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]') as { sku: string; adet: number; ad_tr: string | null; ad_en: string | null; adres_tr?: string; adres_en?: string }[]
    expect(kayit).toHaveLength(1)
    expect(kayit[0]).toMatchObject({
      sku: 'VRT-17160',
      adet: 1,
      ad_tr: 'Lineo 100 Quiet',
      ad_en: 'Lineo 100 Quiet EN',
      adres_tr: '/tr/urunler/vrt-17160',
      adres_en: '/en/products/vrt-17160',
    })
  })

  it('adsız düğme yok: her düğmenin erişilebilir adı dolu', () => {
    ciz()
    const adsiz = screen.getAllByRole('button', { hidden: true }).filter((b) => (b.getAttribute('aria-label') ?? b.getAttribute('title') ?? b.textContent ?? '').trim() === '')
    expect(adsiz.map((b) => b.outerHTML)).toEqual([])
  })

  it('erişilebilirlik: axe ihlali yok', async () => {
    const { container } = ciz()
    expect((await axe(container)).violations).toEqual([])
  })

  it('G-1: ürün bölümleri (Ürün hakkında … SSS) 960 px bölüm sütununda durur, kapak (h1) sütunun dışındadır', () => {
    const { container } = ciz()
    const sutun = container.querySelector('[data-bolum-sutun]') as HTMLElement
    expect(sutun).not.toBeNull()
    const bolumler = [...container.querySelectorAll('[data-bolum]')]
    expect(bolumler.length).toBeGreaterThan(0)
    expect(bolumler.every((b) => sutun.contains(b))).toBe(true)
    expect(sutun.contains(container.querySelector('h1'))).toBe(false)
  })

  it('kapak üstü: yapışkan şerit --kapak-ust kadar yukarı çekilir, altı 20 − sayfa-ara', () => {
    const { container } = ciz()
    const serit = container.querySelector('nav[aria-label="Konum"]')?.closest('[style*="--kapak-ust"]') as HTMLElement | null
    expect(serit).not.toBeNull()
    expect(serit?.style.marginTop).toBe('calc(-1 * var(--kapak-ust))')
    expect(serit?.style.marginBottom).toBe('calc(var(--bosluk-20) - var(--sayfa-ara))')
  })
})

/**
 * Ses bölümü (URN-260, MD-40..44). Beklenen metin ve sayılar şartnamedeki prototip ölçümüdür (Lineo 100 Quiet), kodun ürettiği değerden
 * türetilmez. Kaynak satırı bilerek yoktur: katalog kaynağı okunabilir kolonlarda değil.
 */
describe('ModelGovdesi: Ses bölümü (MD-40..44)', () => {
  const hucre = (bolum: HTMLElement, ad: string) => within(bolum).getByRole('heading', { level: 3, name: new RegExp(ad) })

  it('MD-40: H2 "Ses", sekme ve "En sessizi ... en düşük hızda 22,8 dB(A)." cümlesi', () => {
    ciz()
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    expect(within(bolum).getByRole('heading', { level: 2, name: 'Ses' })).toBeTruthy()
    expect(within(bolum).getByText('En sessizi Lineo 100 Quiet: en düşük hızda 22,8 dB(A).')).toBeTruthy()
    // Sekme: bölüm şeridinde ikinci "Ses" yazısı.
    expect(screen.getAllByText('Ses').length).toBeGreaterThanOrEqual(2)
  })

  it('MD-42: "Ses basıncı Lp" H3 (birim "dB(A)", uzaklık yazılmaz) ve emiş, üfleme, gövde satırları kademe değerleriyle', () => {
    ciz()
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    const baslik = hucre(bolum, 'Ses basıncı Lp')
    expect(baslik.parentElement?.textContent).toContain('dB(A)')
    // Ölçüm uzaklığı modelde saklanmaz; kataloglarda 1, 1,5, 2 ya da 3 m: hiçbir yerde uzaklık yazılmaz.
    expect(bolum.textContent).not.toMatch(/\b3 m\b/)
    for (const d of ['Emiş', 'Üfleme', 'Gövde']) expect(within(bolum).getAllByText(d).length, d).toBeGreaterThanOrEqual(2)
    for (const d of ['22,8', '30,8', '35,3', '22,5', '30,3', '35,1', '16', '23,5', '28,4']) expect(within(bolum).getAllByText(d).length, d).toBeGreaterThan(0)
    expect(within(bolum).queryByText('Ortam')).toBeNull()
  })

  it('MD-43: "Ses gücü Lw" H3 ("dB(A)") ve değerleri; Lw yoksa alt başlık ve tablo çizilmez', () => {
    ciz()
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    expect(hucre(bolum, 'Ses gücü Lw').parentElement?.textContent).toBe('Ses gücü LwdB(A)')
    for (const d of ['40,3', '48,3', '52,8', '47,8', '52,6', '36,5', '44', '48,9']) expect(within(bolum).getAllByText(d).length, d).toBeGreaterThan(0)
    cleanup()
    ciz({ ...VERI, ses: VERI.ses === null ? null : { ...VERI.ses, lw: null } })
    expect(screen.queryByRole('heading', { level: 3, name: /Ses gücü Lw/ })).toBeNull()
    expect(screen.getByRole('heading', { level: 3, name: /Ses basıncı Lp/ })).toBeTruthy()
    expect(document.body.textContent).not.toContain('40,3')
  })

  it('MD-30/31: "Hızlara göre" tablosu sütun başlıkları da en düşük / orta / en yüksek (ses tablosuyla aynı sözcük); çizim varsa ölçü notu "harfler yandaki çizimde", yoksa "mm cinsinden"', () => {
    const kademe = (ad: string, debi: string) => ({ ad, debi, basinc: '88,3', guc: '11', akim: '0,09', devir: '1.455' })
    ciz({ ...VERI, kademeTablosu: [kademe('Min', '150'), kademe('Orta', '200'), kademe('Maks', '260')] })
    const teknik = document.getElementById('k-teknik')
    if (teknik === null) throw new Error('k-teknik bölümü yok')
    expect(within(teknik).getAllByText('en düşük').length).toBeGreaterThan(0)
    expect(within(teknik).getAllByText('en yüksek').length).toBeGreaterThan(0)
    expect(within(teknik).queryByText('Maks')).toBeNull()
    expect(teknik.textContent).toContain('Ölçüler mm cinsinden')
    cleanup()
    const olcu = {
      harf: ['A'],
      birim: 'mm',
      modeller: [{ kod: 'VRT-17160', degerler: { A: 252 } }],
      cizimler: [{ src: 'https://medya.example/olcu/a.png', modeller: ['VRT-17160'] }],
    }
    ciz({ ...VERI, olcu })
    expect(document.getElementById('k-teknik')?.textContent).toContain('Ölçüler mm; harfler yandaki çizimde')
  })

  it('Ses tablosu sütun başlıkları: katalog kademe adları Min/Orta/Maks sözlükten (en düşük / orta / en yüksek); voltaj kademeleri aynen kalır', () => {
    const ses = VERI.ses
    if (ses === null) throw new Error('fikstür')
    ciz({ ...VERI, ses: { ...ses, lp: { ...ses.lp, kolonlar: ['Min', 'Orta', 'Maks'] }, lw: ses.lw === null ? null : { ...ses.lw, kolonlar: ['4 V', '6 V', 'Maks'] } } })
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    expect(within(bolum).getAllByText('en düşük').length).toBeGreaterThan(0)
    expect(within(bolum).getAllByText('en yüksek').length).toBeGreaterThan(0)
    expect(within(bolum).getAllByText('4 V').length).toBeGreaterThan(0)
    expect(within(bolum).queryByText('Maks')).toBeNull()
    expect(within(bolum).getAllByText('orta').length).toBeGreaterThan(0)
  })

  it('Ses tablosu EN: Min/Med/Max kademe adları lowest / medium / highest olur (prototip EN)', () => {
    const ses = VERI.ses
    if (ses === null) throw new Error('fikstür')
    ciz({ ...VERI, ses: { ...ses, lp: { ...ses.lp, kolonlar: ['Min', 'Med', 'Max'] }, lw: null } }, 'en')
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    for (const ad of ['lowest', 'medium', 'highest']) expect(within(bolum).getAllByText(ad).length, ad).toBeGreaterThan(0)
    expect(within(bolum).queryByText('Med')).toBeNull()
  })

  it('MD-44: değer notu bir kez (uzaklık söylemez); kaynak satırı uydurulmaz', () => {
    ciz()
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    expect(within(bolum).getAllByText('Değerler üretici kataloğundan alınmıştır; ses basıncının ölçüm uzaklığı katalogdaki koşula bağlıdır.')).toHaveLength(1)
    expect(bolum.textContent).not.toMatch(/Kaynak|Vortice LINEO/)
  })

  it('MD-41: model satırı açılır; kademe değerleri görünür, teklif düğmesi kabuk liste bağlamına iki dilin adı ve adresiyle yazar; kıyas bağlamı çağrılır', () => {
    ciz()
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    const satir = within(bolum).getByRole('button', { name: /Lineo 100 Quiet/ })
    expect(satir.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(satir)
    expect(satir.getAttribute('aria-expanded')).toBe('true')
    // Açık satır: kademe adı altında değer; "Ürün sayfası" düğmesi yok (model kendi sayfasında).
    expect(within(bolum).queryByText('Ürün sayfası')).toBeNull()
    fireEvent.click(within(bolum).getByRole('button', { name: /^Teklif listesine ekle/ }))
    expect(ekle).toHaveBeenCalledWith({
      sku: 'VRT-17160',
      adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' },
      adresler: { tr: '/tr/urunler/vrt-17160', en: '/en/products/vrt-17160' },
      foto: 'https://medya.example/a.webp',
    })
    fireEvent.click(within(bolum).getByRole('checkbox', { name: 'Karşılaştır' }))
    expect(cevir).toHaveBeenCalledWith('VRT-17160', expect.objectContaining({ adresler: VERI.adresler }))
    fireEvent.click(satir)
    expect(satir.getAttribute('aria-expanded')).toBe('false')
  })

  it('MD-15: kapak ses kutusunun etiketi kademe Lp\'sinden gelen değerde "Ses · Lp" (mesafe bilinmiyorsa mesafesiz, URN-341), tek katalog değerinde yalnız "Ses"', () => {
    const lpli = VERI.kapakDegerleri.map((d) => (d.kod === 'ses' ? { ...d, lp: true as const } : d))
    const { unmount } = ciz({ ...VERI, kapakDegerleri: lpli })
    const lpliSayi = screen.getAllByText('Ses · Lp').length // komşu tablosu da aynı etiketi yazar
    unmount()
    ciz({ ...VERI, kapakDegerleri: VERI.kapakDegerleri.map((d) => (d.kod === 'ses' ? { kod: d.kod, v: d.v, birim: d.birim } : d)) })
    expect(screen.getAllByText('Ses · Lp').length).toBe(lpliSayi - 1)
    expect(document.body.textContent).not.toMatch(/Lp \d/)
  })

  /**
   * Ses ölçüm mesafesi (URN-341): her yüzey (kapak etiketi, komşu tablosu, Ses bölümü başlığı ve hücreleri, değer notu) dört senaryoda: 2 m, 3 m, mesafe boş,
   * karışık mesafe. Sabit "3 m" yoktur; mesafe boşsa hiçbir yerde "N m" yazılmaz; karışıkta başlıkta tek mesafe iddiası olmaz ve mesafe hücrede yazılır.
   */
  describe('ses ölçüm mesafesi (URN-341)', () => {
    type Mesafe = number | null
    const ses = (): NonNullable<ModelSayfaVerisi['ses']> => {
      if (VERI.ses === null) throw new Error('fixture')
      return VERI.ses
    }
    /** Lp tablosu: tek "oda" satırı, üç kademe; her kademenin mesafesi ayrı verilir. */
    const lpTablosu = (m: [Mesafe, Mesafe, Mesafe], kume: NonNullable<ModelSayfaVerisi['ses']>['lp']['mesafe']): NonNullable<ModelSayfaVerisi['ses']>['lp'] => ({
      kolonlar: ['En düşük', 'Orta', 'En yüksek'],
      satirlar: [{ kod: 'oda', degerler: ['22,2', '27', '32,2'], mesafeler: m }],
      mesafe: kume,
    })
    const komsular = (kendi: Mesafe, komsu: Mesafe): ModelKomsusu[] => [
      { ...KOMSU('VRT-17160', 'Lineo 100 Quiet', 100, '260'), tablo: { debi: '260', basinc: '147,1', guc: '27', ses: '32,2', sesMesafe: kendi } },
      { ...KOMSU('VRT-17161', 'Lineo 125 Quiet', 125, '320'), tablo: { debi: '320', basinc: '190', guc: '38', ses: '31,5', sesMesafe: komsu } },
    ]
    const kapak = (mesafe: Mesafe, v = '22,2–32,2'): ModelSayfaVerisi['kapakDegerleri'] => [
      ...VERI.kapakDegerleri.filter((d) => d.kod !== 'ses'),
      { kod: 'ses', v, birim: 'dB(A)', lp: true, ...(mesafe === null ? {} : { mesafe }) },
    ]
    const bolum = (): HTMLElement => {
      const b = document.getElementById('k-ses')
      if (b === null) throw new Error('k-ses bölümü yok')
      return b
    }

    it('2 m: kapak "Ses · Lp 2 m"; komşular 3 m olduğundan satır başlığı iddia etmez ve hücreler kendi mesafesini yazar; Lp başlığı "2 m · dB(A)"; "3 m" hiçbir yerde yok', () => {
      ciz({ ...VERI, kapakDegerleri: kapak(2), komsular: komsular(2, 3), ses: { ...ses(), lp: lpTablosu([2, 2, 2], { tur: 'tek', m: 2 }), emisHizlari: [], emisMesafe: null } })
      expect(screen.getAllByText('Ses · Lp 2 m').length).toBe(1)
      expect(screen.getAllByText('Ses · Lp').length).toBe(1) // komşu tablosunun karışık satır başlığı
      expect(screen.getAllByText('32,2 (2 m)').length).toBeGreaterThan(0)
      expect(screen.getAllByText('31,5 (3 m)').length).toBeGreaterThan(0)
      const b = bolum()
      expect(hucre(b, 'Ses basıncı Lp').parentElement?.textContent).toContain('2 m · dB(A)')
      expect(within(b).getAllByText('Ortam').length).toBeGreaterThanOrEqual(1)
      expect(b.textContent).not.toMatch(/\b3 m\b/)
      expect(b.textContent).not.toMatch(/\(\d+ m\)/) // tek mesafede hücreler mesafesiz, başlık söyler
    })

    it('3 m: komşular da 3 m ise satır başlığı "Ses · Lp 3 m", hücreler mesafesiz', () => {
      ciz({ ...VERI, kapakDegerleri: kapak(3), komsular: komsular(3, 3), ses: { ...ses(), lp: lpTablosu([3, 3, 3], { tur: 'tek', m: 3 }), emisHizlari: [], emisMesafe: null } })
      expect(screen.getAllByText('Ses · Lp 3 m').length).toBe(2) // kapak kartı + komşu satırı
      expect(screen.queryByText('32,2 (3 m)')).toBeNull()
      expect(hucre(bolum(), 'Ses basıncı Lp').parentElement?.textContent).toContain('3 m · dB(A)')
    })

    it('mesafe boş: kapak, komşu satırı ve Ses bölümü hiçbir "N m" yazmaz', () => {
      ciz({ ...VERI, kapakDegerleri: kapak(null), komsular: komsular(null, null), ses: { ...ses(), lp: lpTablosu([null, null, null], { tur: 'yok' }), emisHizlari: [], emisMesafe: null } })
      expect(screen.getAllByText('Ses · Lp').length).toBe(2)
      expect(document.body.textContent).not.toMatch(/Lp \d|\d m\b|\(\d+ m\)/)
      expect(hucre(bolum(), 'Ses basıncı Lp').parentElement?.textContent).not.toMatch(/\bm\b/)
    })

    it('karışık (Lp tablosunda 2 m ve 3 m): başlıkta mesafe iddiası yok, her hücre kendi mesafesini yazar, kapak değeri kendi parçalarının mesafesini söyler', () => {
      ciz({ ...VERI, kapakDegerleri: kapak(null, '22,2 (2 m) · 32,2 (3 m)'), komsular: komsular(2, 3), ses: { ...ses(), lp: lpTablosu([2, 2, 3], { tur: 'karisik' }), emisHizlari: [], emisMesafe: null } })
      const b = bolum()
      expect(hucre(b, 'Ses basıncı Lp').parentElement?.textContent).not.toMatch(/\bm ·/)
      for (const d of ['22,2 (2 m)', '27 (2 m)', '32,2 (3 m)']) expect(within(b).getAllByText(d).length, d).toBeGreaterThan(0)
      expect(screen.getAllByText('Ses · Lp').length).toBeGreaterThanOrEqual(1)
      expect(screen.queryByText('Ses · Lp 2 m')).toBeNull()
      expect(screen.queryByText('Ses · Lp 3 m')).toBeNull()
    })

    it('karışıkta bilinen ve bilinmeyen: yalnız bilinenin mesafesi yazılır', () => {
      ciz({ ...VERI, komsular: komsular(null, 3), ses: { ...ses(), lp: lpTablosu([null, 2, null], { tur: 'karisik' }), emisHizlari: [], emisMesafe: null } })
      expect(within(bolum()).getAllByText('27 (2 m)').length).toBeGreaterThan(0)
      expect(within(bolum()).getAllByText('22,2').length).toBeGreaterThan(0)
      expect(screen.getAllByText('32,2').length).toBeGreaterThan(0)
      expect(screen.getAllByText('31,5 (3 m)').length).toBeGreaterThan(0)
    })

    it('değer notu: ortak mesafe biliniyorsa not onu yazar (SoundTable ve tek kademe notu), bilinmiyorsa uzaklık söylemez', () => {
      ciz({ ...VERI, ses: { ...ses(), emisMesafe: 2 } })
      expect(within(bolum()).getByText('Değerler üretici kataloğundan alınmıştır; ses basıncı 2 m uzaklıkta verilmiştir.')).toBeTruthy()
      cleanup()
      ciz({ ...VERI, ses: { ...ses(), emisMesafe: null } })
      expect(within(bolum()).getByText(/Değerler üretici kataloğundan alınmıştır; ses basıncının ölçüm uzaklığı/)).toBeTruthy()
      expect(bolum().textContent).not.toMatch(/\d m\b/)
    })

    it('EN: mesafe şablonları İngilizce sözlükten ("Sound · Lp 2 m", "Room" = `t.oda`), ham anahtar yok', () => {
      ciz({ ...VERI, kapakDegerleri: kapak(2), komsular: komsular(2, 2), ses: { ...ses(), lp: lpTablosu([2, 2, 2], { tur: 'tek', m: 2 }), emisHizlari: [], emisMesafe: null } }, 'en')
      expect(screen.getAllByText('Sound · Lp 2 m').length).toBe(2)
      expect(within(bolum()).getAllByText('Room').length).toBeGreaterThanOrEqual(1)
      expect(hucre(bolum(), 'Sound pressure Lp').parentElement?.textContent).toContain('2 m · dB(A)')
      expect(document.body.innerHTML).not.toContain('⟦')
    })
  })

  it('Lp tablosu yoksa bölüm ve sekme yok (ses: null)', () => {
    ciz({ ...VERI, ses: null, kapakDegerleri: VERI.kapakDegerleri.filter((d) => d.kod !== 'ses'), komsular: SESSIZ_KOMSULAR })
    expect(document.getElementById('k-ses')).toBeNull()
    expect(screen.queryByRole('heading', { level: 2, name: 'Ses' })).toBeNull()
    expect(screen.queryByText('Ses basıncı Lp')).toBeNull()
    expect(screen.queryByText('Ses gücü Lw')).toBeNull()
    // Sekme de yok: kapak kartı da çıkarıldığı için "Ses" yazısı hiç bulunmaz.
    expect(screen.queryAllByText('Ses')).toEqual([])
  })

  it('tek katalog Lp değeri satırı prototipteki gibi "Ortam" adıyla çizilir (URN-410 ek: sözlük `t.oda`; sabit "3 m" yok, "Katalog değeri" yazılmaz); kademede kaydı olmayan hücre "—"', () => {
    const ses = VERI.ses
    if (ses === null) throw new Error('fixture')
    ciz({ ...VERI, ses: { ...ses, lp: { ...ses.lp, satirlar: [...ses.lp.satirlar, { kod: 'oda', degerler: ['18,5', null, '30,2'], mesafeler: [null, null, null] }] } } })
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    expect(within(bolum).getAllByText('Ortam').length).toBeGreaterThanOrEqual(1)
    expect(within(bolum).queryByText('3 m')).toBeNull()
    expect(within(bolum).queryByText('Katalog değeri')).toBeNull()
    expect(within(bolum).getAllByText('18,5').length).toBeGreaterThan(0)
    expect(within(bolum).getAllByText('—').length).toBeGreaterThanOrEqual(1)
  })

  it('tek kademe: ses ölçeği DS kuralıyla çizilmez ama değer notu bir kez yazılır; emiş kaydı yoksa ölçek ve not yok, tablo kalır', () => {
    const ses = VERI.ses
    if (ses === null) throw new Error('fixture')
    ciz({ ...VERI, ses: { ...ses, emisHizlari: [{ ad: 'En düşük', db: 22.8 }] } })
    let bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    expect(within(bolum).queryByText(/En sessizi/)).toBeNull()
    expect(within(bolum).getAllByText(/Değerler üretici kataloğundan/)).toHaveLength(1)
    cleanup()
    ciz({ ...VERI, ses: { ...ses, emisHizlari: [] } })
    bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    expect(within(bolum).queryByText(/En sessizi/)).toBeNull()
    expect(within(bolum).queryByText(/Değerler üretici kataloğundan/)).toBeNull()
    expect(within(bolum).getByRole('heading', { level: 3, name: /Ses basıncı Lp/ })).toBeTruthy()
  })

  it('EN: başlıklar, cümle ve not İngilizce sözlükten; ham anahtar ve Türkçe kalıntı yok', () => {
    const ses = VERI.ses
    if (ses === null) throw new Error('fixture')
    ciz({ ...VERI, ses: { ...ses, emisHizlari: ses.emisHizlari.map((h) => ({ ...h, ad: 'Lowest' })) } }, 'en')
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    expect(within(bolum).getByRole('heading', { level: 2, name: 'Sound' })).toBeTruthy()
    expect(within(bolum).getByText('Quietest: Lineo 100 Quiet, 22.8 dB(A) at the lowest speed.')).toBeTruthy()
    expect(within(bolum).getByRole('heading', { level: 3, name: /Sound pressure Lp/ })).toBeTruthy()
    expect(within(bolum).getByRole('heading', { level: 3, name: /Sound power Lw/ })).toBeTruthy()
    for (const d of ['Extract', 'Supply', 'Radiated']) expect(within(bolum).getAllByText(d).length, d).toBeGreaterThanOrEqual(1)
    expect(within(bolum).getByText("Values are taken from the manufacturer's catalogue; the measurement distance of the sound pressure follows the catalogue's conditions.")).toBeTruthy()
    for (const tr of ['Emiş', 'Üfleme', 'Gövde', 'Ses basıncı', 'Ses gücü', 'Değerler üretici', 'fısıltı']) expect(bolum.textContent).not.toContain(tr)
    expect(document.body.innerHTML).not.toContain('⟦')
  })

  it('ham anahtar (⟦) yok: iki dilde, masaüstü ve telefon, satır açıkken ve düğmelere basılınca', () => {
    for (const [dil, mobil] of [['tr', false], ['en', false], ['tr', true], ['en', true]] as const) {
      ciz(VERI, dil, mobil)
      const bolum = document.getElementById('k-ses')
      if (bolum === null) throw new Error('k-ses bölümü yok')
      fireEvent.click(within(bolum).getByRole('button', { name: /Lineo 100 Quiet/ }))
      for (const d of within(bolum).getAllByRole('button', { name: /Teklif listesine ekle|Add to quote list/ })) fireEvent.click(d)
      const html = document.body.innerHTML
      const i = html.indexOf('⟦')
      expect(i === -1 ? '' : html.slice(Math.max(0, i - 80), i + 60), `${dil} ${mobil ? 'telefon' : 'masaüstü'}`).toBe('')
      cleanup()
    }
  })

  it('erişilebilirlik: Ses bölümünde axe ihlali yok (satır açıkken de)', async () => {
    const { container } = ciz()
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    fireEvent.click(within(bolum).getByRole('button', { name: /Lineo 100 Quiet/ }))
    expect((await axe(container)).violations).toEqual([])
  }, 30000)
})

/**
 * URN-281 kabul farkları (MD-5/14/21/26/28/46/50/51). Beklenen metinler şartnameyle prototip ölçümünden düz yazıdır (bağımsız kaynak).
 */
describe('ModelGovdesi: katalog kaynak satırı (URN-426, KTL-393; prototip Urun.dc.html:27 sesKaynak, :102 kayNot, :138 not)', () => {
  const KAYNAK_TR = 'Kaynak: Vortice LINEO kataloğu, Mayıs 2026 (193047)'
  const KAYNAK_EN = 'Source: Vortice LINEO catalogue, May 2026 (193047)'

  it('alan doluysa Ses bölümünün en altında 14 px (--size-caption) gövde renginde tek paragraf, Modeller kartında "kaynak · Değerler en yüksek kademede"; boş paragraf payı (data-ek-alt) gerçek paragrafa devredilir', () => {
    ciz({ ...VERI, katalogKaynak: KAYNAK_TR })
    const ses = document.getElementById('k-ses')
    if (ses === null) throw new Error('k-ses bölümü yok')
    const p = within(ses).getByText(KAYNAK_TR)
    expect(p.tagName).toBe('P')
    expect(ses.lastElementChild).toBe(p)
    expect(p.style.fontSize).toBe('var(--size-caption)')
    expect(p.style.lineHeight).toBe('1.5')
    expect(p.style.color).toBe('hsl(var(--text-body))')
    expect(ses.hasAttribute('data-ek-alt')).toBe(false)
    expect(ses.style.paddingBottom).toBe('')
    const modeller = document.getElementById('k-modeller')
    if (modeller === null) throw new Error('k-modeller bölümü yok')
    expect(within(modeller).getByText(`${KAYNAK_TR} · Değerler en yüksek kademede`)).toBeTruthy()
    expect(within(modeller).queryByText('Değerler en yüksek kademede')).toBeNull()
  })

  it('EN: metin EN alanından gelir, ek EN sözlükten ("Values at the highest speed")', () => {
    ciz({ ...VERI, katalogKaynak: KAYNAK_EN }, 'en')
    expect(within(document.getElementById('k-ses') as HTMLElement).getByText(KAYNAK_EN)).toBeTruthy()
    expect(within(document.getElementById('k-modeller') as HTMLElement).getByText(`${KAYNAK_EN} · Values at the highest speed`)).toBeTruthy()
  })

  it('alan yoksa hiçbir kaynak satırı çizilmez ve yerleşim aynı kalır: Ses bölümü son çocuk Lw tablosu, boş paragraf payı (data-ek-alt + alt dolgu) yerinde, Modeller notu yalnız "Değerler en yüksek kademede"', () => {
    ciz()
    const ses = document.getElementById('k-ses')
    if (ses === null) throw new Error('k-ses bölümü yok')
    expect(ses.querySelectorAll(':scope > p')).toHaveLength(0)
    expect(ses.textContent).not.toMatch(/Kaynak:|Source:/)
    expect(ses.hasAttribute('data-ek-alt')).toBe(true)
    expect(ses.style.paddingBottom).toBe('var(--bolum-ic)')
    const modeller = document.getElementById('k-modeller')
    if (modeller === null) throw new Error('k-modeller bölümü yok')
    expect(within(modeller).getByText('Değerler en yüksek kademede')).toBeTruthy()
    expect(modeller.textContent).not.toContain('·  ')
    expect(document.body.textContent).not.toMatch(/Kaynak:|Source:/)
  })

  it('alan boş dizgiyse (ayrıştırıcı normalde `null` verir) yine hiçbir satır çizilmez', () => {
    ciz({ ...VERI, katalogKaynak: '   ' })
    expect(document.body.textContent).not.toMatch(/Kaynak:|Source:/)
    expect(document.getElementById('k-ses')?.hasAttribute('data-ek-alt')).toBe(true)
    expect(within(document.getElementById('k-modeller') as HTMLElement).getByText('Değerler en yüksek kademede')).toBeTruthy()
  })

  it('koşul VERİYE bağlıdır, seri adına değil: Lineo Quiet dışı bir serinin dolu alanı da çizilir', () => {
    ciz({ ...VERI, seriAdi: 'Başka Seri', seriTamAdi: 'Başka Seri', katalogKaynak: 'Kaynak: Başka katalog, 2026' })
    expect(within(document.getElementById('k-ses') as HTMLElement).getByText('Kaynak: Başka katalog, 2026')).toBeTruthy()
    expect(within(document.getElementById('k-modeller') as HTMLElement).getByText('Kaynak: Başka katalog, 2026 · Değerler en yüksek kademede')).toBeTruthy()
  })

  it('Ses verisi olmayan modelde Ses bölümü yoktur, kaynak satırı da yoktur; Modeller kartındaki not yine çizilir', () => {
    ciz({ ...VERI, ses: null, katalogKaynak: KAYNAK_TR })
    expect(document.getElementById('k-ses')).toBeNull()
    expect(within(document.getElementById('k-modeller') as HTMLElement).getByText(`${KAYNAK_TR} · Değerler en yüksek kademede`)).toBeTruthy()
  })

  it('URN-426 ek: Teknik özellikler bölümünün en altında ÜÇÜNCÜ kaynak satırı (prototip k-teknik son paragraf teknikKaynak); alan yoksa satır yok ve boş paragraf payı yerinde', () => {
    ciz({ ...VERI, katalogKaynak: KAYNAK_TR })
    const teknik = document.getElementById('k-teknik')
    if (teknik === null) throw new Error('k-teknik bölümü yok')
    const p = within(teknik).getByText(KAYNAK_TR)
    expect(p.tagName).toBe('P')
    expect(teknik.lastElementChild).toBe(p)
    expect(p.style.fontSize).toBe('var(--size-caption)')
    expect(teknik.hasAttribute('data-ek-alt')).toBe(false)
    expect(teknik.style.paddingBottom).toBe('')
    cleanup()
    ciz()
    const bos = document.getElementById('k-teknik')
    if (bos === null) throw new Error('k-teknik bölümü yok')
    expect(bos.textContent).not.toMatch(/Kaynak:|Source:/)
    expect(bos.hasAttribute('data-ek-alt')).toBe(true)
  })

  it('tek hızlı ses: değer notu yerinde kalır, kaynak satırı en sonda eklenir', () => {
    const ses = VERI.ses
    if (ses === null) throw new Error('fixture')
    ciz({ ...VERI, ses: { ...ses, emisHizlari: [{ ad: 'En düşük', db: 22.8 }] }, katalogKaynak: KAYNAK_TR })
    const bolum = document.getElementById('k-ses')
    if (bolum === null) throw new Error('k-ses bölümü yok')
    expect(within(bolum).getAllByText(/Değerler üretici kataloğundan/)).toHaveLength(1)
    expect(bolum.lastElementChild?.textContent).toBe(KAYNAK_TR)
  })
})

describe('ModelGovdesi: kabul farkları (URN-281)', () => {
  it('MD-14: kapakta "Ø 100 mm" çipi; çapı olmayan modelde çip yok', () => {
    ciz()
    expect(screen.getByText('Ø 100 mm')).toBeTruthy()
    cleanup()
    const capsiz: ModelSayfaVerisi = { ...VERI }
    delete capsiz.cap
    ciz(capsiz)
    expect(screen.queryByText(/Ø \d+ mm/)).toBeNull()
  })

  it('MD-21: "Seçiminiz karşılıyor mu? ↓" fan eğrisi bölümüne kaydırır; eğri yoksa düğme yok', () => {
    // Kaydırma ortak `bolumeKaydir` yardımcısıyla (MD-21: başlık dönerken örtülme düzeltmesi); hedef bölüm olay olarak duyurulur (ham scrollIntoView değil).
    const gidilen: string[] = []
    const dinle = (e: Event) => {
      gidilen[gidilen.length] = (e as CustomEvent<{ id: string }>).detail.id
    }
    window.addEventListener('vh-bolum-git', dinle)
    ciz()
    fireEvent.click(screen.getByRole('button', { name: 'Seçiminiz karşılıyor mu? ↓' }))
    window.removeEventListener('vh-bolum-git', dinle)
    expect(gidilen).toEqual(['k-egri'])
    cleanup()
    ciz({ ...VERI, egri: [] })
    expect(screen.queryByRole('button', { name: 'Seçiminiz karşılıyor mu? ↓' })).toBeNull()
  })

  it('MD-26/28 (URN-402): Ürün hakkında gövdesi editoryal boyutta (17 px) ve 760 okuma genişliğinde; sınır metni kart genişliğini doldurur (prototip Urun.dc.html:24)', () => {
    ciz({ ...VERI, aciklama: 'Radyal fan.', sinir: 'Yalnız kuru ortam.' })
    const aciklama = screen.getByText('Radyal fan.')
    expect(aciklama.style.fontSize).toBe('var(--size-editorial)')
    expect(aciklama.style.maxWidth).toBe('var(--okuma-max)')
    const sinir = screen.getByText('Yalnız kuru ortam.')
    expect(sinir.style.fontSize).toBe('var(--size-editorial)')
    expect(sinir.style.maxWidth).toBe('')
  })

  it('MD-28: "Ne zaman uygun değil" kartı sınır metni varsa çizilir; yoksa kart ve boş başlık yok', () => {
    ciz({ ...VERI, sinir: 'Yağlı ya da aşındırıcı havada kullanmayın.' })
    const kart = document.querySelector('[data-sinir]')
    expect(kart?.textContent).toContain('Ne zaman uygun değil')
    expect(kart?.textContent).toContain('Yağlı ya da aşındırıcı havada kullanmayın.')
    cleanup()
    ciz()
    expect(document.querySelector('[data-sinir]')).toBeNull()
    cleanup()
    // Açıklama yok, sınır var: bölüm ve sekme yine çizilir.
    ciz({ ...VERI, aciklama: null, sinir: 'Yalnız kuru ortam.' })
    expect(screen.getByRole('heading', { level: 2, name: 'Ürün hakkında' })).toBeTruthy()
  })

  it('MD-46: komşu model tablosu 2 kolon, "bu model" vurgusu, dört satır ve en yüksek kademe notu; diğer modelin başlığı onun sayfasına götürür', () => {
    ciz()
    const bolum = document.getElementById('k-modeller')
    if (bolum === null) throw new Error('k-modeller bölümü yok')
    expect(within(bolum).getByText('bu model')).toBeTruthy()
    expect(within(bolum).getByText('Değerler en yüksek kademede')).toBeTruthy() // prototip kayNot: ", katalog tablosundan." kuyruğu atılır (URN-410 ek)
    for (const ad of ['Debi', 'Statik basınç', 'Güç']) expect(within(bolum).getAllByText(ad).length, ad).toBeGreaterThan(0)
    for (const hucre of ['147,1', '190', '35,3']) expect(within(bolum).getAllByText(hucre).length, hucre).toBeGreaterThan(0)
    fireEvent.click(within(bolum).getByRole('button', { name: 'Ø125' }))
    expect(itme).toHaveBeenCalledWith('/tr/urunler/vrt-17161')
    // Bu modelin sütunu kendi sayfasına gitmez.
    itme.mockClear()
    const kendisi = within(bolum).getByRole('button', { name: /^Ø100/ })
    fireEvent.click(kendisi)
    expect(itme).not.toHaveBeenCalled()
  })

  it('MD-50: Aksesuarlar sekmesi ve bölümü her modelde; kayıt yoksa "Bu seri için katalogda aksesuar listesi yok."', () => {
    ciz()
    expect(screen.getByRole('heading', { level: 2, name: 'Aksesuarlar' })).toBeTruthy()
    expect(screen.getByText('Bu seri için katalogda aksesuar listesi yok.')).toBeTruthy()
    cleanup()
    ciz({ ...VERI, aksesuarlar: [{ ad: 'C 1.5', kod: '12966', aciklama: 'Zaman rölesi' }] })
    expect(screen.getByText('C 1.5 · 12966')).toBeTruthy()
    expect(screen.queryByText('Bu seri için katalogda aksesuar listesi yok.')).toBeNull()
    cleanup()
    ciz({ ...VERI, aksesuarlar: [{ ad: 'C5 0.5', aciklama: 'Hız anahtarı' }], aksesuarKaynak: 'Vortice LINEO kataloğu, Mayıs 2026 · s.15, 21' })
    expect(screen.getByText('Vortice LINEO kataloğu, Mayıs 2026 · s.15, 21')).toBeTruthy()
    expect(screen.getByText('C5 0.5')).toBeTruthy()
    cleanup()
    ciz({ ...VERI, aksesuarlar: [], aksesuarSeriDolu: true })
    expect(screen.getByText('Katalogdaki aksesuar listesinde bu model için ürün yok.')).toBeTruthy()
  })

  it('URN-406 madde 5: bölüm içi boşluklar prototipteki `--bolum-ic` jetonudur (masaüstü 16, telefon 10; sabit 16 ya da 8 değil): hakkında, teknik (grup ve Ölçüler bloğu), ses (Lp ve Lw blokları)', () => {
    ciz()
    const gap = (el: Element | null | undefined) => (el as HTMLElement | null | undefined)?.style.gap
    expect(gap(document.getElementById('k-hakkinda'))).toBe('var(--bolum-ic)')
    const teknik = document.getElementById('k-teknik')
    expect(gap(teknik)).toBe('var(--bolum-ic)')
    expect(gap(document.getElementById('k-olculer'))).toBe('var(--bolum-ic)')
    const ses = document.getElementById('k-ses')
    expect(gap(ses)).toBe('var(--bolum-ic)')
    // Lp (ve varsa Lw) blokları: bölümün doğrudan çocukları, H3 başlığı + tablo; boşluk `--bolum-ic` (eski sabit 8 değil).
    const bloklar = [...(ses?.children ?? [])].filter((d) => d.tagName === 'DIV' && d.querySelector('h3') !== null)
    expect(bloklar.length).toBeGreaterThan(0)
    for (const b of bloklar) expect(gap(b), 'ses alt bloğu').toBe('var(--bolum-ic)')
  })

  it('URN-410 madde 1+3: telefon bölüm kuralı (prototip olcu.css:146,149): her üst düzey bölüm üstte ve altta --space-card, bölüm paragrafı gövde boyunda; teknik ve ses sonundaki boş paragraf payı `data-ek-alt` ile hesaplanır (masaüstü stilleri değişmez)', () => {
    ciz()
    const kural = readFileSync(resolve(process.cwd(), 'app/[lang]/(vitrin)/[bolum]/_bilesen/model-govdesi.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\r?\n\s*/g, '')
    // Kural satır içi <style> değil dosyada (jsdom'da belgedeki kural her öğe sorgusunu yavaşlatıyordu): belgede <style> yok.
    expect([...document.querySelectorAll('style')].some((s) => (s.textContent ?? '').includes('data-ek-alt'))).toBe(false)
    // Yalnız telefonda ve yalnız model sayfasının sütunundaki üst düzey bölümlerde (iç `data-bolum` blokları ve masaüstü etkilenmez).
    // Beyaz bant (prototip olcu.css:146-148): kart zemini, çizgiler, kenardan kenara, iç kart düzleşmesi; hepsi token.
    for (const parca of ['background:hsl(var(--surface-card))!important', 'border-top:var(--cizgi-ince) solid hsl(var(--border-hairline))!important', 'border-bottom:var(--cizgi-ince) solid hsl(var(--border-hairline))!important', 'width:calc(100% + 2 * var(--space-page-mobile))!important', 'margin-inline:calc(-1 * var(--space-page-mobile))!important', 'padding:var(--space-card) var(--space-page-mobile)!important', '[data-ic-kart],', '[data-kart]:has(>[data-sinir]){border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important}','[data-ic-kart] [data-vh-tablo-kay]{margin-inline:calc(-1 * var(--space-page-mobile))}']) expect(kural, parca).toContain(parca)
    expect(kural).toContain('[data-olcu="mobil"] main[data-tur="urun"] [data-bolum-sutun]>section[data-bolum]{')
    expect(kural).not.toMatch(/#[0-9a-f]{3,6}|\d+px/i)
    expect(kural).toContain('[data-bolum-sutun]>section[data-bolum][data-ek-alt]{padding-bottom:calc(var(--space-card) + var(--bolum-ic))!important}')
    expect(kural).toContain('section[data-bolum] p{font-size:var(--size-body)!important;line-height:1.55!important;max-width:none!important}')
    expect(kural).not.toMatch(/@media/)
    // Boş paragraf payı yalnız prototipte o paragrafı taşıyan bölümlerde: teknik (veri var) ve ses (üç hızlı); tek hızlı sesin notu zaten çizilir.
    expect(document.getElementById('k-teknik')?.hasAttribute('data-ek-alt')).toBe(true)
    expect(document.getElementById('k-ses')?.hasAttribute('data-ek-alt')).toBe(true)
    for (const id of ['k-hakkinda', 'k-aksesuar', 'k-belge', 'k-sss']) expect(document.getElementById(id)?.hasAttribute('data-ek-alt'), id).toBe(false)
    // Masaüstü satır içi stilleri aynen: dolgu yok, ses ve teknik alt payı --bolum-ic / 16.
    expect((document.getElementById('k-hakkinda') as HTMLElement).style.paddingBlock).toBe('')
    expect((document.getElementById('k-ses') as HTMLElement).style.paddingBottom).toBe('var(--bolum-ic)')
    expect((document.getElementById('k-teknik') as HTMLElement).style.paddingBottom).toBe('var(--bosluk-16)')
    cleanup()
    const ses = VERI.ses
    if (ses === null) throw new Error('örnek veride ses yok')
    ciz({ ...VERI, ses: { ...ses, emisHizlari: [{ ad: 'En düşük', db: 22.8 }] } })
    expect(document.getElementById('k-ses')?.hasAttribute('data-ek-alt')).toBe(false)
    cleanup()
    ciz({ ...VERI, teknik: [] })
    expect(document.getElementById('k-teknik')?.hasAttribute('data-ek-alt')).toBe(false)
  })

  it('URN-410 A: Ses ve Teknik tablo başlığı prototipteki 56 kutu (hücre 56 border-box, düğme satır içi min-height 56\'yı geçersiz kılar); aksi 56 + çizgi 2 = 58 olur', () => {
    ciz()
    const kural = readFileSync(resolve(process.cwd(), 'app/[lang]/(vitrin)/[bolum]/_bilesen/model-govdesi.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\r?\n\s*/g, '')
    // Kuralın hedefi gerçek DOM'da var: ses ve teknik tabloları iç kart içinde, başlık hücresinde sütun düğmesi.
    for (const id of ['k-ses', 'k-teknik']) {
      const bolum = document.getElementById(id) as HTMLElement
      const dugme = bolum.querySelector('[data-ic-kart] thead th > button') as HTMLButtonElement | null
      expect(dugme, id + ' başlık düğmesi').not.toBeNull()
      // Düğmenin satır içi min-height'ı 56: yalnız !important'lı dosya kuralı onu geçer.
      expect(dugme?.style.minHeight, id + ' düğme satır içi min-height').toBe('var(--kontrol-56)')
    }
    expect(kural).toContain('main[data-tur="urun"] [data-ic-kart] thead th{height:var(--kontrol-56);box-sizing:border-box}')
    expect(kural).toContain('main[data-tur="urun"] [data-ic-kart] thead th>button{min-height:calc(var(--kontrol-56) - var(--cizgi-kalin))!important}')
  })

  it('URN-410 madde 4: Ölçüler notu başlıkla aynı satırda (prototip `ek`, tek satır; `alt` ikinci satıra düşüyordu)', () => {
    ciz()
    const baslik = within(document.getElementById('k-teknik') as HTMLElement).getByRole('heading', { level: 3, name: 'Ölçüler' })
    const not = within(baslik.parentElement as HTMLElement).getByText('Ölçüler mm cinsinden')
    expect(not.tagName).toBe('SPAN')
    expect(not.style.whiteSpace).toBe('nowrap')
    // Not başlığın kardeşidir (aynı satır kabında); başlık kabının dışında ayrı bir alt satır değildir.
    expect(not.parentElement).toBe(baslik.parentElement)
  })

  it('URN-410 madde 2: "Sırada ne var?" bandı bölüm sütunuyla aynı kabın çocuğudur; aralarındaki boşluk --sayfa-ara (masaüstü 56, telefon 24), sayfa kabının gap-block\'u (30) değil', () => {
    ciz()
    const sss = document.getElementById('k-sss') as HTMLElement
    const sutun = sss.closest('[data-bolum-sutun]') as HTMLElement
    const bant = screen.getByRole('heading', { level: 2, name: 'Sırada ne var?' }).closest('section, div[data-sirada], div') as HTMLElement
    const kap = sutun.parentElement as HTMLElement
    expect(kap.style.gap).toBe('var(--sayfa-ara)')
    expect(kap.contains(bant)).toBe(true)
    // Bant, sütunun kardeşi olan bir alt ağaçta: sayfa kabına (main > div) doğrudan çocuk değil.
    const sayfaIci = document.querySelector('main#icerik > div') as HTMLElement
    expect(kap.parentElement).toBe(sayfaIci)
    expect([...sayfaIci.children].some((c) => c.contains(bant) && c !== kap)).toBe(false)
  })

  it('MD-50 düzeni (prototip Urun.dc.html:30): liste üstte ince çizgi, kalemler arası boşluk yok, kalem 12 dolgu ve alt çizgi, bölüm boşluğu --bolum-ic', () => {
    ciz({ ...VERI, aksesuarlar: [{ ad: 'C5 0.5', aciklama: 'Hız anahtarı' }, { ad: 'C 1.5', kod: '12966' }] })
    const bolum = document.getElementById('k-aksesuar')
    expect(bolum?.style.gap).toBe('var(--bolum-ic)')
    const liste = bolum?.querySelector('ul')
    expect(liste?.style.borderTop).toContain('var(--cizgi-ince)')
    expect(liste?.style.gap).toBe('')
    const kalem = liste?.querySelector('li')
    expect(kalem?.style.padding).toBe('var(--bosluk-12) 0')
    expect(kalem?.style.borderBottom).toContain('var(--cizgi-ince)')
    expect(document.getElementById('k-belge')?.style.gap).toBe('var(--bolum-ic)')
    cleanup()
    ciz()
    expect(screen.getByText('Bu seri için katalogda aksesuar listesi yok.').style.fontSize).toBe('var(--size-body-small)')
  })

  it('EN model adı marka önekiyle gelirse kapak markayı iki kez yazmaz (h1 ve görsel alt metni); TR öneksiz ad aynen', () => {
    ciz({ ...VERI, ad: 'Vortice Lineo 100 Quiet', marka: { ad: 'Vortice' } }, 'en')
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).not.toMatch(/Vortice\s+Vortice/)
    expect(h1.textContent?.replace(/\s+/g, ' ').trim()).toBe('Vortice Lineo 100 Quiet')
    cleanup()
    ciz({ ...VERI, ad: 'Lineo 100 Quiet', marka: { ad: 'Vortice' } }, 'tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent?.replace(/\s+/g, ' ').trim()).toBe('Vortice Lineo 100 Quiet')
  })

  it('MD-51: Belgeler bölümü her modelde; "Henüz yok" türleri ve "Belge iste →" destek adresine (konu=belge) bağlanır', () => {
    ciz()
    const bolum = document.getElementById('k-belge')
    if (bolum === null) throw new Error('k-belge bölümü yok')
    expect(within(bolum).getByRole('heading', { level: 2, name: 'Belgeler' })).toBeTruthy()
    expect(within(bolum).getByText('Henüz yok: Kataloglar, Teknik föyler, CAD çizimleri, Uygunluk beyanları, Kurulum kılavuzları')).toBeTruthy()
    const bag = within(bolum).getByRole('link', { name: 'Belge iste →' })
    expect(bag.getAttribute('href')).toBe('/tr/destek?konu=belge&model=VRT-17160')
    // Sekmeler: Aksesuarlar ve Belgeler bölüm şeridinde de var (başlık + sekme).
    expect(screen.getAllByText('Belgeler').length).toBeGreaterThanOrEqual(2)
    expect(document.body.textContent).not.toContain('⟦')
  })

  describe('URN-352: Belgeler bölümü serinin kataloğunu PDF indirme satırı yapar (prototip Urun.dc.html:73-77)', () => {
    const KOK = 'https://katalog.venthub.com.tr'
    const LINEO_PDF = `${KOK}/vortice/Doc_Pubblicita_Lineo_Range_193047.pdf`

    it('(1) kataloğu olan seri: ad, sayfa, boy ve PDF adresi; altında yalnız eksik türler (TR sayfada İngilizce etiketi, 3)', () => {
      vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', KOK)
      ciz({ ...VERI, seriSlug: 'vortice-lineo-quiet' })
      const bolum = document.getElementById('k-belge')
      if (bolum === null) throw new Error('k-belge bölümü yok')
      const satir = bolum.querySelector('[data-belge-katalog]')
      expect(satir?.textContent).toContain('Kataloglar · Lineo · 40 sayfa · İngilizce')
      const bag = within(bolum).getByRole('link', { name: 'İndir · PDF · 4,8 MB' })
      expect(bag.getAttribute('href')).toBe(LINEO_PDF)
      // Eksik türlerde Kataloglar yok; föy, CAD, uygunluk ve kılavuz hâlâ "Belge iste".
      expect(within(bolum).getByText('Henüz yok: Teknik föyler, CAD çizimleri, Uygunluk beyanları, Kurulum kılavuzları')).toBeTruthy()
      expect(within(bolum).getByRole('link', { name: 'Belge iste →' }).getAttribute('href')).toBe('/tr/destek?konu=belge&model=VRT-17160')
    })

    it('(3) EN sayfada İngilizce PDF için dil etiketi yoktur; sayfa ve boy İngilizce yazımla', () => {
      vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', KOK)
      ciz({ ...VERI, seriSlug: 'vortice-lineo-quiet' }, 'en')
      const bolum = document.getElementById('k-belge')
      if (bolum === null) throw new Error('k-belge bölümü yok')
      expect(bolum.querySelector('[data-belge-katalog]')?.textContent).toContain('Catalogs · Lineo · 40 pages')
      expect(bolum.querySelector('[data-belge-katalog]')?.textContent).not.toContain('English')
      expect(within(bolum).getByRole('link', { name: 'Download · PDF · 4.8 MB' }).getAttribute('href')).toBe(LINEO_PDF)
    })

    it('(2) kataloğu olmayan seri (dizinde yok) ve PDF\'i olmayan seri: indirme satırı yok, Kataloglar eksik türlerde kalır', () => {
      vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', KOK)
      // Hâl 1: seri gerçek dizinde yok. Hâl 2: dizinde satırı var ama PDF anahtarı yok (testin kendi sahte satırı; gerçek seriye bağlanmaz).
      const pdfsizSatir = { aile: 'pdfsiz-aile', ad: 'Pdfsiz', marka: 'SEAT', sayfaSayisi: null, diller: ['en'], seriler: ['pdfsiz-serisi'], kapak: null, katmanli: false, pdf: null, mb: null, baski: null, durum: 'eski', dosyaAdi: null }
      for (const [seriSlug, ham] of [['seri-yok-x', null], ['pdfsiz-serisi', [pdfsizSatir]]] as const) {
        sahteDizin.ham = ham
        ciz({ ...VERI, seriSlug })
        const bolum = document.getElementById('k-belge')
        if (bolum === null) throw new Error('k-belge bölümü yok')
        expect(bolum.querySelector('[data-belge-katalog]'), seriSlug).toBeNull()
        expect(within(bolum).getByText('Henüz yok: Kataloglar, Teknik föyler, CAD çizimleri, Uygunluk beyanları, Kurulum kılavuzları'), seriSlug).toBeTruthy()
        cleanup()
      }
      sahteDizin.ham = null
    })

    it('(5) KTL-358: JET ve Storm artık SEAT broşürüne bağlı, indirme satırı çıkar', () => {
      vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', KOK)
      for (const seriSlug of ['jet-serisi', 'storm-serisi']) {
        ciz({ ...VERI, seriSlug })
        const bolum = document.getElementById('k-belge')
        if (bolum === null) throw new Error('k-belge bölümü yok')
        expect(bolum.querySelector('[data-belge-katalog]'), seriSlug).not.toBeNull()
        expect(within(bolum).getByRole('link', { name: /İndir · PDF/ }).getAttribute('href'), seriSlug).toBe(`${KOK}/seat/seat-brochure-2024-11.pdf`)
        cleanup()
      }
    })

    it('(4) PDF kökü yapılandırılmamışsa seri eşleşse de satır çizilmez, adres uydurulmaz (eski davranış)', () => {
      vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', '')
      ciz({ ...VERI, seriSlug: 'vortice-lineo-quiet' })
      const bolum = document.getElementById('k-belge')
      if (bolum === null) throw new Error('k-belge bölümü yok')
      expect(bolum.querySelector('[data-belge-katalog]')).toBeNull()
      expect(within(bolum).getByText('Henüz yok: Kataloglar, Teknik föyler, CAD çizimleri, Uygunluk beyanları, Kurulum kılavuzları')).toBeTruthy()
    })
  })

  it('MD-26: adreste bulucu seçimi varsa "Seçiminiz" şeridi ve çipleri; seçim kalkınca şerit kapanır; seçim yoksa şerit çizilmez', () => {
    ciz()
    expect(screen.queryByText('Seçiminiz')).toBeNull()
    cleanup()
    arama.b = '~motor.AC~cap.100'
    ciz()
    expect(screen.getAllByText('Seçiminiz').length).toBeGreaterThan(0)
    expect(screen.getByText('✕ Ø100 mm')).toBeTruthy()
    fireEvent.click(screen.getByText('✕ Ø100 mm'))
    expect(screen.queryByText('✕ Ø100 mm')).toBeNull()
    expect(screen.getByText('← Seçiminize dön')).toBeTruthy()
  })

  it('MD-26: telefonda şerit çizilmez', () => {
    arama.b = '~cap.100'
    ciz(VERI, 'tr', true)
    expect(screen.queryByText('← Seçiminize dön')).toBeNull()
  })

  it('EN: yeni bölümler İngilizce, Türkçe kalıntı ve ham anahtar yok', () => {
    ciz({ ...VERI, sinir: 'Do not use in oily air.', garantiYil: null }, 'en')
    expect(document.body.textContent).not.toContain('⟦')
    expect(screen.getByRole('heading', { level: 2, name: 'Accessories' })).toBeTruthy()
    expect(screen.queryByText(/Warranty/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Request a document →' }).getAttribute('href')).toBe('/en/support?konu=belge&model=VRT-17160')
    expect(document.querySelector('[data-sinir]')?.textContent).toContain('When it is not the right choice')
  })

  it('URN-352: telefonda "Bu ürün için bize ulaşın" konuyu hazır cümleyle (ds.urun-hizli-iletisim) açar; yalnız model adı gitmez (prototip Urun.dc.html:106)', () => {
    const konular: string[] = []
    const dinle = (e: Event) => {
      const d = (e as CustomEvent<{ konu?: string } | null>).detail
      konular[konular.length] = d?.konu ?? ''
    }
    window.addEventListener('vh-ulas-ac', dinle)
    ciz(VERI, 'tr', true)
    fireEvent.click(screen.getByRole('link', { name: sozluk('tr')['ds.urun-ulas'] }))
    cleanup()
    ciz(VERI, 'en', true)
    fireEvent.click(screen.getByRole('link', { name: sozluk('en')['ds.urun-ulas'] }))
    window.removeEventListener('vh-ulas-ac', dinle)
    expect(konular).toEqual(['Merhaba, Lineo 100 Quiet için bilgi almak istiyorum.', 'Hello, I would like information about Lineo 100 Quiet.'])
  })
})

describe('ModelBulunamadi (MD-56, EK-1d)', () => {
  it.each([
    ['tr', 'Model bulunamadı', 'Bu adresteki model bulunamadı. Ürünler sayfasından ya da aramadan seçin.', 'Ürünler', '/tr/urunler'],
    ['en', 'Model not found', 'The model at this address was not found. Choose one from Products or search.', 'Products', '/en/products'],
  ] as const)('%s: başlık, mesaj ve tek çıkış "Ürünler"', (dil, baslik, mesaj, cikis, adres) => {
    render(<ModelBulunamadi dil={dil} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(baslik)
    expect(screen.getByText(mesaj)).toBeTruthy()
    expect(screen.getByRole('link', { name: cikis }).getAttribute('href')).toBe(adres)
    expect(document.body.textContent).not.toContain('⟦')
  })

})

describe('URN-329: geçiş günü şalteri (VENTHUB_YAYIN=canli) model sayfasında verisiz üç bölümü gizler', () => {
  /** Üç bölümün verisi yok: açıklama ve sınır boş, ölçü yok, SSS yok. Teknik özellikler (kademe ve gruplar) durur. */
  const VERISIZ: ModelSayfaVerisi = { ...VERI, aciklama: null, sinir: null, olculer: [], sss: [] }
  const BOLUMLER = ['k-hakkinda', 'k-olculer', 'k-sss'] as const
  /** Şerit çipi bölüm gövdesinin dışında, bölüm adını taşıyan düğüm ya da bağlantıdır. */
  const seritteVar = (ad: string): boolean =>
    [...document.querySelectorAll('a, button, span')].some((e) => e.closest('section[data-bolum]') === null && e.closest('[data-bolum]') === null && (e.textContent ?? '').trim() === ad)
  const bosParagraf = (): number => document.querySelectorAll('[data-bos]').length

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('şalter açık, üç bölüm de verisiz (Ölçüler teknik özelliklerin içinde): kimlik, başlık ve "—" yok; şeritte bağlantıları da yok; teknik ve öteki bölümler durur', () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    ciz(VERISIZ)
    for (const id of BOLUMLER) expect(document.getElementById(id), id).toBeNull()
    expect(bosParagraf()).toBe(0)
    expect(screen.queryByRole('heading', { name: 'Ürün hakkında' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Ölçüler' })).toBeNull()
    for (const ad of ['Ürün hakkında', 'Ölçüler', 'Sık sorulan sorular']) expect(seritteVar(ad), ad).toBe(false)
    expect(document.getElementById('k-teknik')).not.toBeNull()
    expect(document.getElementById('k-modeller')).not.toBeNull()
    expect(seritteVar('Teknik özellikler')).toBe(true)
  })

  it('şalter açık, teknik özellik bölümü yokken (yalnız bağımsız Ölçüler): verisiz Ölçüler bölümü de çizilmez', () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    ciz({ ...VERISIZ, teknik: [], kademeTablosu: [] })
    expect(document.getElementById('k-teknik')).toBeNull()
    for (const id of BOLUMLER) expect(document.getElementById(id), id).toBeNull()
    expect(seritteVar('Ölçüler')).toBe(false)
  })

  it('şalter açık, veri var: üç bölüm ve şerit bağlantıları bugünkü gibi (değişmez)', () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    ciz()
    for (const id of BOLUMLER) expect(document.getElementById(id), id).not.toBeNull()
    expect(document.getElementById('k-hakkinda')?.textContent).toContain('Sessiz çalışan karışık akışlı kanal fanı.')
    expect(document.getElementById('k-olculer')?.textContent).toContain('294,5')
    expect(document.querySelectorAll('#k-sss details, #k-sss [data-soru], #k-sss button').length).toBeGreaterThan(0)
    for (const ad of ['Ürün hakkında', 'Ölçüler', 'Sık sorulan sorular']) expect(seritteVar(ad), ad).toBe(true)
  })

  it('şalter açık, yalnız sınır notu var: "Ürün hakkında" çizilir (açıklama olmadan da veri sayılır)', () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    ciz({ ...VERISIZ, sinir: 'Yağ buharlı ortamda kullanılmaz.' })
    expect(document.getElementById('k-hakkinda')?.textContent).toContain('Yağ buharlı ortamda kullanılmaz.')
    expect(seritteVar('Ürün hakkında')).toBe(true)
  })

  it('şalter kapalı (önizleme) da canlıyla aynı: verisiz üç bölüm ve şerit bağlantıları yok (OPS 24 Aralık, prototip kuralı)', () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    ciz(VERISIZ)
    for (const id of BOLUMLER) expect(document.getElementById(id), id).toBeNull()
    expect(bosParagraf()).toBe(0)
    for (const ad of ['Ürün hakkında', 'Ölçüler', 'Sık sorulan sorular']) expect(seritteVar(ad), ad).toBe(false)
  })
})

void act
