import { describe, expect, it } from 'vitest'

import { adresiOku } from '@/lib/panel/liste/adres'
import { BOS_DURUM, type ListeDurumu } from '@/lib/panel/liste/tipler'

import { GORSEL_BOYUT, gorselSayfasi, gorselSayimlari, gorselSorgusuUret, modelAdi, satirKur, satirlariKur, secilenGorselKimligi } from './sorgu'
import { gorselSatiri } from './test-destek'
import type { GorselKaydi, GorselModeli, GorselSatiri } from './tipler'

/** Sahte kayıt: test-destek satırı → alan adlı kayıt. */
function kayit(n: number, ek: Partial<GorselKaydi> = {}): GorselKaydi {
  const h = gorselSatiri(n)
  return {
    id: String(h.id),
    modelId: String(h.model_id),
    yol: String(h.yol),
    fotoTuru: h.foto_turu === 'seri' ? 'seri' : 'model',
    sira: Number(h.sira),
    altTr: String(h.alt_tr),
    altEn: String(h.alt_en),
    durum: 'yayinda',
    olusturma: String(h.created_at),
    ...ek,
  }
}
const model = (n: number): GorselModeli => ({ id: `m-${n}`, sku: `SKU-${n}`, adTr: `Fan ${n}`, adEn: `Fan EN ${n}` })
const MODELLER = new Map<string, GorselModeli>(Array.from({ length: 7 }, (_, i) => [`m-${i + 1}`, model(i + 1)]))
const satirlar = (kayitlar: GorselKaydi[]): GorselSatiri[] => satirlariKur(kayitlar, MODELLER, 'tr')
const durum = (ek: Partial<ListeDurumu> = {}): ListeDurumu => ({ ...BOS_DURUM, ...ek })

describe('satirKur: kayıt + model → satır', () => {
  it('model varsa ad, kod ve ürün kartı adresi; adres sitenin çözücüsünden', () => {
    const s = satirKur(kayit(1), model(2), 'tr')
    expect(s.modelAdTr).toBe('Fan 2')
    expect(s.modelKodu).toBe('SKU-2')
    expect(s.kartAdresi).toBe('/tr/panel/urunler/SKU-2')
    expect(s.adres).toBe('https://medya.venthub.com.tr/katalog/foto-1.jpg')
    expect(s.dosyaAdi).toBe('foto-1.jpg')
  })

  it('model bulunamazsa ad, kod ve kart adresi null (uydurma yok); İngilizce adres /en', () => {
    const s = satirKur(kayit(1), undefined, 'en')
    expect([s.modelAdTr, s.modelAdEn, s.modelKodu, s.kartAdresi]).toEqual([null, null, null, null])
    expect(satirKur(kayit(1), model(1), 'en').kartAdresi).toBe('/en/panel/urunler/SKU-1')
  })

  it('çözülemeyen yolda adres null kalır (önizleme yerine boş kutu için)', () => {
    expect(satirKur(kayit(1, { yol: 'javascript:x' }), model(1), 'tr').adres).toBeNull()
    expect(satirKur(kayit(1, { yol: '' }), model(1), 'tr').adres).toBeNull()
  })

  it('modelAdi etkin dili izler; İngilizce adı yoksa Türkçeye düşer', () => {
    const s = satirKur(kayit(1), { id: 'm-9', sku: 'S', adTr: 'Fan', adEn: null }, 'en')
    expect(modelAdi(s, 'en')).toBe('Fan')
    expect(modelAdi(satirKur(kayit(1), model(1), 'en'), 'en')).toBe('Fan EN 1')
  })
})

describe('gorselSayimlari: alt metin eksik sayısı', () => {
  it('TR ya da EN boş olan görseller eksik sayılır; tür ve durum sayıları da tutulur', () => {
    const k = [kayit(1), kayit(2, { altTr: null }), kayit(3, { altEn: '  ' }), kayit(4, { altTr: null, altEn: null, fotoTuru: 'seri', durum: 'taslak' })]
    const s = gorselSayimlari(satirlar(k))
    expect(s.toplam).toBe(4)
    expect(s.altEksik).toBe(3)
    expect(s.altVar).toBe(1)
    // test-destek: n % 3 === 0 seri → 3. kayıt seri, 4. kayıt açıkça seri; 1. ve 2. model.
    expect(s.tur.seri).toBe(2)
    expect(s.tur.model).toBe(2)
    expect(s.durum.taslak).toBe(1)
    expect(s.durum.yayinda).toBe(3)
    expect(s.durum.arsiv).toBe(0)
  })

  it('kayıt yoksa hepsi sıfır', () => {
    expect(gorselSayimlari([])).toMatchObject({ toplam: 0, altEksik: 0, altVar: 0 })
  })
})

describe('gorselSayfasi: arama, süzgeç, sıralama, sayfalama', () => {
  const tum = satirlar(Array.from({ length: 123 }, (_, i) => kayit(i + 1, { altEn: i % 4 === 0 ? null : `Alt EN ${i + 1}` })))

  it('sayfa boyutu 50: 123 satır → 50/50/23; toplam bütün satırlar', () => {
    expect(GORSEL_BOYUT).toBe(50)
    const s1 = gorselSayfasi(tum, durum(), 'tr')
    expect(s1.satirlar).toHaveLength(50)
    expect(s1.toplam).toBe(123)
    expect(gorselSayfasi(tum, durum({ sayfa: 3 }), 'tr').satirlar).toHaveLength(23)
  })

  it('sayfa toplamı aşarsa son sayfa verilir; sayfa kimliği tekrarsız ve kararlı', () => {
    const s = gorselSayfasi(tum, durum({ sayfa: 99 }), 'tr')
    expect(s.sayfa).toBe(3)
    const bir = gorselSayfasi(tum, durum({ sayfa: 1 }), 'tr').satirlar.map((x) => x.id)
    expect(gorselSayfasi(tum, durum({ sayfa: 1 }), 'tr').satirlar.map((x) => x.id)).toEqual(bir)
    const hepsi = [1, 2, 3].flatMap((p) => gorselSayfasi(tum, durum({ sayfa: p }), 'tr').satirlar.map((x) => x.id))
    expect(new Set(hepsi).size).toBe(123)
  })

  it('varsayılan sıra en yeni yüklenen üstte; sıra sütunu ve model sütunu yön alır', () => {
    const t = gorselSayfasi(tum, durum(), 'tr').satirlar.map((x) => Date.parse(x.olusturma))
    expect(t).toEqual([...t].sort((a, b) => b - a))
    const sira = gorselSayfasi(tum, durum({ sira: { id: 'sira', yon: 'artan' } }), 'tr').satirlar.map((x) => x.sira)
    expect(sira).toEqual([...sira].sort((a, b) => a - b))
    const ad = gorselSayfasi(tum, durum({ sira: { id: 'model', yon: 'azalan' } }), 'tr').satirlar.map((x) => x.modelAdTr ?? '')
    expect(ad).toEqual([...ad].sort((a, b) => b.localeCompare(a, 'tr', { numeric: true })))
  })

  it('bilinmeyen sıralama sütunu yok sayılır (varsayılan sıra)', () => {
    const a = gorselSayfasi(tum, durum({ sira: { id: 'yol; drop table', yon: 'artan' } }), 'tr').satirlar.map((x) => x.id)
    expect(a).toEqual(gorselSayfasi(tum, durum(), 'tr').satirlar.map((x) => x.id))
  })

  it('arama: model adı, model kodu, alt metin (TR/EN) ve dosya adı; büyük-küçük harf fark etmez', () => {
    expect(gorselSayfasi(tum, durum({ arama: 'FOTO-17.JPG' }), 'tr').toplam).toBe(1)
    expect(gorselSayfasi(tum, durum({ arama: 'alt en 120' }), 'tr').toplam).toBe(1)
    expect(gorselSayfasi(tum, durum({ arama: 'sku-3' }), 'tr').toplam).toBe(tum.filter((s) => s.modelKodu === 'SKU-3').length)
    expect(gorselSayfasi(tum, durum({ arama: 'fan 5' }), 'tr').toplam).toBeGreaterThan(0)
    expect(gorselSayfasi(tum, durum({ arama: 'hiç-böyle-bir-şey-yok' }), 'tr').toplam).toBe(0)
  })

  it('süzgeçler: tür, alt metin eksik/var, durum; birlikte kesişir; geçersiz değer yok sayılır', () => {
    const eksik = gorselSayfasi(tum, durum({ suzgec: { alt: 'eksik' } }), 'tr')
    expect(eksik.toplam).toBe(tum.filter((s) => s.altEn === null).length)
    const var_ = gorselSayfasi(tum, durum({ suzgec: { alt: 'var' } }), 'tr')
    expect(var_.toplam + eksik.toplam).toBe(123)
    const seri = gorselSayfasi(tum, durum({ suzgec: { tur: 'seri' } }), 'tr')
    expect(seri.satirlar.every((s) => s.fotoTuru === 'seri')).toBe(true)
    expect(gorselSayfasi(tum, durum({ suzgec: { tur: 'seri', alt: 'eksik' } }), 'tr').toplam).toBe(tum.filter((s) => s.fotoTuru === 'seri' && s.altEn === null).length)
    expect(gorselSayfasi(tum, durum({ suzgec: { tur: 'hepsi-degil', alt: 'ne' } }), 'tr').toplam).toBe(123)
    expect(gorselSayfasi(satirlar([kayit(1, { durum: 'taslak' }), kayit(2)]), durum({ suzgec: { durum: 'taslak' } }), 'tr').toplam).toBe(1)
  })

  it('adresten gelen durum (lk- parametreleri) aynı sonucu verir', () => {
    const d = adresiOku('lk-s-alt=eksik&lk-p=2')
    expect(gorselSayfasi(tum, d, 'tr').sayfa).toBe(1)
    expect(gorselSayfasi(tum, d, 'tr').toplam).toBe(tum.filter((s) => s.altEn === null).length)
  })
})

describe('adres parametreleri', () => {
  const ID = '00000000-0000-4000-8000-000000000001'

  it('gorselSorgusuUret yalnız lk- parametrelerini ve geçerli gorsel kimliğini taşır', () => {
    expect(gorselSorgusuUret({ 'lk-q': 'fan', gorsel: ID, baska: 'x', 'lk-p': ['2', '3'] })).toBe(`lk-q=fan&gorsel=${ID}&lk-p=2`)
    expect(gorselSorgusuUret({ gorsel: 'uuid-degil' })).toBe('')
    expect(gorselSorgusuUret(undefined)).toBe('')
  })

  it('secilenGorselKimligi: geçerli UUID ise kimlik, değilse null (hiçbir şey seçilmez)', () => {
    expect(secilenGorselKimligi(`gorsel=${ID}`)).toBe(ID)
    expect(secilenGorselKimligi(`?gorsel=${ID}&lk-q=a`)).toBe(ID)
    expect(secilenGorselKimligi('gorsel=1; drop')).toBeNull()
    expect(secilenGorselKimligi('')).toBeNull()
  })
})
