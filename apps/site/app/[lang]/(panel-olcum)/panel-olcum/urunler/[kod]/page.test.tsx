import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { olcumEkleUrun, olcumKaydetUrun, olcumSeriEkle } from '@/lib/panel-olcum/urun-karti-eylem'
import PanelOlcumUrunKarti from './page'

/**
 * Panel ölçüm yolu › Ürün kartı (URN-404): üretim gövdesi (`(panel)/panel/urunler/[kod]/govde.tsx`) sahte istemciyle, ağ yok. Dolu kart (fotoğraf önizlemesi, ilişkiler, komşu gezinme,
 * sağ kutu, alt kutular), merkezi katalog ürünü, `?bos=1` (görselsiz ve ilişkisiz), boş yeni ürün formu ve 404 hâlleri. Kapı ve yazma eylemi kilitleri `rota.test.tsx` ile birlikte sınanır.
 */
const durum = vi.hoisted(() => ({ host: 'localhost:3000' as string | null }))
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (ad: string) => (ad === 'host' ? durum.host : null) }),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ replace: () => undefined, refresh: () => undefined, push: () => undefined }),
  usePathname: () => '/tr/panel-olcum/urunler/ORNEK-A1-125',
}))

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

async function ac(kod: string, sorgu: Record<string, string> = {}, lang = 'tr') {
  render(await coz(await PanelOlcumUrunKarti({ params: Promise.resolve({ lang, kod }), searchParams: Promise.resolve(sorgu) })))
}

beforeEach(() => {
  durum.host = 'localhost:3000'
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('VENTHUB_OLCUM_PANEL', '1')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

/** URN-409 eki: `?yeniseri=1` yalnız ölçüm yolunda "+ Yeni seri" bloğunu AÇILABİLİR yapar (sahte tür ve marka listesi, hiçbir yere yazmayan seri eylemi). */
describe('yeni ürün: ?yeniseri=1 (yeni seri bloğu ölçümü)', () => {
  const acBlok = (): HTMLElement => {
    fireEvent.click(screen.getByLabelText(/^Seri/))
    fireEvent.click(screen.getByRole('option', { name: '+ Yeni seri' }))
    return document.querySelector('[data-yeni-seri-blok]') as HTMLElement
  }

  it('?yeniseri=1: blok açılır, tür ve marka seçenekleri prototip örnekleri (3-4 öğe), alanlar yazılabilir; Marka listesinde "+ Yeni marka" son', async () => {
    await ac('yeni', { yeniseri: '1' })
    const blok = acBlok()
    expect(blok).not.toBeNull()
    expect(document.querySelector('[data-not="seri-liste-okunamadi"]')).toBeNull()
    const tur = [...blok.querySelectorAll('[data-alan="tur"] option')].map((o) => o.textContent).filter((t) => t !== '' && !(t ?? '').startsWith('Tür'))
    expect(tur.length).toBeGreaterThanOrEqual(3)
    expect(tur.length).toBeLessThanOrEqual(4)
    const marka = [...blok.querySelectorAll('[data-alan="marka"] option')].map((o) => o.textContent)
    expect(marka[marka.length - 1]).toBe('+ Yeni marka')
    expect(marka.length).toBeGreaterThanOrEqual(3)
    expect((blok.querySelector('[data-alan="seri_ad"] input') as HTMLInputElement).disabled).toBe(false)
  })

  it('?yeniseri=1: Kaydet seri eylemini çağırır (sonuç ekle) ve HİÇBİR yere yazmaz', async () => {
    await ac('yeni', { yeniseri: '1' })
    const blok = acBlok()
    fireEvent.change(screen.getAllByLabelText(/Model adı/)[0] as HTMLElement, { target: { value: 'Fan 9' } })
    fireEvent.change(screen.getAllByLabelText(/Model kodu/)[0] as HTMLElement, { target: { value: 'FAN-9' } })
    fireEvent.change(blok.querySelector('[data-alan="seri_ad"] input') as HTMLElement, { target: { value: 'Deneme Serisi' } })
    const turSecici = blok.querySelector('[data-alan="tur"] select, [data-alan="tur"] input') as HTMLSelectElement
    const markaSecici = blok.querySelector('[data-alan="marka"] select, [data-alan="marka"] input') as HTMLSelectElement
    fireEvent.change(turSecici, { target: { value: turSecici.tagName === 'SELECT' ? (turSecici.options[1]?.value ?? '') : 'Radyal Fanlar' } })
    fireEvent.change(markaSecici, { target: { value: markaSecici.tagName === 'SELECT' ? (markaSecici.options[1]?.value ?? '') : 'AVenS' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Kaydet' })[0] as HTMLElement)
    // Seri adımı başarılıdır (sahte `ekle`): blok kapanır ve açılan seri seçili olur; ardından model adımı da ölçüm yolunda hiçbir şey yazmaz (sabit "kayıt yapılamadı").
    await waitFor(() => expect(document.querySelector('[data-yeni-seri-blok]')).toBeNull())
    expect((screen.getByLabelText(/^Seri/) as HTMLInputElement).value).toBe('Deneme Serisi')
  })

  it('?yeniseri yokken ya da 1 değilken blok eski KAPALI görünümdedir (tür ve marka listesi yok, Kaydet pasif)', async () => {
    const sorgular: readonly Record<string, string>[] = [{}, { yeniseri: '0' }, { yeniseri: 'true' }]
    for (const sorgu of sorgular) {
      await ac('yeni', sorgu)
      const blok = acBlok()
      expect(blok.querySelector('[data-alan="seri_ad"]'), JSON.stringify(sorgu)).toBeNull()
      expect((screen.getAllByRole('button', { name: 'Kaydet' })[0] as HTMLButtonElement).disabled, JSON.stringify(sorgu)).toBe(true)
      cleanup()
    }
  })
})

describe('dolu kart: elle eklenen örnek ürün (ORNEK-A1-125)', () => {
  it('başlık, kırıntı (ölçüm yolunda), fotoğraf önizlemesi, komşu gezinme, sağ kutu ve alt kutular çizilir; okuma hatası ve yetkisiz kartı yok', async () => {
    await ac('ORNEK-A1-125')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Örnek Kanal Fanı 125')
    expect(screen.getAllByText(/ORNEK-A1-125/).length).toBeGreaterThan(0)
    const kirinti = screen.getByRole('navigation', { name: 'Konum' })
    expect(within(kirinti).getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/panel-olcum/urunler')
    expect(within(kirinti).getByText('Örnek Seri A1')).toBeTruthy()
    const foto = document.querySelector('[data-urun-foto]')
    expect(foto, 'fotoğraf önizlemesi (UK-3)').not.toBeNull()
    expect(document.querySelector('[data-foto-ana]')?.getAttribute('src')).toBe('https://medya.venthub.com.tr/katalog/ornek-g-3.jpg')
    expect(document.querySelector('[data-komsu-bag="onceki"]')?.getAttribute('href')).toContain('ORNEK-A1-100')
    expect(document.querySelector('[data-komsu-bag="sonraki"]')?.getAttribute('href')).toContain('ORNEK-A1-UZUN-315')
    // URN-419: kart içi bağlantılar ölçüm yolunda kalır, gerçek panele gitmez.
    for (const yon of ['onceki', 'sonraki']) expect(document.querySelector('[data-komsu-bag="' + yon + '"]')?.getAttribute('href')?.startsWith('/tr/panel-olcum/urunler/')).toBe(true)
    expect(document.querySelector('[data-sag-kutu]')).not.toBeNull()
    // Alt bölümler yalnız verisi varken çizilir; prototip örnek kartında ilişki kaydı yok, ürün ağacı ve öteki bölümlerin veri yolu yok: kutu çizilmez.
    expect(document.querySelector('[data-alt-kutular]')).toBeNull()
    expect(document.querySelector('[data-bant="unopim"]'), 'elle eklenen ürün: merkezi bant yok').toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('prototip örnek kartında ilişki kaydı yoktur: "Birlikte kullanılan ürünler" bölümü çizilmez, İlişkiler sekmesi örnek ilişki listelemez (URN-425, OPS 29 Aralık)', async () => {
    await ac('ORNEK-A1-125')
    expect(screen.queryByRole('heading', { name: 'Birlikte kullanılan ürünler' })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'İlişkiler' }))
    const panel = screen.getByRole('tabpanel', { name: 'İlişkiler' })
    expect(within(panel).queryByText(/ORNEK-A2-160/)).toBeNull()
    expect(within(panel).queryByText(/ORNEK-A1-100/)).toBeNull()
  })

  it('Teknik sekmesi sözlükten çözülen alanları ADIYLA çizer (debi, Kanal çapı / ağız, Koruma sınıfı); ham anahtar ekrana çıkmaz, "Ek özellikler" grubu yok (OPS, URN-423)', async () => {
    await ac('ORNEK-A1-125')
    fireEvent.click(screen.getByRole('tab', { name: 'Teknik' }))
    expect(document.querySelector('[data-teknik="max_delivery_m3h"]')).not.toBeNull()
    expect(document.querySelector('[data-teknik="diameter_mm"] label')?.textContent).toContain('Kanal çapı / ağız')
    expect(document.querySelector('[data-teknik="ip_rating"] label')?.textContent).toContain('Koruma sınıfı')
    // Tasarım kabul ölçümü (29 Ara, URN-425): prototipte `tip: secim` alanı `--alan-tutar` kabındadır (Faz ve Motor select 54 px, SEC aynı satırda), metin alanı `--alan-metin`.
    const genislik = (a: string): string => (document.querySelector(`[data-teknik="${a}"]`) as HTMLElement).style.width
    expect([genislik('faz'), genislik('motor'), genislik('besleme')]).toEqual(['var(--alan-tutar)', 'var(--alan-tutar)', 'var(--alan-metin)'])
    // Dolu alan da türün birimini taşır (prototip: Kanal çapı kutusu birim payıyla 78 px; birimsiz 40 px kırpıyordu).
    expect(document.querySelector('[data-teknik="diameter_mm"]')?.textContent).toContain('mm')
    expect(document.querySelector('[data-teknik-grup="ek"]')).toBeNull()
    expect(document.querySelector('[data-not="ham-anahtar"]')).toBeNull()
    expect(document.body.textContent).not.toMatch(/ip_sinifi|ip_rating|diameter_mm/)
  })

  it('prototip ürünü AVE-13034: ad, seri, marka ve teknik değerler prototiple aynı (satış fiyatı prototipte "–": örnekte fiyat yok); komşu sonraki ORNEK-A1-100', async () => {
    await ac('AVE-13034')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('12 kW Elektrikli Isıtıcı')
    expect(screen.getAllByText(/AVE-13034/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/AVenS/).length).toBeGreaterThan(0)
    // Genel (merkezi katalog): şablon `ozetSatir` = Seri, Tür, Marka + türün liste sütunlarının dolu ilk üçü (URN-423, OPS 28 Aralık). Canlı türün `kart_kolonlari` BOŞTUR (ölçüldü): sütunlar vitrin kartının seçiminden (electric-duct-heaters → debi, isitma, uyumlu), ad prototipteki gibi teknik-alanlar.json `alanlar[kod]` adından gelir (Uyumlu seriler), yoksa `kol.<kod>`.
    const ozet = document.querySelector('[data-ozet-liste]') as HTMLElement
    expect([...ozet.querySelectorAll('dt')].map((e) => e.textContent)).toEqual(['Seri', 'Tür', 'Marka', 'Debi', 'Isıtma gücü', 'Uyumlu seriler'])
    expect([...ozet.querySelectorAll('dd')].map((e) => e.textContent)).toEqual(['AVenS Elektrikli Kanal Isıtıcıları', 'Elektrikli Kanal Isıtıcıları', 'AVenS', '4.000 m³/h', '12 kW', 'AVenS 4000'])
    fireEvent.click(screen.getByRole('tab', { name: 'Teknik' }))
    const govde = document.querySelector('[data-kayit-govde]') as HTMLElement
    // Canlı değer çıplak sayıdır (birim null); birim özellik sözlüğünden eklenir (OPS 28 Aralık: prototipte "380 V", "50 Hz").
    expect(govde.textContent).toContain('380 V')
    expect(govde.textContent).toContain('50 Hz')
    expect(govde.textContent).toContain('12 kW')
    expect(govde.textContent).toContain('4000 m³/h')
    for (const ad of ['Nominal debi', 'Isıtma gücü', 'Uyumlu model']) expect(govde.textContent, ad).toContain(ad)
    // Türün `kart_kolonlari` boşken Teknik sekmesi SÖZLÜK sırasında kalır (alan sırası: sözlük `sira`).
    const metinSira = (govde.textContent ?? '')
    for (const [once, sonra] of [['Faz', 'Besleme gerilimi'], ['Besleme gerilimi', 'Frekans'], ['Nominal debi', 'Isıtma gücü']] as const) expect(metinSira.indexOf(once), once).toBeLessThan(metinSira.indexOf(sonra))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('AVE-13034 ölçüm ek verisi: stok kutuları 0 adet, satış fiyatı "–" (KDV satırı yok), sağ kutu sayıları, alan değerleri; ORNEK-A1-125\'te "Henüz açık değil" kalır', async () => {
    await ac('AVE-13034')
    const bant = document.querySelector('[data-kayit-ozet]') as HTMLElement
    expect(within(bant).getAllByText('0 adet')).toHaveLength(3)
    expect(within(bant).getByText('Satış fiyatı')).toBeTruthy()
    expect(within(bant).queryByText(/^KDV hariç/)).toBeNull()
    expect(within(bant).queryByText(/₺/)).toBeNull()
    const sag = document.querySelector('[data-sag-kutu]') as HTMLElement
    expect(within(sag).getByText('3 eksik')).toBeTruthy()
    expect(within(sag).getAllByText(/Düzelt/)).toHaveLength(3)
    expect(within(sag).queryByText('Henüz açık değil')).toBeNull()
    const mamul = [...document.querySelectorAll('input, select')].map((e) => (e as HTMLInputElement).value)
    expect(mamul).toContain('Mamul')
    expect(mamul).toContain('Teslim edilen miktar')
    expect(mamul).toContain('adet')
    expect([...document.querySelectorAll('input')].map((e) => e.placeholder)).toEqual(expect.arrayContaining(['8414.59', '8690000000000']))
    cleanup()
    await ac('ORNEK-A1-125')
    expect(document.querySelector('[data-olcum-ek]')).toBeNull()
    expect(within(document.querySelector('[data-kayit-ozet]') as HTMLElement).queryByText('0 adet')).toBeNull()
  })

  it('sağ sütun daraltma düğmesi: › ile daraltır (‹ Bilgi şeridi, içerik genişler), aria-expanded ve etiket sözlükten, yeniden açar', async () => {
    await ac('AVE-13034')
    const daralt = document.querySelector('[data-panel-kutu-daralt]') as HTMLButtonElement
    expect(daralt.getAttribute('aria-label')).toBe('Bilgi kutusunu daralt')
    expect(daralt.getAttribute('aria-expanded')).toBe('true')
    expect(daralt.textContent).toBe('›')
    expect(document.querySelector('[data-kart-sag-sutun]')).not.toBeNull()
    fireEvent.click(daralt)
    expect(document.querySelector('[data-kart-sag-sutun]')).toBeNull()
    expect(document.querySelector('[data-sag-kutu]')).toBeNull()
    const ac2 = document.querySelector('[data-panel-kutu-dar]') as HTMLButtonElement
    expect(ac2.getAttribute('aria-label')).toBe('Bilgi kutusunu aç')
    expect(ac2.textContent).toContain('‹')
    expect(ac2.querySelector('[data-uyari-sayisi]')?.textContent).toBe('3')
    fireEvent.click(ac2)
    expect(document.querySelector('[data-panel-kutu-dar]')).toBeNull()
    expect(document.querySelector('[data-sag-kutu]')).not.toBeNull()
  })

  it('AVE-13034 ortak örnek veriyi bozmaz: ORNEK-A1-100 önceki komşusu yok kalır', async () => {
    await ac('ORNEK-A1-100')
    expect(document.querySelector('[data-komsu-yok="onceki"]')).not.toBeNull()
  })

  it('EN: başlık İngilizce ad, kırıntı İngilizce adres; adres kodu kodlu gelse de çözülür', async () => {
    await ac('ORNEK-A1-125', {}, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Example Duct Fan 125')
    expect(within(screen.getByRole('navigation', { name: /Location|Konum/ })).getAllByRole('link')[0]?.getAttribute('href')).toBe('/en/panel-olcum/urunler')
    cleanup()
    await ac(encodeURIComponent('ORNEK-A1-125'))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Örnek Kanal Fanı 125')
  })
})

describe('merkezi katalog ürünü (ORNEK-A1-100)', () => {
  it('salt okunur bant çizilir; önceki komşu yoktur (ürün yok, okunamadı değil), sonraki vardır', async () => {
    await ac('ORNEK-A1-100')
    expect(document.querySelector('[data-not="merkezi"]')).not.toBeNull()
    expect(document.querySelector('[data-komsu-yok="onceki"]')).not.toBeNull()
    expect(document.querySelector('[data-komsu-bag="sonraki"]')?.getAttribute('href')).toContain('ORNEK-A1-125')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('boş hâller', () => {
  it('?bos=1: kayıt var ama fotoğraf önizlemesi yok; komşu ve sağ kutu yerinde, hata kartı yok', async () => {
    await ac('ORNEK-A1-125', { bos: '1' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Örnek Kanal Fanı 125')
    expect(document.querySelector('[data-urun-foto]')).toBeNull()
    expect(document.querySelector('[data-komsu]')).not.toBeNull()
    expect(document.querySelector('[data-sag-kutu]')).not.toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'İlişkiler' }))
    expect(within(screen.getByRole('tabpanel', { name: 'İlişkiler' })).queryByText(/ORNEK-A2-160/)).toBeNull()
  })

  it('yeni: boş ürün formu (kayıt özeti, komşu, bant ve fotoğraf yok); örnek seri listesi okunduğundan Kaydet kullanılabilir; ?bos=1 aynı formu çizer', async () => {
    await ac('yeni')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yeni ürün')
    expect(document.querySelector('[data-kayit-ozet]')).toBeNull()
    expect(document.querySelector('[data-urun-foto]')).toBeNull()
    expect(document.querySelector('[data-bant="unopim"]')).toBeNull()
    expect(screen.queryByText(/Seri listesi okunamadı ya da boş/)).toBeNull()
    expect(screen.getByRole('button', { name: /^Kaydet$/ })).toBeTruthy()
    cleanup()
    await ac('yeni', { bos: '1' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yeni ürün')
  })

  it('olmayan SKU 404 (kayıt yok ayırt edilir); geçersiz dil 404', async () => {
    await expect(ac('ORNEK-YOK-1')).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(ac('ORNEK-A1-125', {}, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('yazma eylemleri: ölçüm yolunda hiçbir şey yazılmaz', () => {
  it('kaydet ve ekle sabit "kayıt yapılamadı" döner (kilitler açıkken); üretimde ya da yerel olmayan hostta 404', async () => {
    expect(await olcumKaydetUrun()).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(await olcumEkleUrun()).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    vi.stubEnv('NODE_ENV', 'production')
    await expect(olcumKaydetUrun()).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(olcumEkleUrun()).rejects.toThrow('NEXT_NOT_FOUND')
    vi.stubEnv('NODE_ENV', 'development')
    durum.host = 'yeni.venthub.com.tr'
    await expect(olcumKaydetUrun()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('olcumSeriEkle (URN-409): kilitler açıkken sahte `ekle` döner ve hiçbir yere yazmaz; marka adı verilirse marka_islem ekle, verilmezse secili; üretimde 404', async () => {
    const mevcut = await olcumSeriEkle({ ad_tr: ' Deneme Serisi ', kategori_id: 'k', marka_id: 'm', marka_ad: null, aciklama_tr: null })
    expect(mevcut).toMatchObject({ ok: true, islem: 'ekle', ad: 'Deneme Serisi', markaIslem: 'secili' })
    const yeniMarka = await olcumSeriEkle({ ad_tr: 'Deneme', kategori_id: 'k', marka_id: null, marka_ad: 'Yeni Marka', aciklama_tr: 'x' })
    expect(yeniMarka).toMatchObject({ ok: true, islem: 'ekle', markaIslem: 'ekle' })
    expect(await olcumSeriEkle('bozuk')).toMatchObject({ ok: true, islem: 'ekle', ad: 'Yeni seri' })
    vi.stubEnv('NODE_ENV', 'production')
    await expect(olcumSeriEkle({ ad_tr: 'x' })).rejects.toThrow('NEXT_NOT_FOUND')
    vi.stubEnv('NODE_ENV', 'development')
    durum.host = 'yeni.venthub.com.tr'
    await expect(olcumSeriEkle({ ad_tr: 'x' })).rejects.toThrow('NEXT_NOT_FOUND')
  })
})

describe('Teknik sekmesi türün alan listesi (URN-425)', () => {
  it('ORNEK-A1-125: duct-fans prototip listesinin 19 alanı boş olanlar dahil; "listede görünür" yalnız debi, basınç, ses; veritabanı karşılığı olmayan alan kapalı, diğer boş alan yazılabilir', async () => {
    await ac('ORNEK-A1-125')
    fireEvent.click(screen.getByRole('tab', { name: 'Teknik' }))
    expect(document.querySelectorAll('[data-teknik]')).toHaveLength(19)
    const etiket = (id: string): string => document.querySelector(`[data-teknik="${id}"] label`)?.textContent ?? ''
    // "listede görünür" etiket metnine eklenmez, DS `ek` özelliğiyle ("· " + ek) verilir (prototip urun-mantik.js:32).
    expect(etiket('max_delivery_m3h')).toMatch(/^Debi.*· listede görünür$/)
    expect(etiket('max_static_pressure_pa')).toMatch(/^Basınç.*· listede görünür$/)
    expect(etiket('ses')).toMatch(/^Ses basıncı Lp.*· listede görünür$/)
    expect(etiket('guc')).not.toContain('listede görünür')
    // Seçim alanları (Faz, Motor) açılır liste; boş girdide prototipin örnek ipucu yer tutucudur (Yalıtım: "sınıf F").
    for (const id of ['faz', 'motor']) expect(document.querySelector(`[data-teknik="${id}"] input[type="text"]`), id).toBeNull()
    expect(document.querySelector('[data-teknik="faz"]')?.textContent).toContain('–')
    expect(document.querySelector<HTMLInputElement>('[data-teknik="yalitim"] input')?.placeholder).toBe('sınıf F')
    // sesLw, omur ve sec canlı katalog_ozellik karşılığıyla açıktır (kapalı değil).
    for (const id of ['sesLw', 'omur', 'sec']) expect(document.querySelector(`[data-teknik="${id}"] [data-alan-kapali]`), id).toBeNull()
    for (const id of ['besleme', 'olcu']) expect(document.querySelector(`[data-teknik="${id}"] [data-alan-kapali]`), id).not.toBeNull()
    expect(document.querySelector('[data-teknik="guc"] [data-alan-kapali]')).toBeNull()
    expect(document.querySelector('[data-teknik="guc"] input:not([disabled])')).not.toBeNull()
    expect(document.querySelector('[data-teknik="ses"] input:not([disabled])')).not.toBeNull()
  })
})
