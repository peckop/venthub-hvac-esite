import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { GrupGovdesi, type GrupSayfaVerisi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/grup-govdesi'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { GrupIcerigi } from './grup'
import { modelListesiMetni } from './grup-metin'

/**
 * Ürün grubu gövdesi (TSR-150 GR): sahte olan yalnız veri; sözlük, rota tablosu ve DS çizimi GERÇEKTİR. Beklenen metinler bilerek düz
 * yazıdır (bağımsız kaynak: şartname ölçümleri ve prototip sözlüğü).
 */

const ICERIK: GrupIcerigi = {
  id: 'k-ticari',
  kod: 'ticari-fan',
  ad: 'Ticari ve Endüstriyel Fanlar',
  tanim: 'Ticari binalar için fanlar.',
  kapakFoto: '/g/kanal.png',
  turSayisi: 2,
  modelSayisi: 3,
  sutunlar: ['debi', 'basinc', 'ses'],
  turAdlari: { 'k-kanal': 'Kanal Tipi Fanlar', 'k-aksiyel': 'Aksiyel Fanlar', 'k-ticari': 'Ticari ve Endüstriyel Fanlar' },
  turler: [
    {
      id: 'k-kanal', kod: 'duct-fans', slug: 'kanal-tipi-fanlar', ad: 'Kanal Tipi Fanlar', href: '/tr/urunler/kanal-tipi-fanlar', foto: '/g/kanal.png', modelSayisi: 2, markalar: 'Vortice · AVenS',
      seriler: [{ slug: 'punto-evo', ad: 'Punto Evo', marka: 'Vortice', modelSayisi: 2 }],
    },
    { id: 'k-aksiyel', kod: 'axial-industrial-fans', slug: 'aksiyel-fanlar', ad: 'Aksiyel Fanlar', modelSayisi: 1, markalar: '', seriler: [] },
  ],
  ilgili: [],
  modeller: [
    { sku: 'S-1', ad: 'Punto 100', marka: 'Vortice', marka_suz: 'Vortice', seri: 'Punto Evo', tur: 'k-kanal', degerler: [{ v: '95', birim: 'm³/h' }, { v: null }, { v: '31,5', birim: 'dB(A)' }], adlar: { tr: 'Punto 100', en: 'Punto 100 EN' }, adresler: { tr: '/tr/urunler/punto-100-p-s-1', en: '/en/products/punto-100-p-s-1' } },
    { sku: 'S-2', ad: 'Punto 120', marka: 'AVenS', marka_suz: 'AVenS', seri: 'Punto Evo', tur: 'k-kanal', degerler: [{ v: '120', birim: 'm³/h' }, { v: null }, { v: null }], adlar: { tr: 'Punto 120', en: null }, adresler: { tr: null, en: null } },
    { sku: 'S-3', ad: 'Aksiyel 1', marka: 'Vortice', marka_suz: 'Vortice', seri: 'Ax', tur: 'k-aksiyel', degerler: [{ v: null }, { v: null }, { v: null }], adlar: { tr: 'Aksiyel 1', en: null }, adresler: { tr: null, en: null } },
  ],
  sss: [{ soru: 'Hangi fanı seçmeliyim?', cevap: 'Debi ve basınca bakın.' }],
}
const VERI: GrupSayfaVerisi = { icerik: ICERIK, agac: { dugumler: [], bulunulan: '' }, bulucu: null, adres: '/tr/urunler/fanlar' }

/** Adres sorgusu (`?marka=`): markalar sayfasındaki grup çipinin hedefi (MK-10). */
const sorgu = vi.hoisted(() => ({ deger: '' }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(sorgu.deger), useRouter: () => ({ push: () => undefined }) }))
beforeEach(() => {
  sorgu.deger = ''
})

function ciz(mobil: boolean, veri: GrupSayfaVerisi = VERI, dil: 'tr' | 'en' = 'tr') {
  return render(
    <OlcuBaglam.Provider value={mobil}>
      <GrupGovdesi dil={dil} veri={veri} />
    </OlcuBaglam.Provider>,
  )
}

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

describe('GrupGovdesi', () => {
  it('URN-266: ham anahtar (⟦) yok: görünür metin, aria-label, title ve alt dahil; teklif/kıyas düğmelerine basıldıktan sonra da (iki dil, iki ölçü)', () => {
    // Teklif düğmesi 1,4 sn'lik "eklendi" zamanlayıcısı kurar; sahte zamanlayıcı olmazsa test bitince ortam kapanmış olarak tetiklenir (CI: window is not defined).
    vi.useFakeTimers()
    try {
      for (const dil of ['tr', 'en'] as const) {
        for (const mobil of [false, true]) {
          ciz(mobil, VERI, dil)
          for (const d of screen.queryAllByRole('button', { name: /ekle|add to/i })) fireEvent.click(d)
          for (const c of screen.queryAllByRole('checkbox', { name: /Karşılaştır|Compare/i })) fireEvent.click(c)
          const html = document.body.innerHTML
          const i = html.indexOf('⟦')
          expect(i === -1 ? '' : html.slice(Math.max(0, i - 80), i + 60), `${dil} ${mobil ? 'mobil' : 'masaüstü'}`).toBe('')
          cleanup()
        }
      }
    } finally {
      vi.clearAllTimers()
      vi.useRealTimers()
    }
  })

  it('masaüstü: tek h1 grup adı, alt satır "2 ürün türü · 3 model", tanım, kırıntıda grup adı', () => {
    ciz(false)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Ticari ve Endüstriyel Fanlar' })).toBeTruthy()
    expect(screen.getByText('2 ürün türü · 3 model')).toBeTruthy()
    expect(screen.getByText('Ticari binalar için fanlar.')).toBeTruthy()
  })

  it('URN-189 (TSR-308, prototip FAQ otoBaglanti): SSS cevabında adı geçen tür/seri/grup (ağaçtaki adlar) bağlantı olur; sayfanın kendi adı bağlanmaz; adres ağaçtan gelir', () => {
    const sss = [{ soru: 'Banyo için hangi fan uygundur?', cevap: 'Duvara takılan banyo fanları nem sensörlüdür. Ticari ve Endüstriyel Fanlar bu grupta değildir; ürünler sayfasına bakın.' }]
    const veri: GrupSayfaVerisi = {
      ...VERI,
      icerik: { ...ICERIK, sss },
      agac: {
        bulunulan: 'g:ticari',
        dugumler: [
          {
            id: 'urunler',
            ad: 'Ürünler',
            seviye: 'urunler',
            href: '/tr/urunler',
            cocuklar: [
              { id: 'g:ticari', ad: 'Ticari ve Endüstriyel Fanlar', seviye: 'urun-grubu', href: '/tr/urunler/ticari-fanlar' },
              { id: 't:banyo', ad: 'Banyo Fanları', seviye: 'urun-turu', href: '/tr/urunler/banyo-fanlari' },
            ],
          },
        ],
      },
    }
    ciz(false, veri)
    // Cevap kapalı satırda sunucu çıktısında durur (SEO) ama erişilebilirlik ağacından gizlidir: `hidden` ile aranır. Ağaç da aynı adları bağlantı çizdiğinden arama SSS bölümüyle sınırlıdır.
    const sssBolumu = document.getElementById('k-sss') as HTMLElement
    const baglanti = within(sssBolumu).getByRole('link', { name: 'banyo fanları', hidden: true })
    expect(baglanti.getAttribute('href')).toBe('/tr/urunler/banyo-fanlari')
    // Bulunulan grubun adı kendine bağlanmaz; "Ürünler" kökü alınmaz (her "ürünler" sözcüğünü bağlardı).
    expect(within(sssBolumu).queryAllByRole('link', { hidden: true }).map((a) => a.textContent)).toEqual(['banyo fanları'])
  })

  it('URN-189: ağaç boşsa SSS düz metin kalır (bağlantı uydurulmaz)', () => {
    const sss = [{ soru: 'Banyo için hangi fan uygundur?', cevap: 'Duvara takılan banyo fanları nem sensörlüdür.' }]
    ciz(false, { ...VERI, icerik: { ...ICERIK, sss } })
    const sssBolumu = document.getElementById('k-sss') as HTMLElement
    expect(within(sssBolumu).queryAllByRole('link', { hidden: true })).toHaveLength(0)
    expect(within(sssBolumu).getByText(/Duvara takılan banyo fanları/)).toBeTruthy()
  })

  it('GR-67: alt kategorisi olmayan grupta (doğrudan bağlı seri) alt satır "0 ürün türü" demez, yalnız model sayısını yazar; model listesi dolu', () => {
    const jet: GrupIcerigi = { ...ICERIK, turSayisi: 0, turler: [], modelSayisi: 3 }
    ciz(false, { ...VERI, icerik: jet })
    expect(screen.queryByText(/0 ürün türü/)).toBeNull()
    expect(screen.getAllByText('3 model').length).toBeGreaterThan(0)
    expect(screen.getByText('Punto 100')).toBeTruthy()
    cleanup()
    ciz(false, { ...VERI, icerik: { ...jet, modelSayisi: 1, modeller: jet.modeller.slice(0, 1) } })
    expect(screen.getAllByText('1 model').length).toBeGreaterThan(0)
    cleanup()
    ciz(false, { ...VERI, icerik: jet }, 'en')
    expect(screen.getAllByText('3 models').length).toBeGreaterThan(0)
  })

  it('masaüstü varsayılanı Kart: tür kartları gerçek bağlantı; panel kapalı, karta basınca açılır ve seri kartı gelir', () => {
    ciz(false)
    expect(screen.getByRole('heading', { level: 2, name: 'Ürün türleri' })).toBeTruthy()
    const kart = screen.getByRole('link', { name: /Kanal Tipi Fanlar/ })
    expect(kart.getAttribute('href')).toBe('/tr/urunler/kanal-tipi-fanlar')
    expect(screen.queryByRole('heading', { level: 3, name: /Kanal Tipi Fanlar/ })).toBeNull()
    fireEvent.click(kart)
    // Seri adı model satırlarında da geçtiği için panel başlığı (h3) açılışı ölçer.
    expect(screen.getByRole('heading', { level: 3, name: /Kanal Tipi Fanlar/ })).toBeTruthy()
  })

  it('telefon varsayılanı Liste: tür satırı kapalı gelir, açılınca seri satırı ve "Tümü →" bağlantısı görünür', () => {
    ciz(true)
    // Telefonda liste açık başlar: tür çipi de aynı adı taşır, açılır satır aria-expanded ile ayrılır.
    const satir = screen.getAllByRole('button', { name: /Kanal Tipi Fanlar/ }).find((b) => b.hasAttribute('aria-expanded'))
    if (satir === undefined) throw new Error('Tür satırı yok')
    expect(satir.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(satir)
    expect(satir.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('link', { name: /Tümü →/ }).getAttribute('href')).toBe('/tr/urunler/kanal-tipi-fanlar')
  })

  it('görünüm tercihi yerel kayda yazılır (vh-tur-gorunum-3) ve ölçü varsayılanını ezer', () => {
    ciz(false)
    fireEvent.click(screen.getByRole('button', { name: 'Liste' }))
    expect(window.localStorage.getItem('vh-tur-gorunum-3')).toBe('liste')
    expect(screen.getByRole('button', { name: /Kanal Tipi Fanlar/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Liste' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('SSS: yalnız sorusu olan grupta çizilir, cevap kapalıyken DOM\'da', () => {
    ciz(false)
    expect(screen.getByText('Sık sorulan sorular')).toBeTruthy()
    expect(screen.getByText('Hangi fanı seçmeliyim?')).toBeTruthy()
    expect(screen.getByText('Debi ve basınca bakın.')).toBeTruthy()
    cleanup()
    ciz(false, { ...VERI, icerik: { ...ICERIK, sss: [] } })
    expect(screen.queryByText('Sık sorulan sorular')).toBeNull()
  })

  it('model listesi: "Tüm modeller" başlığı, açılışta kapalı; satırlar DOM\'da, sütun başlıkları sözlükten', () => {
    ciz(false)
    const baslik = screen.getByRole('button', { name: /Tüm modeller/ })
    expect(baslik.getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('Punto 100')).toBeTruthy()
    fireEvent.click(baslik)
    expect(baslik.getAttribute('aria-expanded')).toBe('true')
  })

  it('"Teklif listesine ekle" kabuğun liste deposuna (vh-liste) yazar: sku, iki dilin adı ve adresi, adet 1; kabuk yokken çökmez', () => {
    // Kabuk yok: düğme çizilir, tıklama çökmez.
    ciz(false)
    fireEvent.click(screen.getByRole('button', { name: /Tüm modeller/ }))
    cleanup()
    render(
      <TeklifKabugu dil="tr" adresler={{ karsilastir: '/tr/karsilastir' }}>
        <GrupGovdesi dil="tr" veri={VERI} />
      </TeklifKabugu>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Tüm modeller/ }))
    const ekle = screen.getAllByRole('button', { name: /Teklif listesine ekle/ })[0]
    if (ekle === undefined) throw new Error('Teklif listesine ekle düğmesi yok')
    act(() => ekle.click())
    const depo = JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]') as { sku: string; adet: number; ad_tr: string | null; ad_en: string | null }[]
    expect(depo).toHaveLength(1)
    expect(depo[0]).toMatchObject({ sku: 'S-1', adet: 1, ad_tr: 'Punto 100', ad_en: 'Punto 100 EN' })
    expect(JSON.stringify(depo[0])).toContain('/tr/urunler/punto-100-p-s-1')
  })

  it('?marka=AVenS: model listesi açık gelir ve yalnız bu markanın modelleri görünür; listede olmayan marka yok sayılır (MK-10)', () => {
    sorgu.deger = 'marka=AVenS'
    ciz(false)
    expect(screen.getByRole('button', { name: /Tüm modeller/ }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.queryByText('Punto 100')).toBeNull()
    expect(screen.getByText('Punto 120')).toBeTruthy()
    cleanup()
    sorgu.deger = 'marka=Yokmarka'
    ciz(false)
    expect(screen.getByRole('button', { name: /Tüm modeller/ }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('Punto 100')).toBeTruthy()
  })

  it('tür yoksa ürün türleri bölümü çizilmez; model listesi yine çizilir', () => {
    ciz(false, { ...VERI, icerik: { ...ICERIK, turSayisi: 0, turler: [] } })
    expect(screen.queryByRole('heading', { level: 2, name: 'Ürün türleri' })).toBeNull()
    expect(screen.getByRole('button', { name: /Tüm modeller/ })).toBeTruthy()
  })

  it('tanım yoksa paragraf çizilmez; İngilizce başlıklar sözlükten', () => {
    ciz(false, { ...VERI, icerik: { ...ICERIK, tanim: null } }, 'en')
    expect(screen.queryByText('Ticari binalar için fanlar.')).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Product types' })).toBeTruthy()
    expect(within(document.body).getByText('2 product types · 3 models')).toBeTruthy()
    // Sözlük eksik anahtarı ⟦anahtar⟧ yazar: İngilizce sayfada çözülmemiş anahtar ve Türkçe sabit kalıntı olmamalı.
    expect(document.body.textContent).not.toContain('⟦')
    expect(document.body.textContent).not.toContain('Tüm modeller')
    expect(document.body.textContent).not.toContain('Ürün türleri')
  })

  it('tür kartının kök öğesi data-etkin="cerceve" taşır (hover: kenar primary-navy, kural taban.css\'te)', () => {
    ciz(false)
    const kart = screen.getByRole('link', { name: /Kanal Tipi Fanlar/ })
    expect(kart.closest('[data-etkin="cerceve"]')).toBeTruthy()
  })

  it('adsız düğme yok: her düğmenin erişilebilir adı dolu (masaüstü, telefon, açık panel)', () => {
    for (const mobil of [false, true]) {
      ciz(mobil)
      fireEvent.click(screen.getByRole('button', { name: /Tüm modeller/ }))
      const adsiz = screen.getAllByRole('button', { hidden: true }).filter((b) => (b.getAttribute('aria-label') ?? b.getAttribute('title') ?? b.textContent ?? '').trim() === '')
      expect(adsiz.map((b) => b.outerHTML)).toEqual([])
      cleanup()
    }
  })

  it('GR-47: seri kartı başlığında marka tek kez ("Vortice MPC-HP", "Vortice Vortice MPC-HP" değil)', () => {
    const veri: GrupSayfaVerisi = {
      ...VERI,
      icerik: { ...ICERIK, turler: [{ ...ICERIK.turler[0]!, seriler: [{ slug: 'mpc-hp', ad: 'Vortice MPC-HP', marka: 'Vortice', modelSayisi: 2 }] }, ICERIK.turler[1]!] },
    }
    ciz(false, veri)
    fireEvent.click(screen.getByRole('link', { name: /Kanal Tipi Fanlar/ }))
    expect(document.body.textContent).toContain('Vortice MPC-HP')
    expect(document.body.textContent).not.toContain('Vortice Vortice')
    expect(document.body.textContent).not.toMatch(/VORTICE\s*VORTICE/)
  })

  const TEKNIKLI: GrupSayfaVerisi = {
    ...VERI,
    icerik: {
      ...ICERIK,
      modeller: [
        { ...ICERIK.modeller[0]!, kod: 'VRT-16200', motor: 'EC', cap: 100, koruma: 'IPX4', seri: 'CA ES', faz: 1 },
        { ...ICERIK.modeller[1]!, kod: 'VRT-16201', motor: 'AC', cap: 125, koruma: 'IP20', seri: 'CA ES', faz: 3 },
        { ...ICERIK.modeller[2]!, kod: 'S-3' },
      ],
    },
  }

  it('GR-65: model satırı ikinci satırı "SKU · motor · seri"', () => {
    ciz(false, TEKNIKLI)
    fireEvent.click(screen.getByRole('button', { name: /Tüm modeller/ }))
    expect(document.body.textContent).toContain('VRT-16200')
    const satir = Array.from(document.querySelectorAll('[title]')).find((e) => e.getAttribute('title') === 'VRT-16200 · EC · CA ES')
    expect(satir).toBeTruthy()
  })

  it('GR-61: teknik süzgeçler (faz, motor, kanal çapı, koruma sınıfı) süzgeç alanında; telefonda da liste kapalı başlar, açılınca Filtrele düğmesi görünür', () => {
    ciz(true, TEKNIKLI)
    const dugme = screen.getByRole('button', { name: /Tüm modeller/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'Filtrele' })).toBeTruthy()
    cleanup()
    ciz(false, TEKNIKLI)
    fireEvent.click(screen.getByRole('button', { name: /Tüm modeller/ }))
    // URN-328 (GR-61): çap süzgecinin etiketi prototipin alan adıdır, birimiyle.
    for (const ad of ['Faz', 'Motor', 'Kanal çapı / ağız (mm)', 'Koruma sınıfı']) expect(screen.getAllByText(ad).length).toBeGreaterThan(0)
    expect(screen.queryByText('Kanal çapı')).toBeNull()
  })

  it('GR-61 EN: çap süzgeci etiketinin İngilizce karşılığı sözlükten gelir', () => {
    expect(modelListesiMetni('en')['tur.kanal-capi-agiz']).toBe('Duct diameter / spigot')
    expect(modelListesiMetni('tr')['tur.kanal-capi-agiz']).toBe('Kanal çapı / ağız')
  })

  it('GR-52/53: ilgili ürün türleri türlerden sonra, kartlar gerçek bağlantı; bağlantı yoksa bölüm çizilmez', () => {
    const { container } = ciz(false)
    expect(container.querySelector('#k-baglanti')).toBeNull()
    expect(screen.queryByText('İlgili ürün türleri')).toBeNull()
    cleanup()
    const veri: GrupSayfaVerisi = {
      ...VERI,
      icerik: { ...ICERIK, ilgili: [{ kod: 'single-room-hrv', slug: 'tek-oda-isi-geri-kazanim', ad: 'Tek Oda Isı Geri Kazanım', modelSayisi: 8, href: '/tr/urunler/vortice-vort-mono', foto: '/g/mono.png' }] },
    }
    const k = ciz(false, veri).container
    const bolum = k.querySelector('#k-baglanti')
    expect(bolum).not.toBeNull()
    expect(bolum?.querySelector('h2')?.textContent).toBe('İlgili ürün türleri')
    expect(bolum?.textContent).toContain('Başka gruplarda duran, bu ihtiyaçla birlikte seçilen türler.')
    const bag = bolum?.querySelector('a')
    expect(bag?.getAttribute('href')).toBe('/tr/urunler/vortice-vort-mono')
    expect(bag?.textContent).toContain('Tek Oda Isı Geri Kazanım')
    expect(bag?.textContent).toContain('8')
    // Sıra: Ürün türleri bölümü, sonra ilgili türler.
    expect(k.querySelector('#k-turler')?.compareDocumentPosition(bolum as Element) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('erişilebilirlik: axe ihlali yok', async () => {
    const { container } = ciz(false)
    expect((await axe(container)).violations).toEqual([])
  })
})
