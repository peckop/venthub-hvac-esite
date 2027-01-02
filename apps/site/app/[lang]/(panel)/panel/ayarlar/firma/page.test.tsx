import { cleanup, render, screen } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import FirmaBilgileriSayfasi from './page'

/** TSR-256 PR1: panel › Ayarlar › Firma bilgileri (okuma ve çizim). Ağ yok: Supabase, kapı ve yönlendirme sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ refresh: vi.fn() }),
}))

const KIRACI = '11111111-1111-4111-8111-111111111111'

interface Sonuc {
  data?: unknown
  error?: { code?: string } | null
  firlat?: boolean
}

function sahteIstemci(o: { sonuc: Sonuc; kiraci?: string | null }) {
  const inFn = vi.fn(async () => {
    if (o.sonuc.firlat === true) throw new Error('fetch failed')
    return { data: o.sonuc.data ?? null, error: o.sonuc.error ?? null }
  })
  const kiraci = o.kiraci === undefined ? KIRACI : o.kiraci
  const from = vi.fn(() => ({ select: () => ({ eq: () => ({ in: inFn }) }) }))
  return {
    istemci: {
      auth: {
        getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
        getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
      },
      from,
    },
    from,
  }
}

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

async function ac(o: Parameters<typeof sahteIstemci>[0], lang = 'tr') {
  const { istemci, from } = sahteIstemci(o)
  istemciFabrikasi.mockResolvedValue(istemci)
  const el = await FirmaBilgileriSayfasi({ params: Promise.resolve({ lang }) })
  render(await coz(el))
  return from
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(() => cleanup())

describe('firma bilgileri sayfası', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz (INV-YENI-SITE-PANEL-KAPI-1)', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(FirmaBilgileriSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ sonuc: { data: [] } }, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: veri bölümü Suspense içinde, iskelet başlığı "Yükleniyor"; henüz sorgu yok', async () => {
    const { istemci, from } = sahteIstemci({ sonuc: { data: [] } })
    istemciFabrikasi.mockResolvedValue(istemci)
    const el = await FirmaBilgileriSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    const sinir = suspenseBul(el)
    expect(sinir).not.toBeNull()
    render(<>{sinir?.props.fallback}</>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yükleniyor')
    expect(from).not.toHaveBeenCalled()
  })

  it('boş kayıt: hata değil, varsayılanlarla normal çizim (künye eksik uyarısı, Kayıtlı, TL, Ocak)', async () => {
    const from = await ac({ sonuc: { data: [] } })
    expect(from).toHaveBeenCalledWith('firma_ayar')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Firma bilgileri')
    expect(document.querySelector('[data-durum="olculemedi"], [data-durum="yetkisiz"]')).toBeNull()
    expect(document.querySelector('[data-kunye-eksik]')).not.toBeNull()
    expect(screen.getByRole('radiogroup', { name: 'Firma para birimi' }).querySelector('[aria-checked="true"]')?.textContent).toContain('TL')
    // TSR-288: kayıt çubuğu boştayken çizilmez.
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    expect((screen.getByLabelText(/^Mali yıl başı/) as HTMLInputElement).value).toBe('Ocak')
  })

  it('kayıtlı değerler çizilir (İngilizce metinle)', async () => {
    await ac(
      {
        sonuc: {
          data: [
            { alan: 'firma', deger: { firma_adi: 'Acme', mali_yil_basi: 7 } },
            { alan: 'genel', deger: { para_birimi: 'USD' } },
          ],
        },
      },
      'en',
    )
    expect((screen.getByLabelText(/^Company name/) as HTMLInputElement).value).toBe('Acme')
    expect(Array.from(document.querySelectorAll('input')).some((i) => i.value === 'July')).toBe(true)
  })

  it('okunamadı: hata kartı, "kayıt yok demek değil", Yeniden dene; form çizilmez', async () => {
    await ac({ sonuc: { error: { code: '57014' } } })
    expect(screen.getByRole('alert').textContent).toContain('Kayıt yok demek değil')
    expect(screen.getByRole('button', { name: 'Yeniden dene' })).toBeTruthy()
    expect(document.querySelector('[data-firma-formu]')).toBeNull()
  })

  it('ağ kopması da okunamadı', async () => {
    await ac({ sonuc: { firlat: true } })
    expect(document.querySelector('[data-durum="olculemedi"]')).not.toBeNull()
  })

  it('yetkisiz (42501): yetki metni, yeniden deneme yok', async () => {
    await ac({ sonuc: { error: { code: '42501' } } })
    expect(screen.getByRole('alert').textContent).toBe('Firma bilgilerini görme yetkiniz yok.')
    expect(screen.queryByRole('button', { name: 'Yeniden dene' })).toBeNull()
  })

  it('belirteçte kiracı yoksa sorgu atılmaz, yetkisiz', async () => {
    const from = await ac({ sonuc: { data: [] }, kiraci: null })
    expect(from).not.toHaveBeenCalled()
    expect(document.querySelector('[data-durum="yetkisiz"]')).not.toBeNull()
  })
})
