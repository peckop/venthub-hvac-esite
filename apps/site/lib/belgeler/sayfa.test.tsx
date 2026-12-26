import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { belgelerGovdesi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/belgeler'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { BANT_ANAHTARLARI } from '@/components/kabuk/bant-menu'
import { BELGE_AC_OLAYI, BelgePenceresi } from '@/components/kabuk/belge-pencere'
import { belgeSimgesi } from '@/components/ds/varlik/belge/belge-simge'
import { sozluk } from '@/i18n'
import { BELGE_TURLERI, belgeleriSuz, doldur, istegeBelgeEkle, normalle } from './suzgec'
import { belgeIstekAdresi, belgeKartlari, kokuTemizle, belgeDizini, type BelgeAyari } from './veri'

/**
 * TSR-156: İndirme Merkezi gövdesi doğrudan çağrılır (iletişim deseni). Beklenen sayılar ve adresler prototip verisinden ve
 * şartnameden (BL-1..BL-49) düz yazıdır: 42 satır; Vortice 35, Nicotra Gebhardt 3, SEAT 3, Danfoss 1; 40 satırda PDF anahtarı
 * (SEAT JET ve STORM'da yok).
 */
const sahte = vi.hoisted(() => ({ sorgu: null as URLSearchParams | null }))
vi.mock('next/navigation', () => ({
  useSearchParams: () => sahte.sorgu,
  useRouter: () => ({ push: vi.fn() }),
}))

const KOKSUZ: BelgeAyari = { pdfKok: null, kapakKok: null }
const KOKLU: BelgeAyari = { pdfKok: 'https://depo.example/pdf', kapakKok: null }
const AIR_DOOR_PDF = 'https://depo.example/pdf/vortice/Doc_Pubblicita_Air_Door_Range_189461.pdf'

const izgara = () => document.querySelector('[data-vh-belge-izgara]') as HTMLElement
const kartlar = () => Array.from(izgara().children) as HTMLElement[]
const sayi = () => within(document.querySelector('[data-vh-belge-sonuc]') as HTMLElement).getByRole('status').textContent
const yan = () => within(document.querySelector('aside[data-vh-belge-yan]') as HTMLElement)

beforeEach(() => {
  sahte.sorgu = null
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('indirme merkezi: PDF kökü yokken (OPS kuralı 1)', () => {
  it('42 kartın hepsi çizilir, hepsi "Belge iste" der, indir ya da incele bağlantısı yoktur', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    expect(screen.getByRole('heading', { level: 1, name: 'İndirme Merkezi' })).toBeTruthy()
    expect(screen.getByText('Seriye ve markaya göre süzülür; model sayfasında da durur.')).toBeTruthy()
    expect(sayi()).toBe('42 belge')
    expect(kartlar()).toHaveLength(42)
    expect(kartlar().every((k) => k.textContent?.includes('Belge iste'))).toBe(true)
    expect(screen.queryByText(/İncele/)).toBeNull()
    expect(screen.queryByText('İndir')).toBeNull()
    // BL-26: prototip aynen, kapak görseli kökü yokken de zemin çizilir; BL-23: tür etiketi "katalog".
    expect(kartlar()[0]?.textContent).toContain('katalog')
  })

  it('"Belge iste" hedefi destek sayfasıdır, konu ön seçimiyle; EN sayfada EN adres (BL-28, OPS kuralı 2)', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    const hedefler = kartlar().map((k) => k.getAttribute('href'))
    expect(new Set(hedefler)).toEqual(new Set(['/tr/destek?konu=belge']))
    cleanup()
    render(belgelerGovdesi('en', { ayar: KOKSUZ }))
    expect(screen.getByRole('status').textContent).toBe('42 documents')
    expect(new Set(kartlar().map((k) => k.getAttribute('href')))).toEqual(new Set(['/en/support?konu=belge']))
    expect(kartlar()[0]?.textContent).toContain('Request document')
  })

  it('sıra: marka + ada göre Türkçe sıralı (Danfoss, Nicotra Gebhardt, SEAT, Vortice)', () => {
    const kartVeri = belgeKartlari(belgeDizini(), 'tr', KOKSUZ)
    expect(kartVeri[0]?.marka).toBe('Danfoss')
    expect(kartVeri.at(-1)?.marka).toBe('Vortice')
    expect(kartVeri.map((k) => k.marka).filter((m, i, a) => a.indexOf(m) === i)).toEqual(['Danfoss', 'Nicotra Gebhardt', 'SEAT', 'Vortice'])
  })
})

describe('indirme merkezi: PDF kökü varken', () => {
  it('PDF olan 42 kart "İncele · PDF · MB" der (TR virgül); SEAT JET ve STORM KTL-358 ile SEAT broşürüne bağlandı, "Belge iste" kartı kalmadı (BL-25, BL-26)', () => {
    render(belgelerGovdesi('tr', { ayar: KOKLU }))
    const incele = kartlar().filter((k) => k.textContent?.includes('İncele'))
    expect(incele).toHaveLength(42)
    expect(kartlar().filter((k) => k.textContent?.includes('Belge iste'))).toHaveLength(0)
    expect(screen.getByText('İncele · PDF · 8,3 MB')).toBeTruthy()
    cleanup()
    render(belgelerGovdesi('en', { ayar: KOKLU }))
    expect(screen.getByText('View · PDF · 8.3 MB')).toBeTruthy()
  })

  it('"İncele" kartı sayfayı değiştirmez, `vh-belge-ac` olayını PDF adresi ve adla yollar (BL-27)', () => {
    render(belgelerGovdesi('tr', { ayar: KOKLU }))
    const olay = vi.fn()
    window.addEventListener(BELGE_AC_OLAYI, olay)
    const kart = kartlar().find((k) => k.textContent?.includes('Air Door')) as HTMLElement
    expect(kart.getAttribute('href')).toBeNull()
    expect(kart.getAttribute('role')).toBe('button')
    fireEvent.click(kart)
    window.removeEventListener(BELGE_AC_OLAYI, olay)
    expect(olay).toHaveBeenCalledTimes(1)
    expect((olay.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({ href: AIR_DOOR_PDF, ad: 'Air Door' })
  })

  it('kök yalnız https ya da kök-göreli olabilir; tehlikeli ya da boş kök yok sayılır, kartlar "Belge iste" kalır', () => {
    expect(kokuTemizle('https://depo.example/pdf/')).toBe('https://depo.example/pdf')
    expect(kokuTemizle('/belge-deposu//')).toBe('/belge-deposu')
    expect(kokuTemizle('javascript:alert(1)')).toBeNull()
    expect(kokuTemizle('//kotu.example')).toBeNull()
    expect(kokuTemizle('http://acik.example')).toBeNull()
    expect(kokuTemizle('   ')).toBeNull()
    expect(kokuTemizle(undefined)).toBeNull()
    const tehlikeli = belgeKartlari(belgeDizini(), 'tr', { pdfKok: kokuTemizle('javascript:alert(1)'), kapakKok: null })
    expect(tehlikeli.every((k) => k.pdf === null)).toBe(true)
  })

  it('anahtar yolu kodlanır ve `..` ile üst dizine çıkılamaz', () => {
    const ham = [{ aile: 'x', ad: 'Deneme', marka: 'Marka', kapak: 'katalog/a b.jpg', pdf: 'katalog/../üst dizin/Do c.pdf', mb: 1.5 }]
    const [k] = belgeKartlari(ham, 'tr', { pdfKok: 'https://depo.example', kapakKok: '/kapak' })
    expect(k?.pdf).toBe('https://depo.example/%C3%BCst%20dizin/Do%20c.pdf')
    expect(k?.kapak).toBe('/kapak/katalog/a%20b.jpg')
  })
})

describe('belge penceresi (kabuk dinleyicisi, BL-27, BL-34..36)', () => {
  const METIN = { 'ds.belge-indir': 'İndir', 't.kapat': 'Kapat' }
  const yolla = (detail: unknown) => act(() => void window.dispatchEvent(new CustomEvent(BELGE_AC_OLAYI, { detail })))

  it('olay gelmeden çizilmez; gelince başlık belge adı, iframe PDF adresi, tek eylem "İndir" bağlantısıdır', () => {
    render(<BelgePenceresi metin={METIN} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    yolla({ href: AIR_DOOR_PDF, ad: 'Air Door' })
    expect(screen.getByText('Air Door', { selector: 'span' })).toBeTruthy()
    const cerceve = document.querySelector('iframe') as HTMLIFrameElement
    expect(cerceve.getAttribute('src')).toBe(AIR_DOOR_PDF)
    expect(cerceve.getAttribute('title')).toBe('Air Door')
    expect(cerceve.style.height).toBe('62vh')
    const indir = screen.getByRole('link', { name: 'İndir' })
    expect(indir.getAttribute('href')).toBe(AIR_DOOR_PDF)
    expect(indir.getAttribute('target')).toBeNull()
  })

  it('Esc ile kapanır', () => {
    render(<BelgePenceresi metin={METIN} />)
    yolla({ href: AIR_DOOR_PDF, ad: 'Air Door' })
    expect(document.querySelector('iframe')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('geçersiz ayrıntı pencere açmaz: boş, adressiz, javascript:, data:, mailto:, //host', () => {
    render(<BelgePenceresi metin={METIN} />)
    for (const kotu of [null, undefined, {}, { href: '', ad: 'x' }, { href: 'javascript:alert(1)', ad: 'x' }, { href: 'data:text/html,<b>x', ad: 'x' }, { href: 'mailto:a@b.co', ad: 'x' }, { href: '//kotu.example/a.pdf', ad: 'x' }, { href: 42, ad: 'x' }]) yolla(kotu)
    expect(document.querySelector('iframe')).toBeNull()
    yolla({ href: '/belgeler/a.pdf', ad: 'Göreli' })
    expect(document.querySelector('iframe')).toBeTruthy()
  })

  it('canlı kabuğun sözlüğü "İndir" anahtarını taşır', () => {
    expect(BANT_ANAHTARLARI).toContain('ds.belge-indir')
  })
})

describe('süzgeç sütunu (BL-8..BL-18, BL-39, BL-40)', () => {
  it('beş tür satırı sabit sırayla ve sayılı; yalnız kataloğun verisi var, öteki dört "Talep" der (BL-10, BL-11)', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    const tur = within(screen.getByRole('group', { name: 'Ne indirmek istiyorsunuz?' }))
    const satirlar = tur.getAllByRole('checkbox')
    expect(satirlar.map((s) => s.textContent)).toEqual(['Kataloglar42', 'Teknik föyler' + 'Talep', 'CAD çizimleri' + 'Talep', 'Kurulum kılavuzları' + 'Talep', 'Uygunluk beyanları' + 'Talep'])
    // BL-10: beş farklı simge, hepsi satırda.
    const simgeler = satirlar.map((s) => s.querySelector('img')?.getAttribute('src'))
    expect(simgeler.every(Boolean)).toBe(true)
    expect(new Set(simgeler).size).toBe(5)
    expect(simgeler[3]).toBe(belgeSimgesi('yardim'))
  })

  it('marka grubu dört markayı yerel sırayla ve sayılı verir (BL-12, BL-13)', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    const marka = within(screen.getByRole('group', { name: 'Markalar' }))
    expect(marka.getAllByRole('checkbox').map((s) => s.textContent)).toEqual(['Danfoss1', 'Nicotra Gebhardt3', 'SEAT3', 'Vortice35'])
  })

  it('marka logosu verilen markada satırın solunda çizilir, verilmeyende çizilmez (BL-12)', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ, markaLogolari: { Vortice: 'https://medya.example/vortice.png' } }))
    const marka = within(screen.getByRole('group', { name: 'Markalar' }))
    const logoVar = (ad: RegExp) => marka.getByRole('checkbox', { name: ad }).querySelector('img[src="https://medya.example/vortice.png"]')
    expect(logoVar(/Vortice/)).not.toBeNull()
    expect(logoVar(/SEAT/)).toBeNull()
    expect(marka.getByRole('checkbox', { name: /SEAT/ }).querySelector('img')).toBeNull()
  })

  it('marka seçince sayı, çip ve marka sayıları güncellenir; çipe basmak süzgeci kaldırır (BL-16, BL-17)', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    fireEvent.click(yan().getByRole('checkbox', { name: /^SEAT/ }))
    expect(sayi()).toBe('3 belge')
    expect(kartlar()).toHaveLength(3)
    const cip = screen.getByRole('button', { name: 'SEAT süzgecini kaldır' })
    expect(cip.textContent).toContain('SEAT ×')
    expect(cip.getAttribute('aria-pressed')).toBe('true')
    // iki marka VEYA
    fireEvent.click(yan().getByRole('checkbox', { name: /^Danfoss/ }))
    expect(sayi()).toBe('4 belge')
    fireEvent.click(cip)
    expect(sayi()).toBe('1 belge')
    expect(screen.queryByRole('button', { name: 'SEAT süzgecini kaldır' })).toBeNull()
  })

  it('arama aksan ve büyük harfe bakmaz, sözcüklerin hepsi ad + markada geçmeli (BL-39); yazarken Temizle çıkar', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    expect(screen.queryByRole('button', { name: 'Temizle' })).toBeNull()
    const alan = screen.getByRole('textbox', { name: 'Belgelerde daralt' })
    expect(alan.getAttribute('placeholder')).toBe('Seri ya da marka adı yazın')
    fireEvent.change(alan, { target: { value: 'NİCOTRA geb' } })
    expect(sayi()).toBe('3 belge')
    expect(screen.getByRole('button', { name: 'NİCOTRA geb süzgecini kaldır' }).textContent).toContain('“NİCOTRA geb” ×')
    fireEvent.change(alan, { target: { value: 'air door' } })
    expect(sayi()).toBe('1 belge')
    // arama marka sayılarını daraltır ama liste kısalmaz: 4 marka satırı durur, Vortice 1, öteki 0
    const marka = within(screen.getByRole('group', { name: 'Markalar' }))
    expect(marka.getAllByRole('checkbox').map((s) => s.textContent)).toEqual(['Danfoss0', 'Nicotra Gebhardt0', 'SEAT0', 'Vortice1'])
    fireEvent.click(screen.getByRole('button', { name: 'Temizle' }))
    expect(sayi()).toBe('42 belge')
    expect((alan as HTMLInputElement).value).toBe('')
  })

  it('tür + marka + arama kesişir (tür VEYA, ikisi arası VE); Temizle üçünü birden sıfırlar (BL-18, BL-40)', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    fireEvent.click(yan().getByRole('checkbox', { name: /^Kataloglar/ }))
    fireEvent.click(yan().getByRole('checkbox', { name: /^Vortice/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Belgelerde daralt' }), { target: { value: 'ariett' } })
    expect(sayi()).toBe('1 belge')
    expect(screen.getAllByRole('button', { name: /süzgecini kaldır$/ })).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Temizle' }))
    expect(sayi()).toBe('42 belge')
    expect(screen.queryAllByRole('button', { name: /süzgecini kaldır$/ })).toHaveLength(0)
    expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0)
  })
})

describe('boş durum (BL-30..BL-33, BL-42)', () => {
  it('belgesi olmayan tür: açık ileti ve "Belge iste" düğmesi, hedefe istenen tür eklenir', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    fireEvent.click(yan().getByRole('checkbox', { name: /^Teknik föyler/ }))
    expect(sayi()).toBe('0 belge')
    expect(izgara()).toBeNull()
    expect(screen.getByText('Bu tür için henüz belge yok')).toBeTruthy()
    expect(screen.getByText(/Belge iste ile bildirin; belge eklenince size haber verelim\./)).toBeTruthy()
    fireEvent.click(yan().getByRole('checkbox', { name: /^CAD çizimleri/ }))
    expect(screen.getByRole('link', { name: 'Belge iste' }).getAttribute('href')).toBe('/tr/destek?konu=belge&belge=foy,cad')
  })

  it('katalog ile föy birlikte seçiliyse katalog gösterilir, föy için ileti çıkmaz', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    fireEvent.click(yan().getByRole('checkbox', { name: /^Kataloglar/ }))
    fireEvent.click(yan().getByRole('checkbox', { name: /^Teknik föyler/ }))
    expect(sayi()).toBe('42 belge')
    expect(screen.queryByText('Bu tür için henüz belge yok')).toBeNull()
  })

  it('arama eşleşmezse prototip metni: "Eşleşme yok. Sorunuzu yazın." + "Bu türde belge henüz eklenmedi."', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Belgelerde daralt' }), { target: { value: 'zzzyok' } })
    expect(screen.getByText('Eşleşme yok. Sorunuzu yazın.')).toBeTruthy()
    expect(screen.getByText(/Bu türde belge henüz eklenmedi\./)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Belge iste' }).getAttribute('href')).toBe('/tr/destek?konu=belge')
  })

  it('veri yok ya da bozuk: sayfa düşmez, süzgeç çizilir, boş durum görünür (BL-42, kural 14)', () => {
    for (const ham of [[], 'bozuk', null, { a: 1 }, [null, 5, ['x'], ['a', 'b', 'c', 1, [], [], null, false]]]) {
      render(belgelerGovdesi('tr', { ham, ayar: KOKLU }))
      expect(sayi()).toBe('0 belge')
      expect(screen.getByText('Eşleşme yok. Sorunuzu yazın.')).toBeTruthy()
      expect(screen.getByRole('group', { name: 'Ne indirmek istiyorsunuz?' })).toBeTruthy()
      expect(screen.queryByRole('group', { name: 'Markalar' })).toBeNull()
      cleanup()
    }
  })

  it('tek markalı veride marka grubu çizilmez (BL-12)', () => {
    const ham = [{ aile: 'a', ad: 'A', marka: 'Tek', kapak: null, pdf: null, mb: null }]
    render(belgelerGovdesi('tr', { ham, ayar: KOKSUZ }))
    expect(screen.queryByRole('group', { name: 'Markalar' })).toBeNull()
    expect(sayi()).toBe('1 belge')
  })

  it('"Belge iste" adresi: konu ön seçimi sabit, istenen türler virgülle eklenir; adres yoksa eklenecek bir şey yoktur', () => {
    expect(belgeIstekAdresi('tr')).toBe('/tr/destek?konu=belge')
    expect(belgeIstekAdresi('en', ['foy', 'cad'])).toBe('/en/support?konu=belge&belge=foy,cad')
    // Model sayfasından gelen istek modeli taşır (URN-352; prototip `git('destek', null, { konu: 'Belge talebi', model: sku })`); boş kod eklenmez.
    expect(belgeIstekAdresi('tr', [], 'VRT-17144')).toBe('/tr/destek?konu=belge&model=VRT-17144')
    expect(belgeIstekAdresi('en', ['foy'], 'VRT-17144')).toBe('/en/support?konu=belge&belge=foy&model=VRT-17144')
    expect(belgeIstekAdresi('tr', [], '  ')).toBe('/tr/destek?konu=belge')
    expect(istegeBelgeEkle(null, ['foy'])).toBeNull()
    expect(istegeBelgeEkle('/tr/destek?konu=belge', [])).toBe('/tr/destek?konu=belge')
  })
})

describe('adres sorgusu: ?q= (BL-38)', () => {
  it('?q=Air Door arama kutusunu doldurur, sözcük çipi görünür, liste daralmış açılır', () => {
    sahte.sorgu = new URLSearchParams('q=Air Door')
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    expect((screen.getByRole('textbox', { name: 'Belgelerde daralt' }) as HTMLInputElement).value).toBe('Air Door')
    expect(screen.getByRole('button', { name: 'Air Door süzgecini kaldır' })).toBeTruthy()
    expect(sayi()).toBe('1 belge')
  })

  it('sorgu yokken ya da boşken süzgeç boş açılır', () => {
    sahte.sorgu = new URLSearchParams('q=')
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    expect(sayi()).toBe('42 belge')
    expect(screen.queryByRole('button', { name: /süzgecini kaldır$/ })).toBeNull()
  })
})

describe('telefon düzeni (BL-20, BL-45..BL-47)', () => {
  const telefon = () =>
    render(<OlcuBaglam.Provider value>{belgelerGovdesi('tr', { ayar: KOKSUZ })}</OlcuBaglam.Provider>)

  it('yan sütun DOM\'da gizli (BL-45, prototip display:none), tek sütun, iki sütunlu kart ızgarası; "Belgeleri süz" düğmesi alttan panel açar', () => {
    telefon()
    expect((document.querySelector('aside[data-vh-belge-yan]') as HTMLElement).hidden).toBe(true)
    expect(screen.queryByRole('complementary')).toBeNull()
    expect((document.querySelector('[data-vh-belge-sayfa]') as HTMLElement).style.gridTemplateColumns).toBe('minmax(0,1fr)')
    expect(izgara().style.gridTemplateColumns).toBe('var(--izgara-belge-mobil)')
    expect(screen.queryByRole('dialog')).toBeNull()
    const dugme = screen.getByRole('button', { name: 'Belgeleri süz' })
    fireEvent.click(dugme)
    const panel = within(screen.getByRole('dialog'))
    fireEvent.click(panel.getByRole('checkbox', { name: /^SEAT/ }))
    expect(panel.getByRole('button', { name: '3 belgeyi göster' })).toBeTruthy()
    fireEvent.click(panel.getByRole('button', { name: '3 belgeyi göster' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sayi()).toBe('3 belge')
    expect(screen.getByRole('button', { name: 'Belgeleri süz · 1' })).toBeTruthy()
  })

  it('masaüstünde "Belgeleri süz" düğmesi ve panel yoktur', () => {
    render(belgelerGovdesi('tr', { ayar: KOKSUZ }))
    expect(screen.queryByRole('button', { name: /^Belgeleri süz/ })).toBeNull()
    expect((document.querySelector('aside[data-vh-belge-yan]') as HTMLElement).hidden).toBe(false)
    expect((document.querySelector('[data-vh-belge-sayfa]') as HTMLElement).style.gridTemplateColumns).toBe('var(--izgara-belge-sayfa)')
    expect(izgara().style.gridTemplateColumns).toBe('var(--izgara-belge)')
  })
})

describe('saf kurallar', () => {
  const kartVeri = () => belgeKartlari(belgeDizini(), 'tr', KOKSUZ)

  it('normalle: Türkçe büyük/küçük harf, aksan, noktasız ı', () => {
    expect(normalle('NİCOTRA Gebhardt')).toBe('nicotra gebhardt')
    expect(normalle('Hava Işık')).toBe('hava isik')
    expect(normalle('Çözüm')).toBe('cozum')
  })

  it('belgeleriSuz: tür sayıları marka+arama süzgecine, marka sayıları tür+arama süzgecine göre', () => {
    const sonuc = belgeleriSuz(kartVeri(), { tur: ['katalog'], marka: ['SEAT'], q: '' })
    expect(sonuc.liste).toHaveLength(3)
    expect(sonuc.turSayisi).toMatchObject({ katalog: 3, foy: 0 })
    expect(sonuc.markaSayisi).toEqual({ Danfoss: 1, 'Nicotra Gebhardt': 3, SEAT: 3, Vortice: 35 })
    expect(sonuc.turBos).toBe(false)
    expect(belgeleriSuz(kartVeri(), { tur: ['foy'], marka: [], q: '' }).turBos).toBe(true)
    expect(belgeleriSuz(kartVeri(), { tur: ['foy', 'katalog'], marka: [], q: 'zzzyok' }).turBos).toBe(false)
  })

  it('tür adları iki dilde sözlükte vardır ve boş değildir', () => {
    for (const dil of ['tr', 'en'] as const) {
      const s = sozluk(dil) as Record<string, string>
      for (const t of BELGE_TURLERI) expect((s[t.ad] ?? '').length).toBeGreaterThan(0)
    }
  })

  it('doldur: bilinmeyen yer tutucuyu olduğu gibi bırakır', () => {
    expect(doldur('{n} belge {x}', { n: 3 })).toBe('3 belge {x}')
    expect(doldur(sozluk('tr')['ds.belge-kaldir'], { ad: 'SEAT' })).toBe('SEAT süzgecini kaldır')
  })
})
