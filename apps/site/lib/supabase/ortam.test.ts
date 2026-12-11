import { describe, expect, it } from 'vitest'
import { ortamiOku } from './ortam'

/**
 * Ortam doğrulaması (ALT-261 Dalga 0 parça G). Sahte JWT'ler testte üretilir (gerçek anahtar yok);
 * imza kısmı anlamsızdır, yalnız yük kısmındaki `role` okunur.
 */
const URL_GECERLI = 'https://proje.supabase.co'

function sahteJwt(yuk: object): string {
  const b64 = (n: object) => Buffer.from(JSON.stringify(n)).toString('base64url')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(yuk)}.imza`
}

describe('ortamiOku', () => {
  it('geçerli url ve halka açık (anon rolü) anahtar → kırpılmış değerler', () => {
    const anon = sahteJwt({ role: 'anon' })
    expect(ortamiOku({ url: ` ${URL_GECERLI} `, anahtar: ` ${anon} ` })).toEqual({ url: URL_GECERLI, anahtar: anon })
  })

  it('yeni biçim halka açık anahtar (sb_publishable_) geçer; yerel http adresi geçer', () => {
    expect(ortamiOku({ url: 'http://127.0.0.1:54321', anahtar: 'sb_publishable_abc' }).anahtar).toBe('sb_publishable_abc')
  })

  it.each([
    ['url undefined', { url: undefined, anahtar: 'k' }, 'NEXT_PUBLIC_SUPABASE_URL'],
    ['url boş', { url: '', anahtar: 'k' }, 'NEXT_PUBLIC_SUPABASE_URL'],
    ['url yalnız boşluk', { url: '   ', anahtar: 'k' }, 'NEXT_PUBLIC_SUPABASE_URL'],
    ['anahtar undefined', { url: URL_GECERLI, anahtar: undefined }, 'NEXT_PUBLIC_SUPABASE_ANON_KEY'],
    ['anahtar boş', { url: URL_GECERLI, anahtar: '' }, 'NEXT_PUBLIC_SUPABASE_ANON_KEY'],
    ['ikisi de yok: önce url bildirilir', { url: undefined, anahtar: undefined }, 'NEXT_PUBLIC_SUPABASE_URL'],
  ])('eksik değişken açık hata verir (%s)', (_ad, ham, degiskenAdi) => {
    expect(() => ortamiOku(ham)).toThrow(`Supabase ortam değişkeni eksik: ${degiskenAdi}`)
  })

  it.each(['placeholder', 'proje.supabase.co', 'ftp://proje.supabase.co', 'javascript:alert(1)'])(
    'geçersiz adres reddedilir: %s',
    (url) => {
      expect(() => ortamiOku({ url, anahtar: 'sb_publishable_abc' })).toThrow(/geçersiz/)
    },
  )

  it('service_role JWT reddedilir ve değer hata iletisine yazılmaz', () => {
    const gizli = sahteJwt({ role: 'service_role' })
    expect(() => ortamiOku({ url: URL_GECERLI, anahtar: gizli })).toThrow(/gizli \(sunucu\) anahtar/)
    try {
      ortamiOku({ url: URL_GECERLI, anahtar: gizli })
    } catch (hata) {
      expect(String((hata as Error).message)).not.toContain(gizli)
    }
  })

  it('yeni biçim gizli anahtar (sb_secret_) reddedilir', () => {
    expect(() => ortamiOku({ url: URL_GECERLI, anahtar: 'sb_secret_abc' })).toThrow(/gizli \(sunucu\) anahtar/)
  })

  it('çözülemeyen / JWT olmayan anahtar sessizce geçmez ya da patlamaz: yükü bozuk JWT halka açık sayılır', () => {
    expect(ortamiOku({ url: URL_GECERLI, anahtar: 'a.b.c' }).anahtar).toBe('a.b.c')
  })
})
