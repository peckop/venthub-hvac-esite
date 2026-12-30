import { describe, expect, it } from 'vitest'
import { DILLER, type Dil } from '@/lib/dil'
import { adresCoz, esDilAdresi } from './cozucu'
import { ROTA_TABLOSU } from './tablo'

/**
 * Dil düğmesi eşleniği (ALT-490 dışı, dil düğmesi kusuru): `/tr/hesapla` üzerinde İngilizce'ye basınca `/en` açılıyordu, doğrusu
 * `/en/calculate`. Eşlenik adres rota tablosundan gelir; bu test BÜTÜN kayıtları iki yönde tarar (yalnız Hesapla'yı değil).
 */
const baska = (dil: Dil): Dil => (dil === 'tr' ? 'en' : 'tr')

describe('esDilAdresi: dil düğmesi eşleniği', () => {
  it('Hesapla: /tr/hesapla <-> /en/calculate', () => {
    expect(esDilAdresi('/tr/hesapla', 'en')).toBe('/en/calculate')
    expect(esDilAdresi('/en/calculate', 'tr')).toBe('/tr/hesapla')
  })

  it('her SABİT ve KÖK sayfa için iki yönde eşlenik tablodaki karşılığıdır (yalnız o dilde çizilmeyen null)', () => {
    const sabitler = ROTA_TABLOSU.filter((k) => k.tur === 'sabit' || k.tur === 'kok')
    expect(sabitler.length).toBeGreaterThan(30)
    for (const kayit of sabitler) {
      for (const dil of DILLER) {
        const kaynak = kayit.adres[dil]
        if (kaynak === '' || kaynak.includes('{')) continue
        const cozum = adresCoz(kaynak)
        if (cozum === null) continue // iki kayıt aynı adresi taşıyor (çakışma kapısının işi): çözülmez, dil ana sayfasına düşer
        const beklenen = ROTA_TABLOSU.find((k) => k.tur === cozum.tur && k.kimlik === cozum.kimlik)?.adres[baska(dil)]
        expect(esDilAdresi(kaynak, baska(dil)), `${kayit.tur}/${kayit.kimlik} ${dil}`).toBe(beklenen === '' ? null : beklenen)
      }
    }
  })

  it('bütün kayıtlarda (model, seri, kategori, marka, rehber dahil) eşlenik, tablodaki öteki dil adresidir', () => {
    let sinanan = 0
    for (const kayit of ROTA_TABLOSU) {
      for (const dil of DILLER) {
        const kaynak = kayit.adres[dil]
        const hedef = kayit.adres[baska(dil)]
        if (kaynak === '' || kaynak.includes('{')) continue
        const cozum = adresCoz(kaynak)
        if (cozum === null || cozum.tur !== kayit.tur || cozum.kimlik !== kayit.kimlik) continue
        expect(esDilAdresi(kaynak, baska(dil))).toBe(hedef === '' ? null : hedef)
        sinanan++
      }
    }
    expect(sinanan).toBeGreaterThan(2500)
  })

  it('şablon adres dolu değerle eşlenir (/tr/teklif/{no})', () => {
    const sablon = ROTA_TABLOSU.find((k) => k.adres.tr.includes('{no}') && k.adres.en.includes('{no}'))
    expect(sablon).toBeDefined()
    const tr = (sablon?.adres.tr ?? '').replace('{no}', 'T-1')
    const en = (sablon?.adres.en ?? '').replace('{no}', 'T-1')
    expect(esDilAdresi(tr, 'en')).toBe(en)
  })

  it('bilinmeyen, kanonik olmayan ve boş yolda null: çağıran dilin ana sayfasına gider (bugünkü davranış)', () => {
    expect(esDilAdresi('/tr/yok-boyle-bir-sayfa', 'en')).toBeNull()
    expect(esDilAdresi('/tr/hesapla/', 'en')).toBeNull()
    expect(esDilAdresi('/TR/hesapla', 'en')).toBeNull()
    expect(esDilAdresi('', 'en')).toBeNull()
    expect(esDilAdresi('hesapla', 'en')).toBeNull()
  })

  it('sorgu ve # parçası yok sayılır; aynı dile istenirse kendi adresi döner', () => {
    expect(esDilAdresi('/tr/hesapla?x=1#a', 'en')).toBe('/en/calculate')
    expect(esDilAdresi('/tr/hesapla', 'tr')).toBe('/tr/hesapla')
  })
})
