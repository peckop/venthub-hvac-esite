/**
 * Giriş uçları testlerinin ortak yardımcıları (ALT-371 aşama 2b). Yalnız test dosyaları içe aktarır; ürün koduna girmez.
 * Belirteçler, anahtarlar ve kimlikler SAHTEDİR; gerçek anahtar ya da kullanıcı verisi yok. Gerçek SDK + sahte `fetch` + bellek içi çerez deposu.
 */
import { vi } from 'vitest'

import { supabaseAuthIstemcisi, type CerezDeposu } from '@/lib/supabase/auth-istemcisi'

import { jwt, SUPABASE_URL } from './oturum'

export const ANON = 'ci-sahte-anon-anahtar'
export const KOK = 'https://yeni.venthub.com.tr'
export const KULLANICI = '11111111-1111-4111-8111-111111111111'
export const OTURUM_ANAHTARI = 'sb-abcdefgh-auth-token'
/** Test imza anahtarı: 32+ bayt, SAHTE. */
export const TEST_ISARET_ANAHTARI = 'test-isaret-anahtari-yalniz-ci-icin-0123456789'

export interface Cerez {
  name: string
  value: string
  options?: Record<string, unknown>
}

/** Tarayıcı çerez kavanozu: `setAll` yazar, `maxAge: 0` ya da boş değer siler. */
export function cerezKavanozu(baslangic: Cerez[] = []): CerezDeposu & { liste: Cerez[]; yazimlar: Cerez[] } {
  const liste = [...baslangic]
  const yazimlar: Cerez[] = []
  return {
    liste,
    yazimlar,
    getAll: () => liste.map((c) => ({ name: c.name, value: c.value })),
    setAll(y) {
      for (const c of y) {
        yazimlar.push(c)
        const i = liste.findIndex((x) => x.name === c.name)
        if (i >= 0) liste.splice(i, 1)
        if (c.value !== '' && c.options['maxAge'] !== 0) liste.push(c)
      }
    },
  }
}

export function istemciKur(kavanoz: CerezDeposu) {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPABASE_URL)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', ANON)
  return supabaseAuthIstemcisi(kavanoz)
}

export function oturumYaniti(kimlik = KULLANICI): Response {
  const exp = Math.floor(Date.now() / 1000) + 3600
  return Response.json({
    access_token: jwt(exp),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token: 'yenileme-sahte',
    user: { id: kimlik, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  })
}

export function gotrueHatasi(durum: number, kod: string): Response {
  return Response.json({ code: durum, error_code: kod, msg: kod }, { status: durum })
}

export interface SahteAg {
  readonly cagrilar: { adres: string; govde: string; yontem: string }[]
}

/** `fetch`i yönlendiriciyle değiştirir; her çağrı kaydedilir. */
export function sahteAgKur(yonlendirici: (adres: string, govde: string, yontem: string) => Response | Promise<Response> | Error): SahteAg {
  const cagrilar: SahteAg['cagrilar'] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (girdi: RequestInfo | URL, init?: RequestInit) => {
      const adres = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url
      const govde = typeof init?.body === 'string' ? init.body : ''
      const yontem = (init?.method ?? 'GET').toUpperCase()
      cagrilar.push({ adres, govde, yontem })
      const yanit = await yonlendirici(adres, govde, yontem)
      if (yanit instanceof Error) throw yanit
      return yanit.clone()
    }),
  )
  return { cagrilar }
}
