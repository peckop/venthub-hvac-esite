// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { RIZA_OZET_BICIMI, RIZA_SURUM_EN_COK, RIZA_TURLERI } from './izin'
import { ozetle, RIZA_METIN_ANAHTARLARI, RIZA_METIN_SURUMLERI, rizaMetinKaniti } from './izin-metin'

/**
 * Rıza metin kanıtı (ALT-399): sürüm ve SHA-256 özeti sunucuda sözlükten hesaplanır. Beklenen özet bağımsız bir kaynaktan gelir: "abc" dizgisinin bilinen SHA-256 değeri
 * (NIST FIPS 180 test vektörü), kodun kendi formülünün yeniden hesabı DEĞİL.
 */

describe('ozetle', () => {
  it('bilinen SHA-256 test vektörü: "abc"; boş dizgi; UTF-8 (Türkçe karakter) bayt düzeyinde', () => {
    expect(ozetle('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(ozetle('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
    expect(ozetle('ş')).not.toBe(ozetle('s'))
  })
})

describe('rizaMetinKaniti', () => {
  // AÇIK KALEM (ALT-399, migration başlığı b ve a): rıza metni sürümü değişince mevcut "verildi" kayıtları yeniden onay İSTEMEZ (bilinçli, idempotent yazım).
  // Taslak sürüm onaylı metne geçerken yeniden onay akışı TANIMLANMALI (MEVZUAT kararı); bu test o akışı korumaz, yalnız sürümün taslak etiketli olduğunu sabitler.
  it('tür listesi tek: ödeme adımı ayrı tür değil (kaynak=odeme ile aynı sepet_hatirlatma rızası)', () => {
    expect([...RIZA_TURLERI]).toEqual(['sepet_hatirlatma'])
  })

  it('her tür ve dil için sürüm DB sınırında (1..60) ve özet 64 küçük onaltılık; sürüm dili taşır', () => {
    for (const tur of RIZA_TURLERI) {
      for (const dil of ['tr', 'en'] as const) {
        const kanit = rizaMetinKaniti(tur, dil)
        expect(kanit, `${tur}/${dil}`).not.toBeNull()
        expect(kanit?.metinOzeti).toMatch(RIZA_OZET_BICIMI)
        expect(kanit?.metinSurumu.length).toBeGreaterThanOrEqual(1)
        expect(kanit?.metinSurumu.length).toBeLessThanOrEqual(RIZA_SURUM_EN_COK)
        expect(kanit?.metinSurumu).toBe(`${RIZA_METIN_SURUMLERI[tur]}.${dil}`)
      }
    }
  })

  it('iki dilin metni AYRI kanıttır (özet farklı); aynı tür ve dil için kanıt kararlıdır; sürüm "taslak" etiketli (MEVZUAT onayı yok)', () => {
    expect(rizaMetinKaniti('sepet_hatirlatma', 'tr')?.metinOzeti).not.toBe(rizaMetinKaniti('sepet_hatirlatma', 'en')?.metinOzeti)
    expect(rizaMetinKaniti('sepet_hatirlatma', 'tr')).toEqual(rizaMetinKaniti('sepet_hatirlatma', 'tr'))
    for (const tur of RIZA_TURLERI) expect(RIZA_METIN_SURUMLERI[tur]).toMatch(/taslak/)
  })

  it('özet, GÖSTERİLEN metnin sözlük parçalarının birleşiminden gelir (Hesabım: onay cümlesi + alt açıklama): elle çözülmüş TR metin', () => {
    // Beklenen özet, sözlükteki metnin kodun formülünden bağımsız yazılmış hâlinden hesaplanır.
    const elle = 'Sepette bıraktığım ürünler için hatırlatma e-postası almak istiyorum.\nİsteğe bağlıdır; dilediğiniz zaman kaldırabilirsiniz.'
    expect(rizaMetinKaniti('sepet_hatirlatma', 'tr')?.metinOzeti).toBe(ozetle(elle))
    expect(RIZA_METIN_ANAHTARLARI.sepet_hatirlatma).toEqual(['hs.izin-sepet', 'hs.izin-alt'])
  })
})
