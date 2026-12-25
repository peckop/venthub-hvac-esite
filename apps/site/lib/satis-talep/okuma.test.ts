import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Database } from '@db/database.types'
import {
  imhaGunlugunuOku as imhaGunlugunuOkuHam,
  imhaUyarisiOku as imhaUyarisiOkuHam,
  talepleriOku as talepleriOkuHam,
  type TalepSuzgeci,
  talepReferansi,
} from './okuma'

/** Kiracı kimliği çağıran tarafından (belirteçten) verilir; testlerde sabit. Kiracı davranışı en altta ayrıca sınanır. */
const KIRACI = '00000000-0000-4000-8000-0000000000c1'
const talepleriOku = (i: SupabaseClient<Database>, s?: TalepSuzgeci) => talepleriOkuHam(i, KIRACI, s)
const imhaGunlugunuOku = (i: SupabaseClient<Database>) => imhaGunlugunuOkuHam(i, KIRACI)
const imhaUyarisiOku = (i: SupabaseClient<Database>, simdi: Date) => imhaUyarisiOkuHam(i, KIRACI, simdi)

type Sonuc = { data: unknown; error: unknown }

/** Zincirlenebilir sahte istemci: her halka kendini döner, `limit` sonucu verir. */
function sahte(sonuc: Sonuc | (() => never), rpcSonuc: Sonuc | (() => never) = { data: true, error: null }) {
  const cagrilar: Array<[string, unknown[]]> = []
  const rpcCagrilari: Array<[string, unknown]> = []
  const zincir: Record<string, unknown> = {}
  for (const ad of ['select', 'eq', 'order']) {
    zincir[ad] = (...a: unknown[]) => {
      cagrilar.push([ad, a])
      return zincir
    }
  }
  zincir.limit = (...a: unknown[]) => {
    cagrilar.push(['limit', a])
    return typeof sonuc === 'function' ? Promise.resolve().then(sonuc) : Promise.resolve(sonuc)
  }
  const tablolar: string[] = []
  const rpc = (ad: string, arg: unknown) => {
    rpcCagrilari.push([ad, arg])
    return typeof rpcSonuc === 'function' ? Promise.resolve().then(rpcSonuc) : Promise.resolve(rpcSonuc)
  }
  const istemci = { from: (t: string) => (tablolar.push(t), zincir), rpc } as unknown as SupabaseClient<Database>
  return { istemci, cagrilar, tablolar, rpcCagrilari }
}

const SATIR = { id: 'aaaaaaaa-bbbb-cccc-dddd-0123456789ab', ad: 'GIZLI AD', eposta: 'gizli@ornek.test' }

afterEach(() => vi.restoreAllMocks())

describe('talepleriOku', () => {
  it('veri varsa tamam; yeniden eskiye sıralı, varsayılan sınır 200', async () => {
    const { istemci, cagrilar, tablolar } = sahte({ data: [SATIR], error: null })
    const s = await talepleriOku(istemci)
    expect(s).toMatchObject({ durum: 'tamam' })
    expect(tablolar).toEqual(['satis_talep'])
    expect(cagrilar).toContainEqual(['order', ['created_at', { ascending: false }]])
    expect(cagrilar).toContainEqual(['limit', [201]])
  })
  it('boş liste: bos (olculemedi DEĞİL)', async () => {
    expect(await talepleriOku(sahte({ data: [], error: null }).istemci)).toEqual({ durum: 'bos' })
  })
  it('sorgu hatası: olculemedi (boş liste değil)', async () => {
    expect(await talepleriOku(sahte({ data: null, error: { message: 'relation yok' } }).istemci)).toEqual({ durum: 'olculemedi' })
  })
  it('istisna fırlarsa: olculemedi', async () => {
    expect(await talepleriOku(sahte(() => { throw new Error('ağ yok') }).istemci)).toEqual({ durum: 'olculemedi' })
  })
  it('tür ve durum süzgeci sorguya eq olarak gider', async () => {
    const { istemci, cagrilar } = sahte({ data: [], error: null })
    await talepleriOku(istemci, { tur: 'teklif', durum: 'alindi', sinir: 5 })
    expect(cagrilar).toContainEqual(['eq', ['tur', 'teklif']])
    expect(cagrilar).toContainEqual(['eq', ['durum', 'alindi']])
    expect(cagrilar).toContainEqual(['limit', [6]])
  })
  it('kişisel veri console ve log yoluna yazılmaz (başarı, hata, istisna)', async () => {
    const izler = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined))
    await talepleriOku(sahte({ data: [SATIR], error: null }).istemci)
    await talepleriOku(sahte({ data: null, error: { message: 'gizli@ornek.test' } }).istemci)
    await talepleriOku(sahte(() => { throw new Error('GIZLI AD') }).istemci)
    for (const iz of izler) expect(iz).not.toHaveBeenCalled()
  })
})

describe('talepReferansi', () => {
  it('son 8 hane büyük harf', () => expect(talepReferansi(SATIR.id)).toBe('456789AB'))
})

describe('imhaGunlugunuOku / imhaUyarisiOku', () => {
  const kayit = { kosum_id: 'k', kosum_zamani: '2026-12-22T03:23:00.000Z', silinen: 1, kalan: 0, parti_sayisi: 1, tenant_id: 't' }
  it('en yeni tek satır istenir', async () => {
    const { istemci, cagrilar, tablolar } = sahte({ data: [kayit], error: null })
    expect(await imhaGunlugunuOku(istemci)).toEqual({ durum: 'tamam', satirlar: [kayit] })
    expect(tablolar).toEqual(['satis_talep_imha_gunlugu'])
    expect(cagrilar).toContainEqual(['order', ['kosum_zamani', { ascending: false }]])
    expect(cagrilar).toContainEqual(['limit', [1]])
  })
  it('hata: olculemedi; uyarı da olculemedi', async () => {
    const { istemci } = sahte({ data: null, error: { code: '42P01' } })
    expect(await imhaGunlugunuOku(istemci)).toEqual({ durum: 'olculemedi' })
    expect(await imhaUyarisiOku(istemci, new Date())).toBe('olculemedi')
  })
  it('istisna: olculemedi', async () => {
    expect(await imhaGunlugunuOku(sahte(() => { throw new Error('x') }).istemci)).toEqual({ durum: 'olculemedi' })
  })
  it('boş günlük: hic-kosmadi; taze kayıt: tamam; eski kayıt: gecikti', async () => {
    expect(await imhaUyarisiOku(sahte({ data: [], error: null }).istemci, new Date('2026-12-22T12:00:00Z'))).toBe('hic-kosmadi')
    expect(await imhaUyarisiOku(sahte({ data: [kayit], error: null }).istemci, new Date('2026-12-22T12:00:00Z'))).toBe('tamam')
    expect(await imhaUyarisiOku(sahte({ data: [kayit], error: null }).istemci, new Date('2026-12-24T12:00:00Z'))).toBe('gecikti')
  })
})

describe('sütun listesi, sınır, yetki ayrımı', () => {
  const satirlar = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `id-${i}` }))
  it("select('*') değil: yalnız gösterilen sütunlar; kiracı, KVKK ve bildirim sütunu istenmez", async () => {
    const { istemci, cagrilar } = sahte({ data: [SATIR], error: null })
    await talepleriOku(istemci)
    const secim = cagrilar.find(([ad]) => ad === 'select')?.[1][0]
    expect(typeof secim).toBe('string')
    expect(secim).not.toBe('*')
    for (const yasak of ['tenant_id', 'kvkk_', 'saklama_bitis', 'bildirim_durumu']) expect(secim).not.toContain(yasak)
    for (const gerek of ['id', 'ad', 'eposta', 'created_at', 'urunler', 'teknik']) expect(secim).toContain(gerek)
  })
  it('sınır: 201 satır gelirse ilk 200 verilir ve kesildi=true; 200 gelirse kesildi=false', async () => {
    const kesik = await talepleriOku(sahte({ data: satirlar(201), error: null }).istemci)
    expect(kesik).toMatchObject({ durum: 'tamam', kesildi: true })
    if (kesik.durum === 'tamam') expect(kesik.satirlar).toHaveLength(200)
    const tam = await talepleriOku(sahte({ data: satirlar(200), error: null }).istemci)
    expect(tam).toMatchObject({ durum: 'tamam', kesildi: false })
  })
  it('dolu sonuçta yetki sorusu (RPC) sorulmaz', async () => {
    const { istemci, rpcCagrilari } = sahte({ data: [SATIR], error: null })
    await talepleriOku(istemci)
    expect(rpcCagrilari).toEqual([])
  })
  it('boş + RPC true: bos; RPC politikanın kullandığı karar (teklif, gor)', async () => {
    const { istemci, rpcCagrilari } = sahte({ data: [], error: null }, { data: true, error: null })
    expect(await talepleriOku(istemci)).toEqual({ durum: 'bos' })
    expect(rpcCagrilari).toEqual([['erp_yetki_alan_k', { p_alan: 'teklif', p_eylem: 'gor' }]])
  })
  it('boş + RPC false: yetkisiz (kayıt yok DEĞİL)', async () => {
    expect(await talepleriOku(sahte({ data: [], error: null }, { data: false, error: null }).istemci)).toEqual({ durum: 'yetkisiz' })
  })
  it('boş + RPC hata / beklenmeyen değer / istisna: olculemedi', async () => {
    expect(await talepleriOku(sahte({ data: [], error: null }, { data: null, error: { code: 'x' } }).istemci)).toEqual({ durum: 'olculemedi' })
    expect(await talepleriOku(sahte({ data: [], error: null }, { data: 'evet', error: null }).istemci)).toEqual({ durum: 'olculemedi' })
    expect(await talepleriOku(sahte({ data: [], error: null }, () => { throw new Error('x') }).istemci)).toEqual({ durum: 'olculemedi' })
  })
  it('günlük boş + RPC false: yetkisiz, uyarı "hiç koşmadı" DEMEZ; RPC true: hic-kosmadi; RPC hata: olculemedi', async () => {
    const simdi = new Date('2026-12-22T12:00:00Z')
    expect(await imhaUyarisiOku(sahte({ data: [], error: null }, { data: false, error: null }).istemci, simdi)).toBe('yetkisiz')
    expect(await imhaUyarisiOku(sahte({ data: [], error: null }, { data: true, error: null }).istemci, simdi)).toBe('hic-kosmadi')
    expect(await imhaUyarisiOku(sahte({ data: [], error: null }, { data: null, error: { code: 'x' } }).istemci, simdi)).toBe('olculemedi')
  })
  it('günlük dolu: RPC sorulmaz; kalan>0 → eksik', async () => {
    const { istemci, rpcCagrilari } = sahte({ data: [{ kosum_id: 'k', kosum_zamani: '2026-12-22T03:23:00.000Z', silinen: 5, kalan: 7, parti_sayisi: 1, tenant_id: 't' }], error: null })
    expect(await imhaUyarisiOku(istemci, new Date('2026-12-22T12:00:00Z'))).toBe('eksik')
    expect(rpcCagrilari).toEqual([])
  })
})

describe('kiracı süzgeci (STS-127, kural 12): RLS ikinci kattır, açık süzgeç birincidir', () => {
  it('talep sorgusu .eq(tenant_id, kiraci) taşır; kiracı sütunu yine seçilmez', async () => {
    const { istemci, cagrilar } = sahte({ data: [SATIR], error: null })
    await talepleriOkuHam(istemci, KIRACI)
    expect(cagrilar).toContainEqual(['eq', ['tenant_id', KIRACI]])
  })
  it('imha günlüğü sorgusu .eq(tenant_id, kiraci) taşır', async () => {
    const { istemci, cagrilar } = sahte({ data: [], error: null })
    await imhaGunlugunuOkuHam(istemci, KIRACI)
    expect(cagrilar).toContainEqual(['eq', ['tenant_id', KIRACI]])
  })
  it('kiracı yoksa (null) HİÇBİR sorgu ve RPC atılmaz; durum yetkisiz, olculemedi ya da bos DEĞİL', async () => {
    const { istemci, cagrilar, tablolar, rpcCagrilari } = sahte({ data: [SATIR], error: null })
    expect(await talepleriOkuHam(istemci, null)).toEqual({ durum: 'yetkisiz' })
    expect(await imhaGunlugunuOkuHam(istemci, null)).toEqual({ durum: 'yetkisiz' })
    expect(await imhaUyarisiOkuHam(istemci, null, new Date())).toBe('yetkisiz')
    expect(tablolar).toEqual([])
    expect(cagrilar).toEqual([])
    expect(rpcCagrilari).toEqual([])
  })
})
