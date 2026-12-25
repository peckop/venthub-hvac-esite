import { describe, expect, it } from 'vitest'

import { baslangicDamgasi, bitisDamgasi, istanbulGunu, kodTemizle, type KuponFormu, kuponGuncelleDogrula, kuponOlusturDogrula, tarihMi, tutarCoz } from './kupon-girdi'

const FORM: KuponFormu = { kod: 'yaz10', tur: 'percentage', deger: '10', baslangic: '', bitis: '', sinir: '', enaz: '' }
const f = (ek: Partial<KuponFormu>): KuponFormu => ({ ...FORM, ...ek })

describe('kupon girdi yardımcıları', () => {
  it('kod büyük harfe çevrilir, yereli yok sayar (i → I)', () => {
    expect(kodTemizle('  indirim5 ')).toBe('INDIRIM5')
  })

  it.each([['10', 10], ['10,5', 10.5], ['0.01', 0.01], ['  7 ', 7], ['99999999', 99999999], ['99999999.99', 99999999.99]])('tutarCoz(%s)', (ham, beklenen) => {
    expect(tutarCoz(ham)).toBe(beklenen)
  })
  it.each([[''], ['abc'], ['1.234'], ['-1'], ['1e3'], ['12345678901'], ['123456789'], ['123456789.5']])('tutarCoz(%s) geçersiz', (ham) => {
    expect(tutarCoz(ham)).toBeNull()
  })

  it('tarihMi takvimde olmayan günü reddeder', () => {
    expect(tarihMi('2026-12-31')).toBe(true)
    for (const x of ['2026-02-30', '2026-13-01', '31.12.2026', '', '2026-1-1']) expect(tarihMi(x)).toBe(false)
  })

  it('damgalar: başlangıç günün başı, bitiş günün sonu (+03:00)', () => {
    expect(baslangicDamgasi('2026-12-31')).toBe('2026-12-31T00:00:00+03:00')
    expect(bitisDamgasi('2026-12-31')).toBe('2026-12-31T23:59:59+03:00')
  })

  it('istanbulGunu: UTC gece yarısına yakın an İstanbul gününe çevrilir; bozuk girdi boş', () => {
    expect(istanbulGunu('2026-12-30T21:30:00+00:00')).toBe('2026-12-31')
    expect(istanbulGunu(null)).toBe('')
    expect(istanbulGunu('dün')).toBe('')
  })
})

describe('kuponOlusturDogrula', () => {
  it('geçerli form: kod büyür, boş alanlar null, en az tutar 0', () => {
    expect(kuponOlusturDogrula(FORM)).toEqual({ ok: true, veri: { kod: 'YAZ10', tur: 'percentage', deger: 10, baslangic: null, bitis: null, sinir: null, enaz: 0 } })
  })

  it('tam dolu form', () => {
    const s = kuponOlusturDogrula(f({ tur: 'fixed_amount', deger: '50,25', baslangic: '2026-12-01', bitis: '2026-12-31', sinir: '100', enaz: '200' }))
    expect(s).toEqual({ ok: true, veri: { kod: 'YAZ10', tur: 'fixed_amount', deger: 50.25, baslangic: '2026-12-01', bitis: '2026-12-31', sinir: 100, enaz: 200 } })
  })

  it('aynı gün başlangıç ve bitiş geçerlidir (bitiş günü dahil)', () => {
    expect(kuponOlusturDogrula(f({ baslangic: '2026-12-01', bitis: '2026-12-01' })).ok).toBe(true)
  })

  it.each([
    ['kod boş', { kod: '  ' }, { kod: 'zorunlu' }],
    ['kod 2 karakter', { kod: 'ab' }, { kod: 'gecersiz' }],
    ['kod 51 karakter', { kod: 'A'.repeat(51) }, { kod: 'gecersiz' }],
    ['kodda boşluk', { kod: 'YAZ 10' }, { kod: 'gecersiz' }],
    ['tür bilinmiyor', { tur: 'bogo' }, { tur: 'gecersiz' }],
    ['değer boş', { deger: '' }, { deger: 'zorunlu' }],
    ['değer sıfır', { deger: '0' }, { deger: 'gecersiz' }],
    ['değer metin', { deger: 'x' }, { deger: 'gecersiz' }],
    ['yüzde 100 üstü', { deger: '100,01' }, { deger: 'gecersiz' }],
    ['başlangıç bozuk', { baslangic: '2026-02-30' }, { baslangic: 'gecersiz' }],
    ['bitiş başlangıçtan önce', { baslangic: '2026-12-10', bitis: '2026-12-09' }, { bitis: 'gecersiz' }],
    ['sınır sıfır', { sinir: '0' }, { sinir: 'gecersiz' }],
    ['sınır ondalık', { sinir: '1,5' }, { sinir: 'gecersiz' }],
    ['en az tutar negatif', { enaz: '-5' }, { enaz: 'gecersiz' }],
  ] as const)('%s', (_ad, ek, beklenen) => {
    expect(kuponOlusturDogrula(f(ek))).toEqual({ ok: false, alanlar: beklenen })
  })

  it('sabit tutarda 100 üstü değer geçerli; yüzdede 100 geçerli', () => {
    expect(kuponOlusturDogrula(f({ tur: 'fixed_amount', deger: '500' })).ok).toBe(true)
    expect(kuponOlusturDogrula(f({ deger: '100' })).ok).toBe(true)
  })

  it('birden çok hata adlarıyla birlikte listelenir', () => {
    const s = kuponOlusturDogrula(f({ kod: '', deger: '', sinir: '0' }))
    expect(s).toEqual({ ok: false, alanlar: { kod: 'zorunlu', deger: 'zorunlu', sinir: 'gecersiz' } })
  })
})

describe('kuponGuncelleDogrula', () => {
  it('yalnız gönderilen alanlar işlev anahtarlarına çevrilir', () => {
    expect(kuponGuncelleDogrula({ bitis: '2026-12-31' })).toEqual({ ok: true, alanlar: { valid_until: '2026-12-31T23:59:59+03:00' } })
    expect(kuponGuncelleDogrula({ baslangic: '2026-12-01', sinir: '50', enaz: '12,5' })).toEqual({
      ok: true,
      alanlar: { valid_from: '2026-12-01T00:00:00+03:00', usage_limit: 50, minimum_order_amount: 12.5 },
    })
  })

  it('boş bitiş ve boş sınır null (süresiz, sınırsız); boş en az tutar 0', () => {
    expect(kuponGuncelleDogrula({ bitis: '', sinir: '', enaz: '' })).toEqual({ ok: true, alanlar: { valid_until: null, usage_limit: null, minimum_order_amount: 0 } })
  })

  it('başlangıç boşaltılamaz', () => {
    expect(kuponGuncelleDogrula({ baslangic: '' })).toEqual({ ok: false, alanlar: { baslangic: 'zorunlu' } })
  })

  it('kullanım sınırı kullanılan adedin altına inemez (istemci ön denetimi); eşit olabilir', () => {
    expect(kuponGuncelleDogrula({ sinir: '4' }, 5)).toEqual({ ok: false, alanlar: { sinir: 'gecersiz' } })
    expect(kuponGuncelleDogrula({ sinir: '5' }, 5).ok).toBe(true)
  })

  it('değişmez alanlar (kod, tür, değer) ve bilinmeyen anahtar reddedilir', () => {
    for (const anahtar of ['kod', 'tur', 'deger', 'discount_value', 'is_active', '__proto__']) {
      expect(kuponGuncelleDogrula(JSON.parse(`{"${anahtar}":"x"}`)).ok, anahtar).toBe(false)
    }
  })

  it('boş nesne, metin olmayan değer, bozuk tarih ve ters tarih aralığı', () => {
    expect(kuponGuncelleDogrula({})).toEqual({ ok: false, alanlar: {} })
    expect(kuponGuncelleDogrula({ sinir: 5 })).toEqual({ ok: false, alanlar: { sinir: 'gecersiz' } })
    expect(kuponGuncelleDogrula({ bitis: '31.12.2026' })).toEqual({ ok: false, alanlar: { bitis: 'gecersiz' } })
    expect(kuponGuncelleDogrula({ baslangic: '2026-12-10', bitis: '2026-12-09' })).toEqual({ ok: false, alanlar: { bitis: 'gecersiz' } })
  })
})
