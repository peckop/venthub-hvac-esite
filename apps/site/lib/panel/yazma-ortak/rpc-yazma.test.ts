import { describe, expect, it } from 'vitest'

import { damgaMi, guncellemeOku, kayitGirdisi, rpcYazOrtak, uuidMi, yazabilirMi, yazmaIstemcisiMi } from './rpc-yazma'
import { sahteYazmaIstemcisi } from './test-istemcisi'

const ID = '33333333-3333-4333-8333-333333333333'
const DAMGA = '2026-12-25T10:00:00.123456+00:00'

describe('yazabilirMi', () => {
  it.each([['admin', true], ['super_admin', true], ['moderator', false], ['sales', false], ['viewer', false], ['user', false], [null, false]] as const)('%s → %s', (rol, beklenen) => {
    expect(yazabilirMi(rol)).toBe(beklenen)
  })
})

describe('yazmaIstemcisiMi', () => {
  it('rpc yöntemi olan nesne geçer; diğerleri geçmez', () => {
    expect(yazmaIstemcisiMi({ rpc: () => null })).toBe(true)
    for (const x of [null, undefined, 3, 'x', {}, { rpc: 1 }]) expect(yazmaIstemcisiMi(x)).toBe(false)
  })
})

describe('girdi yardımcıları', () => {
  it('uuid ve damga biçimi', () => {
    expect(uuidMi(ID)).toBe(true)
    expect(uuidMi(`${ID}x`)).toBe(false)
    expect(damgaMi(DAMGA)).toBe(true)
    expect(damgaMi('2026-12-25 10:00:00+00')).toBe(true)
    for (const x of ['', 'dün', '2026-12-25', null, 5, `${DAMGA}${'0'.repeat(40)}`]) expect(damgaMi(x)).toBe(false)
  })

  it('kayitGirdisi: neden zorunlu ve temizlenir; kimlik ve damga biçimsizse kod hatası', () => {
    expect(kayitGirdisi({ id: ID, neden: '  iptal   edildi \n', beklenen: DAMGA })).toEqual({ ok: true, id: ID, neden: 'iptal edildi', beklenen: DAMGA })
    expect(kayitGirdisi({ id: ID, neden: '   ', beklenen: DAMGA })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { neden: 'zorunlu' } } })
    expect(kayitGirdisi({ id: ID, neden: 'ab', beklenen: DAMGA })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { neden: 'gecersiz' } } })
    expect(kayitGirdisi({ id: ID, neden: 5, beklenen: DAMGA })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { neden: 'gecersiz' } } })
    expect(kayitGirdisi({ id: 'x', neden: 'yeterli neden', beklenen: DAMGA })).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(kayitGirdisi({ id: ID, neden: 'yeterli neden', beklenen: 'dün' })).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
  })

  it('guncellemeOku: yalnız biçimli updated_at', () => {
    expect(guncellemeOku({ id: 'x', updated_at: DAMGA })).toBe(DAMGA)
    for (const x of [null, [], 'x', {}, { updated_at: 'dün' }, { updated_at: 5 }]) expect(guncellemeOku(x)).toBeNull()
  })
})

describe('rpcYazOrtak', () => {
  it('başarı: yeni updated_at ham metni döner; çağrı adı ve bağımsız değişkenler aynen gider', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi({ data: { updated_at: DAMGA }, error: null })
    expect(await rpcYazOrtak(istemci, 'iade_gecis', { p_id: ID })).toEqual({ ok: true, guncelleme: DAMGA })
    expect(cagrilar).toEqual([{ ad: 'iade_gecis', bagimsiz: { p_id: ID } }])
  })

  it.each([
    ['42501', 'yetkisiz'],
    ['P0002', 'yok'],
    ['P0409', 'eski'],
    ['VH409', 'eski'],
    ['P0422', 'gecis'],
    ['23514', 'dogrulama'],
    ['22023', 'kayit-yapilamadi'],
    ['XX000', 'kayit-yapilamadi'],
    ['', 'ag'],
    ['57014', 'ag'],
  ])('RPC hata kodu %s → %s', async (code, kod) => {
    const { istemci } = sahteYazmaIstemcisi({ data: null, error: { code, message: 'GIZLI ayrinti satir 12' } })
    const sonuc = await rpcYazOrtak(istemci, 'iade_gecis', {})
    expect(sonuc.ok).toBe(false)
    expect(sonuc.ok === false && sonuc.hata.kod).toBe(kod)
    expect(JSON.stringify(sonuc)).not.toContain('GIZLI')
  })

  it('ağ: istemci fırlatırsa ya da dönüş biçimsizse ag; ham mesaj sonuçta yok', async () => {
    const f = sahteYazmaIstemcisi(new Error('fetch failed https://gizli.example'))
    const s1 = await rpcYazOrtak(f.istemci, 'iade_gecis', {})
    expect(s1).toEqual({ ok: false, hata: { kod: 'ag' } })
    expect(JSON.stringify(s1)).not.toContain('gizli')
    const bicimsiz = sahteYazmaIstemcisi({ data: { updated_at: 'dün' }, error: null })
    expect(await rpcYazOrtak(bicimsiz.istemci, 'iade_gecis', {})).toEqual({ ok: false, hata: { kod: 'ag' } })
  })
})
