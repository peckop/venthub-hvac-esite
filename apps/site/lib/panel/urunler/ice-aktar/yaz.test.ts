import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { ARDISIK_AG_UST, parcayiYaz, satirlariYaz, yalnizGecersizRapor, yazimSatirlari } from './yaz'
import { YAZIM_PARCA_UST, type YazimSatiri } from './yaz-tipleri'

/**
 * URN-409 Dilim B: içe aktarma yazma çekirdeği. Ağ yok, CANLI VERİTABANI YOK: Supabase istemcisi sahte; her RPC çağrısı kaydedilir.
 * Satır satır yazma, kaynak kuralı (UnoPIM yalnız durum), damga ile çakışma denetimi, hata eşleme, dur kuralları ve sızıntı burada.
 */
const KIRACI = '11111111-1111-4111-8111-111111111111'
const SERI = '22222222-2222-4222-8222-222222222222'
const DAMGA = '2026-12-24T22:15:03.123456+00:00'
const YENI_DAMGA = '2026-12-26T10:00:00.654321+00:00'

interface Urun {
  id: string
  kaynak: 'panel' | 'unopim'
  durum?: 'taslak' | 'yayinda' | 'arsiv'
  ad?: string
  teknik?: Record<string, unknown>
}
interface Yanit {
  data?: unknown
  error?: { code?: string; message?: string } | null
}
interface Cagri {
  ad: string
  arg: Record<string, unknown>
}

const kimlik = (n: number): string => `33333333-3333-4333-8333-${String(n).padStart(12, '0')}`

function istemci(o: { urunler?: Record<string, Urun>; yaz?: (ad: string, arg: Record<string, unknown>, sira: number) => Yanit | Error }): {
  supabase: SupabaseClient<Database>
  cagrilar: Cagri[]
  yazmalar: () => Cagri[]
} {
  const cagrilar: Cagri[] = []
  let yazSirasi = 0
  const urunler = o.urunler ?? {}
  const rpc = vi.fn(async (ad: string, arg: Record<string, unknown>) => {
    cagrilar.push({ ad, arg })
    if (ad === 'katalog_panel_model_liste') {
      const u = urunler[String(arg.p_ara)]
      if (u === undefined) return { data: { toplam: 0, sayfa: 1, boyut: 200, satirlar: [] }, error: null }
      const satir = { id: u.id, sku: arg.p_ara, model_kodu: arg.p_ara, ad_tr: u.ad ?? 'Fan', ad_en: 'Fan EN', aile_id: SERI, aile_ad_tr: 'Lineo', marka_ad: 'Vortice', durum: u.durum ?? 'yayinda', teklif_modu: false, kdv_orani: 20, kaynak: u.kaynak, guncelleme: DAMGA, gorsel_sayisi: 0, stok_adedi: null, fiyat: null }
      return { data: { toplam: 1, sayfa: 1, boyut: 200, satirlar: [satir] }, error: null }
    }
    if (ad === 'katalog_panel_model_oku') {
      const sku = Object.keys(urunler).find((k) => urunler[k]?.id === arg.p_id)
      const u = sku === undefined ? undefined : urunler[sku]
      if (sku === undefined || u === undefined) return { data: null, error: null }
      return {
        data: { id: u.id, tenant_id: KIRACI, aile_id: SERI, sku, model_kodu: sku, ad_tr: u.ad ?? 'Fan', ad_en: 'Fan EN', kisa_aciklama_tr: null, kisa_aciklama_en: null, teknik: u.teknik ?? {}, ekstra: null, durum: u.durum ?? 'yayinda', teklif_modu: false, kdv_orani: 20, kaynak: u.kaynak, slug_en: 'fan-en', updated_at: DAMGA },
        error: null,
      }
    }
    if (ad === 'katalog_urun_ekle' || ad === 'katalog_urun_guncelle') {
      const varsayilan: Yanit = { data: { id: kimlik(99), sku: ad === 'katalog_urun_ekle' ? (arg.p_satir as Record<string, unknown>).sku : 'X', updated_at: YENI_DAMGA, islem: ad === 'katalog_urun_ekle' ? 'ekle' : 'guncelle' } }
      const y = o.yaz?.(ad, arg, yazSirasi++) ?? varsayilan
      if (y instanceof Error) throw y
      return { data: y.data ?? null, error: y.error ?? null }
    }
    return { data: null, error: null }
  })
  const yazmalar = (): Cagri[] => cagrilar.filter((c) => c.ad === 'katalog_urun_ekle' || c.ad === 'katalog_urun_guncelle')
  return { supabase: { rpc } as never, cagrilar, yazmalar }
}

const yeni = (satirNo: number, kod: string, ek: Partial<Extract<YazimSatiri, { tur: 'yeni' }>> = {}): YazimSatiri => ({ tur: 'yeni', satirNo, kod, ad: `Model ${kod}`, seriId: SERI, teknik: {}, sitede: null, teslim: null, ...ek })
const guncel = (satirNo: number, kod: string, ek: Partial<Extract<YazimSatiri, { tur: 'guncel' }>> = {}): YazimSatiri => ({ tur: 'guncel', satirNo, kod, ad: null, sitede: null, teknik: {}, teslim: null, beklenen: null, ...ek })
const hataYaniti = (code: string, message = 'ham sql ayrintisi tenant=' + KIRACI): Yanit => ({ error: { code, message } })
const eklendi = (sku: string): Yanit => ({ data: { id: kimlik(1), sku, updated_at: YENI_DAMGA, islem: 'ekle' } })

describe('yeni satır: katalog_urun_ekle', () => {
  it('var olan seriye eklenir: sku, aile_id, ad_tr, durum taslak; kaynak ve kiracı gövdede yok', async () => {
    const k = istemci({})
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'FAN-1')])
    expect(r).toMatchObject({ eklenen: 1, guncellenen: 0, degismeyen: 0, hatalar: [], yazilanSatirlar: [2] })
    expect(k.yazmalar()).toHaveLength(1)
    const arg = k.yazmalar()[0]?.arg as { p_tenant_id: string; p_satir: Record<string, unknown> }
    expect(arg.p_tenant_id).toBe(KIRACI)
    expect(arg.p_satir).toMatchObject({ sku: 'FAN-1', aile_id: SERI, ad_tr: 'Model FAN-1', durum: 'taslak', model_kodu: 'FAN-1' })
    for (const yasak of ['kaynak', 'tenant_id', 'id', 'created_at', 'updated_at', 'fiyat', 'stok']) expect(Object.hasOwn(arg.p_satir, yasak), yasak).toBe(false)
  })

  it('yeni seri gerektiren satır YAZILMAZ (seri açan işlev yok): hata yeni-seri, RPC yok, kalan satır yazılır', async () => {
    const k = istemci({})
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'A', { seriId: null }), yeni(3, 'B')])
    expect(r.hatalar).toEqual([{ satirNo: 2, kod: 'A', hata: 'yeni-seri' }])
    expect(r).toMatchObject({ eklenen: 1, yazilanSatirlar: [3] })
    expect(k.yazmalar()).toHaveLength(1)
  })

  it('kod zaten var (23505 sku zaten var): yalnız o satır "var" hatası; sunucu metni sonuçta YOK', async () => {
    const k = istemci({ yaz: (_ad, _arg, sira) => (sira === 0 ? hataYaniti('23505', 'katalog_urun_ekle: sku zaten var: FAN-1') : eklendi('FAN-2')) })
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'FAN-1'), yeni(3, 'FAN-2')])
    expect(r.hatalar).toEqual([{ satirNo: 2, kod: 'FAN-1', hata: 'var' }])
    expect(r).toMatchObject({ eklenen: 1, yazilanSatirlar: [3] })
    expect(JSON.stringify(r)).not.toContain('ham sql')
    expect(JSON.stringify(r)).not.toContain(KIRACI)
  })
})

describe('teslim günü yazılır (URN-409)', () => {
  it('yeni satır: teslim p_satir.teslim_gun olarak gider (0 da değerdir); boşsa alan hiç gönderilmez', async () => {
    const k = istemci({})
    await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'A', { teslim: 0 }), yeni(3, 'B', { teslim: 30 }), yeni(4, 'C')])
    const satirlar = k.yazmalar().map((c) => (c.arg as { p_satir: Record<string, unknown> }).p_satir)
    expect(satirlar[0]?.teslim_gun).toBe(0)
    expect(satirlar[1]?.teslim_gun).toBe(30)
    expect(Object.hasOwn(satirlar[2] ?? {}, 'teslim_gun')).toBe(false)
  })

  it('güncel panel satırı: teslim p_alanlar.teslim_gun olarak gider; boş (null) teslim değişiklik sayılmaz', async () => {
    const urunler: Record<string, Urun> = { 'FAN-1': { id: kimlik(1), kaynak: 'panel', durum: 'yayinda', ad: 'Aynı', teknik: {} } }
    const k = istemci({ urunler })
    await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { ad: 'Aynı', teslim: 21 })])
    expect((k.yazmalar()[0]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ teslim_gun: 21 })
    const k2 = istemci({ urunler })
    const r = await satirlariYaz(k2.supabase, KIRACI, [guncel(2, 'FAN-1', { ad: 'Aynı', teslim: null })])
    expect(r).toMatchObject({ degismeyen: 1 })
    expect(k2.yazmalar()).toHaveLength(0)
  })

  it('UnoPIM ürününde de teslim yazılır (durum, teklif modu, KDV ile birlikte firmaya aittir); ad ve teknik gitmez', async () => {
    const k = istemci({ urunler: { 'FAN-1': { id: kimlik(1), kaynak: 'unopim', durum: 'yayinda', teknik: {} } } })
    await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { ad: 'Başka ad', teslim: 10, teknik: { debi: 99 } })])
    expect((k.yazmalar()[0]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ teslim_gun: 10 })
  })
})

describe('güncel satır: katalog_urun_guncelle', () => {
  it('elle eklenen ürün: ad, durum (sitede hayır → taslak) ve kartta olan teknik anahtar; damga sunucuda okunur ve beklenen olarak gider', async () => {
    const urunler: Record<string, Urun> = { 'FAN-1': { id: kimlik(1), kaynak: 'panel', durum: 'yayinda', ad: 'Eski ad', teknik: { debi: [1250, 'm3/h'], ip: 'IP44' } } }
    const k = istemci({ urunler })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { ad: 'Yeni ad', sitede: false, teknik: { debi: 1500 } })])
    expect(r).toMatchObject({ guncellenen: 1, hatalar: [], atlananTeknik: 0, yazilanSatirlar: [2] })
    expect(k.yazmalar()[0]).toEqual({
      ad: 'katalog_urun_guncelle',
      arg: { p_tenant_id: KIRACI, p_id: kimlik(1), p_alanlar: { durum: 'taslak', ad_tr: 'Yeni ad', teknik: { debi: [1500, 'm3/h'] } }, p_beklenen_guncelleme: DAMGA },
    })
  })

  it('UnoPIM ürünü (kaynak sunucuda okunur, istemci beyanı yok): yalnız durum yazılır; ad ve teknik gitmez', async () => {
    const k = istemci({ urunler: { 'FAN-1': { id: kimlik(1), kaynak: 'unopim', durum: 'yayinda', teknik: { debi: [1250, 'm3/h'] } } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { ad: 'Başka ad', sitede: false, teknik: { debi: 99 } })])
    expect(r).toMatchObject({ guncellenen: 1, hatalar: [], atlananTeknik: 0 })
    expect((k.yazmalar()[0]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ durum: 'taslak' })
  })

  it('değişen alan yoksa RPC çağrılmaz ve satır "değişmedi" sayılır', async () => {
    const k = istemci({ urunler: { 'FAN-1': { id: kimlik(1), kaynak: 'panel', durum: 'yayinda', ad: 'Aynı', teknik: { debi: [1250, 'm3/h'] } } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { ad: 'Aynı', sitede: true, teknik: { debi: 1250 } })])
    expect(r).toMatchObject({ eklenen: 0, guncellenen: 0, degismeyen: 1, hatalar: [], yazilanSatirlar: [2] })
    expect(k.yazmalar()).toHaveLength(0)
  })

  it('kartta olmayan teknik anahtar atlanır ve SAYILIR (görünür uyarı); satırın kalanı yazılır', async () => {
    const k = istemci({ urunler: { 'FAN-1': { id: kimlik(1), kaynak: 'panel', ad: 'Eski', teknik: { debi: [1250, 'm3/h'] } } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { ad: 'Yeni', teknik: { yok: 5, debi: 1300 } })])
    expect(r).toMatchObject({ guncellenen: 1, atlananTeknik: 1 })
    expect((k.yazmalar()[0]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ ad_tr: 'Yeni', teknik: { debi: [1300, 'm3/h'] } })
  })

  it('kayıt yok: "yok" hatası, yazma RPC yok', async () => {
    const k = istemci({})
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'YOK-1', { sitede: true })])
    expect(r.hatalar).toEqual([{ satirNo: 2, kod: 'YOK-1', hata: 'yok' }])
    expect(k.yazmalar()).toHaveLength(0)
  })

  it('eski sürüm (VH409) yalnız o satırı düşürür; sonraki satır yazılır (satır satır, hep-ya-hiç DEĞİL)', async () => {
    const urunler: Record<string, Urun> = { A: { id: kimlik(1), kaynak: 'panel', ad: 'a' }, B: { id: kimlik(2), kaynak: 'panel', ad: 'b' } }
    const k = istemci({ urunler, yaz: (_ad, _arg, sira) => (sira === 0 ? hataYaniti('VH409') : { data: { id: kimlik(2), sku: 'B', updated_at: YENI_DAMGA, islem: 'guncelle' } }) })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'A', { ad: 'a2' }), guncel(3, 'B', { ad: 'b2' })])
    expect(r.hatalar).toEqual([{ satirNo: 2, kod: 'A', hata: 'eski' }])
    expect(r).toMatchObject({ guncellenen: 1, yazilanSatirlar: [3] })
  })
})

describe('yeni satırın teknik değeri ve "sitede evet" isteği SESSİZ düşmez (URN-409 düzeltme)', () => {
  it('ekleme RPC teknik taşımaz: teknik sayısı atlananTeknik, "sitede evet" yayinaAlinmayan olur; gövdede teknik ve durum yayinda YOK', async () => {
    const k = istemci({})
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'A', { teknik: { debi: 1500, ip: 'IP44' }, sitede: true }), yeni(3, 'B', { teknik: { debi: 10 }, sitede: false }), yeni(4, 'C')])
    expect(r).toMatchObject({ eklenen: 3, hatalar: [], atlananTeknik: 3, yayinaAlinmayan: 1, arsivDurumuKorunan: 0 })
    for (const c of k.yazmalar()) {
      const satir = (c.arg as { p_satir: Record<string, unknown> }).p_satir
      expect(satir.durum).toBe('taslak')
      expect(Object.hasOwn(satir, 'teknik')).toBe(false)
    }
  })

  it('ekleme başarısız olursa sayaçlara girmez (yazılmayan satırın uyarısı olmaz)', async () => {
    const k = istemci({ yaz: () => hataYaniti('23505', 'katalog_urun_ekle: sku zaten var: A') })
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'A', { teknik: { debi: 1 }, sitede: true })])
    expect(r).toMatchObject({ eklenen: 0, atlananTeknik: 0, yayinaAlinmayan: 0 })
  })
})

describe('arşivdeki ürün "sitede" ile arşivden çıkmaz (URN-409 düzeltme)', () => {
  it('yalnız durum istendi: durum YAZILMAZ, satır "arsiv" hatası olur, yazma RPC yok', async () => {
    const k = istemci({ urunler: { 'FAN-1': { id: kimlik(1), kaynak: 'panel', durum: 'arsiv' } } })
    for (const sitede of [true, false]) {
      const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { sitede })])
      expect(r.hatalar).toEqual([{ satirNo: 2, kod: 'FAN-1', hata: 'arsiv' }])
      expect(r).toMatchObject({ guncellenen: 0, degismeyen: 0, arsivDurumuKorunan: 0, yazilanSatirlar: [] })
    }
    expect(k.yazmalar()).toHaveLength(0)
  })

  it('UnoPIM ürünü arşivdeyse de (yalnız durum yazılabilir) "arsiv" hatası olur', async () => {
    const k = istemci({ urunler: { 'FAN-1': { id: kimlik(1), kaynak: 'unopim', durum: 'arsiv' } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { sitede: true })])
    expect(r.hatalar).toEqual([{ satirNo: 2, kod: 'FAN-1', hata: 'arsiv' }])
    expect(k.yazmalar()).toHaveLength(0)
  })

  it('durum dışında değişiklik de varsa: o alanlar yazılır, durum gitmez; satır hata DEĞİL, arsivDurumuKorunan olarak ayrıca sayılır', async () => {
    const k = istemci({ urunler: { 'FAN-1': { id: kimlik(1), kaynak: 'panel', durum: 'arsiv', ad: 'Eski', teknik: { debi: [1250, 'm3/h'] } } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { ad: 'Yeni', sitede: true, teknik: { debi: 1300 } })])
    expect(r).toMatchObject({ guncellenen: 1, hatalar: [], arsivDurumuKorunan: 1, yazilanSatirlar: [2] })
    const alanlar = (k.yazmalar()[0]?.arg as { p_alanlar: Record<string, unknown> }).p_alanlar
    expect(alanlar).toEqual({ ad_tr: 'Yeni', teknik: { debi: [1300, 'm3/h'] } })
    expect(Object.hasOwn(alanlar, 'durum')).toBe(false)
  })

  it('arşivdeki ürün sitede sütunu BOŞKEN etkilenmez (uyarı yok, hata yok)', async () => {
    const k = istemci({ urunler: { 'FAN-1': { id: kimlik(1), kaynak: 'panel', durum: 'arsiv', ad: 'Eski' } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'FAN-1', { ad: 'Yeni' })])
    expect(r).toMatchObject({ guncellenen: 1, hatalar: [], arsivDurumuKorunan: 0 })
  })
})

describe('önizleme damgası: başkasının değişikliği ezilmez (URN-409 düzeltme)', () => {
  const ESKI_DAMGA = '2026-12-20T08:00:00.000001+00:00'

  it('kartın güncel damgası beklenenden farklı: "eski" hatası, YAZMA RPC YOK; sonraki satır etkilenmez', async () => {
    const k = istemci({ urunler: { A: { id: kimlik(1), kaynak: 'panel', ad: 'a' }, B: { id: kimlik(2), kaynak: 'panel', ad: 'b' } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'A', { ad: 'a2', beklenen: ESKI_DAMGA }), guncel(3, 'B', { ad: 'b2', beklenen: DAMGA })])
    expect(r.hatalar).toEqual([{ satirNo: 2, kod: 'A', hata: 'eski' }])
    expect(r).toMatchObject({ guncellenen: 1, yazilanSatirlar: [3] })
    expect(k.yazmalar()).toHaveLength(1)
    expect(k.yazmalar()[0]?.arg).toMatchObject({ p_id: kimlik(2) })
  })

  it('aynı damga: yazılır ve RPC beklenen olarak ÖNİZLEMENİN damgasını alır', async () => {
    const k = istemci({ urunler: { A: { id: kimlik(1), kaynak: 'panel', ad: 'a' } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'A', { ad: 'a2', beklenen: DAMGA })])
    expect(r).toMatchObject({ guncellenen: 1, hatalar: [] })
    expect(k.yazmalar()[0]?.arg).toMatchObject({ p_beklenen_guncelleme: DAMGA })
  })

  it('beklenen null (damgasız eski çağrı): kartın o anki damgası kullanılır, davranış değişmez', async () => {
    const k = istemci({ urunler: { A: { id: kimlik(1), kaynak: 'panel', ad: 'a' } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'A', { ad: 'a2', beklenen: null })])
    expect(r).toMatchObject({ guncellenen: 1, hatalar: [] })
    expect(k.yazmalar()[0]?.arg).toMatchObject({ p_beklenen_guncelleme: DAMGA })
  })

  it('değişen alan olmasa da eski damga "eski" sayılır (önizleme bayat veriye dayanıyordu)', async () => {
    const k = istemci({ urunler: { A: { id: kimlik(1), kaynak: 'panel', ad: 'a' } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'A', { beklenen: ESKI_DAMGA })])
    expect(r.hatalar).toEqual([{ satirNo: 2, kod: 'A', hata: 'eski' }])
    expect(k.yazmalar()).toHaveLength(0)
  })
})

describe('dizi değerli teknik alan: form koşuluyla AYNI (`[sayı, birim]`)', () => {
  const dene = async (ham: unknown) => {
    const k = istemci({ urunler: { A: { id: kimlik(1), kaynak: 'panel', ad: 'a', teknik: { debi: ham } } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [guncel(2, 'A', { teknik: { debi: 1300 } })])
    return { r, yazmalar: k.yazmalar() }
  }

  it('geçerli [sayı, birim] güncellenir, birim korunur', async () => {
    const { r, yazmalar } = await dene([1250, 'm3/h'])
    expect(r).toMatchObject({ guncellenen: 1, atlananTeknik: 0 })
    expect((yazmalar[0]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ teknik: { debi: [1300, 'm3/h'] } })
  })

  for (const [ad, ham] of [
    ['üç elemanlı dizi', [1250, 'm3/h', 'ek']],
    ['birimsiz tek elemanlı dizi', [1250]],
    ['boş birim', [1250, '  ']],
    ['sayı olmayan ilk eleman', ['x', 'm3/h']],
    ['sonsuz sayı', [Number.POSITIVE_INFINITY, 'm3/h']],
  ] as const) {
    it(`${ad}: yeniden yazılmaz, atlanır ve SAYILIR`, async () => {
      const { r, yazmalar } = await dene(ham)
      expect(r).toMatchObject({ atlananTeknik: 1, guncellenen: 0, degismeyen: 1 })
      expect(yazmalar).toHaveLength(0)
    })
  }
})

describe('parcayiYaz: geçersiz satırlar yalnız kendi hata kaydını alır', () => {
  it('geçerli satırlar yazılır; geçersiz satır RPC\'ye gitmez, hata listesinde satır numarasıyla birleşir', async () => {
    const k = istemci({})
    const r = await parcayiYaz(k.supabase, KIRACI, { satirlar: [yeni(2, 'A'), yeni(5, 'C')], gecersiz: [{ satirNo: 3, kod: 'UZUN', hata: 'dogrulama' }] })
    expect(r).toMatchObject({ eklenen: 2, yazilanSatirlar: [2, 5] })
    expect(r.hatalar).toEqual([{ satirNo: 3, kod: 'UZUN', hata: 'dogrulama' }])
    expect(k.yazmalar()).toHaveLength(2)
  })

  it('geçersiz yoksa rapor aynen döner; hiç geçerli yoksa yalnız hata kayıtlı rapor üretilir', async () => {
    const k = istemci({})
    const r = await parcayiYaz(k.supabase, KIRACI, { satirlar: [yeni(2, 'A')], gecersiz: [] })
    expect(r.hatalar).toEqual([])
    const bos = yalnizGecersizRapor([{ satirNo: 9, kod: 'Z', hata: 'dogrulama' }, { satirNo: 4, kod: 'Y', hata: 'dogrulama' }])
    expect(bos.hatalar.map((h) => h.satirNo)).toEqual([4, 9])
    expect(bos).toMatchObject({ eklenen: 0, guncellenen: 0, degismeyen: 0, atlananTeknik: 0, yayinaAlinmayan: 0, arsivDurumuKorunan: 0, yazilanSatirlar: [] })
  })
})

describe('dur kuralları ve güvenlik', () => {
  it('kiracı yoksa HİÇBİR RPC çağrılmaz; her satır yetkisiz', async () => {
    const k = istemci({})
    const r = await satirlariYaz(k.supabase, null, [yeni(2, 'A'), guncel(3, 'B', { sitede: true })])
    expect(k.cagrilar).toHaveLength(0)
    expect(r.hatalar.map((h) => h.hata)).toEqual(['yetkisiz', 'yetkisiz'])
    expect(r.yazilanSatirlar).toEqual([])
  })

  it('yetki hatası ilk satırda: kalan satırlar DENENMEZ ve yetkisiz raporlanır', async () => {
    const k = istemci({ yaz: () => hataYaniti('42501') })
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'A'), yeni(3, 'B'), yeni(4, 'C')])
    expect(k.yazmalar()).toHaveLength(1)
    expect(r.hatalar.map((h) => h.hata)).toEqual(['yetkisiz', 'yetkisiz', 'yetkisiz'])
  })

  it(`art arda ${ARDISIK_AG_UST} ağ hatasında aktarım durur; kalan satırlar "yazılmadı" (hangi satırların yazıldığı raporda)`, async () => {
    const k = istemci({ yaz: (_ad, _arg, sira) => (sira === 0 ? eklendi('A') : hataYaniti('')) })
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'A'), yeni(3, 'B'), yeni(4, 'C'), yeni(5, 'D'), yeni(6, 'E'), yeni(7, 'F')])
    expect(r.yazilanSatirlar).toEqual([2])
    expect(r.hatalar.map((h) => [h.satirNo, h.hata])).toEqual([[3, 'ag'], [4, 'ag'], [5, 'ag'], [6, 'yazilmadi'], [7, 'yazilmadi']])
    expect(k.yazmalar()).toHaveLength(1 + ARDISIK_AG_UST)
  })

  it('tek ağ hatası aktarımı durdurmaz: sonraki başarılı satır sayacı sıfırlar', async () => {
    const k = istemci({ yaz: (_ad, _arg, sira) => (sira % 2 === 0 ? hataYaniti('') : eklendi('X')) })
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'A'), yeni(3, 'B'), yeni(4, 'C'), yeni(5, 'D'), yeni(6, 'E')])
    expect(r.hatalar.map((h) => h.hata)).toEqual(['ag', 'ag', 'ag'])
    expect(r.yazilanSatirlar).toEqual([3, 5])
  })

  it('RPC istisna fırlatırsa satır "ag" olur, işlev fırlatmaz', async () => {
    const k = istemci({ yaz: () => new Error('bağlantı koptu: ham metin') })
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'A')])
    expect(r.hatalar).toEqual([{ satirNo: 2, kod: 'A', hata: 'ag' }])
    expect(JSON.stringify(r)).not.toContain('ham metin')
  })

  it('durdur() true olunca satır denenmez ve "yazılmadı" olur; önceki satırlar yazılmış kalır', async () => {
    const k = istemci({})
    let sira = 0
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'A'), yeni(3, 'B'), yeni(4, 'C')], { durdur: () => sira++ >= 1 })
    expect(r.yazilanSatirlar).toEqual([2])
    expect(r.hatalar.map((h) => [h.satirNo, h.hata])).toEqual([[3, 'yazilmadi'], [4, 'yazilmadi']])
  })

  it('parça sınırını aşan girdi hiç yazılmaz', async () => {
    const k = istemci({})
    const cok = Array.from({ length: YAZIM_PARCA_UST + 1 }, (_, i) => yeni(i + 2, `K-${i}`))
    const r = await satirlariYaz(k.supabase, KIRACI, cok)
    expect(k.cagrilar).toHaveLength(0)
    expect(r.hatalar).toHaveLength(YAZIM_PARCA_UST + 1)
    expect(new Set(r.hatalar.map((h) => h.hata))).toEqual(new Set(['dogrulama']))
  })

  it('karma parça dosya sırasıyla yazılır; sayılar tutarlı', async () => {
    const k = istemci({ urunler: { G: { id: kimlik(1), kaynak: 'panel', ad: 'g' } } })
    const r = await satirlariYaz(k.supabase, KIRACI, [yeni(2, 'Y1'), guncel(3, 'G', { ad: 'g2' }), yeni(4, 'Y2')])
    expect(r).toMatchObject({ eklenen: 2, guncellenen: 1, yazilanSatirlar: [2, 3, 4] })
  })
})

describe('yazimSatirlari', () => {
  it('önizleme sonucunu satır numarasıyla sıralar; yeni seri satırı seriId null taşır; fiyat ve stok sözleşmede YOK, teslim günü VAR (URN-409)', () => {
    const satirlar = yazimSatirlari({
      yeni: [{ satirNo: 5, kod: 'Y', ad: 'Yeni', seriId: null, yeniSeriAnahtari: 'k-x', fiyat: { tutar: 1, para: 'TRY', kdv: 'haric' }, sitede: true, teknik: { debi: 7 }, satis: { adet: 3 } }],
      guncel: [{ satirNo: 3, kod: 'G', sinirli: false, ad: 'Ad', fiyat: null, kdv: null, sitede: false, teknik: { debi: 5 }, satis: { teslim: 2 }, yoksayilan: [], beklenen: DAMGA }],
    })
    expect(satirlar).toEqual([
      { tur: 'guncel', satirNo: 3, kod: 'G', ad: 'Ad', sitede: false, teknik: { debi: 5 }, teslim: 2, beklenen: DAMGA },
      { tur: 'yeni', satirNo: 5, kod: 'Y', ad: 'Yeni', seriId: null, teknik: { debi: 7 }, sitede: true, teslim: null },
    ])
    expect(JSON.stringify(satirlar)).not.toMatch(/fiyat|satis|stok/)
  })
})
