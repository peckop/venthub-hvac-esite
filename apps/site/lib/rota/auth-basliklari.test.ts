import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'

/** ALT-371 aşama 2: giriş sayfalarında dört güvenlik başlığı iki dilde de gelir, canlıda ve önizlemede (teklif-basliklari.test.ts kalıbı). */
const require = createRequire(import.meta.url)
const { match } = require('next/dist/compiled/path-to-regexp') as { match: (kaynak: string) => (yol: string) => false | { params: object } }

async function basliklar(canli: boolean) {
  vi.resetModules()
  vi.stubEnv('VENTHUB_YAYIN', canli ? 'canli' : '')
  const { default: yapilandirma } = await import('../../next.config')
  const liste = await yapilandirma.headers?.()
  vi.unstubAllEnvs()
  return liste ?? []
}

function etkin(liste: Awaited<ReturnType<typeof basliklar>>, yol: string, anahtar: string): string | undefined {
  let deger: string | undefined
  for (const kural of liste) {
    const h = kural.headers.find((x) => x.key === anahtar)
    if (h !== undefined && match(kural.source)(yol) !== false) deger = h.value
  }
  return deger
}

const YOLLAR = ['/tr/auth/login', '/en/auth/login', '/tr/auth/register', '/en/auth/forgot-password', '/tr/auth/reset-password', '/en/auth/reset-password']
const BEKLENEN = {
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
} as const

describe('giriş sayfaları güvenlik başlıkları (ALT-371 aşama 2)', () => {
  it.each([true, false])('canlı=%s: altı adreste dört başlık etkin değerle gelir', async (canli) => {
    const liste = await basliklar(canli)
    for (const yol of YOLLAR) for (const [anahtar, deger] of Object.entries(BEKLENEN)) expect(etkin(liste, yol, anahtar), `${yol} ${anahtar}`).toBe(deger)
  })

  it('başka sayfalara bulaşmaz (ana sayfa, hesap; teklif onayı kendi değerinde)', async () => {
    const liste = await basliklar(true)
    expect(etkin(liste, '/tr', 'X-Frame-Options')).toBeUndefined()
    expect(etkin(liste, '/tr/hesap', 'Referrer-Policy')).toBeUndefined()
    expect(etkin(liste, '/tr/teklif/T-2026-00042', 'Referrer-Policy')).toBe('no-referrer')
  })

  it('same-origin: no-referrer DEĞİL (Origin kapısı kendi formumuzu reddetmesin)', async () => {
    const liste = await basliklar(true)
    expect(etkin(liste, '/tr/auth/login', 'Referrer-Policy')).not.toBe('no-referrer')
  })
})
