import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'
import { KUPON_KOLONLARI, KUPON_SAYFA_SINIRI, kuponlariCoz, kuponlariOku } from './okuma'
import { gecerlilik, rozetSinifi, sayaclar, suzgecCoz, suzgecUyar, yeniyiUsteAl } from './gorunum'

/**
 * Panel › Site › Kuponlar okuma katmanı. Ağ yok: gerçek Supabase istemcisi, `fetch`'i sahte PostgREST yanıtına yönlenmiş olarak kurulur.
 * `{ kod }` yanıtı o PostgREST hata koduyla döner; sorgudaki `select=` kaydedilir.
 */
type Yanit = unknown[] | { kod: string }

function istemci(yanit: Yanit, sorgular: URL[] = [], firlat = false) {
  const sahteFetch = async (girdi: RequestInfo | URL): Promise<Response> => {
    if (firlat) throw new Error('ag yok')
    sorgular.push(new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url))
    if (!Array.isArray(yanit)) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

const KUPON = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  code: `KOD${id}`,
  discount_type: 'percentage',
  discount_value: 10,
  minimum_order_amount: 0,
  usage_limit: null,
  used_count: 0,
  is_active: true,
  valid_from: null,
  valid_until: null,
  created_at: `2026-12-${id.padStart(2, '0')}T10:00:00Z`,
  ...ek,
})

describe('seçilen kolonlar', () => {
  it('gösterilmeyen kolon yok, joker yok, dizge sabit', () => {
    for (const yasak of ['*', 'created_by', 'tenant_id', 'description', 'updated_at']) expect(KUPON_KOLONLARI.includes(yasak), yasak).toBe(false)
    expect(KUPON_KOLONLARI).toBe('id, code, discount_type, discount_value, minimum_order_amount, usage_limit, used_count, is_active, valid_from, valid_until, created_at')
  })

  it('okuma ağa bu dizgeyle gider (joker yok), sınır +1 ve en yeni üstte', async () => {
    const sorgular: URL[] = []
    await kuponlariOku(istemci([KUPON('1')], sorgular))
    const u = sorgular[0]
    expect((u?.searchParams.get('select') ?? '').replace(/\s+/g, '')).toBe(KUPON_KOLONLARI.replace(/\s+/g, ''))
    expect(u?.searchParams.get('limit')).toBe(String(KUPON_SAYFA_SINIRI + 1))
    expect(u?.searchParams.get('order')).toBe('created_at.desc')
  })
})

describe('kuponlariCoz', () => {
  it('alanlar eşlenir; boş tarih null; used_count boşsa 0', () => {
    const [k] = kuponlariCoz([KUPON('1', { valid_from: ' ', valid_until: '2026-12-31T00:00:00Z', used_count: null, usage_limit: 5, minimum_order_amount: 250.5 })]) ?? []
    expect(k).toMatchObject({ id: '1', kod: 'KOD1', tur: 'percentage', deger: 10, enAzTutar: 250.5, kullanimSiniri: 5, kullanilan: 0, aktif: true, baslangic: null, bitis: '2026-12-31T00:00:00Z' })
  })

  it('bozuk satır bütün sonucu null yapar', () => {
    expect(kuponlariCoz([KUPON('1'), KUPON('2', { discount_value: '10' })])).toBeNull()
    expect(kuponlariCoz([KUPON('1', { is_active: 'true' })])).toBeNull()
    expect(kuponlariCoz([KUPON('1', { code: '' })])).toBeNull()
    expect(kuponlariCoz([KUPON('1', { discount_type: null })])).toBeNull()
    expect(kuponlariCoz([KUPON('1', { usage_limit: 'x' })])).toBeNull()
    expect(kuponlariCoz([KUPON('1', { created_at: null })])).toBeNull()
    expect(kuponlariCoz([KUPON('1', { valid_from: 5 })])).toBeNull()
    expect(kuponlariCoz(null)).toBeNull()
    expect(kuponlariCoz([5])).toBeNull()
  })
})

describe('kuponlariOku', () => {
  it('tamam: liste ve kesilmedi', async () => {
    const s = await kuponlariOku(istemci([KUPON('1'), KUPON('2', { is_active: false })]))
    expect(s.durum).toBe('tamam')
    if (s.durum === 'tamam') {
      expect(s.kuponlar).toHaveLength(2)
      expect(s.kesildi).toBe(false)
    }
  })

  it('boş tablo tamam ve boş (olculemedi değil)', async () => {
    expect(await kuponlariOku(istemci([]))).toEqual({ durum: 'tamam', kuponlar: [], kesildi: false })
  })

  it('sınırı aşınca kesildi ve en çok sınır kadar kupon', async () => {
    const cok = Array.from({ length: KUPON_SAYFA_SINIRI + 1 }, (_, i) => KUPON(String(i + 1)))
    const s = await kuponlariOku(istemci(cok))
    expect(s.durum === 'tamam' && s.kesildi && s.kuponlar.length === KUPON_SAYFA_SINIRI).toBe(true)
  })

  it('42501 yetkisiz; başka hata olculemedi', async () => {
    expect(await kuponlariOku(istemci({ kod: '42501' }))).toEqual({ durum: 'yetkisiz' })
    expect(await kuponlariOku(istemci({ kod: 'XX000' }))).toEqual({ durum: 'olculemedi' })
  })

  it('bozuk satır olculemedi', async () => {
    expect(await kuponlariOku(istemci([KUPON('1', { discount_value: 'x' })]))).toEqual({ durum: 'olculemedi' })
  })

  it('ağ hatası olculemedi ve log yazılmaz', { timeout: 30_000 }, async () => {
    const log = { hata: 0 }
    const orijinal = console.error
    console.error = () => {
      log.hata += 1
    }
    try {
      expect(await kuponlariOku(istemci([], [], true))).toEqual({ durum: 'olculemedi' })
    } finally {
      console.error = orijinal
    }
    expect(log.hata).toBe(0)
  })
})

describe('görünüm kuralları', () => {
  const liste = kuponlariCoz([KUPON('1'), KUPON('3', { is_active: false }), KUPON('2')]) ?? []

  it('süzgeç: tanınmayan → acik; sayaçlar; en yeni üstte', () => {
    expect(suzgecCoz(undefined)).toBe('acik')
    expect(suzgecCoz('saçma')).toBe('acik')
    expect(suzgecCoz(['pasif', 'x'])).toBe('pasif')
    expect(sayaclar(liste)).toEqual({ acik: 2, pasif: 1, hepsi: 3 })
    expect(yeniyiUsteAl(liste).map((k) => k.id)).toEqual(['3', '2', '1'])
    expect(suzgecUyar('acik', true) && !suzgecUyar('acik', false) && suzgecUyar('pasif', false) && !suzgecUyar('pasif', true) && suzgecUyar('hepsi', false)).toBe(true)
  })

  it('rozet ve geçerlilik', () => {
    expect(rozetSinifi(true)).toBe('hukum')
    expect(rozetSinifi(false)).toBe('soluk')
    expect(gecerlilik({ baslangic: null, bitis: null })).toEqual({ tur: 'suresiz' })
    expect(gecerlilik({ baslangic: 'a', bitis: null })).toEqual({ tur: 'aralik', baslangic: 'a', bitis: null })
  })
})
