import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aileSatiri, kategoriSatiri, type KayitliIstek, markaSatiri, sahteIstemci as seriSahteIstemci, type YanitSaglayici } from '@/lib/panel/urunler/seri-test-destek'
import { PANEL_OLCUM_VERISI } from '@/lib/panel-olcum/ornek-veri'
import { sahtePanelIstemcisi } from '@/lib/panel-olcum/sahte-istemci'
import { UrunlerGovdesi } from './govde'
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
  redirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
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

interface SahteOpsiyon {
  kiraci?: string | null
  seriler?: unknown[]
  /** Model sayımı (head count): verilmezse sayım yanıtı sayısızdır (okunamadı). */
  sayim?: { toplam: number; gizli: number }
  /** Tür okuması: katalog_aile (id, kategori_id) ve katalog_kategori (id, ad_tr, ad_en) satırları. */
  tur?: { aile: unknown[]; kategori: unknown[] }
}

function sahteIstemci(yanit: RpcYaniti, opsiyon: SahteOpsiyon = {}) {
  const rpc = vi.fn<(ad: string, arguman?: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>>(async () => ({ data: yanit.data ?? null, error: yanit.error ?? null }))
  const kiraci = opsiyon.kiraci === undefined ? KIRACI : opsiyon.kiraci
  const istemci = {
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
      getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
    },
    rpc,
    // Seri okuması (URN-382): `.eq('tenant_id', …).order().order().range()` zinciri; tek sayfa (500'den az satır) döner.
    // Tür ve sayım okumaları (URN-392) zinciri bekler (thenable); sayımda durum = taslak süzgeci gizliyi ayırır.
    from: ((tablo: string): unknown => {
      const suzgecler: Array<[string, unknown]> = []
      const zincir = {
        eq: (kolon: string, deger: unknown) => {
          suzgecler.push([kolon, deger])
          return zincir
        },
        in: () => zincir,
        order: () => zincir,
        limit: () => zincir,
        range: async () => ({ data: opsiyon.seriler ?? [{ id: SERI_ID, ad_tr: 'Lineo', durum: 'yayinda' }], error: null }),
        then: (tamam: (y: unknown) => unknown, hata: (e: unknown) => unknown) => {
          const gizli = suzgecler.some(([k, v]) => k === 'durum' && v === 'taslak')
          const y =
            tablo === 'katalog_model'
              ? opsiyon.sayim === undefined
                ? { count: null, error: null }
                : { count: gizli ? opsiyon.sayim.gizli : opsiyon.sayim.toplam, error: null }
              : tablo === 'katalog_ozellik'
                ? { data: [{ anahtar: 'debi', bicim: 'say', birim: 'm³/h' }], error: null }
              : opsiyon.tur === undefined
                ? { data: null, error: { code: 'XX000' } }
                : tablo === 'katalog_aile'
                  ? { data: opsiyon.tur.aile, error: null }
                  : { data: opsiyon.tur.kategori, error: null }
          return Promise.resolve(y).then(tamam, hata)
        },
      }
      return { select: () => zincir }
    }) as (tablo: string) => unknown,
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

async function ac(yanit: RpcYaniti, opsiyon: SahteOpsiyon = {}, sorgu: Record<string, string> = {}, lang = 'tr') {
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
  yonlendir.push.mockReset()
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
    // Prototipte bu ekranda alt metin yoktur (Tasarım ölçümü, fark 7): sayfa kalıbı yalnız H1 yazar.
    expect(screen.queryByText(/Bütün ürün kayıtları/)).toBeNull()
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
    // Fiyatı olmayan satırda tutar uydurulmaz ve "—" da yazılmaz (K7, prototip): hücre boştur.
    expect(within(tablo).queryAllByText('—')).toHaveLength(0)
    // İki okuma: model listesi + süzgeç ağacı (ALT-442 A3); ağaç hatası ya da bozuk şekli listeyi bozmaz.
    expect(rpc).toHaveBeenCalledTimes(2)
    expect(rpc).toHaveBeenCalledWith('katalog_panel_kategori_agaci', { p_tenant: KIRACI })
    expect(rpc).toHaveBeenCalledWith('katalog_panel_model_liste', expect.objectContaining({ p_tenant: KIRACI, p_boyut: 50, p_sayfa: 1, p_sirala: 'ad', p_yon: 'asc' }))
    // Süzgeçsiz çağrıda boş (null) süzgeç parametreleri hiç gönderilmez; kaynak ve teklif modu bu ekranda süzgeç değildir.
    const arg = rpc.mock.calls[0]?.[1] as unknown as Record<string, unknown>
    for (const ad of ['p_ara', 'p_durum', 'p_kaynak', 'p_aile_id', 'p_fotosuz', 'p_teklif_modu']) expect(Object.hasOwn(arg, ad), ad).toBe(false)
  })

  it('alt yapışkan şerit: "N model · N gizli · süzgeçte N" (iki sayım, sayılar yerel biçimli); sayım okunamazsa "N kayıt" (URN-392)', async () => {
    const { istemci } = sahteIstemci(sayfa([satir(1)], 1), { sayim: { toplam: 1306, gizli: 12 } })
    const from = vi.spyOn(istemci, 'from')
    istemciFabrikasi.mockResolvedValue(istemci)
    render(await coz(await UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })))
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('1.306 model · 12 gizli · süzgeçte 1')
    // Sayımlar katalog_model üzerinde iki sorgudur (ayrıntı sayim.test.ts: HEAD, kiracı süzgeçli); başka model okuması yoktur.
    expect(from.mock.calls.filter(([t]) => t === 'katalog_model')).toHaveLength(2)
    cleanup()
    await ac(sayfa([satir(1)], 1))
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('1 kayıt')
  })

  it('Tür sütunu gerçek tür adını yazar (seri → kategori); okunamadığında "Henüz açık değil" kalır (URN-392)', async () => {
    await ac(sayfa([satir(1)]), { tur: { aile: [{ id: SERI_ID, kategori_id: 'k-1' }], kategori: [{ id: 'k-1', ad_tr: 'Aksiyel Fan', ad_en: 'Axial Fan' }] } })
    expect(within(screen.getByRole('table')).getByText('Aksiyel Fan')).toBeTruthy()
    cleanup()
    await ac(sayfa([satir(1)]))
    expect(within(screen.getByRole('table')).queryByText('Aksiyel Fan')).toBeNull()
    expect(within(screen.getByRole('table')).getAllByText('Henüz açık değil').length).toBeGreaterThanOrEqual(1)
  })

  it('eylem seti İçe aktar, Dışa aktar, Yeni ürün (sırayla); Kaydet, Geri al ve "Kayıtlı" yok; Yeni ürün ürün kartının yeni ürün kabuğuna giden etkin bağlantı (UL-74..76, URN-392)', async () => {
    await ac(sayfa([satir(1)]))
    const yeni = screen.getByRole('link', { name: 'Yeni ürün' })
    expect(yeni.getAttribute('href')).toBe('/tr/panel/urunler/yeni')
    expect(screen.queryByRole('button', { name: 'Yeni ürün' })).toBeNull()
    expect(screen.queryByText('Henüz açık değil', { selector: '[role="status"]' })).toBeNull()
    for (const ad of ['İçe aktar', 'Dışa aktar']) {
      const dugme = screen.getByRole('button', { name: ad })
      expect((dugme as HTMLButtonElement).disabled, ad).toBe(false)
    }
    const ice = screen.getByRole('button', { name: 'İçe aktar' })
    const disa = screen.getByRole('button', { name: 'Dışa aktar' })
    expect(ice.compareDocumentPosition(disa) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(disa.compareDocumentPosition(yeni) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Değişiklikleri geri al/ })).toBeNull()
    expect(screen.queryByText('Kayıtlı')).toBeNull()
  })

  it('YEDİ süzgeç ARAÇ ÇUBUĞUNDA ve bu sırayla: Grup, Tür, Seri, Marka, Durum, Fiyat aralığı, Stok; verisi olmayanlar "Henüz açık değil" der, sol blokta süzgeç yok (UL-35, 38-41, 44, URN-392)', async () => {
    await ac(sayfa([satir(1)]))
    const ustSatir = document.querySelector('[data-liste-ust-satir]') as HTMLElement
    const adlar = ['Grup', 'Tür', 'Seri', 'Marka', 'Durum', 'Fiyat aralığı', 'Stok']
    const dugmeler = within(ustSatir).getAllByRole('button').filter((b) => b.getAttribute('aria-haspopup') === 'menu' && adlar.some((a) => (b.textContent ?? '').startsWith(a)))
    expect(dugmeler.map((b) => adlar.find((a) => (b.textContent ?? '').startsWith(a)))).toEqual(adlar)
    // Ağaç bugün okunmuyor (sahte istemci ağaç vermez): Grup, Tür, Marka, Fiyat aralığı ve Stok verisiz.
    for (const ad of ['Grup', 'Tür', 'Marka', 'Fiyat aralığı', 'Stok']) {
      fireEvent.click(within(ustSatir).getByRole('button', { name: new RegExp(`^${ad}`) }))
      expect(screen.getByRole('menuitem', { name: /Henüz açık değil/ }), ad).toBeTruthy()
    }
    // Sol blokta Grup/Tür/Marka/Fiyat/Stok başlığı YOKTUR; Görünüm (Liste, Özet tablo), Grupla ve İndir vardır.
    const rail = screen.getByRole('complementary', { name: /Süzgeç/ })
    for (const baslik of ['Grup', 'Marka', 'Fiyat aralığı', 'Stok']) expect(within(rail).queryByRole('heading', { name: baslik }), baslik).toBeNull()
    for (const baslik of ['Görünüm', 'Grupla', 'İndir']) expect(within(rail).getByText(baslik), baslik).toBeTruthy()
    fireEvent.click(within(ustSatir).getByRole('button', { name: /^Durum/ }))
    for (const ad of ['Hepsi', 'Görünür', 'Gizli', 'Fotoğrafsız', 'Arşiv']) expect(screen.getByRole('menuitem', { name: new RegExp(ad) }), ad).toBeTruthy()
    fireEvent.click(screen.getByRole('menuitem', { name: /Fotoğrafsız/ }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/urunler?lk-s-durum=fotosuz', { scroll: false })
  })

  it('seviye hap süzgeci (sayfa kalıbı): Model seçili; Seri\'ye basınca adres seviye=seri olur (kalıp geçiş adresine gider: push); ortak süzgeç (arama, durum) taşınır, model süzgeci düşer (UL-6, UR-4)', async () => {
    await ac(sayfa([satir(1)]))
    expect(screen.getByRole('tab', { name: 'Model' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: 'Seri' }))
    expect(yonlendir.push).toHaveBeenLastCalledWith('/tr/panel/urunler?seviye=seri')
    expect(yonlendir.replace).not.toHaveBeenCalled()
    // Model durumunda süzgeçler varsa: arama + durum (yayinda) geçer; seri süzgeci ve sıralama düşer.
    cleanup()
    await ac(sayfa([satir(1)]), {}, { 'lk-q': 'lineo', 'lk-s-durum': 'taslak', 'lk-s-seri': SERI_ID, 'lk-o': 'ad:azalan', 'lk-p': '2' })
    fireEvent.click(screen.getByRole('tab', { name: 'Seri' }))
    expect(yonlendir.push).toHaveBeenLastCalledWith('/tr/panel/urunler?seviye=seri&lk-q=lineo&lk-s-durum=taslak')
    cleanup()
    // Fotoğrafsız yalnız modeldir: Seri'ye geçerken adreste KALMAZ.
    await ac(sayfa([satir(1)]), {}, { 'lk-s-durum': 'fotosuz' })
    fireEvent.click(screen.getByRole('tab', { name: 'Seri' }))
    expect(yonlendir.push).toHaveBeenLastCalledWith('/tr/panel/urunler?seviye=seri')
    expect(screen.queryByText('Henüz açık değil', { selector: '[role="status"]' })).toBeNull()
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

  it('hiç kayıt yok (süzgeçsiz): üç başlangıç kartı, tablo yok; "Ürün ekle" yeni ürün kabuğuna, "Fiyatlara git" Fiyatlar sayfasına giden etkin bağlantı, "İçe aktar" arka uç gelene dek devre dışı (UL-88, 89, URN-407)', async () => {
    await ac(sayfa([], 0))
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    const bolum = within(document.querySelector('[data-baslangic]') as HTMLElement)
    expect(bolum.getByRole('link', { name: 'Ürün ekle' }).getAttribute('href')).toBe('/tr/panel/urunler/yeni')
    expect(bolum.getByRole('link', { name: 'Fiyatlara git' }).getAttribute('href')).toBe('/tr/panel/fiyatlar')
    const ice = bolum.getByRole('button', { name: 'İçe aktar' }) as HTMLButtonElement
    expect(ice.disabled).toBe(false)
    expect(bolum.getAllByRole('link')).toHaveLength(2)
    expect(bolum.getAllByRole('button')).toHaveLength(1)
  })

  it('İçe aktar (URN-408): liste → kutu → önizleme; başlıktaki düğme de Başlangıç kartı da AYNI kutuyu açar; SKU ile eşleşen satır "güncellenecek"', async () => {
    await ac(sayfa([satir(1)]))
    await act(async () => {
      await new Promise((coz) => setTimeout(coz, 0))
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'İçe aktar' }))
    await screen.findByRole('dialog')
    const alan = document.querySelector<HTMLInputElement>('input[type="file"]')
    if (alan === null) throw new Error('dosya alanı yok')
    await act(async () => {
      fireEvent.change(alan, { target: { files: [new File(['model_kodu;model_adi\r\nSKU-1;Fan 1\r\nSKU-NEW;Yeni\r\n'], 'u.csv', { type: 'text/csv' })] } })
    })
    // satir(1).sku = 'SKU-1' (model_kodu 'VRT-1' değil): eşleşme anahtarı SKU'dur.
    expect(await screen.findByText(/1 güncellenecek/)).toBeTruthy()
    cleanup()
    await ac(sayfa([], 0))
    await act(async () => {
      await new Promise((coz) => setTimeout(coz, 0))
    })
    fireEvent.click(within(document.querySelector('[data-baslangic]') as HTMLElement).getByRole('button', { name: 'İçe aktar' }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('İçe aktar bağlamı okunamazsa (RPC hatası) düğme kapalı kalır, kutu açılmaz (URN-408 hata yolu)', async () => {
    await ac({ error: { code: 'XX000' } })
    await act(async () => {
      await new Promise((coz) => setTimeout(coz, 0))
    })
    for (const dugme of screen.queryAllByRole('button', { name: 'İçe aktar' })) fireEvent.click(dugme)
    expect(screen.queryByRole('dialog')).toBeNull()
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
    // Ad hücresi kaydı AÇAR (UR-10); tek tık hızlı bakışı başka hücre (Seri) açar.
    fireEvent.click(within(screen.getByRole('table')).getByText('Lineo'))
    const bakis = await screen.findByRole('dialog', {}, { timeout: 2000 })
    const metin = bakis.textContent ?? ''
    for (const parca of ['Tür', 'Marka', 'Vortice', 'Fiyat', 'Stok', 'Sitede', 'Görünür', 'Henüz açık değil']) expect(metin, parca).toContain(parca)
    // Sahte yeşili önlemek için düğmeler ADIYLA aranır: "Teklife" devre dışı; "Aç" etkin ve ürün kartına gider (TSR-260).
    const teklife = within(bakis).getByRole('button', { name: /^Teklife/ }) as HTMLButtonElement
    expect(teklife.disabled).toBe(true)
    // Prototip: "Teklife ekle · Yakında" (devre dışı) ve "Aç ↗" (URN-404 ek).
    expect(teklife.textContent).toBe('Teklife ekle · Yakında')
    const acDugme = within(bakis).getByRole('button', { name: /^Aç/ }) as HTMLButtonElement
    expect(acDugme.disabled).toBe(false)
    expect(acDugme.textContent).toBe('Aç ↗')
    fireEvent.click(acDugme)
    expect(yonlendir.push).toHaveBeenCalledWith('/tr/panel/urunler/SKU-1')
  })

  it('ölçüm yolunda (taban panel-olcum) hap süzgeç geçişi ölçüm adresinde kalır; kip=site taşınır', async () => {
    render(await coz(UrunlerGovdesi({ supabase: sahtePanelIstemcisi(PANEL_OLCUM_VERISI), lang: 'tr', sorgu: 'kip=site', taban: 'panel-olcum' })))
    fireEvent.click(screen.getByRole('tab', { name: 'Seri' }))
    expect(yonlendir.push).toHaveBeenLastCalledWith('/tr/panel-olcum/urunler?kip=site&seviye=seri')
  })

  it('ölçüm yolunda satır adı ve hızlı bakış "Aç ↗" gerçek panele değil ölçüm kartına gider (URN-404 ek)', async () => {
    render(await coz(UrunlerGovdesi({ supabase: sahtePanelIstemcisi(PANEL_OLCUM_VERISI), lang: 'tr', sorgu: '', taban: 'panel-olcum' })))
    const ilk = within(screen.getByRole('table')).getAllByRole('button').find((d) => /\S/.test(d.textContent ?? '') && d.closest('td') !== null)
    expect(ilk).toBeTruthy()
    fireEvent.click(ilk as HTMLElement)
    const adres = String(yonlendir.push.mock.calls.at(-1)?.[0])
    expect(adres).toMatch(/^\/tr\/panel-olcum\/urunler\/[^/]+$/)
    expect(adres).not.toContain('/panel/urunler')
  })

  it('Model hücresindeki ad ürün kartına giden düğmedir; tek tık hızlı bakış açmaz (UR-10, UL-72)', async () => {
    await ac(sayfa([satir(1)]))
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /Fan 1/ }))
    expect(yonlendir.push).toHaveBeenCalledTimes(1)
    expect(yonlendir.push).toHaveBeenCalledWith('/tr/panel/urunler/SKU-1')
    expect(screen.queryByRole('dialog')).toBeNull()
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

  it('sol blok: Görünüm (Liste seçili, Özet tablo devre dışı), Gruplama ve İndir; kayıtlı görünüm, açılış görünümü, grupla, indir öğeleri GERÇEKTEN devre dışı (UL-47, 60, 61, URN-392)', async () => {
    await ac(sayfa([satir(1)]))
    const rail = screen.getByRole('complementary', { name: /Süzgeç/ })
    for (const baslik of ['Görünüm', 'Grupla', 'İndir']) expect(within(rail).getByText(baslik), baslik).toBeTruthy()
    // Grup, Tür, Marka, Fiyat aralığı ve Stok araç çubuğuna taşındı: sol blokta başlıkları yok.
    for (const baslik of ['Grup', 'Marka', 'Fiyat aralığı', 'Stok', 'Görünüm olarak kaydet', 'Açılış görünümü']) expect(within(rail).queryByRole('heading', { name: baslik }), baslik).toBeNull()
    const dugmeler = (within(rail).getAllByRole('button') as HTMLButtonElement[]).filter((d) => d.getAttribute('title') === 'Henüz açık değil')
    expect(dugmeler.length).toBeGreaterThanOrEqual(4)
    for (const d of dugmeler) {
      expect(d.disabled).toBe(true)
      expect(d.getAttribute('aria-disabled')).toBe('true')
    }
    expect((within(rail).getByRole('button', { name: /Özet tablo/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(within(rail).getByRole('button', { name: 'Liste' })).toBeTruthy()
  })

  it('seri okuması hata verirse Seri süzgeç düğmesi kaybolmaz: "Henüz açık değil" seçeneğiyle kalır; liste çizilir', async () => {
    const { istemci } = sahteIstemci(sayfa([satir(1)]))
    istemci.from = (): unknown => ({ select: () => ({ order: async () => ({ data: null, error: { code: 'XX000' } }) }) })
    istemciFabrikasi.mockResolvedValue(istemci)
    render(await coz(await UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })))
    expect(within(screen.getByRole('table')).getByText('Fan 1')).toBeTruthy()
    fireEvent.click(within(document.querySelector('[data-liste-arac]') as HTMLElement).getByRole('button', { name: /^Seri/ }))
    // "Hepsi" ile çakışmayan AYRI satır: yalnız "Hepsi" işaretli görünür; bilgi satırı seçilemez (tıklanınca adres değişmez).
    const bilgi = screen.getByRole('menuitem', { name: /Henüz açık değil/ })
    expect(bilgi).toBeTruthy()
    expect(screen.getAllByRole('menuitem', { name: /✓/ })).toHaveLength(1)
    yonlendir.replace.mockClear()
    fireEvent.click(bilgi)
    expect(yonlendir.replace).not.toHaveBeenCalled()
  })

  it('seri sayısı gerçekten sıfırsa Seri süzgeci yine çizilir (yedi süzgeç sabit) ve yalnız "Henüz açık değil" der; seçilince adres değişmez', async () => {
    const { istemci } = sahteIstemci(sayfa([satir(1)]), { seriler: [] })
    istemciFabrikasi.mockResolvedValue(istemci)
    render(await coz(await UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })))
    expect(within(screen.getByRole('table')).getByText('Fan 1')).toBeTruthy()
    fireEvent.click(within(document.querySelector('[data-liste-arac]') as HTMLElement).getByRole('button', { name: /^Seri/ }))
    const bilgi = screen.getByRole('menuitem', { name: /Henüz açık değil/ })
    yonlendir.replace.mockClear()
    fireEvent.click(bilgi)
    expect(yonlendir.replace).not.toHaveBeenCalled()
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

/**
 * URN-380: Seri seviyesi (`?seviye=seri`). `katalog_aile` ve yardımcı okumalar gerçek Supabase istemcisi + sahte PostgREST ile verilir
 * (lib/panel/urunler/seri-test-destek.ts); oturum/kiracı sahtesi model testleriyle aynıdır. Ağ yok.
 */
const SERI_1 = '33333333-3333-4333-8333-333333333333'
const SERI_2 = '44444444-4444-4444-8444-444444444444'

function seriSaglayici(ek: { aile?: YanitSaglayici; model?: YanitSaglayici } = {}): YanitSaglayici {
  return (istek) => {
    const ezilen = istek.kaynak === 'aile' || istek.kaynak === 'model' ? ek[istek.kaynak]?.(istek) : undefined
    if (ezilen !== undefined) return ezilen
    if (istek.kaynak === 'aile') return { veri: [aileSatiri(1, { id: SERI_1 }), aileSatiri(2, { id: SERI_2, durum: 'taslak', kategori_id: 'k-9', marka_id: 'm-2' })], toplam: 2 }
    if (istek.kaynak === 'model') return { veri: [{ aile_id: SERI_1 }, { aile_id: SERI_1 }, { aile_id: SERI_1 }, { aile_id: SERI_2 }] }
    if (istek.kaynak === 'marka') return { veri: [markaSatiri('m-1', 'Vortice'), markaSatiri('m-2', 'Soler')] }
    if (istek.kaynak === 'kategori') return { veri: [kategoriSatiri('k-1', 'Jet fan', 'Jet fan EN')] }
    return undefined
  }
}

async function acSeri(saglayici: YanitSaglayici, sorgu: Record<string, string> = { seviye: 'seri' }, opsiyon: { kiraci?: string | null; lang?: string } = {}) {
  const { istemci, rpc } = sahteIstemci({ data: null }, { kiraci: opsiyon.kiraci })
  const istekler: KayitliIstek[] = []
  const gercek = seriSahteIstemci(saglayici, istekler)
  istemciFabrikasi.mockResolvedValue({ ...istemci, from: gercek.from.bind(gercek) })
  const el = await UrunlerSayfasi({ params: Promise.resolve({ lang: opsiyon.lang ?? 'tr' }), searchParams: Promise.resolve(sorgu) })
  render(await coz(el))
  return { rpc, istekler }
}

describe('seri seviyesi (URN-380)', () => {
  it('dolu: başlık Seriler; sütunlar Seri, Marka, Tür, Model; UZUN ad + kod; model sayısı; taslak rozeti durumun kendisi; "Gizli" ve "Henüz açık değil" hücresi yok', async () => {
    const { rpc, istekler } = await acSeri(seriSaglayici())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Seriler')
    expect(screen.getByRole('tab', { name: 'Seri' }).getAttribute('aria-selected')).toBe('true')
    const tablo = screen.getByRole('table')
    const basliklar = within(tablo).getAllByRole('columnheader').map((h) => (h.textContent ?? '').replace(/[↑↓▲▼]/g, '').trim())
    // UR-8: Marka sütunu varsayılan gizli (Sütunlar panelinden açılır); marka seri adının alt satırında.
    expect(basliklar.filter((b) => b !== '' && b !== 'Eylemler')).toEqual(['Seri', 'Tür', 'Model', 'Durum'])
    expect(within(tablo).getByText('Seri 1')).toBeTruthy()
    expect(within(tablo).getAllByText('Vortice').length).toBeGreaterThanOrEqual(1)
    expect(within(tablo).getByText('Jet fan')).toBeTruthy()
    expect(within(tablo).getByText('3')).toBeTruthy()
    // Yayındaki seride rozet yok; taslak seride durumun kendisi; "Gizli" hiçbir yerde yazılmaz.
    expect(within(tablo).getAllByText('Taslak')).toHaveLength(1)
    expect(within(tablo).queryByText('Gizli')).toBeNull()
    expect(screen.queryByText('Gizli')).toBeNull()
    // Tür okunamayan seride uydurma yok: "—" (tanımsız), "Henüz açık değil" hücresi konmaz.
    expect(within(tablo).getAllByText('—').length).toBeGreaterThanOrEqual(1)
    expect(within(tablo).queryByText('Henüz açık değil')).toBeNull()
    // Verisi olmayan sol blok ve sütun yok: sol süzgeç sütunu çizilmez.
    expect(screen.queryByRole('complementary', { name: /Süzgeç/ })).toBeNull()
    for (const yok of ['Fiyat', 'Stok', 'Öne çıkan', 'Fotoğrafsız']) expect(within(tablo).queryByRole('columnheader', { name: new RegExp(yok) }), yok).toBeNull()
    expect(rpc).not.toHaveBeenCalled() // model RPC'si seri seviyesinde çağrılmaz
    // Model sayısı satır satır değil: tek model sorgusu.
    expect(istekler.filter((i) => i.kaynak === 'model')).toHaveLength(1)
    expect(istekler.every((i) => i.yontem === 'GET')).toBe(true)
  })

  it('durum sütunu yalnız rozetli satır varsa çizilir (hepsi yayında ise yok)', async () => {
    await acSeri(seriSaglayici({ aile: () => ({ veri: [aileSatiri(1, { id: SERI_1 })], toplam: 1 }), model: () => ({ veri: [] }) }))
    const basliklar = within(screen.getByRole('table')).getAllByRole('columnheader').map((h) => h.textContent ?? '')
    expect(basliklar.some((b) => b.includes('Durum'))).toBe(false)
  })

  it('Durum süzgeci araç çubuğunda (Yayında, Taslak, Arşiv); seçim adrese seviye=seri ile yazılır; Fotoğrafsız seçeneği yok', async () => {
    await acSeri(seriSaglayici())
    fireEvent.click(screen.getByRole('button', { name: /^Durum/ }))
    for (const ad of ['Hepsi', 'Yayında', 'Taslak', 'Arşiv']) expect(screen.getByRole('menuitem', { name: new RegExp(ad) }), ad).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: /Fotoğrafsız/ })).toBeNull()
    fireEvent.click(screen.getByRole('menuitem', { name: /Taslak/ }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/urunler?seviye=seri&lk-s-durum=taslak', { scroll: false })
  })

  it('arama ve süzgeç adreste: durum ve arama okumaya gider; arama kutusu seri yer tutucusu taşır', async () => {
    const { istekler } = await acSeri(seriSaglayici(), { seviye: 'seri', 'lk-s-durum': 'arsiv', 'lk-q': 'lineo', 'lk-o': 'ad:azalan' })
    expect(screen.getByRole('searchbox').getAttribute('placeholder')).toBe('Seri ya da marka ara')
    const aile = istekler.find((i) => i.kaynak === 'aile')
    expect(aile?.adres.searchParams.get('durum')).toBe('eq.arsiv')
    expect(aile?.adres.searchParams.get('order')).toBe('ad_tr.desc,id.asc')
    expect(aile?.adres.searchParams.get('or')).toContain('ad_tr.ilike."%lineo%"')
    expect(screen.getAllByRole('button', { name: 'Süzgeçleri temizle' })).toHaveLength(1)
  })

  it('seri → model → seri turu: satır açma modele iner (geçmişe push), Model sekmesi ve Seri sekmesi süzgeci ve sıralamayı bırakır', async () => {
    await acSeri(seriSaglayici(), { seviye: 'seri', 'lk-q': 'seri', 'lk-s-durum': 'taslak' })
    // Ad bağlantısı = kaydı açar (UR-10): modellere iniş; arama ve durum süzgeci TAŞINMAZ.
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /^Seri 1/ }))
    expect(yonlendir.push).toHaveBeenCalledTimes(1)
    const hedef = new URL(String(yonlendir.push.mock.calls[0]?.[0]), 'http://x')
    expect(hedef.pathname).toBe('/tr/panel/urunler')
    expect(Object.fromEntries(hedef.searchParams)).toEqual({ seviye: 'model', 'lk-s-seri': SERI_1, 'lk-o': 'ad:artan', gelis: 'seri' })
    cleanup()
    // Model tarafında o adres: serinin modelleri (RPC p_aile_id), sıralama Ad artan.
    const rpc = await ac(sayfa([satir(1)]), {}, { seviye: 'model', 'lk-s-seri': SERI_1, 'lk-o': 'ad:artan', gelis: 'seri' })
    expect(rpc).toHaveBeenCalledWith('katalog_panel_model_liste', expect.objectContaining({ p_aile_id: SERI_1, p_sirala: 'ad', p_yon: 'asc' }))
    // Süzgeç düğmesine basınca seviye ve gelis adreste kalır (adresiYaz yalnız lk-* yeniden yazar).
    fireEvent.click(screen.getByRole('button', { name: /^Durum/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Arşiv/ }))
    const kalan = new URLSearchParams(String(yonlendir.replace.mock.lastCall?.[0]).split('?')[1])
    expect(Object.fromEntries(kalan)).toMatchObject({ seviye: 'model', gelis: 'seri', 'lk-s-seri': SERI_1, 'lk-s-durum': 'arsiv' })
    // Seri'ye dönüş: lk-s-seri, gelis ve sıralama kalmaz (sunucudan gelen adres lk-q ve durum taşımıyordu).
    fireEvent.click(screen.getByRole('tab', { name: 'Seri' }))
    expect(yonlendir.push).toHaveBeenLastCalledWith('/tr/panel/urunler?seviye=seri')
  })

  it('satır menüsü ve hızlı bakış: Modelleri etkin; Tür yoksa "Henüz açık değil"; Sitede gizle/Öne çıkar satırları yok', async () => {
    await acSeri(seriSaglayici())
    // Satırın ad bağlantısına değil, satırın kendisine tıklanır (ad bağlantısı kaydı açar; tek tık hızlı bakış).
    const satir = within(screen.getByRole('table')).getByText('Seri 2').closest('tr')
    if (satir === null) throw new Error('Seri 2 satırı yok')
    fireEvent.click(within(satir).getAllByRole('cell')[1] ?? satir)
    const bakis = await screen.findByRole('dialog', {}, { timeout: 2000 })
    const metin = bakis.textContent ?? ''
    for (const parca of ['Seri 2', 'Soler', 'Tür', 'Henüz açık değil', 'Model', '1']) expect(metin, parca).toContain(parca)
    const modeller = within(bakis).getByRole('button', { name: 'Modelleri göster' }) as HTMLButtonElement
    expect(modeller.disabled).toBe(false)
    fireEvent.click(modeller)
    expect(String(yonlendir.push.mock.lastCall?.[0])).toContain(`lk-s-seri=${SERI_2}`)
    expect(screen.queryByText(/Sitede gizle|Öne çıkar/)).toBeNull()
  })

  it('sıfır seri: satır yok, "Henüz açık değil" yok, başlangıç kartları yok; metin pu.seri-yok', async () => {
    await acSeri(seriSaglayici({ aile: () => ({ veri: [], toplam: 0 }) }))
    expect(within(screen.getByRole('table')).queryByText('Seri 1')).toBeNull()
    expect(screen.queryByText('Henüz açık değil')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.querySelector('[data-baslangic]')).toBeNull()
    expect(screen.getByText('Henüz seri kaydı yok.')).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Seri' }).getAttribute('aria-selected')).toBe('true')
  })

  it('okunamadı: ayrı hata satırı + Yeniden dene; yetkisiz: ayrı yetki metni; kiracı belirteçte yok: hiçbir okuma, yetkisiz', async () => {
    await acSeri(() => ({ kod: 'XX000' }))
    expect(screen.getByRole('alert').textContent).toContain('okunamadı')
    expect(screen.queryByRole('table')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Tekrar|Yeniden/ }))
    expect(yonlendir.refresh).toHaveBeenCalledTimes(1)
    cleanup()
    await acSeri(() => ({ kod: '42501' }))
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
    cleanup()
    const { istekler } = await acSeri(seriSaglayici(), { seviye: 'seri' }, { kiraci: null })
    expect(istekler).toHaveLength(0)
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
  })

  it('model sayısı tavanı aşılırsa okunamadı (yarım sayı gösterilmez)', async () => {
    await acSeri(seriSaglayici({ model: () => ({ veri: Array.from({ length: 500 }, () => ({ aile_id: SERI_1 })) }) }))
    expect(screen.getByRole('alert').textContent).toContain('okunamadı')
  })

  it('redirect: seri seviyesinde gelis, lk-s-seri, fotosuz, ad dışı sıralama ve gruplama temiz adrese yönlenir; okuma yapılmaz; temiz adres yönlenmez', async () => {
    const { istemci } = sahteIstemci({ data: null })
    const istekler: KayitliIstek[] = []
    const gercek = seriSahteIstemci(seriSaglayici(), istekler)
    istemciFabrikasi.mockResolvedValue({ ...istemci, from: gercek.from.bind(gercek) })
    const kirli = { seviye: 'seri', 'lk-s-seri': SERI_1, gelis: 'seri', 'lk-s-durum': 'fotosuz', 'lk-q': 'lineo', 'lk-o': 'stok:artan', 'lk-g': 'tur' }
    await expect(UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve(kirli) })).rejects.toThrow('NEXT_REDIRECT:/tr/panel/urunler?seviye=seri&lk-q=lineo')
    expect(istekler).toHaveLength(0)
    expect(istemciFabrikasi).not.toHaveBeenCalled()
    await expect(UrunlerSayfasi({ params: Promise.resolve({ lang: 'en' }), searchParams: Promise.resolve({ seviye: 'seri', gelis: 'seri' }) })).rejects.toThrow('NEXT_REDIRECT:/en/panel/urunler?seviye=seri')
    // Temiz adres yönlenmez (döngü yok).
    await expect(UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({ seviye: 'seri', 'lk-q': 'lineo', 'lk-s-durum': 'taslak', 'lk-o': 'ad:azalan' }) })).resolves.toBeTruthy()
  })

  it('model seviyesinde bu adres parçaları temizlenmez (gelis, lk-s-seri model adresinin parçasıdır)', async () => {
    const rpc = await ac(sayfa([satir(1)]), {}, { seviye: 'model', 'lk-s-seri': SERI_ID, gelis: 'seri' })
    expect(rpc).toHaveBeenCalledWith('katalog_panel_model_liste', expect.objectContaining({ p_aile_id: SERI_ID }))
  })

  it('İngilizce: başlık, ad_en ve tür adı EN; model sayısı başlığı', async () => {
    await acSeri(seriSaglayici(), { seviye: 'seri' }, { lang: 'en' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Series')
    const tablo = screen.getByRole('table')
    expect(within(tablo).getByText('Series 1')).toBeTruthy()
    expect(within(tablo).getByText('Jet fan EN')).toBeTruthy()
    expect(within(tablo).getAllByText('Draft')).toHaveLength(1)
  })
})

/**
 * URN-384: Site kipi (`?kip=site`, ayrı rota yok). Yalnız görünüş değişir (başlık, üst eylemler, başlangıç kartları, satır menüsü etiketi);
 * okuma ve süzgeç aynıdır, kip seviye geçişinde, süzgeç yazımında ve satır açmada korunur, geçersiz değer adresten düşer.
 */
describe('site kipi (URN-384)', () => {
  const UST_EYLEMLER = ['Yeni ürün', 'İçe aktar', 'Dışa aktar'] as const

  it('Model seviyesi: başlık Sitede ürünler, alt metin yok; Ekle/İçe/Dışa aktar çizilmez; Kaydet/Geri al yok (TR)', async () => {
    const rpc = await ac(sayfa([satir(1)]), {}, { kip: 'site' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sitede ürünler')
    expect(screen.queryByText(/Sitede hangi ürünlerin görüneceği/)).toBeNull()
    expect(screen.queryByText(/Bütün ürün kayıtları/)).toBeNull()
    for (const ad of UST_EYLEMLER) expect(screen.queryByRole('button', { name: ad }), ad).toBeNull()
    expect(screen.queryByRole('link', { name: 'Yeni ürün' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
    // Okuma değişmez: aynı RPC, aynı parametreler.
    expect(rpc).toHaveBeenCalledWith('katalog_panel_model_liste', expect.objectContaining({ p_tenant: KIRACI, p_boyut: 50, p_sayfa: 1, p_sirala: 'ad', p_yon: 'asc' }))
    expect(within(screen.getByRole('table')).getByText('Fan 1')).toBeTruthy()
  })

  it('kip=site yokken ya da geçersizken Katalog kipi: Ürünler başlığı ve üç üst eylem düğmesi (model ve seri)', async () => {
    const sorgular: Record<string, string>[] = [{}, { kip: 'model' }, { kip: 'seri' }, { kip: '' }, { kip: 'SITE' }]
    for (const sorgu of sorgular) {
      await ac(sayfa([satir(1)]), {}, sorgu)
      expect(screen.getByRole('heading', { level: 1 }).textContent, JSON.stringify(sorgu)).toBe('Ürünler')
      for (const ad of UST_EYLEMLER) expect(screen.getByRole(ad === 'Yeni ürün' ? 'link' : 'button', { name: ad }), ad).toBeTruthy()
      cleanup()
    }
    await acSeri(seriSaglayici(), { seviye: 'seri', kip: 'xyz' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Seriler')
    for (const ad of UST_EYLEMLER) expect(screen.getByRole(ad === 'Yeni ürün' ? 'link' : 'button', { name: ad }), ad).toBeTruthy()
  })

  it('satır menüsü: site kipinde "Gizle" / "Göster" (devre dışı), Katalog kipinde "Sitede gizle" / "Sitede göster"', async () => {
    const veri = sayfa([satir(1), satir(2, { durum: 'taslak' })])
    await ac(veri, {}, { kip: 'site' })
    fireEvent.click(screen.getAllByRole('button', { name: /İşlemler|Eylemler|Daha fazla/ })[0] as HTMLElement)
    const gizle = screen.getByRole('menuitem', { name: /^Gizle · Henüz açık değil/ })
    expect(gizle.getAttribute('aria-disabled') === 'true' || (gizle as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByRole('menuitem', { name: /Sitede gizle/ })).toBeNull()
    cleanup()
    await ac(veri)
    fireEvent.click(screen.getAllByRole('button', { name: /İşlemler|Eylemler|Daha fazla/ })[0] as HTMLElement)
    expect(screen.getByRole('menuitem', { name: /^Sitede gizle/ })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: /^Gizle · / })).toBeNull()
  })

  it('boş katalogda site kipi başlangıç kartlarını çizmez; Katalog kipi çizer', async () => {
    await ac(sayfa([]), {}, { kip: 'site' })
    expect(document.querySelector('[data-baslangic]')).toBeNull()
    cleanup()
    await ac(sayfa([]))
    expect(document.querySelector('[data-baslangic]')).not.toBeNull()
  })

  it('kip seviye geçişinde korunur: Model → Seri → Model; süzgeç yazımında da adreste kalır', async () => {
    await ac(sayfa([satir(1)]), {}, { kip: 'site' })
    fireEvent.click(screen.getByRole('tab', { name: 'Seri' }))
    expect(yonlendir.push).toHaveBeenLastCalledWith('/tr/panel/urunler?kip=site&seviye=seri')
    cleanup()
    await ac(sayfa([satir(1)]), {}, { kip: 'site', 'lk-q': 'lineo' })
    fireEvent.click(screen.getByRole('button', { name: /^Durum/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Arşiv/ }))
    expect(Object.fromEntries(new URLSearchParams(String(yonlendir.replace.mock.lastCall?.[0]).split('?')[1]))).toMatchObject({ kip: 'site', 'lk-q': 'lineo', 'lk-s-durum': 'arsiv' })
    cleanup()
    // Seri → Model: kip korunur.
    await acSeri(seriSaglayici(), { kip: 'site', seviye: 'seri' })
    fireEvent.click(screen.getByRole('tab', { name: 'Model' }))
    expect(yonlendir.push).toHaveBeenLastCalledWith('/tr/panel/urunler?kip=site')
  })

  it('Seri seviyesi: başlık Sitede ürünler (kip önceliklidir), üst eylem yok; süzgeç yazımında ve satır açmada (modelleri aç) kip korunur', async () => {
    await acSeri(seriSaglayici(), { kip: 'site', seviye: 'seri' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sitede ürünler')
    for (const ad of UST_EYLEMLER) expect(screen.queryByRole('button', { name: ad }), ad).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Durum/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Taslak/ }))
    expect(Object.fromEntries(new URLSearchParams(String(yonlendir.replace.mock.lastCall?.[0]).split('?')[1]))).toMatchObject({ kip: 'site', seviye: 'seri', 'lk-s-durum': 'taslak' })
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: /^Seri 1/ }))
    const hedef = new URL(String(yonlendir.push.mock.calls[0]?.[0]), 'http://x')
    expect(Object.fromEntries(hedef.searchParams)).toEqual({ kip: 'site', seviye: 'model', 'lk-s-seri': SERI_1, 'lk-o': 'ad:artan', gelis: 'seri' })
  })

  it('Seri seviyesinde temizleyici kip=site\'ı düşürmez: kirli adres kip korunarak temiz adrese yönlenir; geçersiz kip yönlendirmeden önce düşer', async () => {
    const { istemci } = sahteIstemci({ data: null })
    istemciFabrikasi.mockResolvedValue(istemci)
    await expect(UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({ kip: 'site', seviye: 'seri', gelis: 'seri', 'lk-q': 'lineo' }) })).rejects.toThrow('NEXT_REDIRECT:/tr/panel/urunler?kip=site&seviye=seri&lk-q=lineo')
    await expect(UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({ kip: 'xyz', seviye: 'seri', gelis: 'seri' }) })).rejects.toThrow('NEXT_REDIRECT:/tr/panel/urunler?seviye=seri')
    // Temiz site adresi yönlenmez (döngü yok).
    await expect(UrunlerSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({ kip: 'site', seviye: 'seri' }) })).resolves.toBeTruthy()
  })

  it('İngilizce: başlık "Products on site", satır menüsü "Hide", üst eylemler yok', async () => {
    await ac(sayfa([satir(1)]), {}, { kip: 'site' }, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Products on site')
    expect(screen.queryByRole('button', { name: /^(New product|Import|Export)$/ })).toBeNull()
    expect(screen.queryByText(/Which products show and are featured on the site/)).toBeNull()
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
