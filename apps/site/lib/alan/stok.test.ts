// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import type { Sayisal } from './belge'
import {
  hareketDogrula,
  miktar,
  rezerve,
  tersKayit,
  urunSatirlari,
  type HareketGirdisi,
  type HareketOzeti,
  type StokAyari,
  type StokHareket,
  type StokRezervasyon,
} from './stok'

/**
 * ADM-16 dilim 3 · stok alanı (saf işlevler; kaynak tablolar stok_hareket ve stok_rezervasyon, ERP-2, ALT-276).
 * İki katman: A. elle çözülmüş sözleşme örnekleri; B. `__eslik__/stok.json` prototip eşliği (üretici `__eslik__/uret.mjs`, elle koşar).
 * Eşlikte bir vaka bir veri kümesi ve birden çok sorgudur (beklenen sonuç sorgu sırasıyla bir dizidir); karşılaştırma JSON eşdeğerliğiyle.
 * Stokun hareketlerden hesaplanması, hareketin silinmeyip ters kayıtla düzeltilmesi ve rezervasyonun ayrı tutulması kuralları prototipten aynen alınmıştır.
 */
interface Vaka<G, B> {
  girdi: G
  beklenen: B
}
interface Sorgu {
  sku: string
  depo?: string
}
interface EslikDosyasi {
  kaynak: string
  gruplar: {
    miktar: Vaka<{ hareketler: StokHareket[]; sorgular: Sorgu[] }, number[]>[]
    rezerve: Vaka<{ rezervasyonlar: StokRezervasyon[]; sorgular: Sorgu[] }, number[]>[]
    urunSatirlari: Vaka<
      {
        hareketler: StokHareket[]
        rezervasyonlar: StokRezervasyon[]
        kritik?: Record<string, Sayisal>
        depolar: (string | null)[]
        bugun: string
      },
      unknown[]
    >[]
    hareketDogrula: Vaka<{ hareketler: StokHareket[]; ayar: StokAyari; h: HareketGirdisi[] }, unknown[]>[]
    tersKayit: Vaka<{ h: StokHareket | null; bugun: string }, unknown>[]
  }
}

const eslik: EslikDosyasi = JSON.parse(
  readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '__eslik__', 'stok.json'), 'utf8'),
)
const jsonEsdeger = (x: unknown): unknown => JSON.parse(JSON.stringify(x))

const hareket = (o: Partial<StokHareket>, i = 1): StokHareket => ({
  id: 'h' + i,
  kod: 'SH' + String(i).padStart(4, '0'),
  tarih: '',
  tur: 'giris',
  neden: 'elle',
  sku: '',
  depo: '',
  hedef: '',
  miktar: 0,
  belge: '',
  ters: '',
  not: '',
  ...o,
})
const rezervasyon = (o: Partial<StokRezervasyon>, i = 1): StokRezervasyon => ({
  id: 'r' + i,
  sku: '',
  depo: '',
  miktar: 0,
  kaynak: '',
  bitis: '',
  durum: 'aktif',
  neden: '',
  not: '',
  ...o,
})

describe('stok alanı: sözleşme (elle çözülmüş örnekler)', () => {
  const H: HareketOzeti[] = [
    hareket({ sku: 'A', tur: 'giris', depo: 'd1', miktar: 100 }),
    hareket({ sku: 'A', tur: 'giris', depo: 'd2', miktar: 50 }),
    hareket({ sku: 'A', tur: 'cikis', depo: 'd1', miktar: 30 }),
    hareket({ sku: 'A', tur: 'transfer', depo: 'd1', hedef: 'd2', miktar: 20 }),
    hareket({ sku: 'B', tur: 'giris', depo: 'd1', miktar: '15.5' }),
    hareket({ sku: 'B', tur: 'cikis', depo: 'd1', miktar: '3' }),
    { ...hareket({ sku: 'D', depo: 'd1', miktar: 99 }), tur: 'sayim' },
    hareket({ sku: 'E', tur: 'giris', depo: 'd1', miktar: 'abc' }),
  ]

  it('miktar: giriş artırır, çıkış azaltır; depo verilmezse transfer net sıfırdır (100 + 50 - 30 = 120)', () => {
    expect(miktar(H, 'A')).toBe(120)
    expect(miktar(H, 'B')).toBe(12.5)
  })

  it('miktar: transfer çıkan depodan düşer, hedefe eklenir (d1: 100 - 30 - 20 = 50; d2: 50 + 20 = 70)', () => {
    expect(miktar(H, 'A', 'd1')).toBe(50)
    expect(miktar(H, 'A', 'd2')).toBe(70)
    expect(miktar(H, 'A', 'd3')).toBe(0)
  })

  it('miktar: bilinmeyen tür, sayı olmayan miktar ve olmayan ürün sıfır sayılır', () => {
    expect(miktar(H, 'D')).toBe(0)
    expect(miktar(H, 'E')).toBe(0)
    expect(miktar(H, 'YOK')).toBe(0)
    expect(miktar([], 'A')).toBe(0)
  })

  it('rezerve: yalnız aktif rezervasyonlar sayılır; depo verilirse yalnız o depo', () => {
    const R = [
      rezervasyon({ sku: 'A', depo: 'd1', miktar: 10 }),
      rezervasyon({ sku: 'A', depo: 'd2', miktar: 5 }),
      rezervasyon({ sku: 'A', depo: 'd1', miktar: 3, durum: 'dustu' }),
      rezervasyon({ sku: 'A', depo: 'd1', miktar: 4, durum: 'kullanildi' }),
      rezervasyon({ sku: 'B', depo: '', miktar: '4' }),
      rezervasyon({ sku: 'B', depo: 'd1', miktar: 'x' }),
    ]
    expect(rezerve(R, 'A')).toBe(15)
    expect(rezerve(R, 'A', 'd1')).toBe(10)
    expect(rezerve(R, 'A', 'd2')).toBe(5)
    expect(rezerve(R, 'B')).toBe(4)
    expect(rezerve(R, 'B', 'd1')).toBe(0)
    expect(rezerve([], 'A')).toBe(0)
  })

  it('ürün satırı: rezerve = ayrılan (eldeki stoktan karşılanan) + bekleyen (stok gelince karşılanacak talep); kullanılabilir = stok - rezerve', () => {
    // Z: stok 10 - 4 = 6; rezerve 20 → ayrılan 6, bekleyen 14, kullanılabilir -14; kritik 8 → altında; son hareket 10 Haziran, bugün 15 Haziran → 5 gün
    // K: yalnız kritik seviyesi tanımlı, hareketi yok
    expect(
      urunSatirlari({
        hareketler: [
          hareket({ sku: 'Z', tur: 'giris', depo: 'd1', miktar: 10, tarih: '2026-06-01' }, 1),
          hareket({ sku: 'Z', tur: 'cikis', depo: 'd1', miktar: 4, tarih: '2026-06-10' }, 2),
        ],
        rezervasyonlar: [rezervasyon({ sku: 'Z', depo: 'd1', miktar: 20 })],
        kritik: { Z: 8, K: 3 },
        bugun: '2026-06-15',
      }),
    ).toEqual([
      {
        sku: 'Z',
        miktar: 6,
        rezerve: 20,
        ayrilan: 6,
        bekleyen: 14,
        kullanilabilir: -14,
        kritik: 8,
        altinda: true,
        sonGiris: '2026-06-01',
        sonCikis: '2026-06-10',
        hareketsiz: 5,
      },
      {
        sku: 'K',
        miktar: 0,
        rezerve: 0,
        ayrilan: 0,
        bekleyen: 0,
        kullanilabilir: 0,
        kritik: 3,
        altinda: true,
        sonGiris: '',
        sonCikis: '',
        hareketsiz: null,
      },
    ])
  })

  it('ürün satırı: eksi stokta ayrılan sıfırdır; depo verilirse miktar ve rezerve o depodandır', () => {
    const satirlar = urunSatirlari({
      hareketler: [
        hareket({ sku: 'C', tur: 'cikis', depo: 'd1', miktar: 5, tarih: '2026-05-01' }, 1),
        hareket({ sku: 'C', tur: 'giris', depo: 'd2', miktar: 9, tarih: '2026-05-02' }, 2),
      ],
      rezervasyonlar: [rezervasyon({ sku: 'C', depo: 'd2', miktar: 2 }, 1)],
      depo: 'd1',
      bugun: '2026-06-15',
    })
    expect(satirlar).toHaveLength(1)
    expect(satirlar[0]).toMatchObject({ sku: 'C', miktar: -5, rezerve: 0, ayrilan: 0, bekleyen: 0, kullanilabilir: -5, kritik: null, altinda: false })
  })

  const taban = [
    hareket({ sku: 'A', tur: 'giris', depo: 'd1', miktar: 100 }, 1),
    hareket({ sku: 'A', tur: 'cikis', depo: 'd1', miktar: 30 }, 2),
    hareket({ sku: 'A', tur: 'giris', depo: 'd2', miktar: 10 }, 3),
  ] // A: d1 70, d2 10, toplam 80

  it('hareket doğrulama: miktar sıfırdan büyük sayı, ürün dolu olmalı', () => {
    const d = (h: HareketGirdisi) => hareketDogrula(h, taban, {})
    expect(d({ tur: 'giris', sku: 'A', depo: 'd1', miktar: 5 })).toEqual({ ok: true })
    expect(d({ tur: 'giris', sku: '', depo: 'd1', miktar: 5 })).toEqual({ ok: false, hata: 'miktar' })
    expect(d({ tur: 'giris', sku: 'A', depo: 'd1', miktar: 0 })).toEqual({ ok: false, hata: 'miktar' })
    expect(d({ tur: 'giris', sku: 'A', depo: 'd1', miktar: -3 })).toEqual({ ok: false, hata: 'miktar' })
    expect(d({ tur: 'giris', sku: 'A', depo: 'd1', miktar: 'abc' })).toEqual({ ok: false, hata: 'miktar' })
    expect(d({ tur: 'giris', sku: 'A', depo: 'd1' })).toEqual({ ok: false, hata: 'miktar' })
  })

  it('hareket doğrulama: ayar izin vermedikçe çıkış eldeki miktarı aşamaz; hata eldeki miktarı söyler', () => {
    const d = (h: HareketGirdisi, ayar: StokAyari) => hareketDogrula(h, taban, ayar)
    expect(d({ tur: 'cikis', sku: 'A', depo: 'd1', miktar: 70 }, {})).toEqual({ ok: true })
    expect(d({ tur: 'cikis', sku: 'A', depo: 'd1', miktar: 71 }, {})).toEqual({ ok: false, hata: 'eksi', mevcut: 70 })
    expect(d({ tur: 'cikis', sku: 'A', depo: 'd2', miktar: 11 }, {})).toEqual({ ok: false, hata: 'eksi', mevcut: 10 })
    expect(d({ tur: 'cikis', sku: 'A', depo: '', miktar: 81 }, {})).toEqual({ ok: false, hata: 'eksi', mevcut: 80 })
    expect(d({ tur: 'cikis', sku: 'A', depo: 'd1', miktar: 71 }, { eksi: true })).toEqual({ ok: true })
    expect(d({ tur: 'giris', sku: 'A', depo: 'd1', miktar: 1000 }, {})).toEqual({ ok: true })
  })

  it('hareket doğrulama: transferde hedef dolu ve kaynaktan farklı olmalı; kontrol sırası miktar, eksi, hedef', () => {
    const d = (h: HareketGirdisi, ayar: StokAyari = {}) => hareketDogrula(h, taban, ayar)
    expect(d({ tur: 'transfer', sku: 'A', depo: 'd1', hedef: 'd2', miktar: 70 })).toEqual({ ok: true })
    expect(d({ tur: 'transfer', sku: 'A', depo: 'd1', hedef: '', miktar: 10 })).toEqual({ ok: false, hata: 'hedef' })
    expect(d({ tur: 'transfer', sku: 'A', depo: 'd1', hedef: 'd1', miktar: 10 })).toEqual({ ok: false, hata: 'hedef' })
    expect(d({ tur: 'transfer', sku: 'A', depo: 'd1', hedef: '', miktar: 71 })).toEqual({ ok: false, hata: 'eksi', mevcut: 70 })
    expect(d({ tur: 'transfer', sku: 'A', depo: 'd1', hedef: '', miktar: 0 })).toEqual({ ok: false, hata: 'miktar' })
    expect(d({ tur: 'transfer', sku: 'A', depo: 'd1', hedef: '', miktar: 71 }, { eksi: true })).toEqual({ ok: false, hata: 'hedef' })
  })

  it('ters kayıt: giriş çıkışa, çıkış girişe döner; aynı ürün, depo, miktar ve belge; asıl kayda bağlanır', () => {
    expect(tersKayit(hareket({ sku: 'A', tur: 'giris', depo: 'd1', miktar: 10, neden: 'mal_kabul', belge: 'mal_kabul:b1' }), '2026-06-15')).toEqual({
      ok: true,
      hareket: {
        tarih: '2026-06-15',
        tur: 'cikis',
        neden: 'mal_kabul',
        sku: 'A',
        depo: 'd1',
        hedef: '',
        miktar: 10,
        belge: 'mal_kabul:b1',
        ters: 'h1',
        not: 'Ters kayıt: SH0001',
      },
    })
    const cikis = tersKayit(hareket({ sku: 'A', tur: 'cikis', depo: 'd1', miktar: 4, neden: 'sevk' }), '2026-06-15')
    expect(cikis).toMatchObject({ ok: true, hareket: { tur: 'giris', depo: 'd1', hedef: '' } })
  })

  it('ters kayıt: transferde yön değişir (kaynak ve hedef yer değiştirir)', () => {
    expect(tersKayit(hareket({ sku: 'A', tur: 'transfer', depo: 'd1', hedef: 'd2', miktar: 6, neden: 'transfer' }), '2026-06-15')).toMatchObject({
      ok: true,
      hareket: { tur: 'transfer', depo: 'd2', hedef: 'd1', miktar: 6 },
    })
  })

  it('ters kayıt: zaten düzeltilmiş hareket ya da olmayan hareket için hata yok', () => {
    expect(tersKayit(hareket({ sku: 'A', tur: 'giris', depo: 'd1', miktar: 10, ters: 'h9' }), '2026-06-15')).toEqual({ ok: false, hata: 'yok' })
    expect(tersKayit(null, '2026-06-15')).toEqual({ ok: false, hata: 'yok' })
    expect(tersKayit(undefined, '2026-06-15')).toEqual({ ok: false, hata: 'yok' })
  })
})

describe('stok alanı: prototiple eşlik (__eslik__/stok.json)', () => {
  it('eşlik dosyası beklenen boyuttadır (boş dosya yeşil sayılmaz)', () => {
    expect(eslik.kaynak).toBe('prototip _kart/stok.js, ADM-16')
    expect(eslik.gruplar.miktar.length).toBeGreaterThanOrEqual(10)
    expect(eslik.gruplar.rezerve.length).toBeGreaterThanOrEqual(8)
    expect(eslik.gruplar.urunSatirlari.length).toBeGreaterThanOrEqual(10)
    expect(eslik.gruplar.hareketDogrula.length).toBeGreaterThanOrEqual(3)
    expect(eslik.gruplar.tersKayit.length).toBeGreaterThanOrEqual(8)
    const sorguSayisi = eslik.gruplar.miktar.reduce((t, v) => t + v.girdi.sorgular.length, 0)
    expect(sorguSayisi).toBeGreaterThanOrEqual(300)
  })

  it('miktar', () => {
    eslik.gruplar.miktar.forEach((v, i) => {
      v.girdi.sorgular.forEach((q, j) => {
        expect(miktar(v.girdi.hareketler, q.sku, q.depo), `küme ${i} sorgu ${j}: ${JSON.stringify(q)}`).toBe(v.beklenen[j])
      })
    })
  })

  it('rezerve', () => {
    eslik.gruplar.rezerve.forEach((v, i) => {
      v.girdi.sorgular.forEach((q, j) => {
        expect(rezerve(v.girdi.rezervasyonlar, q.sku, q.depo), `küme ${i} sorgu ${j}: ${JSON.stringify(q)}`).toBe(v.beklenen[j])
      })
    })
  })

  it('urunSatirlari', () => {
    eslik.gruplar.urunSatirlari.forEach((v, i) => {
      v.girdi.depolar.forEach((depo, j) => {
        const sonuc = urunSatirlari({
          hareketler: v.girdi.hareketler,
          rezervasyonlar: v.girdi.rezervasyonlar,
          kritik: v.girdi.kritik,
          depo: depo ?? undefined,
          bugun: v.girdi.bugun,
        })
        expect(jsonEsdeger(sonuc), `küme ${i} depo ${String(depo)}`).toEqual(v.beklenen[j])
      })
    })
  })

  it('hareketDogrula', () => {
    eslik.gruplar.hareketDogrula.forEach((v, i) => {
      v.girdi.h.forEach((h, j) => {
        expect(hareketDogrula(h, v.girdi.hareketler, v.girdi.ayar), `küme ${i} hareket ${j}: ${JSON.stringify(h)}`).toEqual(v.beklenen[j])
      })
    })
  })

  it('tersKayit', () => {
    eslik.gruplar.tersKayit.forEach((v, i) => {
      expect(jsonEsdeger(tersKayit(v.girdi.h, v.girdi.bugun)), `vaka ${i}: ${JSON.stringify(v.girdi.h)}`).toEqual(v.beklenen)
    })
  })
})
