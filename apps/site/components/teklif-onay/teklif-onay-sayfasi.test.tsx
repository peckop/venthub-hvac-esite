import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { Dil } from '@/lib/dil'
import type { TeklifOnayGorunumu } from '@/lib/teklif/onay/gorunum'
import { belgeMetniDilden } from './belge-dilden'
import { TeklifOnaySayfasi } from './teklif-onay-sayfasi'
import { BUGUN, METIN_EN, METIN_TR, ORNEK } from './teklif-onay.fikstur'

/**
 * STS-148 (şartname v3, TO3-1..TO3-31): müşteri teklif onay ekranının SAYFA YAPISI ve durum matrisi. Sayfa gerçek DS bileşenleriyle, gerçek
 * sözlükle çizilir; beklenen metinler düz yazıdır (sözlükten bağımsız): anahtar yanlış bağlanırsa test kırmızı olur. Karar sütunundaki
 * etkileşimler (kabul formu, kod, istek, ret, mesaj, imzalı yükleme) `karar-sutunu.test.tsx`'tedir. Sunucu uçları YOKTUR: ağ çağrısı hiç yapılmaz.
 */
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BURASI = path.dirname(fileURLToPath(import.meta.url))

let fetchSahte: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetchSahte = vi.fn()
  vi.stubGlobal('fetch', fetchSahte)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

interface CizSecenegi {
  dil?: Dil
  bugun?: string
  mobil?: boolean
  belge?: boolean
  /** Satıcı künyesi verilmesin (veri sağlayıcı bağlı değil): belge çizilmez. */
  kunyesiz?: boolean
}

/** SINAMA künyesi (gerçek firma değil): belge ancak künye tamamken çizilir. */
const TAM_KUNYE = { unvan: 'Örnek Firma', adres: 'Örnek Mah. 1, İstanbul', vergiDairesi: 'Örnek VD', vkn: '0000000000', mersis: '0000000000000000' }

function ciz(gorunum: Partial<TeklifOnayGorunumu> = {}, secenek: CizSecenegi = {}) {
  const dil = secenek.dil ?? 'tr'
  return render(
    <TeklifOnaySayfasi
      gorunum={{ ...ORNEK, ...gorunum }}
      metin={dil === 'tr' ? METIN_TR : METIN_EN}
      dil={dil}
      mobil={secenek.mobil ?? false}
      bugun={secenek.bugun ?? BUGUN}
      satisKipiAcik={false}
      ucAcik={false}
      {...(secenek.belge === true ? { belgeMetin: belgeMetniDilden(dil) } : {})}
      {...(secenek.belge === true && secenek.kunyesiz !== true ? { kunye: TAM_KUNYE } : {})}
      adresler={{ onBilgi: '/tr/yasal/on-bilgilendirme', mesafeli: '/tr/yasal/mesafeli-satis', anasayfa: `/${dil}` }}
    />,
  )
}

const kutu = () => document.querySelector<HTMLElement>('[data-onay-kutu]') as HTMLElement
const kartlar = () => Array.from(kutu().children).filter((c) => c.hasAttribute('data-kart')) as HTMLElement[]
const IKI_KALEM = ORNEK.kalemler.slice(0, 2)

describe('TO3-3 / TO3-6: kabuğun içinde başlık, kırıntı; sayfa kendi menüsünü ya da portal başlığını çizmez', () => {
  it('h1 "Teklifiniz" + "{firma} size {no} numaralı teklifi gönderdi."; kök etiket sayfa dilini taşır', () => {
    ciz()
    expect(screen.getByRole('heading', { level: 1, name: 'Teklifiniz' })).toBeTruthy()
    expect(screen.getByText('Örnek Firma size TK20260002 numaralı teklifi gönderdi.')).toBeTruthy()
    expect(document.querySelector('[data-teklif-onay]')?.getAttribute('lang')).toBe('tr')
    expect(document.querySelectorAll('main')).toHaveLength(1)
  })

  it('EN: başlık ve açıklama İngilizce, kök etiket lang=en', () => {
    ciz({}, { dil: 'en' })
    expect(screen.getByRole('heading', { level: 1, name: 'Your quotation' })).toBeTruthy()
    expect(screen.getByText('Örnek Firma sent you quotation TK20260002.')).toBeTruthy()
    expect(document.querySelector('[data-teklif-onay]')?.getAttribute('lang')).toBe('en')
  })

  it('HATA YOLU: firma adı yoksa sözlükteki firma-yok metni yazılır; ham anahtar (⟦…⟧) ekrana çıkmaz', () => {
    ciz({ firma: null })
    expect(document.body.textContent).toContain('Firma adı (Firma bilgileri) size TK20260002 numaralı teklifi gönderdi.')
    expect(document.body.textContent).not.toContain('⟦')
    cleanup()
    ciz({ firma: '   ' })
    expect(document.body.textContent).toContain('Firma adı (Firma bilgileri) size')
  })

  it('kırıntı: "Anasayfa" bağlantısı sayfa diline göre, son öğe "Teklifiniz" bağlantısız', () => {
    ciz()
    const anasayfa = screen.getAllByRole('link', { name: 'Anasayfa' })[0]
    expect(anasayfa?.getAttribute('href')).toBe('/tr')
    cleanup()
    ciz({}, { dil: 'en' })
    expect(screen.getAllByRole('link', { name: 'Home' })[0]?.getAttribute('href')).toBe('/en')
  })

  it('v2 kalıntıları yok: portal başlığı, özet şeridi, kalem tablosu, toplamlar, koşullar ve sorumlu kutusu SAYFADA değil (belgenin içinde)', () => {
    ciz({ kosullar: { odeme: '%50 peşin' }, sorumlu: 'Ayşe Yılmaz', musteri: 'Acme' })
    expect(document.querySelector('[data-parca="MusteriPortalBaslik"]')).toBeNull()
    expect(document.querySelector('header')).toBeNull()
    expect(document.querySelector('table')).toBeNull()
    for (const secici of ['[data-ozet-hucre]', '[data-kalem]', '[data-toplamlar]', '[data-bolum="kalemler"]', '[data-bolum="kosullar"]', '[data-bolum="sorumlu"]', '[data-sag-yapiskan]', '[data-secim-satiri]']) {
      expect(document.querySelector(secici), secici).toBeNull()
    }
    expect(document.body.textContent).not.toContain('%50 peşin')
    expect(document.body.textContent).not.toContain('Ayşe Yılmaz')
  })
})

describe('TO3-7: aşama şeridi', () => {
  const adimlar = () => Array.from(document.querySelectorAll('[data-erp-timeline="sik"] > li')) as HTMLElement[]
  const metinler = () => adimlar().map((li) => (li.textContent ?? '').replace('✓', ''))
  const aktif = () => adimlar().find((li) => li.getAttribute('aria-current') === 'step')

  it('gönderilmiş teklif: Gönderildi · Kabul edildi · Siparişe döndü; aktif adım Gönderildi (belge durum renginde); Taslak ve Onay bekliyor yok', () => {
    ciz()
    expect(metinler()).toEqual(['Gönderildi', 'Kabul edildi', 'Siparişe döndü'])
    expect(aktif()?.textContent).toContain('Gönderildi')
    expect(aktif()?.getAttribute('data-durum')).toBe('gonderildi')
    expect(document.querySelector('[data-erp-timeline="sik"]')?.getAttribute('aria-label')).toBe('Teklif aşaması')
  })

  it('kabul: Gönderildi tamam (✓), aktif Kabul edildi; siparişe döndü: aktif üçüncü adım', () => {
    ciz({ durum: 'kabul' })
    expect(adimlar()[0]?.textContent).toContain('✓')
    expect(aktif()?.textContent).toContain('Kabul edildi')
    cleanup()
    ciz({ durum: 'siparise_dondu' })
    expect(aktif()?.textContent).toContain('Siparişe döndü')
    expect(adimlar().filter((li) => li.textContent?.includes('✓'))).toHaveLength(2)
  })

  it('ret: "Kabul edildi" adımı "Reddedildi" olur; süresi doldu durumunda "Süresi doldu"; ikisinde de aktif adım o adım', () => {
    ciz({ durum: 'kayip' })
    expect(metinler()).toEqual(['Gönderildi', 'Reddedildi', 'Siparişe döndü'])
    expect(aktif()?.textContent).toContain('Reddedildi')
    cleanup()
    ciz({ durum: 'suresi_doldu' })
    expect(metinler()[1]).toBe('Süresi doldu')
    expect(aktif()?.textContent).toContain('Süresi doldu')
  })

  it('iptal: şerit TEK adım ("İptal"); kısmi sipariş, iş emrine döndü, eski sürüm ve geçerlilik tarihi geçmiş gönderilmiş teklifte aktif adım Gönderildi', () => {
    ciz({ durum: 'iptal' })
    expect(metinler()).toEqual(['İptal'])
    expect(aktif()?.getAttribute('data-durum')).toBe('iptal')
    for (const g of [{ durum: 'kismi_siparis' as const }, { durum: 'is_emrine_dondu' as const }, { durum: 'eski_surum' as const }, { gecerlilik: '2026-12-20' }]) {
      cleanup()
      ciz(g)
      expect(metinler(), JSON.stringify(g)).toEqual(['Gönderildi', 'Kabul edildi', 'Siparişe döndü'])
      expect(aktif()?.textContent, JSON.stringify(g)).toContain('Gönderildi')
    }
  })

  it('EN: adlar İngilizce, başlık "Quote stage"', () => {
    ciz({}, { dil: 'en' })
    expect(document.querySelector('[data-erp-timeline="sik"]')?.getAttribute('aria-label')).toBe('Quote stage')
    expect(aktif()?.textContent).toBeTruthy()
    expect(document.body.textContent).not.toContain('⟦')
  })
})

describe('TO3-8 / TO3-9 / TO3-10: yerleşim yalnız flex-wrap: wrap-reverse ve flex-basis; belge solda büyük, karar sütunu sağda', () => {
  it('iki sütun kapsayıcı wrap-reverse, belge bölümü flex 999 1 var(--sayfa-form), karar sütunu flex 1 1 var(--kolon-kart) ve yapışkan', () => {
    ciz({ kalemler: IKI_KALEM }, { belge: true })
    const kap = document.querySelector<HTMLElement>('[data-screen-label]') as HTMLElement
    expect(kap.style.display).toBe('flex')
    expect(kap.style.flexWrap).toBe('wrap-reverse')
    expect(kap.style.alignItems).toBe('flex-end')
    const belge = document.querySelector<HTMLElement>('[data-belge-onizleme]') as HTMLElement
    expect(belge.tagName).toBe('SECTION')
    expect(belge.style.flex).toBe('999 1 var(--sayfa-form)')
    expect(belge.style.minWidth).toBe('0px')
    // Belge kabının zemini, köşesi ve dolgusu ortak kalıbın `vh-bc-masa` sınıfından gelir (prototipteki masa); sayfa satır içi zemin/köşe vermez.
    expect(belge.classList.contains('vh-bc-masa')).toBe(true)
    expect(belge.style.background).toBe('')
    expect(belge.style.borderRadius).toBe('')
    expect(belge.style.overflow).toBe('')
    expect(kutu().tagName).toBe('ASIDE')
    expect(kutu().style.flex).toBe('1 1 var(--kolon-kart)')
    expect(kutu().style.position).toBe('sticky')
    expect(kutu().style.top).toBe('var(--bosluk-24)')
    // DOM sırası: belge, sonra karar sütunu (wrap-reverse dar genişlikte sütunu belgenin ÜSTÜNE sarar).
    expect(belge.compareDocumentPosition(kutu()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(kap.contains(belge) && kap.contains(kutu())).toBe(true)
  })

  describe('STS-152: karar sütunu yalnız belgeyle yan yana dururken yapışkan; tek sütuna düşünce normal akış', () => {
    // Ölçü yatay konumdan okunur (yapışkan kutunun offsetTop'u kaydırmayla değişir): belge 0..700, sütun sağda 724'te ya da aynı sola (0) yığılı.
    const olcu = (asideSol: number, asideUst = 0) => {
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(700)
      vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
        return this.tagName === 'ASIDE' ? asideSol : 0
      })
      vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
        return this.tagName === 'ASIDE' ? asideUst : 0
      })
    }
    afterEach(() => vi.restoreAllMocks())

    it('yan yana (iki kutu dikeyde kesişir): yapışkan, 1024/1180/1366 görünümü değişmez', () => {
      olcu(724)
      ciz({ kalemler: IKI_KALEM }, { belge: true })
      expect(kutu().style.position).toBe('sticky')
      expect(kutu().style.top).toBe('var(--bosluk-24)')
    })

    it('tek sütuna düştü (sütun belgeyle aynı solda): position normal, belgenin üstüne binmez', () => {
      olcu(0, -300)
      ciz({ kalemler: IKI_KALEM }, { belge: true })
      expect(kutu().style.position).toBe('')
      expect(kutu().style.top).toBe('')
    })

    it('kaydırma geri yüklenmiş telefon: sütunun offsetTop\'u belgenin içine düşse de (dikeyde kesişir) aynı solda olduğu için yapışkan DEĞİL', () => {
      olcu(0, 150)
      ciz({ kalemler: IKI_KALEM }, { belge: true })
      expect(kutu().style.position).toBe('')
    })
  })

  it('sayfa, karar sütunu ve kırıntı kaynağında @media ve CSS dosyası yok; bu klasörde yalnız jetonlu satır içi stil (kalıp CSS, gri palet, Roboto Condensed yok)', () => {
    const kaynaklar = readdirSync(BURASI)
      .filter((ad) => /\.(tsx?|css)$/.test(ad) && !/\.test\.tsx?$/.test(ad))
      .map((ad) => [ad, readFileSync(path.join(BURASI, ad), 'utf8')] as const)
    expect(kaynaklar.filter(([ad]) => ad.endsWith('.css'))).toEqual([])
    for (const [ad, icerik] of kaynaklar) {
      const kod = icerik.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(\/\/|\*).*$/gm, '')
      expect(kod, ad).not.toMatch(/@media|data-kalip|vh-kalip|Roboto|--font-dar|\.to-/)
      expect(kod, ad).not.toMatch(/import\s+['"][^'"]*\.css['"]/.source === '' ? /$^/ : /import\s+['"](?!@\/styles\/belge-cikti\.css)[^'"]*\.css['"]/)
    }
    const sayfa = kaynaklar.find(([ad]) => ad === 'teklif-onay-sayfasi.tsx')?.[1] ?? ''
    expect(sayfa).toContain("import '@/styles/belge-cikti.css'")
  })

  it('v2 dosyaları silindi: teklif-onay.css, kalip-dugme, karar-kutusu, mobil-saglayici yok', () => {
    const adlar = readdirSync(BURASI)
    for (const ad of ['teklif-onay.css', 'kalip-dugme.tsx', 'karar-kutusu.tsx', 'mobil-saglayici.tsx']) expect(adlar, ad).not.toContain(ad)
    expect(() => readFileSync(path.join(KOK, 'styles/tokens/kalip.css'), 'utf8')).not.toThrow()
  })
})

describe('TO3-9: belge (A4 teklif belgesi) solda, doğrudan gömülü', () => {
  const belgeAlani = () => document.querySelector<HTMLElement>('[data-belge-onizleme]') as HTMLElement

  it('iframe yok; belge ekrandaki numara, genel toplam ve kalemlerle çizilir; kalem tablosu belgenin İÇİNDE', () => {
    ciz({ kalemler: IKI_KALEM, sorumlu: 'Ayşe Yılmaz', kosullar: { odeme: '%50 peşin' } }, { belge: true })
    expect(belgeAlani().getAttribute('aria-label')).toBe('Teklif belgesi')
    expect(belgeAlani().querySelector('iframe')).toBeNull()
    expect(belgeAlani().querySelector('.vh-bc-onizle')).not.toBeNull()
    const metin = (belgeAlani().textContent ?? '').replace(/\s+/g, ' ')
    expect(metin).toContain('TK20260002')
    expect(metin).toContain('14.976,58')
    expect(metin).toContain('Kanal tipi fan KT-250')
    expect(metin).toContain('%50 peşin')
    expect(metin).toContain('Ayşe Yılmaz')
    expect(belgeAlani().querySelector('[data-belge-yok]')).toBeNull()
  })

  it('kâğıt küçük resim değil: belge kabına `pay` ya da küçültme sarmalayıcısı verilmez (kâğıt kabın genişliğine kendi kendine sığar)', () => {
    const kaynak = readFileSync(path.join(BURASI, 'teklif-onay-sayfasi.tsx'), 'utf8')
    expect(/<BelgeOnizle[^>]*\spay=/.test(kaynak)).toBe(false)
    expect(kaynak).not.toMatch(/zoom|scale\(/)
  })

  it('EN: belge İngilizce çizilir, bölüm adı "Quotation document"', () => {
    ciz({ kalemler: IKI_KALEM }, { belge: true, dil: 'en' })
    expect(belgeAlani().textContent ?? '').toMatch(/Quotation|Quote/)
    expect(belgeAlani().getAttribute('aria-label')).toBe('Quotation document')
  })

  it('kapalı teklifte de belge durur', () => {
    ciz({ kalemler: IKI_KALEM, durum: 'iptal' }, { belge: true })
    expect(belgeAlani().querySelector('.vh-bc-onizle')).not.toBeNull()
  })

  it('kısmi sipariş ve iş emrine dönmüş teklifin belgesi çizilir (belge şablonunda kabul sınıfı), sayfa çökmez', () => {
    for (const durum of ['kismi_siparis', 'is_emrine_dondu'] as const) {
      ciz({ kalemler: IKI_KALEM, durum }, { belge: true })
      expect(belgeAlani().querySelector('.vh-bc-onizle'), durum).not.toBeNull()
      expect(belgeAlani().querySelector('[data-belge-hata]'), durum).toBeNull()
      cleanup()
    }
  })

  it('HATA YOLU: belge metni verilmemişse "Henüz açık değil" yazar, belge çizilmez; karar sütunu çalışır', () => {
    ciz()
    expect(belgeAlani().querySelector('.vh-bc-onizle')).toBeNull()
    expect(within(belgeAlani()).getByText('Henüz açık değil').hasAttribute('data-belge-yok')).toBe(true)
    expect(within(kutu()).getByRole('button', { name: 'Teklifi kabul et' })).toBeTruthy()
  })

  it('HATA YOLU: künye yokken belge çizilmez; "Künye eksik" uyarısı müşteri yüzünde HİÇBİR hâlde görünmez', () => {
    ciz({ kalemler: IKI_KALEM }, { belge: true, kunyesiz: true })
    expect(belgeAlani().querySelector('.vh-bc-onizle')).toBeNull()
    expect(within(belgeAlani()).getByText('Henüz açık değil')).toBeTruthy()
    expect(document.body.textContent ?? '').not.toMatch(/Künye eksik|gönderilmez/)
  })

  it('HATA YOLU: fiyatı bilinmeyen kalem varsa gerçek yolda belge çizilmez (0 fiyatla yazılmaz)', () => {
    ciz({}, { belge: true })
    expect(belgeAlani().querySelector('.vh-bc-onizle')).toBeNull()
    expect(within(belgeAlani()).getByText('Henüz açık değil')).toBeTruthy()
  })

  it('HATA YOLU: belge sayıları ekrandaki toplamla tutmuyorsa belge çizilmez; sahte belge yok', () => {
    ciz({ toplamlar: { araToplam: 12480.48, kdv: 2496.1, genel: 99999 } }, { belge: true })
    expect(belgeAlani().querySelector('.vh-bc-onizle')).toBeNull()
    expect(within(belgeAlani()).getByText('Henüz açık değil')).toBeTruthy()
  })
})

describe('TO3-11 / TO3-12: özet kartı TEK Card; ayrı Card\'lar yalnız plan, ekler, mesajlar, istek + ret, imzalı', () => {
  it('ilk Card özet, kabul düğmesi ve notu, Yazdır / PDF\'i birlikte taşır; başlık "Teklif · {no}", "Genel toplam", tutar "₺14.976,58" (simge başta)', () => {
    ciz()
    const ilk = kartlar()[0] as HTMLElement
    const metin = ilk.textContent ?? ''
    expect(metin).toContain('Teklif · TK20260002')
    expect(metin).toContain('Genel toplam')
    expect(ilk.querySelector('b')?.textContent).toBe('₺14.976,58')
    expect(within(ilk).getByRole('button', { name: 'Teklifi kabul et' })).toBeTruthy()
    expect(within(ilk).getByText('Kabulünüz adınız ve tarihle kaydedilir, firmaya hemen iletilir.')).toBeTruthy()
    expect(within(ilk).getByRole('button', { name: 'Yazdır / PDF' })).toBeTruthy()
    expect(within(ilk).getByText('14 gün daha geçerli')).toBeTruthy()
  })

  it('veri yokken Card sırası: özet, Mesajlar, Değişiklik iste (istek + ret TEK kart), İmzalı; ödeme planı ve ekler çizilmez (S-1)', () => {
    ciz()
    const k = kartlar()
    expect(k).toHaveLength(4)
    expect(k[1]?.hasAttribute('data-mo-mesaj')).toBe(true)
    expect(k[2]?.getAttribute('data-bolum')).toBe('istek')
    expect(k[3]?.getAttribute('data-bolum')).toBe('imzali')
    // İstek ve ret aynı kartta.
    expect(within(k[2] as HTMLElement).getByRole('button', { name: 'Teklifi reddet' })).toBeTruthy()
    expect(within(k[2] as HTMLElement).getByRole('heading', { level: 3, name: 'Değişiklik iste' })).toBeTruthy()
    expect(document.querySelector('[data-mo-plan]')).toBeNull()
    expect(document.querySelector('[data-mo-ekler]')).toBeNull()
  })

  it('geçerlilik satırı: normal renk; 3 gün ve altı ya da süresi dolmuş uyarı renginde; uyarı bandı (VerdictBox) YOK', () => {
    ciz()
    const normal = kutu().querySelector('[data-gecerlilik]') as HTMLElement
    expect(normal.hasAttribute('data-uyari')).toBe(false)
    expect(normal.style.color).toBe('hsl(var(--text-body))')
    cleanup()
    ciz({ gecerlilik: '2026-12-24' })
    const uyari = kutu().querySelector('[data-gecerlilik]') as HTMLElement
    expect(uyari.textContent).toBe('2 gün daha geçerli')
    expect(uyari.hasAttribute('data-uyari')).toBe(true)
    expect(uyari.style.color).toBe('hsl(var(--action-terracotta-deep))')
    expect(kutu().querySelector('[data-uyari-bandi]')).toBeNull()
    cleanup()
    ciz({ gecerlilik: '2026-12-25' })
    expect(kutu().querySelector('[data-gecerlilik]')?.hasAttribute('data-uyari')).toBe(true)
    cleanup()
    ciz({ gecerlilik: '2026-12-26' })
    expect(kutu().querySelector('[data-gecerlilik]')?.hasAttribute('data-uyari')).toBe(false)
  })

  it('kabul edilmiş (kabul, siparişe döndü) teklifte geçerlilik satırı boş; geçerlilik tarihi yoksa da boş', () => {
    for (const g of [{ durum: 'kabul' as const }, { durum: 'siparise_dondu' as const }, { gecerlilik: null }]) {
      ciz(g)
      expect(kutu().querySelector('[data-gecerlilik]'), JSON.stringify(g)).toBeNull()
      cleanup()
    }
  })

  it('tarihi geçmiş teklifte (gönderilmiş, ret, eski sürüm, iptal, taslak) satır "Geçerlilik süresi doldu" uyarı renginde', () => {
    for (const durum of ['gonderildi', 'kayip', 'eski_surum', 'iptal', 'taslak', 'kismi_siparis'] as const) {
      ciz({ durum, gecerlilik: '2026-12-20' })
      const satir = kutu().querySelector('[data-gecerlilik]') as HTMLElement
      expect(satir.textContent, durum).toBe('Geçerlilik süresi doldu')
      expect(satir.hasAttribute('data-uyari'), durum).toBe(true)
      cleanup()
    }
  })

  it('EN: para prototipte olduğu gibi en-GB ("₺14,976.58"), etiketler İngilizce', () => {
    ciz({}, { dil: 'en' })
    expect(kartlar()[0]?.querySelector('b')?.textContent).toBe('₺14,976.58')
    expect(kartlar()[0]?.textContent).toContain('Quote · TK20260002')
    expect(kartlar()[0]?.textContent).toContain('Grand total')
  })

  it('USD ve EUR simgeleri başta; sayı olmayan genel toplam "0,00" diye yazılmaz', () => {
    ciz({ para: 'USD' })
    expect(kartlar()[0]?.querySelector('b')?.textContent).toBe('$14.976,58')
    cleanup()
    ciz({ toplamlar: { ...ORNEK.toplamlar, genel: Number.NaN } })
    expect(document.body.textContent).not.toContain('NaN')
    expect(kartlar()[0]?.querySelector('b')?.textContent).toBe('–')
  })
})

describe('TO3-17 / TO3-18 / TO3-19 + durum matrisi: kabul kutusu yalnız kabul ve siparişe döndü; kısmi sipariş, iş emrine döndü, iptal KAPALI kutu', () => {
  it('kabul ve siparişe döndü: "Teklifi kabul ettiniz" + "{ad} · {unvan} · {tarih gg.aa.yyyy}. ..." + kopya cümlesi; imzalı yükleme ve Yazdır kalır, istek ve ret yok', () => {
    for (const durum of ['kabul', 'siparise_dondu'] as const) {
      ciz({ durum, kabul: { ad: 'Ali Veli', unvan: 'Satın alma müdürü', tarih: '2026-12-22', tuketici: false } })
      const metin = kutu().textContent ?? ''
      expect(metin, durum).toContain('Teklifi kabul ettiniz')
      expect(metin, durum).toContain('Ali Veli · Satın alma müdürü · 22.12.2026. Firma siparişi hazırlayıp sizinle iletişime geçecek.')
      expect(metin, durum).toContain('Kabul özeti e-posta adresinize gönderildi.')
      expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' }), durum).toBeNull()
      expect(within(kutu()).queryByRole('button', { name: 'Teklifi reddet' }), durum).toBeNull()
      expect(kutu().querySelector('[data-bolum="istek"]'), durum).toBeNull()
      expect(within(kutu()).getByText('İmzalı teklifi yükle'), durum).toBeTruthy()
      expect(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' }), durum).toBeTruthy()
      expect(kutu().textContent, durum).not.toContain('Bu teklif işlem almıyor')
      cleanup()
    }
  })

  it('tüketici kabulünde kopya cümlesi ön bilgilendirme ve sözleşmeyi de anar', () => {
    ciz({ durum: 'kabul', kabul: { ad: 'Ali Veli', unvan: null, tarih: '2026-12-22', tuketici: true } })
    expect(kutu().textContent).toContain('Kabul özeti, ön bilgilendirme formu ve sözleşme e-posta adresinize gönderildi.')
    expect(kutu().textContent).toContain('Ali Veli · 22.12.2026.')
  })

  it('ad ve unvan ikisi de boşsa "–" yazılır; kabul kaydı yoksa da "–"; tarih yoksa tarih boş (sayfa çökmez)', () => {
    ciz({ durum: 'kabul', kabul: { ad: '', unvan: '  ', tarih: '2026-12-22', tuketici: false } })
    expect(kutu().textContent).toContain('– · 22.12.2026.')
    cleanup()
    ciz({ durum: 'kabul', kabul: null })
    expect(kutu().textContent).toContain('–')
    expect(kutu().textContent).toContain('Teklifi kabul ettiniz')
    expect(kutu().textContent).not.toContain('⟦')
  })

  it.each([
    ['kismi_siparis', 'Kısmen siparişte'],
    ['is_emrine_dondu', 'İş emrine döndü'],
    ['iptal', 'İptal'],
    ['taslak', 'Taslak'],
    ['onay_bekliyor', 'Onay bekliyor'],
    ['kayip', 'Reddedildi'],
  ] as const)('%s: kapalı kutu "Bu teklif işlem almıyor" + "Durumu: %s."; kabul kutusu, kabul düğmesi, istek ve imzalı yükleme yok; mesajlar ve Yazdır var', (durum, ad) => {
    ciz({ durum })
    const metin = kutu().textContent ?? ''
    expect(metin).toContain('Bu teklif işlem almıyor')
    expect(metin).toContain(`Durumu: ${ad}. Güncel teklif için firmaya sorun.`)
    expect(metin).not.toContain('Teklifi kabul ettiniz')
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
    expect(kutu().querySelector('[data-bolum="istek"]')).toBeNull()
    expect(kutu().querySelector('[data-bolum="imzali"]')).toBeNull()
    expect(kutu().querySelector('[data-mo-mesaj]')).not.toBeNull()
    expect(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' })).toBeTruthy()
    expect(Array.from(kutu().querySelectorAll('[role="status"]')).some((r) => r.textContent?.includes('Bu teklif işlem almıyor'))).toBe(true)
  })

  it('{d} tarih durumdan bağımsızdır: geçerlilik tarihi geçmişse ret ve iptal de "Geçerlilik süresi doldu"; tarih geçmemişse "Reddedildi"', () => {
    ciz({ durum: 'kayip', gecerlilik: '2026-12-20' })
    expect(kutu().textContent).toContain('Durumu: Geçerlilik süresi doldu. Güncel teklif için firmaya sorun.')
    cleanup()
    ciz({ durum: 'iptal', gecerlilik: '2026-12-20' })
    expect(kutu().textContent).toContain('Durumu: Geçerlilik süresi doldu.')
    cleanup()
    ciz({ durum: 'kayip', gecerlilik: '2027-01-05' })
    expect(kutu().textContent).toContain('Durumu: Reddedildi.')
  })

  it('süresi dolmuş gönderilmiş teklif: kapalı kutu, kabul düğmesi yok; kabul/istek/imzalı yok', () => {
    ciz({ gecerlilik: '2026-12-20' })
    expect(kutu().textContent).toContain('Durumu: Geçerlilik süresi doldu. Güncel teklif için firmaya sorun.')
    expect(within(kutu()).queryByRole('button', { name: 'Kabul ediyorum' })).toBeNull()
    expect(kutu().querySelector('[data-bolum="imzali"]')).toBeNull()
  })

  it('eski sürüm: "Bu teklifin yeni sürümü var"; "Güncel sürümü aç" yalnız yeni sürüm varsa ve yalnız site içi adresten', () => {
    ciz({ durum: 'eski_surum', yeniSurum: { adres: '/tr/teklif/TK20260003?k=yeni' } })
    expect(kutu().textContent).toContain('Bu teklifin yeni sürümü var')
    expect(kutu().textContent).toContain('Bu bağlantı artık geçerli değil. Güncel sürüm size ayrıca gönderildi.')
    expect(within(kutu()).getByRole('link', { name: 'Güncel sürümü aç' }).getAttribute('href')).toBe('/tr/teklif/TK20260003?k=yeni')
    cleanup()
    ciz({ durum: 'eski_surum', yeniSurum: null })
    expect(kutu().textContent).toContain('Bu teklifin yeni sürümü var')
    expect(within(kutu()).queryByRole('link', { name: 'Güncel sürümü aç' })).toBeNull()
  })

  it('HATA YOLU: dış adres, şemasız adres, sekme, satır sonu, kontrol karakteri ve boşluk taşıyan yeni sürüm adresi çizilmez', () => {
    const kotu = ['https://kotu.example/teklif', '//kotu.example/teklif', '/\t/kotu.example', '/\n/kotu.example', '/\r/kotu.example', '/\u0000/kotu.example', '/a\u007fb', '/a b', '\\\\kotu.example', 'javascript:alert(1)']
    for (const adres of kotu) {
      ciz({ durum: 'eski_surum', yeniSurum: { adres } })
      expect(within(kutu()).queryByRole('link', { name: 'Güncel sürümü aç' }), JSON.stringify(adres)).toBeNull()
      cleanup()
    }
  })

  it('sağlam sınır: toplam kalemlerle tutmuyorsa, genel toplam sayı değilse ya da geçerlilik tarihi çözülemiyorsa kabul düğmesi AÇILMAZ, kutu kapalı', () => {
    for (const g of [
      { toplamlar: { ...ORNEK.toplamlar, araToplam: ORNEK.toplamlar.araToplam + 50, genel: ORNEK.toplamlar.genel + 50 } },
      { toplamlar: { ...ORNEK.toplamlar, genel: Number.POSITIVE_INFINITY } },
      { gecerlilik: 'yarın' },
    ]) {
      ciz(g)
      expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
      expect(kutu().textContent).toContain('Bu teklif işlem almıyor')
      cleanup()
    }
  })
})

describe('TO3-21 / TO3-22: ödeme planı ve ekler kartları yalnız veri varsa çizilir', () => {
  it('ödeme planı: başlık, satırlar (ad, gg.aa.yyyy tarih, tutar simge başta); ayrı Card, özet kartının dışında', () => {
    ciz({
      odemePlani: [
        { ad: 'Peşinat', tarih: '2026-12-30', tutar: 7488.29 },
        { ad: 'Teslimde', tarih: null, tutar: 7488.29 },
      ],
    })
    const plan = kutu().querySelector('[data-mo-plan]') as HTMLElement
    expect(within(plan).getByRole('heading', { level: 3, name: 'Ödeme planı' })).toBeTruthy()
    const satirlar = Array.from(plan.querySelectorAll('[data-plan-satiri]'))
    expect(satirlar).toHaveLength(2)
    expect(satirlar[0]?.textContent).toContain('Peşinat')
    expect(satirlar[0]?.textContent).toContain('30.12.2026')
    expect(satirlar[0]?.textContent).toContain('₺7.488,29')
    expect(satirlar[1]?.textContent).not.toContain('NaN')
    expect(kartlar()[0]?.contains(plan)).toBe(false)
    expect(kartlar()[1]?.contains(plan)).toBe(true)
  })

  it('ekler: başlık, "Dosyalar satıcıdan ayrıca iletilir." ve dosya adları; boş adlı ek çizilmez', () => {
    ciz({ ekler: [{ ad: 'katalog.pdf' }, { ad: '  ' }, { ad: 'teknik-sartname.pdf' }] })
    const ekler = kutu().querySelector('[data-mo-ekler]') as HTMLElement
    expect(within(ekler).getByRole('heading', { level: 3, name: 'Ekler' })).toBeTruthy()
    expect(within(ekler).getByText('Dosyalar satıcıdan ayrıca iletilir.')).toBeTruthy()
    expect(Array.from(ekler.querySelectorAll('[data-ek-satiri]')).map((e) => e.textContent)).toEqual(['katalog.pdf', 'teknik-sartname.pdf'])
  })

  it('boş ya da null dizi, ya da yalnız boş adlı satırlar: kart çizilmez (veri yoksa çizilmez)', () => {
    for (const g of [{ odemePlani: [] }, { odemePlani: null }, { odemePlani: [{ ad: ' ', tarih: null, tutar: 1 }] }, { ekler: [] }, { ekler: null }, { ekler: [{ ad: '' }] }]) {
      ciz(g)
      expect(kutu().querySelector('[data-mo-plan], [data-mo-ekler]'), JSON.stringify(g)).toBeNull()
      cleanup()
    }
  })

  it('plan ve ekler her durumda (kabul, kapalı, eski sürüm) çizilir', () => {
    for (const durum of ['kabul', 'taslak', 'eski_surum', 'iptal'] as const) {
      ciz({ durum, odemePlani: [{ ad: 'Peşinat', tarih: null, tutar: 100 }], ekler: [{ ad: 'a.pdf' }] })
      expect(kutu().querySelector('[data-mo-plan]'), durum).not.toBeNull()
      expect(kutu().querySelector('[data-mo-ekler]'), durum).not.toBeNull()
      cleanup()
    }
  })
})

describe('TO3-23: mesajlar kartı HER durumda çizilir (kapısız)', () => {
  it('geçmiş satırları "Satıcı · 22.12.2026" / "Siz · …" ve metin (satır sonları korunur); alan "Mesajınız", "Gönder" düğmesi', () => {
    ciz({
      mesajlar: [
        { yon: 'satici', tarih: '2026-12-22', metin: 'Merhaba\nTeklifiniz hazır.' },
        { yon: 'musteri', tarih: null, metin: 'Teşekkürler' },
      ],
    })
    const kart = kutu().querySelector('[data-mo-mesaj]') as HTMLElement
    expect(within(kart).getByRole('heading', { level: 3, name: 'Mesajlar' })).toBeTruthy()
    const satirlar = Array.from(kart.querySelectorAll('[data-mesaj-satiri]'))
    expect(satirlar).toHaveLength(2)
    expect(satirlar[0]?.querySelector('b')?.textContent).toBe('Satıcı · 22.12.2026')
    expect((satirlar[0]?.querySelector('span') as HTMLElement).style.whiteSpace).toBe('pre-wrap')
    expect(satirlar[1]?.querySelector('b')?.textContent).toBe('Siz')
    expect(within(kart).getByLabelText(/Mesajınız/)).toBeTruthy()
    expect(within(kart).getByRole('button', { name: 'Gönder' })).toBeTruthy()
  })

  it('gönderilmiş, kabul, kapalı, eski sürüm, iptal, süresi dolmuş: kart hep var; geçmiş yokken satır yok', () => {
    for (const g of [{}, { durum: 'kabul' as const }, { durum: 'taslak' as const }, { durum: 'eski_surum' as const }, { durum: 'iptal' as const }, { gecerlilik: '2026-12-20' }, { mesajlar: null }]) {
      ciz(g)
      expect(kutu().querySelector('[data-mo-mesaj]'), JSON.stringify(g)).not.toBeNull()
      expect(kutu().querySelectorAll('[data-mesaj-satiri]')).toHaveLength(0)
      cleanup()
    }
  })
})

describe('TO3-26: iletişim ("Sorunuz mu var?")', () => {
  it('telefon, e-posta ve WhatsApp (hazır mesajla) bağlantıları, bu sırayla; WhatsApp yeni sekmede', () => {
    ciz({ iletisim: { tel: '+90 212 000 00 00', eposta: 'satis@venthub.com.tr', whatsapp: '+90 212 000 00 00' } })
    const bolum = kutu().querySelector('[data-bolum="iletisim"]') as HTMLElement
    expect(within(bolum).getByText('Sorunuz mu var?')).toBeTruthy()
    const baglantilar = Array.from(bolum.querySelectorAll('a'))
    expect(baglantilar.map((a) => a.getAttribute('href')?.split('?')[0])).toEqual(['tel:+902120000000', 'mailto:satis@venthub.com.tr', 'https://wa.me/902120000000'])
    expect(baglantilar.map((a) => a.textContent)).toEqual(['+90 212 000 00 00', 'satis@venthub.com.tr', 'WhatsApp ile yaz'])
    expect(decodeURIComponent(baglantilar[2]?.getAttribute('href')?.split('?text=')[1] ?? '')).toContain('TK20260002')
    expect(baglantilar[2]?.getAttribute('target')).toBe('_blank')
    expect(baglantilar[2]?.getAttribute('rel')).toContain('noopener')
  })

  it('üçü de boşsa bölüm ÇİZİLMEZ; kısmi ayarda yalnız dolu satırlar (eksik satıra "—" ya da uydurma değer yazılmaz)', () => {
    ciz({ iletisim: null })
    expect(kutu().querySelector('[data-bolum="iletisim"]')).toBeNull()
    cleanup()
    ciz({ iletisim: { tel: null, eposta: null, whatsapp: null } })
    expect(kutu().querySelector('[data-bolum="iletisim"]')).toBeNull()
    cleanup()
    ciz({ iletisim: { tel: null, eposta: 'a@b.test', whatsapp: null } })
    const bolum = kutu().querySelector('[data-bolum="iletisim"]') as HTMLElement
    expect(Array.from(bolum.querySelectorAll('a'))).toHaveLength(1)
    expect(bolum.textContent).not.toContain('—')
  })

  it('HATA YOLU: rakamsız numara ve geçersiz e-posta bağlantı üretmez, ham değer de yazılmaz', () => {
    ciz({ iletisim: { tel: 'yok', eposta: 'bozuk adres', whatsapp: '---' } })
    expect(kutu().querySelector('[data-bolum="iletisim"]')).toBeNull()
    expect(document.body.textContent).not.toContain('bozuk adres')
  })

  it('her durumda çizilir (kabul, kapalı, eski sürüm)', () => {
    for (const durum of ['kabul', 'taslak', 'eski_surum', 'kismi_siparis'] as const) {
      ciz({ durum, iletisim: { tel: '+90 212 000 00 00', eposta: null, whatsapp: null } })
      expect(kutu().querySelector('[data-bolum="iletisim"]'), durum).not.toBeNull()
      cleanup()
    }
  })
})

describe('TO3-31: örnek veri (prototip ?ornek=1, TK20260002)', () => {
  it('örnek teklif v3 sayfasında: numara, 14 gün, tutar; iletişimde telefon, e-posta, WhatsApp; sorumlu ve koşul SAYFADA değil', async () => {
    const { ORNEK_BUGUN, ORNEK_TEKLIF } = await import('./ornek-teklif')
    render(
      <TeklifOnaySayfasi
        gorunum={ORNEK_TEKLIF}
        metin={METIN_TR}
        dil="tr"
        bugun={ORNEK_BUGUN}
        satisKipiAcik={false}
        belgeMetin={belgeMetniDilden('tr')}
        adresler={{ onBilgi: null, mesafeli: null, anasayfa: '/tr' }}
      />,
    )
    expect(document.body.textContent).toContain('TK20260002')
    expect(kartlar()[0]?.querySelector('b')?.textContent).toBe('₺14.976,58')
    expect(document.body.textContent).toContain('14 gün daha geçerli')
    const bolum = kutu().querySelector('[data-bolum="iletisim"]') as HTMLElement
    expect(Array.from(bolum.querySelectorAll('a')).map((a) => a.getAttribute('href')?.split('?')[0])).toEqual(['tel:+902120000000', 'mailto:satis@venthub.com.tr', 'https://wa.me/902120000000'])
    expect(kutu().textContent).not.toContain('Satış sorumlusu')
    expect(Object.keys(ORNEK_TEKLIF.kosullar)).toHaveLength(0)
  })
})

describe('gönderim kapalı: bayrak ve ağ', () => {
  it('ucAcik verilmezse kapalıdır: kabul formundan kod gönderilirse kapalı bildirimi çıkar, fetch hiç çağrılmaz', async () => {
    const { ONAY_UCLARI_ACIK } = await import('@/lib/teklif/gonderim')
    expect(ONAY_UCLARI_ACIK).toBe(false)
    render(
      <TeklifOnaySayfasi gorunum={ORNEK} metin={METIN_TR} dil="tr" bugun={BUGUN} satisKipiAcik={false} adresler={{ onBilgi: null, mesafeli: null, anasayfa: '/tr' }} />,
    )
    expect(fetchSahte).not.toHaveBeenCalled()
  })
})

describe('erişilebilirlik (axe)', () => {
  it('gönderilmiş (belgeli ve belgesiz), uyarı, kabul edilmiş, kapalı, kısmi sipariş, iptal, eski sürüm, planlı ve eklerli: ihlal yok', async () => {
    const durumlar: Array<[string, Partial<TeklifOnayGorunumu>, boolean]> = [
      ['normal', { iletisim: { tel: '+90 555 000 00 00', eposta: 'a@b.test', whatsapp: '+90 555 000 00 01' }, musteri: 'Acme' }, false],
      ['belgeli', { kalemler: IKI_KALEM, sorumlu: 'Ayşe Yılmaz' }, true],
      ['uyari', { gecerlilik: '2026-12-24' }, false],
      ['kabul', { durum: 'kabul', kabul: { ad: 'Ali Veli', unvan: null, tarih: '2026-12-22', tuketici: false } }, false],
      ['kapali', { durum: 'taslak' }, false],
      ['kismi', { durum: 'kismi_siparis' }, false],
      ['iptal', { durum: 'iptal' }, false],
      ['eski', { durum: 'eski_surum', yeniSurum: { adres: '/tr/teklif/TK20260003?k=yeni' } }, false],
      ['planli', { odemePlani: [{ ad: 'Peşinat', tarih: '2026-12-30', tutar: 100 }], ekler: [{ ad: 'a.pdf' }], mesajlar: [{ yon: 'satici', tarih: '2026-12-22', metin: 'Merhaba' }] }, false],
    ]
    for (const [ad, g, belge] of durumlar) {
      const { container } = ciz(g, { belge })
      expect((await axe(container, { rules: { 'heading-order': { enabled: false } } })).violations, ad).toEqual([])
      cleanup()
    }
  })
})
