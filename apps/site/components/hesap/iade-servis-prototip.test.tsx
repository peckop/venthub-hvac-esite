import { readFileSync } from 'node:fs'
import path from 'node:path'

import { cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { HesapIade } from '@/lib/hesap/iade'
import { OLCUM_HESAPLARI, olcumGarantiSatirlari } from '@/lib/hesap-olcum/ornek-veri'

import { hesapMetniDilden } from './dilden-metin'
import { GarantiDolacakKutusu, GarantiSuresiDolacakKutusu, garantiSuresiDolacaklar, garantisiDolacaklar, type GarantiSatiri } from './garanti-tablosu'
import { IadeServis } from './iade-servis'
import { IadeDetay } from './iade-servis-detay'
import { iadeSatiri } from './iade-servis-ortak'
import type { IadeSiparisi } from './iade-servis-ortak'

/**
 * Hesabım "İade ve servis" prototipten yeniden kurulum (STS-157). Beklenen değerler prototipten (HesapIadeServis.dc.html + hesap-isv.css, `.vh-kalip.pt-isv`) ve
 * prototip ölçümünden (1366/1604: satır 30,4, sütunlar eşit 90,6/114,7, panel dolgu 6/7, ara 6, ürün kartı 38 kutu, yanıt 284 + 52) elle yazılmıştır. Stil kaynak
 * olarak okunur (jsdom yerleşim hesaplamaz); jeton olmayan prototip değerleri (3/5/7 px) `GEÇİCİ` yorumuyla en yakın jetondadır.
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

describe('liste: prototip `.pt-talep-tablo` yapısı', () => {
  it('tablo sabit yerleşimli, eşit sütunlu (prototip 90,6 px × 7): table-layout fixed, border-collapse collapse, genişlik 100%', () => {
    const k = kural('[data-isv-tablo]')
    expect(k).toMatch(/width: 100%;/)
    expect(k).toMatch(/border-collapse: collapse;/)
    expect(k).toMatch(/table-layout: fixed;/)
  })

  it('yedi sütun sırayla, "Gör." başlığı sağa yaslı; 560 ve altında Gör., Açılış, Durum gizlenir (OPS kararı: prototipin 375 bindirmesi KOPYALANMAZ), Talep No, Ürün, Tür, Aşama kalır', () => {
    const { container } = ciz('dolu')
    const basliklar = [...container.querySelectorAll('thead th')]
    expect(basliklar.map((h) => h.textContent)).toEqual(['isv.c-gor', 'isv.c-no', 'isv.c-urun', 'isv.c-tur', 'isv.c-acilis', 'isv.c-asama', 'isv.c-durum'].map(T))
    expect(basliklar[0]?.hasAttribute('data-isv-sag')).toBe(true)
    expect(basliklar.map((h) => h.hasAttribute('data-isv-dar'))).toEqual([true, false, false, false, true, false, true])
    const satir = container.querySelector('[data-isv-satir]') as HTMLElement
    expect([...satir.querySelectorAll('td')].map((h) => h.hasAttribute('data-isv-dar'))).toEqual([true, false, false, false, true, false, true])
    expect([...container.querySelectorAll('colgroup > col')].map((c) => c.hasAttribute('data-isv-dar'))).toEqual([true, false, false, false, true, false, true])
    expect(css).toMatch(/\[data-isv-tablo\] col\[data-isv-dar\] \{\n\s*visibility: collapse;/)
    expect(css).toMatch(/\[data-isv-tablo\] col:nth-child\(3\) \{\n\s*width: 20%;/)
    // Dar ekranda Aşama adı kısaltılmaz, yalnız boşlukta sarılır (kelime ortasından bölünmez); Garanti tablosu kendi kaydırma kutusunda çizilir (ölçüm 3103, 375).
    expect(css).toMatch(/\[data-isv-tablo\] \[data-isv-adim-ad\] \{\n\s*white-space: normal;\n\s*overflow-wrap: normal;\n\s*word-break: normal;/)
    expect(css).toMatch(/\[data-isv-kaydir\] \{\n\s*overflow-x: auto;/)
    expect(css).toMatch(/\[data-isv-gun\]\[data-garanti-kalan='az'\] \{\n\s*color: hsl\(var\(--durum-kirmizi\)\);/)
    expect(css).toMatch(/\[data-isv-kalip\] \{[^}]*--durum-kirmizi: 358 63% 38%;/)
    const dar = css.slice(css.indexOf('@media (max-width: 560px)'))
    expect(dar.slice(0, dar.indexOf('\n}\n\n') + 3)).toMatch(/\[data-isv-tablo\] \[data-isv-dar\] \{\n\s*display: none;/)
  })

  it('satır ölçüleri: hücre dolgusu 4 yatay (jeton), dikey 3 → GEÇİCİ en yakın jeton (2); başlık 20 yüksek; grup başlığı 15/700 değil caption/700 lacivert', () => {
    expect(kural('[data-isv-tablo] thead th')).toMatch(/height: var\(--bosluk-20\);\n\s*padding: 0 var\(--bosluk-4\);/)
    expect(kural('[data-isv-tablo] td')).toMatch(/padding: var\(--bosluk-2\) var\(--bosluk-4\);\n/)
    expect(css).toMatch(/\[data-isv-satir\] > td,\n\[data-isv-kaydir\] tbody td \{\n\s*padding-bottom: var\(--bosluk-4\);/)
    expect(kural('[data-isv-tablo] tbody[data-grup] > tr:first-child > th')).toMatch(/font-size: var\(--size-caption\);\n\s*font-weight: 700;\n\s*color: hsl\(var\(--primary-navy\)\);/)
  })

  it('sütun hücreleri prototipteki gibi: Gör. kutusu 20x20 aria-hidden, Talep No düğme, Ürün <strong>, Tür rozeti iade, Aşama çubuğu + "n/3 ad"', () => {
    const { container } = ciz('dolu')
    const satir = container.querySelector('[data-isv-satir]') as HTMLElement
    const hucreler = [...satir.querySelectorAll('td')]
    expect(hucreler).toHaveLength(7)
    expect(hucreler[0]?.querySelector('[data-isv-gorsel][aria-hidden="true"]')).not.toBeNull()
    expect(hucreler[1]?.querySelector('button[data-isv-hedef]')).not.toBeNull()
    expect(hucreler[2]?.querySelector('strong')).not.toBeNull()
    expect(hucreler[3]?.querySelector('[data-isv-tur="iade"]')?.textContent).toBe(T('isv.t-iade'))
    expect(hucreler[5]?.querySelector('[data-isv-adim-bar]')).not.toBeNull()
    expect(hucreler[5]?.querySelector('[data-isv-adim-ad]')?.textContent).toBe('2/3 İnceleniyor')
    const gorsel = kural('[data-isv-gorsel]')
    expect(gorsel).toMatch(/width: var\(--bosluk-20\);\n\s*height: var\(--bosluk-20\);/)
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

  it('Talep No düğmesi her genişlikte hücresinde sarılır (STS-160): uzun gerçek numara komşu sütuna bitişmez, kısa numara aynı kalır', () => {
    expect(css).toMatch(/\n\[data-isv-hedef\] \{\n\s*max-width: 100%;\n\s*white-space: normal;\n\s*overflow-wrap: anywhere;\n\}/)
  })

  it('Talep No sütunu numaraya yetecek alt genişlikle ayrılır (STS-160 ikinci tur): masaüstünde 96 + 36 = 132 px, 375\'te yüzde 34; kalan sütunlar payı eşit paylaşır', () => {
    const liste = oku('components', 'hesap', 'iade-servis-liste.tsx')
    // İkinci sütun (Talep No) işaretlidir, öteki çalışan sütunlar işaretsiz kalır: sabit yerleşimde kalan genişlik eşit dağılır.
    expect(liste).toMatch(/<colgroup>\s*<col data-isv-dar="" \/>\s*<col data-isv-no="" \/>\s*<col \/>\s*<col \/>\s*<col data-isv-dar="" \/>\s*<col \/>\s*<col data-isv-dar="" \/>\s*<\/colgroup>/)
    expect(css).toMatch(/\[data-isv-tablo\] col\[data-isv-no\] \{\n\s*width: calc\(var\(--bosluk-96\) \+ var\(--bosluk-36\)\);\n\}/)
    expect(css).toMatch(/\[data-isv-tablo\] col\[data-isv-no\] \{\n\s*width: 34%;\n\s*\}\n\n\s*\[data-isv-tablo\] col:nth-child\(3\) \{\n\s*width: 20%;\n\s*\}\n\n\s*\[data-isv-tablo\] col:nth-child\(4\) \{\n\s*width: 18%;\n\s*\}\n\n\s*\[data-isv-tablo\] col:nth-child\(6\) \{\n\s*width: 28%;/)
    // Telefonda görünen dört sütun: Talep No 34 + Ürün 20 + Tür 18 + Aşama 28 = 100.
    expect(34 + 20 + 18 + 28).toBe(100)
    // Talep No telefonda küçük yazı jetonuyla (13 px) çizilir.
    expect(css).toMatch(/\[data-isv-satir\] \[data-isv-hedef\] \{\n\s*font-size: var\(--size-caption\);/)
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

  it('görünen 44 px: başlatma düğmeleri, sekmeler, yanıt alanı ve Gönder (prototipte satır içi min-height:44px)', () => {
    expect(kural('[data-isv-iade-btn],\n[data-isv-servis-btn]')).toMatch(/min-height: 44px;/)
    expect(kural('[data-isv-sekme]')).toMatch(/min-height: 44px;/)
    expect(kural('[data-isv-yanit-girdi]')).toMatch(/min-height: 44px;/)
    expect(kural('[data-isv-yanit-btn]')).toMatch(/min-height: 44px;/)
  })
})

describe('seçili talep paneli: prototip `.pt-detay-panel` yapısı', () => {
  it('panel ve iç kutular: dolgu 6, ara 6 (jeton), köşe 6; ürün kartı 38 + 1fr, köşe 4; kutu 38 içerik kutusu; yanıt satırı 1fr + 52, ara 4', () => {
    const p = kural('[data-isv-panel]')
    expect(p).toMatch(/gap: var\(--bosluk-6\);/)
    expect(p).toMatch(/padding: var\(--bosluk-6\) var\(--bosluk-6\);\n/)
    expect(p).toMatch(/border-radius: var\(--bosluk-6\);/)
    const u = kural('[data-isv-urun-kart]')
    expect(u).toMatch(/grid-template-columns: var\(--bosluk-40\) minmax\(0, 1fr\);/)
    expect(u).toMatch(/border-radius: var\(--bosluk-4\);/)
    expect(kural('[data-isv-ikon]')).toMatch(/box-sizing: border-box;\n\s*width: var\(--bosluk-40\); \/\* prototip 38 px[^\n]*\n\s*height: var\(--bosluk-40\);/)
    expect(u).toMatch(/padding: var\(--bosluk-4\) var\(--bosluk-6\) var\(--bosluk-6\);/)
    expect(kural('[data-isv-ozet-kutu]')).toMatch(/padding: var\(--bosluk-4\) var\(--bosluk-8\) var\(--bosluk-6\);/)
    expect(css).toMatch(/\[data-isv-servis-btn\] \{\n\s*padding: 0 var\(--bosluk-12\) 0 var\(--bosluk-10\);/)
    expect(kural('[data-isv-mesaj]')).toMatch(/padding: var\(--bosluk-2\) var\(--bosluk-4\) var\(--bosluk-4\);/)
    expect(kural('[data-isv-yanit-satir]')).toMatch(/grid-template-columns: minmax\(0, 1fr\) var\(--bosluk-52\);\n\s*gap: var\(--bosluk-4\);/)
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
  it('orta ikili: 561 ve üstünde "1fr + 340" (yalnız detaylı), ara GEÇİCİ 6; 560 ve altında tek sütun, dörtlü özet ikişer sütun', () => {
    expect(kural('[data-isv-ikili]')).toMatch(/grid-template-columns: minmax\(0, 1fr\);\n\s*gap: var\(--bosluk-6\);/)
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
