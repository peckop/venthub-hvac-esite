import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UrunlerSayfasi from './page'

/** TSR-259: panel › Ürünler (D1a okuma). Ağ yok: Supabase, kapı ve yönlendirme sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => yonlendir,
  usePathname: () => '/tr/panel/urunler',
}))
// `pu.henuz-acik-degil` ve `pu.d-arsiv` Satış PR'ı #3720 ile sözlüğe girer; `liste.*` kalıp anahtarları da site-ek'te henüz yok.
// Birleşene dek testte metin elle verilir (anahtar adı değil, görünen metin sınanır).
vi.mock('./metin-dilden', async (onceki) => {
  const gercek = await onceki<typeof import('./metin-dilden')>()
  const ek: Record<string, Record<string, string>> = {
    tr: { 'pu.henuz-acik-degil': 'Henüz açık değil', 'pu.d-arsiv': 'Arşiv', 'liste.okunamadi': 'Liste okunamadı.', 'liste.yetkisiz': 'Bu listeyi görme yetkiniz yok.', 'liste.yukleniyor': 'Liste yükleniyor…', 'liste.toplu-kismen': 'Başarılı {ok}, hatalı {hata}.', 'liste.excel': 'Excel indir', 'liste.excel-secili': 'Excel (seçili)', 'liste.ozet-tablo': 'Özet tablo', 'liste.bos-deger': 'Boş', 'liste.ozet-yok': 'Özet yok', 'liste.ozet-sutun': 'Sütun', 'liste.ozet-n': 'Kayıt sayısı', 'lk.acilis': 'Açılış görünümü', 'bk.urun-baslik': 'Henüz ürün yok', 'bk.alt': 'Kayıt yok. Başlamak için bir yol seçin.', 'bk.k-urun-yeni': 'Elle ekleyin', 'bk.k-urun-yeni-m': 'Ürün kodunu, adını, birimini ve fiyatını girin.', 'tk.hizli': 'Ürün ekle', 'bk.k-aktar-stok': "Excel'den içe aktarın", 'bk.k-aktar-stok-m': 'Ürün listesini kod, ad, birim ve fiyatla bir kerede yükleyin.', 'pu.ice': 'İçe aktar', 'bk.k-fiyatlar': 'Fiyat listesinden', 'bk.k-fiyatlar-m': 'Fiyat listesini yükleyin; ürünler fiyatlarıyla açılır.', 'bk.k-fiyatlar-d': 'Fiyatlara git' },
    en: { 'pu.henuz-acik-degil': 'Not available yet', 'pu.d-arsiv': 'Archived', 'liste.okunamadi': 'The list could not be read.', 'liste.yetkisiz': 'You cannot view this list.', 'liste.yukleniyor': 'Loading…', 'liste.toplu-kismen': '{ok} ok, {hata} failed.', 'liste.excel': 'Excel', 'liste.excel-secili': 'Excel (selected)', 'liste.ozet-tablo': 'Summary table', 'liste.bos-deger': 'Empty', 'liste.ozet-yok': 'No summary', 'liste.ozet-sutun': 'Column', 'liste.ozet-n': 'Count' },
  }
  return { ...gercek, urunMetniDilden: (dil: 'tr' | 'en') => ({ ...gercek.urunMetniDilden(dil), ...ek[dil] }) }
})

const KIRACI = '11111111-1111-4111-8111-111111111111'
const SERI_ID = '22222222-2222-4222-8222-222222222222'

interface RpcYaniti {
  data?: unknown
  error?: { code?: string } | null
}

function sahteIstemci(yanit: RpcYaniti, opsiyon: { kiraci?: string | null; seriler?: unknown[] } = {}) {
  const rpc = vi.fn<(ad: string, arguman?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>>(async () => ({ data: yanit.data ?? null, error: yanit.error ?? null }))
  const kiraci = opsiyon.kiraci === undefined ? KIRACI : opsiyon.kiraci
  const istemci = {
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
      getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
    },
    rpc,
    from: ((): unknown => ({ select: () => ({ order: async () => ({ data: opsiyon.seriler ?? [{ id: SERI_ID, ad_tr: 'Lineo', durum: 'yayinda' }], error: null }) }) })) as () => unknown,
  }
  return { istemci, rpc }
}

const satir = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `m-${n}`, sku: `SKU-${n}`, model_kodu: `VRT-${n}`, ad_tr: `Fan ${n}`, ad_en: `Fan EN ${n}`, aile_id: SERI_ID, aile_ad_tr: 'Lineo', marka_ad: 'Vortice',
  durum: 'yayinda', teklif_modu: true, kdv_orani: 20, kaynak: 'unopim', guncelleme: '2026-12-01T00:00:00Z', gorsel_sayisi: 1, stok_adedi: null,
  fiyat: { min: null, max: null, para_birimi: null }, ...ek,
})
const sayfa = (satirlar: unknown[], toplam = satirlar.length): RpcYaniti => ({ data: { toplam, sayfa: 1, boyut: 50, satirlar } })

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir, sonra tek ağaç çizilir. */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseBul(dugum: ReactNode): ReactElement<{ fallback?: ReactNode }> | null {
  if (!isValidElement(dugum)) return null
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) return el
  for (const c of Children.toArray(el.props.children)) {
    const r = suspenseBul(c)
    if (r !== null) return r
  }
  return null
}

async function ac(yanit: RpcYaniti, opsiyon: { kiraci?: string | null; seriler?: unknown[] } = {}, sorgu: Record<string, string> = {}, lang = 'tr') {
  const { istemci, rpc } = sahteIstemci(yanit, opsiyon)
  istemciFabrikasi.mockResolvedValue(istemci)
  const el = await UrunlerSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })
  render(await coz(el))
  return rpc
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  yonlendir.replace.mockReset()
  yonlendir.refresh.mockReset()
  localStorage.clear()
})
afterEach(() => cleanup())

describe('ürünler sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz (UL-1)', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(UrunlerSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('yükleniyor (UL-85): veri bölümü Suspense içinde, yedek pu.yukleniyor etiketli liste iskeleti; başlık hemen gelir', async () => {
    const { istemci } = sahteIstemci(sayfa([satir(1)]))
    istemciFabrikasi.mockResolvedValue(istemci)
    const el = await UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })
    const sinir = suspenseBul(el)
    expect(sinir).not.toBeNull()
    render(<>{sinir?.props.fallback}</>)
    expect(screen.getByLabelText('Katalog yükleniyor…')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(istemci.rpc).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac(sayfa([]), {}, {}, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('dolu: başlık, alt metin, varsayılan sütunlar, rozetler, Model hücresi; maliyet sütunu YOK (UL-2, 9-21, 26-27)', async () => {
    const rpc = await ac(sayfa([satir(1), satir(2, { durum: 'taslak', gorsel_sayisi: 0, teklif_modu: false, fiyat: { min: 1250, max: 1250, para_birimi: 'TRY' } })]))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ürünler')
    expect(screen.getByText(/Bütün ürün kayıtları/)).toBeTruthy()
    const tablo = screen.getByRole('table')
    const basliklar = within(tablo).getAllByRole('columnheader').map((h) => h.textContent ?? '')
    for (const ad of ['Model', 'Seri', 'Tür', 'Durum', 'Fiyat (KDV dahil)']) expect(basliklar.some((b) => b.includes(ad)), ad).toBe(true)
    expect(basliklar.some((b) => /Maliyet|Cost/.test(b))).toBe(false)
    expect(within(tablo).getByText('Fan 1')).toBeTruthy()
    expect(within(tablo).getByText('VRT-1')).toBeTruthy()
    expect(within(tablo).getAllByText('Yalnız teklif').length).toBe(1)
    expect(within(tablo).getAllByText('Fotoğrafsız').length).toBe(1)
    expect(within(tablo).getAllByText('Gizli').length).toBe(1)
    expect(within(tablo).getAllByText('Henüz açık değil').length).toBeGreaterThanOrEqual(2)
    expect(within(tablo).getByText('₺1.250')).toBeTruthy()
    // Fiyatı olmayan satırda tutar uydurulmaz: "tanımlı değil" hücresi (—).
    expect(within(tablo).getAllByText('—').length).toBeGreaterThanOrEqual(1)
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('katalog_panel_model_liste', expect.objectContaining({ p_tenant: KIRACI, p_boyut: 50, p_sayfa: 1, p_sirala: 'ad', p_yon: 'asc' }))
    // Süzgeçsiz çağrıda boş (null) süzgeç parametreleri hiç gönderilmez; kaynak ve teklif modu bu ekranda süzgeç değildir.
    const arg = rpc.mock.calls[0]?.[1] as unknown as Record<string, unknown>
    for (const ad of ['p_ara', 'p_durum', 'p_kaynak', 'p_aile_id', 'p_fotosuz', 'p_teklif_modu']) expect(Object.hasOwn(arg, ad), ad).toBe(false)
  })

  it('üst eylemler ve kayıt çubuğu devre dışı ve işlevsiz; Kayıtlı yazar; dolu kiremit düğme yok (UL-8, 74-76)', async () => {
    await ac(sayfa([satir(1)]))
    for (const ad of ['Yeni ürün', 'İçe aktar', 'Dışa aktar', 'Kaydet']) {
      const dugme = screen.getByRole('button', { name: ad })
      expect((dugme as HTMLButtonElement).disabled, ad).toBe(true)
      expect(dugme.getAttribute('aria-disabled'), ad).toBe('true')
      expect(dugme.getAttribute('title'), ad).toBe('Henüz açık değil')
    }
    expect(screen.getByText('Kayıtlı')).toBeTruthy()
    expect((screen.getByRole('button', { name: /Değişiklikleri geri al/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('süzgeç düğmeleri ARAÇ ÇUBUĞUNDA (Durum, Seri); sol blokta Grup/Tür/Marka/Fiyat/Stok başlıkları "Henüz açık değil" (UL-35, 38-41, 44)', async () => {
    await ac(sayfa([satir(1)]))
    expect(screen.getByRole('button', { name: /^Durum/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Seri/ })).toBeTruthy()
    const rail = screen.getByRole('complementary', { name: /Süzgeç/ })
    for (const baslik of ['Grup', 'Marka', 'Fiyat aralığı', 'Stok']) expect(within(rail).getByText(baslik), baslik).toBeTruthy()
    expect(within(rail).getAllByText('Henüz açık değil').length).toBeGreaterThanOrEqual(5)
    fireEvent.click(screen.getByRole('button', { name: /^Durum/ }))
    for (const ad of ['Hepsi', 'Görünür', 'Gizli', 'Fotoğrafsız', 'Arşiv']) expect(screen.getByRole('menuitem', { name: new RegExp(ad) }), ad).toBeTruthy()
    fireEvent.click(screen.getByRole('menuitem', { name: /Fotoğrafsız/ }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/urunler?lk-s-durum=fotosuz', { scroll: false })
  })

  it('seviye seçici: Model seçili; Seri\'ye basınca Model kalır ve "Henüz açık değil" yazar (UL-6)', async () => {
    await ac(sayfa([satir(1)]))
    expect(screen.getByRole('tab', { name: 'Model' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: 'Seri' }))
    expect(screen.getByRole('tab', { name: 'Model' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getAllByRole('status').some((e) => (e.textContent ?? '').includes('Henüz açık değil'))).toBe(true)
    expect(screen.getByText('Fan 1')).toBeTruthy()
  })

  it('adres süzgeçleri beyaz listeden geçer: bozuk durum ve seri RPC\'ye gitmez; geçerli olanlar gider (UL-48..57)', async () => {
    const rpc = await ac(sayfa([satir(1)]), {}, { 'lk-s-durum': 'zzz', 'lk-s-seri': 'abc', 'lk-q': 'lineo', 'lk-o': 'stok:azalan', foo: 'bar' })
    expect(rpc).toHaveBeenCalledWith('katalog_panel_model_liste', expect.objectContaining({ p_ara: 'lineo', p_sirala: 'ad', p_yon: 'asc' }))
    const arg1 = rpc.mock.calls[0]?.[1] as unknown as Record<string, unknown>
    for (const ad of ['p_durum', 'p_fotosuz', 'p_aile_id']) expect(Object.hasOwn(arg1, ad), ad).toBe(false)
    cleanup()
    const rpc2 = await ac(sayfa([satir(1)]), {}, { 'lk-s-durum': 'arsiv', 'lk-s-seri': SERI_ID, 'lk-o': 'ad:azalan', 'lk-p': '2' })
    expect(rpc2).toHaveBeenCalledWith('katalog_panel_model_liste', expect.objectContaining({ p_durum: 'arsiv', p_aile_id: SERI_ID, p_yon: 'desc', p_sayfa: 2 }))
  })

  it('hiç kayıt yok (süzgeçsiz): başlangıç kartları, tablo yok; üç kart da devre dışı (UL-88, 89)', async () => {
    await ac(sayfa([], 0))
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    const kartlar = within(document.querySelector('[data-baslangic]') as HTMLElement).getAllByRole('button')
    expect(kartlar.map((k) => k.textContent)).toEqual(['Ürün ekle', 'İçe aktar', 'Fiyatlara git'])
    for (const k of kartlar) expect((k as HTMLButtonElement).disabled).toBe(true)
  })

  it('süzgeç sonucu boş: "Süzgece uyan satır yok." ve "Süzgeci temizle"; başlangıç kartları DEĞİL (UL-90)', async () => {
    await ac(sayfa([], 0), {}, { 'lk-q': 'yokboylebirsey' })
    expect(screen.getByText('Süzgece uyan satır yok.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Süzgeci temizle' })).toBeTruthy()
    expect(document.querySelector('[data-baslangic]')).toBeNull()
  })

  it('okunamadı (RPC hatası): ayrı hata satırı + Yeniden dene; "kayıt yok" ve tablo YOK (UL-86)', async () => {
    await ac({ error: { code: 'XX000' } })
    expect(screen.getByRole('alert').textContent).toContain('okunamadı')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('Süzgece uyan satır yok.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Tekrar|Yeniden/ }))
    expect(yonlendir.refresh).toHaveBeenCalledTimes(1)
  })

  it('yetkisiz (RPC 42501): ayrı yetki metni; liste ve eylemler çizilmez (UL-87)', async () => {
    await ac({ error: { code: '42501' } })
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('belirteçte kiracı yok: RPC ÇAĞRILMAZ, yetkisiz (UL-50)', async () => {
    const rpc = await ac(sayfa([satir(1)]), { kiraci: null })
    expect(rpc).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
  })

  it('İngilizce: ad EN sözlükten ve ad_en ile (UL-9, 63)', async () => {
    await ac(sayfa([satir(1)]), {}, {}, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Products')
    expect(within(screen.getByRole('table')).getByText('Fan EN 1')).toBeTruthy()
  })

  it('satır tıklaması hızlı bakış açar; özet Tür/Marka/Fiyat/Stok/Sitede; boş alan "Henüz açık değil"; Teklife ve Aç devre dışı (UL-62..68, 73)', async () => {
    await ac(sayfa([satir(1)]))
    fireEvent.click(within(screen.getByRole('table')).getByText('Fan 1'))
    const bakis = await screen.findByRole('dialog', {}, { timeout: 2000 })
    const metin = bakis.textContent ?? ''
    for (const parca of ['Tür', 'Marka', 'Vortice', 'Fiyat', 'Stok', 'Sitede', 'Görünür', 'Henüz açık değil']) expect(metin, parca).toContain(parca)
    // Sahte yeşili önlemek için düğmeler ADIYLA aranır: "Teklife" devre dışı; "Aç" etkin ve ürün kartına gider (TSR-260).
    const teklife = within(bakis).getByRole('button', { name: /^Teklife/ }) as HTMLButtonElement
    expect(teklife.disabled).toBe(true)
    expect(teklife.textContent).toContain('Henüz açık değil')
    const acDugme = within(bakis).getByRole('button', { name: /^Aç/ }) as HTMLButtonElement
    expect(acDugme.disabled).toBe(false)
    expect(acDugme.textContent).not.toContain('Henüz açık değil')
    fireEvent.click(acDugme)
    expect(yonlendir.push).toHaveBeenCalledWith('/tr/panel/urunler/SKU-1')
  })

  it('arama ya da süzgeç etkinken tek "Süzgeçleri temizle" bağlantısı; etkin değilse çizilmez (UL-45)', async () => {
    await ac(sayfa([satir(1)]))
    expect(screen.queryByRole('button', { name: 'Süzgeçleri temizle' })).toBeNull()
    cleanup()
    await ac(sayfa([satir(1)]), {}, { 'lk-q': 'fan' })
    expect(screen.getAllByRole('button', { name: 'Süzgeçleri temizle' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Süzgeçleri temizle' }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/urunler', { scroll: false })
    cleanup()
    await ac(sayfa([satir(1)]), {}, { 'lk-s-durum': 'arsiv' })
    expect(screen.getAllByRole('button', { name: 'Süzgeçleri temizle' })).toHaveLength(1)
  })

  it('boş katalogda arama kutusu ve seviye seçici yine çizilir; tablo ve sol sütun yok; bk.* metinleri (UL-88)', async () => {
    await ac(sayfa([], 0))
    expect(screen.getByRole('searchbox')).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Model' })).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('complementary', { name: /Süzgeç/ })).toBeNull()
    const bolum = document.querySelector('[data-baslangic]') as HTMLElement
    expect(within(bolum).getByRole('heading', { name: 'Henüz ürün yok' })).toBeTruthy()
    for (const metin of ['Kayıt yok. Başlamak için bir yol seçin.', 'Elle ekleyin', 'Ürün ekle', "Excel'den içe aktarın", 'İçe aktar', 'Fiyat listesinden', 'Fiyatlara git']) expect(within(bolum).getByText(metin), metin).toBeTruthy()
  })

  it('sol blokta kayıtlı görünüm, açılış görünümü, grup/tür/marka/fiyat/stok/grupla/özet/indir öğeleri GERÇEKTEN devre dışı (UL-47, 60, 61)', async () => {
    await ac(sayfa([satir(1)]))
    const rail = screen.getByRole('complementary', { name: /Süzgeç/ })
    for (const baslik of ['Görünüm olarak kaydet', 'Açılış görünümü', 'Grup', 'Marka', 'Fiyat aralığı', 'Stok']) expect(within(rail).getByText(baslik), baslik).toBeTruthy()
    const dugmeler = within(rail).getAllByRole('button', { name: 'Henüz açık değil' }) as HTMLButtonElement[]
    expect(dugmeler.length).toBeGreaterThanOrEqual(10)
    for (const d of dugmeler) {
      expect(d.disabled).toBe(true)
      expect(d.getAttribute('aria-disabled')).toBe('true')
    }
  })

  it('seri okuması hata verirse Seri süzgeç düğmesi kaybolmaz: "Henüz açık değil" seçeneğiyle kalır; liste çizilir', async () => {
    const { istemci } = sahteIstemci(sayfa([satir(1)]))
    istemci.from = (): unknown => ({ select: () => ({ order: async () => ({ data: null, error: { code: 'XX000' } }) }) })
    istemciFabrikasi.mockResolvedValue(istemci)
    render(await coz(await UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })))
    expect(within(screen.getByRole('table')).getByText('Fan 1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Seri/ }))
    // "Hepsi" ile çakışmayan AYRI satır: yalnız "Hepsi" işaretli görünür; bilgi satırı seçilemez (tıklanınca adres değişmez).
    const bilgi = screen.getByRole('menuitem', { name: /Henüz açık değil/ })
    expect(bilgi).toBeTruthy()
    expect(screen.getAllByRole('menuitem', { name: /✓/ })).toHaveLength(1)
    yonlendir.replace.mockClear()
    fireEvent.click(bilgi)
    expect(yonlendir.replace).not.toHaveBeenCalled()
  })

  it('seri sayısı gerçekten sıfırsa Seri süzgeç düğmesi ve "Henüz açık değil" yazısı hiç çıkmaz', async () => {
    const { istemci } = sahteIstemci(sayfa([satir(1)]), { seriler: [] })
    istemciFabrikasi.mockResolvedValue(istemci)
    render(await coz(await UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })))
    expect(within(screen.getByRole('table')).getByText('Fan 1')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Seri/ })).toBeNull()
  })

  it('küçük resim kutusu (UL-10) boş çizilir; Maliyet ve Ürün kodu (SKU) sütunları sütun panelinde; maliyet verisi uydurulmaz (UL-18)', async () => {
    await ac(sayfa([satir(1)]))
    expect(document.querySelector('[data-dt-gorsel-kutu]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Sütunlar/ }))
    const panel = await screen.findByRole('dialog', {}, { timeout: 2000 })
    for (const ad of ['Maliyet', 'Ürün kodu']) expect(within(panel).getByText(ad), ad).toBeTruthy()
    // Maliyet sütunu varsayılan gizli: tabloda başlığı yok, hiçbir hücrede maliyet tutarı yok.
    expect(within(screen.getByRole('table')).queryByRole('columnheader', { name: /Maliyet/ })).toBeNull()
  })

  it('"Mağazanın" ve "Üst gizli" rozetleri veri gelene dek çizilmez (UL-30, 31)', async () => {
    await ac(sayfa([satir(1, { kaynak: 'panel' })]))
    expect(screen.queryByText(/Firmanın|Mağazanın|Üst seviye gizli/)).toBeNull()
  })
})

describe('kaynak taraması (UL-1, 50, 56)', () => {
  const klasor = path.dirname(fileURLToPath(import.meta.url))
  const kaynak = readFileSync(path.join(klasor, 'page.tsx'), 'utf8')
  const okuma = readFileSync(path.join(klasor, '../../../../../lib/panel/urunler/okuma.ts'), 'utf8')
  const kiraci = readFileSync(path.join(klasor, '../../../../../lib/panel/urunler/kiraci.ts'), 'utf8')

  it('sayfa ilk satırda kapıyı çağırır; service_role, console, yazma RPC\'si yok; kiracı yalnız app_metadata', () => {
    const govde = kaynak.slice(kaynak.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
    for (const dosya of [kaynak, okuma, kiraci]) {
      expect(dosya).not.toMatch(/service_role|console\./)
      expect(dosya).not.toMatch(/user_metadata|raw_user_meta_data/)
    }
    expect(okuma).not.toMatch(/\.(insert|update|upsert|delete)\(/)
    expect(okuma.match(/katalog_panel_model_(?!liste)\w+/g) ?? []).toEqual([])
  })
})
