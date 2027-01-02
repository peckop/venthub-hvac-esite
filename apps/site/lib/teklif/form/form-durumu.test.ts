import { describe, expect, it } from 'vitest'

import { BOS_FORM, eksikAlanlar, epostaOk, kalanAdedi, metinOk, telefonOk, type FormDegerleri } from './form-durumu'

const dolu = (kismi: Partial<FormDegerleri> = {}): FormDegerleri => ({
  ...BOS_FORM,
  ad: 'Ayşe Yılmaz',
  eposta: 'ayse@firma.com.tr',
  sehir: 'İzmir',
  ...kismi,
})

const kimlikler = (form: FormDegerleri, listeAdedi: number, kvkk: boolean) => eksikAlanlar({ form, listeAdedi, kvkk }).map((e) => e.id)

describe('doğrulayıcılar (prototip form-kural.js ile aynı)', () => {
  it('metinOk: kenar boşluğu sayılmaz, en az 3 karakter', () => {
    expect(metinOk('ab')).toBe(false)
    expect(metinOk('  ab  ')).toBe(false)
    expect(metinOk('abc')).toBe(true)
    expect(metinOk(undefined)).toBe(false)
    expect(metinOk(null)).toBe(false)
  })
  it('epostaOk: x@y.zz biçimi', () => {
    expect(epostaOk('a@b.co')).toBe(true)
    expect(epostaOk(' a@b.co ')).toBe(true)
    expect(epostaOk('a@b')).toBe(false)
    expect(epostaOk('a b@c.com')).toBe(false)
    expect(epostaOk('a@b.c')).toBe(false)
    expect(epostaOk(42)).toBe(false)
  })
  it('telefonOk: en az 10 hane, ayırıcılar atılır, başta tek +', () => {
    expect(telefonOk('0 (532) 123 45 67')).toBe(true)
    expect(telefonOk('+90 532 123 45 67')).toBe(true)
    expect(telefonOk('12345')).toBe(false)
    expect(telefonOk('+90+532')).toBe(false)
    expect(telefonOk(undefined)).toBe(false)
  })
})

describe('telefon: dönüş kanalı telefon ya da WhatsApp ise zorunlu (STS-79, OPS kararı; prototipte bu bağ yok)', () => {
  it.each([['telefon'], ['whatsapp']] as const)('kanal %s iken telefon boş ya da geçersizse eksik, geçerliyse tamam', (kanal) => {
    expect(kimlikler(dolu({ yol: 'b', kanal: [kanal], sektor: ['otel'], uygulama: 'Otel mutfağı', prj: 'var' }), 0, true)).toEqual(['tel'])
    expect(kimlikler(dolu({ yol: 'b', kanal: [kanal], tel: '123', sektor: ['otel'], uygulama: 'Otel mutfağı', prj: 'var' }), 0, true)).toEqual(['tel'])
    expect(kimlikler(dolu({ yol: 'b', kanal: [kanal], tel: '0532 111 22 33', sektor: ['otel'], uygulama: 'Otel mutfağı', prj: 'var' }), 0, true)).toEqual([])
  })

  it('yalnız e-posta kanalında ya da kanal seçilmediğinde telefon isteğe bağlıdır; sıra ad, e-posta, telefon, şehir', () => {
    expect(kimlikler(dolu({ kanal: ['eposta'] }), 1, true)).toEqual([])
    expect(kimlikler(dolu(), 1, true)).toEqual([])
    expect(kimlikler({ ...BOS_FORM, kanal: ['telefon'] }, 1, true)).toEqual(['ad', 'eposta', 'tel', 'sehir'])
  })

  it('eksik alan adı sözlük anahtarına bağlanır', () => {
    expect(eksikAlanlar({ form: dolu({ kanal: ['telefon'] }), listeAdedi: 1, kvkk: true })).toEqual([{ id: 'tel', sozlukAnahtari: 'tx.e_telefonN' }])
  })
})

describe('eksikAlanlar (TK-35: zorunlu alanlar ekran sırasıyla)', () => {
  it('yol seçilmemiş ve liste boşsa yol, iletişim ve KVKK eksiktir', () => {
    expect(kimlikler(BOS_FORM, 0, false)).toEqual(['yol', 'ad', 'eposta', 'sehir', 'kvkk'])
  })
  it('liste doluysa yol hep a sayılır: yol ya da B alanları sorulmaz', () => {
    expect(kimlikler(dolu({ yol: 'b' }), 2, true)).toEqual([])
  })
  it('A yolu seçili ama liste boşsa liste eksiktir', () => {
    expect(kimlikler(dolu({ yol: 'a' }), 0, true)).toEqual(['liste'])
  })
  it('B yolunda sektör, ihtiyaç metni ve proje durumu zorunludur', () => {
    expect(kimlikler(dolu({ yol: 'b' }), 0, true)).toEqual(['sektor', 'uygulama', 'prj'])
    expect(kimlikler(dolu({ yol: 'b', sektor: ['otel'], uygulama: 'Otel mutfağı egzozu', prj: 'yok' }), 0, true)).toEqual([])
  })
  it('B yolunda ihtiyaç metni 3 karakterin altındaysa eksiktir', () => {
    expect(kimlikler(dolu({ yol: 'b', sektor: ['otel'], uygulama: 'ab', prj: 'var' }), 0, true)).toEqual(['uygulama'])
  })
  it('A yolunda sektör ve proje durumu isteğe bağlıdır', () => {
    expect(kimlikler(dolu({ yol: 'a' }), 1, true)).toEqual([])
  })
  it('bozuk e-posta, boş şehir, işaretsiz KVKK eksiktir; telefon zorunlu değildir', () => {
    expect(kimlikler(dolu({ yol: 'a', eposta: 'yanlis', sehir: null, tel: '' }), 1, false)).toEqual(['eposta', 'sehir', 'kvkk'])
  })
  it('eksik alan sözlük anahtarıyla döner (metin sayfada çevrilir)', () => {
    expect(eksikAlanlar({ form: BOS_FORM, listeAdedi: 0, kvkk: true })[0]).toEqual({ id: 'yol', sozlukAnahtari: 'ds.teklif-yol-soru' })
  })
  it('kalanAdedi eksik alan sayısıdır', () => {
    expect(kalanAdedi({ form: BOS_FORM, listeAdedi: 0, kvkk: false })).toBe(5)
    expect(kalanAdedi({ form: dolu({ yol: 'a' }), listeAdedi: 1, kvkk: true })).toBe(0)
  })
})
