import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'

/**
 * ALT-369: müşteri teklif onayı adreslerinde (belirteç adreste) dört güvenlik başlığı iki dilde de gelir, canlıda da.
 * `next.config` ortam değişkenini modül yüklenirken okur: her durum için modül yeniden yüklenir (html-onbellek.test.ts ile aynı kalıp).
 */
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

/** Next kuralları sırayla uygular, aynı anahtarda son eşleşen kazanır: bir adres için etkin başlık değeri. */
function etkin(liste: Awaited<ReturnType<typeof basliklar>>, yol: string, anahtar: string): string | undefined {
  let deger: string | undefined
  for (const kural of liste) {
    const h = kural.headers.find((x) => x.key === anahtar)
    if (h !== undefined && match(kural.source)(yol) !== false) deger = h.value
  }
  return deger
}

const TEKLIF_YOLLARI = ['/tr/teklif/T-2026-00042', '/en/quote/T-2026-00042', '/tr/teklif', '/en/quote', '/tr/teklif/T-2026-00042/yazdir', '/en/quote/T-2026-00042/print']
const BEKLENEN = {
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
} as const

describe('teklif onay adresi güvenlik başlıkları (ALT-369)', () => {
  it.each([true, false])('canlı=%s: iki dil adresinde de dört başlık etkin değerle gelir', async (canli) => {
    const liste = await basliklar(canli)
    for (const yol of TEKLIF_YOLLARI) {
      for (const [anahtar, deger] of Object.entries(BEKLENEN)) expect(etkin(liste, yol, anahtar), `${yol} ${anahtar}`).toBe(deger)
    }
  })

  it('canlıda noindex yalnız bu kuraldan gelir (genel kural canlıda yok); önizlemede genel kuralın değeri zayıflamaz', async () => {
    const canli = await basliklar(true)
    expect(etkin(canli, '/tr/urunler', 'X-Robots-Tag')).toBeUndefined()
    expect(etkin(canli, '/tr/teklif/T-1', 'X-Robots-Tag')).toBe('noindex, nofollow')
    const onizleme = await basliklar(false)
    expect(etkin(onizleme, '/tr/urunler', 'X-Robots-Tag')).toBe('noindex, nofollow')
    expect(etkin(onizleme, '/en/quote/T-1', 'X-Robots-Tag')).toBe('noindex, nofollow')
  })

  it.each([true, false])('canlı=%s: kapsam dışı adresler bu başlıkları almaz (teklif-iste, ürünler, ana sayfa, benzer önekler, öneksiz yol)', async (canli) => {
    const liste = await basliklar(canli)
    const digerleri = ['/tr', '/en', '/tr/urunler', '/tr/teklif-iste', '/en/request-quote', '/tr/teklifler', '/en/quotes', '/tr/quote/T-1', '/en/teklif/T-1', '/teklif/T-1', '/quote/T-1', '/de/teklif/T-1']
    for (const yol of digerleri) {
      for (const anahtar of ['Referrer-Policy', 'Content-Security-Policy', 'X-Frame-Options']) expect(etkin(liste, yol, anahtar), `${yol} ${anahtar}`).toBeUndefined()
    }
  })

  it('kaynaklar rota tablosundaki teklif-onay adresine bağlı: adres değişirse bu test kırmızı olur (kaynak listesi elle taşınmasın)', async () => {
    const { rotaAdresi } = await import('./cozucu')
    const liste = await basliklar(true)
    for (const dil of ['tr', 'en'] as const) {
      const adres = rotaAdresi('sabit', 'teklif-onay', dil, { no: 'TK-2026-0001' })
      expect(adres, dil).not.toBeNull()
      for (const anahtar of Object.keys(BEKLENEN)) expect(etkin(liste, adres ?? '', anahtar), `${adres} ${anahtar}`).toBe(BEKLENEN[anahtar as keyof typeof BEKLENEN])
    }
  })

  it.each([true, false])('canlı=%s: teklif adresi kişiseldir, son Cache-Control private + no-store (genel max-age=0 kuralı onu gevşetmez)', async (canli) => {
    const liste = await basliklar(canli)
    for (const yol of ['/tr/teklif/T-1', '/en/quote/T-1', '/tr/teklif', '/en/quote/T-1/print']) {
      expect(etkin(liste, yol, 'Cache-Control'), yol).toContain('private')
      expect(etkin(liste, yol, 'Cache-Control'), yol).toContain('no-store')
    }
    // Komşu vitrin adresi genel kuralda kalır.
    expect(etkin(liste, '/tr/teklif-iste', 'Cache-Control')).toBe('max-age=0, must-revalidate')
  })
})
