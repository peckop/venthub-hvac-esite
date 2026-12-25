import { describe, expect, it } from 'vitest'
import type { GrupIcerigi, GrupModeli } from './grup'
import { bulucuHesapla } from './grup-bulucu'
import { TASLAK_BULUCU_VERISI } from './grup-bulucu-veri'
import { bulucuMetni } from './grup-metin'
import { birlesikGrup, kokBulucuPaketi } from './kok-bulucu'

/**
 * Kök ürün bulucu (URN-314, UK-9): gruplar tek birleşik grupta toplanır, grup sayfası bulucusunun kuralı aynen çalışır. Beklenen değerler düz yazıdır
 * (bağımsız kaynak: prototip `kurIs`, iş tablosu `BULUCU_ISLERI`: Banyo ve WC → bathroom-toilet-fans; Laboratuvar → acid-resistant-fans).
 */

const model = (sku: string, tur: string, ek: Partial<GrupModeli> = {}): GrupModeli => ({
  sku, ad: sku, seri: 'Seri', tur, marka_suz: 'Vortice', degerler: [], adlar: { tr: sku, en: sku }, adresler: { tr: null, en: null }, ...ek,
})

function grup(id: string, ad: string, turKod: string, turId: string, modeller: GrupModeli[]): GrupIcerigi {
  return {
    id, kod: id, ad, tanim: null, turSayisi: 1, modelSayisi: modeller.length, sutunlar: [], turAdlari: { [turId]: `${ad} türü` },
    turler: [{ id: turId, kod: turKod, slug: turKod, ad: `${ad} türü`, modelSayisi: modeller.length, markalar: '', seriler: [] }],
    ilgili: [], modeller, sss: [],
  }
}

const A = grup('g-ticari', 'Ticari ve Endüstriyel Fanlar', 'acid-resistant-fans', 't-asit', [model('A1', 't-asit', { motor: 'AC' }), model('A2', 't-asit', { motor: 'EC' })])
const B = grup('g-konut', 'Konut Fanları', 'bathroom-toilet-fans', 't-banyo', [model('B1', 't-banyo'), model('B2', 't-banyo'), model('B3', 't-banyo')])
const BOS = grup('g-bos', 'Boş Grup', 'duct-fans', 't-bos', [])
const METIN = bulucuMetni('tr')
const ADRES = () => null

describe('kokBulucuPaketi', () => {
  it('gruplar birleşir: modeller ve türler toplanır, her türün grubu bilinir, boş grup girmez', () => {
    const k = kokBulucuPaketi([A, B, BOS], TASLAK_BULUCU_VERISI, 'tr', ADRES)
    expect(k).not.toBeNull()
    expect(k?.paket.modeller).toHaveLength(5)
    expect(k?.gruplar.map((g) => g.id)).toEqual(['g-ticari', 'g-konut'])
    expect(k?.turGrup['t-banyo']).toEqual({ id: 'g-konut', ad: 'Konut Fanları' })
    expect(k?.turGrup['t-asit']?.id).toBe('g-ticari')
    expect(k?.turGrup['t-bos']).toBeUndefined()
    expect(k?.paket.ustAnahtari).toBe('ds.bul-is-b')
  })

  it('veri yok, hiç dolu grup yok ya da eşik (≥2 iş, ≥2 tür) aşılmıyorsa null', () => {
    expect(kokBulucuPaketi([A, B], null, 'tr', ADRES)).toBeNull()
    expect(kokBulucuPaketi([BOS], TASLAK_BULUCU_VERISI, 'tr', ADRES)).toBeNull()
    expect(kokBulucuPaketi([B], TASLAK_BULUCU_VERISI, 'tr', ADRES)).toBeNull()
  })

  it('iş seçimi bütün grupların türlerini süzer: "Banyo ve WC" yalnız banyo türünü, sayısıyla verir', () => {
    const k = kokBulucuPaketi([A, B], TASLAK_BULUCU_VERISI, 'tr', ADRES)
    if (k === null) throw new Error('paket yok')
    const hesap = bulucuHesapla(k.paket, { t: 'is', id: 'banyo' }, METIN)
    expect(hesap.turSayilari).toEqual({ 't-banyo': 3 })
    expect(bulucuHesapla(k.paket, {}, METIN).turSayilari).toBeNull()
  })

  it('URN-406 madde 4: işin grubu ilk MODELİN türünün grubudur (prototip kurIs): ATEX işinde eksenel türde ATEX\'li model yoksa grup asit dayanımlı türün grubudur, ilk hedef türünki değil', () => {
    const EKSENEL = grup('g-ticari', 'Ticari ve Endüstriyel Fanlar', 'axial-industrial-fans', 't-eksenel', [model('E1', 't-eksenel'), model('E2', 't-eksenel')])
    const ASIT = grup('g-asit', 'Korozyona ve Aside Dayanıklı Fanlar', 'acid-resistant-fans', 't-asit2', [model('K1', 't-asit2', { atex: true }), model('K2', 't-asit2')])
    const EXP = grup('g-ex', 'Ex-Proof Fanlar', 'atex-fans', 't-ex', [model('X1', 't-ex')])
    const k = kokBulucuPaketi([EKSENEL, ASIT, EXP, B], TASLAK_BULUCU_VERISI, 'tr', ADRES)
    if (k === null) throw new Error('paket yok')
    expect(k.isGrup['atex']).toBe('g-asit')
    // Eksenel türde ATEX'li model olunca ilk hedef kazanır (sıra hedef sırasıdır).
    const EKSENEL_ATEX = grup('g-ticari', 'Ticari ve Endüstriyel Fanlar', 'axial-industrial-fans', 't-eksenel', [model('E1', 't-eksenel', { atex: true })])
    const k2 = kokBulucuPaketi([EKSENEL_ATEX, ASIT, EXP, B], TASLAK_BULUCU_VERISI, 'tr', ADRES)
    expect(k2?.isGrup['atex']).toBe('g-ticari')
    // Hiçbir hedefte ATEX'li model yoksa eski kural: ilk hedef türün grubu (iş yine bir gruba bağlanır, düşmez).
    const k3 = kokBulucuPaketi([EKSENEL, grup('g-asit', 'Asit', 'acid-resistant-fans', 't-asit2', [model('K2', 't-asit2'), model('K3', 't-asit2')]), B], TASLAK_BULUCU_VERISI, 'tr', ADRES)
    expect(k3?.isGrup['atex']).toBe('g-ticari')
  })

  it('birlesikGrup: sayımlar toplanır, tür adları birleşir', () => {
    const b = birlesikGrup([A, B])
    expect(b.modelSayisi).toBe(5)
    expect(b.turSayisi).toBe(2)
    expect(b.turAdlari).toEqual({ 't-asit': 'Ticari ve Endüstriyel Fanlar türü', 't-banyo': 'Konut Fanları türü' })
  })
})
