// @vitest-environment node
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { etiket } from '@/lib/tazeleme/etiket'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'
import { KAPALI, SATIS_KIPI_ZAMAN_ASIMI_MS, SatisKipiOkumaHatasi, satisKipiCoz, satisKipiOku, satisKipiYukle } from './satis-kipi'

/**
 * ALT-357 (STS-49, karar 412): satış kipi okuması. Sahte olan yalnız `unstable_cache` (gerçek davranışı taklit eder: sonucu anahtarla
 * saklar, FIRLATILAN çağrıyı saklamaz, etiketleri kaydeder) ve anon okuma istemcisi (RPC yanıtı senaryoya göre).
 */
const sahte = vi.hoisted(() => ({
  depo: new Map<string, unknown>(),
  etiketler: [] as string[][],
  rpc: vi.fn(),
  abortSignal: vi.fn(),
}))

vi.mock('next/cache', () => ({
  unstable_cache:
    <T>(fn: () => Promise<T>, anahtar: string[], secenek: { tags: string[] }) =>
    async (): Promise<T> => {
      sahte.etiketler.push(secenek.tags)
      const k = anahtar.join(',')
      if (sahte.depo.has(k)) return sahte.depo.get(k) as T
      const sonuc = await fn() // fırlatırsa depoya YAZILMAZ
      sahte.depo.set(k, sonuc)
      return sonuc
    },
}))
vi.mock('@/lib/supabase/okuma', () => ({
  supabaseOkumaIstemcisi: () => ({ rpc: sahte.rpc }),
}))

/** `supabase.rpc('satis_kipi_oku').abortSignal(sinyal)` zinciri: `abortSignal` yanıtı çözer. */
function rpcYaniti(yanit: { data: unknown; error: { code?: string } | null } | Error) {
  sahte.abortSignal.mockImplementation(async () => {
    if (yanit instanceof Error) throw yanit
    return yanit
  })
  sahte.rpc.mockReturnValue({ abortSignal: sahte.abortSignal })
}

beforeEach(() => {
  sahte.depo.clear()
  sahte.etiketler.length = 0
  sahte.rpc.mockReset()
  sahte.abortSignal.mockReset()
})

describe('satisKipiCoz (cevap doğrulaması, fail-closed)', () => {
  it('yalnız boolean acik kabul edilir; damga dize değilse null', () => {
    expect(satisKipiCoz({ acik: true, damga: '2026-12-22T10:00:00Z' })).toEqual({ acik: true, damga: '2026-12-22T10:00:00Z' })
    expect(satisKipiCoz({ acik: false, damga: null })).toEqual({ acik: false, damga: null })
    expect(satisKipiCoz({ acik: true, damga: 5 })).toEqual({ acik: true, damga: null })
  })

  it.each([
    ['dize "true"', { acik: 'true' }],
    ['sayı 1', { acik: 1 }],
    ['null değer', { acik: null }],
    ['alan yok', {}],
    ['null cevap', null],
    ['dize cevap', 'true'],
    ['dizi cevap', [{ acik: true }]],
    ['tanımsız', undefined],
  ])('boolean olmayan / bozuk cevap FIRLATIR (%s): önbelleğe girmesin', (_ad, ham) => {
    expect(() => satisKipiCoz(ham)).toThrow(SatisKipiOkumaHatasi)
  })
})

describe('satisKipiOku (saf okuma)', () => {
  it('RPC adını ve zaman aşımı sinyalini kullanır', async () => {
    rpcYaniti({ data: { acik: true, damga: null }, error: null })
    await expect(satisKipiOku({ rpc: sahte.rpc } as never)).resolves.toEqual({ acik: true, damga: null })
    expect(sahte.rpc).toHaveBeenCalledWith('satis_kipi_oku')
    expect(sahte.abortSignal.mock.calls[0]?.[0]).toBeInstanceOf(AbortSignal)
    expect(SATIS_KIPI_ZAMAN_ASIMI_MS).toBeGreaterThan(0)
    expect(SATIS_KIPI_ZAMAN_ASIMI_MS).toBeLessThanOrEqual(10000)
  })

  it('RPC hatası FIRLATIR (veri ya da yetki hatası sessiz kapalı olmaz)', async () => {
    rpcYaniti({ data: null, error: { code: '42501' } })
    await expect(satisKipiOku({ rpc: sahte.rpc } as never)).rejects.toThrow(/42501/)
  })
})

describe('satisKipiYukle (kalıcı önbellek, etiket, fail-closed)', () => {
  it('okuma `satis-kipi` etiketini her iki dil için taşır ve kiracı vitrin kiracısıdır', async () => {
    rpcYaniti({ data: { acik: false, damga: null }, error: null })
    await satisKipiYukle()
    const etiketler = sahte.etiketler.at(-1) ?? []
    expect(etiketler).toContain(etiket.satisKipi(VITRIN_KIRACI_ID, 'tr'))
    expect(etiketler).toContain(etiket.satisKipi(VITRIN_KIRACI_ID, 'en'))
    expect(etiketler.every((e) => e.includes('satis-kipi'))).toBe(true)
  })

  it('doğru cevap önbelleğe yazılır: ikinci çağrı RPC atmaz (açık kip de kapalı kip de)', async () => {
    rpcYaniti({ data: { acik: true, damga: 'd' }, error: null })
    expect(await satisKipiYukle()).toEqual({ acik: true, damga: 'd' })
    expect(await satisKipiYukle()).toEqual({ acik: true, damga: 'd' })
    expect(sahte.rpc).toHaveBeenCalledTimes(1)
  })

  it('varsayılan TEKLİF: satır yok (RPC acik:false döner) → kapalı', async () => {
    rpcYaniti({ data: { acik: false, damga: null }, error: null })
    expect(await satisKipiYukle()).toEqual(KAPALI)
  })

  it('RPC hatası → teklif ve ÖNBELLEĞE YAZILMAZ: sonraki çağrı yeniden okur ve açık kipi görür', async () => {
    rpcYaniti({ data: null, error: { code: '57014' } })
    expect(await satisKipiYukle()).toEqual(KAPALI)
    expect(sahte.depo.size).toBe(0)
    rpcYaniti({ data: { acik: true, damga: null }, error: null })
    expect(await satisKipiYukle()).toEqual({ acik: true, damga: null })
  })

  it('zaman aşımı / ağ hatası → teklif, yazılmaz', async () => {
    rpcYaniti(Object.assign(new Error('zaman aşımı'), { name: 'TimeoutError' }))
    expect(await satisKipiYukle()).toEqual(KAPALI)
    expect(sahte.depo.size).toBe(0)
  })

  it('boolean olmayan cevap → teklif, yazılmaz', async () => {
    rpcYaniti({ data: { acik: 'true' }, error: null })
    expect(await satisKipiYukle()).toEqual(KAPALI)
    expect(sahte.depo.size).toBe(0)
  })

  it('hiçbir koşulda fırlatmaz', async () => {
    rpcYaniti(new Error('beklenmeyen'))
    await expect(satisKipiYukle()).resolves.toEqual(KAPALI)
  })
})

describe('sayfa ISR kalır: sunucu tarafında searchParams / headers / cookies okunmaz', () => {
  const SITE = path.resolve(__dirname, '../..')
  const VITRIN = path.join(SITE, 'app', '[lang]', '(vitrin)')
  const gez = (dizin: string): string[] =>
    readdirSync(dizin).flatMap((ad) => {
      const yol = path.join(dizin, ad)
      return statSync(yol).isDirectory() ? gez(yol) : [yol]
    })
  /** Yorum satırları (gerekçe metni) denetime girmez. */
  const kod = (yol: string) =>
    readFileSync(yol, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
  const YASAK = /searchParams|next\/headers|\bcookies\s*\(|\bheaders\s*\(/
  /**
   * ISR kuralının ADLA verilmiş tek muafiyet listesi (VITRIN'e göre göreli yol). Yalnız belirteçli, kişiye özel sayfa girer:
   * teklif onayı (STS-52) her istekte çizilir, önbelleğe girmez. Listeye eklemek OPS/Altyapı kararıdır; listede olmayan
   * `force-dynamic` vitrin sayfası bu bekçide kırmızı kalır.
   */
  const KISIYE_OZEL: readonly string[] = ['teklif/[no]/page.tsx']

  it('okuma servisi kendisi istek bağlamı okumaz', () => {
    expect(kod(path.join(__dirname, 'satis-kipi.ts'))).not.toMatch(YASAK)
  })

  it('satış kipini tüketen her vitrin sayfası ISR kalır (revalidate = 86400, istek bağlamı yok)', () => {
    const sayfalar = gez(VITRIN).filter((y) => /page\.tsx$/.test(y))
    expect(sayfalar.length).toBeGreaterThan(3)
    for (const sayfa of sayfalar) {
      if (!/lib\/kip\/satis-kipi/.test(kod(sayfa))) continue
      const goreli = path.relative(VITRIN, sayfa).split(path.sep).join('/')
      if (KISIYE_OZEL.includes(goreli)) {
        // Adla verilmiş muafiyet kendi kuralını sağlar: her istekte çizilir, arama motoruna girmez, ISR süresi yok.
        const k = kod(sayfa)
        expect(k, `${goreli}: force-dynamic`).toMatch(/export const dynamic = 'force-dynamic'/)
        expect(k, `${goreli}: noindex`).toMatch(/index:\s*false/)
        expect(k, `${goreli}: revalidate olmamalı`).not.toMatch(/export const revalidate/)
        continue
      }
      expect(kod(sayfa), `${path.relative(SITE, sayfa)}: force-dynamic (KISIYE_OZEL listesinde değil)`).not.toMatch(/export const dynamic = 'force-dynamic'/)
      expect(kod(sayfa), `${path.relative(SITE, sayfa)}: revalidate`).toMatch(/export const revalidate = 86400/)
      expect(kod(sayfa), `${path.relative(SITE, sayfa)}: istek bağlamı`).not.toMatch(YASAK)
    }
  })

  it('ana, [bolum], [slug] ve teklif-iste sayfaları ISR (revalidate = 86400) ve istek bağlamsız', () => {
    const adlar = ['page.tsx', '[bolum]/page.tsx', '[bolum]/[slug]/page.tsx', 'teklif-iste/page.tsx']
    for (const ad of adlar) {
      const k = kod(path.join(VITRIN, ...ad.split('/')))
      expect(k, `${ad}: revalidate`).toMatch(/export const revalidate = 86400/)
      expect(k, `${ad}: istek bağlamı`).not.toMatch(YASAK)
    }
  })
})
