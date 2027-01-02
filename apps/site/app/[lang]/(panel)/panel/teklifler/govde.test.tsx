import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'
import type { TeklifOkuma } from '@/lib/panel/teklifler/okuma'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'

import { TekliflerGovdesi } from './govde'

/**
 * Teklifler GÖVDESİ (STS-141): ölçüm yolunun örnek verisiyle (Tasarım'ın tarifindeki 12 teklif) çizilir; yazan hiçbir işlem çalışmaz. Ağ yok.
 * Beklenen sayılar tariften ELLE hesaplanmıştır (i = 0..11; net = (2+i)·1000·(i+1), KDV %20; geçerlilik = bugün + (i-4)·3 gün):
 * taslak 4 (i = 0, 1, 2, 9), gönderildi 3 (4, 10, 11), süresi doldu 1 (i = 3: gönderilmiş, geçerliliği 3 gün önce bitti; durum GÖSTERİMDE türer), kabul 1 (5), siparişe döndü 1 (6), reddedildi 1 (7), iptal 1 (8); açık = 8; açık toplam KDV dahil 588.000;
 * süresi dolan (işleyen durum, geçerlilik < 0) 4 (i = 0..3); süresi dolacak (0..7 gün) 1 (i = 4); cevapsız 0; siparişe çevrilecek 1 (i = 5); kazanma 2 / (2 + 2) = %50.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', window.location.pathname)
})

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const T = sozluk('tr')
const ac = async (okuma: TeklifOkuma, adres: Record<string, string> | undefined = undefined, lang: 'tr' | 'en' = 'tr') =>
  render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(okuma), lang, sorgu: teklifSorgusu(adres), simdi: OLCUM_SIMDI })))

/** Sol rayda adı `ad` olan öğe düğmesi (ad + sayı ayrı span'lardadır; erişilebilir ad birleşik olduğundan metin başına göre aranır). */
const raydaDugme = (ray: HTMLElement, ad: string): HTMLButtonElement => {
  const d = [...ray.querySelectorAll<HTMLButtonElement>('button.vh-rail-oge')].find((b) => b.querySelector('.vh-rail-ad')?.textContent === ad)
  if (d === undefined) throw new Error(`rayda "${ad}" yok`)
  return d
}
const duzMetin = (): string => (document.body.textContent ?? '').replace(/\u00a0/g, ' ')

const tamOkuma = (): Extract<TeklifOkuma, { durum: 'tamam' }> => {
  const o = olcumOkumasi(false)
  if (o.durum !== 'tamam') throw new Error('örnek okuma beklenen biçimde değil')
  return o
}

describe('TekliflerGovdesi', () => {
  it('örnek veri (12 kayıt): başlık, özet satırı (n · açık · süzgece uyan); "Yeni teklif" turuncu birincil ve etkin, başlıkta CSV YOK; Yeni teklif Yeni teklif belge ekranına giden bağlantıdır (STS-177)', async () => {
    await ac(olcumOkumasi(false))
    expect(await screen.findByRole('heading', { name: 'Teklifler' })).toBeTruthy()
    expect(screen.getByText('12 teklif · 8 açık · süzgece uyan 12')).toBeTruthy()
    // Bağlantı: adres panel tabanı + /teklifler/yeni (ölçüm yolunda ölçüm tabanı); "Henüz açık değil" yazmaz.
    const yeni = screen.getByRole('link', { name: T['tk.yeni'] }) as HTMLAnchorElement
    expect(yeni.getAttribute('href')).toMatch(/\/teklifler\/yeni$/)
    expect(screen.queryByRole('button', { name: T['kh.csv'] })).toBeNull()
    // Alt başlık cümlesi (prototipte yok) çizilmez.
    expect(document.body.textContent).not.toContain('Her teklif tek satır')
    expect(screen.queryAllByRole('status').some((s) => s.textContent === T['pu.henuz-acik-degil'])).toBe(false)
  })

  it('sayaç kartları: onay bekleyen kapalı ("Henüz açık değil", sayı yok); cevapsız 0 ("Bekleyen yok"), süresi dolacak 1 (₺36.000,00 toplam), siparişe çevrilecek 1', async () => {
    await ac(olcumOkumasi(false))
    const grup = await screen.findByRole('group', { name: 'İşi bekleyen teklifler' })
    const onay = within(grup).getByRole('button', { name: /Onay bekliyor/ }) as HTMLButtonElement
    expect(onay.disabled).toBe(true)
    expect(onay.textContent).toContain(T['pu.henuz-acik-degil'])
    const sayi = (id: string): string => grup.querySelector(`[data-sayac="${id}"] b`)?.textContent ?? ''
    expect([sayi('cevapsiz'), sayi('dolacak'), sayi('siparise')]).toEqual(['0', '1', '1'])
    expect(grup.querySelector('[data-sayac="cevapsiz"]')?.textContent).toContain(T['tk.say-yok'])
    // Süresi dolacak (i = 4, gönderildi): 30.000 × 1,2 = 36.000 (KDV dahil), prototip yazımı "{t} toplam".
    expect((grup.querySelector('[data-sayac="dolacak"]')?.textContent ?? '').replace(/\u00a0/g, ' ')).toContain('₺36.000,00 toplam')
  })

  it('ölçüm ayarı (yalnız ölçüm yolu verir) gövdeden listeye geçer: Onay bekliyor "0 / Bekleyen yok", Benim 12; ayarsız gövde "Henüz açık değil" kalır ve Benim kayıtlardan sayılır', async () => {
    render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(false)), lang: 'tr', sorgu: teklifSorgusu(undefined), simdi: OLCUM_SIMDI, olcum: { benim: 12 } })))
    const onay = (await screen.findByRole('group', { name: 'İşi bekleyen teklifler' })).querySelector('[data-sayac="onay"]')
    expect(onay?.querySelector('b')?.textContent).toBe('0')
    expect(onay?.textContent).toContain(T['tk.say-yok'])
    expect(raydaDugme(screen.getByRole('complementary'), T['tk.hz-benim'] ?? '').querySelector('.vh-rail-n')?.textContent).toBe('12')
    // Sol rayda "Onay bekliyor" yan sayısı: ölçüm örneğinde prototipin 0'ı, gerçek veride boş (aşağıda).
    expect(raydaDugme(screen.getByRole('complementary'), T['tk.hz-onay'] ?? '').querySelector('.vh-rail-n')?.textContent).toBe('0')
    cleanup()
    await ac(olcumOkumasi(false))
    const gercek = (await screen.findByRole('group', { name: 'İşi bekleyen teklifler' })).querySelector('[data-sayac="onay"]')
    expect(gercek?.textContent).toContain(T['pu.henuz-acik-degil'])
    expect(raydaDugme(screen.getByRole('complementary'), T['tk.hz-onay'] ?? '').querySelector('.vh-rail-n')?.textContent).toBe('–')
    expect(raydaDugme(screen.getByRole('complementary'), T['tk.hz-benim'] ?? '').querySelector('.vh-rail-n')?.textContent).toBe('6') // ölçüm örneğinde sorumlusu ben olan 6 kayıt (MD döngüsü)
  })

  it('sayaç kartları kayıt yokken çizilmez (prototip `taban.length > 0`)', async () => {
    await ac(olcumOkumasi(true))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(screen.queryByRole('group', { name: 'İşi bekleyen teklifler' })).toBeNull()
  })

  it('hızlı görünüm: Süresi dolacak çipine basınca özet süzgece uyan 1 olur, tekrar basınca kalkar; hızlı görünüm çip satırı açmaz', async () => {
    await ac(olcumOkumasi(false))
    const cip = raydaDugme(await screen.findByRole('complementary'), T['tk.hz-dolacak'] ?? '')
    expect(cip.textContent).toContain('1')
    fireEvent.click(cip)
    expect(screen.getByText('12 teklif · 8 açık · süzgece uyan 1')).toBeTruthy()
    expect(document.querySelector('[data-liste-cipler]')).toBeNull()
    fireEvent.click(raydaDugme(screen.getByRole('complementary'), T['tk.hz-dolacak'] ?? ''))
    expect(screen.getByText('12 teklif · 8 açık · süzgece uyan 12')).toBeTruthy()
    expect(window.location.search).not.toContain('*')
  })

  it('onay bekliyor hızlı görünümü kapalı çip: etkin değil', async () => {
    await ac(olcumOkumasi(false))
    const cip = raydaDugme(await screen.findByRole('complementary'), T['tk.hz-onay'] ?? '')
    expect((cip as HTMLButtonElement).disabled).toBe(true)
    expect(cip.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
  })

  it('çip satırı: durum seçilince "Durum: Taslak ×" çipi ve Temizle çıkar; çip durumu kaldırır; Temizle hepsini sıfırlar', async () => {
    await ac(olcumOkumasi(false))
    const ray = await screen.findByRole('complementary')
    expect(document.querySelector('[data-liste-cipler]')).toBeNull()
    fireEvent.click(raydaDugme(ray, T['bl.d-taslak'] ?? ''))
    const satir = document.querySelector('[data-liste-cipler]') as HTMLElement
    expect(satir.textContent).toContain(`${T['pj.durum']}: ${T['bl.d-taslak']} ×`)
    expect(screen.getByText('12 teklif · 8 açık · süzgece uyan 4')).toBeTruthy()
    fireEvent.click(within(satir).getByText(`${T['pj.durum']}: ${T['bl.d-taslak']} ×`))
    expect(document.querySelector('[data-liste-cipler]')).toBeNull()
    expect(screen.getByText('12 teklif · 8 açık · süzgece uyan 12')).toBeTruthy()
    // Tarih çipi ve Temizle.
    fireEvent.click(within(screen.getByRole('complementary')).getByRole('button', { name: T['tk.tt-t7'] ?? '' }))
    fireEvent.click(raydaDugme(screen.getByRole('complementary'), T['bl.d-gonderildi'] ?? ''))
    const satir2 = document.querySelector('[data-liste-cipler]') as HTMLElement
    expect(satir2.textContent).toContain('Son 7 gün ×')
    fireEvent.click(within(satir2).getByRole('button', { name: T['pu.temizle'] ?? '' }))
    expect(document.querySelector('[data-liste-cipler]')).toBeNull()
    expect(window.location.search).not.toContain('tarih')
    expect(await screen.findByText('12 teklif · 8 açık · süzgece uyan 12')).toBeTruthy()
  })

  it('arama çipi: yazılan arama "Ara: … ×" çipi olur ve özeti ekranda süzülen kümeye göre sayar; çip aramayı kutudan da siler; arama ADRESE yazılmaz', async () => {
    await ac(olcumOkumasi(false))
    const kutu = (await screen.findByPlaceholderText('Teklif no, cari, ürün, durum')) as HTMLInputElement
    fireEvent.change(kutu, { target: { value: 'TK20260006' } })
    const satir = await screen.findByText('Ara: TK20260006 ×')
    expect(window.location.search).not.toContain('TK2026')
    // TK20260006 yalnız i = 5 (kabul) tekliftir.
    expect(screen.getByText('12 teklif · 8 açık · süzgece uyan 1')).toBeTruthy()
    fireEvent.click(satir)
    expect(screen.queryByText('Ara: TK20260006 ×')).toBeNull()
    expect(((await screen.findByPlaceholderText('Teklif no, cari, ürün, durum')) as HTMLInputElement).value).toBe('')
    expect(screen.getByText('12 teklif · 8 açık · süzgece uyan 12')).toBeTruthy()
  })

  it('tablo: KDV dahil tutar (i=0: 2 × 1000 = 2.000 × 1,2 = 2.400,00), Rev. n alt satırı yalnız revizyon > 1, canlı durum adı Reddedildi, tarif numaraları ve carileri', async () => {
    const o = tamOkuma()
    await ac({ ...o, teklifler: o.teklifler.map((t, i) => (i === 3 ? { ...t, revizyon: 3 } : t)) })
    await screen.findByRole('heading', { name: 'Teklifler' })
    const metin = duzMetin()
    expect(metin).toContain('2.400,00')
    expect(metin).toContain('Rev. 3')
    expect(metin).not.toContain('Rev. 1')
    expect(metin).not.toContain('R3')
    expect(metin).toContain('Reddedildi')
    expect(metin).toContain('TK20260001')
    expect(metin).toContain('Örnek Firma H')
    expect(metin).toContain('1 kalem')
  })

  it('sütun başlıkları prototip sırasıyla (No, Müşteri, Durum, Tutar, Kâr, Sorumlu, Tarih); genişlik jetonu yalnız No başlığında (kalan sütunların genişliğini kalıp ölçerek verir)', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const basliklar = [...document.querySelectorAll<HTMLElement>('thead th[scope="col"]')]
    expect(basliklar.map((h) => (h.textContent ?? '').replace(/[↑↓]/g, '').trim())).toEqual([T['pj.t-no'], T['pj.t-cari'], T['pj.t-durum'], T['pj.t-tutar'], T['tk.tt-kar'], T['pj.t-sorumlu'], T['pj.t-tarih']])
    expect(basliklar.filter((h) => h.style.minWidth.startsWith('var(--')).map((h) => (h.textContent ?? '').replace(/[↑↓]/g, '').trim())).toEqual([T['pj.t-no']])
  })

  it('Kâr yalnız maliyet yetkisinde: yetkisiz rolde Kâr sütunu BAŞLIĞIYLA, Kâr aralığı bloğu ve ortalama kâr özeti hiç çizilmez; yetkilide Kâr aralığı bloğu vardır', async () => {
    await ac(olcumOkumasi(false, false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect([...document.querySelectorAll('thead th[scope="col"]')].some((h) => (h.textContent ?? '').includes(T['tk.tt-kar'] ?? ''))).toBe(false)
    expect([...document.querySelectorAll('h3.vh-rail-baslik')].map((h) => h.textContent)).not.toContain(T['tk.tt-kar-aralik'])
    expect(document.body.textContent).not.toContain(T['tk.pano-o-kar'])
    cleanup()
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect([...document.querySelectorAll('h3.vh-rail-baslik')].map((h) => h.textContent)).toContain(T['tk.tt-kar-aralik'])
  })

  it('Kâr hücresi yetkilide: yüzde yazısı + çubuk, eksi kâr işaretli; kâr değeri olmayan kayıtta "—" (örnek kümede hepsi boş)', async () => {
    const o = tamOkuma()
    await ac({ ...o, teklifler: o.teklifler.map((t, i) => (i === 5 ? { ...t, maliyet: { tutar: null, kar: 18.5 } } : i === 4 ? { ...t, maliyet: { tutar: null, kar: -210 } } : t)) })
    await screen.findByRole('heading', { name: 'Teklifler' })
    const metin = duzMetin()
    expect(metin).toContain('%18,5')
    expect(metin).toContain('-%210')
    // Ortalama kâr marjı (açık + kazanılan teklifler; net ağırlıklı): (42000 × 18,5 − 30000 × 210) ÷ 72000 = −76,7 → %-76,7. Süresi dolan (türetilmiş) i = 3 kapalı sütundadır, ortalamaya girmez (STS-156).
    expect(metin).toContain(`${T['tk.pano-o-kar']}`)
    expect(metin).toContain('-%76,7')
  })

  it('durum payı çubuğu çizilir (açık durumların KDV dahil tutar payı, elle hesaplanmış), Takvim ve Görünüm kaydet "Henüz açık değil" kapalı', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    // Elle: taslak 156.000 · gönderildi 381.600 (i = 3 türetilmiş süresi dolana geçti, 24.000 düştü) · kabul 50.400 · siparişe döndü 67.200; toplam 655.200 → %23,8 · %58,2 · %7,7 · %10,3.
    const genislik = (durum: string): string | undefined => (document.querySelector(`[data-pano-pay] span[data-durum="${durum}"]`) as HTMLElement | null)?.style.width
    expect([genislik('taslak'), genislik('gonderildi'), genislik('kabul'), genislik('siparise_dondu')]).toEqual(['23.8%', '58.2%', '7.7%', '10.3%'])
    // Takvim seçicide durur ama seçilemez: basınca ne tablo gider ne pano gelir.
    const takvim = screen.getByRole('tab', { name: 'Takvim' })
    expect(takvim.getAttribute('aria-disabled')).toBe('true')
    expect(takvim.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
    fireEvent.click(takvim)
    expect(document.querySelectorAll('tr.vh-tablo-grup').length).toBeGreaterThan(0)
    expect(screen.queryByRole('heading', { name: 'Teklifler' })).not.toBeNull()
  })

  it('tek görünüm seçici: Tablo · Kart · Pano · Takvim AYNI grupta; Pano seçilince tablo gider, Tablo seçilince geri gelir; eski ayrı Liste/Pano anahtarı yok', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const grup = screen.getByRole('tablist', { name: T['t.gorunum'] ?? '' })
    expect(within(grup).getAllByRole('tab').map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim())).toEqual([T['ds.tablo'], T['t.kart'], T['tk.gor-pano'], 'Takvim'])
    expect(screen.getAllByRole('tablist', { name: T['tk.gor-etiket'] ?? '' })).toHaveLength(1)
    fireEvent.click(within(grup).getByRole('tab', { name: T['tk.gor-pano'] ?? '' }))
    expect(await screen.findByText('%50')).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
    fireEvent.click(within(grup).getByRole('tab', { name: T['ds.tablo'] ?? '' }))
    expect(document.querySelector('table')).not.toBeNull()
  })

  it('sol ray: Görünümler (Tümü 12 + hızlı görünümler sayılı, Onay bekliyor kapalı), Durumlar (renk noktalı), Kâr aralığı (yetkili), Tarih; Grupla/İndir blokları rayda YOK', async () => {
    await ac(olcumOkumasi(false))
    const ray = await screen.findByRole('complementary')
    const baslik = [...ray.querySelectorAll('h3.vh-rail-baslik')].map((h) => h.textContent)
    // Prototip sırası (teklifler-mantik.js 151-156: Kâr aralığı Durumlar'ın hemen altında, sonra Sorumlu); Sorumlu bloğu veri yokken de yerinde durur (ölçüm örneğinde sorumlular dolu). Proje türü yalnız kayıtta değer varken çizilir (örnekte yok).
    expect(baslik).toEqual([T['tk.tt-gorunumler'], T['tk.tt-durumlar'], T['tk.tt-kar-aralik'], T['pj.t-sorumlu'], T['tk.tt-tarih']])
    expect(baslik).not.toContain(T['t.grupla'])
    const sayi = (ad: string): string | null | undefined => raydaDugme(ray, ad).querySelector('.vh-rail-n')?.textContent
    expect(sayi(T['tk.hz-tumu'] ?? '')).toBe('12')
    expect(sayi(T['tk.hz-dolacak'] ?? '')).toBe('1')
    expect(sayi(T['tk.hz-suresi'] ?? '')).toBe('4')
    expect(raydaDugme(ray, T['tk.hz-onay'] ?? '').querySelector('.vh-rail-n')?.textContent).toBe('–')
    expect(sayi(T['pj.tum-durumlar'] ?? '')).toBe('12')
    // Durumlar prototip sırasıyla (belge.js:27-39): ... kabul, kısmen siparişte, iş emrine döndü, siparişe döndü, reddedildi, iptal, süresi doldu.
    const durumAdlari = [...ray.querySelectorAll('.vh-rail-nokta[data-durum]')].map((n) => n.getAttribute('data-durum'))
    expect(durumAdlari).toEqual(['talep', 'taslak', 'onay_bekliyor', 'gonderildi', 'kabul', 'kismi_siparis', 'is_emrine_dondu', 'siparise_dondu', 'kayip', 'iptal', 'suresi_doldu'])
    const hap = [...ray.querySelectorAll('.vh-rail-haplar button')].map((b) => b.textContent)
    expect(hap).toEqual([T['tk.tt-tumu'], T['tk.tt-kar18'], T['tk.tt-kar20'], T['tk.tt-t7'], T['tk.tt-t30'], T['tk.tt-ttum']])
    expect(ray.querySelector('.vh-rail-haplar button[aria-pressed="true"]')?.textContent).toBeTruthy()
  })

  it('tarih hapı: 7 gün seçilince adrese ?tarih=7 yazılır, özet süzgece uyan sayıyı gösterir, Tümü kaldırır; oluşturma günü 10 gün önce olan kayıt dışarıda kalır', async () => {
    const o = tamOkuma()
    await ac({ ...o, teklifler: o.teklifler.map((t, i) => (i < 4 ? { ...t, olusturma: '2026-12-10T10:00:00Z' } : t)) })
    const ray = await screen.findByRole('complementary')
    fireEvent.click(within(ray).getByRole('button', { name: T['tk.tt-t7'] ?? '' }))
    expect(window.location.search).toContain('tarih=7')
    expect(duzMetin()).toContain('12 teklif · 8 açık · süzgece uyan 8')
    // Görünümler bloğunun "Tümü" sayısı seçili tarih süzgecine uyar (prototip `taban`).
    expect(raydaDugme(ray, T['tk.hz-tumu'] ?? '').querySelector('.vh-rail-n')?.textContent).toBe('8')
    fireEvent.click(within(ray).getAllByRole('button', { name: T['tk.tt-ttum'] ?? '' }).at(-1) as HTMLElement)
    expect(window.location.search).not.toContain('tarih')
    expect(duzMetin()).toContain('süzgece uyan 12')
  })

  it('kayıtlı görünüm: depodaki ★ görünüm Görünümler bloğunda çıkar, basınca adres okunur (?hz=dolacak → 1), × siler', async () => {
    localStorage.setItem(`vh-gorunum:${window.location.pathname}`, JSON.stringify([{ id: 'k1', ad: 'Acil işler', q: '?hz=dolacak' }]))
    await ac(olcumOkumasi(false))
    const ray = await screen.findByRole('complementary')
    const kayit = raydaDugme(ray, '★ Acil işler')
    fireEvent.click(kayit)
    await screen.findByText('12 teklif · 8 açık · süzgece uyan 1')
    fireEvent.click(within(ray).getByRole('button', { name: `${T['lt.gorunum-sil']}: Acil işler` }))
    expect(ray.textContent).not.toContain('Acil işler')
    localStorage.clear()
  })

  it('araç satırı: arama yer tutucusu aramanın gerçekten kapsadığı alanları söyler; "Durum ▾" açılırı rayla aynı süzgeci kullanır (Gönderildi → 4)', async () => {
    await ac(olcumOkumasi(false))
    expect(await screen.findByPlaceholderText('Teklif no, cari, ürün, durum')).toBeTruthy()
    const dugme = [...document.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="menu"]')].find((b) => (b.textContent ?? '').includes(T['pj.durum'] ?? ''))
    if (dugme === undefined) throw new Error('Durum açılırı yok')
    fireEvent.click(dugme)
    const menu = await screen.findByRole('menu')
    const adlar = within(menu).getAllByRole('menuitem').map((m) => (m.textContent ?? '').replace('✓ ', '').trim())
    expect(adlar[0]).toBe(T['pj.tum-durumlar'])
    fireEvent.click(within(menu).getByRole('menuitem', { name: T['bl.d-gonderildi'] ?? '' }))
    const ray = await screen.findByRole('complementary')
    expect(raydaDugme(ray, T['bl.d-gonderildi'] ?? '').getAttribute('aria-pressed')).toBe('true')
    // Tek durum seçili: tablo yalnız Gönderildi teklifleri (4) gösterir.
    expect(document.querySelectorAll('tbody tr.vh-tablo-grup').length).toBe(1)
  })

  it('kırıntı: "Ana sayfa" bağlantısı üretimde /tr/panel, ölçüm tabanında /tr/panel-olcum adresine gider', async () => {
    await ac(olcumOkumasi(false))
    expect(((await screen.findByRole('link', { name: T['pn.anasayfa'] ?? '' })) as HTMLAnchorElement).getAttribute('href')).toBe('/tr/panel')
    cleanup()
    render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(false)), lang: 'tr', sorgu: teklifSorgusu(undefined), simdi: OLCUM_SIMDI, taban: 'panel-olcum' })))
    expect(((await screen.findByRole('link', { name: T['pn.anasayfa'] ?? '' })) as HTMLAnchorElement).getAttribute('href')).toBe('/tr/panel-olcum')
  })

  it('satır menüsü (⋯): taslak teklifte prototip maddeleri prototip sırasıyla (Gönder, Müşteri onayını kaydet, Müşteri siparişine çevir, Çoğalt, Önizle, Not ekle / Görev planla, İptal et…); "Aç" yok; hepsi kapalı', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const satir = [...document.querySelectorAll('tbody tr')].find((s) => (s.textContent ?? '').includes('TK20260001'))
    if (satir === undefined) throw new Error('satır yok')
    fireEvent.contextMenu(satir)
    const menu = await screen.findByRole('menu')
    const ogeler = within(menu).getAllByRole('menuitem') as HTMLButtonElement[]
    const ad = (b: HTMLElement): string => (b.textContent ?? '').trim()
    expect(ogeler.map(ad)).toEqual([T['bl.e-gonder'], T['bl.e-kabul_taslak'], T['bl.e-siparise'], T['bl.e-cogalt'], T['tk.onizle'], `${T['cp.y-not']} / ${T['cp.y-gorev']}`, `${T['bl.e-iptal']}…`])
    // Prototip satır menüsünde Yazdır / Numarayı kopyala / Bağlantıyı kopyala yoktur; bu dilim salt okunur olduğundan yedi madde de kapalıdır.
    expect(ogeler.filter((b) => !b.disabled).map(ad)).toEqual([])
  })

  it('numara menüsü: numaraya basınca menü açılır; gönderilmiş (TK20260004, görünürde Süresi doldu) teklifte prototip noMenuOgeler maddeleri (Çoğalt, Revizyon aç, Yazdır / PDF, Gönder…, Numarayı kopyala, Bağlantıyı kopyala), satır menüsünden ayrı', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const no = [...document.querySelectorAll('tbody button')].find((b) => (b.textContent ?? '').includes('TK20260004'))
    if (no === undefined) throw new Error('numara düğmesi yok')
    fireEvent.click(no)
    const menu = await screen.findByRole('menu')
    const ogeler = within(menu).getAllByRole('menuitem') as HTMLButtonElement[]
    expect(ogeler.map((b) => (b.textContent ?? '').trim())).toEqual([T['nm.cogalt'], T['nm.revize'], T['nm.yazdir'], T['gp.tek'], T['nm.no-kopyala'], T['nm.bag-kopyala']])
    // Yazan maddeler ve Yazdır kapalı; yalnız panoya kopyalama maddeleri çalışır (veri yazmaz).
    expect(ogeler.filter((b) => !b.disabled).map((b) => (b.textContent ?? '').trim())).toEqual([T['nm.no-kopyala'], T['nm.bag-kopyala']])
  })

  it('tutarı bilinmeyen teklif varsa çubuk yine çizilir: yalnız tutarı bilinenlerden hesaplanır; "Tutarı olmayan" ek satırı yoktur (prototipte yok)', async () => {
    const o = tamOkuma()
    const ilkTaslak = o.teklifler.findIndex((t) => t.durum === 'taslak')
    await ac({ ...o, teklifler: o.teklifler.map((t, i) => (i === ilkTaslak ? { ...t, genel: null } : t)) })
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelector('[data-pano-pay]')).not.toBeNull()
    expect(document.querySelector('[data-pay-tutarsiz]')).toBeNull()
    expect(document.querySelector('[data-pano-pay]')?.parentElement?.textContent ?? '').not.toContain('Tutarı olmayan')
  })

  it('liste varsayılan olarak duruma göre gruplanır ve yalnız gecikmiş teklifte (TK20260004: kayıtlı durum gönderildi, geçerlilik 3 gün önce doldu, görünür durum Süresi doldu; prototip B.gecikti süresi dolanı dışlamaz) durum hücresinde "Gecikti" yazar', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(document.querySelectorAll('tr.vh-tablo-grup').length).toBeGreaterThan(1)
    const gecikti = T['tk.pano-gecikti'] ?? 'Gecikti'
    expect((document.body.textContent ?? '').split(gecikti).length - 1).toBe(1)
  })

  it('grup toplamı: tutarı bilinen gruplarda yazılır (Kabul ₺50.400, Gönderildi ₺381.600), tutarı eksik teklif içeren grupta hiç toplam yazılmaz', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const grupMetni = (ad: string): string => ([...document.querySelectorAll('tr.vh-tablo-grup')].find((s) => (s.textContent ?? '').includes(ad))?.textContent ?? '').replace(/\u00a0/g, ' ')
    // Kuruşlu yazılır (ondalık kaybı yok): 381.600,00 (kalıbın tam sayı toplamı değil).
    expect(grupMetni(T['bl.d-kabul'] ?? 'Kabul')).toContain('₺50.400,00')
    expect(grupMetni(T['bl.d-gonderildi'] ?? 'Gönderildi')).toContain('₺381.600,00')
    cleanup()
    const o = tamOkuma()
    let bir = false
    await ac({
      ...o,
      teklifler: o.teklifler.map((t) => {
        // Ham kayıtta geçerliliği geçmiş gönderildi (i = 3) görünümde süresi doldu olur; "Gönderildi" grubunda kalan ilk kaydı seç (STS-156).
        if (t.durum !== 'gonderildi' || bir || (t.gecerlilik ?? '') < bugunGunu(OLCUM_SIMDI)) return t
        bir = true
        return { ...t, genel: null }
      }),
    })
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect(grupMetni(T['bl.d-gonderildi'] ?? 'Gönderildi')).not.toContain('₺')
    expect(grupMetni(T['bl.d-gonderildi'] ?? 'Gönderildi')).toContain(T['bl.d-gonderildi'] ?? 'Gönderildi')
  })

  it('alt toplam satırı: "12 tekliften 12 tanesi gösteriliyor" ve süzülen kümenin KDV dahil toplamı (728.000 × 1,2 = ₺873.600,00); durum süzülünce ikisi de süzülene uyar', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const toplam = (): string => (document.querySelector('tfoot[data-dt-toplam]')?.textContent ?? '').replace(/\u00a0/g, ' ')
    expect(toplam()).toContain('12 tekliften 12 tanesi gösteriliyor')
    expect(toplam()).toContain('₺873.600,00')
    // Gönderildi: 3 teklif (i = 4, 10, 11; i = 3 süresi doldu), 381.600 (elle).
    fireEvent.click(raydaDugme(await screen.findByRole('complementary'), T['bl.d-gonderildi'] ?? ''))
    expect(toplam()).toContain('12 tekliften 3 tanesi gösteriliyor')
    expect(toplam()).toContain('₺381.600,00')
  })

  it('pano: kazanma oranı %50 (2 kazanılan / 2 kaybedilen: reddedilen ve türetilmiş süresi dolan) ve sütun adları', async () => {
    await ac(olcumOkumasi(false))
    fireEvent.click(await screen.findByRole('tab', { name: T['tk.gor-pano'] ?? '' }))
    expect(await screen.findByText('%50')).toBeTruthy()
    expect(document.body.textContent).toContain('Onay bekliyor')
  })

  it('boş liste: "Henüz teklif yok."; okunamadı ve yetkisiz ayrı uyarılardır (boş liste gibi gösterilmez)', async () => {
    await ac(olcumOkumasi(true))
    // Hiç kayıt yok: tablo yerine başlık + üç başlangıç kartı (prototip VHBaslangic); "Henüz teklif yok." satırı kalıbın tablosuyla birlikte çizilmez.
    expect(await screen.findByRole('heading', { name: 'Henüz teklif yok' })).toBeTruthy()
    expect(document.querySelectorAll('[data-baslangic-kart]').length).toBe(3)
    // "Yeni teklif" kartı (STS-177) belge ekranına giden bağlantıdır; düğme değil.
    expect(document.querySelector('[data-baslangic-kart="teklif-yeni"] a')?.getAttribute('href')).toMatch(/\/teklifler\/yeni$/)
    expect(document.querySelector('table')).toBeNull()
    cleanup()
    await ac({ durum: 'olculemedi' })
    expect((await screen.findByRole('alert')).textContent).toContain('okunamadı')
    expect(screen.queryByText('Henüz teklif yok.')).toBeNull()
    cleanup()
    await ac({ durum: 'yetkisiz' })
    expect((await screen.findByRole('alert')).textContent).toBe(T['sy.goruntuleme-yok'])
  })

  it('kesildi: sınır uyarısı çizilir', async () => {
    await ac({ ...tamOkuma(), kesildi: true })
    expect((await screen.findAllByRole('status')).some((s) => s.textContent?.includes('En yeni 200'))).toBe(true)
  })

  it('İngilizce: başlık ve düğmeler İngilizce', async () => {
    await ac(olcumOkumasi(false), undefined, 'en')
    expect(await screen.findByRole('heading', { name: 'Quotes' })).toBeTruthy()
    expect(document.body.textContent).toContain('quotes')
  })
})

// STS-156: "Süresi doldu" GÖSTERİMDE türetilir (prototip belge.js sureKontrol; sitede kayıtlı durum değişmez). Ölçüm örneğinde TK20260004 (i = 3) gönderilmiş, geçerliliği 3 gün önce bitmiş kayıttır.
describe('türetilmiş "Süresi doldu" (STS-156)', () => {
  const satirMetni = (no: string): string => {
    const satir = [...document.querySelectorAll('tbody tr')].find((s) => (s.textContent ?? '').includes(no))
    if (satir === undefined) throw new Error(`satır yok: ${no}`)
    return (satir.textContent ?? '').replace(/\u00a0/g, ' ')
  }
  // "Süresi doldu" adı hem Görünümler (hızlı) hem Durumlar bloğunda vardır: blok adıyla aranır.
  const sayiRayda = (blok: string, ad: string): string | undefined => {
    const b = [...screen.getByRole('complementary').querySelectorAll('section.vh-rail-blok')].find((s) => s.getAttribute('aria-label') === blok)
    if (b === undefined) throw new Error(`blok yok: ${blok}`)
    return raydaDugme(b as HTMLElement, ad).querySelector('.vh-rail-n')?.textContent ?? undefined
  }

  it('satır rozeti: kayıtlı durumu gönderildi olan ama geçerliliği geçen teklif "Süresi doldu" der, "Gönderildi" demez; geçerliliği bugün olan (TK20260005, 0 gün) Gönderildi kalır', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const dolan = satirMetni('TK20260004')
    expect(dolan).toContain(T['bl.d-suresi_doldu'] ?? '')
    expect(dolan).not.toContain(T['bl.d-gonderildi'] ?? '')
    expect(satirMetni('TK20260005')).toContain(T['bl.d-gonderildi'] ?? '')
    expect(satirMetni('TK20260005')).not.toContain(T['bl.d-suresi_doldu'] ?? '')
  })

  it('ray: Durumlar bloğunda Süresi doldu 1 ve Gönderildi 3, "Süresi doldu" hızlı görünümü TEKİL 4 (iki küme birleşimi, çift sayım yok), Kaybedilen 2, Açık teklif 8', async () => {
    await ac(olcumOkumasi(false))
    await screen.findByRole('heading', { name: 'Teklifler' })
    const durumlar = T['tk.tt-durumlar'] ?? ''
    const gorunumler = T['tk.tt-gorunumler'] ?? ''
    expect([sayiRayda(durumlar, T['bl.d-suresi_doldu'] ?? ''), sayiRayda(durumlar, T['bl.d-gonderildi'] ?? '')]).toEqual(['1', '3'])
    expect([T['tk.hz-suresi'], T['tk.hz-kaybedilen'], T['tk.hz-acik']].map((ad) => sayiRayda(gorunumler, ad ?? ''))).toEqual(['4', '2', '8'])
  })

  it('Pano: türetilmiş kayıt "Süresi doldu" sütunundadır, açık "Gönderildi" sütununda değildir', async () => {
    await ac(olcumOkumasi(false))
    fireEvent.click(await screen.findByRole('tab', { name: T['tk.gor-pano'] ?? '' }))
    await screen.findByText('%50')
    const sutunlar = [...document.querySelectorAll('section.vh-pano-sutun')]
    const sutun = (durum: string): string => (sutunlar.find((k) => k.getAttribute('data-durum') === durum)?.textContent ?? '').replace(/\u00a0/g, ' ')
    expect(sutun('gonderildi')).not.toContain('TK20260004')
    expect(sutunlar.find((k) => k.getAttribute('data-durum') === 'gonderildi')?.getAttribute('aria-label')).toMatch(/· 3$/)
    // Kapalı durumlar (reddedildi, iptal, süresi doldu) sağdaki tek şeritte birleşir: şerit açılınca türetilmiş kayıt orada çıkar.
    expect(document.body.textContent).not.toContain('TK20260004')
    fireEvent.click(document.querySelector('button.vh-pano-kapali') as HTMLButtonElement)
    expect(document.querySelector('section.vh-pano-sutun[data-durum="kapali"]')?.textContent).toContain('TK20260004')
  })
})
