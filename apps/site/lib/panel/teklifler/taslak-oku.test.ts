import { describe, expect, it } from 'vitest'

import { taslakOku } from './taslak-oku'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

const T = '99999999-9999-4999-8999-999999999999'
const K = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const CARI = '11111111-1111-4111-8111-111111111111'
const YET = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const BEN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const URUN1 = 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1'
const URUN2 = 'c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2'
/** Mikrosaniyeli sürüm: JS Date bunu milisaniyede keserdi. */
const SURUM = '2027-01-01T12:00:00.123456+00:00'

const kalem = (urun: string, ad: string, sira: number, yama: Record<string, unknown> = {}): Record<string, unknown> => ({ product_id: urun, product_name: ad, qty: 2, unit_price: 100.5, tax_rate: 20, discount_rate: 0, line_no: sira, ...yama })
const teklif = (yama: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: T,
  status: 'draft',
  source: 'manual',
  cari_id: CARI,
  yetkili_id: YET,
  yer_id: null,
  sales_project_id: null,
  teklif_turu: 'servis',
  currency: 'USD',
  valid_until: '2027-01-30T21:30:00+00:00',
  updated_at: SURUM,
  venthub_quote_items: [kalem(URUN2, 'İkinci', 2), kalem(URUN1, 'Birinci', 1)],
  ...yama,
})
const veri = (t: Record<string, unknown> = teklif()) => ({
  venthub_quotes: [t],
  venthub_quote_assignments: [{ user_id: BEN }],
  products: [
    { id: URUN1, name: 'Birinci ürün', sku: 'B-1', brand: 'M', tax_rate: 20, stock_qty: 7 },
    { id: URUN2, name: 'İkinci ürün', sku: 'B-2', brand: 'M', tax_rate: 10, stock_qty: null },
  ],
})

describe('taslakOku', () => {
  it('kayıtlı taslağı açar: başlık, kalemler sırayla, sürüm METİN aynen, geçerlilik İstanbul gününe çevrilir, ürün kodu/stok eklenir', async () => {
    const sonuc = await taslakOku(sahteIstemci(veri()), K, T)
    expect(sonuc.ok).toBe(true)
    if (!sonuc.ok) return
    expect(sonuc.taslak.surum).toBe(SURUM)
    expect(sonuc.taslak).toMatchObject({ id: T, cariId: CARI, yetkiliId: YET, projeId: null, yerId: null, tur: 'servis', para: 'USD', sorumluId: BEN })
    // 30 Ocak 21:30 UTC = 31 Ocak 00:30 İstanbul.
    expect(sonuc.taslak.gecerlilikIso).toBe('2027-01-31')
    expect(sonuc.taslak.kalemler.map((k) => [k.ad, k.kod, k.stok, k.miktar, k.fiyat, k.kdv])).toEqual([
      ['Birinci', 'B-1', 7, 2, 100.5, 20],
      ['İkinci', 'B-2', null, 2, 100.5, 20],
    ])
  })

  it('belge teslim tarihi, resimleri gizle, kalem teslim tarihi ve bölüm etiketi okunur ve açılan taslağa dolar; sütunlar seçilir; yoksa null/boş (STS-174)', async () => {
    const istekler: KayitliIstek[] = []
    const dolu = teklif({
      teslim_tarihi: '2027-02-15',
      resimleri_gizle: true,
      venthub_quote_items: [kalem(URUN1, 'Birinci', 1, { teslim_tarihi: '2027-02-16', group_label: 'Mutfak egzozu' }), kalem(URUN2, 'İkinci', 2)],
    })
    const sonuc = await taslakOku(sahteIstemci(veri(dolu), istekler), K, T)
    expect(sonuc.ok).toBe(true)
    if (!sonuc.ok) return
    expect(sonuc.taslak).toMatchObject({ teslimIso: '2027-02-15', resimleriGizle: true })
    expect(sonuc.taslak.kalemler.map((k) => [k.ad, k.teslimIso, k.bolum])).toEqual([['Birinci', '2027-02-16', 'Mutfak egzozu'], ['İkinci', null, '']])
    const secim = istekler.find((i) => i.yol === 'venthub_quotes')?.sorgu.searchParams.get('select') ?? ''
    expect(secim).toContain('updated_at,teslim_tarihi,resimleri_gizle,venthub_quote_items(')
    expect(secim).toContain('line_no,teslim_tarihi,group_label)')
    const bos = await taslakOku(sahteIstemci(veri()), K, T)
    expect(bos.ok && bos.taslak.teslimIso).toBeNull()
    expect(bos.ok && bos.taslak.resimleriGizle).toBeNull()
  })

  it.each([
    ['belge teslim tarihi tarih değil', { teslim_tarihi: '15.02.2027' }],
    ['belge teslim tarihi 2000 öncesi', { teslim_tarihi: '1999-12-31' }],
    ['resimleri gizle mantıksal değil', { resimleri_gizle: 'evet' }],
    ['kalem teslim tarihi bozuk', { venthub_quote_items: [kalem(URUN1, 'Birinci', 1, { teslim_tarihi: 'yarın' })] }],
    ['kalem bölüm etiketi metin değil', { venthub_quote_items: [kalem(URUN1, 'Birinci', 1, { group_label: 5 })] }],
    ['kalem bölüm etiketi 100 karakterden uzun', { venthub_quote_items: [kalem(URUN1, 'Birinci', 1, { group_label: 'x'.repeat(101) })] }],
  ])('bozuk yeni alan sessizce düzeltilmez: %s → okunamadi', async (_ad, yama) => {
    expect(await taslakOku(sahteIstemci(veri(teklif(yama))), K, T)).toEqual({ ok: false, kod: 'okunamadi' })
  })

  it('sorgular kiracı ve kimlikle süzülür; kalemler AYNI istekte gelir (sürüm ve içerik aynı anlık görüntü); maliyet sütunu seçilmez', async () => {
    const istekler: KayitliIstek[] = []
    await taslakOku(sahteIstemci(veri(), istekler), K, T)
    const ilk = istekler.find((i) => i.yol === 'venthub_quotes')
    expect(ilk?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${K}`)
    expect(ilk?.sorgu.searchParams.get('id')).toBe(`eq.${T}`)
    expect(ilk?.sorgu.searchParams.get('select')).toContain('venthub_quote_items(')
    expect(ilk?.sorgu.searchParams.get('select')).not.toMatch(/cost|maliyet|\*/)
  })

  it('geçersiz kiracı → yetkisiz, geçersiz kimlik → dogrulama; ağa çıkılmaz', async () => {
    const istekler: KayitliIstek[] = []
    const c = sahteIstemci(veri(), istekler)
    expect(await taslakOku(c, null, T)).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await taslakOku(c, K, 'x')).toEqual({ ok: false, kod: 'dogrulama' })
    expect(istekler).toHaveLength(0)
  })

  it('olmayan ya da başka kiracının teklifi (süzgeç boş döner) → bulunamadi; RLS reddi → yetkisiz; ağ → ag', async () => {
    expect(await taslakOku(sahteIstemci({ venthub_quotes: [] }), K, T)).toEqual({ ok: false, kod: 'bulunamadi' })
    expect(await taslakOku(sahteIstemci({ venthub_quotes: { kod: '42501' } }), K, T)).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await taslakOku(sahteIstemci(veri(), [], true), K, T)).toEqual({ ok: false, kod: 'ag' })
  })

  it('taslak olmayan ya da elle açılmamış teklif açılmaz (taslak-degil)', async () => {
    expect(await taslakOku(sahteIstemci(veri(teklif({ status: 'sent' }))), K, T)).toEqual({ ok: false, kod: 'taslak-degil' })
    expect(await taslakOku(sahteIstemci(veri(teklif({ source: 'site' }))), K, T)).toEqual({ ok: false, kod: 'taslak-degil' })
  })

  it('bozuk satır sessizce düzeltilmez: tanınmayan tür/para, sayı olmayan fiyat, sorumlusuz teklif → okunamadi', async () => {
    expect(await taslakOku(sahteIstemci(veri(teklif({ teklif_turu: 'x' }))), K, T)).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await taslakOku(sahteIstemci(veri(teklif({ currency: 'GBP' }))), K, T)).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await taslakOku(sahteIstemci(veri(teklif({ venthub_quote_items: [kalem(URUN1, 'A', 1, { unit_price: null })] }))), K, T)).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await taslakOku(sahteIstemci({ ...veri(), venthub_quote_assignments: [] }), K, T)).toEqual({ ok: false, kod: 'okunamadi' })
  })

  it('silinmiş ürünün kalemi kayıtlı ad ve fiyatla gelir (kod boş, liste fiyatı yok)', async () => {
    const sonuc = await taslakOku(sahteIstemci({ ...veri(), products: [] }), K, T)
    expect(sonuc.ok && sonuc.taslak.kalemler[0]).toMatchObject({ ad: 'Birinci', kod: '', stok: null, listeTL: null, fiyat: 100.5 })
  })
})
