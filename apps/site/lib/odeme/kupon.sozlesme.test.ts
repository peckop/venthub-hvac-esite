// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  anahtarFarki,
  KUPON_ALTYAPI_HATALARI as KOK_KUPON_ALTYAPI_HATALARI,
  KUPON_ISTEGI_ALANLARI,
  KUPON_RED_SEBEPLERI as KOK_KUPON_RED_SEBEPLERI,
  KUPON_YANITI_ALANLARI,
} from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import { kokIcAktarmalar } from '../hesap/mimari-bekci'
import {
  KUPON_ALTYAPI_ANAHTARLARI,
  KUPON_ALTYAPI_HATALARI,
  KUPON_ALTYAPI_BILINMEYEN_ANAHTARI,
  KUPON_RED_ANAHTARLARI,
  KUPON_RED_BILINMEYEN_ANAHTARI,
  KUPON_RED_SEBEPLERI,
  KUPON_UCU,
  kuponIstegiKur,
  kuponYanitiCoz,
  type KuponAltyapiHatasi,
  type KuponIstegiSonucu,
  type KuponRedSebebi,
  type KuponSonucu,
} from './kupon'

/**
 * INV-SOZLESME-KUPON-2 (yeni site) · kupon sözleşmesi, İSTEMCİ ayağı (STS-7 PR-1, ALT-126 devamı).
 *
 * Eski ayak: src/hooks/useCheckoutCoupon.ts (kaynak metin okuması: src/__tests__/conformance/sozlesme-kupon.test.ts).
 * Bu dosya yeni sitenin `lib/odeme/kupon.ts` DAVRANIŞINI ortak şemaya (src/lib/sozlesme/edgeSozlesmeleri.ts) bağlar:
 * kurulan istek alanları, çözücünün OKUDUĞU alanlar (Proxy ile izlenir) ve red sebebi → sözlük anahtarı eşlemesinin
 * eksiksizliği. Üretim kodu kök src'yi import ETMEZ; bağ testtedir. Edge'in kendi davranışı eski dosyada ölçülür.
 *
 * DİKİŞLER: (1) `kuponIstegiKur`; (2) `kuponYanitiCoz` (durum + gövde → sonuç); (3) eşleme tablolarının şema kapsaması.
 * Beklenen DEĞERLER elle yazılmış örnektir; yanıt örnekleri Edge'in gerçek çıktılarının aynısıdır (eski sözleşme testi).
 */

const TEMIZ = { eksik: [], fazla: [] }

function hazirGovde(sonuc: KuponIstegiSonucu) {
  if (sonuc.tur !== 'hazir') throw new Error(`hazır istek beklendi, gelen: ${JSON.stringify(sonuc)}`)
  return sonuc.govde
}

describe('INV-SOZLESME-KUPON-2 (yeni site) · istek ortak şemaya uyar', () => {
  it('uç adı apply-coupon; gövde alanları = KUPON_ISTEGI_ALANLARI ({code, subtotal})', () => {
    expect(KUPON_UCU).toBe('apply-coupon')
    const govde = hazirGovde(kuponIstegiKur('YUZDE10', 1000))
    expect(anahtarFarki(Object.keys(govde), KUPON_ISTEGI_ALANLARI)).toEqual(TEMIZ)
    expect(govde).toEqual({ code: 'YUZDE10', subtotal: 1000 })
  })

  it('kod kırpılır (eski davranış: trim); üç karakter sınırdır', () => {
    expect(hazirGovde(kuponIstegiKur('  YUZDE10  ', 250.5))).toEqual({ code: 'YUZDE10', subtotal: 250.5 })
    expect(hazirGovde(kuponIstegiKur('ABC', 1))).toEqual({ code: 'ABC', subtotal: 1 })
  })

  it.each([
    ['boş', ''],
    ['yalnız boşluk', '     '],
    ['iki karakter', 'ab'],
    ['kırpınca iki karakter', '  ab  '],
  ])('kısa kod (%s): ağa ÇIKMADAN invalid_code', (_ad, kod) => {
    expect(kuponIstegiKur(kod, 1000)).toEqual({
      tur: 'reddedildi',
      sebep: 'invalid_code',
      sozlukAnahtari: KUPON_RED_ANAHTARLARI.invalid_code,
    })
  })

  it.each([
    ['sıfır', 0],
    ['negatif', -10],
    ['NaN', Number.NaN],
    ['sonsuz', Number.POSITIVE_INFINITY],
  ])('geçersiz ara toplam (%s): ağa ÇIKMADAN invalid_subtotal', (_ad, araToplam) => {
    expect(kuponIstegiKur('YUZDE10', araToplam)).toEqual({
      tur: 'reddedildi',
      sebep: 'invalid_subtotal',
      sozlukAnahtari: KUPON_RED_ANAHTARLARI.invalid_subtotal,
    })
  })

  it('yerel ret sebepleri şemadaki red sebepleridir (Edge ile aynı adlar)', () => {
    for (const sonuc of [kuponIstegiKur('a', 1), kuponIstegiKur('YUZDE10', 0)]) {
      expect(sonuc.tur).toBe('reddedildi')
      if (sonuc.tur === 'reddedildi') expect(KOK_KUPON_RED_SEBEPLERI).toContain(sonuc.sebep)
    }
  })

  it('sabotaj: gövdeden alan düşerse ya da fazladan alan eklenirse ölçüt KIRMIZI', () => {
    const govde = hazirGovde(kuponIstegiKur('YUZDE10', 1000))
    const eksikAnahtarlar = Object.keys(govde).filter((a) => a !== 'subtotal')
    expect(anahtarFarki(eksikAnahtarlar, KUPON_ISTEGI_ALANLARI).eksik).toEqual(['subtotal'])
    expect(anahtarFarki([...Object.keys(govde), 'currency'], KUPON_ISTEGI_ALANLARI).fazla).toEqual(['currency'])
  })
})

describe('kuponYanitiCoz · Edge\'in gerçek çıktılarıyla (başarı yalnız valid:true ile)', () => {
  it('geçerli kupon: 200, valid=true → uygulandı; kod normalize edilmiş koddur, indirim sayıdır', () => {
    const sonuc = kuponYanitiCoz(200, { valid: true, discount_amount: 100, final_total: 900, normalized_code: 'YUZDE10' }, 'yuzde10')
    expect(sonuc).toEqual({ tur: 'gecerli', kod: 'YUZDE10', indirim: 100 })
  })

  it('normalized_code yoksa ya da boşsa girilen kod kullanılır (eski davranış)', () => {
    expect(kuponYanitiCoz(200, { valid: true, discount_amount: 5 }, 'KOD5')).toEqual({ tur: 'gecerli', kod: 'KOD5', indirim: 5 })
    expect(kuponYanitiCoz(200, { valid: true, discount_amount: 5, normalized_code: '' }, 'KOD5')).toMatchObject({ kod: 'KOD5' })
  })

  it.each([
    ['indirim yok', { valid: true }],
    ['indirim sıfır', { valid: true, discount_amount: 0 }],
    ['indirim negatif', { valid: true, discount_amount: -5 }],
    ['indirim NaN', { valid: true, discount_amount: Number.NaN }],
    ['indirim dize', { valid: true, discount_amount: '100' }],
  ])('valid:true ama indirim güvenilmez (%s): 0 TL\'lik "uygulandı" DEĞİL, altyapı hatası', (_ad, govde) => {
    expect(kuponYanitiCoz(200, govde, 'KOD')).toEqual({
      tur: 'altyapi',
      hata: 'bilinmiyor',
      sozlukAnahtari: KUPON_ALTYAPI_BILINMEYEN_ANAHTARI,
    })
  })

  it('valid:true ama HTTP durumu 2xx değil: kabul edilmez (eski davranış: !resp.ok VEYA !valid)', () => {
    expect(kuponYanitiCoz(500, { valid: true, discount_amount: 100 }, 'KOD').tur).toBe('altyapi')
    expect(kuponYanitiCoz(199, { valid: true, discount_amount: 100 }, 'KOD').tur).toBe('altyapi')
    expect(kuponYanitiCoz(300, { valid: true, discount_amount: 100 }, 'KOD').tur).toBe('altyapi')
  })

  it.each([
    ['dize "true"', { valid: 'true', discount_amount: 100 }],
    ['sayı 1', { valid: 1, discount_amount: 100 }],
    ['null', { valid: null, discount_amount: 100 }],
  ])('valid yalnız boolean true açar (%s): uygulanmaz', (_ad, govde) => {
    expect(kuponYanitiCoz(200, govde, 'KOD').tur).not.toBe('gecerli')
  })

  const RED_ORNEKLERI: Array<[string, number, Record<string, unknown>, KuponRedSebebi]> = [
    ['süresi dolmuş/pasif/limit/alt sınır', 200, { valid: false, reason: 'not_applicable' }, 'not_applicable'],
    ['bulunamadı', 404, { valid: false, reason: 'not_found' }, 'not_found'],
    ['biçimsiz kod', 400, { valid: false, reason: 'invalid_code' }, 'invalid_code'],
    ['geçersiz ara toplam', 400, { valid: false, reason: 'invalid_subtotal' }, 'invalid_subtotal'],
    ['sıfır indirim', 200, { valid: false, reason: 'zero_discount' }, 'zero_discount'],
    ['veritabanı hatası', 500, { valid: false, reason: 'db_error' }, 'db_error'],
    ['iç hata', 500, { valid: false, reason: 'internal', details: 'ham istisna metni' }, 'internal'],
  ]

  it.each(RED_ORNEKLERI)('red: %s (%i) → sebep ve sözlük anahtarı', (_ad, durum, govde, sebep) => {
    expect(kuponYanitiCoz(durum, govde, 'KOD')).toEqual({
      tur: 'reddedildi',
      sebep,
      sozlukAnahtari: KUPON_RED_ANAHTARLARI[sebep],
    })
  })

  it('şemada olmayan ya da eksik reason: bilinmiyor (ham sebep kullanıcıya sızmaz)', () => {
    const beklenen = { tur: 'reddedildi', sebep: 'bilinmiyor', sozlukAnahtari: KUPON_RED_BILINMEYEN_ANAHTARI }
    expect(kuponYanitiCoz(200, { valid: false, reason: 'yeni_sebep' }, 'KOD')).toEqual(beklenen)
    expect(kuponYanitiCoz(200, { valid: false }, 'KOD')).toEqual(beklenen)
    expect(kuponYanitiCoz(200, { valid: false, reason: 7 }, 'KOD')).toEqual(beklenen)
  })

  it('iç hatanın ham istisna metni (details) sonuca ASLA girmez', () => {
    const sonuc = kuponYanitiCoz(500, { valid: false, reason: 'internal', details: 'SECRET-STACK connect ECONNREFUSED 10.0.0.5' }, 'KOD')
    expect(JSON.stringify(sonuc)).not.toContain('SECRET-STACK')
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })

  const ALTYAPI_ORNEKLERI: Array<[KuponAltyapiHatasi, number]> = [
    ['forbidden_origin', 403],
    ['method_not_allowed', 405],
    ['unsupported_media_type', 415],
    ['payload_too_large', 413],
    ['rate_limited', 429],
    ['missing_env', 500],
  ]

  it.each(ALTYAPI_ORNEKLERI)('altyapı reddi {error: %s} (%i): valid yok → altyapı, ham kod değil sözlük anahtarı', (hata, durum) => {
    expect(kuponYanitiCoz(durum, { error: hata }, 'KOD')).toEqual({
      tur: 'altyapi',
      hata,
      sozlukAnahtari: KUPON_ALTYAPI_ANAHTARLARI[hata],
    })
  })

  it('şemada olmayan altyapı kodu: bilinmiyor', () => {
    expect(kuponYanitiCoz(502, { error: 'bad_gateway' }, 'KOD')).toEqual({
      tur: 'altyapi',
      hata: 'bilinmiyor',
      sozlukAnahtari: KUPON_ALTYAPI_BILINMEYEN_ANAHTARI,
    })
  })

  it.each([
    ['null', null],
    ['tanımsız', undefined],
    ['düz metin', 'Bad Gateway'],
    ['sayı', 42],
    ['dizi', [{ valid: true, discount_amount: 100 }]],
    ['boş nesne (json() düştü, {} verildi)', {}],
  ])('tanınmayan gövde (%s): altyapı hatası; asla "uygulandı" değil', (_ad, govde) => {
    expect(kuponYanitiCoz(200, govde, 'KOD')).toEqual({
      tur: 'altyapi',
      hata: 'bilinmiyor',
      sozlukAnahtari: KUPON_ALTYAPI_BILINMEYEN_ANAHTARI,
    })
  })
})

describe('INV-SOZLESME-KUPON-2 (yeni site) · çözücü YALNIZ şemadaki yanıt alanlarını okur', () => {
  const IZINLI = [...KUPON_YANITI_ALANLARI, 'error']

  /** Çözücünün gövdeden OKUDUĞU her anahtar (Proxy `get` izleyicisi). `cozucu` parametresi sabotaj kolu içindir. */
  function okunanAnahtarlar(
    govde: Record<string, unknown>,
    cozucu: (durum: number, govde: unknown, kod: string) => KuponSonucu = kuponYanitiCoz,
  ): string[] {
    const okunan = new Set<string>()
    const izleyici = new Proxy(govde, {
      get(hedef, ad, alici) {
        if (typeof ad === 'string') okunan.add(ad)
        return Reflect.get(hedef, ad, alici)
      },
    })
    cozucu(200, izleyici, 'KOD')
    return [...okunan]
  }

  const ZEHIRLI = { secret: 'x', total: 1, token: 't', discount: 9, code: 'A' }

  it.each([
    ['geçerli', { valid: true, discount_amount: 10, final_total: 90, normalized_code: 'A', ...ZEHIRLI }],
    ['red', { valid: false, reason: 'not_found', details: 'd', ...ZEHIRLI }],
    ['altyapı', { error: 'rate_limited', ...ZEHIRLI }],
  ])('%s gövdesi: okunan alanlar ⊆ KUPON_YANITI_ALANLARI ∪ {error}; şema dışı alanlara dokunulmaz', (_ad, govde) => {
    const okunan = okunanAnahtarlar(govde)
    expect(okunan.length).toBeGreaterThan(0)
    expect(okunan.filter((a) => !IZINLI.includes(a))).toEqual([])
  })

  it('sabotaj: çözücü şema dışı bir alan (total) okursa izleyici KIRMIZI görür', () => {
    const gozlukluCozucu = (durum: number, govde: unknown, kod: string): KuponSonucu => {
      if (govde !== null && typeof govde === 'object') void Reflect.get(govde, 'total')
      return kuponYanitiCoz(durum, govde, kod)
    }
    const okunan = okunanAnahtarlar({ valid: true, discount_amount: 10 }, gozlukluCozucu)
    expect(okunan.filter((a) => !IZINLI.includes(a))).toEqual(['total'])
  })
})

describe('INV-SOZLESME-KUPON-2 (yeni site) · red sebebi ve altyapı hatası eşlemesi EKSİKSİZ', () => {
  it('istemcinin sabit listeleri ortak şemadakilerle aynı', () => {
    expect(anahtarFarki(KUPON_RED_SEBEPLERI, KOK_KUPON_RED_SEBEPLERI)).toEqual(TEMIZ)
    expect(anahtarFarki(KUPON_ALTYAPI_HATALARI, KOK_KUPON_ALTYAPI_HATALARI)).toEqual(TEMIZ)
    // Derleme anı bağı, iki yön (tsc ölçer; çalışma anı karşılığı yukarıdaki eşitlik).
    const redIleri: KuponRedSebebi[] = [...KOK_KUPON_RED_SEBEPLERI]
    const redGeri: (typeof KOK_KUPON_RED_SEBEPLERI)[number][] = [...KUPON_RED_SEBEPLERI]
    const altyapiIleri: KuponAltyapiHatasi[] = [...KOK_KUPON_ALTYAPI_HATALARI]
    const altyapiGeri: (typeof KOK_KUPON_ALTYAPI_HATALARI)[number][] = [...KUPON_ALTYAPI_HATALARI]
    expect([redIleri, altyapiIleri]).toEqual([redGeri, altyapiGeri])
  })

  it('red eşlemesi KUPON_RED_SEBEPLERI\'nin her değerini kapsar; anahtar adı kupon.red.<sebep>', () => {
    expect(anahtarFarki(Object.keys(KUPON_RED_ANAHTARLARI), KOK_KUPON_RED_SEBEPLERI)).toEqual(TEMIZ)
    for (const sebep of KOK_KUPON_RED_SEBEPLERI) {
      expect(KUPON_RED_ANAHTARLARI[sebep]).toBe(`kupon.red.${sebep}`)
    }
  })

  it('altyapı eşlemesi KUPON_ALTYAPI_HATALARI\'nın her değerini kapsar; anahtar adı kupon.altyapi.<hata>', () => {
    expect(anahtarFarki(Object.keys(KUPON_ALTYAPI_ANAHTARLARI), KOK_KUPON_ALTYAPI_HATALARI)).toEqual(TEMIZ)
    for (const hata of KOK_KUPON_ALTYAPI_HATALARI) {
      expect(KUPON_ALTYAPI_ANAHTARLARI[hata]).toBe(`kupon.altyapi.${hata}`)
    }
  })

  it('bilinmeyen sebep ve bilinmeyen altyapı hatası kendi anahtarlarına iner; hiçbir anahtar tekrar etmez', () => {
    expect(KUPON_RED_BILINMEYEN_ANAHTARI).toBe('kupon.red.bilinmiyor')
    expect(KUPON_ALTYAPI_BILINMEYEN_ANAHTARI).toBe('kupon.altyapi.bilinmiyor')
    const hepsi = [
      ...Object.values(KUPON_RED_ANAHTARLARI),
      ...Object.values(KUPON_ALTYAPI_ANAHTARLARI),
      KUPON_RED_BILINMEYEN_ANAHTARI,
      KUPON_ALTYAPI_BILINMEYEN_ANAHTARI,
    ]
    expect(new Set(hepsi).size).toBe(hepsi.length)
  })

  it('her şema değeri çözücüden geçince eşlemedeki anahtara varır (tablo ile çözücü ayrışamaz)', () => {
    for (const sebep of KOK_KUPON_RED_SEBEPLERI) {
      expect(kuponYanitiCoz(200, { valid: false, reason: sebep }, 'KOD')).toMatchObject({
        tur: 'reddedildi',
        sozlukAnahtari: `kupon.red.${sebep}`,
      })
    }
    for (const hata of KOK_KUPON_ALTYAPI_HATALARI) {
      expect(kuponYanitiCoz(500, { error: hata }, 'KOD')).toMatchObject({
        tur: 'altyapi',
        sozlukAnahtari: `kupon.altyapi.${hata}`,
      })
    }
  })

  it('sabotaj: şemaya yeni değer eklenip eşleme güncellenmezse ya da bir değer eşlemeden düşerse ölçüt KIRMIZI', () => {
    const yeniSema = [...KOK_KUPON_RED_SEBEPLERI, 'fraud_suspected']
    expect(anahtarFarki(Object.keys(KUPON_RED_ANAHTARLARI), yeniSema)).toEqual({ eksik: ['fraud_suspected'], fazla: [] })
    const eksikEsleme = Object.keys(KUPON_RED_ANAHTARLARI).filter((a) => a !== 'not_found')
    expect(anahtarFarki(eksikEsleme, KOK_KUPON_RED_SEBEPLERI)).toEqual({ eksik: ['not_found'], fazla: [] })
    const eksikAltyapi = Object.keys(KUPON_ALTYAPI_ANAHTARLARI).filter((a) => a !== 'rate_limited')
    expect(anahtarFarki(eksikAltyapi, KOK_KUPON_ALTYAPI_HATALARI)).toEqual({ eksik: ['rate_limited'], fazla: [] })
  })
})

describe('kupon.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./kupon.ts', import.meta.url))
  const KOK_SRC = '../../../../src/lib/sozlesme/edgeSozlesmeleri'

  // Bekçi artık ../hesap/mimari-bekci.ts'te ortaktır (yol çözer; dinamik import, require, yan etkili import ve `from` ile yolun
  // ayrı satıra düştüğü biçimi de yakalar). Eski satır tabanlı kalıp bunların hiçbirini görmüyordu.
  it('gerçek dosyada kök src içe aktarması yok', () => {
    expect(kokIcAktarmalar(fs.readFileSync(yol, 'utf8'), yol)).toEqual([])
  })

  it('sabotaj: her biçimden kök src içe aktarması eklenirse bekçi KIRMIZI; yorumdaki ve @/ takma adlı satır yanlış alarm vermez (CRLF dahil)', () => {
    const bozukBicimler = [
      `import x from '${KOK_SRC}'`,
      `import x from\n  '${KOK_SRC}'`,
      `import '${KOK_SRC}'`,
      `const m = await import('${KOK_SRC}')`,
      `const m = require('${KOK_SRC}')`,
    ]
    for (const bozuk of bozukBicimler) expect(kokIcAktarmalar(bozuk, yol)).toEqual([KOK_SRC])
    const temiz = `import y from '@/lib/dil'\r\n// from '../../src/yorum'\r\n`
    expect(kokIcAktarmalar(temiz, yol)).toEqual([])
    expect(kokIcAktarmalar(`import x from '${KOK_SRC}'\r\n${temiz}`, yol)).toEqual([KOK_SRC])
  })
})
