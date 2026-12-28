import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AileGovdesi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/aile-govdesi'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import { aileIcerigiCoz } from './aile-icerik'
import type { AileSayfasi, AileSerisi } from './aile-sayfasi'
import { olcuCizimiOku } from './olcu-cizimi'
import type { EgriKademesi } from './model-sayfasi'
import { seriKaydiOku } from './seri-kaydi'
import type { SeriModeli, SeriSayfasi } from './seri-sayfasi'

const itme = vi.hoisted(() => ({ push: vi.fn() }))
const adres = vi.hoisted(() => ({ sorgu: '' }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: itme.push }), useSearchParams: () => new URLSearchParams(adres.sorgu) }))

/**
 * Seri ailesi gövdesi (URN-312, TSR-203): sahte olan yalnız veri; sözlük, rota tablosu ve DS çizimi GERÇEKTİR. Beklenen metinler düz yazıdır
 * (bağımsız kaynak: şartname AL tablosu ve prototip sözlüğü). Dolu içerikle bütün bölümler çizilir; içerik `null` iken içeriğe bağlı bölümler hiç çizilmez.
 */

const EGRI: EgriKademesi[] = [{ ad: 'Hız 1', pq: [[0, 400], [1000, 0]] }]

function model(sku: string, ad: string, cap: number, debi: number, ek: Partial<SeriModeli> = {}): SeriModeli {
  return { sku, ad, href: `/tr/urunler/${sku.toLowerCase()}`, degerler: [{ v: String(debi), birim: 'm³/h' }], suz: { cap }, gorseller: [], adlar: { tr: ad, en: ad }, adresler: { tr: `/tr/urunler/${sku.toLowerCase()}`, en: null }, debi, egri: EGRI, ...ek }
}

const OLCU = olcuCizimiOku({ harf: ['A'], olcu: { 'VRT-1': { A: 156 } }, cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: [] }], kaynak: { belge: 'Katalog', sayfa: '5' } })
const KAYIT = seriKaydiOku({ aksesuar: { kaynak: { tr: 'Katalog s.9', en: 'p.9' }, ogeler: [{ b: { tr: 'POT-IT · 12826', en: 'POT-IT · 12826' }, t: { tr: 'Potansiyometre', en: 'Potentiometer' } }] } }, 'tr')

function detay(ad: string, adres: string, modeller: SeriModeli[], ses: number, ek: Partial<SeriSayfasi> = {}): SeriSayfasi {
  return {
    ad, adres, marka: { ad: 'Vortice' }, tanim: `${ad} açıklaması.`, kapakFoto: `https://medya.venthub.com.tr/urun/${ad}.webp`,
    kategoriler: [{ ad: 'Ticari ve Endüstriyel Fanlar', href: '/tr/urunler/ticari' }, { ad: 'Kanal Tipi Fanlar', href: '/tr/urunler/kanal-tipi-fanlar' }],
    ustAile: { ad: 'Lineo' }, modelSayisi: modeller.length, modeller, sutunlar: ['debi'], suzgecler: [{ id: 'cap', baslik: 'Kanal çapı (mm)', secenekler: [{ deger: 100, ad: '100', n: 1 }, { deger: 200, ad: '200', n: 1 }] }],
    ozet: { ses: String(ses).replace('.', ','), cap: 'Ø100–200', debi: '2.590', basinc: '559' },
    ozetSayi: { ses, capAlt: 100, capUst: 200, debi: 2590, basinc: 559 },
    aralik: { cap: { alt: 100, ust: 200 }, debi: { alt: 200, ust: 2590 }, ses: { alt: ses, ust: ses + 24 } },
    ses: [{ sku: modeller[0]?.sku ?? '', ad: modeller[0]?.ad ?? '', hizlar: [{ ad: '1', db: ses, mesafe: null }, { ad: '3', db: ses + 8, mesafe: null }] }],
    sesTablosuVar: true, egri: null, ailedekiler: [], tur: { ad: 'Kanal Tipi Fanlar', href: '/tr/urunler/kanal-tipi-fanlar', seriSayisi: 6, otekiler: [{ slug: 'ca-es', ad: 'CA ES', modelSayisi: 8, href: '/tr/urunler/ca-es' }] },
    olcu: null, olcuAdlari: {}, kayit: null, kasalar: [], ...ek,
  }
}

const D0 = detay('Lineo', '/tr/urunler/vortice-lineo-kanal-fanlari', [model('VRT-1', 'Lineo 100', 100, 200), model('VRT-2', 'Lineo 200', 200, 2590)], 37.9)
const D1 = detay('Lineo Quiet', '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari', [model('VRT-3', 'Quiet 100', 100, 260)], 25, { olcu: OLCU, kayit: KAYIT })
const D2 = detay('Lineo ES', '/tr/urunler/vortice-lineo-es-kanal-tipi-fanlar', [model('VRT-4', 'ES 100', 100, 260)], 31.6)

function aileSerisi(kod: string, d: SeriSayfasi, ek: Partial<AileSerisi> = {}): AileSerisi {
  return { kod, slug: kod, ad: d.ad, adres: d.adres, tanim: d.tanim, foto: d.kapakFoto ?? '', fotoAlt: `Vortice · ${d.ad}`, modelSayisi: d.modelSayisi, ozet: d.ozet, sesMin: d.ozetSayi?.ses ?? null, ...ek }
}

const ICERIK = aileIcerigiCoz({
  iddia: { tr: 'Sessiz çalışan, karma akışlı kanal fanı', en: 'Quiet-running mixed-flow inline duct fan' },
  kaynak: { tr: 'Kaynak: Vortice LINEO kataloğu, Mayıs 2026 (193047)', en: 'Source: Vortice LINEO catalogue, May 2026 (193047)' },
  ozet: {
    'vortice-lineo': { metin: { tr: 'Ses emici kabuk taşımayan, kısa ve hafif gövdeli seri.', en: 'A short, light series.' }, sinir: { tr: 'Sınır', en: 'Limit' } },
    'vortice-lineo-quiet': { metin: { tr: 'Dış gövdede bütünleşik ses emici kaplama vardır. İkinci cümle aile sayfasında çizilmez.', en: 'Integrated lining. Second sentence is not drawn.' }, sinir: { tr: 'Sınır', en: 'Limit' } },
  },
  sss: [{ s: { tr: 'Lineo ile Lineo Quiet farkı nedir?', en: 'What is the difference?' }, c: { tr: 'Quiet kaplamalıdır.', en: 'Quiet is lined.' } }],
  sesNot: { tr: 'Katalog değeri: ses basıncı, emiş, 3 m.', en: 'Catalogue value.' },
  katalogModu: { katalog: 'lineo', baslik: { tr: 'Katalog modu', en: 'Catalogue mode' }, toplam: 40, sayfa: {} },
})

function aile(icerik: AileSayfasi['icerik'], ek: Partial<AileSayfasi> = {}): AileSayfasi {
  const seriler = [aileSerisi('vortice-lineo', D0), aileSerisi('vortice-lineo-quiet', D1), aileSerisi('vortice-lineo-es', D2)]
  return {
    ad: 'Lineo', adres: '/tr/urunler/vortice-lineo-serisi', marka: { ad: 'Vortice' }, etiket: 'Vortice · Kanal Tipi Fanlar', tanim: 'Kanal içine monte edilebilen karma akışlı fan.',
    seriler, modelSayisi: 4, ozet: { ses: '25,0', cap: 'Ø100–200', debi: '2.590', basinc: '559' },
    kapak: { foto: seriler[1]?.foto ?? '', alt: 'Vortice · Lineo · Kanal Tipi Fanlar', kucukler: seriler.map((s) => ({ src: s.foto ?? '', ad: s.ad, alt: s.fotoAlt })) },
    icerik, detay: [D0, D1, D2], bos: [], ...ek,
  }
}

function ciz(veri: AileSayfasi, dil: 'tr' | 'en' = 'tr', mobil = false) {
  return render(
    <OlcuBaglam.Provider value={mobil}>
      <AileGovdesi dil={dil} veri={veri} katalogHazir />
    </OlcuBaglam.Provider>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  itme.push.mockReset()
})
afterEach(() => {
  cleanup()
  adres.sorgu = ''
})

const metin = () => document.body.textContent ?? ''

describe('AileGovdesi: dolu içerik (AL-14..46)', () => {
  it('kapak: tek h1; etiket "Vortice · Lineo serisi · 3 ürün" (seri sayısı), ad, iddia; sayaçlar; düğmeler', () => {
    ciz(aile(ICERIK))
    const h1 = screen.getAllByRole('heading', { level: 1 })
    expect(h1).toHaveLength(1)
    expect(h1[0]?.textContent).toContain('Vortice · Lineo serisi · 3 ürün')
    expect(h1[0]?.textContent).toContain('Sessiz çalışan, karma akışlı kanal fanı')
    for (const t of ['En düşük ses', '25,0 dB(A)', 'Ø100–200', '2.590 m³/h', '559 Pa', 'Katalog modu', 'Modeller ↓']) expect(screen.getAllByText(t).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Fan performansı ↓/).length).toBeGreaterThan(0)
  })

  it('B-8: seri makalesi olan ailede kapak seri kartları #seri-<kod> çapasına gider ve hedef çizilir (ölü çapa yok)', () => {
    ciz(aile(ICERIK))
    const kartlar = [...document.querySelectorAll<HTMLAnchorElement>('[data-aile-seri-kartlari] a')]
    expect(kartlar.map((a) => a.getAttribute('href'))).toEqual(['#seri-vortice-lineo', '#seri-vortice-lineo-quiet', '#seri-vortice-lineo-es'])
    for (const a of kartlar) expect(document.getElementById((a.getAttribute('href') ?? '').slice(1))).not.toBeNull()
    // URN-422: ölçü ile birim bölünmez boşlukla (U+00A0) bağlanır; görünen metin boşluk türü dışında aynı.
    expect(kartlar[0]?.textContent?.replace(/\u00a0/g, ' ')).toContain('200–2.590 m³/h · 37,9 dB(A)')
  })

  it('seri makaleleri: ürün sayısı kadar blok, zikzak sıra, özet, sayılar, kaynak; özeti olmayan seri (Lineo ES) metinsiz çizilir', () => {
    ciz(aile(ICERIK))
    const makaleler = [...document.querySelectorAll('[data-al-seri]')]
    expect(makaleler.map((a) => a.getAttribute('data-ters'))).toEqual(['0', '1', '0'])
    // Sıra etiketi "NN / TT" (prototip Aile.dc.html:149: padStart(i+1) + ' / ' + padStart(seri sayısı)).
    expect(makaleler.map((m) => /(\d\d \/ \d\d)/.exec(m.textContent ?? '')?.[1])).toEqual(['01 / 03', '02 / 03', '03 / 03'])
    expect(metin()).toContain('Ses emici kabuk taşımayan, kısa ve hafif gövdeli seri.')
    expect(makaleler[2]?.querySelector('[data-al-ozet]')).toBeNull()
    expect(metin()).toContain('Dış gövdede bütünleşik ses emici kaplama vardır.')
    expect(metin()).not.toContain('İkinci cümle aile sayfasında çizilmez')
    expect(metin()).toContain('Kaynak: Vortice LINEO kataloğu, Mayıs 2026 (193047)')
    expect(screen.getAllByText('Lineo ürünleri').length).toBeGreaterThan(0)
  })

  it('URN-410: seri makaleleri arası boşluk prototipteki 28 (bosluk-28), 24 değil; fark tablosu aralık yazar (Ø önekli tek değer değil)', () => {
    ciz(aile(ICERIK))
    const kap = document.querySelector('[data-aile-seri-makaleleri]') as HTMLElement
    expect(kap.style.gap).toBe('var(--bosluk-28)')
    const fark = document.getElementById('k-fark')?.textContent ?? ''
    expect(fark).toContain('100–200')
    expect(fark).not.toContain('Ø100')
  })

  it('URN-410: Ses bölümünün altında prototipteki 24 px boşluk durur (data-al-sesfark margin-bottom, Aile.dc.html:29)', () => {
    ciz(aile(ICERIK))
    const kart = document.querySelector('#k-ses [data-al-sesfark]') as HTMLElement | null
    expect(kart).not.toBeNull()
    expect(kart?.style.marginBottom).toBe('var(--bosluk-24)')
  })

  it('ses çubukları kartı: başlıktaki ölçüm mesafesi kademe satırından gelir (URN-341): 2 m, 3 m, boş (yalnız "Ø100", sabit "3 m, serbest alan" yok), karışık (kart yok)', () => {
    const mesafeli = (m0: number | null, m1: number | null): AileSayfasi => {
      const hiz = (d: SeriSayfasi, m: number | null): Partial<SeriSayfasi> => ({ ses: [{ sku: d.modeller[0]?.sku ?? '', ad: d.modeller[0]?.ad ?? '', hizlar: [{ ad: '1', db: 20, mesafe: m }, { ad: '3', db: 28, mesafe: m }] }] })
      const d0 = { ...D0, ...hiz(D0, m0) }
      const d1 = { ...D1, ...hiz(D1, m1) }
      return aile(ICERIK, { detay: [d0, d1, D2] })
    }
    const baslikSes = (): string => document.getElementById('k-ses')?.textContent ?? ''
    ciz(mesafeli(2, 2))
    expect(baslikSes()).toContain('Ø100 · 2 m')
    cleanup()
    ciz(mesafeli(3, 3))
    expect(baslikSes()).toContain('Ø100 · 3 m')
    cleanup()
    ciz(mesafeli(null, null))
    expect(baslikSes()).toContain('Ø100')
    expect(baslikSes()).not.toMatch(/Ø100 · \d|serbest alan|free field/)
    cleanup()
    ciz(mesafeli(2, 3))
    expect(document.getElementById('k-ses')).toBeNull()
  })

  it('fark tablosu, ses çubukları (en sessiz koyu), fan performansı, SSS ve "öteki seriler" en sonda', () => {
    ciz(aile(ICERIK))
    expect(screen.getAllByText('Lineo ürünleri arasındaki fark').length).toBeGreaterThan(0)
    expect(screen.getAllByText('3 ürün yan yana').length).toBeGreaterThan(0)
    expect(metin()).toContain('Aynı çap, en yüksek hızda emiş sesi')
    // sesNot: prototip şablonu okumaz (OPS 24 Aralık); DB alanı kalır, çizim yok.
    expect(metin()).not.toContain('Katalog değeri: ses basıncı, emiş, 3 m.')
    expect(document.querySelector('[data-al-sesfark]')).not.toBeNull()
    expect(document.getElementById('k-performans')).not.toBeNull()
    // URN-377/A2 (prototip Aile.dc.html:114): hız etiketi sıradan ("1. hız"), veri etiketinden ("Hız 1") değil.
    expect(document.getElementById('k-performans')?.textContent).toContain('1. hız')
    expect(document.getElementById('k-performans')?.textContent).not.toContain('Hız 1')
    expect(screen.getAllByText('Lineo hakkında sık sorulanlar').length).toBeGreaterThan(0)
    expect(metin()).toContain('Lineo ile Lineo Quiet farkı nedir?')
    const sirada = metin().indexOf('Sırada ne var')
    expect(sirada).toBeGreaterThan(metin().indexOf('Lineo hakkında sık sorulanlar'))
    expect(metin().indexOf('Kanal Tipi Fanlar: öteki seriler')).toBeGreaterThan(sirada)
  })

  it('AL-42 (URN-410 ek): Aksesuarlar başlığının altında seçili serinin kaynak satırı durur, Ölçüler başlığında yoktur (prototip Aile.dc.html:33); "Sırada ne var?" liste kartı boş listede çizilmez, doluyken sayıyla durur (URN-372/A4b, SR-90)', () => {
    ciz(aile(ICERIK))
    expect(within(document.getElementById('k-olculer') as HTMLElement).queryByText(/Katalog/)).toBeNull() // eski sınav: tek eşleşme bu kaynak satırıydı
    expect(within(document.getElementById('k-aksesuar') as HTMLElement).getByText('Katalog s.9')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Teklif listesine git/ })).toBeNull()
    cleanup()
    const dolu = (urunler: KabukListesi['urunler']): KabukListesi => ({ urunler, ekle: () => {}, onAdet: () => {}, onSil: () => {}, onGeriKoy: () => {}, onTemizle: () => {}, onAc: () => {}, iller: [] })
    render(<KabukListeBaglam.Provider value={dolu([{ sku: 'A', ad: 'A', adet: 3 }])}><OlcuBaglam.Provider value={false}><AileGovdesi dil="tr" veri={aile(ICERIK)} katalogHazir /></OlcuBaglam.Provider></KabukListeBaglam.Provider>)
    expect(screen.getByRole('button', { name: /^Teklif listesine git/ }).textContent).toContain('(3 ürün)')
  })

  it('AL-50: aile kipinde "Seri · öteki ürünler" kartı çizilmez', () => {
    ciz(aile(ICERIK))
    expect(document.getElementById('k-oteki')).toBeNull()
  })

  it('Ölçüler ve Aksesuarlar en sessiz seriyle açılır (ölçü verisi olan); fark tablosu sütun başlığı seriyi seçer ve adres değişmez', () => {
    ciz(aile(ICERIK))
    expect(document.querySelector('#k-olculer [data-olcu-cizim]')).not.toBeNull()
    expect(screen.getAllByText(/POT-IT/).length).toBeGreaterThan(0)
    const baslik = screen.getAllByRole('button', { name: /Lineo$/ })[0]
    if (baslik !== undefined) fireEvent.click(baslik)
    expect(itme.push).not.toHaveBeenCalled()
  })

  it('ölçüsü olmayan seri seçilince "Ölçüler" başlığı ve şerit sekmesi çıkmaz; verisi olan seriye dönünce geri gelir (K2)', () => {
    ciz(aile(ICERIK))
    expect(document.getElementById('k-olculer')).not.toBeNull()
    // Fark tablosu başlıkları seriyi seçer; "Lineo" serisinin ölçü verisi yok.
    const fark = document.getElementById('k-fark')
    const lineo = Array.from(fark?.querySelectorAll('button') ?? []).find((b) => b.textContent?.trim().endsWith('Lineo'))
    if (lineo === undefined) throw new Error('Lineo başlığı yok')
    fireEvent.click(lineo)
    expect(document.getElementById('k-olculer')).toBeNull()
    expect(screen.queryAllByText('Ölçüler')).toHaveLength(0)
    const quiet = Array.from(fark?.querySelectorAll('button') ?? []).find((b) => b.textContent?.trim().endsWith('Lineo Quiet'))
    if (quiet === undefined) throw new Error('Lineo Quiet başlığı yok')
    fireEvent.click(quiet)
    expect(document.getElementById('k-olculer')).not.toBeNull()
  })

  it('URN-410 (prototip Aile.dc.html:175): "Serileri kıyasla" sütun başlığı seriyi SEÇER (sayfa açmaz, adres değişmez) ve seçili sütunda "seçili" etiketi durur', () => {
    ciz(aile(ICERIK))
    const kiyas = document.getElementById('k-serikiyas') as HTMLElement
    const baslikOf = (ad: string) => Array.from(kiyas.querySelectorAll('button')).find((b) => b.textContent?.trim().endsWith(ad))
    const seciliOf = () => Array.from(kiyas.querySelectorAll('button')).filter((b) => b.textContent?.includes('seçili')).map((b) => b.textContent?.replace('seçili', '').trim())
    // Açılışta tek seçili sütun var: ölçü verisi olan en sessiz seri.
    expect(seciliOf()).toEqual(['Lineo Quiet'])
    expect(document.getElementById('k-olculer')).not.toBeNull()
    const lineo = baslikOf('Lineo')
    if (lineo === undefined) throw new Error('Lineo başlığı yok')
    fireEvent.click(lineo)
    expect(itme.push).not.toHaveBeenCalled()
    expect(seciliOf()).toEqual(['Lineo'])
    // Seçim fark tablosuyla ortaktır: ölçü verisi olmayan seri seçilince Ölçüler bölümü çıkar gider.
    expect(document.getElementById('k-olculer')).toBeNull()
  })

  it('iki dil, iki ölçü: ham anahtar (⟦) çıkmaz', () => {
    for (const dil of ['tr', 'en'] as const) {
      for (const mobil of [false, true]) {
        ciz(aile(ICERIK), dil, mobil)
        const html = document.body.innerHTML
        const i = html.indexOf('⟦')
        expect(i === -1 ? '' : html.slice(Math.max(0, i - 80), i + 60), `${dil} ${mobil ? 'mobil' : 'masaüstü'}`).toBe('')
        cleanup()
      }
    }
  })
})

describe('AileGovdesi: yalnız sınırı kalan özet (URN-357, eleme sonrası paket)', () => {
  it('hiçbir serinin özet METNİ yoksa (yalnız sinir) "Seri özetleri" bölümü ve makaleleri çizilmez; en az bir metin varsa çizilir', () => {
    const sinirsiz = aileIcerigiCoz({ ozet: { 'vortice-lineo': { sinir: { tr: 'Sınır', en: 'Limit' } }, 'vortice-lineo-quiet': { sinir: { tr: 'Sınır 2', en: 'Limit 2' } } }, sss: [{ s: { tr: 'Soru?', en: 'Question?' }, c: { tr: 'Cevap.', en: 'Answer.' } }] })
    ciz(aile(sinirsiz))
    expect(document.getElementById('k-ozet')).toBeNull()
    expect(document.querySelector('[data-al-seri]')).toBeNull()
    cleanup()
    const metinli = aileIcerigiCoz({ ozet: { 'vortice-lineo': { metin: { tr: 'Kısa özet.', en: 'Short summary.' }, sinir: { tr: 'Sınır', en: 'Limit' } } } })
    ciz(aile(metinli))
    expect(document.getElementById('k-ozet')).not.toBeNull()
  })
})

describe('AileGovdesi: içerik null (içeriğe bağlı bölümler çizilmez)', () => {
  it('iddia, seri makaleleri, kaynak, SSS, fan performansı, katalog modu yok; kapak seri kartları doğrudan seri sayfasına gider; boş <p> yok', () => {
    ciz(aile(null, { tanim: null }))
    expect(document.querySelector('[data-aile-iddia]')).toBeNull()
    expect(document.querySelector('[data-al-seri]')).toBeNull()
    expect(document.getElementById('k-ozet')).toBeNull()
    expect(document.getElementById('k-sss')).toBeNull()
    expect(document.getElementById('k-performans')).toBeNull()
    expect(screen.queryByText('Katalog modu')).toBeNull()
    expect(screen.queryByText(/Fan performansı ↓/)).toBeNull()
    const kartlar = [...document.querySelectorAll<HTMLAnchorElement>('[data-aile-seri-kartlari] a')]
    expect(kartlar.map((a) => a.getAttribute('href'))).toEqual(['/tr/urunler/vortice-lineo-kanal-fanlari', '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari', '/tr/urunler/vortice-lineo-es-kanal-tipi-fanlar'])
    for (const p of document.querySelectorAll('p')) expect(p.textContent?.trim(), 'boş paragraf').not.toBe('')
    // Seri verisinden gelen bölümler içerik olmadan da çizilir.
    expect(document.getElementById('k-fark')).not.toBeNull()
    expect(document.getElementById('k-modeller')).not.toBeNull()
    expect(document.getElementById('k-serikiyas')).not.toBeNull()
  })
})

describe('AileGovdesi: sayfa sonu katalog adımı (URN-352; seri sayfasıyla aynı karar, katalog-adimi.ts)', () => {
  const KOK = 'https://katalog.venthub.com.tr'
  const dugme = (ad: RegExp) => screen.queryByRole('button', { name: ad })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('(a) içerikte katalog modu varsa adım "Kataloğu açın" olur; PDF olsa bile indirme çizilmez', () => {
    vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', KOK)
    ciz(aile(ICERIK))
    expect(dugme(/Kataloğu açın/)).not.toBeNull()
    expect(dugme(/Kataloğu indirin/)).toBeNull()
  })

  it('(b) mod yok, alt serinin PDF\'i var: "Kataloğu indirin (PDF · 40 sayfa)" PDF\'i yeni sekmede açar', () => {
    vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', KOK)
    const acilan = vi.spyOn(window, 'open').mockReturnValue(null)
    ciz(aile(null))
    expect(dugme(/Kataloğu açın/)).toBeNull()
    const d = dugme(/Kataloğu indirin/)
    expect(d?.textContent).toContain('Kataloğu indirin (PDF · 40 sayfa)')
    // Prototip `katalog.js` O(): kartın alt satırı `ss.alt-katalog` (OPS 24 Aralık, Tasarım ölçümü).
    expect(d?.textContent).toContain('Üreticinin kataloğu, sayfa sayfa; model tablosu ve ölçüler.')
    fireEvent.click(d as HTMLElement)
    expect(acilan).toHaveBeenCalledWith('https://katalog.venthub.com.tr/vortice/Doc_Pubblicita_Lineo_Range_193047.pdf', '_blank', 'noopener,noreferrer')
    expect(itme.push).not.toHaveBeenCalled()
  })

  it('(c) mod da PDF de yoksa (PDF kökü yok) adım hiç çizilmez', () => {
    vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', '')
    ciz(aile(null))
    expect(dugme(/Kataloğu (açın|indirin)/)).toBeNull()
  })
})
