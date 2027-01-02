import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import IadelerSayfasi from './page'
import { IADE_ANAHTARLARI, iadeMetniDilden } from './metin-dilden'

/**
 * Panel › Site › İadeler (okuma). Ağ yok: Supabase ve kapı sahte. Oturumlu canlı ölçüm yapılmadı. İade listesi `admin_iade_listesi` yönetici işlevidir
 * (tutar ve yönetici notu yalnız ondan gelir); sahte yanıtta her satıra `toplam` (pencere sayımı) eklenir, satır kendi `toplam`ını taşıyorsa o kalır.
 */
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
    const ham = yanitlar[adres.pathname.split('/').pop() ?? ''] ?? []
    const yanit = Array.isArray(ham) ? ham.map((r) => (typeof r === 'object' && r !== null && !('toplam' in r) ? { ...r, toplam: ham.length } : r)) : ham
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

const IADE = (id: string, durum: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  order_id: `o${id}`,
  status: durum,
  reason: `Neden ${id}`,
  description: null,
  requested_at: `2026-12-${id.padStart(2, '0')}T10:00:00Z`,
  approved_at: null,
  processed_at: null,
  completed_at: null,
  user_id: 'u-gizli',
  refund_amount: null,
  admin_notes: null,
  ...ek,
})
const SIPARISLER = ['1', '2', '3', '4', '5', '6', '7'].map((id) => ({ id: `o${id}`, order_number: `W-${id}`, customer_email: `m${id}@example.com` }))
const IADELER = [IADE('1', 'requested'), IADE('2', 'approved'), IADE('3', 'in_transit'), IADE('4', 'received'), IADE('5', 'refunded'), IADE('6', 'rejected'), IADE('7', 'cancelled')]

async function ac(yanitlar: Partial<Record<string, Yanit>>, lang = 'tr', s?: string) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(yanitlar))
  const searchParams = Promise.resolve(s === undefined ? {} : { s })
  render(await coz(await IadelerSayfasi({ params: Promise.resolve({ lang }), searchParams })))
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

const T = iadeMetniDilden('tr')
const kart = (id: string) => document.querySelector(`[data-iade="${id}"]`) as HTMLElement
const kartlar = () => [...document.querySelectorAll('[data-iade]')].map((e) => e.getAttribute('data-iade'))
const TUM = { admin_iade_listesi: IADELER, venthub_orders: SIPARISLER }

describe('iadeler sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(IadelerSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('kiracı belirteçten okunamazsa sorgu atılmaz ve ekran yetkisiz der; boş liste gibi görünmez (STS-124)', async () => {
    kiraci.mockResolvedValue(null)
    await ac({ admin_iade_listesi: [] })
    expect(screen.getByRole('alert').textContent).toBe(T['sy.goruntuleme-yok'])
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({}, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde; başlık hemen gelir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci({}))
    const el = await IadelerSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    expect(suspenseBul(el)?.props.fallback).toBeTruthy()
    render(el)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T['pn.site-iadeler'])
  })

  it('başlık, alt metin ve "+ Yeni iade" düğmesi: etkin görünür (TSR-277), arka ucu yok: basılınca "Henüz açık değil" iletisi, yazma çağrısı yok', async () => {
    await ac(TUM)
    expect(screen.getByText(T['sy.alt-iade'])).toBeTruthy()
    const yeni = screen.getByRole('button', { name: T['sy.yeni-iade'] })
    expect(yeni.hasAttribute('disabled')).toBe(false)
    expect(screen.queryByText(T['pu.henuz-acik-degil'] ?? '', { selector: '[role="status"]' })).toBeNull()
    fireEvent.click(yeni)
    expect(screen.getByText(T['pu.henuz-acik-degil'] ?? '', { selector: '[role="status"]' })).toBeTruthy()
  })

  it('üç süzgeç sayaçlıdır; varsayılan Açık: talep, onay, yolda, teslim alındı; yeni → eski', async () => {
    await ac(TUM)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Açık · 4', 'Kapanan · 3', 'Hepsi · 7'])
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Açık · 4')
    expect(kartlar()).toEqual(['4', '3', '2', '1'])
  })

  it.each([
    ['kapanan', ['7', '6', '5']],
    ['hepsi', ['7', '6', '5', '4', '3', '2', '1']],
    ['saçma', ['4', '3', '2', '1']],
  ])('?s=%s süzgeci', async (s, beklenen) => {
    await ac(TUM, 'tr', s)
    expect(kartlar()).toEqual(beklenen)
  })

  it('süzgeç seçimi adrese gider', async () => {
    await ac(TUM)
    screen.getByRole('tab', { name: /Kapanan/ }).click()
    expect(yonlendir).toHaveBeenCalledWith('/tr/panel/iadeler?s=kapanan')
  })

  it('bilinmeyen durum kodu yalnız Hepsi\'nde, ham kodla ve nötr rozetle görünür', async () => {
    await ac({ admin_iade_listesi: [IADE('1', 'beklemede-x')], venthub_orders: SIPARISLER }, 'tr', 'hepsi')
    expect(within(kart('1')).getByText('beklemede-x')).toBeTruthy()
    expect(within(kart('1')).queryByText(T['sy.son-durum'])).toBeNull()
    cleanup()
    await ac({ admin_iade_listesi: [IADE('1', 'beklemede-x')], venthub_orders: SIPARISLER })
    expect(kartlar()).toEqual([])
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Açık · 0', 'Kapanan · 0', 'Hepsi · 1'])
  })

  it('boş süzgeç: başlık ve açıklama; iade hiç yoksa da aynı boş durum', async () => {
    await ac({ admin_iade_listesi: [IADE('5', 'refunded')], venthub_orders: SIPARISLER })
    expect(screen.getByText(T['sy.bos-iade'])).toBeTruthy()
    expect(screen.getByText(T['sy.bos-ac-iade'])).toBeTruthy()
    cleanup()
    await ac({ admin_iade_listesi: [] })
    expect(screen.getByText(T['sy.bos-iade'])).toBeTruthy()
  })

  it('yetkisiz ve okunamadı ayrı mesajlardır; ikisi de boş liste gibi görünmez', async () => {
    await ac({ admin_iade_listesi: { kod: '42501' } })
    expect(screen.getByRole('alert').textContent).toBe(T['sy.goruntuleme-yok'])
    cleanup()
    await ac({ admin_iade_listesi: { kod: 'XX000' } })
    expect(screen.getByRole('alert').textContent).toBe(T['liste.okunamadi'])
    expect(screen.queryByText(T['sy.bos-iade'])).toBeNull()
  })

  it('kart: başlık "Sipariş <no>", durum rozeti, e-posta; e-posta yoksa misafir', async () => {
    await ac({ admin_iade_listesi: [IADE('1', 'approved'), IADE('2', 'approved')], venthub_orders: [SIPARISLER[0], { id: 'o2', order_number: 'W-2', customer_email: null }] })
    expect(within(kart('1')).getByText('Sipariş W-1')).toBeTruthy()
    expect(within(kart('1')).getByText('Onaylandı')).toBeTruthy()
    expect(within(kart('1')).getByText('m1@example.com')).toBeTruthy()
    expect(within(kart('2')).getByText(T['sy.misafir'])).toBeTruthy()
  })

  it('sipariş okunamadıysa kart yine çizilir, söylenir; e-posta "misafir" denmez', async () => {
    await ac({ admin_iade_listesi: [IADE('1', 'approved')], venthub_orders: { kod: 'XX000' } })
    expect(within(kart('1')).getByText(T['sy.iade-sip-okunamadi'])).toBeTruthy()
    expect(within(kart('1')).queryByText(T['sy.misafir'])).toBeNull()
  })

  it('ayrıntı: neden, açıklama ve yalnız dolu tarihler; tutar yoksa tutar bölümü çizilmez, iç not boşsa "Not yok."; kullanıcı kimliği yok', async () => {
    await ac({
      admin_iade_listesi: [IADE('1', 'approved', { description: 'Kutu ezik', approved_at: '2026-12-02T08:00:00Z' })],
      venthub_orders: SIPARISLER,
    })
    const k = kart('1')
    expect(within(k).getByText('Neden 1')).toBeTruthy()
    expect(within(k).getByText('Kutu ezik')).toBeTruthy()
    expect(within(k).getByText(/^Talep edildi · /)).toBeTruthy()
    expect(within(k).getByText(/^Onaylandı · /)).toBeTruthy()
    expect(within(k).queryByText(/^İşleme alındı · /)).toBeNull()
    expect(within(k).queryByText(/^Tamamlandı · /)).toBeNull()
    const basliklar = within(k).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(basliklar).toEqual([T['es.f-neden'], T['sy.iade-tarihler'], T['sy.f-not']])
    expect(within(k).getByText(T['sy.not-yok'])).toBeTruthy()
    expect(k.textContent).not.toMatch(/user|u-gizli|₺|TRY/i)
  })

  it('iade tutarı TR biçimiyle ve iç not görünür; null tutar bölümü çizilmez, sıfır tutar çizilir', async () => {
    await ac({
      admin_iade_listesi: [IADE('1', 'refunded', { refund_amount: 1250.5, admin_notes: 'Kargo hasar raporu ekli' }), IADE('2', 'rejected', { refund_amount: 0 }), IADE('3', 'requested')],
      venthub_orders: SIPARISLER,
    }, 'tr', 'hepsi')
    const k = kart('1')
    expect(within(k).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([T['es.f-neden'], T['sy.iade-tarihler'], T['sy.i-tutar'], T['sy.f-not']])
    expect(within(k).getAllByText(/1\.250,50/)).toHaveLength(2)
    expect(within(k.querySelector('details > div') as HTMLElement).getByText(/1\.250,50/)).toBeTruthy()
    expect(within(k).getByText('Kargo hasar raporu ekli')).toBeTruthy()
    expect(within(k).queryByText(T['sy.not-yok'])).toBeNull()
    expect(within(kart('2')).getByText(T['sy.i-tutar'])).toBeTruthy()
    expect(within(kart('2').querySelector('details > div') as HTMLElement).getByText(/0,00/)).toBeTruthy()
    expect(within(kart('3')).queryByText(T['sy.i-tutar'])).toBeNull()
    expect(within(kart('3')).getByText(T['sy.not-yok'])).toBeTruthy()
  })

  it('kapalı kart özeti: belirlenmiş iade tutarı "İade tutarı <tutar>" olarak e-posta ile tarih arasında durur (prototip PanelSite.dc.html:88); tutar yoksa satır çizilmez', async () => {
    await ac({
      admin_iade_listesi: [IADE('1', 'received', { refund_amount: 1250, requested_at: '2026-12-23T10:00:00Z' }), IADE('2', 'requested')],
      venthub_orders: SIPARISLER,
    }, 'tr', 'hepsi')
    const ozet1 = (kart('1').querySelector('summary') as HTMLElement).textContent ?? ''
    expect(ozet1).toContain('İade tutarı ₺1.250,00')
    expect(ozet1.indexOf('m1@example.com')).toBeLessThan(ozet1.indexOf('İade tutarı'))
    expect(ozet1.indexOf('İade tutarı')).toBeLessThan(ozet1.indexOf('2026'))
    expect((kart('2').querySelector('summary') as HTMLElement).textContent).not.toContain(T['sy.iade-tutar-v'].split('{t}')[0] ?? 'yok')
    // Tutar yalnız kapalı kartın özetinde ikinci kez yazılmaz: açık bölümdeki "Geri ödenecek tutar" ayrıdır.
    expect(within(kart('1')).getAllByText(/1\.250,00/).length).toBe(2)
  })

  it('EN dilinde özet satırı İngilizce ("Return value")', async () => {
    await ac({ admin_iade_listesi: [IADE('1', 'received', { refund_amount: 1250 })], venthub_orders: SIPARISLER }, 'en', 'hepsi')
    expect((kart('1').querySelector('summary') as HTMLElement).textContent).toContain('Return value')
  })

  it('boş metin ve yalnız boşluk iç not da "Not yok." sayılır (null ile ayrılmaz)', async () => {
    await ac({ admin_iade_listesi: [IADE('1', 'approved', { admin_notes: '' }), IADE('2', 'approved', { admin_notes: '   ' })], venthub_orders: SIPARISLER })
    expect(within(kart('1')).getByText(T['sy.not-yok'])).toBeTruthy()
    expect(within(kart('2')).getByText(T['sy.not-yok'])).toBeTruthy()
  })

  it('EN dilinde tutar İngilizce biçimli, iç not başlığı İngilizce', async () => {
    await ac({ admin_iade_listesi: [IADE('1', 'refunded', { refund_amount: 1250.5, admin_notes: 'x' })], venthub_orders: SIPARISLER }, 'en', 'hepsi')
    expect(within(kart('1').querySelector('details > div') as HTMLElement).getByText(/1,250\.50/)).toBeTruthy()
    expect(within(kart('1')).getByText('Internal note (not shown to the customer)')).toBeTruthy()
  })

  it('okuma işlevi düşerse (ağ, sunucu hatası, bozuk yanıt) boş liste çizilmez; okunamadı söylenir', async () => {
    for (const bozuk of [{ kod: 'XX000' }, [IADE('1', 'approved', { refund_amount: 'x' })]] as Yanit[]) {
      await ac({ admin_iade_listesi: bozuk, venthub_orders: SIPARISLER })
      expect(screen.getByRole('alert').textContent).toBe(T['liste.okunamadi'])
      expect(screen.queryByText(T['sy.bos-iade'])).toBeNull()
      expect(kartlar()).toEqual([])
      cleanup()
    }
  })

  it('yönetici olmayan oturum (42501): görüntüleme yetkisi yok metni; iç not ve tutar sızmaz', async () => {
    await ac({ admin_iade_listesi: { kod: '42501' } })
    expect(screen.getByRole('alert').textContent).toBe(T['sy.goruntuleme-yok'])
    expect(document.body.textContent).not.toContain(T['sy.f-not'])
  })

  it('iç not ve kullanıcı kimliği üst bölümde (rozet, başlık, özet satırı) görünmez', async () => {
    await ac({ admin_iade_listesi: [IADE('1', 'approved', { admin_notes: 'GIZLI-NOT' })], venthub_orders: SIPARISLER })
    expect((kart('1').querySelector('summary') as HTMLElement).textContent).not.toContain('GIZLI-NOT')
    expect(kart('1').textContent).not.toContain('u-gizli')
  })

  it('kayıtta updated_at yoksa geçiş düğmeleri ve alanlar devre dışı + "Henüz açık değil"; "Siparişe git" gerçek bağlantı', async () => {
    await ac(TUM, 'tr', 'hepsi')
    for (const no of ['1', '2', '3', '4']) {
      const duğmeler = within(kart(no)).getAllByRole('button')
      expect(duğmeler.length).toBeGreaterThan(0)
      for (const d of duğmeler) {
        expect(d.hasAttribute('disabled'), d.textContent ?? '').toBe(true)
        expect(d.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
      }
      for (const alan of within(kart(no)).queryAllByRole('textbox')) expect(alan.hasAttribute('disabled')).toBe(true)
    }
    expect(within(kart('1')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Onayla', 'Reddet', 'İptal et'])
    expect(within(kart('2')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Yolda', 'İptal et'])
    expect(within(kart('3')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Teslim alındı', 'İptal et'])
    expect(within(kart('4')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Parayı iade et'])
    const baglanti = within(kart('1')).getByRole('link', { name: T['sy.sip-git'] })
    expect(baglanti.getAttribute('href')).toBe('/tr/panel/site-siparisleri')
    expect(baglanti.hasAttribute('disabled')).toBe(false)
  })

  it('para iadesi tutar alanı yalnız "teslim alındı" durumunda ve devre dışı; kargo/takip alanı hiçbir kartta yok (geçiş işlevi taşımıyor); son durumda alan ve düğme yok, not var', async () => {
    await ac(TUM, 'tr', 'hepsi')
    for (const no of ['1', '2', '3']) expect(within(kart(no)).queryByLabelText(new RegExp(T['sy.f-iade-tutar']))).toBeNull()
    for (const no of ['1', '2', '3', '4']) {
      expect(within(kart(no)).queryByLabelText(new RegExp(T['sv.kargo']))).toBeNull()
      expect(within(kart(no)).queryByLabelText(new RegExp(T['sy.f-takip']))).toBeNull()
    }
    expect(within(kart('4')).getByLabelText(new RegExp(T['sy.f-iade-tutar'])).hasAttribute('disabled')).toBe(true)
    for (const no of ['5', '6', '7']) {
      expect(within(kart(no)).queryAllByRole('button')).toHaveLength(0)
      expect(within(kart(no)).queryAllByRole('textbox')).toHaveLength(0)
      expect(within(kart(no)).getByText(T['sy.son-durum'])).toBeTruthy()
    }
  })

  it('EN dilinde metin ve adres İngilizce dilli', async () => {
    await ac(TUM, 'en')
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Open · 4')
    expect(within(kart('1')).getByText('Order W-1')).toBeTruthy()
    expect(within(kart('1')).getByRole('link', { name: 'Go to order' }).getAttribute('href')).toBe('/en/panel/site-siparisleri')
  })

  it('sınır aşılırsa uyarı satırı', async () => {
    const cok = Array.from({ length: 200 }, (_, i) => IADE(String(i + 1), 'requested', { toplam: 201, requested_at: `2026-11-01T00:${String(i % 60).padStart(2, '0')}:00Z` }))
    await ac({ admin_iade_listesi: cok })
    expect(screen.getByRole('status').textContent).toContain('200')
  })
})

describe('sözlük paritesi', () => {
  it('her anahtar iki dilde dolu', () => {
    for (const dil of ['tr', 'en'] as const) {
      const m = iadeMetniDilden(dil)
      for (const a of IADE_ANAHTARLARI) expect(m[a].trim(), `${dil}/${a}`).not.toBe('')
    }
  })
})
