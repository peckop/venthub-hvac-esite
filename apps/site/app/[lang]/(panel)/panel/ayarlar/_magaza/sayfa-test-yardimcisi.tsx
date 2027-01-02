import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { vi } from 'vitest'

/**
 * Mağaza ayarları sayfa testlerinin ORTAK sahte parçaları (TSR-263; üç sekmenin testi paylaşır, yineleme yok). Ağ yok: Supabase istemcisi sahtedir.
 * `vi.mock` çağrıları her test dosyasında kalır (hoisting dosya başınadır). Bu dosya yalnız testlerce içe alınır; sayfa kodu değildir.
 */
export const KIRACI = '11111111-1111-4111-8111-111111111111'
/** Açıkça sahte biçimli değerler: gerçek hesap ya da firma yok. */
export const SAHTE_IBAN = 'TR00 0000 0000 0000 0000 0000 00'
export const SAHTE_ALICI = 'Örnek Alıcı Ünvanı'

export interface SahteSonuc {
  data?: unknown
  error?: { code?: string } | null
  firlat?: boolean
}

export interface SahteSecenek {
  /** `firma_ayar` sorgusunun sonucu. */
  sonuc: SahteSonuc
  /** Belirteçteki kiracı; `null` = kiracı yok; verilmezse `KIRACI`. */
  kiraci?: string | null
  /** `satis_kipi_oku` RPC sonucu; verilmezse `{ acik: false }`. */
  rpc?: SahteSonuc
}

export function sahteIstemci(o: SahteSecenek) {
  const inFn = vi.fn(async () => {
    if (o.sonuc.firlat === true) throw new Error('fetch failed')
    return { data: o.sonuc.data ?? null, error: o.sonuc.error ?? null }
  })
  const kiraci = o.kiraci === undefined ? KIRACI : o.kiraci
  const from = vi.fn(() => ({ select: () => ({ eq: () => ({ in: inFn }) }) }))
  const abortSignal = vi.fn(async () => {
    if (o.rpc?.firlat === true) throw new Error('fetch failed')
    return { data: o.rpc === undefined ? { acik: false, damga: null } : (o.rpc.data ?? null), error: o.rpc?.error ?? null }
  })
  const rpc = vi.fn(() => ({ abortSignal }))
  return {
    istemci: {
      auth: {
        getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
        getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
      },
      from,
      rpc,
    },
    from,
    rpc,
  }
}

/** Async sunucu bileşenlerini (Suspense çocukları) çözerek düz ağaca indirir. */
export async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

export function suspenseBul(dugum: ReactNode): ReactElement<{ fallback?: ReactNode }> | null {
  if (!isValidElement(dugum)) return null
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) return el
  for (const c of Children.toArray(el.props.children)) {
    const r = suspenseBul(c)
    if (r !== null) return r
  }
  return null
}

/** Çizilmiş ekranda `data-alan` değer öğesinin metni; öğe yoksa `null`. */
export function alanMetni(alan: string): string | null {
  const el = document.querySelector(`[data-alan="${alan}"]`)
  return el === null ? null : (el.textContent ?? '')
}
