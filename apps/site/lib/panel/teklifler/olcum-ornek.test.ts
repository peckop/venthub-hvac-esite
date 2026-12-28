import { describe, expect, it } from 'vitest'

import { teklifSutunlari } from '@/components/panel/teklifler/tablo'
import { siralaKayit } from '@/lib/panel/liste/motor'

import { bugunGunu, gunuOku } from './gorunum'
import { teklifleriCoz } from './okuma'
import { OLCUM_TEKLIFLERI, OLCUM_SIMDI, olcumAdedi, olcumOkumasi } from './olcum-ornek'

/** Ölçüm örnek verisi Tasarım'ın tarifindeki 12 teklifle aynıdır; beklenen değerler tariften ELLE hesaplanmış sabitlerdir (koddan türetilmedi). */
describe('ölçüm örnek verisi (tarifteki 12 teklif)', () => {
  it('12 kayıt; 5 cari döner (A, B, F, G, H); durum sırası tarifteki gibi', () => {
    expect(OLCUM_TEKLIFLERI).toHaveLength(12)
    expect(OLCUM_TEKLIFLERI.map((r) => r.contact_name)).toEqual([
      'Örnek Firma A', 'Örnek Firma B', 'Örnek Firma F', 'Örnek Firma G', 'Örnek Firma H', 'Örnek Firma A', 'Örnek Firma B', 'Örnek Firma F', 'Örnek Firma G', 'Örnek Firma H', 'Örnek Firma A', 'Örnek Firma B',
    ])
    expect(OLCUM_TEKLIFLERI.map((r) => r.status)).toEqual(['draft', 'draft', 'draft', 'quoted', 'quoted', 'accepted', 'converted', 'rejected', 'cancelled', 'draft', 'quoted', 'quoted'])
  })

  it('tek satır "Kalem i", miktar 2+i, fiyat 1000*(i+1); net toplam 728.000 (Σ (2+i)·1000·(i+1), elle)', () => {
    for (const [i, r] of OLCUM_TEKLIFLERI.entries()) {
      const kalemler = r.venthub_quote_items as { product_name: string; qty: number; line_total: number }[]
      expect(kalemler).toHaveLength(1)
      expect(kalemler[0]?.product_name).toBe(`Kalem ${i}`)
      expect(kalemler[0]?.qty).toBe(2 + i)
      expect(kalemler[0]?.line_total).toBe((2 + i) * 1000 * (i + 1))
      expect(r.total_amount).toBe(kalemler[0]?.line_total)
    }
    expect(OLCUM_TEKLIFLERI.reduce((t, r) => t + Number(r.total_amount), 0)).toBe(728_000)
  })

  it('geçerlilik = bugün + (i-4)*3 gün (i=0: 12 gün önce, i=4: bugün, i=11: 21 gün sonra)', () => {
    const gun = (r: Record<string, unknown>): number => Math.round((Date.parse(String(r.valid_until)) - Date.parse(OLCUM_SIMDI.toISOString().slice(0, 10))) / 86_400_000)
    expect(OLCUM_TEKLIFLERI.map(gun)).toEqual([-12, -9, -6, -3, 0, 3, 6, 9, 12, 15, 18, 21])
  })

  it('üretimdeki çözücüden geçer; kâr ve proje boş (hücre "–"); yetkili kullanıcıda maliyetYetkisi açık', () => {
    const o = olcumOkumasi(false)
    expect(o.durum).toBe('tamam')
    if (o.durum !== 'tamam') return
    expect(o.teklifler).toHaveLength(12)
    expect(o.maliyetYetkisi).toBe(true)
    expect(o.teklifler.every((t) => t.maliyet?.kar === null && !t.projeBagli)).toBe(true)
    // Kalem 0: 2 adet x 1000 = 2.000 net, %20 KDV dahil 2.400 (elle).
    expect(o.teklifler[0]?.genel).toBe(2400)
  })

  it('yetkisiz okumada maliyetYetkisi kapalıdır', () => {
    const o = olcumOkumasi(false, false)
    expect(o.durum === 'tamam' && o.maliyetYetkisi).toBe(false)
  })

  it('sorumlu YALNIZ ölçüm örneğinde dolu: kayıt i için MD (ben), EY, MD (ben), AK döngüsü; gerçek okuma yolu (teklifleriCoz) sorumluyu hiç doldurmaz', () => {
    const o = olcumOkumasi(false)
    if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
    const harf = (ad: string): string => ad.split(' ').map((p) => p.charAt(0)).join('')
    expect(o.teklifler.map((t) => (t.sorumlu === null ? '–' : harf(t.sorumlu.ad)))).toEqual(['MD', 'EY', 'MD', 'AK', 'MD', 'EY', 'MD', 'AK', 'MD', 'EY', 'MD', 'AK'])
    expect(o.teklifler.map((t) => t.sorumlu?.ben === true)).toEqual([true, false, true, false, true, false, true, false, true, false, true, false])
    // Gerçek okumanın çözücüsü sorumluyu doldurmaz: `venthub_quotes.user_id` müşteri hesabıdır, sorumlu değildir.
    const gercek = teklifleriCoz(OLCUM_TEKLIFLERI)
    expect(gercek?.every((t) => t.sorumlu === null)).toBe(true)
  })

  it('zor kayıtlarda sorumlu yoktur (gerçek veri biçimi: hücre "–")', () => {
    const o = olcumOkumasi(false, true, true)
    if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
    expect(o.teklifler.slice(12).every((t) => t.sorumlu === null)).toBe(true)
  })

  it('Taslak grubunda tarih azalan sırası prototiple aynı: 0010, 0002, 0003, 0001 (gün eşitse oluşturma zamanı, yeni önce)', () => {
    const o = olcumOkumasi(false)
    if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
    const sutunlar = teklifSutunlari({ M: (a: string) => a, dil: 'tr', bugun: bugunGunu(OLCUM_SIMDI), maliyetYetkisi: true })
    const sirali = siralaKayit(
      o.teklifler.filter((t) => t.durum === 'taslak'),
      sutunlar,
      { id: 'tarih', yon: 'azalan' },
      'tr',
    )
    expect(sirali.map((t) => t.no)).toEqual(['TK20260010', 'TK20260002', 'TK20260003', 'TK20260001'])
  })

  // `?n=` (yalnız ölçüm yolu): sayfalama ölçmek için kayıt sayısını büyütür; 12 temel kayıt aynen kalır, kalanı döngüyle tamamlanır. Beklenen sayılar elle yazıldı.
  describe('?n= kayıt sayısı (olcumAdedi, olcumOkumasi 4. parametre)', () => {
    const kayitSayisi = (n?: number): number => {
      const o = olcumOkumasi(false, true, false, n)
      if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
      return o.teklifler.length
    }

    it('adres değeri: yok, boş, sayı olmayan, ondalık, eksi, 12 ve altı yok sayılır (null); sınır 500', () => {
      for (const ham of [undefined, '', 'abc', '60.5', '-5', '0', '12', '5', ' 60', '6e1', ['60', '70']]) expect(olcumAdedi(ham), String(ham)).toBeNull()
      expect(olcumAdedi('60')).toBe(60)
      expect(olcumAdedi('13')).toBe(13)
      expect(olcumAdedi('500')).toBe(500)
      expect(olcumAdedi('501')).toBe(500)
      expect(olcumAdedi('9999')).toBe(500)
      expect(olcumAdedi('99999999999999999999')).toBe(500)
    })

    it('n yok → 12; n=60 → 60; n=9999 → sınır 500; n=abc → 12 (adres değerinden)', () => {
      expect(kayitSayisi(olcumAdedi(undefined) ?? undefined)).toBe(12)
      expect(kayitSayisi(olcumAdedi('60') ?? undefined)).toBe(60)
      expect(kayitSayisi(olcumAdedi('9999') ?? undefined)).toBe(500)
      expect(kayitSayisi(olcumAdedi('abc') ?? undefined)).toBe(12)
    })

    it('ilk 12 kayıt değişmez (numara, durum, tutar); ek kayıtlar TK202613… ile devam eder, numaralar ve kimlikler tekil, tutarlar tarifin formülüyle', () => {
      const taban = olcumOkumasi(false)
      const buyuk = olcumOkumasi(false, true, false, 60)
      if (taban.durum !== 'tamam' || buyuk.durum !== 'tamam') throw new Error('örnek okuma yok')
      expect(buyuk.teklifler.slice(0, 12)).toEqual(taban.teklifler)
      expect(buyuk.teklifler.map((t) => t.no)[12]).toBe('TK20260013')
      expect(buyuk.teklifler.map((t) => t.no)[59]).toBe('TK20260060')
      expect(new Set(buyuk.teklifler.map((t) => t.no)).size).toBe(60)
      expect(new Set(buyuk.teklifler.map((t) => t.id)).size).toBe(60)
      // Kayıt 12: durum döngüsü başa döner (taslak), kalem "Kalem 12", miktar 14, birim 13.000 → net 182.000, KDV dahil 218.400 (elle).
      expect(buyuk.teklifler[12]?.durum).toBe('taslak')
      expect(buyuk.teklifler[12]?.genel).toBe(218_400)
      // 12 durumun hepsi büyük listede de çıkar (sayfalama + durum süzgeci ölçülebilsin).
      expect(new Set(buyuk.teklifler.map((t) => t.durum))).toEqual(new Set(taban.teklifler.map((t) => t.durum)))
    })

    it('ek kayıtlar da sorumlu döngüsünü ve aynı işletme gününü taşır; ?zor=1 ile birleşince zor kayıtlar sonda kalır (n + 6)', () => {
      const o = olcumOkumasi(false, true, true, 40)
      if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
      expect(o.teklifler).toHaveLength(46)
      expect(o.teklifler.slice(0, 40).every((t) => t.sorumlu !== null)).toBe(true)
      expect(o.teklifler.slice(40).every((t) => t.sorumlu === null)).toBe(true)
      expect(new Set(o.teklifler.slice(0, 40).map((t) => gunuOku(t.olusturma))).size).toBe(1)
      expect(o.teklifler[45]?.maliyet?.kar).toBe(-35)
    })

    it('boş hâl (?bos=1) n verilse de boştur', () => {
      const o = olcumOkumasi(true, true, false, 60)
      expect(o.durum === 'tamam' && o.teklifler.length).toBe(0)
    })
  })

  it('ölçüm örneğinde bütün kayıtlar aynı işletme günündedir (prototipte de hepsi ölçüm günü)', () => {
    const o = olcumOkumasi(false)
    if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
    expect(new Set(o.teklifler.map((t) => gunuOku(t.olusturma))).size).toBe(1)
  })
})
