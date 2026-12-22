/**
 * duzeltme4 metin alanı türü (KTL-200, OPS kararı): ad ve görsel alt metni; eski metin BİREBİR kilitli, başka alana dokunulmaz.
 */
import { describe, expect, it } from 'vitest'
import { beklenenDurumda, degerEsit, geriAlKarari, kesinBos, manifestIhlalleri, metinHedef, metinMi } from '../duzeltme4-kurallar.mjs'
import { alanDegeri, alanYaz } from '../duzeltme4-yaz.mjs'

const ad = { sku: 'AVE-NS4012100', alan: 'ad_tr', deger: 'NIMUS 401 T2 4kW', beklenen: 'NIMUS 401 T2 3kW', kaynak: 'Casals CV032025 s.192-193 ve Fanware' }

describe('metin alanı: eski değer birebir kilitli', () => {
  it('yalnız dört alan metindir', () => {
    expect(['ad_tr', 'ad_en', 'image_alt_tr', 'image_alt_en'].every(metinMi)).toBe(true)
    expect(['rated_power_w', 'slug_tr', 'url_key', 'kisa_aciklama_tr'].some(metinMi)).toBe(false)
  })
  it('beklenen metin birebir ise değişir; boşluk, büyük/küçük harf farkı, boş, sayı ya da başka metin paketi durdurur', () => {
    expect(metinHedef('NIMUS 401 T2 3kW', ad)).toEqual({ durum: 'degisecek', onceki: 'NIMUS 401 T2 3kW', yeni: 'NIMUS 401 T2 4kW' })
    for (const x of ['NIMUS 401 T2 3kW ', 'nimus 401 t2 3kw', 'NIMUS 401 T2 3 kW', '', null, undefined, 3, { amount: 'x' }]) expect(metinHedef(x, ad).durum).toBe('beklenen-degil')
    expect(metinHedef('NIMUS 401 T2 4kW', ad).durum).toBe('zaten-yeni')
  })
  it('manifest denetimi: dolu, kırpılmış, tek satır; beklenen dolu metin; yalnız listelenen alan', () => {
    const sayimDisi = (m: unknown[]) => manifestIhlalleri({ satirlar: m }).filter((x) => x.includes('NS4012100'))
    expect(sayimDisi([ad])).toEqual([])
    expect(sayimDisi([{ ...ad, deger: ' NIMUS 401 T2 4kW' }]).join()).toContain('kırpılmış')
    expect(sayimDisi([{ ...ad, deger: 'a\nb' }]).join()).toContain('tek satır')
    expect(sayimDisi([{ ...ad, deger: 5 }]).join()).toContain('metin değeri')
    expect(sayimDisi([{ ...ad, beklenen: null }]).join()).toContain('beklenen')
    expect(sayimDisi([{ ...ad, beklenen: ad.deger }]).join()).toContain('aynı')
    expect(sayimDisi([{ ...ad, alan: 'slug_tr' }]).join()).toContain('alan pakette yok')
  })
  it('değer eşitliği: metinde birebir, sayıda sayiOku; geri alma yazılan metin yerindeyse eski metne döner, değişmişse atlar', () => {
    expect(degerEsit('NIMUS 401 T2 4kW', 'NIMUS 401 T2 4kW')).toBe(true)
    expect(degerEsit('NIMUS 401 T2 4kW', 'NIMUS 401 T2 3kW')).toBe(false)
    expect(degerEsit('3000.0000', 3000)).toBe(true)
    // ayrıştırılamayan iki değer (null, undefined, boş nesne, farklı tür) asla eşit sayılmaz
    for (const [x, y] of [[null, undefined], [null, null], [undefined, undefined], [{ amount: '' }, null], [{}, 'NIMUS 401 T2 4kW'], ['NIMUS 401 T2 4kW', null], [null, 'NIMUS 401 T2 4kW']]) expect(degerEsit(x, y)).toBe(false)
    expect(geriAlKarari(null, 'NIMUS 401 T2 4kW', 'NIMUS 401 T2 3kW').eylem).toBe('atla')
    expect(geriAlKarari({}, 'NIMUS 401 T2 4kW', 'NIMUS 401 T2 3kW').eylem).toBe('atla')
    expect(geriAlKarari('NIMUS 401 T2 4kW', 'NIMUS 401 T2 4kW', 'NIMUS 401 T2 3kW')).toEqual({ eylem: 'eski', deger: 'NIMUS 401 T2 3kW' })
    expect(geriAlKarari('Başka ad', 'NIMUS 401 T2 4kW', 'NIMUS 401 T2 3kW').eylem).toBe('atla')
  })
})

describe('UnoPIM yolları: yalnız hedef alan değişir', () => {
  const values = {
    common: { sku: 'AVE-NS4012100', image_alt_tr: 'NIMUS 401 T2 3kW · ürün fotoğrafı', url_key: 'nimus-401-t2-4kw-ns4012100' },
    channel_locale_specific: { default: { tr_TR: { name: 'NIMUS 401 T2 3kW', description: 'd' }, en_US: { name: 'NIMUS 401 T2 3kW' } } },
    categories: ['x'],
  }
  it('okuma ve yazma kanal/dil yoluna ve common alanına gider, başka hiçbir yola dokunmaz, kaynağı değiştirmez', () => {
    expect(alanDegeri(values, 'ad_tr')).toBe('NIMUS 401 T2 3kW')
    expect(alanDegeri(values, 'image_alt_tr')).toBe('NIMUS 401 T2 3kW · ürün fotoğrafı')
    const yeni = alanYaz(values, 'ad_tr', 'NIMUS 401 T2 4kW')
    expect(alanDegeri(yeni, 'ad_tr')).toBe('NIMUS 401 T2 4kW')
    expect(alanDegeri(yeni, 'ad_en')).toBe('NIMUS 401 T2 3kW')
    expect(yeni.channel_locale_specific.default.tr_TR.description).toBe('d')
    expect(yeni.common.url_key).toBe('nimus-401-t2-4kw-ns4012100')
    expect(alanDegeri(values, 'ad_tr')).toBe('NIMUS 401 T2 3kW')
  })
  it('silme yalnız o alanı kaldırır', () => {
    const sil = alanYaz(values, 'image_alt_tr', undefined)
    expect('image_alt_tr' in sil.common).toBe(false)
    expect(sil.common.url_key).toBe('nimus-401-t2-4kw-ns4012100')
  })
})

describe('denetçi bulguları (KTL-200)', () => {
  it('amount anahtarı olmayan dolu nesne boş sayılmaz: beklenen null paketi durur', () => {
    expect(kesinBos({})).toBe(false)
    expect(kesinBos({ min: 9000, max: 9650 })).toBe(false)
    expect(beklenenDurumda({ min: 9000, max: 9650 }, null)).toBe(false)
    expect(kesinBos({ unit: null, amount: null })).toBe(true)
    expect(kesinBos({ amount: '' })).toBe(true)
  })
  it('sayı biçimli iki metin birebir değilse eşit sayılmaz', () => {
    expect(degerEsit('150', '150.0')).toBe(false)
    expect(degerEsit('150', '150')).toBe(true)
    expect(degerEsit(150, '150.0')).toBe(true)
  })
})
