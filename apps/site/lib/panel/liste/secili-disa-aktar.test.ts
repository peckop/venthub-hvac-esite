// @vitest-environment node
import type { Database } from '@db/database.types'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { parcala, SECILI_EN_COK, seciliDisaAktar, type SeciliOkuma, seciliKimlikleriCoz } from './secili-disa-aktar'

/** URN-435: seçili dışa aktarmanın saf karar katmanı. Ağ yok: gerçek Supabase istemcisi + sahte PostgREST (iz INSERT gövdesi kaydedilir). */

const KIRACI = '11111111-1111-4111-8111-111111111111'
const BEN = '22222222-2222-4222-8222-222222222222'
const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

interface IzKaydi {
  yol: string
  govde: Record<string, unknown>
}

function izIstemcisi(yanit: 'tamam' | 'hata' | 'ag', kayit: IzKaydi[]): SupabaseClient<Database> {
  const sahteFetch = async (girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const ham: unknown = typeof ayar?.body === 'string' && ayar.body !== '' ? JSON.parse(ayar.body) : {}
    kayit.push({ yol: adres.pathname, govde: typeof ham === 'object' && ham !== null && !Array.isArray(ham) ? (ham as Record<string, unknown>) : {} })
    if (yanit === 'ag') throw new TypeError('fetch failed')
    if (yanit === 'hata') return new Response(JSON.stringify({ code: '42501', message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(null, { status: 201 })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anon-test-anahtari', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false }, db: { retry: false } })
}

const SABIT_OZET = 'ce3b684733e94131590574ef0cf46860af4628ac911fb5fac62e5748cad65343'
const temel = { oturumRolu: 'super_admin' as const, kiraciId: KIRACI, aktorId: BEN, tablo: 'katalog_model', liste: 'Urunler' }
const okuyucu = (kayitlar: readonly { id: string }[]) => vi.fn(async (): Promise<SeciliOkuma<{ id: string }>> => ({ durum: 'tamam', kayitlar }))

describe('seciliKimlikleriCoz', () => {
  it('geçerli uuid dizisi küçük harfe iner ve yinelenenler teke iner (giriş sırası korunur)', () => {
    expect(seciliKimlikleriCoz([uuid(2), uuid(1), uuid(2).toUpperCase()])).toEqual([uuid(2), uuid(1)])
  })

  it.each([
    ['dizi değil', 'x'],
    ['boş dizi', []],
    ['uuid değil', ['abc']],
    ['sayı', [1]],
    ['null', [null]],
    ['SQL benzeri', [`${uuid(1)}' or 1=1`]],
    ['bir geçerli bir bozuk', [uuid(1), 'x']],
  ])('geçersiz (%s) → null', (_ad, ham) => {
    expect(seciliKimlikleriCoz(ham)).toBeNull()
  })

  it('sınır: tam 10.000 geçer, 10.001 "cok"', () => {
    expect(SECILI_EN_COK).toBe(10_000)
    const ok = Array.from({ length: SECILI_EN_COK }, (_, i) => uuid(i + 1))
    expect(seciliKimlikleriCoz(ok)).toHaveLength(SECILI_EN_COK)
    expect(seciliKimlikleriCoz([...ok, uuid(SECILI_EN_COK + 1)])).toBe('cok')
  })
})

describe('parcala', () => {
  it('250 öğe, 100 boyla 100+100+50 olur; boş dizi boş sonuç', () => {
    expect(parcala(Array.from({ length: 250 }, (_, i) => i)).map((p) => p.length)).toEqual([100, 100, 50])
    expect(parcala([])).toEqual([])
  })
})

describe('seciliDisaAktar: iptal sinyali (URN-439)', () => {
  it('sinyal okuyucuya iletilir; iz INSERT isteği de aynı sinyalle atılır', async () => {
    const kayit: IzKaydi[] = []
    const oku = okuyucu([{ id: uuid(1) }])
    const sinyal = new AbortController().signal
    const s = await seciliDisaAktar(izIstemcisi('tamam', kayit), { ...temel, secili: [uuid(1)], oku }, sinyal)
    expect(s.ok).toBe(true)
    expect(oku).toHaveBeenCalledWith(expect.anything(), KIRACI, [uuid(1)], sinyal)
    expect(kayit).toHaveLength(1)
  })

  it('okuma sürerken süre dolduysa (sinyal iptal) iz YAZILMAZ ve kayıt verilmez: okunamadi', async () => {
    const kayit: IzKaydi[] = []
    const denetci = new AbortController()
    const oku = vi.fn(async (): Promise<SeciliOkuma<{ id: string }>> => {
      denetci.abort()
      return { durum: 'tamam', kayitlar: [{ id: uuid(1) }] }
    })
    const s = await seciliDisaAktar(izIstemcisi('tamam', kayit), { ...temel, secili: [uuid(1)], oku }, denetci.signal)
    expect(s).toEqual({ ok: false, hata: 'okunamadi' })
    expect(kayit).toHaveLength(0)
  })
})

describe('seciliDisaAktar', () => {
  it('mutlu yol: önce iz yazılır, sonra kayıtlar döner; iz satırı kim/kaç satır/kaç kimlik taşır, satır içeriği yok', async () => {
    const kayit: IzKaydi[] = []
    const oku = okuyucu([{ id: uuid(1) }, { id: uuid(2) }])
    const s = await seciliDisaAktar(izIstemcisi('tamam', kayit), { ...temel, secili: [uuid(1), uuid(2), uuid(3)], oku })
    expect(s).toEqual({ ok: true, iz: 'yazildi', kayitlar: [{ id: uuid(1) }, { id: uuid(2) }] })
    expect(oku).toHaveBeenCalledWith(expect.anything(), KIRACI, [uuid(1), uuid(2), uuid(3)], undefined)
    expect(kayit).toHaveLength(1)
    expect(kayit[0]?.yol).toContain('/admin_audit_log')
    expect(kayit[0]?.govde).toMatchObject({ actor: BEN, tenant_id: KIRACI, table_name: 'katalog_model', action: 'CUSTOM', after: { satir: 2, secili: 3 } })
    expect(JSON.stringify(kayit[0]?.govde)).not.toContain('SKU')
  })

  it('iz satırı sıralı kimlik listesinin sha256 özetini taşır (sıradan bağımsız, kimlikler izde yazılmaz); farklı küme farklı özet', async () => {
    const yaz = async (secili: string[]): Promise<Record<string, unknown>> => {
      const kayit: IzKaydi[] = []
      await seciliDisaAktar(izIstemcisi('tamam', kayit), { ...temel, secili, oku: okuyucu([{ id: uuid(1) }]) })
      return kayit[0]?.govde ?? {}
    }
    const a = await yaz([uuid(2), uuid(1)])
    const b = await yaz([uuid(1), uuid(2)])
    const c = await yaz([uuid(1), uuid(3)])
    const ozet = (g: Record<string, unknown>): unknown => (g.after as Record<string, unknown>).ozet
    // Bağımsız beklenen değer: `printf '%s\n%s' <uuid1> <uuid2> | sha256sum` ile hesaplanan sabit.
    expect(ozet(a)).toBe(SABIT_OZET)
    expect(ozet(b)).toBe(ozet(a))
    expect(ozet(c)).not.toBe(ozet(a))
    expect(String(ozet(a))).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(a)).not.toContain(uuid(2))
  })

  it.each([['sales'], ['viewer'], ['user'], [null]] as const)('rol %s: yetkisiz, ne okuma ne iz', async (rol) => {
    const kayit: IzKaydi[] = []
    const oku = okuyucu([{ id: uuid(1) }])
    const s = await seciliDisaAktar(izIstemcisi('tamam', kayit), { ...temel, oturumRolu: rol, secili: [uuid(1)], oku })
    expect(s).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(oku).not.toHaveBeenCalled()
    expect(kayit).toHaveLength(0)
  })

  it('kiracı ya da aktör yoksa yetkisiz, ne okuma ne iz', async () => {
    const kayit: IzKaydi[] = []
    const oku = okuyucu([{ id: uuid(1) }])
    expect(await seciliDisaAktar(izIstemcisi('tamam', kayit), { ...temel, kiraciId: null, secili: [uuid(1)], oku })).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(await seciliDisaAktar(izIstemcisi('tamam', kayit), { ...temel, aktorId: null, secili: [uuid(1)], oku })).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(oku).not.toHaveBeenCalled()
    expect(kayit).toHaveLength(0)
  })

  it('kimlik biçimi bozuk → gecersiz-secim; sınır aşımı → cok-secim; ikisinde de ne okuma ne iz', async () => {
    const kayit: IzKaydi[] = []
    const oku = okuyucu([{ id: uuid(1) }])
    const supabase = izIstemcisi('tamam', kayit)
    expect(await seciliDisaAktar(supabase, { ...temel, secili: ['x'], oku })).toEqual({ ok: false, hata: 'gecersiz-secim' })
    expect(await seciliDisaAktar(supabase, { ...temel, secili: [], oku })).toEqual({ ok: false, hata: 'gecersiz-secim' })
    expect(await seciliDisaAktar(supabase, { ...temel, secili: { 0: uuid(1) }, oku })).toEqual({ ok: false, hata: 'gecersiz-secim' })
    expect(await seciliDisaAktar(supabase, { ...temel, secili: Array.from({ length: SECILI_EN_COK + 1 }, (_, i) => uuid(i + 1)), oku })).toEqual({ ok: false, hata: 'cok-secim' })
    expect(oku).not.toHaveBeenCalled()
    expect(kayit).toHaveLength(0)
  })

  it('okuma yetkisiz → yetkisiz; olculemedi ve fırlatma → okunamadi; 0 kayıt (başka kiracının kimliği) → okunamadi; hiçbirinde iz yok', async () => {
    const kayit: IzKaydi[] = []
    const supabase = izIstemcisi('tamam', kayit)
    const gir = { ...temel, secili: [uuid(1)] }
    expect(await seciliDisaAktar(supabase, { ...gir, oku: async () => ({ durum: 'yetkisiz' }) })).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(await seciliDisaAktar(supabase, { ...gir, oku: async () => ({ durum: 'olculemedi' }) })).toEqual({ ok: false, hata: 'okunamadi' })
    expect(await seciliDisaAktar(supabase, { ...gir, oku: async () => Promise.reject(new Error('gizli')) })).toEqual({ ok: false, hata: 'okunamadi' })
    expect(await seciliDisaAktar(supabase, { ...gir, oku: okuyucu([]) })).toEqual({ ok: false, hata: 'okunamadi' })
    expect(kayit).toHaveLength(0)
  })

  it('İZ YAZILAMAZSA dosya yok: INSERT hatası ve ağ hatası iz-yazilamadi döner, kayıt SIZMAZ', async () => {
    const oku = okuyucu([{ id: uuid(1) }])
    for (const yanit of ['hata', 'ag'] as const) {
      const kayit: IzKaydi[] = []
      const s = await seciliDisaAktar(izIstemcisi(yanit, kayit), { ...temel, secili: [uuid(1)], oku })
      expect(s).toEqual({ ok: false, hata: 'iz-yazilamadi' })
      expect(s).not.toHaveProperty('kayitlar')
      expect(kayit).toHaveLength(1)
    }
  })
})
