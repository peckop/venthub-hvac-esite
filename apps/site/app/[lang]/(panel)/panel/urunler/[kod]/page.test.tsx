import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import UrunKartiSayfasi from './page'

/** TSR-260 PR1: panel › Ürün kartı (okuma ve çizim). Ağ yok: Supabase, kapı ve yönlendirme sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
const rota = vi.hoisted(() => ({ rotaAdresi: vi.fn<(tur: string, kimlik: string, dil: string) => string | null>(() => null) }))
vi.mock('@/lib/rota', async (asil) => ({ ...(await asil<typeof import('@/lib/rota')>()), rotaAdresi: rota.rotaAdresi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => yonlendir,
  usePathname: () => '/tr/panel/urunler/FAN-1',
}))

const KIRACI = '11111111-1111-4111-8111-111111111111'
const ID = '33333333-3333-4333-8333-333333333333'
const SERI = '22222222-2222-4222-8222-222222222222'
const DAMGA = '2026-12-24T22:15:03.123456+00:00'

interface Yanit {
  data?: unknown
  error?: { code?: string } | null
}

const listeSatiri = (ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID, sku: 'FAN-1', model_kodu: 'MK-1', ad_tr: 'Fan 1', ad_en: 'Fan EN 1', aile_id: SERI, aile_ad_tr: 'Lineo', marka_ad: 'Vortice', durum: 'yayinda',
  teklif_modu: true, kdv_orani: 20, kaynak: 'unopim', guncelleme: DAMGA, gorsel_sayisi: 2, stok_adedi: null, fiyat: { min: 1250, max: 1250, para_birimi: 'TRY' }, ...ek,
})
const modelSatiri = (ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID, tenant_id: KIRACI, aile_id: SERI, sku: 'FAN-1', model_kodu: 'MK-1', ad_tr: 'Fan 1', ad_en: 'Fan EN 1', kisa_aciklama_tr: 'Sessiz fan', kisa_aciklama_en: null,
  teknik: { debi: [1250, 'm3/h'], ip: 'IP44' }, ekstra: ['Sessiz', 'Enerji sınıfı A'], durum: 'yayinda', teklif_modu: true, kdv_orani: 20, kaynak: 'unopim', updated_at: DAMGA, ...ek,
})

/** URN-423: PostgREST tablo okuması (zincirli sorgu kurucusu): `eq` süzgeçleri kaydedilir, `await` yanıtı verir. Tablo verilmediyse `from` hiç yoktur (okuma `olculemedi`). */
interface TabloCagrisi {
  tablo: string
  eq: Record<string, unknown>
}
function tabloKurucusu(tablo: string, yanit: Yanit, cagrilar: TabloCagrisi[]) {
  const cagri: TabloCagrisi = { tablo, eq: {} }
  cagrilar.push(cagri)
  const kurucu: Record<string, unknown> = {
    select: () => kurucu,
    order: () => kurucu,
    limit: () => kurucu,
    range: () => kurucu,
    eq: (kolon: string, deger: unknown) => {
      cagri.eq[kolon] = deger
      return kurucu
    },
    then: (coz: (v: { data: unknown; error: unknown }) => unknown) => Promise.resolve({ data: yanit.data ?? null, error: yanit.error ?? null }).then(coz),
  }
  return kurucu
}

function sahteIstemci(o: { liste?: Yanit; oku?: Yanit; kiraci?: string | null; tablolar?: Record<string, Yanit> }) {
  const rpc = vi.fn(async (ad: string) => {
    const y = ad === 'katalog_panel_model_liste' ? o.liste : o.oku
    return { data: y?.data ?? null, error: y?.error ?? null }
  })
  const kiraci = o.kiraci === undefined ? KIRACI : o.kiraci
  const tabloCagrilari: TabloCagrisi[] = []
  const tablolar = o.tablolar
  return {
    tabloCagrilari,
    istemci: {
      ...(tablolar === undefined ? {} : { from: (ad: string) => tabloKurucusu(ad, tablolar[ad] ?? { data: [] }, tabloCagrilari) }),
      auth: {
        getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
        getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
      },
      rpc,
    },
    rpc,
  }
}
const liste = (satirlar: unknown[]): Yanit => ({ data: { toplam: satirlar.length, sayfa: 1, boyut: 200, satirlar } })
const tamam = (listeEk: Record<string, unknown> = {}, modelEk: Record<string, unknown> = {}) => ({ liste: liste([listeSatiri(listeEk)]), oku: { data: modelSatiri(modelEk) } })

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

async function ac(o: Parameters<typeof sahteIstemci>[0], kod = 'FAN-1', sorgu: Record<string, string> = {}, lang = 'tr') {
  const { istemci, rpc, tabloCagrilari } = sahteIstemci(o)
  istemciFabrikasi.mockResolvedValue(istemci)
  const el = await UrunKartiSayfasi({ params: Promise.resolve({ lang, kod }), searchParams: Promise.resolve(sorgu) })
  render(await coz(el))
  return Object.assign(rpc, { tabloCagrilari })
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  yonlendir.refresh.mockReset()
  rota.rotaAdresi.mockReset()
  rota.rotaAdresi.mockReturnValue(null)
})
afterEach(() => cleanup())

describe('ürün kartı sayfası: kapı, 404, hâller', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz (INV-YENI-SITE-PANEL-KAPI-1)', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr', kod: 'FAN-1' })
    const izle = vi.spyOn(params, 'then')
    await expect(UrunKartiSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac(tamam(), 'FAN-1', {}, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor (HL-1): veri bölümü Suspense içinde; iskelet başlığı "Yükleniyor" ve etiketli iskelet; RPC henüz çağrılmamış', async () => {
    const { istemci, rpc } = sahteIstemci(tamam())
    istemciFabrikasi.mockResolvedValue(istemci)
    const el = await UrunKartiSayfasi({ params: Promise.resolve({ lang: 'tr', kod: 'FAN-1' }), searchParams: Promise.resolve({}) })
    const sinir = suspenseBul(el)
    expect(sinir).not.toBeNull()
    render(<>{sinir?.props.fallback}</>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yükleniyor')
    expect(screen.getByLabelText('Katalog yükleniyor…')).toBeTruthy()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('boş (HL-2): kayıt yok → 404; okuma RPC NULL (başka kiracı) → 404', async () => {
    await expect(ac({ liste: liste([]) })).rejects.toThrow('NEXT_NOT_FOUND')
    cleanup()
    await expect(ac({ liste: liste([listeSatiri()]), oku: { data: null } })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('hata (HL-3): okuma hatası ayrı hata kartı + Yeniden dene; ürün çizilmez, 404 değil', async () => {
    await ac({ liste: { error: { code: 'XX000' } } })
    expect(screen.getByRole('alert').textContent).toContain('okunamadı')
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Yeniden dene/ }))
    expect(yonlendir.refresh).toHaveBeenCalledTimes(1)
  })

  it('yetkisiz (HL-4): RPC 42501 ve belirteçte kiracı yok → yetki metni, yeniden deneme yok; kiracısızda RPC çağrılmaz', async () => {
    await ac({ liste: { error: { code: '42501' } } })
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
    expect(screen.queryByRole('button', { name: /Yeniden dene/ })).toBeNull()
    cleanup()
    const rpc = await ac({ ...tamam(), kiraci: null })
    expect(rpc).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
  })
})

describe('ürün kartı: UnoPIM ürünü (UK-1, UK-2, UK-3, UK-6, HL-6)', () => {
  it('başlık model adı, alt satır "kod · katalog ürünü", kırıntı Ürünler › seri › ürün (ilk bağlantı listeye)', async () => {
    await ac(tamam())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Fan 1')
    expect(screen.getByText(/FAN-1 · Katalog ürünü/)).toBeTruthy()
    const kirinti = screen.getByRole('navigation', { name: 'Konum' })
    expect(within(kirinti).getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/panel/urunler')
    expect(within(kirinti).getByText('Lineo')).toBeTruthy()
    expect(within(kirinti).getByText('Fan 1').closest('li')?.getAttribute('aria-current')).toBe('page')
  })

  it('sekme şeridi: sekiz sekme, ekrandaki sırayla; varsayılan Genel', async () => {
    await ac(tamam())
    const sekmeler = within(screen.getByRole('tablist', { name: 'Sekmeler arasında geç' })).getAllByRole('tab')
    expect(sekmeler.map((t) => t.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Genel', 'Teknik', 'Görseller ve belgeler', 'Satış ve fiyat', 'Tedarik', 'İlişkiler', 'Ürün ağacı', 'Geçmiş'])
    expect(screen.getByRole('tab', { name: 'Genel' }).getAttribute('aria-selected')).toBe('true')
  })

  it('adresteki ?sekme= açılışta okunur; geçersiz değer Genel açar', async () => {
    await ac(tamam(), 'FAN-1', { sekme: 'teknik' })
    expect(screen.getByRole('tab', { name: 'Teknik' }).getAttribute('aria-selected')).toBe('true')
    cleanup()
    await ac(tamam(), 'FAN-1', { sekme: 'zzz' })
    expect(screen.getByRole('tab', { name: 'Genel' }).getAttribute('aria-selected')).toBe('true')
  })

  it('merkezi katalog notu Temel bilgiler altında (ayrı bant yok); Genel salt okunur, durum, teklif modu ve KDV Satış ve fiyat sekmesinde yazılabilir (VB-12..14)', async () => {
    await ac(tamam())
    expect(document.querySelector('[data-bant="unopim"]')).toBeNull()
    expect(document.querySelector('[data-not="merkezi"]')?.textContent).toContain('VentHub kataloğundan gelir')
    const yazilabilir = (): (string | null)[] => [...document.querySelectorAll('[data-alan][data-yazilabilir="true"]')].map((e) => e.getAttribute('data-alan')).sort()
    // Şablon: merkezi katalog ürününün Genel sekmesinde yazılabilir alan yoktur (Seri, Tür, Marka özet satırları); durum, teklif modu ve KDV firmaya aittir.
    expect(yazilabilir()).toEqual([])
    expect(document.querySelectorAll('[data-ozet-liste] [data-alan][data-yazilabilir="false"]').length).toBe(3)
    fireEvent.click(screen.getByRole('tab', { name: 'Satış ve fiyat' }))
    expect(yazilabilir()).toEqual(['durum', 'kdv_orani', 'teklif_modu', 'teslim_gun'])
    expect(document.querySelector('[data-bolum="firma"]')?.textContent).toContain('firmaya aittir')
  })

  it('Genel (merkezi katalog): Seri, Tür, Marka özet satırları; ürün kodu, model adı ve durum formu yok; Açıklama bölümü çizilmez (şablon: duzenlenir bloğu, OPS 28 Aralık)', async () => {
    await ac(tamam({ marka_ad: null }, { ad_en: null, kisa_aciklama_en: null }))
    const satir = (alan: string): string => (document.querySelector(`[data-alan="${alan}"]`)?.textContent ?? '').replace(/\s+/g, ' ')
    expect(satir('aile_id')).toContain('Lineo')
    expect(satir('marka')).toContain('–')
    expect(document.querySelector('[data-alan="sku"]')).toBeNull()
    expect(document.querySelector('[data-alan="ad_tr"]')).toBeNull()
    expect(screen.queryByRole('button', { name: /Kodu değiştir/ })).toBeNull()
    expect(document.querySelector('[data-alan="kisa_aciklama_tr"]')).toBeNull()
    expect(document.querySelector('[data-alan="ekstra"]')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Satış ve fiyat' }))
    expect(satir('durum')).toContain('Görünür')
    expect(satir('teklif_modu')).toContain('Yalnız teklif')
    expect((screen.getByLabelText(/KDV oranı/) as HTMLInputElement).value).toBe('20')
  })

  it('Genel (elle eklenen ürün): Seri ve Model kodu girdi görünümünde KAPALI, Model adı ve durum açık; Tür, Marka ve kod değiştirme düğmesi şablonda yok (URN-404 2/5)', async () => {
    await ac(tamam({ marka_ad: null, kaynak: 'panel' }, { kaynak: 'panel', ad_en: null, kisa_aciklama_en: null }))
    const girdi = (alan: string): HTMLInputElement => document.querySelector(`[data-alan="${alan}"] input`) as HTMLInputElement
    expect([girdi('model_kodu').value, girdi('model_kodu').disabled]).toEqual(['MK-1', true])
    expect([girdi('aile_id').value, girdi('aile_id').disabled]).toEqual(['Lineo', true])
    expect(girdi('ad_tr').disabled).toBe(false)
    expect(document.querySelector('[data-alan="sku"]')).toBeNull()
    expect(document.querySelector('[data-alan="marka"]')).toBeNull()
    expect((document.querySelector('[data-alan="durum"]')?.textContent ?? '')).toContain('Görünür')
    expect(screen.queryByRole('button', { name: /Kodu değiştir/ })).toBeNull()
  })

  it('kayıt çubuğu: Kayıtlı yazar; değişiklik yokken Kaydet ve Vazgeç pasif; üst eylemler yerinde devre dışı, Föyden doldur UnoPIM\'de yok (UK-4, UK-5, UK-6)', async () => {
    await ac(tamam())
    expect(screen.getByText('Kayıtlı')).toBeTruthy()
    // Katalog (UnoPIM) ürününde grup tek: komutlar doğrudan durur (kart-urn404.test.tsx: kayıtlı kendi ürününde Düzenle/Paylaş sekmeleri).
    // Arka ucu olmayan komut etkin görünür; basınca "Henüz açık değil" bildirimi çıkar (kart-urn404.test.tsx emsali).
    for (const ad of [/Sitede gör/, /Stok hareketi ekle/]) {
      expect((screen.getByRole('button', { name: ad }) as HTMLButtonElement).disabled, String(ad)).toBe(false)
    }
    expect((screen.getByRole('button', { name: /^Kaydet$/ }) as HTMLButtonElement).disabled).toBe(true)
    // Vazgeç yalnız değişiklik varken çizilir (URN-404, şablon sırası)
    expect(screen.queryByRole('button', { name: /Değişiklikleri geri al/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Föyden doldur/ })).toBeNull()
  })

  it('özet bandı: stok verisi yoksa ve diğer kutular "Henüz açık değil"; satış fiyatı liste satırından (UK-3)', async () => {
    await ac(tamam())
    const bant = document.querySelector('[data-kayit-ozet]') as HTMLElement
    for (const ad of ['Stok', 'Yolda', 'Ayrılmış', 'Son alış', 'Satış fiyatı']) expect(within(bant).getByText(ad), ad).toBeTruthy()
    // Veri yolu olmayan kutuda değer çizgi, "Henüz açık değil" ekran okuyucuda ve ipucunda (kutu şablon yüksekliğinde kalır).
    expect(within(bant).getAllByText('Henüz açık değil')).toHaveLength(4)
    expect(bant.querySelectorAll('[data-ozet-kutu][title="Henüz açık değil"]')).toHaveLength(4)
    expect(within(bant).getByText('₺1.250')).toBeTruthy()
  })

  it('Teknik: adı özellik sözlüğünde olmayan anahtar ekrana çıkmaz (ham anahtar görünmez), not yazar (EV-2)', async () => {
    await ac(tamam(), 'FAN-1', { sekme: 'teknik' })
    expect(document.querySelector('[data-not="ham-anahtar"]')?.textContent).toContain('sözlüğünde olmayan')
    expect(document.querySelector('[data-teknik="debi"]')).toBeNull()
    expect(document.querySelector('[data-teknik="ip"]')).toBeNull()
    expect(screen.queryByText(/^debi$/)).toBeNull()
  })

  it('URN-423 Görseller: modelin fotoğrafları oturumlu istemciyle, kiracı ve model süzgeciyle okunur; sekizden fazlası listelenir; okunamayan ≠ fotoğraf yok', async () => {
    const gorsel = Array.from({ length: 10 }, (_, i) => ({
      id: `g${i + 1}`, model_id: ID, yol: `https://medya.venthub.com.tr/model/fan-${i + 1}.jpg`, foto_turu: 'model', sira: i, alt_tr: `Fan ${i + 1}`, alt_en: null, durum: 'yayinda', created_at: DAMGA,
    }))
    const rpc = await ac({ ...tamam({}, { kaynak: 'panel' }), tablolar: { katalog_model_gorsel: { data: gorsel } } }, 'FAN-1', { sekme: 'gorsel' })
    expect(document.querySelectorAll('[data-gorsel-liste] img')).toHaveLength(10)
    const cagri = rpc.tabloCagrilari.find((c) => c.tablo === 'katalog_model_gorsel')
    expect(cagri?.eq).toEqual({ tenant_id: KIRACI, model_id: ID })
    cleanup()
    await ac({ ...tamam({}, { kaynak: 'panel' }), tablolar: { katalog_model_gorsel: { error: { code: 'XX000' } } } }, 'FAN-1', { sekme: 'gorsel' })
    expect(document.querySelector('[data-gorsel-hata="olculemedi"]')?.textContent).toContain('Fotoğraf yok demek değil')
    expect(document.querySelector('[data-gorsel-liste]')).toBeNull()
    cleanup()
    await ac({ ...tamam({}, { kaynak: 'panel' }), tablolar: { katalog_model_gorsel: { data: [] } } }, 'FAN-1', { sekme: 'gorsel' })
    expect(document.querySelector('[data-gorsel-hata]')).toBeNull()
    expect(document.querySelector('[data-gorsel-bos]')).not.toBeNull()
  })

  it('URN-423 C Belgeler: serinin kod\'u oturumlu istemciyle, kiracı ve seri süzgeciyle okunur; dizindeki belge vitrindeki PDF adresiyle satır olur; belge yok ≠ okunamadı', async () => {
    vi.stubEnv('NEXT_PUBLIC_BELGE_PDF_KOKU', 'https://katalog.venthub.com.tr')
    try {
      const rpc = await ac({ ...tamam({}, { kaynak: 'panel' }), tablolar: { katalog_aile: { data: [{ kod: 'vortice-ariett' }] } } }, 'FAN-1', { sekme: 'gorsel' })
      const satir = document.querySelector('[data-belge-satiri]') as HTMLElement
      expect(satir.querySelector('a')?.getAttribute('href')).toMatch(/^https:\/\/katalog\.venthub\.com\.tr\/vortice\/.+\.pdf$/)
      expect(satir.querySelector('[data-belge-ayrinti]')?.textContent).toContain('Kataloglar')
      expect(document.querySelector('[data-belge-bos]')).toBeNull()
      const cagri = rpc.tabloCagrilari.find((c) => c.tablo === 'katalog_aile')
      expect(cagri?.eq).toEqual({ tenant_id: KIRACI, id: SERI })
      cleanup()
      await ac({ ...tamam({}, { kaynak: 'panel' }), tablolar: { katalog_aile: { data: [{ kod: 'dizinde-olmayan-seri' }] } } }, 'FAN-1', { sekme: 'gorsel' })
      expect(document.querySelector('[data-belge-satiri]')).toBeNull()
      expect(document.querySelector('[data-belge-hata]')).toBeNull()
      expect(document.querySelector('[data-belge-bos]')).not.toBeNull()
      cleanup()
      await ac({ ...tamam({}, { kaynak: 'panel' }), tablolar: { katalog_aile: { error: { code: 'XX000' } } } }, 'FAN-1', { sekme: 'gorsel' })
      expect(document.querySelector('[data-belge-hata="olculemedi"]')?.textContent).toContain('Belge yok demek değil')
      expect(document.querySelector('[data-belge-satiri]')).toBeNull()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('URN-423 Teknik: sözlük ve tür sütunları oturumlu istemciyle, kiracı süzgeciyle okunur; dolu alanlar sütun sırasıyla, "listede görünür" bayrağı, sözlükte olmayan anahtar ekrana çıkmaz', async () => {
    const tablolar = {
      katalog_ozellik_grup: { data: [{ kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1, durum: 'yayinda' }] },
      katalog_ozellik: {
        data: [
          { anahtar: 'debi', etiket_tr: 'Hava debisi', etiket_en: 'Airflow', grup: 'performans', birim: 'm3/h', sira: 1, durum: 'yayinda' },
          { anahtar: 'basinc', etiket_tr: 'Basınç', etiket_en: 'Pressure', grup: 'performans', birim: 'Pa', sira: 2, durum: 'yayinda' },
        ],
      },
      // Sütun sırası ip, basinc, debi; sözlük sırası debi, basinc'tır: sütun sırası kazanır. `ip` sözlükte yok: sütunda olsa da çizilmez.
      katalog_kategori: { data: [{ kod: 'duvar-fani', ad_tr: 'Duvar fanı', ad_en: 'Wall fan', baslik: false, durum: 'yayinda', kart_kolonlari: ['ip', 'basinc', 'debi'] }] },
    }
    const rpc = await ac({ ...tamam({ tur_ad_tr: 'Duvar fanı' }, { kaynak: 'panel', teknik: { debi: [1250, 'm3/h'], basinc: [80, 'Pa'], ip: 'IP44', ozel_y: 'y' } }), tablolar }, 'FAN-1', { sekme: 'teknik' })
    expect([...document.querySelectorAll('[data-teknik]')].map((e) => e.getAttribute('data-teknik'))).toEqual(['basinc', 'debi'])
    // Prototip ölçümü: etikette "listede görünür" soneki yok (yalnız bölüm alt yazısında).
    expect(document.querySelector('[data-teknik="debi"] label')?.textContent).not.toContain('listede görünür')
    expect(document.querySelector('[data-teknik="ip"]')).toBeNull()
    expect(document.querySelector('[data-teknik="ozel_y"]')).toBeNull()
    expect(document.querySelector('[data-teknik-grup="ek"]')).toBeNull()
    expect(document.body.textContent).not.toContain('IP44')
    expect(document.querySelector('[data-not="ham-anahtar"]')).not.toBeNull()
    for (const tablo of ['katalog_ozellik', 'katalog_ozellik_grup', 'katalog_kategori']) expect(rpc.tabloCagrilari.find((c) => c.tablo === tablo)?.eq, tablo).toEqual({ tenant_id: KIRACI })
  })

  it('Teknik boşsa boş-durum metni; satır uydurulmaz (K7)', async () => {
    await ac(tamam({}, { teknik: {} }), 'FAN-1', { sekme: 'teknik' })
    expect(screen.getByText(/teknik değer girilmemiş/)).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
  })

  it('arka ucu olmayan altı sekme gizlenmez: her biri "Henüz açık değil" kartı çizer (D-4, D-7)', async () => {
    await ac(tamam())
    const basliklar: Record<string, string> = { 'Görseller ve belgeler': 'Görseller', 'Satış ve fiyat': 'Satış ve fiyat', Tedarik: 'Tedarik', İlişkiler: 'İlişkiler', 'Ürün ağacı': 'Ürün ağacı', Geçmiş: 'Geçmiş' }
    for (const [ad, baslik] of Object.entries(basliklar)) {
      fireEvent.click(screen.getByRole('tab', { name: ad }))
      const panel = screen.getByRole('tabpanel', { name: ad })
      expect(within(panel).getAllByRole('heading', { name: baslik }).length, ad).toBeGreaterThan(0)
      // kapalı alanlar girdi görünümünde, ipucu placeholder'dadır; metin düğümü olmayabilir
      const kapali = panel.querySelectorAll('[data-henuz-acik], input[placeholder="Henüz açık değil"], textarea[placeholder="Henüz açık değil"]').length
      // Görseller ve belgeler merkezi katalog ürününde salt okunur özettir (şablon `data-pk-salt="gorsel"`): ekleme kutusu yok, "Henüz açık değil" da yok.
      expect(kapali + within(panel).queryAllByText('Henüz açık değil').length + panel.querySelectorAll('[data-pk-salt]').length, ad).toBeGreaterThan(0)
    }
  })

  it('sekme değişimi adresi değiştirmez (UK-2)', async () => {
    await ac(tamam())
    fireEvent.click(screen.getByRole('tab', { name: 'Teknik' }))
    expect(screen.getByRole('tab', { name: 'Teknik' }).getAttribute('aria-selected')).toBe('true')
    expect(yonlendir.replace).not.toHaveBeenCalled()
    expect(yonlendir.push).not.toHaveBeenCalled()
  })

  it('İngilizce: ad_en ve EN sözlük', async () => {
    await ac(tamam(), 'FAN-1', {}, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Fan EN 1')
    expect(screen.getByRole('tab', { name: 'Technical' })).toBeTruthy()
  })

  it('yalnız okuma RPC\'leri çağrılır; liste SKU ile aranır, okuma kimlikle', async () => {
    const rpc = await ac(tamam())
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['katalog_panel_model_liste', 'katalog_panel_model_oku'])
  })
})

describe('ürün kartı: elle eklenen ürün (kaynak=panel)', () => {
  it('UnoPIM bandı yok; Föyden doldur yerinde devre dışı; bütün paket alanları yazılabilir işaretli, sku değil', async () => {
    await ac(tamam({ kaynak: 'panel' }, { kaynak: 'panel' }))
    expect(document.querySelector('[data-bant="unopim"]')).toBeNull()
    // Föyden doldur etkin görünür (arka ucu yok: basınca "Henüz açık değil" bildirimi).
    expect((screen.getByRole('button', { name: /Föyden doldur/ }) as HTMLButtonElement).disabled).toBe(false)
    const yazilabilir = [...document.querySelectorAll('[data-alan][data-yazilabilir="true"]')].map((e) => e.getAttribute('data-alan'))
    expect(yazilabilir).toEqual(expect.arrayContaining(['ad_tr', 'ad_en', 'model_kodu', 'ekstra', 'durum']))
    expect(yazilabilir).not.toContain('sku')
    expect(screen.getByText(/FAN-1 · Firmanıza ait ürün/)).toBeTruthy()
  })
})

describe('yeni ürün kabuğu (HL-5)', () => {
  it('RPC çağrılmaz; başlık "Yeni ürün"; değerler boş; Kaydet pasif; "kaydedilmedi"; yazma yok', async () => {
    const rpc = await ac(tamam(), 'yeni')
    expect(rpc).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yeni ürün')
    expect(screen.getByText(/Yeni kayıt · kaydedilmedi/)).toBeTruthy()
    expect(screen.getByText(/Seri listesi okunamadı ya da boş/)).toBeTruthy()
    expect((screen.getByRole('button', { name: /^Kaydet$/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(document.querySelector('[data-kayit-ozet]')).toBeNull()
    expect(document.querySelector('[data-bant="unopim"]')).toBeNull()
    expect((screen.getAllByLabelText(/Model adı/)[0] as HTMLInputElement).value).toBe('')
  })
})

describe('URN-404: kırıntı, ?ad=, Sitede gör, okuma yardımcıları', () => {
  it('UK-1: kırıntıdaki seri adı seri listesine, seri adıyla süzgeçli bağlanır; ürün adı bağlantı değil', async () => {
    await ac(tamam())
    const nav = screen.getByRole('navigation', { name: /Konum|konum/i })
    expect(within(nav).getByRole('link', { name: 'Lineo' }).getAttribute('href')).toBe('/tr/panel/urunler?seviye=seri&lk-q=Lineo')
    expect(within(nav).queryByRole('link', { name: 'Fan 1' })).toBeNull()
  })

  it('UK-19: `?ad=` yeni ürünün model adını doldurur; adres dışı sorgu değeri tek satıra indirilir', async () => {
    await ac(tamam(), 'yeni', { ad: '  lineo   fan ' })
    expect((screen.getAllByLabelText(/Model adı/)[0] as HTMLInputElement).value).toBe('lineo fan')
    cleanup()
    await ac(tamam(), 'yeni')
    expect((screen.getAllByLabelText(/Model adı/)[0] as HTMLInputElement).value).toBe('')
  })

  it('UK-5: yayındaki kayıtlı ürün için vitrin adresi (rota tablosundan) varsa Sitede gör yeni sekmede açılan bağlantıdır', async () => {
    rota.rotaAdresi.mockReturnValue('/tr/urunler/fan-1-p-fan-1')
    await ac(tamam())
    const bag = screen.getByText('Sitede gör').closest('a') as HTMLAnchorElement
    expect(bag.getAttribute('href')).toBe('/tr/urunler/fan-1-p-fan-1')
    expect(bag.getAttribute('target')).toBe('_blank')
    expect(rota.rotaAdresi).toHaveBeenCalledWith('urun', 'FAN-1', 'tr')
  })

  it('UK-5: taslak üründe vitrin adresi sorulmaz; adres yoksa Sitede gör bağlantı değil düğmedir (etkin, basınca bildirim)', async () => {
    await ac(tamam({ durum: 'taslak' }, { durum: 'taslak' }))
    expect((screen.getByRole('button', { name: /Sitede gör/ }) as HTMLButtonElement).disabled).toBe(false)
    expect(rota.rotaAdresi).not.toHaveBeenCalled()
  })

  it('okuma yardımcıları kart okumasını düşürmez: bilgi kutusu, İlişkiler okunamadı notu ve ham anahtarlı Teknik birlikte çizilir', async () => {
    await ac(tamam(), 'FAN-1', { sekme: 'iliski' })
    expect(document.querySelector('[data-sag-kutu]')).not.toBeNull()
    expect(screen.getByRole('tab', { name: 'İlişkiler' }).getAttribute('aria-selected')).toBe('true')
    expect(within(screen.getByRole('tabpanel', { name: 'İlişkiler' })).getByText(/İlişkili ürünler okunamadı/)).toBeTruthy()
    // OPS 26 Aralık: komşu okuması düştüyse (bu testte iki yön de okunamadı) gezinme satırı hiç çizilmez; "yok" diye yanlış bilgi verilmez.
    expect(document.querySelector('[data-komsu]')).toBeNull()
    expect(document.querySelector('[data-alt-kutular]')).not.toBeNull()
  })
})

describe('kaynak taraması', () => {
  const klasor = path.dirname(fileURLToPath(import.meta.url))
  const oku = (...g: string[]): string => readFileSync(path.join(klasor, ...g), 'utf8')
  const sayfa = oku('page.tsx')
  const kartOkuma = oku('../../../../../../lib/panel/urunler/kart-okuma.ts')

  it('kapı ilk ifadedir (params okunmadan önce); service_role, console, user_metadata yok; yazma çağrısı yok', () => {
    const govde = sayfa.slice(sayfa.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
    for (const d of [sayfa, kartOkuma]) {
      expect(d).not.toMatch(/service_role|console\.|user_metadata|raw_user_meta_data/)
      expect(d).not.toMatch(/\.(insert|update|upsert|delete)\(/)
      expect(d).not.toMatch(/katalog_urun_(ekle|guncelle)|katalog_yukle/)
    }
    expect(kartOkuma.match(/rpc\('([a-z_]+)'/g)).toEqual(["rpc('katalog_panel_model_oku'"])
  })
})
