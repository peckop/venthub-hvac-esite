import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { cleanup, render, screen, within } from '@testing-library/react'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import SiteSiparisleriSayfasi from './page'
import { SIPARIS_ANAHTARLARI, siparisMetniDilden } from './metin-dilden'

/** STS-107: panel › Site siparişleri (okuma). Ağ yok: Supabase ve kapı sahte. Oturumlu canlı ölçüm yapılmadı. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const yonlendir = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
/** STS-124: kiracı doğrulanmış belirteçten gelir; testte oturum sahte. Varsayılan: kiracı var; `null` yapılınca okuma sorgu atmaz ve ekran yetkisiz der. */
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const kiraci = vi.hoisted(() => vi.fn<() => Promise<string | null>>())
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: kiraci }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: yonlendir }),
}))

type Yanit = unknown[] | { kod: string }

function sahteIstemci(yanitlar: Partial<Record<string, Yanit>>) {
  const sahteFetch = async (girdi: RequestInfo | URL): Promise<Response> => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const yanit = yanitlar[adres.pathname.split('/').pop() ?? ''] ?? []
    if (!Array.isArray(yanit)) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir. */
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

const SIP = (id: string, durum: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  order_number: `W-${id}`,
  status: durum,
  payment_status: 'paid',
  payment_method: 'iyzico',
  total_amount: 1250.5,
  currency: 'TRY',
  created_at: `2026-12-${id.padStart(2, '0')}T10:00:00Z`,
  customer_email: `m${id}@example.com`,
  carrier: null,
  shipping_carrier: null,
  tracking_number: null,
  shipping_tracking_number: null,
  coupon_code: null,
  coupon_discount: null,
  shipping_address: { fullAddress: 'Örnek Mah. 1', district: 'Kadıköy', city: 'İstanbul' },
  shipping_method: 'standard',
  ...ek,
})

const SIPARISLER = [SIP('1', 'pending'), SIP('2', 'confirmed'), SIP('3', 'shipped'), SIP('4', 'delivered'), SIP('5', 'cancelled')]

async function ac(yanitlar: Partial<Record<string, Yanit>>, lang = 'tr', s?: string) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(yanitlar))
  const searchParams = Promise.resolve(s === undefined ? {} : { s })
  render(await coz(await SiteSiparisleriSayfasi({ params: Promise.resolve({ lang }), searchParams })))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  kiraci.mockReset()
  kiraci.mockResolvedValue(KIRACI)
  yonlendir.mockReset()
})
afterEach(() => cleanup())

const T = siparisMetniDilden('tr')
const kart = (no: string) => document.querySelector(`[data-siparis="${no}"]`) as HTMLElement

describe('site siparişleri sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(SiteSiparisleriSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('kiracı belirteçten okunamazsa sorgu atılmaz ve ekran yetkisiz der; boş liste gibi görünmez (STS-124)', async () => {
    kiraci.mockResolvedValue(null)
    await ac({ venthub_orders: [] })
    expect(screen.getByRole('alert').textContent).toBe(T['sy.goruntuleme-yok'])
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({}, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde; başlık hemen gelir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci({}))
    const el = await SiteSiparisleriSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    expect(suspenseBul(el)?.props.fallback).toBeTruthy()
    render(el)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T['pn.site-siparis-durum'])
  })

  it('başlık, alt metin ve devre dışı CSV düğmesi', async () => {
    await ac({ venthub_orders: SIPARISLER })
    expect(screen.getByText(T['sy.alt-siparis'])).toBeTruthy()
    const csv = screen.getByRole('button', { name: T['kh.csv'] })
    expect(csv.hasAttribute('disabled')).toBe(true)
    expect(csv.getAttribute('aria-disabled')).toBe('true')
    expect(csv.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
  })

  it('dört süzgeç sayaçlıdır; varsayılan Açık: yalnız pending/confirmed/processing, yeni → eski', async () => {
    await ac({ venthub_orders: [...SIPARISLER, SIP('6', 'processing')] })
    const sekmeler = screen.getAllByRole('tab').map((t) => t.textContent)
    expect(sekmeler).toEqual(['Açık · 3', 'Kargoda · 1', 'Kapanan · 2', 'Hepsi · 6'])
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Açık · 3')
    const nolar = [...document.querySelectorAll('[data-siparis]')].map((e) => e.getAttribute('data-siparis'))
    expect(nolar).toEqual(['6', '2', '1'])
  })

  it.each([
    ['kargoda', ['3']],
    ['kapanan', ['5', '4']],
    ['hepsi', ['5', '4', '3', '2', '1']],
    ['saçma', ['2', '1']],
  ])('?s=%s süzgeci', async (s, beklenen) => {
    await ac({ venthub_orders: SIPARISLER }, 'tr', s)
    expect([...document.querySelectorAll('[data-siparis]')].map((e) => e.getAttribute('data-siparis'))).toEqual(beklenen)
  })

  it('süzgeç seçimi adrese gider', async () => {
    await ac({ venthub_orders: SIPARISLER })
    screen.getByRole('tab', { name: /Kargoda/ }).click()
    expect(yonlendir).toHaveBeenCalledWith('/tr/panel/site-siparisleri?s=kargoda')
  })

  it('boş süzgeç: başlık ve açıklama; sipariş hiç yoksa da aynı boş durum', async () => {
    await ac({ venthub_orders: [SIP('4', 'delivered')] })
    expect(screen.getByText(T['sy.bos-siparis'])).toBeTruthy()
    expect(screen.getByText(T['sy.bos-ac-siparis'])).toBeTruthy()
  })

  it('yetkisiz ve okunamadı ayrı mesajlardır; ikisi de boş liste gibi görünmez', async () => {
    await ac({ venthub_orders: { kod: '42501' } })
    expect(screen.getByRole('alert').textContent).toBe(T['sy.goruntuleme-yok'])
    cleanup()
    await ac({ venthub_orders: { kod: 'XX000' } })
    expect(screen.getByRole('alert').textContent).toBe(T['liste.okunamadi'])
    expect(screen.queryByText(T['sy.bos-siparis'])).toBeNull()
  })

  it('kart: e-posta yoksa misafir; bilgi satırı boşları süzer; kupon ve kargo satırı', async () => {
    await ac({
      venthub_orders: [
        SIP('1', 'pending', { customer_email: null, payment_method: null }),
        SIP('2', 'shipped', { carrier: 'Aras', shipping_tracking_number: 'T-9', coupon_code: 'YAZ', coupon_discount: 50 }),
      ],
    }, 'tr', 'hepsi')
    const bos = within(kart('1')).getByText(T['sy.misafir'])
    expect(bos).toBeTruthy()
    expect(within(kart('1')).queryByText(/Aras/)).toBeNull()
    expect(within(kart('1')).queryByText(/·\s*$/)).toBeNull()
    // Prototip PanelSite.dc.html:74: "{taşıyıcı} · takip {no}" ve "Kupon {kod} · − {tutar}" (eksi işareti U+2212).
    expect(within(kart('2')).getByText('Aras · takip T-9')).toBeTruthy()
    expect(within(kart('2')).getByText(/^Kupon YAZ · − /)).toBeTruthy()
    expect(within(kart('2')).getByText(/^Kupon YAZ · − .*50,00/)).toBeTruthy()
    expect(within(kart('2')).getByText('m2@example.com')).toBeTruthy()
  })

  it('kargo ve kupon özeti: takip numarası yoksa taşıyıcı tek başına yazılır; indirimi olmayan kupon yalnız kodla; EN dilinde "tracking" ve "Coupon"', async () => {
    await ac({
      venthub_orders: [
        SIP('1', 'shipped', { carrier: 'Aras', shipping_tracking_number: null, coupon_code: 'SADE', coupon_discount: null }),
        SIP('2', 'shipped', { carrier: 'Yurtiçi', shipping_tracking_number: 'T-7', coupon_code: 'YAZ', coupon_discount: 50 }),
      ],
    }, 'tr', 'hepsi')
    expect(within(kart('1')).getByText('Aras')).toBeTruthy()
    expect(within(kart('1')).getByText('SADE')).toBeTruthy()
    expect(within(kart('1')).queryByText(/takip|Kupon/)).toBeNull()
    cleanup()
    await ac({ venthub_orders: [SIP('2', 'shipped', { carrier: 'Yurtiçi', shipping_tracking_number: 'T-7', coupon_code: 'YAZ', coupon_discount: 50 })] }, 'en', 'hepsi')
    expect(within(kart('2')).getByText('Yurtiçi · tracking T-7')).toBeTruthy()
    expect(within(kart('2')).getByText(/^Coupon YAZ · − /)).toBeTruthy()
  })

  it('ayrıntı: kalemler, teslimat, notlar ve geçmiş (iade dahil), boş durumlar', async () => {
    await ac({
      venthub_orders: [SIP('1', 'confirmed'), SIP('2', 'confirmed')],
      venthub_order_items: [{ order_id: '1', product_name: 'Radyal Fan', quantity: 2, unit_price: 100 }],
      order_notes: [{ order_id: '1', note: 'Aranacak', is_internal: true, created_at: '2026-12-02T08:00:00Z' }],
      admin_audit_log: [{ row_pk: '1', at: '2026-12-03T08:00:00Z', onceki: 'pending', sonra: 'confirmed', comment: 'status → confirmed' }],
      order_refund_events: [{ order_id: '1', amount: 40, reason: 'Hasarlı', created_at: '2026-12-04T08:00:00Z' }],
    })
    const k1 = kart('1')
    expect(within(k1).getByText(/Radyal Fan · 2 adet/)).toBeTruthy()
    expect(within(k1).getByText(/Örnek Mah\. 1, Kadıköy, İstanbul/)).toBeTruthy()
    expect(within(k1).getByText(/Aranacak/)).toBeTruthy()
    const gecmis = within(k1).getAllByText(/Bekliyor → Onaylandı|Hasarlı/)
    expect(gecmis).toHaveLength(2)
    expect(gecmis[0]?.textContent).toMatch(/Hasarlı/)
    const k2 = kart('2')
    expect(within(k2).getByText(T['sy.not-yok'])).toBeTruthy()
    expect(within(k2).getByText(T['sy.gecmis-yok'])).toBeTruthy()
  })

  it('geçmiş okunamadıysa söylenir, "geçmiş yok" denmez', async () => {
    await ac({ venthub_orders: [SIP('1', 'confirmed')], admin_audit_log: { kod: '42501' } })
    expect(within(kart('1')).getByText(T['sy.gecmis-okunamadi'])).toBeTruthy()
    expect(within(kart('1')).queryByText(T['sy.gecmis-yok'])).toBeNull()
  })

  it('kayıtta updated_at yoksa durum değiştiren her düğme ve alan devre dışı + "Henüz açık değil"', async () => {
    await ac({ venthub_orders: [SIP('2', 'confirmed'), SIP('3', 'shipped')] }, 'tr', 'hepsi')
    for (const no of ['2', '3']) {
      const duğmeler = within(kart(no)).getAllByRole('button')
      expect(duğmeler.length).toBeGreaterThan(3)
      for (const d of duğmeler) {
        expect(d.hasAttribute('disabled'), d.textContent ?? '').toBe(true)
        expect(d.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
      }
      for (const alan of within(kart(no)).getAllByRole('textbox')) expect(alan.hasAttribute('disabled')).toBe(true)
    }
    // confirmed → processing, shipped, cancelled; ardından Not ekle ve Satış siparişini aç (hedef rotası yok)
    expect(within(kart('2')).getAllByRole('button').map((b) => b.textContent)).toEqual([sozluk('tr')['sy.e-processing'], sozluk('tr')['sy.e-shipped'], T['bl.e-iptal'], T['cp.y-not'], T['sy.erp-ac']])
  })

  it('teslim edilmiş siparişte İptal et çizilmez; iptal edilmişte de değil; ödeme geçiş düğmesi yok; son durum notu var', async () => {
    await ac({ venthub_orders: [SIP('4', 'delivered'), SIP('5', 'cancelled')] }, 'tr', 'hepsi')
    for (const no of ['4', '5']) {
      expect(within(kart(no)).queryByRole('button', { name: /İptal et/ })).toBeNull()
      expect(within(kart(no)).queryByRole('button', { name: /Öde/ })).toBeNull()
      expect(within(kart(no)).getByText(T['sy.son-durum'])).toBeTruthy()
    }
    expect(within(kart('4')).getByRole('button', { name: T['sy.iade-ac'] })).toBeTruthy()
    expect(within(kart('5')).queryByRole('button', { name: T['sy.iade-ac'] })).toBeNull()
  })

  it('neden alanı yalnız geçiş penceresinde (kapalıyken kartta yok); kargo ve takip alanı yalnız "kargoya verildi"nin sonraki adım olduğu kartta ve devre dışı (kargoya verildi paneli kapalı); not alanı devre dışı', async () => {
    await ac({ venthub_orders: [SIP('1', 'pending'), SIP('2', 'confirmed'), SIP('3', 'shipped'), SIP('4', 'delivered')] }, 'tr', 'hepsi')
    for (const no of ['1', '2', '3', '4']) expect(within(kart(no)).queryByLabelText(new RegExp(T['es.f-neden'])), no).toBeNull()
    for (const no of ['1', '3', '4']) {
      expect(within(kart(no)).queryByLabelText(new RegExp(T['sv.kargo'])), no).toBeNull()
      expect(within(kart(no)).queryByLabelText(new RegExp(T['sy.f-takip'])), no).toBeNull()
    }
    expect(within(kart('2')).getByLabelText(new RegExp(T['sv.kargo'])).hasAttribute('disabled')).toBe(true)
    expect(within(kart('2')).getByLabelText(new RegExp(T['sy.f-takip'])).hasAttribute('disabled')).toBe(true)
    expect(within(kart('4')).getByLabelText(T['sy.f-not'], { exact: false }).hasAttribute('disabled')).toBe(true)
  })

  it('para birimi siparişten; EN dilinde tarih ve metin İngilizce', async () => {
    await ac({ venthub_orders: [SIP('1', 'pending', { currency: 'USD' })] }, 'en')
    expect(within(kart('1')).getByText(/\$1,250\.50/)).toBeTruthy()
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Open · 1')
  })

  it('kart başlığındaki tarih panelTarih biçimindedir (gg.aa.yyyy, iki dilde de aynı); "Ara"/"Dec" ay adı yok', async () => {
    await ac({ venthub_orders: [SIP('1', 'pending')] })
    const baslik = (kart('1').querySelector('summary') as HTMLElement).textContent ?? ''
    expect(baslik).toContain('01.12.2026')
    expect(baslik).not.toMatch(/Ara\b|Dec\b/)
    cleanup()
    await ac({ venthub_orders: [SIP('1', 'pending')] }, 'en')
    expect((kart('1').querySelector('summary') as HTMLElement).textContent).toContain('01.12.2026')
  })

  it('CSV düğmesi süzgeçle aynı satırdadır, çerçeveli ve devre dışıdır ("Henüz açık değil"); kart başlığı kalıbın başlığıdır', async () => {
    await ac({ venthub_orders: [SIP('1', 'pending')] })
    const csv = screen.getByRole('button', { name: T['kh.csv'] })
    expect(csv.hasAttribute('disabled')).toBe(true)
    expect(csv.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
    expect(csv.parentElement?.parentElement?.contains(screen.getByRole('tablist'))).toBe(true)
    expect(screen.getByRole('main').id).toBe('icerik')
  })

  it('sınır aşılırsa uyarı satırı', { timeout: 30_000 }, async () => {
    const cok = Array.from({ length: 201 }, (_, i) => SIP(String(i + 1), 'pending'))
    await ac({ venthub_orders: cok })
    expect(screen.getByRole('status').textContent).toContain('200')
  })
})

describe('sözlük paritesi', () => {
  it('her anahtar iki dilde dolu', () => {
    for (const dil of ['tr', 'en'] as const) {
      const m = siparisMetniDilden(dil)
      for (const a of SIPARIS_ANAHTARLARI) expect(m[a].trim(), `${dil}/${a}`).not.toBe('')
    }
  })
})
