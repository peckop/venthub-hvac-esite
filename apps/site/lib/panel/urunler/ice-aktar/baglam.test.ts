import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import type { Database } from '@db/database.types'

import { urunKartiniOku } from '../kart-okuma'
import { iceAktarBaglaminiOku, teknikTipi } from './baglam'

/**
 * Bağlam okuması (URN-408). Sahte istemci gerçek izin modelini taklit eder: model listesi yalnız RPC ile okunur (tablo SELECT'i `kaynak` sütununu vermez), diğer tablolar
 * `from().select()` zinciriyle gelir. Damga testi AYNI sahte RPC'den hem kartı (`urunKartiniOku`) hem bağlamı okur: iki yol aynı ham metni görmeli.
 */

const KIRACI = '11111111-1111-4111-8111-111111111111'
const DAMGA = '2026-12-15T14:18:05.88631+00:00'
const ID_1 = '22222222-2222-4222-8222-222222222222'

interface Ham {
  id: string
  sku: string
  model_kodu: string | null
  guncelleme: string | null
  kaynak: string | null
}
const satir = (sku: string, ek: Partial<Ham> = {}): Ham => ({ id: ID_1, sku, model_kodu: null, guncelleme: DAMGA, kaynak: 'panel', ...ek })

interface Sahte {
  modeller?: Ham[]
  rpcHata?: { code: string } | null
  tablolar?: Record<string, { data: unknown; error: { code: string } | null }>
}

function istemci(s: Sahte): { supabase: SupabaseClient<Database>; rpcCagrilari: string[]; tabloCagrilari: string[] } {
  const rpcCagrilari: string[] = []
  const tabloCagrilari: string[] = []
  const modeller = s.modeller ?? []
  const tablolar = s.tablolar ?? {}
  const zincir = (tablo: string): unknown => {
    tabloCagrilari.push(tablo)
    const sonuc = tablolar[tablo] ?? { data: [], error: null }
    const z: Record<string, unknown> = {}
    for (const ad of ['select', 'eq', 'order', 'range', 'limit']) z[ad] = () => z
    z.then = (coz: (v: unknown) => unknown) => Promise.resolve(sonuc).then(coz)
    return z
  }
  const rpc = (ad: string, arg: Record<string, unknown>): Promise<{ data: unknown; error: { code: string } | null }> => {
    rpcCagrilari.push(ad)
    if (s.rpcHata) return Promise.resolve({ data: null, error: s.rpcHata })
    if (ad === 'katalog_panel_model_liste') {
      const sayfa = Number(arg.p_sayfa)
      const boyut = Number(arg.p_boyut)
      const dilim = modeller.slice((sayfa - 1) * boyut, sayfa * boyut)
      return Promise.resolve({ data: { toplam: modeller.length, sayfa, boyut, satirlar: dilim.map((m) => ({ ...m, ad_tr: 'Model', ad_en: null, aile_id: null, aile_ad_tr: null, marka_ad: null, durum: 'taslak', teklif_modu: false, kdv_orani: 20, gorsel_sayisi: 0, stok_adedi: null, fiyat: null })) }, error: null })
    }
    // katalog_panel_model_oku: kartın okuduğu satır (to_jsonb(katalog_model), damga `updated_at` adıyla)
    const m = modeller.find((x) => x.id === arg.p_id)
    return Promise.resolve({ data: m ? { id: m.id, sku: m.sku, model_kodu: m.model_kodu, ad_tr: 'Model', durum: 'taslak', teklif_modu: false, kdv_orani: 20, kaynak: m.kaynak, updated_at: m.guncelleme } : null, error: null })
  }
  const bicimsiz = { rpc, from: zincir }
  // Sahte istemci yalnız bu testin kullandığı yüzeyi taşır; gerçek istemciye eşleme tek noktada.
  return { supabase: Object.assign(Object.create(null), bicimsiz) as SupabaseClient<Database>, rpcCagrilari, tabloCagrilari }
}

describe('iceAktarBaglaminiOku', () => {
  it('kiracı yoksa hiçbir sorgu atılmaz ve yetkisiz döner', async () => {
    const { supabase, rpcCagrilari, tabloCagrilari } = istemci({ modeller: [satir('A-1')] })
    expect(await iceAktarBaglaminiOku(supabase, null)).toEqual({ durum: 'yetkisiz' })
    expect(rpcCagrilari).toEqual([])
    expect(tabloCagrilari).toEqual([])
  })

  it('eşleme anahtarı SKU: model_kodu boş (canlıda 1306/1306) ya da başka olsa da SKU kırpılmış anahtardır', async () => {
    const { supabase } = istemci({ modeller: [satir(' VNT-160 ', { model_kodu: null }), satir('VNT-200', { id: '33333333-3333-4333-8333-333333333333', model_kodu: 'BASKA' })] })
    const o = await iceAktarBaglaminiOku(supabase, KIRACI)
    expect(o.durum).toBe('tamam')
    if (o.durum !== 'tamam') return
    expect(o.baglam.mevcut.map(([k]) => k)).toEqual(['VNT-160', 'VNT-200'])
    expect(o.baglam.mevcut[0]?.[1]).toEqual({ kaynak: 'panel', guncelleme: DAMGA })
  })

  it('damga ürün kartının okuduğu updated_at ile BİREBİR aynıdır (aynı kaynak, dönüştürülmez)', async () => {
    const { supabase } = istemci({ modeller: [satir('VNT-160')] })
    const kart = await urunKartiniOku(supabase, KIRACI, 'VNT-160')
    const baglam = await iceAktarBaglaminiOku(supabase, KIRACI)
    expect(kart.durum).toBe('tamam')
    expect(baglam.durum).toBe('tamam')
    if (kart.durum !== 'tamam' || baglam.durum !== 'tamam') return
    expect(baglam.baglam.mevcut[0]?.[1].guncelleme).toBe(kart.kart.guncelleme)
    expect(kart.kart.guncelleme).toBe(DAMGA)
  })

  it('200 satırı aşan katalog sayfa sayfa okunur ve hiçbir model düşmez', async () => {
    const hepsi = Array.from({ length: 450 }, (_, i) => satir(`SKU-${String(i).padStart(3, '0')}`))
    const { supabase, rpcCagrilari } = istemci({ modeller: hepsi })
    const o = await iceAktarBaglaminiOku(supabase, KIRACI)
    expect(o.durum === 'tamam' && o.baglam.mevcut.length).toBe(450)
    expect(rpcCagrilari.filter((a) => a === 'katalog_panel_model_liste')).toHaveLength(3)
  })

  it('yetki hatası (42501) yetkisiz, başka hata ve bozuk satır olculemedi; yarım bağlam sunulmaz', async () => {
    expect(await iceAktarBaglaminiOku(istemci({ rpcHata: { code: '42501' } }).supabase, KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await iceAktarBaglaminiOku(istemci({ rpcHata: { code: '57014' } }).supabase, KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await iceAktarBaglaminiOku(istemci({ modeller: [satir('A-1', { guncelleme: null })] }).supabase, KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await iceAktarBaglaminiOku(istemci({ modeller: [], tablolar: { katalog_aile: { data: null, error: { code: 'XX000' } } } }).supabase, KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await iceAktarBaglaminiOku(istemci({ modeller: [], tablolar: { katalog_ozellik: { data: [{ anahtar: 'debi', bicim: 'say', birim: null }], error: { code: '42501' } } } }).supabase, KIRACI)).toEqual({ durum: 'yetkisiz' })
  })

  it('seri, tür ve teknik alanlar çözülür; tanınmayan biçim teknik sözlüğe girmez', async () => {
    const { supabase } = istemci({
      modeller: [satir('A-1')],
      tablolar: {
        katalog_aile: { data: [{ id: 's1', ad_tr: 'Kanal Fanı', kod: 'kf' }, { id: 's2', ad_tr: '', kod: null }], error: null },
        katalog_kategori: { data: [{ id: 't1', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'Duct Fans', kod: 'kanal' }], error: null },
        katalog_ozellik: { data: [{ anahtar: 'debi', bicim: 'say', birim: 'm³/h' }, { anahtar: 'motor', bicim: 'metin', birim: null }, { anahtar: 'koruma', bicim: 'evet', birim: null }], error: null },
      },
    })
    const o = await iceAktarBaglaminiOku(supabase, KIRACI)
    expect(o.durum).toBe('tamam')
    if (o.durum !== 'tamam') return
    expect(o.baglam.seriler).toEqual([{ id: 's1', ad: 'Kanal Fanı', kod: 'kf' }])
    expect(o.baglam.turler).toEqual([{ id: 't1', adTr: 'Kanal Tipi Fanlar', adEn: 'Duct Fans', kod: 'kanal' }])
    expect(o.baglam.teknik).toEqual({ debi: { tip: 'sayi', birim: 'm³/h' }, motor: { tip: 'metin' } })
  })
})

describe('iceAktarBaglaminiOku: arşivdeki seri', () => {
  it('durumu arsiv olan seri eşleşme listesine girmez; taslak ve yayında kalır', async () => {
    const { supabase } = istemci({
      modeller: [satir('A-1')],
      tablolar: {
        katalog_aile: {
          data: [
            { id: 's1', ad_tr: 'Kanal Fanı', kod: 'kf', durum: 'yayinda' },
            { id: 's2', ad_tr: 'Kanal Fanı', kod: 'kf', durum: 'arsiv' },
            { id: 's3', ad_tr: 'Taslak Seri', kod: null, durum: 'taslak' },
          ],
          error: null,
        },
      },
    })
    const o = await iceAktarBaglaminiOku(supabase, KIRACI)
    expect(o.durum).toBe('tamam')
    if (o.durum !== 'tamam') return
    expect(o.baglam.seriler).toEqual([{ id: 's1', ad: 'Kanal Fanı', kod: 'kf' }, { id: 's3', ad: 'Taslak Seri' }])
  })
})

describe('teknikTipi', () => {
  it('tip prototip sözlüğünden gelir: say, say1, guc, cap sayı; metin, faz metin', () => {
    for (const b of ['say', 'say1', 'guc', 'cap']) expect(teknikTipi(b)).toBe('sayi')
    for (const b of ['metin', 'faz']) expect(teknikTipi(b)).toBe('metin')
  })

  it('prototipte karşılığı olmayan evet ve atis ile bilinmeyen biçimler tanınmaz (önizleme uyarı verir)', () => {
    for (const b of ['evet', 'atis', null, undefined, 3]) expect(teknikTipi(b)).toBeNull()
  })
})
