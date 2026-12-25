import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import KuponlarSayfasi from './page'
import { KUPON_ANAHTARLARI, kuponMetniDilden } from './metin-dilden'

/** Panel › Site › Kuponlar (okuma + Deneme). Ağ yok: Supabase ve kapı sahte. Oturumlu canlı ölçüm yapılmadı. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const yonlendir = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: yonlendir }),
}))

type Yanit = unknown[] | { kod: string }

function sahteIstemci(yanit: Yanit) {
  const sahteFetch = async (): Promise<Response> => {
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

const KUPON = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  code: `KOD${id}`,
  discount_type: 'percentage',
  discount_value: 10,
  minimum_order_amount: null,
  usage_limit: null,
  used_count: 0,
  is_active: true,
  valid_from: null,
  valid_until: null,
  created_at: `2026-12-${id.padStart(2, '0')}T10:00:00Z`,
  ...ek,
})
const KUPONLAR = [KUPON('1'), KUPON('2', { is_active: false }), KUPON('3'), KUPON('4', { discount_type: 'fixed_amount', discount_value: 50, is_active: false })]

async function ac(yanit: Yanit, lang = 'tr', s?: string) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(yanit))
  const searchParams = Promise.resolve(s === undefined ? {} : { s })
  render(await coz(await KuponlarSayfasi({ params: Promise.resolve({ lang }), searchParams })))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  yonlendir.mockReset()
})
afterEach(() => cleanup())

const T = kuponMetniDilden('tr')
const kart = (id: string) => document.querySelector(`[data-kupon="${id}"]`) as HTMLElement
const kartlar = () => [...document.querySelectorAll('[data-kupon]')].map((e) => e.getAttribute('data-kupon'))

describe('kuponlar sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(KuponlarSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac([], 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde; başlık hemen gelir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci([]))
    const el = await KuponlarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    expect(suspenseBul(el)?.props.fallback).toBeTruthy()
    render(el)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(T['pn.site-kuponlar'])
  })

  it('başlık, alt metin ve devre dışı "+ Yeni kupon" düğmesi', async () => {
    await ac(KUPONLAR)
    expect(screen.getByText(T['sy.alt-kupon'])).toBeTruthy()
    const yeni = screen.getByRole('button', { name: T['sy.yeni-kupon'] })
    expect(yeni.hasAttribute('disabled')).toBe(true)
    expect(yeni.getAttribute('aria-disabled')).toBe('true')
    expect(yeni.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
  })

  it('üç süzgeç sayaçlıdır; varsayılan Etkin; yeni → eski', async () => {
    await ac(KUPONLAR)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Etkin · 2', 'Durdurulmuş · 2', 'Hepsi · 4'])
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Etkin · 2')
    expect(kartlar()).toEqual(['3', '1'])
  })

  it.each([
    ['pasif', ['4', '2']],
    ['hepsi', ['4', '3', '2', '1']],
    ['saçma', ['3', '1']],
  ])('?s=%s süzgeci', async (s, beklenen) => {
    await ac(KUPONLAR, 'tr', s)
    expect(kartlar()).toEqual(beklenen)
  })

  it('süzgeç seçimi adrese gider', async () => {
    await ac(KUPONLAR)
    screen.getByRole('tab', { name: /Durdurulmuş/ }).click()
    expect(yonlendir).toHaveBeenCalledWith('/tr/panel/kuponlar?s=pasif')
  })

  it('boş süzgeç ve boş tablo: başlık ve açıklama', async () => {
    await ac([KUPON('2', { is_active: false })])
    expect(screen.getByText(T['sy.bos-kupon'])).toBeTruthy()
    expect(screen.getByText(T['sy.bos-ac-kupon'])).toBeTruthy()
    cleanup()
    await ac([])
    expect(screen.getByText(T['sy.bos-kupon'])).toBeTruthy()
  })

  it('görüntüleme yetkisi yok, okunamadı ve boş liste üç ayrı durumdur', async () => {
    await ac({ kod: '42501' })
    expect(screen.getByRole('alert').textContent).toBe('Bu ekranı görüntüleme yetkin yok.')
    expect(screen.queryByText(T['sy.bos-kupon'])).toBeNull()
    cleanup()
    await ac({ kod: 'XX000' })
    expect(screen.getByRole('alert').textContent).toBe(T['liste.okunamadi'])
    expect(screen.queryByText(T['sy.bos-kupon'])).toBeNull()
  })

  it('kart: kod başlık, rozet, yüzde bilgisi, süresiz, kullanım ∞, en az tutar yok', async () => {
    await ac(KUPONLAR, 'tr', 'hepsi')
    const k = kart('1')
    expect(within(k).getByText('KOD1')).toBeTruthy()
    expect(within(k).getByText('Etkin')).toBeTruthy()
    expect(within(k).getByText('%10 indirim')).toBeTruthy()
    expect(within(k).getByText('Süresiz')).toBeTruthy()
    expect(within(k).getByText('Kullanım 0 / ∞')).toBeTruthy()
    expect(within(k.querySelector('summary') as HTMLElement).queryByText(/^En az /)).toBeNull()
    expect(within(kart('2')).getByText('Durduruldu')).toBeTruthy()
  })

  it('kart: sabit tutar, tek taraflı geçerlilik "—", sınır ve en az tutar dolu', async () => {
    await ac(
      [KUPON('1', { discount_type: 'fixed_amount', discount_value: 50, valid_until: '2026-12-31T10:00:00Z', usage_limit: 5, used_count: 2, minimum_order_amount: 200 })],
      'tr',
    )
    const k = kart('1')
    expect(k.textContent).toContain('indirim')
    expect(within(k).getByText(/^Geçerli — – /)).toBeTruthy()
    expect(within(k).getByText('Kullanım 2 / 5')).toBeTruthy()
    expect(within(k.querySelector('summary') as HTMLElement).getByText(/^En az /)).toBeTruthy()
    expect(within(k).getByText(/50/)).toBeTruthy()
  })

  it('bilinmeyen indirim türü ham gösterilir', async () => {
    await ac([KUPON('1', { discount_type: 'bogo', discount_value: 3 })])
    expect(within(kart('1')).getAllByText(/bogo/).length).toBeGreaterThan(0)
  })

  it('kupon geçmişi bölümü çizilmez; kullanıcı kimliği yok', async () => {
    await ac(KUPONLAR)
    expect(screen.queryByText(/geçmiş|Henüz veri yok/i)).toBeNull()
    expect(kart('1').textContent).not.toMatch(/user|created_by|tenant/i)
  })

  it('yazma yüzeyi devre dışı + "Henüz açık değil"; Durdur / Etkinleştir duruma göre', async () => {
    await ac(KUPONLAR, 'tr', 'hepsi')
    for (const no of ['1', '2']) {
      for (const d of within(kart(no)).getAllByRole('button')) {
        expect(d.hasAttribute('disabled'), d.textContent ?? '').toBe(true)
        expect(d.getAttribute('aria-disabled')).toBe('true')
        expect(d.getAttribute('title')).toBe(T['pu.henuz-acik-degil'])
      }
    }
    expect(within(kart('1')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Kaydet', 'Durdur'])
    expect(within(kart('2')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Kaydet', 'Etkinleştir'])
    const duzenleme = within(kart('1')).getByLabelText(new RegExp(T['sy.f-deger']))
    expect(duzenleme.hasAttribute('disabled')).toBe(true)
  })

  it('Deneme: alan boşken yönerge; tutar yazılınca indirim ve ödenecek; uygulanmaz ve sıfır nedenleri ayrı', async () => {
    await ac(
      [KUPON('1'), KUPON('2', { is_active: false }), KUPON('3', { discount_value: 0.0001, discount_type: 'fixed_amount' }), KUPON('4', { minimum_order_amount: 500 })],
      'tr',
      'hepsi',
    )
    const dene = (no: string) => within(kart(no)).getByLabelText(new RegExp(T['sy.f-dene']))
    const sonuc = (no: string) => within(kart(no)).getByRole('status').textContent
    expect(dene('1').hasAttribute('disabled')).toBe(false)
    expect(sonuc('1')).toBe(T['sy.dene-ac'])
    fireEvent.change(dene('1'), { target: { value: '1000' } })
    expect(sonuc('1')).toMatch(/^İndirim .*100,00.*; ödenecek .*900,00.*\.$/)
    fireEvent.change(dene('1'), { target: { value: '' } })
    expect(sonuc('1')).toBe(T['sy.dene-ac'])
    fireEvent.change(dene('2'), { target: { value: '1000' } })
    expect(sonuc('2')).toBe(T['sy.dene-not_applicable'])
    fireEvent.change(dene('4'), { target: { value: '499,99' } })
    expect(sonuc('4')).toBe(T['sy.dene-not_applicable'])
    fireEvent.change(dene('4'), { target: { value: '500' } })
    expect(sonuc('4')).toMatch(/^İndirim /)
    fireEvent.change(dene('1'), { target: { value: 'abc' } })
    expect(sonuc('1')).toBe(T['sy.dene-gecersiz'])
    fireEvent.change(dene('1'), { target: { value: '0' } })
    expect(sonuc('1')).toBe(T['sy.dene-gecersiz'])
  })

  it('Deneme: sıfır indirim çıkan kupon ayrı mesaj verir', async () => {
    await ac([KUPON('1', { discount_value: 0 })])
    // Veritabanında değer > 0 kısıtı vardır; yine de sunucudaki "sıfır indirim" dalı ekranda ayrı mesajdır (apply-coupon ile aynı).
    fireEvent.change(within(kart('1')).getByLabelText(new RegExp(T['sy.f-dene'])), { target: { value: '100' } })
    expect(within(kart('1')).getByRole('status').textContent).toBe(T['sy.dene-zero_discount'])
  })

  it('EN dilinde metin ve adres İngilizce dilli', async () => {
    await ac(KUPONLAR, 'en')
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Active · 2')
    expect(within(kart('1')).getByText('10% off')).toBeTruthy()
    expect(within(kart('1')).getByText('No expiry')).toBeTruthy()
    screen.getByRole('tab', { name: /Stopped/ }).click()
    expect(yonlendir).toHaveBeenCalledWith('/en/panel/kuponlar?s=pasif')
  })

  it('sınır aşılırsa uyarı satırı', async () => {
    const cok = Array.from({ length: 201 }, (_, i) => KUPON(String(i + 1), { created_at: `2026-11-01T00:${String(i % 60).padStart(2, '0')}:00Z` }))
    await ac(cok)
    expect(document.querySelector('[data-kesildi]')?.textContent).toContain('200')
  })
})

describe('sözlük paritesi', () => {
  it('her anahtar iki dilde dolu', () => {
    for (const dil of ['tr', 'en'] as const) {
      const m = kuponMetniDilden(dil)
      for (const a of KUPON_ANAHTARLARI) expect(m[a].trim(), `${dil}/${a}`).not.toBe('')
    }
  })
})
