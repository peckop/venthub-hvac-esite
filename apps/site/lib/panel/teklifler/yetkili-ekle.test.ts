import { createClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it } from 'vitest'

import { yetkiliEkle } from './yetkili-ekle'

const KIRACI = '11111111-1111-4111-8111-111111111111'
const CARI = '22222222-2222-4222-8222-222222222222'
const YETKILI = '33333333-3333-4333-8333-333333333333'

type Yanit = { status: number; govde: unknown } | Error
interface Plan {
  cari?: Yanit
  ekle?: Yanit
}

const json = (y: { status: number; govde: unknown }): Response => new Response(JSON.stringify(y.govde), { status: y.status, headers: { 'Content-Type': 'application/json' } })

/**
 * Gerçek `SupabaseClient` + sahte `fetch`: servis gerçek istemci zinciriyle çalışır (tip dökümü yok), ağ yerine kayıtlı yanıt döner; giden istekler kaydedilir.
 * Cari okuması `GET /rest/v1/cari`, ekleme `POST /rest/v1/cari_yetkili`.
 */
function sahte(plan: Plan) {
  const istekler: { yontem: string; adres: URL; govde: unknown }[] = []
  const fetchSahte: typeof fetch = async (girdi, secenek) => {
    const adres = new URL(typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url)
    const yontem = (secenek?.method ?? 'GET').toUpperCase()
    const govde: unknown = typeof secenek?.body === 'string' ? JSON.parse(secenek.body) : null
    istekler.push({ yontem, adres, govde })
    const y: Yanit = adres.pathname.endsWith('/cari') ? (plan.cari ?? { status: 200, govde: [{ id: CARI }] }) : (plan.ekle ?? { status: 201, govde: { id: YETKILI, ad: 'Ayşe', unvan: null, birincil: false } })
    if (y instanceof Error) throw y
    return json(y)
  }
  const istemci = createClient<Database>('http://127.0.0.1:54321', 'anon-anahtar', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: fetchSahte } })
  return { istemci, istekler }
}
const yok = { status: 200, govde: [] }

describe('yetkiliEkle', () => {
  it('yalnız izinli kolonları yazar; tenant_id belirteçten, birincil her zaman false; sahte kolonlar gitmez', async () => {
    const { istemci, istekler } = sahte({})
    const s = await yetkiliEkle(istemci, KIRACI, CARI, { ad: ' Ayşe ', tel: '0532 000 00 00', birincil: true, tenant_id: 'baska', id: 'x', pasif: true })
    expect(s).toEqual({ ok: true, yetkili: { id: YETKILI, ad: 'Ayşe', unvan: '', birincil: false } })
    const ekleme = istekler.find((i) => i.yontem === 'POST')
    expect(ekleme?.govde).toEqual({ tenant_id: KIRACI, cari_id: CARI, ad: 'Ayşe', tel: '0532 000 00 00', birincil: false })
  })

  it('cari bu kiracıda aranır (tenant_id ve id süzgeci); bulunamazsa ekleme hiç denenmez', async () => {
    const { istemci, istekler } = sahte({ cari: yok })
    expect(await yetkiliEkle(istemci, KIRACI, CARI, { ad: 'A' })).toEqual({ ok: false, kod: 'dogrulama' })
    const okuma = istekler[0]
    expect(okuma?.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(okuma?.adres.searchParams.get('id')).toBe(`eq.${CARI}`)
    expect(istekler.some((i) => i.yontem === 'POST')).toBe(false)
  })

  it('geçersiz girdi, geçersiz cari kimliği ve kiracısız oturum ağa çıkmaz', async () => {
    const { istemci, istekler } = sahte({})
    expect(await yetkiliEkle(istemci, KIRACI, CARI, {})).toEqual({ ok: false, kod: 'dogrulama' })
    expect(await yetkiliEkle(istemci, KIRACI, CARI, { unvan: 'Müdür' })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(await yetkiliEkle(istemci, KIRACI, CARI, { tel: '123' })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(await yetkiliEkle(istemci, KIRACI, CARI, { eposta: 'bozuk' })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(await yetkiliEkle(istemci, KIRACI, 'x', { ad: 'A' })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(await yetkiliEkle(istemci, null, CARI, { ad: 'A' })).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('hata kodları sabit koda çevrilir (42501 yetkisiz, 23514 dogrulama, diğer kayit-yapilamadi); ham ileti sızmaz', async () => {
    const hata = (code: string) => ({ status: 403, govde: { code, message: 'gizli ayrıntı', details: null, hint: null } })
    expect(await yetkiliEkle(sahte({ ekle: hata('42501') }).istemci, KIRACI, CARI, { ad: 'A' })).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await yetkiliEkle(sahte({ ekle: hata('23514') }).istemci, KIRACI, CARI, { ad: 'A' })).toEqual({ ok: false, kod: 'dogrulama' })
    expect(await yetkiliEkle(sahte({ ekle: hata('XX000') }).istemci, KIRACI, CARI, { ad: 'A' })).toEqual({ ok: false, kod: 'kayit-yapilamadi' })
    expect(await yetkiliEkle(sahte({ cari: hata('42501') }).istemci, KIRACI, CARI, { ad: 'A' })).toEqual({ ok: false, kod: 'yetkisiz' })
  })

  it('telefondaki U+00A0 ve benzeri boşluklar normal boşluğa çevrilir; sunucuya yalnız ASCII boşluklu telefon gider', async () => {
    const { istemci, istekler } = sahte({})
    await yetkiliEkle(istemci, KIRACI, CARI, { ad: 'A', tel: '0532\u00a0000\u2009 00\u202f00' })
    expect(istekler.find((i) => i.yontem === 'POST')?.govde).toMatchObject({ tel: '0532 000  00 00' })
  })

  it('ağ kopması "ag" döner', async () => {
    expect(await yetkiliEkle(sahte({ ekle: new TypeError('fetch failed') }).istemci, KIRACI, CARI, { ad: 'A' })).toEqual({ ok: false, kod: 'ag' })
  })

  it('biçimsiz başarı yanıtı "kaydedilemedi" demez: doğrulanamadı (ag)', async () => {
    expect(await yetkiliEkle(sahte({ ekle: { status: 201, govde: { id: 'x', ad: 'A' } } }).istemci, KIRACI, CARI, { ad: 'A' })).toEqual({ ok: false, kod: 'ag' })
  })

  it('yalnız telefonla açılan yetkili adı yerine telefonla görünür', async () => {
    const { istemci } = sahte({ ekle: { status: 201, govde: { id: YETKILI, ad: null, unvan: null, birincil: false } } })
    expect(await yetkiliEkle(istemci, KIRACI, CARI, { tel: '0532 000 00 00' })).toEqual({ ok: true, yetkili: { id: YETKILI, ad: '0532 000 00 00', unvan: '', birincil: false } })
  })
})
