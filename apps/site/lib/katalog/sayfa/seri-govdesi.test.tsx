import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { SeriBulunamadi, SeriGovdesi, markasizAd, seriBaslikAdi, seriGeriOgesi, seriGovdesiVarsa } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/seri-govdesi'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import type { KatalogKipiModeli } from './katalog-kipi'
import { olcuCizimiOku } from './olcu-cizimi'
import { seriKaydiOku } from './seri-kaydi'
import type { SeriSayfasi } from './seri-sayfasi'

const itme = vi.hoisted(() => ({ push: vi.fn() }))
const adres = vi.hoisted(() => ({ sorgu: '' }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: itme.push }), useSearchParams: () => new URLSearchParams(adres.sorgu) }))
// Katalog modu verisi: istek sayılır, veri yok döner (kip açılmaz, kapaktaki düğmenin yanında hata metni çıkar; görüntüleyicinin kendisi katalog-kipi.test.tsx'te sınanır).
const kipVerisi = vi.hoisted(() => ({ istek: vi.fn() }))
vi.mock('@/lib/katalog/icerik/katalog-modu', async (asil) => {
  const ozgun = await asil<typeof import('@/lib/katalog/icerik/katalog-modu')>()
  return {
    ...ozgun,
    katalogModuSayfalari: (...girdi: Parameters<typeof ozgun.katalogModuSayfalari>) => {
      kipVerisi.istek(...girdi)
      return Promise.resolve(null)
    },
  }
})

/**
 * Seri gövdesi (TSR-150 SR, URN-221): sahte olan yalnız veri; sözlük, rota tablosu ve DS çizimi GERÇEKTİR. Beklenen metinler bilerek düz
 * yazıdır (bağımsız kaynak: şartname ölçümleri ve prototip sözlüğü).
 */

const VERI: SeriSayfasi = {
  ad: 'Vortice Lineo Quiet Sessiz Kanal Fanları',
  adres: '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari',
  marka: { ad: 'Vortice' },
  tanim: 'Ses emici kaplaması dış gövdeye tam entegre edilmiş fan.',
  kapakFoto: 'https://medya.venthub.com.tr/urun/kapak.webp',
  kategoriler: [{ ad: 'Ticari ve Endüstriyel Fanlar', href: '/tr/urunler/ticari-ve-endustriyel-fanlar' }, { ad: 'Kanal Tipi Fanlar', href: '/tr/urunler/kanal-tipi-fanlar' }],
  ustAile: { ad: 'Lineo', href: '/tr/urunler/vortice-lineo-serisi' },
  modelSayisi: 2,
  modeller: [
    { sku: 'VRT-17160', ad: 'Lineo 100 Quiet', href: '/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160', kod: '17160', degerler: [{ v: '260', birim: 'm³/h' }, { v: '147,1', birim: 'Pa' }, { v: '26,1', birim: 'dB(A)' }], suz: { cap: 100 }, gorseller: [], adlar: { tr: 'Lineo 100 Quiet', en: 'Lineo 100 Quiet EN' }, adresler: { tr: '/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160', en: null }, debi: 260, egri: [] },
    { sku: 'VRT-17166', ad: 'Lineo 315 Quiet', degerler: [{ v: '2.890', birim: 'm³/h' }, { v: null }, { v: null }], suz: { cap: 315 }, gorseller: [], adlar: { tr: 'Lineo 315 Quiet', en: null }, adresler: { tr: null, en: null }, debi: 2890, egri: [] },
  ],
  sutunlar: ['debi', 'basinc', 'ses'],
  suzgecler: [{ id: 'cap', baslik: 'Kanal çapı (mm)', secenekler: [{ deger: 100, ad: '100', n: 1 }, { deger: 315, ad: '315', n: 1 }] }],
  ozet: { ses: '25,0', cap: 'Ø100–315', debi: '2.890', basinc: '526' },
  ses: [],
  sesTablosuVar: false,
  egri: null,
  ailedekiler: [{ slug: 'vortice-lineo-kanal-fanlari', ad: 'Vortice Lineo', href: '/tr/urunler/vortice-lineo-kanal-fanlari', modelSayisi: 8 }],
  kasalar: [],
  tur: {
    ad: 'Kanal Tipi Fanlar',
    href: '/tr/urunler/kanal-tipi-fanlar',
    seriSayisi: 16,
    otekiler: [{ slug: 'ca-es', ad: 'CA ES', modelSayisi: 8, href: '/tr/urunler/kanal-tipi-fanlar' }],
  },
  olcu: null,
  olcuAdlari: {},
  kayit: null,
}

/** `havuz`: katalog modu eşleme havuzu (ailenin bütün serileri); `null` = aile okunamadı (düğme çizilmez). */
function ciz(mobil = false, veri: SeriSayfasi = VERI, dil: 'tr' | 'en' = 'tr', havuz: readonly KatalogKipiModeli[] | null = []) {
  return render(
    <OlcuBaglam.Provider value={mobil}>
      <SeriGovdesi dil={dil} veri={veri} katalogHazir {...(havuz === null ? {} : { katalogHavuzu: havuz })} />
    </OlcuBaglam.Provider>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  itme.push.mockReset()
  kipVerisi.istek.mockReset()
})
afterEach(() => {
  cleanup()
  adres.sorgu = ''
})

describe('SeriGovdesi', () => {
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

  it('tek h1: seri adı (marka öneki tekrarlanmaz); açıklama ve değer hücreleri (SR-20, 22, 24..27)', () => {
    ciz()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).toContain('Lineo Quiet Sessiz Kanal Fanları')
    expect(h1.textContent).not.toContain('Vortice Vortice')
    expect(screen.getByText('Ses emici kaplaması dış gövdeye tam entegre edilmiş fan.')).toBeTruthy()
    for (const metin of ['En düşük ses', '25,0 dB(A)', 'Kanal çapı', 'Ø100–315', 'En yüksek debi', '2.890 m³/h', 'En yüksek basınç', '526 Pa']) expect(screen.getAllByText(metin).length).toBeGreaterThan(0)
  })

  it('SR-14/20/32/83: kısa ad varsa h1, kırıntı ve "… modelleri" kısa adla; kapak alt metni tam ad kalır', () => {
    ciz(false, { ...VERI, kisaAd: 'Lineo Quiet' })
    const h1 = screen.getByRole('heading', { level: 1 }).textContent ?? ''
    expect(h1).toContain('Lineo Quiet')
    expect(h1).not.toContain('Sessiz Kanal')
    expect(document.body.textContent).toContain('Lineo Quiet modelleri')
    expect(document.body.textContent).not.toContain('Lineo Quiet Sessiz Kanal Fanları modelleri')
  })

  it('URN-372 (OPS 24 Aralık): ailede başka seri yoksa h1, "… modelleri" ve kırıntı markasız TAM ad; kısa ad menüde kalır', () => {
    ciz(false, { ...VERI, ustAile: null, ailedekiler: [], kisaAd: 'Lineo Quiet' })
    const h1 = screen.getByRole('heading', { level: 1 }).textContent ?? ''
    expect(h1).toContain('Lineo Quiet Sessiz Kanal Fanları')
    expect(h1).not.toContain('Vortice Lineo')
    expect(document.body.textContent).toContain('Lineo Quiet Sessiz Kanal Fanları modelleri')
  })

  it('kapak fotoğrafının alt metni seri adıdır (dile göre)', () => {
    ciz()
    expect(document.querySelector('img[alt="Vortice Lineo Quiet Sessiz Kanal Fanları"]')).toBeTruthy()
  })

  it('kırıntı: Anasayfa, Ürünler, kategori zinciri, üst aile, son öğe mevcut sayfa (SR-14)', () => {
    ciz()
    const kirinti = document.querySelector('nav[aria-label="Konum"]')
    expect(kirinti).not.toBeNull()
    // Konum satırı sığmayan ortadaki seviyeleri "…" altına katlar (ilk + … + son); Anasayfa ve mevcut sayfa görünür kalır.
    expect(kirinti?.textContent).toContain('Anasayfa')
    expect(kirinti?.querySelector('[aria-current="page"]')?.textContent).toContain('Lineo Quiet Sessiz Kanal Fanları')
    fireEvent.click(screen.getByRole('button', { name: 'Gizli seviyeler' }))
    const gizli = document.body.textContent ?? ''
    for (const parca of ['Ürünler', 'Kanal Tipi Fanlar', 'Lineo']) expect(gizli, parca).toContain(parca)
  })

  it('model listesi AÇIK gelir (SR-32): başlık "… modelleri" ve sayı "2 model", satırlar ve sütun başlıkları sözlükten', () => {
    ciz()
    const baslik = screen.getByRole('button', { name: /Lineo Quiet Sessiz Kanal Fanları modelleri/ })
    expect(baslik.textContent).toContain('2 model')
    expect(baslik.textContent?.match(/2 model/g)).toHaveLength(1)
    expect(baslik.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('link', { name: /Lineo 100 Quiet/ })).toBeTruthy()
    fireEvent.click(baslik)
    expect(baslik.getAttribute('aria-expanded')).toBe('false')
    // Kapalıyken satırlar DOM'da kalır (SEO).
    expect(screen.getByText('Lineo 315 Quiet')).toBeTruthy()
  })

  it('SR-17: ağaç verisi varsa solda "Kategoriler" ağacı, yoksa ağaç hiç çizilmez (ağaçsız seri tam genişlik)', () => {
    const agac = { dugumler: [{ id: 'g:fan', ad: 'Fanlar', href: '/tr/urunler/fanlar' }], bulunulan: 'g:fan' }
    const { container } = render(<SeriGovdesi dil="tr" veri={VERI} agac={agac} />)
    expect(container.querySelector('[data-vh-agac]')).not.toBeNull()
    expect(screen.getByRole('complementary', { name: 'Kategoriler' })).toBeTruthy()
    cleanup()
    const yok = render(<SeriGovdesi dil="tr" veri={VERI} />)
    expect(yok.container.querySelector('[data-vh-agac]')).toBeNull()
  })

  it('"Teklif listesine ekle" kabuğun liste deposuna (vh-liste) yazar: sku, iki dilin adı ve adresi, adet 1; kabuk yokken çökmez', () => {
    ciz()
    cleanup()
    render(
      <TeklifKabugu dil="tr" adresler={{ karsilastir: '/tr/karsilastir' }}>
        <SeriGovdesi dil="tr" veri={VERI} />
      </TeklifKabugu>,
    )
    const ekle = screen.getAllByRole('button', { name: /Teklif listesine ekle/ })[0]
    if (ekle === undefined) throw new Error('Teklif listesine ekle düğmesi yok')
    act(() => ekle.click())
    const depo = JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]') as { sku: string; adet: number; ad_tr: string | null; ad_en: string | null }[]
    expect(depo).toHaveLength(1)
    expect(depo[0]).toMatchObject({ sku: 'VRT-17160', adet: 1, ad_tr: 'Lineo 100 Quiet', ad_en: 'Lineo 100 Quiet EN' })
    expect(JSON.stringify(depo[0])).toContain('/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160')
  })

  it('"Bu ürün Lineo serisinden": etiket + "Lineo serisinin öteki ürünleri" başlığı (SR-87); öteki seri kartı gerçek bağlantı ve data-etkin="cerceve" taşır (hover kuralı taban.css\'te)', () => {
    ciz()
    expect(screen.getByRole('heading', { level: 2, name: 'Lineo serisinin öteki ürünleri' })).toBeTruthy()
    expect(screen.getByText('Bu ürün Lineo serisinden')).toBeTruthy()
    const kart = screen.getByRole('link', { name: /Vortice Lineo/ })
    expect(kart.getAttribute('href')).toBe('/tr/urunler/vortice-lineo-kanal-fanlari')
    expect(kart.closest('[data-etkin="cerceve"]')).toBeTruthy()
  })

  it('kırıntıdaki üst aile katı "Lineo serisi" yazar ve üst aile sayfasına gider (SR-14)', () => {
    ciz()
    // Ölçüsüz ortamda orta seviyeler "…" altına katlanır; üst aile katı o menüde durur.
    fireEvent.click(screen.getByRole('button', { name: 'Gizli seviyeler' }))
    const bag = screen.getByRole('link', { name: 'Lineo serisi' })
    expect(bag.getAttribute('href')).toBe('/tr/urunler/vortice-lineo-serisi')
  })

  it('telefondaki Geri üst aile sayfasına gider, üst aile yoksa en yakın kategoriye (SR-12)', () => {
    const ust = [{ ad: 'Lineo serisi', href: '/tr/urunler/vortice-lineo-serisi' }]
    const kat = [{ ad: 'Ürünler', href: '/tr/urunler' }, { ad: 'Kanal Tipi Fanlar', href: '/tr/urunler/kanal-tipi-fanlar' }]
    expect(seriGeriOgesi(ust, kat)?.href).toBe('/tr/urunler/vortice-lineo-serisi')
    expect(seriGeriOgesi([], kat)?.href).toBe('/tr/urunler/kanal-tipi-fanlar')
    expect(seriGeriOgesi([], [])).toBeUndefined()
  })

  it('URN-260 (OPS 24 Aralık): verisi olmayan bölüm önizlemede de çizilmez; şeritte çipi de yoktur (prototip: veri yoksa bölüm yok)', () => {
    ciz()
    const bolumler = [...document.querySelectorAll('section[data-bolum]')].map((b) => b.id)
    expect(bolumler).toEqual(['k-modeller', 'k-oteki'])
    expect(document.querySelectorAll('section[data-yer-tutucu]')).toHaveLength(0)
    for (const id of ['k-hangisi', 'k-kesit', 'k-ses', 'k-performans', 'k-olculer', 'k-aksesuar', 'k-ayrinti', 'k-sss']) expect(document.getElementById(id), id).toBeNull()
  })

  describe('URN-313: geçiş günü şalteri (VENTHUB_YAYIN=canli) verisiz bölümü gizler', () => {
    const VERISIZ_BOLUMLER = ['k-hangisi', 'k-ses', 'k-performans', 'k-olculer', 'k-aksesuar', 'k-ayrinti', 'k-sss']
    afterEach(() => {
      vi.unstubAllEnvs()
    })
    /** Şerit çipinin yeri bağımsız bulunur: bölüm gövdesinin dışında, bölüm adını taşıyan çip (görünür düğme ya da şeridin ölçü kopyası; jsdom'da sığmayan çipler düğme olmaz). */
    const seritteVar = (ad: string): boolean =>
      [...document.querySelectorAll('a, button, span')].some((e) => e.closest('section[data-bolum]') === null && (e.textContent ?? '').trim() === ad)

    it('şalter açık, kayıt yok: verisiz sekiz bölümün kimliği, başlığı ve DOM yer tutucusu yok; şeritte bağlantıları da yok; modeller ve öteki bölümler durur', () => {
      vi.stubEnv('VENTHUB_YAYIN', 'canli')
      ciz()
      for (const id of VERISIZ_BOLUMLER) expect(document.getElementById(id), id).toBeNull()
      expect(document.querySelectorAll('[data-yer-tutucu]')).toHaveLength(0)
      expect(document.body.textContent).not.toContain('veri yok')
      for (const ad of ['Hangisi bana göre?', 'Yapısı ve parçaları', 'Fan performansı', 'Ölçüler', 'Aksesuarlar', 'Ayrıntılar']) expect(seritteVar(ad), ad).toBe(false)
      expect(document.getElementById('k-modeller')?.textContent).toContain('2 model')
      expect(seritteVar('Modeller')).toBe(true)
    })

    it('şalter açık, verisi olan bölüm aynı kalır (ses tablosu ve ölçü çizimi): bölüm ve şerit bağlantısı çıkar, yalnız verisizler düşer', () => {
      vi.stubEnv('VENTHUB_YAYIN', 'canli')
      const olcu = olcuCizimiOku({ harf: ['A'], olcu: { 'VRT-1': { A: 156 } }, cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: [] }], kaynak: { belge: 'Katalog', sayfa: '5' } })
      ciz(false, {
        ...VERI,
        olcu,
        ses: [{ sku: 'VRT-17160', ad: 'Lineo 100 Quiet', hizlar: [{ ad: '1. hız', db: 22.8, mesafe: null }, { ad: '2. hız', db: 30.8, mesafe: null }, { ad: '3. hız', db: 35.3, mesafe: null }] }],
        sesTablosuVar: true,
      })
      expect(document.getElementById('k-ses')?.hasAttribute('data-yer-tutucu')).toBe(false)
      expect(document.querySelector('#k-olculer [data-olcu-cizim]')).not.toBeNull()
      expect(seritteVar('Ölçüler')).toBe(true)
      for (const id of ['k-hangisi', 'k-kesit', 'k-performans', 'k-aksesuar', 'k-ayrinti', 'k-sss']) expect(document.getElementById(id), id).toBeNull()
      expect(seritteVar('Hangisi bana göre?')).toBe(false)
    })

    /** Kapaktaki "—" yer tutucuları: başlık bloğunun üçüncü satırı (h1 içi) ve açıklama paragrafı (URN-328). */
    const kapakBosYerleri = (): { h1: string; bosParagraf: number } => ({
      h1: document.querySelector('h1')?.textContent ?? '',
      bosParagraf: [...document.querySelectorAll('p')].filter((p) => (p.textContent ?? '').trim() === '\u2014' && p.closest('section[data-bolum]') === null).length,
    })

    it('URN-328: şalter açık, tanımsız seri: h1 üçüncü satırı ("—") ve açıklama yer tutucusu hiç çizilmez', () => {
      vi.stubEnv('VENTHUB_YAYIN', 'canli')
      ciz(false, { ...VERI, tanim: null })
      const k = kapakBosYerleri()
      expect(k.h1).not.toContain('\u2014')
      expect(k.bosParagraf).toBe(0)
      expect(document.querySelector('h1')?.children.length).toBe(2)
    })

    it('URN-328: şalter açıkken tanımı olan seri açıklamasını yine çizer', () => {
      vi.stubEnv('VENTHUB_YAYIN', 'canli')
      ciz()
      expect(document.body.textContent).toContain('Ses emici kaplaması dış gövdeye tam entegre edilmiş fan.')
    })

    it('URN-339 madde 9 (TSR-217): şalter kapalı (önizleme) olsa da kapakta "—" yer tutucusu çizilmez (prototip: veri yoksa öğe yok)', () => {
      vi.stubEnv('VENTHUB_YAYIN', '')
      ciz(false, { ...VERI, tanim: null })
      const k = kapakBosYerleri()
      expect(k.h1).not.toContain('\u2014')
      expect(k.bosParagraf).toBe(0)
      expect(document.querySelector('h1')?.children.length).toBe(2)
    })

    it('şalter kapalı (önizleme) da canlı gibi: verisiz bölüm ve şerit bağlantısı yok (OPS 24 Aralık)', () => {
      vi.stubEnv('VENTHUB_YAYIN', '')
      ciz()
      expect(document.querySelectorAll('section[data-yer-tutucu]')).toHaveLength(0)
      for (const id of VERISIZ_BOLUMLER) expect(document.getElementById(id), id).toBeNull()
      for (const ad of ['Hangisi bana göre?', 'Ölçüler', 'Aksesuarlar']) expect(seritteVar(ad), ad).toBe(false)
    })
  })

  it('yer tutucu bölümler model listesini, süzgeci ve sayımı etkilemez (SR-36)', () => {
    ciz()
    expect(document.getElementById('k-modeller')?.textContent).toContain('2 model')
    expect(document.querySelectorAll('#k-modeller [data-yer-tutucu]')).toHaveLength(0)
    expect(document.getElementById('k-modeller')?.textContent).not.toContain('veri yok')
  })

  it('ses bölümü: kademe verisi yokken hiç çizilmez; veri gelince 3 hızlı ses tablosu (özet cümlesi + model satırı) kendiliğinden çizilir (SR-61, 63)', () => {
    ciz()
    expect(document.getElementById('k-ses')).toBeNull()
    cleanup()
    ciz(false, {
      ...VERI,
      ses: [{ sku: 'VRT-17160', ad: 'Lineo 100 Quiet', hizlar: [{ ad: '1. hız', db: 22.8, mesafe: null }, { ad: '2. hız', db: 30.8, mesafe: null }, { ad: '3. hız', db: 35.3, mesafe: null }] }],
      sesTablosuVar: true,
    })
    const ses = document.getElementById('k-ses')
    expect(ses?.hasAttribute('data-yer-tutucu')).toBe(false)
    expect(ses?.textContent).toContain('En sessizi Lineo 100 Quiet: en düşük hızda 22,8 dB(A).')
    expect(ses?.textContent).not.toContain('veri yok')
  })

  /**
   * Ses ölçüm mesafesi (URN-341): her mesafe AYRI tablodur (kendi "en sessizi" cümlesi ve mesafe notu); not sabit "3 m" yazmaz. 2 m, 3 m, boş, karışık.
   */
  describe('ses bölümü: ölçüm mesafesi (URN-341)', () => {
    const hiz = (db: number, mesafe: number | null, ad = '1. hız') => ({ ad, db, mesafe })
    const sesli = (ses: SeriSayfasi['ses']): SeriSayfasi => ({ ...VERI, ses, sesTablosuVar: true })
    const not = (m: number) => `Değerler üretici kataloğundan alınmıştır; ses basıncı ${m} m uzaklıkta verilmiştir.`
    const bolum = (): HTMLElement => {
      const b = document.getElementById('k-ses')
      if (b === null) throw new Error('k-ses yok')
      return b
    }

    it('2 m: not "2 m uzaklıkta" der; prototipin sabit "3 m" notu hiçbir yerde yok', () => {
      ciz(false, sesli([{ sku: 'A', ad: 'Model A', hizlar: [hiz(22.2, 2), hiz(32.2, 2, '2. hız')] }]))
      expect(within(bolum()).getAllByText(not(2))).toHaveLength(1)
      expect(bolum().textContent).not.toMatch(/\b3 m\b/)
    })

    it('3 m: not "3 m uzaklıkta" der', () => {
      ciz(false, sesli([{ sku: 'A', ad: 'Model A', hizlar: [hiz(30, 3), hiz(40, 3, '2. hız')] }]))
      expect(within(bolum()).getAllByText(not(3))).toHaveLength(1)
    })

    it('mesafe boş: not uzaklık söylemez ("emiş tarafında, 3 m" gibi sabit iddia yok)', () => {
      ciz(false, sesli([{ sku: 'A', ad: 'Model A', hizlar: [hiz(30, null), hiz(40, null, '2. hız')] }]))
      expect(within(bolum()).getAllByText(/ölçüm uzaklığı katalogdaki koşula bağlıdır/)).toHaveLength(1)
      expect(bolum().textContent).not.toMatch(/\d m\b/)
    })

    it('karışık: 2 m ve 3 m modeller AYRI tablolara düşer; her tablonun "en sessizi" cümlesi yalnız kendi mesafesindeki modelleri kıyaslar', () => {
      ciz(
        false,
        sesli([
          { sku: 'UC', ad: 'Model UC', hizlar: [hiz(18, 3), hiz(25, 3, '2. hız')] },
          { sku: 'IKI', ad: 'Model IKI', hizlar: [hiz(22.2, 2), hiz(32.2, 2, '2. hız')] },
        ]),
      )
      const b = bolum()
      expect(within(b).getAllByText(not(2))).toHaveLength(1)
      expect(within(b).getAllByText(not(3))).toHaveLength(1)
      // UC (3 m) 18 dB(A) ile daha "düşük" görünür ama 2 m tablosunda "en sessiz" olamaz: iki ayrı cümle.
      expect(b.textContent).toContain('En sessizi Model IKI: en düşük hızda 22,2 dB(A).')
      expect(b.textContent).toContain('En sessizi Model UC: en düşük hızda 18 dB(A).')
      expect(b.textContent).not.toMatch(/En sessizi Model UC: en düşük hızda 22,2/)
    })
  })

  describe('Fan performansı (URN-278, SR-65..70, SR-37)', () => {
    const EGRI: Array<[number, number]> = [[0, 300], [260, 150], [400, 0]]
    const egriliVeri = (): SeriSayfasi => {
      const [ilk, ikinci] = VERI.modeller
      if (ilk === undefined || ikinci === undefined) throw new Error('fikstür')
      return {
        ...VERI,
        modeller: [{ ...ilk, egri: [{ ad: '1. hız', pq: EGRI }] }, ikinci],
        egri: { sku: 'VRT-17160', ad: 'Lineo 100 Quiet', cap: 100, kademeler: [{ ad: '1. hız', pq: EGRI }] },
        ustIcerikVar: true,
      }
    }

    // TextField hem yazı alanı hem kaydırıcı çizer (ikisi de etiketli): yazı alanı seçilir.
    const giris = (b: { getAllByLabelText: (ad: RegExp) => HTMLElement[] }, ad: RegExp): HTMLElement => {
      const alan = b.getAllByLabelText(ad).find((e) => e.getAttribute('type') !== 'range')
      if (alan === undefined) throw new Error('yazı alanı yok')
      return alan
    }

    it('eğri varsa bölüm yer tutucu OLMAZ: başlık altında model etiketi, DS Performance (debi ve basınç girişi); "veri yok" ve ham anahtar yok (iki dil)', () => {
      for (const dil of ['tr', 'en'] as const) {
        ciz(false, egriliVeri(), dil)
        const b = document.getElementById('k-performans')
        expect(b?.hasAttribute('data-yer-tutucu'), dil).toBe(false)
        expect(b?.querySelector('h2')?.textContent, dil).toBe(dil === 'tr' ? 'Fan performansı' : 'Fan performance')
        expect(b?.textContent, dil).toContain('Lineo 100 Quiet')
        expect(b?.textContent, dil).not.toMatch(/veri yok|no data/i)
        expect(b?.querySelectorAll('input').length, dil).toBeGreaterThanOrEqual(2)
        expect(document.body.innerHTML.includes('⟦'), dil).toBe(false)
        cleanup()
      }
    })

    it('seride hiç eğri yoksa bölüm hiç çizilmez: eğri alanı yok, girişler yok', () => {
      ciz()
      expect(document.getElementById('k-performans')).toBeNull()
      expect(document.querySelectorAll('#k-performans input')).toHaveLength(0)
    })

    it('SR-37: Performance\'a debi ve basınç girilince model listesi aynı çalışma noktasıyla süzülür; eğrisiz model gizlenir, bant sayıyı yazar; "Hepsini göster" geri getirir', () => {
      ciz(false, egriliVeri())
      const liste = () => within(document.getElementById('k-modeller') as HTMLElement)
      expect(liste().queryByText('Lineo 315 Quiet')).not.toBeNull()
      const b = within(document.getElementById('k-performans') as HTMLElement)
      fireEvent.change(giris(b, /^Debi/), { target: { value: '100' } })
      fireEvent.change(giris(b, /^Statik basınç/), { target: { value: '50' } })
      expect(liste().queryByText('Lineo 315 Quiet')).toBeNull()
      expect(liste().queryByText('Lineo 100 Quiet')).not.toBeNull()
      expect(document.getElementById('k-modeller')?.textContent).toContain('100 m³/h · 50 Pa için 1 model uyuyor')
      fireEvent.click(liste().getByRole('button', { name: /Hepsini göster \(2\)/ }))
      expect(liste().queryByText('Lineo 315 Quiet')).not.toBeNull()
      expect(document.body.innerHTML.includes('⟦')).toBe(false)
    })

    it('AL-31 (adres): ?ihtD=100&ihtP=50 ile açılınca liste aynı çalışma noktasıyla süzülür, bant sayıyı yazar; geçersiz sorgu yok sayılır; "Seçimi kaldır" temizler', () => {
      adres.sorgu = 'ihtD=abc&ihtP=50'
      const ilk = ciz(false, egriliVeri())
      expect(within(document.getElementById('k-modeller') as HTMLElement).queryByText('Lineo 315 Quiet')).not.toBeNull()
      ilk.unmount()
      adres.sorgu = 'ihtD=100&ihtP=50'
      ciz(false, egriliVeri())
      const liste = () => within(document.getElementById('k-modeller') as HTMLElement)
      expect(liste().queryByText('Lineo 315 Quiet')).toBeNull()
      expect(document.getElementById('k-modeller')?.textContent).toContain('100 m³/h · 50 Pa için 1 model uyuyor')
      // TSR-198: prototipin ihtiyaç çubuğunda "Seçimi kaldır" yok (yalnız "Hepsini göster"); temizleme Fan performansı girişlerindendir.
      expect(liste().queryByRole('button', { name: 'Seçimi kaldır' })).toBeNull()
    })

    it('TSR-198: ihtiyaç bandı sayıyı yazar ve "Seçimi kaldır" düğmesi çizilmez; debi ve basınç girişleri boşalınca liste tam haline döner', () => {
      ciz(false, egriliVeri())
      const liste = () => within(document.getElementById('k-modeller') as HTMLElement)
      const b = within(document.getElementById('k-performans') as HTMLElement)
      fireEvent.change(giris(b, /^Debi/), { target: { value: '100' } })
      fireEvent.change(giris(b, /^Statik basınç/), { target: { value: '50' } })
      expect(liste().queryByText('Lineo 315 Quiet')).toBeNull()
      expect(liste().queryByRole('button', { name: 'Seçimi kaldır' })).toBeNull()
      fireEvent.change(giris(b, /^Debi/), { target: { value: '' } })
      fireEvent.change(giris(b, /^Statik basınç/), { target: { value: '' } })
      expect(liste().queryByText('Lineo 315 Quiet')).not.toBeNull()
    })

    it('URN-287: görünen model yetmiyor, serideki büyük model yetiyorsa yanlış "model yok" yazılmaz; seride yeten yoksa "model yok" kalır', () => {
      const [ilk, ikinci] = VERI.modeller
      if (ilk === undefined || ikinci === undefined) throw new Error('fikstür')
      const BUYUK: Array<[number, number]> = [[0, 600], [800, 300], [1200, 0]]
      const veri: SeriSayfasi = { ...egriliVeri(), modeller: [{ ...ilk, egri: [{ ad: '1. hız', pq: EGRI }] }, { ...ikinci, egri: [{ ad: '1. hız', pq: BUYUK }] }] }
      ciz(false, veri)
      const b = within(document.getElementById('k-performans') as HTMLElement)
      fireEvent.change(giris(b, /^Debi/), { target: { value: '350' } })
      fireEvent.change(giris(b, /^Statik basınç/), { target: { value: '200' } })
      // URN-286: grafik zaten yeten modele geçer; yanlış "model yok" hükmü yazılmaz (URN-287'deki "Bir büyüğü" düğmesi yalnız grafikteki model yetmeyip başka model yetecekse çıkar; seçici bunu önler).
      expect(document.getElementById('k-performans')?.textContent).toContain('Lineo 315 Quiet')
      expect(document.getElementById('k-performans')?.textContent).not.toContain('karşılayan model yok')
      cleanup()
      // Büyük modelin eğrisi de yetmiyorsa seride yeten yoktur: hüküm doğru.
      ciz(false, { ...veri, modeller: [{ ...ilk, egri: [{ ad: '1. hız', pq: EGRI }] }, { ...ikinci, egri: [{ ad: '1. hız', pq: [[0, 100], [400, 0]] }] }] })
      const b2 = within(document.getElementById('k-performans') as HTMLElement)
      fireEvent.change(giris(b2, /^Debi/), { target: { value: '350' } })
      fireEvent.change(giris(b2, /^Statik basınç/), { target: { value: '200' } })
      expect(document.getElementById('k-performans')?.textContent).toContain('karşılayan model yok')
          })

    it('URN-286 (SR-70): girdi KIRPILMAZ: eğri aralığının üstündeki değer yazıldığı gibi kalır (prototip bundle.js:9968-9972)', () => {
      ciz(false, egriliVeri())
      const b = within(document.getElementById('k-performans') as HTMLElement)
      fireEvent.change(giris(b, /^Debi/), { target: { value: '800' } })
      fireEvent.change(giris(b, /^Statik basınç/), { target: { value: '150' } })
      expect((giris(b, /^Debi/) as HTMLInputElement).value).toBe('800')
      expect((giris(b, /^Statik basınç/) as HTMLInputElement).value).toBe('150')
    })

    it('URN-286 kabul: grafikteki model girdiye göre seçilir (yetenlerin en küçüğü; hiçbiri yetmiyorsa en büyük); değer kalır; etiket modelle değişir; liste sayısıyla çelişmez', () => {
      const [ilk, ikinci] = VERI.modeller
      if (ilk === undefined || ikinci === undefined) throw new Error('fikstür')
      const BUYUK: Array<[number, number]> = [[0, 600], [800, 300], [1200, 0]]
      const veri: SeriSayfasi = { ...egriliVeri(), modeller: [{ ...ilk, egri: [{ ad: '1. hız', pq: EGRI }] }, { ...ikinci, egri: [{ ad: '1. hız', pq: BUYUK }] }] }
      ciz(false, veri)
      const bolum = () => document.getElementById('k-performans') as HTMLElement
      expect(bolum().textContent).toContain('Lineo 100 Quiet')
      const b = within(bolum())
      fireEvent.change(giris(b, /^Debi/), { target: { value: '350' } })
      fireEvent.change(giris(b, /^Statik basınç/), { target: { value: '200' } })
      // 350/200'ü yalnız büyük model karşılar: etiket ve grafik ona geçer, değerler kalır, liste "1 model uyuyor" der.
      expect(bolum().textContent).toContain('Lineo 315 Quiet')
      expect((giris(b, /^Debi/) as HTMLInputElement).value).toBe('350')
      expect(document.getElementById('k-modeller')?.textContent).toContain('350 m³/h · 200 Pa için 1 model uyuyor')
      // Küçük model yeterse küçük kalır.
      fireEvent.change(giris(b, /^Debi/), { target: { value: '100' } })
      fireEvent.change(giris(b, /^Statik basınç/), { target: { value: '50' } })
      expect(bolum().textContent).toContain('Lineo 100 Quiet')
      // Hiçbiri yetmiyorsa en büyük model gösterilir ve "model yok" der.
      fireEvent.change(giris(b, /^Debi/), { target: { value: '3000' } })
      fireEvent.change(giris(b, /^Statik basınç/), { target: { value: '600' } })
      expect(bolum().textContent).toContain('Lineo 315 Quiet')
      expect(bolum().textContent).toContain('karşılayan model yok')
    })

    it('yalnız debi girilirse (basınç yok) liste süzülmez', () => {
      ciz(false, egriliVeri())
      const b = within(document.getElementById('k-performans') as HTMLElement)
      fireEvent.change(giris(b, /^Debi/), { target: { value: '100' } })
      expect(within(document.getElementById('k-modeller') as HTMLElement).queryByText('Lineo 315 Quiet')).not.toBeNull()
    })

    it('erişilebilirlik: eğri bölümü açıkken axe ihlali yok', async () => {
      const { container } = ciz(false, egriliVeri())
      expect((await axe(container)).violations).toEqual([])
    })
  })

  describe('URN-331: kapak düğmeleri veriye bağlıdır, şalterden bağımsızdır (SR-28, SR-30)', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
    })
    const EGRI: Array<[number, number]> = [[0, 300], [260, 150], [400, 0]]
    const egriliVeri = (): SeriSayfasi => {
      const [ilk, ikinci] = VERI.modeller
      if (ilk === undefined || ikinci === undefined) throw new Error('fikstür')
      return {
        ...VERI,
        modeller: [{ ...ilk, egri: [{ ad: '1. hız', pq: EGRI }] }, ikinci],
        egri: { sku: 'VRT-17160', ad: 'Lineo 100 Quiet', cap: 100, kademeler: [{ ad: '1. hız', pq: EGRI }] },
        ustIcerikVar: true,
      }
    }
    /** Şerit çipi: bölüm gövdesinin dışında, tam bölüm adını taşıyan öğe (kapak düğmesi "↓" ekli olduğundan eşleşmez). */
    const perfCipiVar = (): boolean => [...document.querySelectorAll('a, button, span')].some((e) => e.closest('section[data-bolum]') === null && (e.textContent ?? '').trim() === 'Fan performansı')
    const perfDugmesiVar = (): boolean => screen.queryByRole('link', { name: 'Fan performansı ↓' }) !== null
    const katalogDugmesiVar = (): boolean => screen.queryByRole('button', { name: 'Katalog modu' }) !== null

    it('eğri yok: "Fan performansı ↓" düğmesi ve şerit çipi yok; şalter kapalı (önizleme) ve açık (canlı) için aynı; "Modeller ↓" durur', () => {
      for (const yayin of ['', 'canli']) {
        vi.stubEnv('VENTHUB_YAYIN', yayin)
        ciz()
        expect(perfDugmesiVar(), yayin).toBe(false)
        expect(perfCipiVar(), yayin).toBe(false)
        expect(screen.queryByRole('button', { name: 'Modeller ↓' }), yayin).not.toBeNull()
        // Verisiz bölüm her kipte çizilmez (OPS 24 Aralık).
        expect(document.getElementById('k-performans'), yayin).toBeNull()
        cleanup()
      }
    })

    it('eğri var: düğme ve şerit çipi şalter açık ve kapalıyken de çizilir; düğme bölüme bağlanır', () => {
      for (const yayin of ['', 'canli']) {
        vi.stubEnv('VENTHUB_YAYIN', yayin)
        ciz(false, egriliVeri())
        expect(screen.getByRole('link', { name: 'Fan performansı ↓' }).getAttribute('href'), yayin).toBe('#k-performans')
        expect(perfCipiVar(), yayin).toBe(true)
        cleanup()
      }
    })

    it('AL-24: eğri var ama üst ailenin içerik kaydı yok (örn. CA ES): "Fan performansı ↓" düğmesi çizilmez (prototip perfVar = içerik dosyası olan aile)', () => {
      ciz(false, { ...egriliVeri(), ustIcerikVar: undefined })
      expect(perfDugmesiVar()).toBe(false)
      expect(screen.queryByRole('button', { name: 'Modeller ↓' })).not.toBeNull()
    })

    it('eğri yokken kapakta ya da şeritte k-performans bölümüne giden bağlantı kalmaz (önizlemede de); tek kalan hedef bölümün kendisidir', () => {
      vi.stubEnv('VENTHUB_YAYIN', '')
      ciz()
      expect(document.querySelector('a[href="#k-performans"]')).toBeNull()
      expect(document.getElementById('k-performans')).toBeNull()
    })

    it('katalog sayfası yok (varsayılan): "Katalog modu" düğmesi çizilmez, devre dışı da değil; şalterden bağımsız', () => {
      for (const yayin of ['', 'canli']) {
        vi.stubEnv('VENTHUB_YAYIN', yayin)
        ciz()
        expect(katalogDugmesiVar(), yayin).toBe(false)
        expect(document.body.textContent, yayin).not.toContain('Katalog modu')
        cleanup()
      }
    })

    it('katalog sayfası var: "Katalog modu" düğmesi çizilir (iki dilde sözlükten)', () => {
      const katalogluVeri: SeriSayfasi = { ...VERI, katalogSayfasiVar: true, katalogDosyasi: 'lineo', katalogBasligi: 'Lineo kataloğu', katalogSayfalari: { tablo: 5, egri: 6, sonraki: null } }
      ciz(false, katalogluVeri)
      expect(katalogDugmesiVar()).toBe(true)
      cleanup()
      ciz(false, katalogluVeri, 'en')
      expect(screen.queryByRole('button', { name: 'Catalogue mode' })).not.toBeNull()
    })

    it('Lineo ES (aile kataloğu var, serinin sayfa eşlemesi yok): düğme çizilir; aile okunamadıysa (havuz yok) düğme çizilmez', () => {
      const eslemesiz: SeriSayfasi = { ...VERI, katalogSayfasiVar: true, katalogDosyasi: 'lineo', katalogBasligi: 'Lineo kataloğu' }
      ciz(false, eslemesiz)
      expect(katalogDugmesiVar()).toBe(true)
      cleanup()
      ciz(false, eslemesiz, 'tr', null)
      expect(katalogDugmesiVar()).toBe(false)
      expect(document.body.textContent).not.toContain('Katalog modu')
    })

    it('Lineo ES / Torrette gibi seri (eğri yok, katalog yok): kapakta yalnız "Modeller ↓" kalır', () => {
      ciz()
      const dugmeler = [...document.querySelectorAll('a, button')].map((e) => (e.textContent ?? '').trim()).filter((t) => t.endsWith('↓') || t === 'Katalog modu')
      expect(dugmeler).toEqual(['Modeller ↓'])
    })
  })

  it('"Sırada ne var?": Teklif listesine git kartı liste boşken çizilmez (prototip: liste boşsa eylem yok; URN-372/A4b), doluyken sayıyla durur (SR-90)', () => {
    const dolu = (urunler: KabukListesi['urunler']): KabukListesi => ({ urunler, ekle: () => {}, onAdet: () => {}, onSil: () => {}, onGeriKoy: () => {}, onTemizle: () => {}, onAc: () => {}, iller: [] })
    for (const bos of [null, dolu([])]) {
      render(<KabukListeBaglam.Provider value={bos}><OlcuBaglam.Provider value={false}><SeriGovdesi dil="tr" veri={VERI} katalogHazir katalogHavuzu={[]} /></OlcuBaglam.Provider></KabukListeBaglam.Provider>)
      expect(screen.queryByRole('button', { name: /^Teklif listesine git/ })).toBeNull()
      cleanup()
    }
    render(<KabukListeBaglam.Provider value={dolu([{ sku: 'A', ad: 'A', adet: 2 }])}><OlcuBaglam.Provider value={false}><SeriGovdesi dil="tr" veri={VERI} katalogHazir katalogHavuzu={[]} /></OlcuBaglam.Provider></KabukListeBaglam.Provider>)
    expect(screen.getByRole('button', { name: /^Teklif listesine git/ }).textContent).toContain('(2 ürün)')
  })

  describe('URN-352: sayfa sonu katalog adımı (prototip katalog.js "11-24 Recep", ss.katalog-ac / ss.katalog-indir)', () => {
    const KOK = 'https://katalog.venthub.com.tr'
    const MODLU: SeriSayfasi = { ...VERI, katalogSayfasiVar: true, katalogDosyasi: 'lineo', katalogBasligi: 'Lineo kataloğu', kod: 'vortice-lineo-quiet' }
    const adimDugmesi = (ad: RegExp) => screen.queryByRole('button', { name: ad })

    afterEach(() => {
      vi.unstubAllEnvs()
      vi.restoreAllMocks()
    })

    it('(a) katalog modu varsa adım "Kataloğu açın" olur ve modu açar (PDF olsa bile mod önceliklidir); belgeler sayfasına gitmez', async () => {
      vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', KOK)
      const acilan = vi.spyOn(window, 'open').mockReturnValue(null)
      ciz(false, MODLU)
      expect(adimDugmesi(/Kataloğu indirin/)).toBeNull()
      fireEvent.click(adimDugmesi(/Kataloğu açın/) as HTMLElement)
      // Görüntüleyici veri dosyasını ister (zemin görselleri yoksa kip açılmaz ve kapaktaki düğmenin yanında hata metni çıkar): adım kapak düğmesiyle aynı işlevi çağırır.
      expect(await screen.findByRole('status')).toBeTruthy()
      expect(kipVerisi.istek).toHaveBeenCalledTimes(1)
      expect(kipVerisi.istek).toHaveBeenCalledWith('lineo', 'tr')
      expect(itme.push).not.toHaveBeenCalled()
      expect(acilan).not.toHaveBeenCalled()
    })

    it('(b) mod yok, serinin PDF\'i var: "Kataloğu indirin (PDF · 40 sayfa)" PDF\'i yeni sekmede açar; EN sayfada İngilizce metin', () => {
      vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', KOK)
      const acilan = vi.spyOn(window, 'open').mockReturnValue(null)
      ciz(false, { ...VERI, kod: 'vortice-lineo-quiet' })
      expect(adimDugmesi(/Kataloğu açın/)).toBeNull()
      const dugme = adimDugmesi(/Kataloğu indirin/)
      expect(dugme?.textContent).toContain('Kataloğu indirin (PDF · 40 sayfa)')
      fireEvent.click(dugme as HTMLElement)
      expect(acilan).toHaveBeenCalledWith('https://katalog.venthub.com.tr/vortice/Doc_Pubblicita_Lineo_Range_193047.pdf', '_blank', 'noopener,noreferrer')
      expect(itme.push).not.toHaveBeenCalled()
      cleanup()
      ciz(false, { ...VERI, kod: 'vortice-lineo-quiet' }, 'en')
      expect(adimDugmesi(/Download the catalogue/)?.textContent).toContain('Download the catalogue (PDF · 40 pages)')
    })

    it('(c) mod da PDF de yoksa adım hiç çizilmez: seri kodu dizinde yok, kod hiç yok ve PDF kökü yapılandırılmamış', () => {
      vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', KOK)
      for (const veri of [{ ...VERI, kod: 'seri-yok-x' }, VERI]) {
        ciz(false, veri)
        expect(adimDugmesi(/Kataloğu (açın|indirin)/)).toBeNull()
        expect(adimDugmesi(/^Teklif listesine git/)).toBeNull()
        cleanup()
      }
      vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', '')
      ciz(false, { ...VERI, kod: 'vortice-lineo-quiet' })
      expect(adimDugmesi(/Kataloğu (açın|indirin)/)).toBeNull()
    })
  })

  it('URN-377 A4: "Baktığınız:" kısa ad varken de TAM (markasız) seri adını yazar (prototip katalog.js `ad: c.ad || V.seri(f).ad`); kısa ad yalnız h1 ve kırıntıda', () => {
    ciz(false, { ...VERI, kisaAd: 'Lineo Quiet' })
    expect(screen.getByText('Baktığınız: Lineo Quiet Sessiz Kanal Fanları. Buradan devam edebilirsiniz.')).toBeTruthy()
  })

  it('üst aile adı okunmadıysa o bölüm ve kırıntı öğesi çizilmez (uydurma ad yok)', () => {
    ciz(false, { ...VERI, ustAile: null, ailedekiler: [] })
    expect(screen.queryByRole('heading', { level: 2, name: /öteki ürünleri/ })).toBeNull()
    expect(document.querySelector('nav[aria-label]')?.textContent).not.toContain('Lineo serisi')
  })

  it('"Sırada ne var?": durum satırı seri adını dile göre taşır; tür kartı ve öteki seri kartı sayfa geçişi yapar (SR-89..92)', () => {
    ciz()
    expect(screen.getByRole('heading', { name: 'Sırada ne var?' })).toBeTruthy()
    expect(screen.getByText('Baktığınız: Lineo Quiet Sessiz Kanal Fanları. Buradan devam edebilirsiniz.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Kanal Tipi Fanlar: bütün 16 seri/ }))
    expect(itme.push).toHaveBeenCalledWith('/tr/urunler/kanal-tipi-fanlar')
    const oteki = screen.getByRole('button', { name: /CA ES/ })
    fireEvent.click(oteki)
    expect(itme.push).toHaveBeenLastCalledWith('/tr/urunler/kanal-tipi-fanlar')
    expect(oteki.textContent).toContain('8 model')
  })

  it('URN-410 B: türde öteki seri yoksa "Sırada ne var?" grubun öteki türlerini "<Grup> grubundaki öteki türler" başlığıyla verir (prototip katalog.js sonraki(seri): ss.length ? ss : tl); öteki tür de yoksa başlık öteki seriler kalır, tür satırı çizilmez', () => {
    const tur = { ad: 'Kanal Isıtıcıları', href: '/tr/urunler/kanal-isiticilari', seriSayisi: 1, otekiler: [] }
    const turler = [{ slug: 'su', ad: 'Sulu Isıtıcılar', href: '/tr/urunler/sulu', modelSayisi: 12, seriler: [] }, { slug: 'el', ad: 'Elektrikli', href: '/tr/urunler/elektrikli', modelSayisi: 1, seriler: [] }]
    render(
      <OlcuBaglam.Provider value={false}>
        <SeriGovdesi dil="tr" veri={{ ...VERI, tur }} grupOtekiTurleri={{ grup: 'Isıtma', turler }} />
      </OlcuBaglam.Provider>,
    )
    expect(screen.getByText('Isıtma grubundaki öteki türler')).toBeTruthy()
    const su = screen.getByRole('button', { name: /Sulu Isıtıcılar/ })
    expect(su.textContent).toContain('12 model')
    fireEvent.click(su)
    expect(itme.push).toHaveBeenLastCalledWith('/tr/urunler/sulu')
    expect(screen.queryByText(/Kanal Isıtıcıları: öteki seriler/)).toBeNull()
    cleanup()
    // Öteki seri varken tür satırı çizilmez (grup verilse bile): seri satırı kazanır.
    render(
      <OlcuBaglam.Provider value={false}>
        <SeriGovdesi dil="tr" veri={VERI} grupOtekiTurleri={{ grup: 'Isıtma', turler }} />
      </OlcuBaglam.Provider>,
    )
    expect(screen.queryByText(/grubundaki öteki türler/)).toBeNull()
    expect(screen.getByRole('button', { name: /CA ES/ })).toBeTruthy()
    cleanup()
    // Grup yok (tür hiçbir grupta değil): tür satırı çizilmez.
    ciz(false, { ...VERI, tur })
    expect(screen.queryByText(/grubundaki öteki türler/)).toBeNull()
  })

  it('Ölçüler bölümü olcu verisi varken çizim ve harf tablosunu çizer, yokken hiç çizilmez', () => {
    ciz()
    expect(document.querySelector('#k-olculer')).toBeNull()
    cleanup()
    const olcu = olcuCizimiOku({ harf: ['A'], olcu: { 'VRT-1': { A: 156 } }, cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: [] }], kaynak: { belge: 'Katalog', sayfa: '5' } })
    ciz(false, { ...VERI, olcu })
    expect(document.querySelector('#k-olculer')?.hasAttribute('data-yer-tutucu')).toBe(false)
    expect(document.querySelector('#k-olculer [data-olcu-cizim]')).not.toBeNull()
    expect(screen.getByText('Katalog · s.5')).toBeTruthy()
  })

  it('Hangisi bana göre kartları ve Yapısı ve parçaları kesiti seri kaydından çizilir; yokken yer tutucu (SR-17)', () => {
    ciz()
    expect(document.querySelector('#k-hangisi')).toBeNull()
    expect(document.querySelector('#k-kesit')).toBeNull()
    cleanup()
    const kayit = seriKaydiOku(
      {
        hangisi: [{ ad: { tr: 'EC motor', en: 'EC' }, ne: { tr: 'İki hızlı EC motor.', en: 'EC' } }],
        kesit: { baslik: { tr: 'Sessizliğin arkasındaki yapı', en: 'Design' }, gorsel: 'https://medya.example/yapi.png', alt: { tr: 'Kesit', en: 'Cutaway' }, isaretler: [{ x: 10, y: 20, ad: { tr: 'Motor yuvası', en: 'Motor' } }] },
      },
      'tr',
    )
    ciz(false, { ...VERI, kayit })
    expect(document.querySelector('#k-hangisi')?.hasAttribute('data-yer-tutucu')).toBe(false)
    expect(screen.getByText('İki hızlı EC motor.')).toBeTruthy()
    expect(document.querySelector('#k-kesit')?.hasAttribute('data-yer-tutucu')).toBe(false)
  })

  it('seri_kaydi bölümleri: Ayrıntılar bloklardan, Aksesuarlar yalnız aksesuar bölümünden, SSS sorulardan; yokken hiç çizilmez', () => {
    ciz()
    for (const id of ['#k-ayrinti', '#k-aksesuar', '#k-sss']) expect(document.querySelector(id)).toBeNull()
    cleanup()
    const kayit = seriKaydiOku(
      {
        bloklar: [{ baslik: { tr: 'Sessizlik verisi', en: 'Noise' }, kaynak: { tr: 'Katalog s.12', en: 'p.12' }, ogeler: [{ b: { tr: 'Ses', en: 'Sound' }, t: { tr: 'Üç noktada ölçülür.', en: 'x' } }] }],
        sss: [{ s: { tr: 'Sessiz mi?', en: 'Quiet?' }, c: { tr: 'Evet.', en: 'Yes.' } }],
      },
      'tr',
    )
    ciz(false, { ...VERI, kayit })
    expect(document.querySelector('#k-ayrinti')?.hasAttribute('data-yer-tutucu')).toBe(false)
    expect(screen.getByText('Sessizlik verisi')).toBeTruthy()
    expect(screen.getByText('Sessiz mi?')).toBeTruthy()
    // aksesuar bölümü yok: bölüm çizilmez, bloktan üretilmez
    expect(document.querySelector('#k-aksesuar')).toBeNull()
  })

  it('URN-354: kesit çiziliyorsa "Yapı…" bloğu Ayrıntılar\'da tekrarlanmaz; kesit yoksa blok durur (prototip Aile.dc.html:144)', () => {
    const ham = {
      bloklar: [
        { baslik: { tr: 'Yapı ve bileşenler', en: 'Structure' }, ogeler: [{ b: { tr: 'Motor', en: 'Motor' }, t: { tr: 'Dış rotorlu.', en: 'External rotor.' } }] },
        { baslik: { tr: 'Montaj ve bakım', en: 'Installation' }, ogeler: [{ b: { tr: 'Montaj', en: 'Install' }, t: { tr: 'Kanala bağlanır.', en: 'Duct.' } }] },
      ],
      kesit: { baslik: { tr: 'Yapı kesiti', en: 'Cutaway' }, gorsel: 'https://medya.example/yapi.png', alt: { tr: 'Kesit', en: 'Cutaway' }, isaretler: [{ x: 10, y: 20, ad: { tr: 'Motor yuvası', en: 'Motor' } }] },
    }
    ciz(false, { ...VERI, kayit: seriKaydiOku(ham, 'tr') })
    expect(screen.queryByText('Yapı ve bileşenler')).toBeNull()
    expect(screen.getByText('Montaj ve bakım')).toBeTruthy()
    cleanup()
    const { kesit: _kesit, ...kesitsiz } = ham
    void _kesit
    ciz(false, { ...VERI, kayit: seriKaydiOku(kesitsiz, 'tr') })
    expect(screen.getByText('Yapı ve bileşenler')).toBeTruthy()
  })

  it('"bütün N seri" kartı yalnız türdeki seri sayısı - 1, gösterilen öteki serilerden çoksa çizilir (SR-91)', () => {
    ciz(false, { ...VERI, tur: { ad: 'Kanal Tipi Fanlar', href: '/tr/urunler/kanal-tipi-fanlar', seriSayisi: 2, otekiler: [{ slug: 'ca-es', ad: 'CA ES', modelSayisi: 8, href: '/tr/urunler/kanal-tipi-fanlar' }] } })
    expect(screen.queryByRole('button', { name: /bütün/ })).toBeNull()
    expect(screen.getByRole('button', { name: /CA ES/ })).toBeTruthy()
  })

  it('kasa bölümü (SR-101): bölüm adı başlık, serinin tam adı alt satır, ürünler foto ve bağlantıyla; şeritte de görünür', () => {
    ciz(false, {
      ...VERI,
      kasalar: [{ id: 'kasalar', baslik: 'Kasalar ve Valf Grupları', alt: 'Avens QE B Kasa Serisi', urunler: [{ slug: 'AVE-11560', ad: 'QE-B 1', href: '/tr/urunler/avens-qe-b-kasa-p-ave-11560', foto: 'https://medya.example/a.webp' }] }],
    })
    const bolum = document.querySelector('#k-kasalar')
    expect(bolum).not.toBeNull()
    expect(within(bolum as HTMLElement).getByRole('heading', { name: 'Kasalar ve Valf Grupları' })).toBeTruthy()
    expect(within(bolum as HTMLElement).getByText('Avens QE B Kasa Serisi')).toBeTruthy()
    expect(within(bolum as HTMLElement).getByRole('link', { name: /QE-B 1/ }).getAttribute('href')).toBe('/tr/urunler/avens-qe-b-kasa-p-ave-11560')
  })

  it('kasa yokken bölüm çizilmez', () => {
    ciz()
    expect(document.querySelector('#k-kasalar')).toBeNull()
  })

  it('tür yoksa öteki seri satırı ve tür kartı çizilmez; model seçme kartı kalır', () => {
    ciz(false, { ...VERI, tur: null })
    expect(screen.queryByRole('button', { name: /bütün/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Model seçip teklif listesine ekleyin/ })).toBeTruthy()
  })

  it('değeri olmayan kapak hücresi çizilmez (uydurma "—" yok)', () => {
    ciz(false, { ...VERI, ozet: { ses: null, cap: null, debi: '2.890', basinc: null } })
    expect(screen.queryByText('En düşük ses')).toBeNull()
    expect(screen.queryByText('En yüksek basınç')).toBeNull()
    expect(screen.getAllByText('En yüksek debi').length).toBeGreaterThan(0)
  })

  it('İngilizce: Türkçe kalıntı ve çözülmemiş anahtar yok; durum satırındaki ad dile göre', () => {
    ciz(false, { ...VERI, ad: 'Vortice Lineo Quiet Inline Duct Fans' }, 'en')
    const govde = document.body.textContent ?? ''
    expect(govde).not.toContain('⟦')
    for (const tr of ['Baktığınız', 'Sırada ne var', 'Modeller', 'Başa dön', 'En düşük', 'Sessiz Kanal']) expect(govde, tr).not.toContain(tr)
    expect(govde).toContain('You are viewing Lineo Quiet Inline Duct Fans. Continue from here.')
    expect(screen.getByRole('button', { name: /Lineo Quiet Inline Duct Fans models/ })).toBeTruthy()
  })

  it('adsız düğme yok: her düğmenin erişilebilir adı dolu (masaüstü ve telefon)', () => {
    for (const mobil of [false, true]) {
      ciz(mobil)
      const adsiz = screen.getAllByRole('button', { hidden: true }).filter((b) => (b.getAttribute('aria-label') ?? b.getAttribute('title') ?? b.textContent ?? '').trim() === '')
      expect(adsiz.map((b) => b.outerHTML)).toEqual([])
      cleanup()
    }
  })

  it('erişilebilirlik: axe ihlali yok', async () => {
    const { container } = ciz()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('SeriBulunamadi (SR-103, EK-1d)', () => {
  it('h1 + açıklama + "Ürünler" çıkış bağlantısı; sessiz boş sayfa yok', () => {
    render(<SeriBulunamadi dil="tr" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Seri bulunamadı' })).toBeTruthy()
    expect(screen.getByText('Bu adresteki seri bulunamadı. Ürünler sayfasından ya da aramadan seçin.')).toBeTruthy()
    expect(within(document.body).getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/urunler')
    cleanup()
    render(<SeriBulunamadi dil="en" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Series not found' })).toBeTruthy()
    expect(within(document.body).getByRole('link', { name: 'Products' }).getAttribute('href')).toBe('/en/products')
  })
})

describe('yardımcılar', () => {
  it('markasizAd: marka adı başta ise (büyük/küçük harf farkı gözetmeden) çıkarılır, değilse ad aynen', () => {
    expect(markasizAd('Vortice Lineo Quiet', 'Vortice')).toBe('Lineo Quiet')
    expect(markasizAd('VORTICE Lineo', 'Vortice')).toBe('Lineo')
    expect(markasizAd('Lineo Quiet', 'Vortice')).toBe('Lineo Quiet')
    expect(markasizAd('Vorticel Lineo', 'Vortice')).toBe('Vorticel Lineo')
    expect(markasizAd('Lineo', undefined)).toBe('Lineo')
  })

  it('seriBaslikAdi: ailede seri varsa kısa ad; yoksa markasız tam ad; tam ad boş ya da yalnız marka ise kısa ada, o da yoksa ada düşer', () => {
    const rdh = { ad: 'Nicotra Gebhardt RDH Seyrek Kanatlı Radyal Fanlar', kisaAd: 'RDH', marka: 'Nicotra Gebhardt' }
    expect(seriBaslikAdi({ ...rdh, ailedeSeriVar: false })).toBe('RDH Seyrek Kanatlı Radyal Fanlar')
    expect(seriBaslikAdi({ ...rdh, ailedeSeriVar: true })).toBe('RDH')
    expect(seriBaslikAdi({ ad: 'Danfoss VLT HVAC Drive FC 102', kisaAd: 'FC 102', marka: 'Danfoss', ailedeSeriVar: false })).toBe('VLT HVAC Drive FC 102')
    expect(seriBaslikAdi({ ad: 'Vortice Ariett', kisaAd: 'ARIETT', marka: 'Vortice', ailedeSeriVar: false })).toBe('Ariett')
    // Tam ad yalnız markadan ibaret: kısa ada düşer; kısa ad da yoksa ad aynen kalır.
    expect(seriBaslikAdi({ ad: 'SEAT', kisaAd: 'Seri A', marka: 'SEAT', ailedeSeriVar: false })).toBe('Seri A')
    expect(seriBaslikAdi({ ad: 'SEAT', marka: 'SEAT', ailedeSeriVar: false })).toBe('SEAT')
    expect(seriBaslikAdi({ ad: '   ', kisaAd: 'X', ailedeSeriVar: false })).toBe('X')
    // Kısa ad tanımsız ya da boş: ailede seri olsa da tam ad.
    expect(seriBaslikAdi({ ad: 'Vortice Punto Evo', marka: 'Vortice', ailedeSeriVar: true })).toBe('Punto Evo')
    expect(seriBaslikAdi({ ad: 'Vortice Punto Evo', kisaAd: ' ', marka: 'Vortice', ailedeSeriVar: true })).toBe('Punto Evo')
  })

  it('seriGovdesiVarsa: seri olmayan tür için null (çağıran genel gövdeye düşer), yükleyiciye gidilmez', async () => {
    expect(await seriGovdesiVarsa({ dil: 'tr', slug: 'x', adres: '/tr/urunler/x', tur: 'kategori' })).toBeNull()
    expect(await seriGovdesiVarsa({ dil: 'tr', slug: 'x', adres: '/tr/urunler/x', tur: 'urun' })).toBeNull()
  })
})
