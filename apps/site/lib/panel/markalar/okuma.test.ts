import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'
import { markalariCoz, markalariOku } from './okuma'

/**
 * URN-375: panel › Markalar okuma katmanı. Ağ yok: gerçek Supabase istemcisi, `fetch`'i sahte bir PostgREST yanıtına yönlenmiş olarak kurulur
 * (tip iddiası yok). Yanıt tabloya göre verilir; `{ kod }` verilen tablo o PostgREST hata koduyla döner.
 */
type Yanit = unknown[] | { kod: string }

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

function istemci(yanitlar: { marka: Yanit; aile: Yanit }, istekler: string[] = [], adresler: string[] = []) {
  const sahteFetch = async (girdi: RequestInfo | URL): Promise<Response> => {
    const adres = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url
    adresler.push(adres)
    const tablo = adres.includes('/katalog_marka') ? 'marka' : 'aile'
    istekler.push(tablo === 'marka' ? 'katalog_marka' : 'katalog_aile')
    const yanit = yanitlar[tablo]
    if (tablo === 'aile' && Array.isArray(yanit)) {
      // Gerçek PostgREST gibi: sayfa (offset/limit) dilimlenir, tek yanıt en çok 1000 satır döner (sessiz kesme).
      const u = new URL(adres)
      const bas = Number(u.searchParams.get('offset') ?? 0)
      const sinir = Math.min(Number(u.searchParams.get('limit') ?? 1000), 1000)
      return new Response(JSON.stringify(yanit.slice(bas, bas + sinir)), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (!Array.isArray(yanit)) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

const M = (id: string, ad: string, durum = 'yayinda'): Record<string, unknown> => ({ id, ad, durum })
const A = (markaId: string): Record<string, unknown> => ({ marka_id: markaId })

describe('markalariCoz', () => {
  it('serisi olan marka çip olur; serisiz marka çıkmaz; sıra marka listesindeki sıradır', () => {
    expect(markalariCoz([M('m1', 'Vortice'), M('m2', 'Boş Marka'), M('m3', 'AVenS')], [A('m1'), A('m1'), A('m3')])).toEqual([
      { id: 'm1', ad: 'Vortice', gorunur: true },
      { id: 'm3', ad: 'AVenS', gorunur: true },
    ])
  })

  it('görünürlük durumdan gelir: yayinda görünür, taslak ve arşiv gizli', () => {
    const sonuc = markalariCoz([M('m1', 'A', 'yayinda'), M('m2', 'B', 'taslak'), M('m3', 'C', 'arsiv')], [A('m1'), A('m2'), A('m3')])
    expect(sonuc?.map((m) => m.gorunur)).toEqual([true, false, false])
  })

  it('bozuk satır bütün sonucu null yapar (yarım liste yok)', () => {
    expect(markalariCoz([M('m1', 'A'), { id: 'm2', ad: '', durum: 'yayinda' }], [A('m1')])).toBeNull()
    expect(markalariCoz([M('m1', 'A')], [{ marka_id: null }])).toBeNull()
    expect(markalariCoz(null, [])).toBeNull()
    expect(markalariCoz([], 'x')).toBeNull()
  })
})

describe('markalariOku', () => {
  it('tamam: iki tablodan okur', async () => {
    const istekler: string[] = []
    expect(await markalariOku(istemci({ marka: [M('m1', 'Vortice')], aile: [A('m1')] }, istekler), KIRACI)).toEqual({ durum: 'tamam', markalar: [{ id: 'm1', ad: 'Vortice', gorunur: true }] })
    expect([...new Set(istekler)].sort()).toEqual(['katalog_aile', 'katalog_marka'])
  })

  it('URN-382: her sorgu (marka ve seri sayfaları) tenant_id süzgeciyle gider', async () => {
    const adresler: string[] = []
    await markalariOku(istemci({ marka: [M('m1', 'Vortice')], aile: [A('m1')] }, [], adresler), KIRACI)
    expect(adresler.length).toBeGreaterThanOrEqual(2)
    for (const a of adresler) expect(new URL(a).searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
  })

  it('URN-382: kiracı yoksa (null) hiçbir sorgu atılmaz ve yetkisiz döner (varsayılan kiracıya düşülmez)', async () => {
    const adresler: string[] = []
    expect(await markalariOku(istemci({ marka: [M('m1', 'Vortice')], aile: [A('m1')] }, [], adresler), null)).toEqual({ durum: 'yetkisiz' })
    expect(adresler).toEqual([])
  })

  it('marka yok: tamam ve boş liste (okunamadıdan ayrı)', async () => {
    expect(await markalariOku(istemci({ marka: [], aile: [] }), KIRACI)).toEqual({ durum: 'tamam', markalar: [] })
  })

  it('42501: yetkisiz; başka hata: olculemedi', async () => {
    expect(await markalariOku(istemci({ marka: { kod: '42501' }, aile: [] }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await markalariOku(istemci({ marka: [], aile: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await markalariOku(istemci({ marka: { kod: 'XX000' }, aile: [] }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('1000 satır üstü: seri sayfa sayfa taranır, sessiz kesme yok (1203 seri, son serinin markası çip olur)', async () => {
    const aile = Array.from({ length: 1203 }, (_, i) => A(i === 1202 ? 'm2' : 'm1'))
    const istekler: string[] = []
    const sonuc = await markalariOku(istemci({ marka: [M('m1', 'Vortice'), M('m2', 'Geç Marka')], aile }, istekler), KIRACI)
    expect(sonuc).toEqual({ durum: 'tamam', markalar: [{ id: 'm1', ad: 'Vortice', gorunur: true }, { id: 'm2', ad: 'Geç Marka', gorunur: true }] })
    expect(istekler.filter((x) => x === 'katalog_aile')).toHaveLength(3)
  })

  it('URN-382: marka listesi 1000 satıra dayanırsa kesilmiş olabilir, olculemedi (sessiz kesme yok)', async () => {
    const marka = Array.from({ length: 1000 }, (_, i) => M(`m${i}`, `Marka ${i}`))
    expect(await markalariOku(istemci({ marka, aile: [] }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('seri taraması sayfa tavanını aşarsa sessizce kesmez: olculemedi', async () => {
    const aile = Array.from({ length: 500 * 20 }, () => A('m1'))
    expect(await markalariOku(istemci({ marka: [M('m1', 'Vortice')], aile }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('istemci fırlatırsa ve şekil bozuksa: olculemedi', async () => {
    const atan = Object.assign(istemci({ marka: [], aile: [] }), {
      from: () => {
        throw new Error('ağ yok')
      },
    })
    expect(await markalariOku(atan, KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await markalariOku(istemci({ marka: [{ id: 1 }], aile: [] }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})
