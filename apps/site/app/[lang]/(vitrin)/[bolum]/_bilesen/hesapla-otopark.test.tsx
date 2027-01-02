import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OlcuBaglam, ToastBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import { sozluk } from '@/i18n'
import type { AnaFanKarti } from '@/lib/hesaplayici/otopark-ana-fan'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { listeDeposu } from '@/lib/teklif/liste-deposu'
import { haMetinSuz } from './hesapla-ortak'
import { OtoparkGovdesi, type OtoparkGovdesiProps } from './hesapla-otopark-govdesi'

/**
 * TSR-332 ekran sınavı (şartname HS3-226, HS3-229…HS3-235). Metin gerçek sözlükten, jet fan verisi gerçek kaynaktan; ana egzoz listesi ve ürün adları sahtedir.
 * jsdom ölçü vermez: çizim masaüstü varsayılanıyla (844 × 560), telefon bağlamında 343 × 580 kurulur (plan 90° döner). Beklenen sayılar şartnamenin altın değerleridir.
 */
const JET = 'VRT-45653'
const ANA: readonly AnaFanKarti[] = [
  { sku: 'EGZ-1120', debi: 104010, basinc: 1100, ikiDevir: false, kisa: false, dusukDebi: null, ad: 'Vortice Egzoz 1120', href: '/tr/urunler/egz-1120' },
  { sku: 'EGZ-1250', debi: 141010, basinc: 1282, ikiDevir: false, kisa: false, dusukDebi: null, ad: 'Vortice Egzoz 1250', href: '/tr/urunler/egz-1250' },
]
const props = (dil: 'tr' | 'en' = 'tr', o: Partial<OtoparkGovdesiProps> = {}): OtoparkGovdesiProps => ({
  dil: dil === 'en' ? 'EN' : 'TR', metin: haMetinSuz(sozluk(dil), dil), serit: { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' },
  anasayfaHref: '/tr', girisHref: '/giris', jetHref: '/jet', listeHref: '/liste', teklifHref: '/teklif',
  veri: { jet: { ...HESAP_VERISI.jet, model: (HESAP_VERISI.jet?.model ?? []).filter((m) => m.ters !== true) } }, urunler: { [JET]: { ad: 'Vortice Jet Deneme', href: '/tr/urunler/jet' } }, anaFanlar: ANA, ...o,
})
const goster = vi.fn()
function kur(o: { dil?: 'tr' | 'en'; mob?: boolean; ek?: Partial<OtoparkGovdesiProps>; kabuk?: Partial<KabukListesi> } = {}) {
  const sar = ({ children }: { children: ReactNode }) => (
    <OlcuBaglam.Provider value={o.mob ?? false}>
      <KabukListeBaglam.Provider value={(o.kabuk ?? null) as KabukListesi | null}><ToastBaglam.Provider value={{ goster }}>{children}</ToastBaglam.Provider></KabukListeBaglam.Provider>
    </OlcuBaglam.Provider>
  )
  return render(<OtoparkGovdesi {...props(o.dil, o.ek)} />, { wrapper: sar })
}
const kutu = (ad: string | RegExp) => screen.getByRole<HTMLInputElement>('textbox', { name: ad })
const yaz = (ad: string | RegExp, deger: string) => fireEvent.change(kutu(ad), { target: { value: deger } })
const dugme = (ad: string) => screen.getByRole<HTMLButtonElement>('button', { name: ad })
const olcu = (ad: string) => document.querySelector(`[data-olcu="${ad}"]`)?.textContent ?? ''
const fanlar = () => [...document.querySelectorAll<SVGGElement>('[id^="ot-fan-"]')]
const fanAdi = (i: number) => fanlar()[i]?.getAttribute('aria-label') ?? ''
const tus = (el: Element | null | undefined, key: string, shiftKey = false) => { if (!el) throw new Error('öğe yok'); fireEvent.keyDown(el, { key, shiftKey }) }
const EKLE = 'Teklif listesine ekle'

beforeEach(() => { window.localStorage.clear(); window.history.replaceState(null, '', '/'); goster.mockClear() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('başlangıç ekranı (HS3-104…HS3-107, HS3-172…HS3-175)', () => {
  it('ilk HTML katı, sonucu ve planı taşır; tek h1, eksik metin ve NaN yok', () => {
    for (const dil of ['tr', 'en'] as const) {
      const html = renderToStaticMarkup(<OtoparkGovdesi {...props(dil)} />)
      expect(html).not.toMatch(/⟦|NaN|Infinity|undefined/)
      expect(html.match(/<h1/g)).toHaveLength(1)
      expect(html).toContain(dil === 'tr' ? '51.840' : '51,840')
      expect(html.match(/id="ot-fan-/g)).toHaveLength(6)
    }
  })
  it('ana egzoz: iki devirli modelin düşük devir debisi katalogda yoksa iki devirden hiç söz edilmez; veri gelince neden yazılır (HS3-243)', () => {
    const iki = (dusukDebi: number | null): AnaFanKarti => ({ sku: 'EGZ-1250-D', debi: 141010, basinc: 1282, ikiDevir: true, kisa: false, dusukDebi, ad: 'Vortice Egzoz 1250 D' })
    for (const [dil, devir] of [['tr', /devir/i], ['en', /speed model|low speed|low-speed/i]] as const) {
      const ilk = kur({ dil, ek: { anaFanlar: [...ANA, iki(null)] } })
      expect(olcu('ana')).toContain('EGZ-1250')
      expect(olcu('ana')).not.toContain('EGZ-1250-D')
      expect(document.body.textContent).not.toMatch(devir)
      ilk.unmount()
      const dolu = kur({ dil, ek: { anaFanlar: [...ANA, iki(60000)] } })
      expect(olcu('ana')).toContain('EGZ-1250-D')
      expect(olcu('ana')).toMatch(devir)
      dolu.unmount()
    }
  })
  it('72 × 40 × 3: 6 fan, %100, ana egzoz 1250; yol satırı ve DOM sırası', () => {
    kur()
    expect(olcu('adet')).toBe('6')
    expect(olcu('kapsama')).toBe('%100')
    expect(olcu('ana')).toContain('Egzoz 1250 · EGZ-1250')
    expect(document.body.textContent).toContain('Fan, yangın debisine %50 pay eklenerek seçilir: 129.600')
    expect(screen.getByRole('link', { name: 'Hesapla' }).getAttribute('href')).toBe('/giris')
    expect(screen.getByRole('link', { name: 'Bütün hesaplar' }).getAttribute('href')).toBe('/giris')
    const sira = ['.ha-ot-girdi', '.ha-ot-sahne', '.ha-ot-sonuc', '.ha-ot-modeller', '.ha-ot-detay'].map((s) => document.querySelector(s))
    for (let i = 1; i < sira.length; i++) expect((sira[i - 1] as Element).compareDocumentPosition(sira[i] as Element) & Node.DOCUMENT_POSITION_FOLLOWING, String(i)).toBeTruthy()
  })
  it('sayfada tek dolu ana düğme, fiyat ve para simgesi yok (HS3-184, HS3-185)', () => {
    kur()
    expect(screen.getAllByRole('button', { name: EKLE })).toHaveLength(1)
    expect(document.body.textContent).not.toMatch(/₺|€|\$|\bTL\b|KDV|fiyat/i)
  })
  it('ana egzoz listesi boşsa sayfa çalışır: "Model teklifte belirlenir." (HS3-196)', () => {
    kur({ ek: { anaFanlar: [] } })
    expect(document.body.textContent).toContain('Model teklifte belirlenir.')
    expect(document.body.textContent).toContain('Ana egzoz fanı teklifte belirlenir; talebinize yazın.')
    expect(olcu('adet')).toBe('6')
  })
})

describe('girdiler (HS3-120, HS3-121, HS3-229, HS3-247)', () => {
  it.each([['', 'En az 15 m'], ['0', 'En az 15 m'], ['-3', 'En az 15 m'], ['abc', 'En az 15 m'], ['151', 'En çok 150 m']])('uzunluk "%s": uyarı kutunun altında, sonuç "–", ekleme kapalı; düzelince döner', (deger, uyari) => {
    kur()
    yaz(/^Uzunluk/, deger)
    const k = kutu(/^Uzunluk/)
    expect(k.getAttribute('aria-invalid')).toBe('true')
    expect((k.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ').replace(/\u00A0/g, ' ')).toContain(uyari)
    for (const a of ['adet', 'kapsama', 'yonetmelik']) expect(olcu(a), a).toBe('–')
    expect(document.querySelector('.ha-ot-sonuc .ha-buyuk')?.textContent).not.toContain('51.840')
    expect(olcu('ana')).toBe('')
    expect(dugme(EKLE).disabled).toBe(true)
    expect(document.querySelector('.ha-ot-duzelt')?.textContent).toBe('Ölçüyü düzeltin')
    expect(fanlar()).toHaveLength(6)
    expect(screen.queryByRole('link', { name: 'Daha büyük alan için Jet fan aracını kullanın' }) !== null).toBe(deger === '151')
    yaz(/^Uzunluk/, '72')
    expect(olcu('adet')).toBe('6')
    expect(dugme(EKLE).disabled).toBe(false)
  })
  it('hatalı yazım elle yerleşimi silmez; ölçü gerçekten değişince iletiyle silinir ve "geri" döndürür (HS3-169)', () => {
    kur()
    tus(fanlar()[0], 'ArrowRight')
    const once = fanAdi(0)
    yaz(/^Uzunluk/, '')
    yaz(/^Uzunluk/, '72')
    expect(fanAdi(0)).toBe(once)
    yaz(/^Uzunluk/, '60')
    expect(document.body.textContent).toContain('Ölçü değişti, fanlar yeniden dizildi.')
    fireEvent.click(dugme('Eski yerleşime dön'))
    expect(fanAdi(0)).toBe(once)
    expect(kutu(/^Uzunluk/).value).toBe('72')
  })
  it('L şekli: 33.624 m³/saat, 6 fan; kol kutuları açılır', () => {
    kur()
    fireEvent.click(dugme('L şekli'))
    expect(document.querySelector('.ha-buyuk')?.textContent).toContain('33.624')
    expect(olcu('adet')).toBe('6')
    expect(kutu(/^Yatay kolun eni/).value).toBe('18')
  })
  it('adres: sınır dışı değer kutuya yazılır, tanınmayan yok sayılır, detay geri yazılır (HS3-206)', () => {
    window.history.replaceState(null, '', '/?w=900&rampa=xx&kip=yangin&detay=1')
    kur()
    expect(kutu(/^Uzunluk/).value).toBe('900')
    expect(olcu('adet')).toBe('–')
    expect(screen.getByRole('tab', { name: 'Yangın' }).getAttribute('aria-selected')).toBe('true')
    expect(document.querySelector('.ha-ot-detay-ic')).not.toBeNull()
    fireEvent.click(dugme('Kapat'))
    expect(window.location.search).not.toContain('detay')
  })
  it('EN: ondalık nokta, TR: virgül (HS3-235)', () => {
    window.history.replaceState(null, '', '/?h=3.5')
    kur({ dil: 'en' })
    expect(kutu(/^Ceiling height/).value).toBe('3.5')
    cleanup()
    kur()
    expect(kutu(/^Tavan yüksekliği/).value).toBe('3,5')
  })
})

describe('kip (HS3-148, HS3-149, HS3-230, HS3-248)', () => {
  it('Günlük ↔ Yangın: fan yeri ve sayısı, ana fan ve pay debisi aynı; sol/sağ ok çalışır; gizli not odak almaz', () => {
    kur()
    const once = fanlar().map((_, i) => fanAdi(i)), ana = olcu('ana')
    tus(screen.getByRole('tab', { name: 'Günlük kullanım' }), 'ArrowRight')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Yangın' }))
    expect(fanlar().map((_, i) => fanAdi(i))).toEqual(once)
    expect(olcu('ana')).toBe(ana)
    expect(document.body.textContent).toContain('129.600')
    tus(screen.getByRole('tab', { name: 'Yangın' }), 'ArrowLeft')
    for (const g of document.querySelectorAll('[data-gizli]')) {
      expect(g.getAttribute('aria-hidden')).toBe('true')
      for (const a of g.querySelectorAll('a')) expect(a.tabIndex).toBe(-1)
    }
  })
})

describe('klavye (HS3-163…HS3-168, HS3-171, HS3-231)', () => {
  const soldan = (i: number) => Number(/soldan (\d+)/.exec(fanAdi(i))?.[1]), usten = (i: number) => Number(/üstten (\d+)/.exec(fanAdi(i))?.[1])
  it('odak seçer; ok 1 m, Shift + ok 5 m; R döndürür; Esc bırakır', () => {
    kur()
    const x = soldan(0), y = usten(0)
    act(() => fanlar()[0]?.focus())
    expect(fanlar()[0]?.getAttribute('aria-pressed')).toBe('true')
    tus(fanlar()[0], 'ArrowRight')
    expect([soldan(0), usten(0)]).toEqual([x + 1, y])
    tus(fanlar()[0], 'ArrowDown', true)
    expect([soldan(0), usten(0)]).toEqual([x + 1, y + 5])
    expect(fanAdi(0)).toContain('sağa üflüyor')
    tus(fanlar()[0], 'r')
    expect(fanAdi(0)).toContain('aşağıya üflüyor')
    tus(fanlar()[0], 'Escape')
    expect(fanlar()[0]?.getAttribute('aria-pressed')).toBe('false')
    expect(dugme('Fanı sil').disabled).toBe(true)
  })
  it('Delete siler ve odak kalan fana geçer; son fan silinince "Fan ekle"ye; 0 fanda %0 ve ekleme kapalı', () => {
    kur()
    act(() => fanlar()[1]?.focus())
    tus(fanlar()[1], 'Delete')
    expect(fanlar()).toHaveLength(5)
    expect(document.activeElement?.id).toBe('ot-fan-1')
    expect(document.body.textContent).toContain('önerilen 6')
    for (let i = 0; i < 5; i++) tus(fanlar()[0], 'Backspace')
    expect(fanlar()).toHaveLength(0)
    expect(document.activeElement?.id).toBe('ot-ekle')
    expect(olcu('adet')).toBe('0')
    expect(olcu('kapsama')).toBe('%0')
    expect(dugme(EKLE).disabled).toBe(true)
    fireEvent.click(dugme('Fan ekle'))
    expect(document.activeElement?.id).toBe('ot-fan-0')
    fireEvent.click(dugme('Yeniden diz'))
    expect(fanlar()).toHaveLength(6)
    expect(dugme('Yeniden diz').disabled).toBe(true)
  })
  it('dik planda (375) ok yönü EKRANA göredir; ad da ekrana göre yazılır', () => {
    kur({ mob: true })
    expect(document.querySelector('.ha-ot-ic')?.hasAttribute('data-dik')).toBe(true)
    const x = soldan(0), y = usten(0)
    tus(fanlar()[0], 'ArrowRight')
    expect([soldan(0), usten(0)]).toEqual([x + 1, y])
    tus(fanlar()[0], 'ArrowUp')
    expect([soldan(0), usten(0)]).toEqual([x + 1, y - 1])
    expect(fanAdi(0)).toContain('aşağıya üflüyor')
  })
  it('şaftlar ok tuşuyla taşınır; yaklaşınca örnek sınır uyarısı çıkar (HS3-138)', () => {
    kur()
    const taze = () => document.getElementById('ot-taze')
    const once = taze()?.getAttribute('aria-label')
    for (let i = 0; i < 9; i++) tus(taze(), 'ArrowRight', true)
    expect(taze()?.getAttribute('aria-label')).not.toBe(once)
    expect(document.body.textContent).toContain('Örnek sınır: uzun kenarın yarısı.')
  })
  it('duyuru aria-live ile en çok saniyede bir', () => {
    vi.useFakeTimers()
    kur()
    const canli = () => document.querySelector('[aria-live="polite"].ha-ot-so')?.textContent
    tus(fanlar()[0], 'Delete')
    expect(canli()).toBe('')
    act(() => { vi.advanceTimersByTime(1000) })
    expect(canli()).toMatch(/^5 fan, hava ulaşan alan %\d+\.$/)
  })
  it('sürükleme: 3 px altında yerleşim değişmez, üstünde fan taşınır (HS3-164)', () => {
    kur()
    const svg = document.querySelector('.ha-ot-ic svg') as SVGSVGElement, once = fanAdi(0), f = fanlar()[0] as SVGGElement
    fireEvent.pointerDown(f, { pointerId: 1, button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 102, clientY: 100 })
    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 102, clientY: 100 })
    expect(fanAdi(0)).toBe(once)
    fireEvent.pointerDown(f, { pointerId: 1, button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 150, clientY: 100 })
    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 150, clientY: 100 })
    expect(fanAdi(0)).not.toBe(once)
  })
})

describe('modeller (HS3-170, HS3-183, HS3-226)', () => {
  it('radiogroup, ok tuşu seçer; elle yerleşim korunur', () => {
    kur()
    const grup = screen.getByRole('radiogroup', { name: 'Uygun modeller' }), r = () => within(grup).getAllByRole('radio')
    expect(r()[0]?.getAttribute('aria-checked')).toBe('true')
    tus(fanlar()[0], 'Delete')
    tus(r()[0], 'ArrowDown')
    expect(r()[1]?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(r()[1])
    expect(olcu('adet')).toBe('5')
  })
  it('uygun jet fan yoksa ileti, teklif sayfası bağlantısı ve kapalı ekleme; çökme yok', () => {
    window.history.replaceState(null, '', '/?sekil=l&w=60&b=60&k1=6&k2=6&h=2.2&kap=10000&pay=100')
    kur()
    expect(document.querySelector('.ha-ot-sonuc')?.textContent).toContain('Bu ölçülerde uygun jet fan bulunamadı')
    expect(screen.getByRole('link', { name: 'Teklif sayfasını aç' }).getAttribute('href')).toBe('/teklif')
    expect(dugme(EKLE).disabled).toBe(true)
    expect(olcu('adet')).toBe('–')
  })
})

describe('teklif listesi (HS3-185…HS3-188, HS3-232)', () => {
  it('iki ayrı satır, doğru SKU ve adet; ikinci basışta adet aynı, "güncel" iletisi; sayfada kalınır', () => {
    const depo = listeDeposu()
    kur({ kabuk: { uzerineYaz: depo.uzerineYaz } })
    fireEvent.click(dugme(EKLE))
    expect(depo.al().map((k) => [k.sku, k.adet])).toEqual([[JET, 6], ['EGZ-1250', 1]])
    expect(document.querySelector('.ha-ot-ileti')?.textContent).toContain('2 ürün listeye eklendi.')
    expect(screen.getByRole('link', { name: 'Listeyi aç' }).getAttribute('href')).toBe('/liste')
    fireEvent.click(dugme(EKLE))
    expect(depo.al().map((k) => [k.sku, k.adet])).toEqual([[JET, 6], ['EGZ-1250', 1]])
    expect(document.querySelector('.ha-ot-ileti')?.textContent).toContain('Listedeki adet bu plana göre güncel.')
    expect(goster.mock.calls[0]?.[0]).toMatchObject({ metin: 'Listedeki adet 6 olarak güncellendi.' })
    tus(fanlar()[0], 'Delete')
    expect(document.querySelector('.ha-ot-ileti')?.textContent).toBe('')
    fireEvent.click(dugme(EKLE))
    expect(depo.adet(JET)).toBe(5)
  })
  it('ana egzoz yokken tek satır; depo yazılamıyorsa hata iletisi ve düğme açık', () => {
    const depo = listeDeposu()
    kur({ ek: { anaFanlar: [] }, kabuk: { uzerineYaz: depo.uzerineYaz } })
    fireEvent.click(dugme(EKLE))
    expect(depo.al().map((k) => k.sku)).toEqual([JET])
    cleanup()
    kur()
    fireEvent.click(dugme(EKLE))
    expect(document.querySelector('.ha-ot-ileti')?.textContent).toContain('Liste kaydedilemedi')
    expect(dugme(EKLE).disabled).toBe(false)
  })
})

describe('yönetmelik cümlesi (HS3-179, HS3-180, HS3-233; Mevzuat MVZ-39, MVZ-40)', () => {
  const UST = { tr: 'Binaların Yangından Korunması Hakkında Yönetmelik madde 60(2) uyarınca toplam alanı 2.000 m²\'yi aşan kapalı otoparklarda, diğer sistemlerden bağımsız ve saatte en az 10 hava değişimi sağlayan mekanik duman tahliye sistemi şarttır.', en: 'Informative translation; the Turkish text prevails. Under Article 60(2) of the Turkish Regulation on Fire Protection of Buildings, enclosed car parks with a total area exceeding 2,000 m² must have a mechanical smoke exhaust system that is independent of the systems serving other parts of the building and provides at least 10 air changes per hour.' }
  const ALT = { tr: 'Toplam alanı 2.000 m² ve altındaki kapalı otoparklarda Binaların Yangından Korunması Hakkında Yönetmelik (madde 60(2), 88(3)) mekanik duman tahliye sistemini zorunlu tutmaz; araçların asansörle alındığı otoparklarda doğal veya mekanik havalandırma (madde 60(3)) ve yönetmeliğin diğer yangın şartları yine geçerlidir.', en: 'Informative translation; the Turkish text prevails. In enclosed car parks with a total area of 2,000 m² or less, the Turkish Regulation on Fire Protection of Buildings (Articles 60(2), 88(3)) does not require a mechanical smoke exhaust system; in car parks where vehicles are taken in by lift, natural or mechanical ventilation (Article 60(3)) and the other fire safety requirements of the Regulation still apply.' }
  const cumle = () => olcu('yonetmelik').replace(/\u00A0/g, ' ')
  it.each(['tr', 'en'] as const)('%s: birebir metin; 2.000 alt, 2.001 üst cümle; önek yok', (dil) => {
    kur({ dil })
    expect(cumle()).toBe(UST[dil])
    yaz(dil === 'tr' ? /^Uzunluk/ : /^Length/, '50')
    expect(cumle()).toBe(ALT[dil])
    const toplam = dil === 'tr' ? /^Toplam otopark alanı/ : /^Total car park area/
    expect(kutu(toplam).value).toBe('2000')
    yaz(toplam, '2001')
    expect(cumle()).toBe(UST[dil])
  })
  it('kat 1.500, toplam 3.000: üst cümle; debi ve adet değişmez; kat alanından küçük toplam yalnız cümleyi boşaltır', () => {
    kur()
    yaz(/^Uzunluk/, '50')
    yaz(/^En/, '30')
    const once = [olcu('adet'), document.querySelector('.ha-buyuk')?.textContent]
    yaz(/^Toplam otopark alanı/, '3000')
    expect(cumle()).toBe(UST.tr)
    expect([olcu('adet'), document.querySelector('.ha-buyuk')?.textContent]).toEqual(once)
    yaz(/^Toplam otopark alanı/, '1000')
    expect(cumle()).toBe('–')
    expect([olcu('adet'), document.querySelector('.ha-buyuk')?.textContent]).toEqual(once)
    expect(document.body.textContent).toContain('Otopark birden çok katsa toplam alanı yazın.')
  })
})

describe('Detaylı seçim (HS3-198…HS3-204, HS3-189)', () => {
  it('trafik, kanal, on hesap satırı, yerleşim tablosu, dokuz kaynak; kanal hatası yalnız kendi satırlarını boşaltır', () => {
    kur()
    fireEvent.click(dugme('Detaylı seçim'))
    expect(window.location.search).toBe('?detay=1')
    const ic = document.querySelector('.ha-ot-detay-ic') as HTMLElement
    expect(ic.querySelectorAll('.ha-ot-kay > div')).toHaveLength(9)
    expect(ic.querySelectorAll('tbody tr')).toHaveLength(6)
    expect(ic.textContent).toContain('≈ 29,7')
    /* TSR-340: 20 araç, yaz 3.231; kış 13.007 m³/saat; debiyi yine alan belirler */
    const yazi = () => (ic.textContent ?? '').replace(/\u00A0/g, ' ')
    expect(yazi()).toContain('≈ 3.231 m³/saat')
    fireEvent.change(within(ic).getByRole('combobox', { name: 'Salım değerinin mevsimi' }), { target: { value: 'kis' } })
    expect(yazi()).toContain('≈ 13.007 m³/saat')
    expect(ic.textContent).toContain('1996 filosu')
    yaz(/^Pik saatte hareket eden araç/, '')
    expect(olcu('adet')).toBe('–')
    yaz(/^Pik saatte hareket eden araç/, '20')
    expect(document.querySelector('.ha-ot-sonuc')?.textContent).toContain('İtki boyutlandırma ölçütü değildir')
    yaz(/^Kanal eni/, '9')
    expect(ic.textContent).toContain('Kutuyu düzeltin')
    expect(olcu('adet')).toBe('6')
    yaz(/^Araç kapasitesi/, '5000')
    expect(ic.textContent).not.toContain('100 araç örnek değerdir')
    expect(ic.textContent).toContain('≈ Örnek ölçü: araç başına 12,5')
  })
})

describe('hareket ve kaynak sözleşmesi (HS3-160, HS3-161, HS3-234, HS3-249)', () => {
  const BILESEN = path.join(process.cwd(), 'app', '[lang]', '(vitrin)', '[bolum]', '_bilesen')
  const oku = (d: string, f: string) => readFileSync(path.join(d, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  it('telefonda en çok 12 hareketli öğe, 21 fanlı katta da; akış kapanınca hiç yok', () => {
    window.history.replaceState(null, '', '/?w=150&b=100')
    kur({ mob: true })
    expect(fanlar()).toHaveLength(21)
    const say = () => document.querySelectorAll('.ha-ot-ic .ha-akis, .ha-ot-ic .ha-don').length
    expect(say()).toBeGreaterThan(0)
    expect(say()).toBeLessThanOrEqual(12)
    fireEvent.click(screen.getByRole('switch', { name: 'Hava akışı' }))
    expect(say()).toBe(0)
  })
  it('sunucu HTML\'i (844 px, 9 öğe) 341 px kapta canlanırken hareketli öğe eklenmez: 9 → 7, eski ve yeni yollar hiçbir anda birlikte durmaz (TSR-336)', async () => {
    const SINIF = '.ha-akis, .ha-don'
    const [en, boy] = [vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(341), vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(580)]
    const kap = document.createElement('div')
    kap.innerHTML = renderToString(<OtoparkGovdesi {...props()} />)
    document.body.append(kap)
    const ilk = kap.querySelectorAll(SINIF).length
    window.history.replaceState(null, '', '/?w=150&b=100')
    let eklenen = 0
    const goz = new MutationObserver((k) => k.forEach((x) => x.addedNodes.forEach((n) => { if (n instanceof Element) eklenen += n.querySelectorAll(SINIF).length + (n.matches(SINIF) ? 1 : 0) })))
    goz.observe(kap, { childList: true, subtree: true })
    let kok: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => { kok = hydrateRoot(kap, <OtoparkGovdesi {...props()} />) })
    const son = [fanlar().length, kap.querySelectorAll(SINIF).length]
    goz.disconnect()
    act(() => kok?.unmount())
    kap.remove(); en.mockRestore(); boy.mockRestore()
    expect(ilk).toBe(9)
    expect(eklenen).toBe(0)
    expect(son).toEqual([21, 7])
  })
  it('azaltılmış harekette iki animasyon da durur (CSS kuralı)', () => {
    expect(oku(BILESEN, 'hesapla-sahne.css')).toContain('@media (prefers-reduced-motion:reduce){.ha-akis,.ha-don{animation:none}}')
  })
  it('gömülü SKU, elle adres, ham renk ve basınç katsayısı yok', () => {
    const dosyalar = [...readdirSync(BILESEN).filter((f) => /^hesapla-otopark(?!.*test).*\.(tsx?|css)$/.test(f)).map((f) => [BILESEN, f] as const), ...['otopark.ts', 'otopark-durum.ts', 'otopark-geometri.ts', 'otopark-ana-fan.ts'].map((f) => [path.join(process.cwd(), 'lib', 'hesaplayici'), f] as const)]
    expect(dosyalar.length).toBeGreaterThan(10)
    for (const [d, f] of dosyalar) {
      const k = oku(d, f)
      expect(k, f).not.toMatch(/VRT-|['"`]\/(?:tr|en)\/|#[0-9a-f]{6}\b|hsl\(\d|zeta\s*=|lambda/i)
    }
  })
})
