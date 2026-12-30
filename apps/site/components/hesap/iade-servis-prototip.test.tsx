import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { HesapIade } from '@/lib/hesap/iade'
import { OLCUM_HESAPLARI, olcumGarantiSatirlari } from '@/lib/hesap-olcum/ornek-veri'

import { hesapMetniDilden } from './dilden-metin'
import { GarantiDolacakKutusu, GarantiSuresiDolacakKutusu, garantiSuresiDolacaklar, garantisiDolacaklar, type GarantiSatiri } from './garanti-tablosu'
import { IadeServis } from './iade-servis'
import { IadeDetay } from './iade-servis-detay'
import { IadeListesi } from './iade-servis-liste'
import { iadeSatiri } from './iade-servis-ortak'
import type { IadeSiparisi } from './iade-servis-ortak'

/**
 * Hesabım "İade ve servis" (STS-157 prototipten kurulum; STS-164 sitenin genel tasarım kurallarına alındı). Yapı prototiptendir (HesapIadeServis.dc.html), GÖRÜNÜM sitenin
 * kurallarındadır: düğme, çip ve giriş alanı DS bileşenleri, köşe yalnız --radius-* jetonu, iç boşluk ve kenarlık Teklif listem kartıyla aynı. Stil kaynak olarak okunur
 * (jsdom yerleşim hesaplamaz); piksel ölçümü gerçek tarayıcıdadır (STS-164 raporu: 1604, 1366, 1351, 375, 360).
 */

vi.setConfig({ testTimeout: 30_000 })
configure({ asyncUtilTimeout: 30_000 })
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))

const metin = hesapMetniDilden('tr')
const T = (a: string): string => metin[a] ?? `⟦${a}⟧`
const oku = (...parca: string[]) => readFileSync(path.join(process.cwd(), ...parca), 'utf8').replace(/\r\n/g, '\n')
const css = oku('app', '[lang]', '(vitrin)', 'hesap', 'hesap.css')
const liste = oku('components', 'hesap', 'iade-servis-liste.tsx')
const detay = oku('components', 'hesap', 'iade-servis-detay.tsx')
const garantiKaynak = oku('components', 'hesap', 'garanti-tablosu.tsx')

/** Bir kuralın gövdesi (seçici birebir, `{` ile `}` arası). */
function kural(secici: string): string {
  const bas = css.indexOf(`\n${secici} {`)
  expect(bas, `kural yok: ${secici}`).toBeGreaterThan(-1)
  return css.slice(bas, css.indexOf('}', bas))
}

afterEach(cleanup)

/** Ölçüm ortamı örnek verisi (prototip dolu hesabıyla aynı üç kayıt) → bileşen girdisi; yalnız okunan kolonlar. */
function ornekGirdi(hesap: 'dolu' | 'bos' | 'cari-yok') {
  const t = OLCUM_HESAPLARI[hesap].tablolar
  const iadeler = (t.venthub_returns ?? [])
    .map((s) => ({ id: String(s.id), order_id: String(s.order_id), reason: String(s.reason), description: s.description === null ? null : String(s.description), status: String(s.status), created_at: String(s.created_at) }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at)) satisfies HesapIade[]
  const siparisler: IadeSiparisi[] = (t.venthub_orders ?? []).map((o) => ({
    id: String(o.id),
    no: o.order_number === null ? null : String(o.order_number),
    tarih: String(o.created_at),
    kalemler: (t.venthub_order_items ?? []).filter((k) => k.order_id === o.id).map((k) => ({ id: String(k.id), ad: String(k.product_name), adet: Number(k.quantity) })),
  }))
  return { iadeler, siparisler }
}

function ciz(hesap: 'dolu' | 'bos' | 'cari-yok') {
  const { iadeler, siparisler } = ornekGirdi(hesap)
  return render(<IadeServis metin={metin} karsilama="Merhaba" dil="tr" adresler={[]} iadeler={iadeler} siparisler={siparisler} garantiBos={hesap === 'cari-yok' ? 'cari-yok' : 'bos'} />)
}

describe('örnek veri: dolu / boş / cari-yok hâlleri (prototip seed=dolu | bos | bos-cari)', () => {
  it('dolu: prototipteki üç kayıt: "Açık talepler (2)" ve "Çözüldü (1)", 3 kayıt, Bekleyen İade 2, Toplam 3, ilk kayıt seçili ve panel çizili', () => {
    const { container } = ciz('dolu')
    expect([...container.querySelectorAll('tbody')].map((g) => g.querySelector('th')?.textContent)).toEqual(['Açık talepler (2)', 'Çözüldü (1)'])
    expect(screen.getByText('3 kayıt')).toBeTruthy()
    const ozet = [...container.querySelectorAll('[data-isv-ozet-kutu]')].map((k) => k.textContent)
    expect(ozet).toEqual(['Açık Servis0', 'Bekleyen İade2', 'Garantide Ürün0', 'Toplam Talep3'])
    // Prototip: açık iki kayıt 2/3 İnceleniyor (12.12.2026) ve 1/3 Alındı (10.12.2026); çözülen 3/3 (20.11.2026).
    const satirlar = [...container.querySelectorAll('[data-isv-satir]')]
    expect(satirlar.map((s) => within(s as HTMLElement).getByText(/^\d\/3 /).textContent)).toEqual(['2/3 İnceleniyor', '1/3 Alındı', '3/3 Sonuçlandı'])
    expect(satirlar.map((s) => within(s as HTMLElement).getByText(/^\d\d\.\d\d\.2026$/).textContent)).toEqual(['12.12.2026', '10.12.2026', '20.11.2026'])
    expect(satirlar[0]?.getAttribute('data-secili')).toBe('true')
    expect(container.querySelector('[data-isv-panel]')).not.toBeNull()
    expect(container.querySelector('[data-isv-ikili]')?.getAttribute('data-isv-ikili')).toBe('detayli')
  })

  it('boş: "0 kayıt" ve boş yazı kutunun içinde, panel yok, liste tam genişlik; dört özet kutusu 0 (prototip: "Henüz iade ya da servis talebiniz yok...")', () => {
    const { container } = ciz('bos')
    expect(container.querySelector('[data-isv-tablo]')).toBeNull()
    expect(container.querySelector('[data-isv-panel]')).toBeNull()
    expect(container.querySelector('[data-isv-ikili]')?.getAttribute('data-isv-ikili')).toBe('tek')
    expect(container.querySelector('[data-isv-kutu] [data-isv-bos]')?.textContent).toBe(T('isv.bos'))
    expect([...container.querySelectorAll('[data-isv-ozet-deger]')].map((d) => d.textContent)).toEqual(['0', '0', '0', '0'])
  })

  it('Garantili ürünlerim boş durumları: bos-cari "eşleşti, cihaz yok" yazısı, bos "eşleşmedi" (cari-yok) yazısı; ikisi de tablosuz ve "0 cihaz"', () => {
    for (const [hesap, anahtar] of [
      ['bos', 'isv.gr-bos'],
      ['cari-yok', 'isv.gr-bos-cari'],
    ] as const) {
      const { container, unmount } = ciz(hesap)
      fireEvent.click(container.querySelectorAll('[data-isv-sekme]')[3] as HTMLElement)
      expect(container.querySelector('[data-isv-kutu] [data-isv-bos]')?.textContent).toBe(T(anahtar))
      expect(container.querySelector('[data-isv-tablo]')).toBeNull()
      expect(screen.getByText(T('isv.gr-n').replace('{n}', '0'))).toBeTruthy()
      unmount()
    }
  })
})

describe('Garantili ürünlerim dolu hâl: YALNIZ ölçüm kipinde örnek cihaz (üretimde boş)', () => {
  const SIMDI = new Date('2026-12-29T09:00:00Z')

  it('örnek cihazlar yalnız dolu kipte vardır; bos ve cari-yok kiplerinde boştur', () => {
    expect(olcumGarantiSatirlari('dolu', SIMDI)).toHaveLength(3)
    expect(olcumGarantiSatirlari('bos', SIMDI)).toEqual([])
    expect(olcumGarantiSatirlari('cari-yok', SIMDI)).toEqual([])
  })

  it('üç hâl: biri 60 günden az kalan, biri uzun, biri dolmuş; seri no biri dolu biri boş; ad ve SKU katalog ürünleridir', () => {
    const s = olcumGarantiSatirlari('dolu', SIMDI)
    expect(s.map((g) => g.bitis)).toEqual(['2027-01-23', '2028-02-02', '2026-11-29'])
    expect(s.map((g) => g.seri)).toEqual(['ORNEK-SN-0001', null, 'ORNEK-SN-0003'])
    expect(s.map((g) => g.sku)).toEqual(['VRT-17160', 'VRT-11313', 'VRT-11521'])
    expect(s.map((g) => g.ad)).toEqual(['Vortice Lineo 100 Quiet', 'Vortice Punto Evo Flexo MEX 100/4" LL 1S', 'Vortice Vort Quadro Evo QE 60 LL'])
  })

  it('ekranda: altı sütun, bitişe göre artan (Doldu, 25 gün, 400 gün), kalan renk durumu, seri "–", Garantide Ürün 2 (dolmuş sayılmaz), "3 cihaz"', () => {
    const { iadeler, siparisler } = ornekGirdi('dolu')
    const { container } = render(<IadeServis metin={metin} karsilama="Merhaba" dil="tr" adresler={[]} iadeler={iadeler} siparisler={siparisler} garantiler={olcumGarantiSatirlari('dolu', SIMDI)} bugun="2026-12-29" />)
    expect(container.querySelectorAll('[data-isv-ozet-kutu]')[2]?.textContent).toBe('Garantide Ürün2')
    fireEvent.click(container.querySelectorAll('[data-isv-sekme]')[3] as HTMLElement)
    expect(screen.getByText('3 cihaz')).toBeTruthy()
    const tablo = container.querySelector('[data-isv-tablo]') as HTMLElement
    expect(tablo.querySelectorAll('thead th')).toHaveLength(6)
    const satirlar = [...tablo.querySelectorAll('tbody tr')]
    expect(satirlar.map((r) => r.querySelector('[data-isv-gun]')?.textContent)).toEqual(['Doldu', '25 gün', '400 gün'])
    expect(satirlar.map((r) => r.querySelector('[data-isv-gun]')?.getAttribute('data-garanti-kalan'))).toEqual(['az', 'az', 'tamam'])
    expect(satirlar.map((r) => r.querySelectorAll('td')[1]?.textContent)).toEqual(['ORNEK-SN-0003', 'ORNEK-SN-0001', '–'])
    expect(satirlar.every((r) => r.querySelector('button[data-isv-servis-btn]') !== null)).toBe(true)
  })

  it('satırdaki "Servis talebi aç" prototipteki gibi cihaz seçili servis panelini açar (seri dolu gelir); gönderim kapalı kalır: "Gönderim henüz açık değil", ağ yok', () => {
    const ag = vi.fn()
    vi.stubGlobal('fetch', ag)
    const { container } = render(<IadeServis metin={metin} karsilama="Merhaba" dil="tr" adresler={[]} iadeler={[]} siparisler={[]} garantiler={olcumGarantiSatirlari('dolu', SIMDI)} bugun="2026-12-29" />)
    fireEvent.click(container.querySelectorAll('[data-isv-sekme]')[3] as HTMLElement)
    const satir = [...container.querySelectorAll('[data-isv-tablo] tbody tr')][1] as HTMLElement
    fireEvent.click(within(satir).getByRole('button', { name: T('isv.gr-servis') }))
    const panel = screen.getByRole('dialog')
    expect((within(panel).getByRole('textbox', { name: (ad) => ad.startsWith(T('isv.f-seri')) }) as HTMLInputElement).value).toBe('ORNEK-SN-0001')
    expect(panel.textContent).toContain('Vortice Lineo 100 Quiet')
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getByRole('status').textContent).toBe(T('geriarama.kapali'))
    expect(ag).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('üretim yolu boş kalır: page.tsx cihaz satırlarını yalnız NODE_ENV koşulunun içinde ve üç kilitli kapıdan ister; kapı kapalıyken boş döner', () => {
    const sayfa = oku('app', '[lang]', '(vitrin)', 'hesap', 'page.tsx')
    const govde = sayfa.slice(sayfa.indexOf('async function garantiSatirlari'), sayfa.indexOf('export async function generateMetadata'))
    expect(govde).toMatch(/process\.env\.NODE_ENV !== 'production'\) \{\n\s*const \{ olcumGarantileri \} = await import\('@\/lib\/hesap-olcum\/ortam'\)/)
    expect(govde).toMatch(/\n  return \[\]\n\}/)
    const ortam = oku('lib', 'hesap-olcum', 'ortam.ts')
    expect(ortam).toMatch(/hesap === null \? \[\] : olcumGarantiSatirlari\(hesap\)/)
  })
})

const UZUN_PARCA_KURALI = Number(/const UZUN_PARCA = (\d+)/.exec(liste)?.[1])

describe('liste: prototip `.pt-talep-tablo` yapısı', () => {
  it('tablo masaüstünde içeriğe göre dağılır (table-layout auto, sütunlar eşit pay değil; STS-164), telefonda (560 ve altı) iki katlı ızgara (aşağıdaki test); border-collapse collapse, genişlik 100%', () => {
    const k = kural('[data-isv-tablo]')
    expect(k).toMatch(/width: 100%;/)
    expect(k).toMatch(/border-collapse: collapse;/)
    expect(k).toMatch(/table-layout: auto;/)
    expect(k).not.toMatch(/table-layout: fixed;/)
    expect(css).not.toMatch(/table-layout: fixed;/)
  })

  it('altı sütun sırayla (fotoğraf yokken "Gör." sütunu YOK); 560 ve altında Açılış, Durum gizlenir (OPS kararı: prototipin 375 bindirmesi KOPYALANMAZ), Talep No, Ürün, Tür, Aşama kalır', () => {
    const { container } = ciz('dolu')
    const basliklar = [...container.querySelectorAll('thead th')]
    expect(basliklar.map((h) => h.textContent)).toEqual(['isv.c-no', 'isv.c-urun', 'isv.c-tur', 'isv.c-acilis', 'isv.c-asama', 'isv.c-durum'].map(T))
    expect(basliklar.map((h) => h.hasAttribute('data-isv-dar'))).toEqual([false, false, false, true, false, true])
    const satir = container.querySelector('[data-isv-satir]') as HTMLElement
    expect([...satir.querySelectorAll('td')].map((h) => h.hasAttribute('data-isv-dar'))).toEqual([false, false, false, true, false, true])
    expect(container.querySelector('colgroup')).toBeNull()
    expect(container.querySelector('tbody th')?.getAttribute('colspan')).toBe('6')
    // Dar ekranda Aşama adı kısaltılmaz, yalnız boşlukta sarılır (kelime ortasından bölünmez); Garanti tablosu kendi kaydırma kutusunda çizilir (ölçüm 3103, 375).
    expect(css).toMatch(/\[data-isv-tablo\] \[data-isv-adim-ad\] \{\n\s*white-space: normal;\n\s*overflow-wrap: normal;\n\s*word-break: normal;/)
    expect(css).toMatch(/\[data-isv-kaydir\] \{\n\s*overflow-x: auto;/)
    expect(css).toMatch(/\[data-isv-gun\]\[data-garanti-kalan='az'\] \{\n\s*color: hsl\(var\(--durum-kirmizi\)\);/)
    expect(css).toMatch(/\[data-isv-kalip\] \{[^}]*--durum-kirmizi: 358 63% 38%;/)
    const dar = css.slice(css.indexOf('@media (max-width: 560px)'))
    expect(dar.slice(0, dar.indexOf('\n}\n\n') + 3)).toMatch(/\[data-isv-tablo\] \[data-isv-dar\] \{\n\s*display: none;/)
  })

  it('satır ölçüleri (STS-164): hücre dolgusu 6 (komşu başlıklar arasında en az 12 açıklık), başlık 36 yüksek, ilk ve son sütun kutu bandıyla aynı 16; grup başlığı caption/700 lacivert', () => {
    expect(kural('[data-isv-tablo] thead th')).toMatch(/height: var\(--bosluk-36\);\n\s*padding: 0 var\(--bosluk-6\);/)
    expect(kural('[data-isv-tablo] td')).toMatch(/padding: var\(--bosluk-6\);\n/)
    expect(kural('[data-isv-tablo] tr > :first-child')).toMatch(/padding-left: var\(--bosluk-16\);/)
    expect(kural('[data-isv-tablo] tr > :last-child')).toMatch(/padding-right: var\(--bosluk-16\);/)
    expect(kural('[data-isv-tablo] tbody[data-grup] > tr:first-child > th')).toMatch(/font-size: var\(--size-caption\);\n\s*font-weight: 700;\n\s*color: hsl\(var\(--primary-navy\)\);/)
  })

  it('ürün adı hücresi kısaltılmaz, kendi hücresinde YALNIZ BOŞLUKTA sarılır (sözcük ortasından bölünmez); boşluksuz uzun parça (kod) kendi aralığında kırılır; diğer hücreler tek satırdır', () => {
    expect(kural('[data-isv-tablo] [data-isv-urun-hucre]')).toMatch(/white-space: normal;\n\s*overflow-wrap: break-word;\n\s*word-break: normal;/)
    expect(kural('[data-isv-tablo] [data-isv-kod]')).toMatch(/overflow-wrap: anywhere;/)
    // `anywhere` ürün hücresinin kendisinde YOK (normal sözcüğü de her yerden kırardı ve masaüstünde sütun alt sınırını sıfırlardı).
    expect(kural('[data-isv-tablo] [data-isv-urun-hucre]')).not.toMatch(/anywhere/)
    expect(kural('[data-isv-tablo] td')).toMatch(/white-space: nowrap;/)
    expect(kural('[data-isv-tablo] thead th')).toMatch(/white-space: nowrap;/)
  })

  it('sütun hücreleri: Talep No DS Button (ikon türü) düğmesi, Ürün <strong>, Tür rozeti iade, Aşama çubuğu + "n/3 ad"; fotoğraf yokken boş kare YOK', () => {
    const { container } = ciz('dolu')
    const satir = container.querySelector('[data-isv-satir]') as HTMLElement
    const hucreler = [...satir.querySelectorAll('td')]
    expect(hucreler).toHaveLength(6)
    expect(hucreler[0]?.querySelector('button[data-isv-hedef][data-vh-ikon]')).not.toBeNull()
    expect(hucreler[1]?.querySelector('strong')).not.toBeNull()
    expect(hucreler[2]?.querySelector('[data-isv-tur="iade"]')?.textContent).toBe(T('isv.t-iade'))
    expect(hucreler[4]?.querySelector('[data-isv-adim-bar]')).not.toBeNull()
    expect(hucreler[4]?.querySelector('[data-isv-adim-ad]')?.textContent).toBe('2/3 İnceleniyor')
    expect(container.querySelector('[data-isv-gorsel]')).toBeNull()
    // Rozet oval, çubuk dilimi oval (köşe yalnız --radius-* jetonu).
    expect(kural('[data-isv-tur]')).toMatch(/border-radius: var\(--radius-dugme\);/)
  })

  it('fotoğraf VARSA çizilir: yalnız fotoğraflı satırda "Gör." kutusu ve sütunu vardır (7 sütun), fotoğrafsız satırda hücre boştur, kutu köşesi --radius-kucuk', () => {
    const { iadeler, siparisler } = ornekGirdi('dolu')
    const satirlar = iadeler.map((i, n) => ({ ...iadeSatiri(i, siparisler), foto: n === 0 ? '/ornek-foto.jpg' : null }))
    const { container } = render(<IadeListesi m={(a) => T(a)} dil="tr" satirlar={satirlar} seciliId={null} onSec={() => {}} />)
    expect([...container.querySelectorAll('thead th')].map((h) => h.textContent)).toEqual(['isv.c-gor', 'isv.c-no', 'isv.c-urun', 'isv.c-tur', 'isv.c-acilis', 'isv.c-asama', 'isv.c-durum'].map(T))
    expect(container.querySelector('tbody th')?.getAttribute('colspan')).toBe('7')
    const satir = [...container.querySelectorAll('[data-isv-satir]')]
    expect(satir.map((s) => s.querySelectorAll('[data-isv-gorsel]').length)).toEqual([1, 0, 0])
    const kutu = container.querySelector('[data-isv-gorsel]') as HTMLElement
    expect(kutu.style.borderRadius).toBe('var(--radius-kucuk)')
    expect(kutu.querySelector('img')?.getAttribute('src')).toContain('ornek-foto.jpg')
    // Panelde de aynı kural: fotoğraf yoksa ikon kutusu çizilmez, varsa DS PhotoStage çizilir.
    cleanup()
    const panelYok = render(<IadeDetay m={(a) => T(a)} dil="tr" satir={satirlar[1] as (typeof satirlar)[number]} />).container
    expect(panelYok.querySelector('[data-isv-ikon]')).toBeNull()
    expect(panelYok.querySelector('[data-isv-urun-kart]')?.hasAttribute('data-isv-fotolu')).toBe(false)
    cleanup()
    const panelVar = render(<IadeDetay m={(a) => T(a)} dil="tr" satir={satirlar[0] as (typeof satirlar)[number]} />).container
    expect(panelVar.querySelector('[data-isv-ikon]')).not.toBeNull()
    expect(panelVar.querySelector('[data-isv-urun-kart]')?.hasAttribute('data-isv-fotolu')).toBe(true)
  })

  it('aşama çubuğu: altı eşit sütun (iade yalnız üç dilim), ara 2, yükseklik 4; dolu lacivert, tamam yeşil, boş inset', () => {
    expect(kural('[data-isv-adim-bar]')).toMatch(/grid-template-columns: repeat\(6, minmax\(0, 1fr\)\);\n\s*gap: var\(--bosluk-2\);\n\s*height: var\(--bosluk-4\);/)
    const { container } = ciz('dolu')
    expect(container.querySelectorAll('[data-isv-satir]')[0]?.querySelectorAll('[data-isv-adim-bar] > [data-adim]')).toHaveLength(3)
    expect(kural("[data-isv-adim-bar] > [data-adim='simdi']")).toMatch(/--primary-navy/)
    expect(kural("[data-isv-adim-bar] > [data-adim='tamam']")).toMatch(/--accent-air-green/)
  })

  it('tür rozeti: iade sarı %20, servis lacivert %14 (prototip); seçili satır lacivert %10', () => {
    expect(kural("[data-isv-tur='iade']")).toMatch(/--durum-sari\) \/ 0\.2/)
    expect(kural("[data-isv-tur='servis']")).toMatch(/--primary-navy\) \/ 0\.14/)
    expect(kural("[data-isv-satir][data-secili='true'] td")).toMatch(/--primary-navy\) \/ 0\.1\)/)
  })

  it('Talep No düğmesi masaüstünde tek satırdır (sütun içeriğe göre açılır; STS-164: gerçek tarayıcıda 1604, 1366, 1351 ölçüldü), telefonda hücresinde sarılır (aşağıdaki ortam sorgusu)', () => {
    expect(css).toMatch(/\n\[data-isv-hedef\] \{\n\s*max-width: 100%;\n\s*white-space: nowrap;\n\}/)
    const dar = css.slice(css.indexOf('@media (max-width: 560px)'))
    expect(dar).toMatch(/\[data-isv-satir\] \[data-isv-hedef\] \{\n\s*font-size: var\(--size-caption\);\n\s*white-space: nowrap;/)
  })

  it('telefonda (560 ve altı) İADE satırı İKİ KATLIDIR (STS-164): üst kat Talep No · Tür · Aşama, alt kat ürün adı tam genişlikte; ürün adı yüzde 21 sütuna sıkışmaz (kelime ortasından bölünme yok); Garanti tablosu bu düzene girmez', () => {
    const dar = css.slice(css.indexOf('@media (max-width: 560px)'))
    expect(liste).toMatch(/<table aria-label=\{m\('isv\.liste-aria'\)\} data-isv-tablo="" data-isv-iki-kat="">/)
    expect(garantiKaynak).not.toMatch(/data-isv-iki-kat/)
    expect(dar).toMatch(/\[data-isv-iki-kat\],\n\s*\[data-isv-iki-kat\] thead,\n\s*\[data-isv-iki-kat\] tbody \{\n\s*display: block;/)
    expect(dar).toMatch(/\[data-isv-iki-kat\] thead tr,\n\s*\[data-isv-iki-kat\] \[data-isv-satir\] \{\n\s*display: grid;\n\s*grid-template-columns: 38% 22% minmax\(0, 1fr\);/)
    // Ürün hücresi tüm genişliği kaplar ve ikinci kata gider; dar yüzde sütun payları (36/21/16/27) kalktı.
    expect(dar).toMatch(/\[data-isv-iki-kat\] \[data-isv-urun-hucre\] \{\n\s*grid-column: 1 \/ -1;\n\s*grid-row: 2;/)
    expect(css).not.toMatch(/col\[data-isv-/)
    expect(css).not.toMatch(/col:nth-child/)
    // Ürünü olmayan kayıtta alt kat ÇİZİLMEZ (display none; masaüstünde "–" kalır).
    expect(dar).toMatch(/\[data-isv-iki-kat\] \[data-isv-urunsuz\] \{\n\s*display: none;/)
    // Satır sınırı satırın kendisindedir (iki katın arasında çizgi yok).
    expect(dar).toMatch(/\[data-isv-iki-kat\] \[data-isv-satir\] \{\n\s*border-bottom: var\(--cizgi-ince\) solid hsl\(var\(--border-row\)\);/)
    expect(dar).toMatch(/\[data-isv-iki-kat\] td \{\n\s*border-bottom: 0;/)
    // Talep No telefonda küçük yazı jetonuyla (13 px) tek satırda kalır.
    expect(dar).toMatch(/\[data-isv-satir\] \[data-isv-hedef\] \{\n\s*font-size: var\(--size-caption\);\n\s*white-space: nowrap;/)
  })

  it('"Ürün ve Seri No" başlığı telefonda yalnız görsel olarak gizlenir (ekran okuyucuda ve tablo anlamında kalır): 1 px kırpılmış, display:none DEĞİL; kayıt başına tek odak hedefi Talep No düğmesidir', () => {
    const dar = css.slice(css.indexOf('@media (max-width: 560px)'))
    const kural1 = dar.slice(dar.indexOf('[data-isv-iki-kat] thead th[data-isv-urun-baslik] {'))
    const govde = kural1.slice(0, kural1.indexOf('}'))
    expect(govde).toMatch(/position: absolute;/)
    expect(govde).toMatch(/width: 1px;\n\s*height: 1px;/)
    expect(govde).toMatch(/clip: rect\(0 0 0 0\);/)
    expect(govde).not.toMatch(/display: none/)
    const { container } = ciz('dolu')
    const baslik = container.querySelector('thead th[data-isv-urun-baslik]')
    expect(baslik?.textContent).toBe(T('isv.c-urun'))
    expect(baslik?.getAttribute('scope')).toBe('col')
    for (const satir of container.querySelectorAll('[data-isv-satir]')) {
      expect(satir.querySelectorAll('button, a, input, select, textarea, [tabindex]')).toHaveLength(1)
      expect(satir.querySelectorAll('button[data-isv-hedef]')).toHaveLength(1)
    }
  })

  it('başlık ve hücre AYNI yatay dolguyla başlar (STS-164): başlık 6 + 6, hücre 6 + 6; ilk ve son sütun 16 (telefonda Talep No ve ürün satırı 8); grup satırı başlıkla aynı sol dolgu (masaüstü 16, telefon 8)', () => {
    expect(kural('[data-isv-tablo] thead th')).toMatch(/padding: 0 var\(--bosluk-6\);/)
    expect(kural('[data-isv-tablo] td')).toMatch(/padding: var\(--bosluk-6\);/)
    expect(kural('[data-isv-tablo] tr > :first-child')).toMatch(/padding-left: var\(--bosluk-16\);/)
    expect(kural('[data-isv-tablo] tbody[data-grup] > tr:first-child > th')).toMatch(/padding: var\(--bosluk-4\) var\(--bosluk-16\);/)
    const dar = css.slice(css.indexOf('@media (max-width: 560px)'))
    expect(dar).toMatch(/\[data-isv-tablo\] thead th,\n\s*\[data-isv-tablo\] td \{\n\s*padding-left: var\(--bosluk-4\);\n\s*padding-right: var\(--bosluk-4\);/)
    expect(dar).toMatch(/\[data-isv-iki-kat\] \[data-isv-h-no\],\n\s*\[data-isv-iki-kat\] \[data-isv-urun-hucre\] \{\n\s*padding-left: var\(--bosluk-8\);/)
    // Grup satırı telefonda sütun başlığıyla aynı 8 (önceden 16: başlıktan 8 px içerideydi).
    expect(dar).toMatch(/\[data-isv-iki-kat\] tbody\[data-grup\] > tr:first-child > th \{\n\s*display: block;\n\s*padding-left: var\(--bosluk-8\);\n\s*padding-right: var\(--bosluk-8\);/)
    // Talep No başlığı ve hücresi aynı işareti taşır (fotoğraf sütunu varken ilk sütun gizli olsa da hizalanır).
    const { container } = ciz('dolu')
    expect(container.querySelector('thead th[data-isv-h-no]')?.textContent).toBe(T('isv.c-no'))
    expect(container.querySelector('[data-isv-satir] > td[data-isv-h-no] [data-isv-hedef]')).not.toBeNull()
  })

  it('ürün adı: normal sözcük olduğu gibi çizilir, yalnız 24 karakterden uzun BOŞLUKSUZ parça data-isv-kod içine alınır; ürünü olmayan kayıtta hücre data-isv-urunsuz işaretlenir ("–" kalır)', () => {
    const { iadeler, siparisler } = ornekGirdi('dolu')
    const kod = 'KOD-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
    const ad = 'Vortice Lineo 100 Quiet Wall Mounted Axial Extractor Fan with Humidity Sensor and Timer 100 mm'
    const satirlar = [
      { ...iadeSatiri(iadeler[0] as HesapIade, siparisler), urun: ad },
      { ...iadeSatiri(iadeler[1] as HesapIade, siparisler), urun: `Mounted ${kod} Humidity` },
      iadeSatiri(iadeler[2] as HesapIade, siparisler),
    ]
    const { container } = render(<IadeListesi m={(a) => T(a)} dil="tr" satirlar={satirlar} seciliId={null} onSec={() => {}} />)
    const hucreler = [...container.querySelectorAll('[data-isv-urun-hucre]')]
    expect(hucreler.map((h) => h.textContent)).toEqual([ad, `Mounted ${kod} Humidity`, '–'])
    expect(hucreler[0]?.querySelectorAll('[data-isv-kod]')).toHaveLength(0)
    expect([...(hucreler[1]?.querySelectorAll('[data-isv-kod]') ?? [])].map((k) => k.textContent)).toEqual([kod])
    expect(hucreler.map((h) => h.hasAttribute('data-isv-urunsuz'))).toEqual([false, false, true])
    expect(UZUN_PARCA_KURALI).toBe(24)
  })

  it('"Garantisi dolacak" kutusu: başlık ile ilk satırın üst çizgisi arasında panel başlıklarındaki kadar boşluk (--bosluk-2, ham px yok); çizgi yazıya değmez (STS-164, ölçüm 1366: 2 px)', () => {
    expect(kural('[data-isv-alt-kutu] > b')).toMatch(/display: block;\n\s*padding-bottom: var\(--bosluk-2\);/)
    expect(kural('[data-isv-alt-baslik]')).toMatch(/padding-bottom: var\(--bosluk-2\);/)
    expect(kural('[data-isv-alt-satir]')).toMatch(/border-top: var\(--cizgi-ince\) solid hsl\(var\(--border-row\)\);/)
    expect(garantiKaynak).toMatch(/<section data-isv-alt-kutu="">\s*<b>/)
  })

  it('kaynak: liste ve detay bileşeninde satır içi stil (style=) yok; görünüm yalnız hesap.css [data-isv-*] kuralları', () => {
    expect(liste).not.toMatch(/style=\{/)
    expect(detay).not.toMatch(/style=\{/)
    expect(garantiKaynak).not.toMatch(/style=\{/)
  })
})

describe('liste ve panel: görünmez 44 px hedef alanı', () => {
  it('Talep No düğmesinin hedefi hücre kadardır: hücre position:relative, düğmenin ::after kutusu inset:0 (görünen satır ölçüsü değişmez; 44 komşu satırla çakışırdı, alt sınır 24 aşılır)', () => {
    expect(kural('[data-isv-hucre-hedef]')).toMatch(/position: relative;/)
    expect(kural('[data-isv-hedef]::after')).toMatch(/content: '';\n\s*position: absolute;\n\s*inset: 0;/)
    const { container } = ciz('dolu')
    expect(container.querySelectorAll('[data-isv-hucre-hedef] > [data-isv-hedef]')).toHaveLength(3)
  })

  it('dokunma ölçüsü DS bileşenlerindedir (STS-164): başlatma düğmeleri, "Servis talebi aç" ve Gönder DS Button; sekmeler DS Chip; yanıt alanı DS TextField; hesap.css bu öğelere ölçü, köşe ya da renk yazmaz', () => {
    for (const kaynak of [oku('components', 'hesap', 'iade-servis.tsx'), detay, garantiKaynak]) {
      expect(kaynak).not.toMatch(/<button\b/)
      expect(kaynak).not.toMatch(/<input\b/)
    }
    expect(oku('components', 'hesap', 'iade-servis.tsx')).toMatch(/<Button tur="cerceveli" data-isv-iade-btn=""/)
    expect(oku('components', 'hesap', 'iade-servis.tsx')).toMatch(/<Button tur="ana" data-isv-servis-btn=""/)
    expect(oku('components', 'hesap', 'iade-servis.tsx')).toMatch(/<Chip key=\{s\.kod\} role="tab"/)
    expect(detay).toMatch(/<TextField\s+etiket=\{m\('isv\.yanit-yaz'\)\}\s+etiketGizli/)
    expect(detay).toMatch(/<Button tur="sade" data-isv-yanit-btn=""/)
    expect(css).not.toMatch(/\[data-isv-(iade-btn|servis-btn|sekme|yanit-girdi)\]/)
    // Gönder kesilmez: yanıt satırı flex, alan kalan genişliği alır, düğme kendi genişliğini korur (küçülmez).
    expect(kural('[data-isv-yanit-satir]')).toMatch(/display: flex;/)
    expect(kural('[data-isv-yanit-btn]')).toMatch(/flex: none;/)
  })
})

describe('seçili talep paneli: prototip `.pt-detay-panel` yapısı', () => {
  it('panel ve iç kutular (STS-164): panel dolgu 16, ara 12, köşe --radius-kart; ürün kartı iç kutu --radius-kucuk (fotoğraflıyken 40 + 1fr, değilken tek sütun); özet kutusu 12/16; mesaj iç kutu --radius-kucuk; yanıt satırı flex', () => {
    const p = kural('[data-isv-panel]')
    expect(p).toMatch(/gap: var\(--bosluk-12\);/)
    expect(p).toMatch(/padding: var\(--bosluk-16\);\n/)
    expect(p).toMatch(/border-radius: var\(--radius-kart\);/)
    const u = kural('[data-isv-urun-kart]')
    expect(u).toMatch(/grid-template-columns: minmax\(0, 1fr\);/)
    expect(u).toMatch(/border-radius: var\(--radius-kucuk\);/)
    expect(kural("[data-isv-urun-kart][data-isv-fotolu]")).toMatch(/grid-template-columns: var\(--bosluk-40\) minmax\(0, 1fr\);/)
    expect(kural('[data-isv-ozet-kutu]')).toMatch(/padding: var\(--bosluk-12\) var\(--bosluk-16\);/)
    expect(kural('[data-isv-mesaj]')).toMatch(/padding: var\(--bosluk-8\) var\(--bosluk-12\);\n\s*border-radius: var\(--radius-kucuk\);/)
    expect(kural('[data-isv-yanit-satir]')).toMatch(/display: flex;\n\s*align-items: flex-start;\n\s*gap: var\(--bosluk-8\);/)
  })

  it('başlık ve kutu kenarlığı Teklif listem kartıyla aynı jetonlardır (STS-164): başlık --font-baslik / --size-h3 / --weight-baslik; kenar --cizgi-ince --border-hairline; yatay dolgu --bosluk-16', () => {
    const b = kural('[data-isv-baslik]')
    expect(b).toMatch(/font-family: var\(--font-baslik\);\n\s*font-size: var\(--size-h3\);\n\s*font-weight: var\(--weight-baslik\);/)
    for (const secici of ['[data-isv-ust]', '[data-isv-ozet-kutu]', '[data-isv-kutu]', '[data-isv-panel]', '[data-isv-alt-kutu]', '[data-isv-dolacak-kutu]', '[data-isv-bildirim]']) {
      expect(kural(secici), secici).toMatch(/border: var\(--cizgi-ince\) solid hsl\(var\(--border-hairline\)\);/)
      expect(kural(secici), secici).toMatch(/border-radius: var\(--radius-kart\);/)
    }
    expect(kural('[data-isv-ust]')).toMatch(/padding: var\(--bosluk-8\) var\(--bosluk-16\);/)
  })

  it('bölümler: ürün kartı, Aşama Çizelgesi, Talep Bilgileri, Yazışma sırasıyla; üç alt başlık, yanıt satırı panelin sonunda', () => {
    const { container } = ciz('dolu')
    const panel = container.querySelector('[data-isv-panel]') as HTMLElement
    expect([...panel.children].map((c) => c.tagName)).toEqual(['DIV', 'SECTION', 'SECTION', 'SECTION'])
    expect(panel.children[0]?.hasAttribute('data-isv-urun-kart')).toBe(true)
    expect([...panel.querySelectorAll('[data-isv-alt-baslik]')].map((b) => b.textContent)).toEqual([T('isv.cizelge'), T('isv.bilgi'), T('isv.yazisma')])
    const yazisma = panel.children[3] as HTMLElement
    expect([...yazisma.children].map((c) => c.getAttribute('data-isv-alt-baslik') !== null ? 'baslik' : c.getAttribute('data-isv-mesaj-liste') !== null ? 'liste' : 'satir')).toEqual(['baslik', 'liste', 'satir'])
    // Ürün kartı başlığı: ürün adı yokken "Talep · no" (prototip).
    expect(panel.querySelector('[data-isv-urun-ad]')?.textContent).toMatch(/^Talep · TL2026/)
  })

  it('prototipin "Firma" yanıtı yoktur (kaynak yok: yönetici notu müşteriye okunmaz); onarım onayı ve fotoğraflar çizilmez', () => {
    const { container } = ciz('dolu')
    expect(container.textContent).not.toContain('Talebiniz inceleniyor')
    expect(screen.queryByText(T('isv.firma'))).toBeNull()
    expect(container.querySelector('[data-isv-mesaj-liste]')?.children).toHaveLength(0)
  })

  it('"Henüz açık değil": yanıt Gönder\'i ağa çıkmaz ve başarı göstermez; iletişim yalnız "Gönderim henüz açık değil" der (sahte başarı yok)', () => {
    const ag = vi.fn()
    vi.stubGlobal('fetch', ag)
    ciz('dolu')
    const alan = screen.getByRole('textbox', { name: T('isv.yanit-yaz') })
    expect((screen.getByRole('button', { name: T('isv.gonder') }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(alan, { target: { value: 'Merhaba' } })
    fireEvent.click(screen.getByRole('button', { name: T('isv.gonder') }))
    expect(screen.getByRole('status').textContent).toBe(T('geriarama.kapali'))
    expect(ag).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})

describe('yerleşim: orta ikili ve 375 davranışı (prototip hesap-isv.css)', () => {
  it('orta ikili: 561 ve üstünde "1fr + 340" (yalnız detaylı), ara 12; 560 ve altında tek sütun, dörtlü özet ikişer sütun', () => {
    expect(kural('[data-isv-ikili]')).toMatch(/grid-template-columns: minmax\(0, 1fr\);\n\s*gap: var\(--bosluk-12\);/)
    expect(css).toMatch(/@media \(min-width: 561px\) \{\n\s*\[data-isv-ikili='detayli'\] \{\n\s*grid-template-columns: minmax\(0, 1fr\) 340px;/)
    expect(css).toMatch(/@media \(max-width: 560px\) \{\n\s*\[data-isv-ozet\] \{\n\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/)
  })

  it('yeni elle yazılmış boşluk, yazı ya da renk px\'i yok: hesap.css İade ve servis bölümünde padding/margin/gap/font-size değerleri yalnız jeton ya da 0', () => {
    const bolum = css.slice(css.indexOf('[data-isv-kalip] {')).replace(/\/\*[\s\S]*?\*\//g, '')
    for (const satir of bolum.split('\n')) {
      if (/^\s*(padding|margin|gap)[a-z-]*:/.test(satir)) expect(satir, satir).not.toMatch(/\b[1-9][\d.]*(px|rem|em)\b/)
      if (/^\s*font-size:/.test(satir)) expect(satir, satir).toMatch(/var\(--size-/)
      expect(satir, satir).not.toMatch(/#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?)\(\s*\d/)
    }
  })

  it('garanti tablosu aynı tablo kalıbını kullanır (altı sütun, Kalan sağa yaslı, "Servis talebi aç" kalıp düğmesi)', () => {
    expect(garantiKaynak).toContain('data-isv-tablo=""')
    expect(garantiKaynak).toContain('data-isv-gun=""')
    expect(garantiKaynak).toContain('data-isv-servis-btn=""')
  })
})

describe('"Garantisi dolacak" kutusu (prototip AltKutular: garantisi sürüyor ve en çok 60 gün kaldı)', () => {
  const BUGUN = '2026-12-29'
  const gun = (n: number): string => new Date(Date.parse(`${BUGUN}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
  const cihaz = (id: string, ad: string, kalan: number): GarantiSatiri => ({ id, ad, sku: `SKU-${id}`, seri: null, sevk: '2025-01-01T00:00:00Z', bitis: gun(kalan) })
  const dolacakKutu = (satirlar: GarantiSatiri[]) => {
    const { container } = render(<GarantiDolacakKutusu m={(a) => T(a)} dil="tr" satirlar={satirlar} bugun={BUGUN} />)
    return container.querySelector('[data-isv-alt-kutu]')
  }
  it('25 günlük cihaz için kutu çizilir: başlık "Garantisi dolacak", ad ve "tarih · 25 gün"', () => {
    const kutu = dolacakKutu([cihaz('1', 'Vortice Lineo 100 Quiet', 25)])
    expect(kutu).not.toBeNull()
    expect(kutu?.querySelector('b')?.textContent).toBe('Garantisi dolacak')
    expect(kutu?.textContent).toContain('Vortice Lineo 100 Quiet')
    expect(kutu?.querySelector('[data-isv-alt-ayrinti]')?.textContent).toBe('23.01.2027 · 25 gün')
  })
  it('91 günlük, 61 günlük ve süresi dolmuş (-1) cihaz için kutu çizilmez; 60 günlük çizilir; veri yoksa çizilmez', () => {
    expect(dolacakKutu([cihaz('2', 'A', 91)])).toBeNull()
    cleanup()
    expect(dolacakKutu([cihaz('3', 'B', 61)])).toBeNull()
    cleanup()
    expect(dolacakKutu([cihaz('4', 'C', -1)])).toBeNull()
    cleanup()
    expect(dolacakKutu([cihaz('5', 'D', 60)])).not.toBeNull()
    cleanup()
    expect(dolacakKutu([])).toBeNull()
  })
  it('yalnız dolacak olanlar, en yakın bitiş önce; ekranda (IadeServis) hem Hepsi hem Garantili sekmesinde görünür', () => {
    expect(garantisiDolacaklar([cihaz('6', 'Uzak', 50), cihaz('7', 'Yakın', 5), cihaz('8', 'Çok uzak', 200)], BUGUN).map((x) => x.satir.ad)).toEqual(['Yakın', 'Uzak'])
    const { container } = render(<IadeServis metin={metin} karsilama="Merhaba" dil="tr" adresler={[]} iadeler={[]} siparisler={[]} garantiler={[cihaz('9', 'Lineo', 25)]} bugun={BUGUN} />)
    expect(container.querySelector('[data-isv-alt-kutu]')).not.toBeNull()
    fireEvent.click(container.querySelectorAll('[data-isv-sekme]')[3] as HTMLElement)
    expect(container.querySelector('[data-isv-alt-kutu]')).not.toBeNull()
  })
})

describe('sayfa sonu "Garanti Süresi Dolacak (N)" kutusu (prototip :19, :50: 0..90 gün, en çok 5, kalan sağda, 60 altı kırmızı)', () => {
  const BUGUN = '2026-12-29'
  const gun = (n: number): string => new Date(Date.parse(`${BUGUN}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
  const cihaz = (id: string, ad: string, kalan: number, seri: string | null = null): GarantiSatiri => ({ id, ad, sku: `SKU-${id}`, seri, sevk: '2025-01-01T00:00:00Z', bitis: gun(kalan) })
  const ciz90 = (satirlar: GarantiSatiri[]) => render(<GarantiSuresiDolacakKutusu m={(a) => T(a)} satirlar={satirlar} bugun={BUGUN} />).container
  it('25 günlük satır var ve kırmızı; 75 günlük var ve kırmızı değil; kalan gün dolu ("N gün"), başlıkta "Kalan" ve sayı', () => {
    const c = ciz90([cihaz('1', 'Lineo', 25, 'ORNEK-SN-1'), cihaz('2', 'Punto', 75)])
    const satirlar = [...c.querySelectorAll('[data-isv-dolacak-satir]')]
    expect(satirlar.map((s) => s.textContent)).toEqual(['Lineo · ORNEK-SN-125 gün', 'Punto75 gün'])
    expect(satirlar.map((s) => s.querySelector('[data-isv-dolacak-gun]')?.getAttribute('data-garanti-kalan'))).toEqual(['az', 'tamam'])
    expect(c.querySelector('[data-isv-kutu-ust]')?.textContent).toBe('Garanti Süresi Dolacak (2)Kalan')
  })
  it('91 günlük ve süresi dolmuş cihaz yok; veri yoksa kutu hiç çizilmez; 90 günlük var, 60 günlük kırmızı değil (k < 60)', () => {
    expect(ciz90([cihaz('3', 'A', 91)]).querySelector('[data-isv-dolacak-kutu]')).toBeNull()
    cleanup()
    expect(ciz90([cihaz('4', 'B', -1)]).querySelector('[data-isv-dolacak-kutu]')).toBeNull()
    cleanup()
    expect(ciz90([]).querySelector('[data-isv-dolacak-kutu]')).toBeNull()
    cleanup()
    const c = ciz90([cihaz('5', 'C', 90), cihaz('6', 'D', 60), cihaz('7', 'E', 59)])
    expect([...c.querySelectorAll('[data-isv-dolacak-gun]')].map((g) => [g.textContent, g.getAttribute('data-garanti-kalan')])).toEqual([['59 gün', 'az'], ['60 gün', 'tamam'], ['90 gün', 'tamam']])
  })
  it('en çok 5 satır (6. kesilir), en yakın bitiş önce; başlıktaki sayı 5', () => {
    const c = ciz90([cihaz('a', 'S6', 60), cihaz('b', 'S1', 10), cihaz('c', 'S4', 40), cihaz('d', 'S2', 20), cihaz('e', 'S5', 50), cihaz('f', 'S3', 30)])
    expect([...c.querySelectorAll('[data-isv-dolacak-satir] > span')].map((s) => s.textContent)).toEqual(['S1', 'S2', 'S3', 'S4', 'S5'])
    expect(c.querySelector('[data-isv-kutu-ust] span')?.textContent).toBe('Garanti Süresi Dolacak (5)')
    expect(garantiSuresiDolacaklar([cihaz('x', 'X', 5)], BUGUN)).toHaveLength(1)
  })
  it('kalan gün ("25 gün") satıra sarılmaz: nowrap ve küçülmez (ölçüm 3103: dar sütunda "25 / gün" iki satıra bölünüyordu)', () => {
    expect(kural('[data-isv-dolacak-gun]')).toMatch(/flex: none;\n\s*white-space: nowrap;/)
  })
  it('F1: kaydırma kutusu konumlama bağlamıdır (position: relative); aksi hâlde absolute "gizli" başlık dışarıda kalıp sayfayı yatay taşırır', () => {
    expect(css).toMatch(/\[data-isv-kaydir\] \{\n\s*position: relative;\n\}/)
    expect(kural('[data-isv-gizli]')).toMatch(/position: absolute;/)
    const { container } = render(<IadeServis metin={metin} karsilama="Merhaba" dil="tr" adresler={[]} iadeler={[]} siparisler={[]} garantiler={[cihaz('9', 'Lineo', 25)]} bugun={BUGUN} />)
    fireEvent.click(container.querySelectorAll('[data-isv-sekme]')[3] as HTMLElement)
    const kaydir = container.querySelector('[data-isv-kaydir]') as HTMLElement
    expect(kaydir.querySelector('[data-isv-gizli]')).not.toBeNull()
  })
  it('F2: "Garantisi dolacak" kutusu 12 alt boşlukla çizilir (prototip margin-bottom 12 + kalıp ara 12 = 24); kutu yoksa eleman da yok', () => {
    expect(kural('[data-isv-alt-kutular]')).toMatch(/margin-bottom: var\(--bosluk-12\);/)
    const { container } = render(<IadeServis metin={metin} karsilama="Merhaba" dil="tr" adresler={[]} iadeler={[]} siparisler={[]} garantiler={[cihaz('9', 'Uzak', 200)]} bugun={BUGUN} />)
    expect(container.querySelector('[data-isv-alt-kutular]')).toBeNull()
  })
  it('ekranda (IadeServis) sayfa sonunda çizilir', () => {
    const { container } = render(<IadeServis metin={metin} karsilama="Merhaba" dil="tr" adresler={[]} iadeler={[]} siparisler={[]} garantiler={[cihaz('9', 'Lineo', 25)]} bugun={BUGUN} />)
    expect(container.querySelector('[data-isv-dolacak-kutu]')).not.toBeNull()
  })
})

describe('Talep bilgileri: Neden alanı ham kod göstermez', () => {
  const nedenYaz = (reason: string): string => {
    const iade: HesapIade = { id: 'x-1', order_id: 'o-1', reason, description: null, status: 'requested', created_at: '2026-12-10T09:00:00Z' }
    const { container } = render(<IadeDetay m={(a) => T(a)} dil="tr" satir={iadeSatiri(iade, [])} />)
    const dt = [...container.querySelectorAll('dt')].find((d) => d.textContent === T('isv.b-neden'))
    return dt?.nextElementSibling?.textContent ?? ''
  }
  it('bilinen kod sözlük etiketine, serbest Türkçe metin olduğu gibi, makine koduna benzeyen bilinmeyen sözcük genel "Diğer"e çevrilir', () => {
    expect(nedenYaz('hasarli')).toBe(T('isv.n-hasarli'))
    expect(nedenYaz('Yanlış ürün/eksik parça')).toBe('Yanlış ürün/eksik parça')
    for (const kod of ['damaged', 'wrong_item', 'defective', 'other', 'not_as_described']) expect(nedenYaz(kod)).toBe(T('isv.n-diger'))
    for (const metinSerbest of ['bozuk', 'yanlis']) expect(nedenYaz(metinSerbest)).toBe(metinSerbest)
    expect(nedenYaz('yanlis-urun')).toBe(T('isv.n-yanlis'))
  })
  it('örnek veri (dolu) yalnız gerçek neden kodlarını taşır', () => {
    expect(ornekGirdi('dolu').iadeler.map((i) => i.reason).sort()).toEqual(['diger', 'hasarli', 'yanlis-urun'])
  })
})

describe('jeton tanımı bekçisi (STS-164)', () => {
  it('hesap.css içinde kullanılan her var(--ad) Hesabım kapsamında TANIMLIDIR: kendi dosyasında ya da :root/html/body kapsamlı jeton dosyalarında (yalnız [data-kalip] gibi dar kapsamda tanımlı jeton hesapta boştur; --durum-sari bu yüzden rozet zeminini saydam bırakmıştı)', () => {
    const yorumsuz = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '')
    const tanimlar = new Map<string, string[]>()
    const topla = (dizin: string[]) => {
      const kok = path.join(process.cwd(), ...dizin)
      for (const ad of readdirSync(kok, { withFileTypes: true })) {
        const yol = path.join(kok, ad.name)
        if (ad.isDirectory()) topla([...dizin, ad.name])
        else if (ad.name.endsWith('.css')) {
          const metin = yorumsuz(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))
          for (const blok of metin.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
            for (const d of (blok[2] ?? '').matchAll(/(--[a-z0-9-]+)\s*:/g)) {
              const ad2 = d[1] ?? ''
              tanimlar.set(ad2, [...(tanimlar.get(ad2) ?? []), (blok[1] ?? '').trim()])
            }
          }
        }
      }
    }
    topla(['styles'])
    topla(['app'])
    const kapsamli = (v: string) => (tanimlar.get(v) ?? []).some((secici) => /(^|,)\s*(:root|html|body)\b/.test(secici) || secici.includes('[data-isv-kalip]'))
    const kullanilan = new Set([...yorumsuz(css).matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1] ?? ''))
    expect(kullanilan.size).toBeGreaterThan(30)
    expect([...kullanilan].filter((v) => !kapsamli(v))).toEqual([])
    // Rozet zemini bu jetona bağlıdır ve değeri prototipinki.
    expect(kural('[data-isv-kalip]')).toMatch(/--durum-sari: 37 65% 47%;/)
  })
})

describe('köşe bekçisi (STS-164): hesap.css yalnız --radius-* jetonuyla köşe verir', () => {
  /**
   * Köşe değeri yalnız `var(--radius-…)` ya da bunların boşlukla dizisi olabilir. `border-radius` ve köşe uzun biçimleri (`border-top-left-radius` …) taranır;
   * YORUMLAR sıyrılır (açıklamada "3px" geçebilir, bildirim sayılmaz). İstisna YOKTUR: daire için 50% yerine `var(--radius-dugme)` (999px, kare kutuda daire) kullanılır.
   * Gerekçeli istisna gerekirse buraya satır olarak eklenir ve nedeni yazılır.
   */
  const ISTISNALAR: readonly string[] = []
  const bildirimler = (kaynak: string): { secici: string; ozellik: string; deger: string }[] => {
    const yorumsuz = kaynak.replace(/\/\*[\s\S]*?\*\//g, '')
    const sonuc: { secici: string; ozellik: string; deger: string }[] = []
    for (const blok of yorumsuz.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const secici = (blok[1] ?? '').trim()
      for (const bildirim of (blok[2] ?? '').split(';')) {
        const eslesme = /^\s*(border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius)\s*:\s*([\s\S]+?)\s*$/.exec(bildirim)
        if (eslesme !== null) sonuc.push({ secici, ozellik: eslesme[1] ?? '', deger: (eslesme[2] ?? '').trim() })
      }
    }
    return sonuc
  }
  const JETON_DIZISI = /^var\(--radius-[a-z-]+\)(?: var\(--radius-[a-z-]+\))*$/

  it('hesap.css içindeki her köşe bildirimi var(--radius-…) jetonudur (px, %, bosluk jetonu ya da sayı yok); bekçi boş taramaz', () => {
    const hepsi = bildirimler(css)
    expect(hepsi.length).toBeGreaterThanOrEqual(12)
    const kotu = hepsi.filter((b) => !ISTISNALAR.includes(`${b.secici} | ${b.ozellik}: ${b.deger}`) && !JETON_DIZISI.test(b.deger))
    expect(kotu.map((b) => `${b.secici} { ${b.ozellik}: ${b.deger} }`)).toEqual([])
  })

  it('kutu, özet sayı, tablo kabı, panel ve ürün kartı kutuları --radius-kart; giriş alanı ve fotoğraf kutusu --radius-kucuk (DS bileşenleri)', () => {
    const koseSeciciye = new Map(bildirimler(css).map((b) => [b.secici, b.deger]))
    for (const secici of ['[data-isv-ust]', '[data-isv-ozet-kutu]', '[data-isv-kutu]', '[data-isv-panel]', '[data-isv-alt-kutu]', '[data-isv-dolacak-kutu]', '[data-isv-bildirim]']) {
      expect(koseSeciciye.get(secici), secici).toBe('var(--radius-kart)')
    }
    for (const secici of ['[data-isv-urun-kart]', '[data-isv-mesaj]']) expect(koseSeciciye.get(secici), secici).toBe('var(--radius-kucuk)')
    // Fotoğraf kutusu DS PhotoStage'dir ve köşeyi bileşene verilen jetondan alır; hesap.css'te elle köşe yoktur.
    expect(liste).toMatch(/kose="var\(--radius-kucuk\)"/)
    expect(detay).toMatch(/kose="var\(--radius-kucuk\)"/)
  })

  it('bekçinin kendisi: 3px, 5px, 50%, bosluk jetonu, çıplak 0 ve eksik jeton kırmızı olur (sabotaj örnekleri)', () => {
    for (const kotuDeger of ['3px', '5px', '50%', 'var(--bosluk-6)', '0', 'inherit', 'var(--radius-kart) 3px']) {
      const [bildirim] = bildirimler(`[x] { border-radius: ${kotuDeger}; }`)
      expect(bildirim, kotuDeger).toBeDefined()
      expect(JETON_DIZISI.test(bildirim?.deger ?? ''), kotuDeger).toBe(false)
    }
    expect(bildirimler('[x] { border-top-left-radius: 4px; }')).toHaveLength(1)
    expect(bildirimler('/* border-radius: 3px; */ [x] { color: red; }')).toHaveLength(0)
    for (const iyi of ['var(--radius-kart)', 'var(--radius-kucuk) var(--radius-kucuk)']) expect(JETON_DIZISI.test(iyi)).toBe(true)
  })
})
