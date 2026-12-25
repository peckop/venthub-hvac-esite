import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it, vi } from 'vitest'
import { adresiOku } from '@/lib/panel/liste/adres'
import { urunSorgusu } from './esleme'
import { serileriOku, urunleriOku } from './okuma'

const KIRACI = '11111111-1111-4111-8111-111111111111'

interface RpcCagrisi {
  ad: string
  arg: Record<string, unknown>
}

function istemci(yanitlar: Array<{ data?: unknown; error?: { code?: string } | null } | Error>): { supabase: SupabaseClient<Database>; cagrilar: RpcCagrisi[] } {
  const cagrilar: RpcCagrisi[] = []
  let i = 0
  const rpc = vi.fn(async (ad: string, arg: Record<string, unknown>) => {
    cagrilar.push({ ad, arg })
    const y = yanitlar[Math.min(i, yanitlar.length - 1)]
    i += 1
    if (y instanceof Error) throw y
    return { data: y?.data ?? null, error: y?.error ?? null }
  })
  return { supabase: { rpc } as unknown as SupabaseClient<Database>, cagrilar }
}

const satir = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `id-${n}`,
  sku: `SKU-${n}`,
  model_kodu: `MK-${n}`,
  ad_tr: `Model ${n}`,
  ad_en: null,
  aile_id: null,
  aile_ad_tr: 'Seri A',
  marka_ad: 'Marka',
  durum: 'yayinda',
  teklif_modu: true,
  kdv_orani: 20,
  kaynak: 'unopim',
  guncelleme: '2026-12-01T00:00:00Z',
  gorsel_sayisi: 2,
  stok_adedi: null,
  fiyat: { min: null, max: null, para_birimi: null },
  ...ek,
})

const sayfa = (satirlar: unknown[], toplam: number, s = 1): { toplam: number; sayfa: number; boyut: number; satirlar: unknown[] } => ({ toplam, sayfa: s, boyut: 50, satirlar })
const p = (sorgu = '') => urunSorgusu(adresiOku(sorgu))

describe('urunleriOku (UL-50, UL-55, UL-56)', () => {
  it('kiracı belirteçte yoksa RPC ÇAĞRILMAZ ve yetkisiz döner', async () => {
    const { supabase, cagrilar } = istemci([{ data: sayfa([], 0) }])
    expect(await urunleriOku(supabase, null, p())).toEqual({ durum: 'yetkisiz' })
    expect(cagrilar).toHaveLength(0)
  })

  it('RPC kiracı ve beyaz listeli parametrelerle çağrılır', async () => {
    const { supabase, cagrilar } = istemci([{ data: sayfa([satir(1)], 1) }])
    const s = await urunleriOku(supabase, KIRACI, p('lk-q=lineo&lk-s-durum=fotosuz&lk-p=1'))
    expect(s.durum).toBe('tamam')
    expect(cagrilar[0]).toEqual({
      ad: 'katalog_panel_model_liste',
      arg: { p_tenant: KIRACI, p_ara: 'lineo', p_fotosuz: true, p_sirala: 'ad', p_yon: 'asc', p_sayfa: 1, p_boyut: 50 },
    })
  })

  it('satırı eşler: null fiyat/stok korunur, sayı metin gelirse sayıya çevrilir', async () => {
    const { supabase } = istemci([{ data: sayfa([satir(1, { kdv_orani: '20.5', stok_adedi: 7, fiyat: { min: '100.00', max: 150, para_birimi: 'TRY' } }), satir(2)], 2) }])
    const s = await urunleriOku(supabase, KIRACI, p())
    if (s.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(s.sayfa.satirlar[0]).toMatchObject({ kdvOrani: 20.5, stokAdedi: 7, fiyat: { min: 100, max: 150, paraBirimi: 'TRY' }, modelKodu: 'MK-1' })
    expect(s.sayfa.satirlar[1]).toMatchObject({ stokAdedi: null, fiyat: { min: null, max: null, paraBirimi: null } })
  })

  it('süzgeçsiz sıfır kayıt = bos; süzgeçli sıfır kayıt = tamam (toplam 0)', async () => {
    expect(await urunleriOku(istemci([{ data: sayfa([], 0) }]).supabase, KIRACI, p())).toEqual({ durum: 'bos' })
    const s = await urunleriOku(istemci([{ data: sayfa([], 0) }]).supabase, KIRACI, p('lk-q=yok'))
    expect(s).toMatchObject({ durum: 'tamam', sayfa: { toplam: 0 } })
  })

  it('sayfa taşması: boş sayfa ve toplam > 0 ise son sayfa bir kez daha okunur', async () => {
    const { supabase, cagrilar } = istemci([{ data: sayfa([], 120, 9) }, { data: sayfa([satir(101)], 120, 3) }])
    const s = await urunleriOku(supabase, KIRACI, p('lk-p=9'))
    expect(cagrilar.map((c) => c.arg.p_sayfa)).toEqual([9, 3])
    expect(s).toMatchObject({ durum: 'tamam', sayfa: { sayfa: 3 } })
  })

  it('42501 yetkisiz; başka RPC hatası, fırlatma ve bozuk dönüş olculemedi', async () => {
    expect(await urunleriOku(istemci([{ error: { code: '42501' } }]).supabase, KIRACI, p())).toEqual({ durum: 'yetkisiz' })
    expect(await urunleriOku(istemci([{ error: { code: '22023' } }]).supabase, KIRACI, p())).toEqual({ durum: 'olculemedi' })
    expect(await urunleriOku(istemci([new Error('ağ yok')]).supabase, KIRACI, p())).toEqual({ durum: 'olculemedi' })
    expect(await urunleriOku(istemci([{ data: 'bozuk' }]).supabase, KIRACI, p())).toEqual({ durum: 'olculemedi' })
    expect(await urunleriOku(istemci([{ data: sayfa([{ id: 1 }], 1) }]).supabase, KIRACI, p())).toEqual({ durum: 'olculemedi' })
    expect(await urunleriOku(istemci([{ data: sayfa([satir(1, { durum: 'bilinmiyor' })], 1) }]).supabase, KIRACI, p())).toEqual({ durum: 'olculemedi' })
  })
})

describe('serileriOku (UL-38)', () => {
  /**
   * Gerçek Supabase istemcisi + sahte `fetch` (PostgREST gibi: offset/limit dilimlenir, tek yanıt en çok 1000 satır).
   * `adresler` her isteğin adresini tutar; `{ hata }` verilirse her istek o koda döner, `Error` verilirse ağ düşer.
   */
  const tablo = (satirlar: unknown[] | { hata: string } | Error, adresler: string[] = []): SupabaseClient<Database> => {
    const sahteFetch = async (girdi: RequestInfo | URL): Promise<Response> => {
      const adres = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url
      adresler.push(adres)
      if (satirlar instanceof Error) throw satirlar
      if (!Array.isArray(satirlar)) {
        return new Response(JSON.stringify({ code: satirlar.hata, message: 'gizli ayrıntı', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
      }
      const u = new URL(adres)
      const bas = Number(u.searchParams.get('offset') ?? 0)
      const sinir = Math.min(Number(u.searchParams.get('limit') ?? 1000), 1000)
      return new Response(JSON.stringify(satirlar.slice(bas, bas + sinir)), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
  }
  const aile = (n: number): { id: string; ad_tr: string; durum: string } => ({ id: `a${n}`, ad_tr: `Seri ${n}`, durum: 'yayinda' })
  const kiraciSuzgeci = (adres: string): string | null => new URL(adres).searchParams.get('tenant_id')

  it('aileleri id ve ad olarak verir; adsız satır atlanır', async () => {
    const s = await serileriOku(tablo([{ id: 'a', ad_tr: 'Lineo', durum: 'yayinda' }, { id: 'b', ad_tr: '' }]), KIRACI)
    expect(s).toEqual({ durum: 'tamam', seriler: [{ deger: 'a', ad: 'Lineo' }] })
  })

  it('her sorgu kiracı süzgeciyle gider (URN-382)', async () => {
    const adresler: string[] = []
    await serileriOku(tablo([aile(1)], adresler), KIRACI)
    expect(adresler).toHaveLength(1)
    expect(adresler.map(kiraciSuzgeci)).toEqual([`eq.${KIRACI}`])
  })

  it('kiracı yoksa sorgu atılmaz ve olculemedi döner', async () => {
    const adresler: string[] = []
    expect(await serileriOku(tablo([aile(1)], adresler), null)).toEqual({ durum: 'olculemedi' })
    expect(adresler).toEqual([])
  })

  it('1000 satırı aşan liste sayfa sayfa okunur ve eksiksiz birleşir', async () => {
    const adresler: string[] = []
    const hepsi = Array.from({ length: 1001 }, (_, k) => aile(k))
    const s = await serileriOku(tablo(hepsi, adresler), KIRACI)
    expect(adresler).toHaveLength(3)
    expect(adresler.every((a) => kiraciSuzgeci(a) === `eq.${KIRACI}`)).toBe(true)
    expect(s.durum).toBe('tamam')
    expect(s.durum === 'tamam' ? s.seriler.length : -1).toBe(1001)
  })

  it('sayfa tavanı aşılırsa eksik liste sunulmaz', async () => {
    const hepsi = Array.from({ length: 500 * 20 + 1 }, (_, k) => aile(k))
    expect(await serileriOku(tablo(hepsi), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('hata ve fırlatma olculemedi', async () => {
    expect(await serileriOku(tablo({ hata: '42501' }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await serileriOku(tablo(new Error('ağ')), KIRACI)).toEqual({ durum: 'olculemedi' })
  }, 30_000) // postgrest-js ağ hatasında GET'i geri çekilmeyle yeniden dener (≈7 sn); varsayılan 5 sn aşılır
})
