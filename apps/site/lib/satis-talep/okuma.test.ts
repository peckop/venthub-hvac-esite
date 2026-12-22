import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Database } from '@db/database.types'
import { imhaGunlugunuOku, imhaUyarisiOku, talepleriOku, talepReferansi } from './okuma'

type Sonuc = { data: unknown; error: unknown }

/** Zincirlenebilir sahte istemci: her halka kendini döner, `limit` sonucu verir. */
function sahte(sonuc: Sonuc | (() => never)) {
  const cagrilar: Array<[string, unknown[]]> = []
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
  const istemci = { from: (t: string) => (tablolar.push(t), zincir) } as unknown as SupabaseClient<Database>
  return { istemci, cagrilar, tablolar }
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
    expect(cagrilar).toContainEqual(['limit', [200]])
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
    expect(cagrilar).toContainEqual(['limit', [5]])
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
