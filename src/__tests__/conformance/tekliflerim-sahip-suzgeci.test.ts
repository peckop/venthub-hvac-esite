// @vitest-environment node
import { createClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { getQuoteDetail, listMyQuotes } from '../../lib/services/quoteService'
import type { Database } from '../../types/database.types'

/**
 * INV-TEKLIFLERIM-SAHIP-1 · STS-130: eski sitenin "Tekliflerim" okumaları sahiplik süzgecini AÇIKÇA taşır (user_id = oturum kullanıcısı).
 * Gerekçe: teklif okuma yolu ERP teklif alanı rollerine genişleyince RLS tek başına "yalnız kendi teklifim" demez; süzgeç istemci sorgusundadır.
 * Gerçek istemci + taklit ağ katmanı: giden adresteki `user_id=eq.` koşulu ölçülür; oturum yoksa HİÇBİR istek atılmaz.
 */
const KULLANICI = '11111111-1111-4111-8111-111111111111'

const b64 = (nesne: object): string => Buffer.from(JSON.stringify(nesne)).toString('base64url')
const jeton = (): string => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: KULLANICI, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.imza`

const json = (govde: unknown): Response => new Response(JSON.stringify(govde), { status: 200, headers: { 'Content-Type': 'application/json' } })

function istemci() {
  // setSession kimliği /auth/v1/user ile doğrular: o adrese kullanıcı döner, öteki adreslere (tablo okumaları) boş liste.
  const fetchSahte = vi.fn(async (girdi: RequestInfo | URL, _ayar?: RequestInit) =>
    adres(girdi).includes('/auth/v1/user') ? json({ id: KULLANICI, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }) : json([]),
  )
  const client = createClient<Database>('http://yerel.invalid', 'anon-anahtar', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchSahte },
  })
  return { client, fetchSahte }
}

const adres = (girdi: RequestInfo | URL): string => (typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)

describe('INV-TEKLIFLERIM-SAHIP-1', () => {
  it('oturum yokken listMyQuotes ve getQuoteDetail fırlatır ve HİÇ istek atmaz', async () => {
    const { client, fetchSahte } = istemci()
    await expect(listMyQuotes(client)).rejects.toThrow('not_authenticated')
    await expect(getQuoteDetail(client, 'q1')).rejects.toThrow('not_authenticated')
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('listMyQuotes teklif sorgusuna user_id=eq.<oturum kullanıcısı> koşulunu koyar', async () => {
    const { client, fetchSahte } = istemci()
    await client.auth.setSession({ access_token: jeton(), refresh_token: 'yenile' })
    await listMyQuotes(client)
    const adresler = fetchSahte.mock.calls.map(([g]) => decodeURIComponent(adres(g)))
    const teklifSorgusu = adresler.find((a) => a.includes('/venthub_quotes'))
    expect(teklifSorgusu, 'teklif sorgusu atilmadi').toBeDefined()
    expect(teklifSorgusu).toContain(`user_id=eq.${KULLANICI}`)
  })

  it('getQuoteDetail kimlik koşuluna ek olarak user_id=eq.<oturum kullanıcısı> koşulunu koyar', async () => {
    const { client, fetchSahte } = istemci()
    await client.auth.setSession({ access_token: jeton(), refresh_token: 'yenile' })
    await getQuoteDetail(client, 'q1')
    const teklifSorgusu = fetchSahte.mock.calls.map(([g]) => decodeURIComponent(adres(g))).find((a) => a.includes('/venthub_quotes'))
    expect(teklifSorgusu).toContain('id=eq.q1')
    expect(teklifSorgusu).toContain(`user_id=eq.${KULLANICI}`)
  })
})
