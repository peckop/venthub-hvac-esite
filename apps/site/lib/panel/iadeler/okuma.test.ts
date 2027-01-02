import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'
import { IADE_RPC, IADE_RPC_ARGUMANLARI, IADE_SAYFA_SINIRI, SIPARIS_KOLONLARI, iadeleriCoz, iadeleriOku, siparisleriCoz, toplamCoz } from './okuma'

/**
 * Panel › Site › İadeler okuma katmanı. Ağ yok: gerçek Supabase istemcisi, `fetch`'i sahte PostgREST yanıtına yönlenmiş olarak kurulur.
 * Yanıt tablo ya da işlev adına göre verilir (`{ kod }` = o PostgREST hata koduyla döner); sorgudaki `select=` ve `in` süzgeci, işlev gövdesi kaydedilir.
 * İade listesi `admin_iade_listesi` işlevidir (SECURITY DEFINER; tutar ve yönetici notu yalnız buradan gelir), sipariş `venthub_orders` tablosudur.
 */
type Yanit = unknown[] | { kod: string }
type Yanitlar = Partial<Record<string, Yanit>>

function istemci(yanitlar: Yanitlar, secimler: Record<string, string[]> = {}, firlat = false, sorgular: URL[] = [], govdeler: unknown[] = []) {
  const sahteFetch = async (girdi: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (firlat) throw new Error('ag yok')
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    sorgular.push(adres)
    if (typeof init?.body === 'string') govdeler.push(JSON.parse(init.body) as unknown)
    const tablo = adres.pathname.split('/').pop() ?? ''
    ;(secimler[tablo] ??= []).push(adres.searchParams.get('select') ?? '')
    const yanit = yanitlar[tablo] ?? []
    if (!Array.isArray(yanit)) return new Response(JSON.stringify({ code: yanit.kod, message: 'x', details: null, hint: null }), { status: 403, headers: { 'content-type': 'application/json' } })
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return createClient<Database>('http://127.0.0.1:1', 'anahtar', { global: { fetch: sahteFetch }, auth: { persistSession: false, autoRefreshToken: false } })
}

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

const IADE = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  order_id: `o-${id}`,
  status: 'approved',
  reason: 'Hasarlı geldi',
  description: null,
  requested_at: '2026-12-20T10:00:00Z',
  approved_at: '2026-12-21T10:00:00Z',
  processed_at: null,
  completed_at: null,
  user_id: 'u-gizli',
  refund_amount: null,
  admin_notes: null,
  created_at: '2026-12-20T10:00:00Z',
  updated_at: '2026-12-21T10:00:00Z',
  toplam: 1,
  ...ek,
})
const SIP = (id: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({ id: `o-${id}`, order_number: `W-${id}`, customer_email: 'a@example.com', ...ek })

describe('okuma yolu: yönetici işlevi', () => {
  it('iade listesi tablodan değil admin_iade_listesi işlevinden gelir; durum süzgeci verilmez, sınır 200, sipariş kolonları joker içermez', async () => {
    const sorgular: URL[] = []
    const govdeler: unknown[] = []
    const secimler: Record<string, string[]> = {}
    await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1')], venthub_orders: [SIP('1')] }, secimler, false, sorgular, govdeler), KIRACI)
    expect(IADE_RPC).toBe('admin_iade_listesi')
    expect(sorgular.some((u) => u.pathname.endsWith('/rpc/admin_iade_listesi'))).toBe(true)
    expect(sorgular.some((u) => u.pathname.endsWith('/venthub_returns'))).toBe(false)
    expect(govdeler[0]).toEqual({ p_limit: 200, p_offset: 0 })
    expect(IADE_RPC_ARGUMANLARI).toEqual({ p_limit: IADE_SAYFA_SINIRI, p_offset: 0 })
    const sade = (l: string | undefined) => (l ?? '').replace(/\s+/g, '')
    expect(sade(secimler.venthub_orders?.[0])).toBe(sade(SIPARIS_KOLONLARI))
    expect(SIPARIS_KOLONLARI.includes('*')).toBe(false)
    for (const yasak of ['user_id', 'tenant_id', 'customer_phone', 'customer_name', 'shipping_address', 'billing_address']) expect(SIPARIS_KOLONLARI.includes(yasak), yasak).toBe(false)
  })
})

describe('iadeleriCoz ve siparisleriCoz', () => {
  it('alanlar eşlenir; boş açıklama ve boş tarih null', () => {
    const [i] = iadeleriCoz([IADE('1', { description: ' ', approved_at: '' })]) ?? []
    expect(i).toMatchObject({ id: '1', siparisId: 'o-1', durum: 'approved', neden: 'Hasarlı geldi', aciklama: null, talepTarihi: '2026-12-20T10:00:00Z', onayTarihi: null, islemTarihi: null, tamamTarihi: null })
  })

  it('tutar ve yönetici notu eşlenir; null, boş ve yalnız boşluk not aynı "not yok"tur; user_id ve toplam çıkmaz', () => {
    const [dolu, bos, bosluk, yok] = iadeleriCoz([IADE('1', { refund_amount: 1250.5, admin_notes: ' Kargo hasar raporu ekli ' }), IADE('2', { refund_amount: 0, admin_notes: '' }), IADE('3', { admin_notes: '   ' }), IADE('4', { refund_amount: undefined, admin_notes: undefined })]) ?? []
    expect(dolu).toMatchObject({ tutar: 1250.5, yoneticiNotu: 'Kargo hasar raporu ekli' })
    expect(bos).toMatchObject({ tutar: 0, yoneticiNotu: null })
    expect(bosluk).toMatchObject({ tutar: null, yoneticiNotu: null })
    expect(yok).toMatchObject({ tutar: null, yoneticiNotu: null })
    for (const i of [dolu, bos, bosluk, yok]) {
      expect(Object.keys(i ?? {})).not.toContain('user_id')
      expect(Object.keys(i ?? {})).not.toContain('toplam')
      expect(JSON.stringify(i)).not.toContain('u-gizli')
    }
  })

  it('iade numarası (ALT-458) metin olarak taşınır; eksik, undefined, boş ve yalnız boşluk null olur', () => {
    const [dolu, yok, tanimsiz, bos, bosluk] = iadeleriCoz([IADE('1', { iade_no: ' IA00003 ' }), IADE('2', { iade_no: null }), IADE('3', { iade_no: undefined }), IADE('4', { iade_no: '' }), IADE('5', { iade_no: '   ' })]) ?? []
    expect(dolu?.iadeNo).toBe('IA00003')
    for (const i of [yok, tanimsiz, bos, bosluk]) expect(i?.iadeNo).toBeNull()
    expect(iadeleriCoz([IADE('6')])?.[0]?.iadeNo).toBeNull()
  })

  it('iade numarası metin değilse bütün sonuç null', () => {
    expect(iadeleriCoz([IADE('1', { iade_no: 3 })])).toBeNull()
  })

  it('tutar sayı değilse ya da not metin değilse bütün sonuç null', () => {
    expect(iadeleriCoz([IADE('1', { refund_amount: '12' })])).toBeNull()
    expect(iadeleriCoz([IADE('1', { admin_notes: 5 })])).toBeNull()
  })

  it('toplamCoz: boş liste 0, ilk satırdan sayı, bozuk ya da satırdan küçük null', () => {
    expect(toplamCoz([])).toBe(0)
    expect(toplamCoz([IADE('1', { toplam: 250 })])).toBe(250)
    expect(toplamCoz([IADE('1', { toplam: '250' })])).toBeNull()
    expect(toplamCoz([IADE('1', { toplam: undefined })])).toBeNull()
    expect(toplamCoz([IADE('1', { toplam: 1 }), IADE('2', { toplam: 1 })])).toBeNull()
    expect(toplamCoz(null)).toBeNull()
  })

  it('bozuk satır bütün sonucu null yapar', () => {
    expect(iadeleriCoz([IADE('1'), IADE('2', { reason: 5 })])).toBeNull()
    expect(iadeleriCoz([IADE('1', { status: '' })])).toBeNull()
    expect(iadeleriCoz([IADE('1', { requested_at: null })])).toBeNull()
    expect(iadeleriCoz([IADE('1', { description: 3 })])).toBeNull()
    expect(iadeleriCoz(null)).toBeNull()
    expect(siparisleriCoz([SIP('1', { order_number: '' })])).toBeNull()
    expect(siparisleriCoz([SIP('1', { customer_email: 7 })])).toBeNull()
  })
})

describe('iadeleriOku', () => {
  it('yardımcı sipariş okuması kiracıyla süzülür (STS-124); iade RPC imzası kiracı parametresi almaz', async () => {
    const sorgular: URL[] = []
    const govdeler: unknown[] = []
    await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1')], venthub_orders: [SIP('1')] }, {}, false, sorgular, govdeler), KIRACI)
    const siparis = sorgular.filter((u) => u.pathname.endsWith('/venthub_orders'))
    expect(siparis.length).toBeGreaterThan(0)
    for (const u of siparis) expect(u.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(govdeler[0]).toEqual({ p_limit: IADE_SAYFA_SINIRI, p_offset: 0 })
  })

  it('kiracı yoksa (null) hiçbir sorgu (RPC dahil) atılmaz ve yetkisiz döner (STS-124)', async () => {
    const sorgular: URL[] = []
    expect(await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1')], venthub_orders: [SIP('1')] }, {}, false, sorgular), null)).toEqual({ durum: 'yetkisiz' })
    expect(sorgular).toEqual([])
  })

  it('tamam: tutar ve yönetici notu iadeye gelir', async () => {
    const s = await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1', { refund_amount: 99.9, admin_notes: 'iç not' })], venthub_orders: [SIP('1')] }), KIRACI)
    expect(s.durum === 'tamam' && s.iadeler[0]).toMatchObject({ tutar: 99.9, yoneticiNotu: 'iç not' })
  })

  it('tamam: sipariş no ve e-posta iadeye bağlanır', async () => {
    const s = await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1')], venthub_orders: [SIP('1')] }), KIRACI)
    expect(s.durum).toBe('tamam')
    if (s.durum !== 'tamam') return
    expect(s.kesildi).toBe(false)
    expect(s.iadeler[0]).toMatchObject({ siparisNo: 'W-1', eposta: 'a@example.com', siparisOkunamadi: false })
  })

  it('iade yok: tamam ve boş (okunamadıdan ayrı); sipariş sorgusu atılmaz', async () => {
    const secimler: Record<string, string[]> = {}
    expect(await iadeleriOku(istemci({ admin_iade_listesi: [] }, secimler), KIRACI)).toEqual({ durum: 'tamam', iadeler: [], kesildi: false })
    expect(secimler.venthub_orders).toBeUndefined()
  })

  it('toplam sınırda ya da altında: kesildi değil', async () => {
    const s = await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1', { toplam: IADE_SAYFA_SINIRI })], venthub_orders: [SIP('1')] }), KIRACI)
    expect(s.durum === 'tamam' && s.kesildi).toBe(false)
  })

  it('toplam yok ya da bozuk: okunamadı (yarım liste sayılmaz)', async () => {
    expect(await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1', { toplam: undefined })] }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('42501: yetkisiz; başka hata ya da bozuk satır: olculemedi', async () => {
    expect(await iadeleriOku(istemci({ admin_iade_listesi: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await iadeleriOku(istemci({ admin_iade_listesi: { kod: 'XX000' } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1', { status: 3 })] }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('sipariş okunamazsa iadeler yine gelir, yalnız sipariş bilgisi okunamadı olur', async () => {
    for (const siparis of [{ kod: '42501' }, { kod: 'XX000' }, [SIP('1', { id: '' })]] as Yanit[]) {
      const s = await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1')], venthub_orders: siparis }), KIRACI)
      expect(s.durum).toBe('tamam')
      if (s.durum === 'tamam') expect(s.iadeler[0]).toMatchObject({ siparisNo: null, eposta: null, siparisOkunamadi: true })
    }
  })

  it('siparişi görünmeyen iade: okunamadı değil, bilgi yok', async () => {
    const s = await iadeleriOku(istemci({ admin_iade_listesi: [IADE('1')], venthub_orders: [] }), KIRACI)
    expect(s.durum === 'tamam' && s.iadeler[0]).toMatchObject({ siparisNo: null, siparisOkunamadi: false })
  })

  it(`sınır: işlev ${IADE_SAYFA_SINIRI} satır döner, toplam ${IADE_SAYFA_SINIRI + 1} ise kesildi; sipariş kimlikleri 50'lik gruplanır`, async () => {
    const hepsi = Array.from({ length: IADE_SAYFA_SINIRI }, (_, i) => IADE(String(i), { toplam: IADE_SAYFA_SINIRI + 1 }))
    const sorgular: URL[] = []
    const s = await iadeleriOku(istemci({ admin_iade_listesi: hepsi }, {}, false, sorgular), KIRACI)
    expect(s.durum === 'tamam' && s.kesildi && s.iadeler.length).toBe(IADE_SAYFA_SINIRI)
    expect(sorgular.filter((u) => u.pathname.endsWith('venthub_orders'))).toHaveLength(4)
  })

  // postgrest-js ağ hatasında GET isteğini geri çekilerek yeniden dener (toplam ~7 sn); CI'ın 5 sn varsayılanı bunu kesiyordu.
  it('ağ hatası olculemedi olur', { timeout: 30_000 }, async () => {
    expect(await iadeleriOku(istemci({}, {}, true), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})
