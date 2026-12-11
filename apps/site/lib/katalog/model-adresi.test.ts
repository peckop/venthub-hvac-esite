// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { adresParcala, adresUret } from '@/lib/rota/kural'
import { MODEL_ADRES_AYIRICISI, modelAdresParcasi, modelAdresiniAyir } from './model-adresi'

/**
 * Model adres parçası (`<slug>-p-<sku küçük harf>`, adres-semasi-standard A1/A2). Ayırıcıyı ve ayrıştırmayı bu modül
 * tutar; sınama gerçek adres üreticisine (`adresUret`) bağlıdır, yani üretici ile ayrıştırıcı ayrışırsa kırmızı yanar.
 */
function adresParcasiUret(slug: string, sku: string): string {
  const adres = adresUret({ tur: 'urun', kimlik: sku, slug: { tr: modelAdresParcasi(slug, sku), en: null } }, 'tr')
  const parcalar = adres === null ? null : adresParcala(adres)
  if (parcalar === null) throw new Error('adres üretilemedi')
  return parcalar.ad
}

describe('modelAdresParcasi ve modelAdresiniAyir', () => {
  it('ayırıcı -p- sabitidir', () => {
    expect(MODEL_ADRES_AYIRICISI).toBe('-p-')
  })

  it.each([
    ['vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h', 'VRT-17160'],
    ['x-fan', 'VRT-1'],
    ['kanal-fani', 'A-B-C-1'],
    ['a', 'Z9'],
    // Slug kendi içinde -p- taşıyabilir; SKU taşıyamaz: son ayırıcı geçerlidir.
    ['x-p-y', 'AB-1'],
  ])('gerçek adres üreticisinin parçasını geri çözer: %s + %s', (slug, sku) => {
    const parca = adresParcasiUret(slug, sku)
    expect(parca).toBe(`${slug}-p-${sku.toLowerCase()}`)
    expect(modelAdresiniAyir(parca)).toEqual({ slug, sku })
  })

  it('adres üreticisinin reddettiği SKU (içinde -p- ya da p- ile başlayan) hiç adres vermez', () => {
    expect(() => adresParcasiUret('x', 'A-P-B')).toThrow(/A-P-B/)
    expect(() => adresParcasiUret('x', 'P-1')).toThrow(/P-1/)
  })

  it.each([
    ['boş', ''],
    ['ayırıcı yok', 'kanal-fani'],
    ['slug boş', '-p-vrt-1'],
    ['sku boş', 'x-fan-p-'],
    ['büyük harfli sku', 'x-fan-p-VRT-1'],
    ['büyük harfli slug', 'X-fan-p-vrt-1'],
    ['boşluk', 'x fan-p-vrt-1'],
    ['çift tire', 'x--fan-p-vrt-1'],
    ['sondaki tire', 'x-fan-p-vrt-1-'],
    ['yol ayırıcı', 'x/fan-p-vrt-1'],
    ['Türkçe karakter', 'kanal-fanı-p-vrt-1'],
  ])('kanonik olmayan parçayı reddeder (%s)', (_ad, parca) => {
    expect(modelAdresiniAyir(parca)).toBeNull()
  })
})
