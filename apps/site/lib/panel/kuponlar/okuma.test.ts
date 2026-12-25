import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'
import { GECMIS_RPC, GECMIS_SINIRI, KUPON_KOLONLARI, KUPON_SAYFA_SINIRI, degisenAlanlar, gecmisiCoz, kuponGecmisiOku, kuponlariCoz, kuponlariOku } from './okuma'
import { gecerlilik, gecmisAdresi, islemAnahtari, rozetSinifi, sayaclar, seciliCoz, suzgecCoz, suzgecUyar, yeniyiUsteAl } from './gorunum'

/**
 * Panel › Site › Kuponlar okuma katmanı. Ağ yok: gerçek Supabase istemcisi, `fetch`'i sahte PostgREST yanıtına yönlenmiş olarak kurulur.
 * `{ kod }` yanıtı o PostgREST hata koduyla döner; sorgudaki `select=` kaydedilir.
 */
type Yanit = unknown[] | { kod: string }

function istemci(yanit: Yanit, sorgular: URL[] = [], firlat = false, govdeler: unknown[] = []) {
  const sahteFetch = async (girdi: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (firlat) throw new Error('ag yok')
    if (typeof init?.body === 'string') govdeler.push(JSON.parse(init.body) as unknown)
    sorgular.push(new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url))
    if (!Array.isArray(yanit)) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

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
    for (const yasak of ['*', 'created_by', 'tenant_id', 'description']) expect(KUPON_KOLONLARI.includes(yasak), yasak).toBe(false)
    // `updated_at` yazmanın iyimser kilididir (STS-115): ekran HAM metni p_beklenen_guncelleme olarak gönderir.
    expect(KUPON_KOLONLARI).toBe('id, code, discount_type, discount_value, minimum_order_amount, usage_limit, used_count, is_active, valid_from, valid_until, created_at, updated_at')
  })

  it('okuma ağa bu dizgeyle gider (joker yok), sınır +1 ve en yeni üstte', async () => {
    const sorgular: URL[] = []
    await kuponlariOku(istemci([KUPON('1')], sorgular), KIRACI)
    const u = sorgular[0]
    expect((u?.searchParams.get('select') ?? '').replace(/\s+/g, '')).toBe(KUPON_KOLONLARI.replace(/\s+/g, ''))
    expect(u?.searchParams.get('limit')).toBe(String(KUPON_SAYFA_SINIRI + 1))
    expect(u?.searchParams.get('order')).toBe('created_at.desc')
    expect(u?.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`) // STS-124: kiracı süzgeci sorguda AÇIK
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
  it('kiracı yoksa (null) hiçbir sorgu atılmaz ve yetkisiz döner (STS-124)', async () => {
    const sorgular: URL[] = []
    expect(await kuponlariOku(istemci([KUPON('1')], sorgular), null)).toEqual({ durum: 'yetkisiz' })
    expect(sorgular).toEqual([])
  })

  it('tamam: liste ve kesilmedi', async () => {
    const s = await kuponlariOku(istemci([KUPON('1'), KUPON('2', { is_active: false })]), KIRACI)
    expect(s.durum).toBe('tamam')
    if (s.durum === 'tamam') {
      expect(s.kuponlar).toHaveLength(2)
      expect(s.kesildi).toBe(false)
    }
  })

  it('boş tablo tamam ve boş (olculemedi değil)', async () => {
    expect(await kuponlariOku(istemci([]), KIRACI)).toEqual({ durum: 'tamam', kuponlar: [], kesildi: false })
  })

  it('sınırı aşınca kesildi ve en çok sınır kadar kupon', async () => {
    const cok = Array.from({ length: KUPON_SAYFA_SINIRI + 1 }, (_, i) => KUPON(String(i + 1)))
    const s = await kuponlariOku(istemci(cok), KIRACI)
    expect(s.durum === 'tamam' && s.kesildi && s.kuponlar.length === KUPON_SAYFA_SINIRI).toBe(true)
  })

  it('42501 yetkisiz; başka hata olculemedi', async () => {
    expect(await kuponlariOku(istemci({ kod: '42501' }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await kuponlariOku(istemci({ kod: 'XX000' }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('bozuk satır olculemedi', async () => {
    expect(await kuponlariOku(istemci([KUPON('1', { discount_value: 'x' })]), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('ağ hatası olculemedi olur', { timeout: 30_000 }, async () => {
    expect(await kuponlariOku(istemci([], [], true), KIRACI)).toEqual({ durum: 'olculemedi' })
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

const GSATIR = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  at: '2026-12-20T10:00:00Z',
  actor: 'u-gizli-aktor',
  row_pk: 'k-1',
  action: 'UPDATE',
  before: { is_active: true },
  after: { is_active: false },
  comment: null,
  toplam: 1,
  ...ek,
})

describe('kupon geçmişi okuma (admin_kupon_gecmisi)', () => {
  it('işlev kupon koduyla, sınır 20 ve başlangıç 0 ile çağrılır; kupon tablosuna ya da denetim tablosuna doğrudan gidilmez', async () => {
    const sorgular: URL[] = []
    const govdeler: unknown[] = []
    const s = await kuponGecmisiOku(istemci([GSATIR('1')], sorgular, false, govdeler), 'YAZ25')
    expect(GECMIS_RPC).toBe('admin_kupon_gecmisi')
    expect(GECMIS_SINIRI).toBe(20)
    expect(sorgular).toHaveLength(1)
    expect(sorgular[0]?.pathname.endsWith('/rpc/admin_kupon_gecmisi')).toBe(true)
    expect(govdeler[0]).toEqual({ p_kupon_kodu: 'YAZ25', p_limit: 20, p_offset: 0 })
    expect(s.durum).toBe('tamam')
  })

  it('actor, row_pk ve toplam çözülen satıra GİRMEZ', async () => {
    const s = await kuponGecmisiOku(istemci([GSATIR('1')]), 'X')
    const json = JSON.stringify(s)
    expect(json).not.toMatch(/u-gizli-aktor|actor|row_pk|toplam/)
    expect(s.durum === 'tamam' && s.satirlar[0]).toMatchObject({ id: '1', tarih: '2026-12-20T10:00:00Z', islem: 'UPDATE', neden: null })
  })

  it('42501: yetkisiz; başka hata, bozuk satır ve ağ hatası: olculemedi (boş geçmiş sanılmaz); boş liste: tamam ve boş', async () => {
    expect(await kuponGecmisiOku(istemci({ kod: '42501' }), 'X')).toEqual({ durum: 'yetkisiz' })
    expect(await kuponGecmisiOku(istemci({ kod: 'XX000' }), 'X')).toEqual({ durum: 'olculemedi' })
    expect(await kuponGecmisiOku(istemci([GSATIR('1', { at: null })]), 'X')).toEqual({ durum: 'olculemedi' })
    expect(await kuponGecmisiOku(istemci([GSATIR('1', { comment: 5 })]), 'X')).toEqual({ durum: 'olculemedi' })
    expect(await kuponGecmisiOku(istemci([]), 'X')).toEqual({ durum: 'tamam', satirlar: [] })
  })

  // postgrest-js ağ hatasında GET isteğini geri çekilerek yeniden dener; RPC POST olduğu için bu sınama hızlıdır ama süre payı bırakılır.
  it('ağ hatası olculemedi olur', { timeout: 30_000 }, async () => {
    expect(await kuponGecmisiOku(istemci([], [], true), 'X')).toEqual({ durum: 'olculemedi' })
  })

  it('gecmisiCoz: neden kırpılır, boş neden null, dizi olmayan yanıt null', () => {
    expect(gecmisiCoz([GSATIR('1', { comment: '  Tekrar açıldı  ' }), GSATIR('2', { comment: ' ' }), GSATIR('3', { comment: undefined })])?.map((g) => g.neden)).toEqual(['Tekrar açıldı', null, null])
    expect(gecmisiCoz({})).toBeNull()
    expect(gecmisiCoz([null])).toBeNull()
  })
})

describe('degisenAlanlar: yalnız bilinen güvenli alanlar, yalnız değişenler', () => {
  it('oluşturma: type ve value kanonik adlara eşlenir; code ve ids elenir', () => {
    expect(degisenAlanlar(null, { code: 'GIZLI', type: 'percentage', value: 15, ids: ['a'] })).toEqual([
      { alan: 'discount_type', once: undefined, sonra: 'percentage' },
      { alan: 'discount_value', once: undefined, sonra: 15 },
    ])
  })

  it('önce/sonra: değişen alan çiftle gelir, aynı kalan atlanır, null değer korunur, sıra sabittir', () => {
    expect(
      degisenAlanlar(
        { valid_until: null, usage_limit: 5, is_active: true, minimum_order_amount: 100 },
        { valid_until: '2026-12-31T00:00:00Z', usage_limit: null, is_active: true, minimum_order_amount: 100 },
      ),
    ).toEqual([
      { alan: 'usage_limit', once: 5, sonra: null },
      { alan: 'valid_until', once: null, sonra: '2026-12-31T00:00:00Z' },
    ])
  })

  it('tanınmayan anahtar, kişi ve kiracı alanları ve ilkel olmayan değer elenir', () => {
    expect(degisenAlanlar({ created_by: 'u', tenant_id: 't', description: 'x', is_active: { ic: 1 } }, { created_by: 'v', tenant_id: 'y', is_active: ['a'] })).toEqual([])
    expect(degisenAlanlar('metin', 5)).toEqual([])
    expect(degisenAlanlar(undefined, undefined)).toEqual([])
  })
})

describe('degisenAlanlar: değer türü denetimi', () => {
  it('tür tutmayan değer alanı düşürür (ham değer çıkmaz); sayıya çevrilebilir metin sayı olur', () => {
    expect(
      degisenAlanlar(null, { is_active: 'evet', discount_type: 'bogo', discount_value: 'abc', usage_limit: {}, minimum_order_amount: [1], valid_from: 'dün', valid_until: 5 }),
    ).toEqual([])
    expect(degisenAlanlar(null, { value: '15', usage_limit: '3', minimum_order_amount: ' 200 ', valid_from: '2026-12-01T00:00:00Z' })).toEqual([
      { alan: 'discount_value', once: undefined, sonra: 15 },
      { alan: 'usage_limit', once: undefined, sonra: 3 },
      { alan: 'minimum_order_amount', once: undefined, sonra: 200 },
      { alan: 'valid_from', once: undefined, sonra: '2026-12-01T00:00:00Z' },
    ])
    expect(degisenAlanlar({ discount_value: '' }, { discount_value: null })).toEqual([])
  })

  it('eski panel türü percent / fixed kanonik türe eşlenir; null yalnız sınır ve tarihte geçerli', () => {
    expect(degisenAlanlar({ type: 'percent' }, { type: 'fixed' })).toEqual([{ alan: 'discount_type', once: 'percentage', sonra: 'fixed_amount' }])
    expect(degisenAlanlar({ usage_limit: 5, valid_until: '2026-12-31T00:00:00Z' }, { usage_limit: null, valid_until: null })).toHaveLength(2)
  })

  it('neden 500 karakterle kırpılır', () => {
    const [g] = gecmisiCoz([GSATIR('1', { comment: 'a'.repeat(900) })]) ?? []
    expect(g?.neden).toHaveLength(500)
  })
})

describe('geçmiş görünüm kuralları', () => {
  it('işlem kodu etikete eşlenir (büyük-küçük harf fark etmez); tanınmayan kod genel etikete düşer', () => {
    expect(islemAnahtari('INSERT')).toBe('sy.k-a-insert')
    expect(islemAnahtari('update')).toBe('sy.k-a-update')
    expect(islemAnahtari(' DELETE ')).toBe('sy.k-a-delete')
    expect(islemAnahtari('TRUNCATE')).toBe('sy.k-a-diger')
  })

  it('bağlantı süzgeci korur ve kimliği kodlar; ?k= değeri ilk dizi öğesi, boş null', () => {
    expect(gecmisAdresi('/tr/panel/kuponlar', 'pasif', 'a b')).toBe('/tr/panel/kuponlar?s=pasif&k=a%20b')
    expect(seciliCoz('x')).toBe('x')
    expect(seciliCoz(['x', 'y'])).toBe('x')
    expect(seciliCoz('')).toBeNull()
    expect(seciliCoz(undefined)).toBeNull()
  })
})
