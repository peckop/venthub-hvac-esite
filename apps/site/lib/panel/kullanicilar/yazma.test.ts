import { describe, expect, it } from 'vitest'

import { TOPLU_SINIR, kullaniciRolKaydet, kullaniciTopluRolKaydet } from './yazma'
import { type Eszamanlilik, type KayitliIstek, type YanitUretici, sahteIstemci } from './test-istemcisi'

/** Kullanıcılar yazma kapısı. Ağ yok. Rol yazma TEK yoldan (`rol-yazma.ts` → `set_user_admin_role`) geçer; burada yalnız ön kapı ve sıralama sınanır. */
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const BEN = '11111111-1111-4111-8111-111111111111'
const SAHIP = '22222222-2222-4222-8222-222222222222'
const A = '33333333-3333-4333-8333-333333333333'
const B = '44444444-4444-4444-8444-444444444444'
const C = '55555555-5555-4555-8555-555555555555'
const MUSTERI = '66666666-6666-4666-8666-666666666666'

const PROFILLER = [
  { id: BEN, role: 'super_admin' },
  { id: SAHIP, role: 'super_admin' },
  { id: A, role: 'sales' },
  { id: B, role: 'viewer' },
  { id: C, role: 'warehouse' },
  { id: MUSTERI, role: 'user' },
]
const temel = { oturumRolu: 'super_admin' as const, kiraciId: KIRACI, benimId: BEN }
const rpcler = (istekler: KayitliIstek[]) => istekler.filter((i) => i.yol === 'set_user_admin_role')

function kur(rpc: YanitUretici = true, istekler: KayitliIstek[] = [], olcer?: Eszamanlilik) {
  return { istemci: sahteIstemci({ user_profiles: PROFILLER, set_user_admin_role: rpc }, istekler, false, olcer), istekler }
}

describe('kullaniciRolKaydet: ön kapı (RPC ve okuma çağrılmaz)', () => {
  it.each([['admin'], ['moderator'], ['warehouse'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s ise yetkisiz', async (rol) => {
    const { istemci, istekler } = kur()
    expect(await kullaniciRolKaydet(istemci, { ...temel, oturumRolu: rol, hedefId: A, yeniRol: 'admin' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it('kiracı ya da kendi kimliği yoksa yetkisiz', async () => {
    const { istemci, istekler } = kur()
    expect(await kullaniciRolKaydet(istemci, { ...temel, kiraciId: null, hedefId: A, yeniRol: 'admin' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(await kullaniciRolKaydet(istemci, { ...temel, benimId: null, hedefId: A, yeniRol: 'admin' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it.each([['super_admin'], ['user'], ['root'], [null], [7]] as const)('atanamaz rol %s dogrulama', async (rol) => {
    const { istemci, istekler } = kur()
    expect(await kullaniciRolKaydet(istemci, { ...temel, hedefId: A, yeniRol: rol })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { rol: 'gecersiz' } } })
    expect(istekler).toHaveLength(0)
  })

  it('kendi satırı: RPC çağrılmaz', async () => {
    const { istemci, istekler } = kur()
    expect(await kullaniciRolKaydet(istemci, { ...temel, hedefId: BEN, yeniRol: 'admin' })).toEqual({ ok: false, hata: { kod: 'kendi-rol' } })
    expect(rpcler(istekler)).toHaveLength(0)
  })

  it('firma sahibi satırı: RPC çağrılmaz', async () => {
    const { istemci, istekler } = kur()
    expect(await kullaniciRolKaydet(istemci, { ...temel, hedefId: SAHIP, yeniRol: 'viewer' })).toEqual({ ok: false, hata: { kod: 'sahip' } })
    expect(rpcler(istekler)).toHaveLength(0)
  })

  it('müşteri (user) satırı ve profili olmayan hedef: yok, RPC çağrılmaz', async () => {
    const { istemci, istekler } = kur()
    expect(await kullaniciRolKaydet(istemci, { ...temel, hedefId: MUSTERI, yeniRol: 'sales' })).toEqual({ ok: false, hata: { kod: 'yok' } })
    expect(await kullaniciRolKaydet(istemci, { ...temel, hedefId: '77777777-7777-4777-8777-777777777777', yeniRol: 'sales' })).toEqual({ ok: false, hata: { kod: 'yok' } })
    expect(rpcler(istekler)).toHaveLength(0)
  })

  it('geçersiz hedef kimliği dogrulama (okuma ve RPC yok)', async () => {
    const { istemci, istekler } = kur()
    expect(await kullaniciRolKaydet(istemci, { ...temel, hedefId: 'abc', yeniRol: 'sales' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { uye: 'gecersiz' } } })
    expect(istekler).toHaveLength(0)
  })

  it('profil okunamazsa olculemedi yerine kayit-yapilamadi; RPC çağrılmaz', async () => {
    const istemci = sahteIstemci({ user_profiles: { kod: 'XX000' } })
    expect(await kullaniciRolKaydet(istemci, { ...temel, hedefId: A, yeniRol: 'admin' })).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
  })
})

describe('kullaniciRolKaydet: geçerli yazma', () => {
  it('tek RPC: yalnız kullanıcı kimliği ve rol gider; profil sorgusu tenant_id süzgeçli', async () => {
    const { istemci, istekler } = kur()
    expect(await kullaniciRolKaydet(istemci, { ...temel, hedefId: A, yeniRol: 'admin' })).toEqual({ ok: true })
    expect(rpcler(istekler).map((i) => i.govde)).toEqual([{ user_id: A, new_role: 'admin' }])
    expect(istekler.find((i) => i.yol === 'user_profiles')?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
  })

  it('veritabanı reddi hata koduna çevrilir (ham ileti sızmaz)', async () => {
    const { istemci } = kur({ kod: 'P0001', ileti: 'not authorized' })
    const sonuc = await kullaniciRolKaydet(istemci, { ...temel, hedefId: A, yeniRol: 'admin' })
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(JSON.stringify(sonuc)).not.toContain('not authorized')
  })
})

describe('kullaniciTopluRolKaydet', () => {
  it('yetkisiz rol: hiçbir şey çağrılmaz', async () => {
    const { istemci, istekler } = kur()
    expect(await kullaniciTopluRolKaydet(istemci, { ...temel, oturumRolu: 'admin', hedefIdler: [A], yeniRol: 'sales' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(istekler).toHaveLength(0)
  })

  it('SIRALI yazar: her RPC bir öncekinin bitişinden sonra başlar ve ilk hatada DURMAZ', async () => {
    const olcer: Eszamanlilik = { acik: 0, enFazla: 0 }
    const sira: string[] = []
    const rpc: YanitUretici = (govde, n) => {
      const g = govde as { user_id: string }
      sira.push(g.user_id)
      return n === 0 ? { kod: 'P0001', ileti: 'son super_admin dusurulemez' } : true
    }
    const { istemci } = kur(rpc, [], olcer)
    const sonuc = await kullaniciTopluRolKaydet(istemci, { ...temel, hedefIdler: [A, B, C], yeniRol: 'admin' })
    expect(sira).toEqual([A, B, C])
    expect(olcer.enFazla).toBe(1)
    expect(sonuc).toEqual({ ok: true, basarili: 2, basarisiz: 1, hatalar: [{ id: A, kod: 'son-sahip' }] })
  })

  it('engelli hedefler (kendi, sahip, müşteri, bilinmeyen) RPC çağrılmadan başarısız sayılır; geçerliler yazılır', async () => {
    const { istemci, istekler } = kur()
    const sonuc = await kullaniciTopluRolKaydet(istemci, { ...temel, hedefIdler: [BEN, SAHIP, MUSTERI, A], yeniRol: 'viewer' })
    expect(rpcler(istekler).map((i) => (i.govde as { user_id: string }).user_id)).toEqual([A])
    expect(sonuc).toEqual({
      ok: true,
      basarili: 1,
      basarisiz: 3,
      hatalar: [
        { id: BEN, kod: 'kendi-rol' },
        { id: SAHIP, kod: 'sahip' },
        { id: MUSTERI, kod: 'yok' },
      ],
    })
  })

  it('aynı kimlik iki kez yazılmaz', async () => {
    const { istemci, istekler } = kur()
    const sonuc = await kullaniciTopluRolKaydet(istemci, { ...temel, hedefIdler: [A, A.toUpperCase(), A], yeniRol: 'viewer' })
    expect(rpcler(istekler)).toHaveLength(1)
    expect(sonuc).toMatchObject({ ok: true, basarili: 1, basarisiz: 0 })
  })

  it('boş ya da sınırı aşan liste ve bozuk kimlik dogrulama; hiçbir çağrı yok', async () => {
    const { istemci, istekler } = kur()
    const dogrulama = { ok: false, hata: { kod: 'dogrulama', alanlar: { uye: 'gecersiz' } } }
    expect(await kullaniciTopluRolKaydet(istemci, { ...temel, hedefIdler: [], yeniRol: 'viewer' })).toEqual(dogrulama)
    expect(await kullaniciTopluRolKaydet(istemci, { ...temel, hedefIdler: 'x', yeniRol: 'viewer' })).toEqual(dogrulama)
    expect(await kullaniciTopluRolKaydet(istemci, { ...temel, hedefIdler: [A, 5], yeniRol: 'viewer' })).toEqual(dogrulama)
    const cok = Array.from({ length: TOPLU_SINIR + 1 }, (_, i) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`)
    expect(await kullaniciTopluRolKaydet(istemci, { ...temel, hedefIdler: cok, yeniRol: 'viewer' })).toEqual(dogrulama)
    expect(await kullaniciTopluRolKaydet(istemci, { ...temel, hedefIdler: [A], yeniRol: 'super_admin' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { rol: 'gecersiz' } } })
    expect(istekler).toHaveLength(0)
  })

  it('profiller okunamazsa hiçbiri yazılmaz', async () => {
    const istekler: KayitliIstek[] = []
    const istemci = sahteIstemci({ user_profiles: { kod: 'XX000' }, set_user_admin_role: true }, istekler)
    expect(await kullaniciTopluRolKaydet(istemci, { ...temel, hedefIdler: [A], yeniRol: 'viewer' })).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(rpcler(istekler)).toHaveLength(0)
  })
})
