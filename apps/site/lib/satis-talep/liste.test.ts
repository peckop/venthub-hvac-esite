import { describe, expect, it } from 'vitest'
import {
  BOS_SUZGEC,
  TALEP_DURUMLARI,
  VARSAYILAN_DURUM,
  durumTohumla,
  SAYFA_BOYUTU,
  VARSAYILAN_SIRA,
  aramaMetni,
  sayfala,
  sayilar,
  siraDegistir,
  sirala,
  suz,
  talepKaydi,
  urunKalemleri,
  type TalepKaydi,
} from './liste'
import type { SatisTalepSatiri } from './tipler'

function satir(ek: Partial<SatisTalepSatiri> = {}): SatisTalepSatiri {
  return {
    ad: 'Ayşe Yılmaz', bildirim_durumu: 'beklemede', created_at: '2026-12-20T10:00:00Z', donus_kanallari: [], durum: 'alindi', ek_not: null,
    eposta: 'ayse@ornek.test', firma: 'Örnek Mekanik', id: '11111111-2222-3333-4444-555555555555', ihtiyac: null, il: null, kaynak: 'site', kullanici_id: null,
    kvkk_aydinlatma_surumu: 'v1', kvkk_onay_zamani: '2026-12-20T10:00:00Z', montaj: null, muadil: null,
    pazarlama_izni: false, pazarlama_izni_at: null, pazarlama_izni_dil: null, pazarlama_izni_geri_alindi_at: null, pazarlama_izni_metin_surumu: null, proje_adi: null, proje_durumu: null,
    red_nedeni: null, rol: null, saklama_bitis: '2027-12-20T10:00:00Z', sektorler: [], siklik: null, teknik: null, telefon: null, tenant_id: 't',
    tur: 'teklif', urunler: [], yol: 'a', zaman: null, ...ek,
  }
}
const k = (ek: Partial<SatisTalepSatiri> = {}): TalepKaydi => talepKaydi(satir(ek))

describe('talepKaydi', () => {
  it('referans id son 8 hane büyük harf; kiracı, KVKK ve bildirim alanları istemci kaydına GİRMEZ', () => {
    const kayit = k()
    expect(kayit.no).toBe('55555555')
    const anahtarlar = Object.keys(kayit)
    for (const yasak of ['tenant_id', 'tenantId', 'kvkk_onay_zamani', 'saklama_bitis', 'bildirim_durumu', 'kvkk_aydinlatma_surumu']) expect(anahtarlar).not.toContain(yasak)
  })
  it('ürün satırları: ad yoksa SKU, bozuk eleman düşer, adet yoksa 1', () => {
    expect(urunKalemleri([{ sku: 'A1', adet: 3, ad: 'Fan' }, { sku: 'B2' }, 5, null, { x: 1 }])).toEqual([
      { ad: 'Fan', sku: 'A1', adet: 3 },
      { ad: 'B2', sku: 'B2', adet: 1 },
    ])
    expect(urunKalemleri({ sku: 'x' })).toEqual([])
  })
  it('teknik: sayı ve metin okunur, boş nesne null', () => {
    expect(k({ teknik: { debi: 500, basinc: '120', ses: 'normal' } }).teknik).toEqual({ debi: '500', basinc: '120', ses: 'normal' })
    expect(k({ teknik: {} }).teknik).toBeNull()
    expect(k({ teknik: null }).teknik).toBeNull()
  })
})

describe('süzgeç ve arama', () => {
  const liste = [
    k({ id: 'a-00000001', ad: 'Ali', durum: 'alindi', kaynak: 'site', tur: 'teklif', urunler: [{ sku: 'FAN-1', ad: 'Aksiyel Fan', adet: 2 }] }),
    k({ id: 'a-00000002', ad: 'Veli', durum: 'reddedildi', kaynak: 'telefon', tur: 'geri-arama', firma: 'İSTANBUL Isı' }),
    k({ id: 'a-00000003', ad: 'Can', durum: 'alindi', kaynak: 'site', tur: 'geri-arama', eposta: 'CAN@Ornek.test' }),
  ]
  it('durum, kaynak ve tür birlikte VE ile uygulanır', () => {
    expect(suz(liste, { ...BOS_SUZGEC, durum: 'alindi' }).map((x) => x.ad)).toEqual(['Ali', 'Can'])
    expect(suz(liste, { ...BOS_SUZGEC, durum: 'alindi', tur: 'geri-arama' }).map((x) => x.ad)).toEqual(['Can'])
    expect(suz(liste, { ...BOS_SUZGEC, kaynak: 'telefon' }).map((x) => x.ad)).toEqual(['Veli'])
  })
  it('arama: büyük-küçük harf duyarsız (Türkçe İ/ı dahil); no, ad, e-posta, firma, ürün adı ve SKU', () => {
    expect(suz(liste, { ...BOS_SUZGEC, arama: 'istanbul' }).map((x) => x.ad)).toEqual(['Veli'])
    expect(suz(liste, { ...BOS_SUZGEC, arama: 'can@ornek' }).map((x) => x.ad)).toEqual(['Can'])
    expect(suz(liste, { ...BOS_SUZGEC, arama: 'aksiyel' }).map((x) => x.ad)).toEqual(['Ali'])
    expect(suz(liste, { ...BOS_SUZGEC, arama: 'fan-1' }).map((x) => x.ad)).toEqual(['Ali'])
    expect(suz(liste, { ...BOS_SUZGEC, arama: '00000002' }).map((x) => x.ad)).toEqual(['Veli'])
    expect(suz(liste, { ...BOS_SUZGEC, arama: '  ' })).toHaveLength(3)
    expect(aramaMetni(liste[0]!)).toContain('aksiyel fan')
  })
  it('sayılar: her kümenin sayısı kendi süzgeci hariç öteki süzgeçlerle', () => {
    const s = sayilar(liste, { ...BOS_SUZGEC, durum: 'alindi', tur: 'geri-arama' })
    expect(s.toplam).toBe(2)
    expect(s.durum).toEqual({ alindi: 1, reddedildi: 1 })
    expect(s.tur).toEqual({ teklif: 1, 'geri-arama': 1 })
    expect(s.kaynak).toEqual({ site: 1 })
  })
})

describe('sıralama ve sayfalama', () => {
  const a = k({ id: 'x-aaaaaaa1', created_at: '2026-12-01T00:00:00Z', urunler: [{ sku: '1', adet: 1 }] })
  const b = k({ id: 'x-aaaaaaa2', created_at: '2026-12-03T00:00:00Z', urunler: [] })
  const c = k({ id: 'x-aaaaaaa3', created_at: '2026-12-02T00:00:00Z', urunler: [{ sku: '1', adet: 1 }, { sku: '2', adet: 1 }] })
  it('varsayılan tarih azalan', () => {
    expect(VARSAYILAN_SIRA).toEqual({ id: 'tarih', yon: 'azalan' })
    expect(sirala([a, b, c], VARSAYILAN_SIRA).map((x) => x.id)).toEqual([b.id, c.id, a.id])
  })
  it('ürün sayısına göre ve yön çevirme', () => {
    expect(sirala([a, b, c], { id: 'urun', yon: 'azalan' }).map((x) => x.id)).toEqual([c.id, a.id, b.id])
    expect(sirala([a, b, c], { id: 'urun', yon: 'artan' }).map((x) => x.id)).toEqual([b.id, a.id, c.id])
    expect(siraDegistir(VARSAYILAN_SIRA, 'tarih')).toEqual({ id: 'tarih', yon: 'artan' })
    expect(siraDegistir(VARSAYILAN_SIRA, 'urun')).toEqual({ id: 'urun', yon: 'azalan' })
  })
  it('girdiyi bozmaz (kopya sıralar)', () => {
    const girdi = [a, b, c]
    sirala(girdi, VARSAYILAN_SIRA)
    expect(girdi.map((x) => x.id)).toEqual([a.id, b.id, c.id])
  })
  it('sayfalama: sınır, taşan sayfa, boş liste', () => {
    const yuz = Array.from({ length: 120 }, (_, i) => i)
    expect(sayfala(yuz, 1).satirlar).toHaveLength(SAYFA_BOYUTU)
    expect(sayfala(yuz, 3).satirlar).toHaveLength(20)
    expect(sayfala(yuz, 9).sayfa).toBe(3)
    expect(sayfala(yuz, 0).sayfa).toBe(1)
    expect(sayfala([], 5)).toEqual({ sayfa: 1, satirlar: [] })
  })
})

describe('durumTohumla (açılış durum süzgeci)', () => {
  it('sorguda durum yoksa verilen kod yazılır; öteki lk- parametreleri korunur', () => {
    expect(durumTohumla('', 'alindi')).toBe('lk-s-durum=alindi')
    const sonuc = new URLSearchParams(durumTohumla('lk-s-tur=teklif&lk-o=tarih%3Aartan', 'alindi'))
    expect(sonuc.get('lk-s-durum')).toBe('alindi')
    expect(sonuc.get('lk-s-tur')).toBe('teklif')
    expect(sonuc.get('lk-o')).toBe('tarih:artan')
  })

  it('adreste durum varsa sorgu AYNEN döner (adres her şeyden önce gelir)', () => {
    expect(durumTohumla('lk-s-durum=reddedildi', 'alindi')).toBe('lk-s-durum=reddedildi')
  })

  it('boş değerli durum parametresi "yok" sayılır', () => {
    expect(durumTohumla('lk-s-durum=', 'kapandi')).toBe('lk-s-durum=kapandi')
  })

  it('varsayılan durum "Yeni" (alindi) ve geçerli durum kümesindedir', () => {
    expect(VARSAYILAN_DURUM).toBe('alindi')
    expect(TALEP_DURUMLARI).toContain(VARSAYILAN_DURUM)
  })
})
