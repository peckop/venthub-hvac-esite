import { describe, expect, it } from 'vitest'

import { adresiOku } from '@/lib/panel/liste/adres'

import { seriAdresiniTemizle, seriModelleriSorgusu, seriSorgusu, seriSuzgecVar, seviyeGecisi, seviyeOku, siteKipiMi, urunSorgusuUret } from './seri-esleme'

/** URN-380: Seri seviyesinin adres kuralları (saf). */
const coz = (sorgu: string): Record<string, string> => Object.fromEntries(new URLSearchParams(sorgu))

describe('urunSorgusuUret', () => {
  it('lk-*, seviye (seri|model) ve gelis (yalnız seri) geçer; başka parametre ve bilinmeyen değer geçmez', () => {
    const q = urunSorgusuUret({ 'lk-q': 'lineo', seviye: 'seri', gelis: 'seri', foo: 'bar', 'lk-s-durum': ['taslak', 'arsiv'] })
    expect(coz(q)).toEqual({ 'lk-q': 'lineo', seviye: 'seri', gelis: 'seri', 'lk-s-durum': 'taslak' })
    expect(coz(urunSorgusuUret({ seviye: 'xyz', gelis: 'baska' }))).toEqual({})
    expect(urunSorgusuUret(undefined)).toBe('')
  })
})

describe('site kipi (URN-384)', () => {
  it('urunSorgusuUret yalnız kip=site\'ı geçirir; siteKipiMi yalnız o değeri tanır', () => {
    expect(coz(urunSorgusuUret({ kip: 'site', 'lk-q': 'a' }))).toEqual({ kip: 'site', 'lk-q': 'a' })
    for (const d of ['seri', 'model', 'SITE', '', 'site2']) expect(coz(urunSorgusuUret({ kip: d })), d).toEqual({})
    expect(siteKipiMi('kip=site&seviye=seri')).toBe(true)
    expect(siteKipiMi('?kip=site')).toBe(true)
    expect(siteKipiMi('seviye=seri')).toBe(false)
    expect(siteKipiMi('kip=model')).toBe(false)
  })

  it('seviyeGecisi kip=site\'ı iki yönde de taşır; kip yoksa eklemez', () => {
    expect(coz(seviyeGecisi('kip=site&lk-q=a&lk-p=3', 'seri'))).toEqual({ kip: 'site', seviye: 'seri', 'lk-q': 'a' })
    expect(seviyeGecisi('kip=site&seviye=seri', 'model')).toBe('kip=site')
    expect(seviyeGecisi('seviye=seri&lk-q=a', 'model')).toBe('lk-q=a')
  })

  it('seriModelleriSorgusu: site kipinde kip=site eklenir, varsayılanda eklenmez; seriAdresiniTemizle kip\'i silmez', () => {
    expect(coz(seriModelleriSorgusu('S1', true))).toEqual({ kip: 'site', seviye: 'model', 'lk-s-seri': 'S1', 'lk-o': 'ad:artan', gelis: 'seri' })
    expect(coz(seriModelleriSorgusu('S1'))).not.toHaveProperty('kip')
    expect(seriAdresiniTemizle('kip=site&seviye=seri&lk-q=a')).toBeNull()
    expect(seriAdresiniTemizle('kip=site&seviye=seri&gelis=seri')).toBe('kip=site&seviye=seri')
  })
})

describe('seviyeOku', () => {
  it('yalnız seviye=seri Seri; her şey Model', () => {
    expect(seviyeOku('seviye=seri')).toBe('seri')
    expect(seviyeOku('?seviye=seri&lk-q=a')).toBe('seri')
    expect(seviyeOku('seviye=model')).toBe('model')
    expect(seviyeOku('seviye=SERI')).toBe('model')
    expect(seviyeOku('')).toBe('model')
  })
})

describe('seriAdresiniTemizle', () => {
  it('model seviyesinde ve temiz seri adresinde null', () => {
    expect(seriAdresiniTemizle('lk-s-durum=fotosuz&gelis=seri')).toBeNull()
    expect(seriAdresiniTemizle('seviye=seri')).toBeNull()
    expect(seriAdresiniTemizle('seviye=seri&lk-q=lineo&lk-s-durum=taslak&lk-o=ad%3Aazalan&lk-p=3')).toBeNull()
  })

  it('gelis, lk-s-seri, geçersiz durum (fotosuz dâhil), ad dışı sıralama, lk-g ve lk-z* silinir; lk-q ve geçerli durum kalır', () => {
    const t = seriAdresiniTemizle('seviye=seri&lk-s-seri=X&gelis=seri&lk-s-durum=fotosuz&lk-q=lineo&lk-o=stok%3Aartan&lk-g=tur&lk-z=1&lk-zs=a&lk-zo=b')
    expect(t).not.toBeNull()
    expect(coz(t ?? '')).toEqual({ seviye: 'seri', 'lk-q': 'lineo' })
    const gecerli = seriAdresiniTemizle('seviye=seri&lk-s-seri=X&lk-s-durum=arsiv&lk-o=ad%3Aartan&gelis=seri')
    expect(coz(gecerli ?? '')).toEqual({ seviye: 'seri', 'lk-s-durum': 'arsiv', 'lk-o': 'ad:artan' })
  })

  it('boş değer ve geçersiz sayfa silinir; yabancı parametre dokunulmaz', () => {
    expect(coz(seriAdresiniTemizle('seviye=seri&lk-q=&lk-p=0&utm=x') ?? '')).toEqual({ seviye: 'seri', utm: 'x' })
    expect(coz(seriAdresiniTemizle('seviye=seri&lk-p=abc') ?? '')).toEqual({ seviye: 'seri' })
    expect(coz(seriAdresiniTemizle('seviye=seri&lk-p=100001') ?? '')).toEqual({ seviye: 'seri' })
    expect(seriAdresiniTemizle('seviye=seri&utm=x')).toBeNull()
  })

  it('idempotent: temiz sorgu bir daha temizlenmez (yönlendirme döngüsü yok)', () => {
    const t = seriAdresiniTemizle('seviye=seri&lk-s-seri=X&gelis=seri&lk-s-durum=zzz&lk-o=x:y&lk-g=a')
    expect(t).not.toBeNull()
    expect(seriAdresiniTemizle(t ?? '')).toBeNull()
  })
})

describe('seviyeGecisi', () => {
  it('Model → Seri: lk-q ve geçerli durum taşınır; lk-s-seri, fotosuz, gelis, sıralama ve sayfa düşer', () => {
    expect(coz(seviyeGecisi('lk-q=lineo&lk-s-durum=taslak&lk-s-seri=X&lk-o=ad%3Aazalan&lk-p=4&gelis=seri', 'seri'))).toEqual({ seviye: 'seri', 'lk-q': 'lineo', 'lk-s-durum': 'taslak' })
    expect(coz(seviyeGecisi('lk-s-durum=fotosuz&lk-p=2', 'seri'))).toEqual({ seviye: 'seri' })
  })

  it('Seri → Model: seviye yazılmaz; lk-q ve durum taşınır, sıralama ve sayfa sıfırlanır', () => {
    expect(coz(seviyeGecisi('seviye=seri&lk-q=lineo&lk-s-durum=arsiv&lk-o=ad%3Aazalan&lk-p=3', 'model'))).toEqual({ 'lk-q': 'lineo', 'lk-s-durum': 'arsiv' })
    expect(seviyeGecisi('seviye=seri', 'model')).toBe('')
  })

  it('model → model: fotosuz korunur (model süzgecidir); seri → model → seri turunda süzgeç ve sıralama kalmaz', () => {
    expect(coz(seviyeGecisi('lk-s-durum=fotosuz&lk-s-seri=X', 'model'))).toEqual({ 'lk-s-durum': 'fotosuz' })
    const modele = seviyeGecisi('seviye=seri&lk-q=a&lk-s-durum=taslak&lk-o=ad%3Aazalan&lk-p=2', 'model')
    const serie = seviyeGecisi(modele, 'seri')
    expect(coz(serie)).toEqual({ seviye: 'seri', 'lk-q': 'a', 'lk-s-durum': 'taslak' })
    expect(seriAdresiniTemizle(serie)).toBeNull()
  })

  it('satırdan iniş (seriModelleriSorgusu) sonra Seri\'ye dönüş: lk-s-seri, gelis ve sıralama kalmaz', () => {
    const inis = seriModelleriSorgusu('aaaa-bbbb')
    expect(coz(inis)).toEqual({ seviye: 'model', 'lk-s-seri': 'aaaa-bbbb', 'lk-o': 'ad:artan', gelis: 'seri' })
    expect(coz(seviyeGecisi(inis, 'seri'))).toEqual({ seviye: 'seri' })
  })
})

describe('seriSorgusu', () => {
  it('adres durumu beyaz listeden geçer: geçersiz durum, fotosuz ve ad dışı sıralama okumaya gitmez', () => {
    expect(seriSorgusu(adresiOku('lk-s-durum=fotosuz&lk-o=stok%3Aazalan&lk-s-seri=X'), 'tr')).toEqual({ ara: null, durum: null, yon: 'asc', sayfa: 1, boyut: 50, dil: 'tr' })
    expect(seriSorgusu(adresiOku('lk-q=%20lineo%20&lk-s-durum=taslak&lk-o=ad%3Aazalan&lk-p=3'), 'en')).toEqual({ ara: 'lineo', durum: 'taslak', yon: 'desc', sayfa: 3, boyut: 50, dil: 'en' })
  })

  it('seriSuzgecVar: arama ya da durum varsa true', () => {
    expect(seriSuzgecVar(seriSorgusu(adresiOku(''), 'tr'))).toBe(false)
    expect(seriSuzgecVar(seriSorgusu(adresiOku('lk-q=a'), 'tr'))).toBe(true)
    expect(seriSuzgecVar(seriSorgusu(adresiOku('lk-s-durum=arsiv'), 'tr'))).toBe(true)
  })
})
