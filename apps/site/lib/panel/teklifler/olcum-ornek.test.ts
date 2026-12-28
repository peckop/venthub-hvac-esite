import { describe, expect, it } from 'vitest'

import { teklifSutunlari } from '@/components/panel/teklifler/tablo'
import { siralaKayit } from '@/lib/panel/liste/motor'

import { bugunGunu, gunuOku } from './gorunum'
import { teklifleriCoz } from './okuma'
import { OLCUM_TEKLIFLERI, OLCUM_SIMDI, olcumOkumasi } from './olcum-ornek'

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

  it('ölçüm örneğinde bütün kayıtlar aynı işletme günündedir (prototipte de hepsi ölçüm günü)', () => {
    const o = olcumOkumasi(false)
    if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
    expect(new Set(o.teklifler.map((t) => gunuOku(t.olusturma))).size).toBe(1)
  })
})
