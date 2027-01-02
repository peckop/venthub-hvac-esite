import { describe, expect, it, vi } from 'vitest'

import { ROLLER } from '@/lib/yetki/roller'

import { rolHatasiniEsle, rolKaydet } from './rol-yazma'

/** Rol yazma çekirdeği. Ağ ve canlı veritabanı yok: istemci sahte (yalnız `rpc`). Veritabanı iletileri migration 20261104100000 / 20261104110000 metinleridir. */
const HEDEF = '33333333-3333-4333-8333-333333333333'
type RpcYaniti = { data: unknown; error: { code?: string | null; message?: string | null } | null }

function kur(yanit: RpcYaniti | Error) {
  const rpc = vi.fn(async (ad: 'set_user_admin_role', arg: { user_id: string; new_role: string }): Promise<RpcYaniti> => {
    void ad
    void arg
    if (yanit instanceof Error) throw yanit
    return yanit
  })
  return { rpc, istemci: { rpc } }
}
const hata = (code: string | null, message: string | null): RpcYaniti => ({ data: null, error: { code, message } })

describe('rolKaydet: yetki ön denetimi (RPC çağrılmaz)', () => {
  it.each([['admin'], ['moderator'], ['warehouse'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s ise yetkisiz ve RPC çağrı sayısı 0', async (rol) => {
    const { rpc, istemci } = kur({ data: true, error: null })
    const sonuc = await rolKaydet(istemci, { oturumRolu: rol, hedefId: HEDEF, yeniRol: 'admin' })
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('yalnız super_admin geçer ve bilinen bütün roller yazılabilir', async () => {
    for (const rol of ROLLER) {
      const { rpc, istemci } = kur({ data: true, error: null })
      expect(await rolKaydet(istemci, { oturumRolu: 'super_admin', hedefId: HEDEF, yeniRol: rol })).toEqual({ ok: true })
      expect(rpc).toHaveBeenCalledTimes(1)
    }
  })
})

describe('rolKaydet: girdi doğrulaması (RPC çağrılmaz)', () => {
  it.each([[''], ['abc'], ['33333333-3333-4333-8333-33333333333'], ['33333333-3333-4333-8333-3333333333333'], ["33333333-3333-4333-8333-333333333333'; drop"], [null], [7], [undefined]])('geçersiz hedef kimliği %s', async (hedef) => {
    const { rpc, istemci } = kur({ data: true, error: null })
    const sonuc = await rolKaydet(istemci, { oturumRolu: 'super_admin', hedefId: hedef, yeniRol: 'admin' })
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { uye: 'gecersiz' } } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([[''], ['root'], ['SUPER_ADMIN'], ['admin '], [null], [1], [undefined]])('geçersiz rol %s', async (rol) => {
    const { rpc, istemci } = kur({ data: true, error: null })
    const sonuc = await rolKaydet(istemci, { oturumRolu: 'super_admin', hedefId: HEDEF, yeniRol: rol })
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { rol: 'gecersiz' } } })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('rolKaydet: RPC çağrısı ve sonuç', () => {
  it('çağrı adı ve bağımsız değişkenleri sabit; yalnız kullanıcı kimliği ve rol gider', async () => {
    const { rpc, istemci } = kur({ data: true, error: null })
    await rolKaydet(istemci, { oturumRolu: 'super_admin', hedefId: HEDEF.toUpperCase(), yeniRol: 'sales' })
    expect(rpc).toHaveBeenCalledWith('set_user_admin_role', { user_id: HEDEF.toUpperCase(), new_role: 'sales' })
  })

  it('false ya da boş dönüş "kayit-yapilamadi" (sahte başarı yok)', async () => {
    for (const data of [false, null, undefined, 'true', 1]) {
      const { istemci } = kur({ data, error: null })
      expect(await rolKaydet(istemci, { oturumRolu: 'super_admin', hedefId: HEDEF, yeniRol: 'admin' })).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    }
  })

  it('istemci fırlatırsa ağ hatası; ham mesaj sonuçta yok', async () => {
    const { istemci } = kur(new Error('fetch failed: https://gizli.example/rest/v1/rpc'))
    const sonuc = await rolKaydet(istemci, { oturumRolu: 'super_admin', hedefId: HEDEF, yeniRol: 'admin' })
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'ag' } })
    expect(JSON.stringify(sonuc)).not.toContain('gizli')
  })
})

describe('rolHatasiniEsle: eşleme tablosu', () => {
  const TABLO: ReadonlyArray<readonly [string, string | null, string | null, object]> = [
    ['son super_admin düşürülemez (tetik)', 'P0001', 'son super_admin dusurulemez (en az bir super_admin kalmali)', { kod: 'son-sahip' }],
    ['kendi rolünü değiştirme (tetik)', 'P0001', 'not authorized to change own role', { kod: 'kendi-rol' }],
    ['çağıran yetkisiz / hedef yok / kiracı dışı (işlev)', 'P0001', 'not authorized', { kod: 'yetkisiz' }],
    ['super_admin satırını yalnız super_admin değiştirir (tetik)', 'P0001', 'only super_admin can change a super_admin role', { kod: 'yetkisiz' }],
    ['super_admin atamasını yalnız super_admin yapar (tetik)', 'P0001', 'only super_admin can grant super_admin', { kod: 'yetkisiz' }],
    ['geçersiz rol (işlev)', 'P0001', 'Invalid role: root', { kod: 'dogrulama', alanlar: { rol: 'gecersiz' } }],
    ['geçersiz rol (tetik)', 'P0001', 'invalid role root', { kod: 'dogrulama', alanlar: { rol: 'gecersiz' } }],
    ['tanınmayan P0001', 'P0001', 'beklenmeyen bir ileti', { kod: 'kayit-yapilamadi' }],
    ['iletisiz P0001', 'P0001', null, { kod: 'kayit-yapilamadi' }],
    ['42501 kodu', '42501', 'permission denied for function', { kod: 'yetkisiz' }],
    ['ağ (kodsuz)', null, 'Failed to fetch', { kod: 'ag' }],
    ['zaman aşımı', '57014', 'canceling statement', { kod: 'ag' }],
    ['bilinmeyen kod', 'XX000', 'internal', { kod: 'kayit-yapilamadi' }],
  ]
  it.each(TABLO)('%s', (_ad, code, message, beklenen) => {
    expect(rolHatasiniEsle({ code, message })).toEqual(beklenen)
  })

  it('hata nesnesi yoksa ağ hatası', () => {
    expect(rolHatasiniEsle(null)).toEqual({ kod: 'ag' })
  })

  it('kodsuz hatada ileti metni "not authorized" olsa bile yetkisiz sayılmaz (ileti yalnız P0001 için okunur)', () => {
    expect(rolHatasiniEsle({ code: null, message: 'not authorized' })).toEqual({ kod: 'ag' })
  })

  it('sonuçta ham ileti, SQL ya da kimlik YOK (sızıntı kuralı)', async () => {
    const ileti = 'son super_admin dusurulemez (en az bir super_admin kalmali) 33333333-3333-4333-8333-333333333333 SELECT * FROM user_profiles'
    const { istemci } = kur(hata('P0001', ileti))
    const sonuc = await rolKaydet(istemci, { oturumRolu: 'super_admin', hedefId: HEDEF, yeniRol: 'user' })
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'son-sahip' } })
    const metin = JSON.stringify(sonuc)
    for (const parca of ['super_admin', 'SELECT', 'user_profiles', '3333', 'dusurulemez']) expect(metin).not.toContain(parca)
  })
})
