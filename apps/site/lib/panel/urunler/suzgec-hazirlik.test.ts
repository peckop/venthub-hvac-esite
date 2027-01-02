import type { Database } from '@db/database.types'
import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { adresiOku } from '@/lib/panel/liste/adres'

import { SUZGEC_RPC_HAZIR, urunSorgusu, urunSuzgecVar, yeniSuzgecleriOku } from './esleme'
import { barkodYaz, gorselAdresiYaz, kritikStokYaz, turAdiYaz, yeniAlanVarMi } from './hucre'
import { agaciOku, ekAlanlariCoz, gorselAdresiCoz, rpcArgumanlari, urunleriOku } from './okuma'
import type { UrunSatiri } from './tipler'

const G = '11111111-1111-4111-8111-111111111111'
const T = '22222222-2222-4222-8222-222222222222'
const M = '33333333-3333-4333-8333-333333333333'
const KIRACI = '44444444-4444-4444-8444-444444444444'

const adres = `lk-s-grup=${G}&lk-s-tur=${T}&lk-s-marka=${M}&lk-s-stok=var`

/** Gerçek istemci, sahte fetch: RPC gövdesi (argümanlar) kaydedilir, yanıt sabittir. */
function istemci(yanit: unknown) {
  const govdeler: Array<Record<string, unknown>> = []
  const sahteFetch = async (_girdi: RequestInfo | URL, ayar?: RequestInit): Promise<Response> => {
    govdeler.push(typeof ayar?.body === 'string' ? (JSON.parse(ayar.body) as Record<string, unknown>) : {})
    return new Response(JSON.stringify(yanit), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const supabase = createClient<Database>('http://127.0.0.1:1', 'anon-test-anahtari', {
    global: { fetch: sahteFetch },
    auth: { persistSession: false, autoRefreshToken: false },
    db: { retry: false },
  })
  return { supabase, govdeler }
}

describe('A2 süzgeç adresi (UL-49): lk-s-grup | tur | marka | stok', () => {
  it('bayrak AÇIK (#3807 canlıda, tipler #3819 ile yenilendi)', () => {
    expect(SUZGEC_RPC_HAZIR).toBe(true)
  })

  it('geçerli değerler ayrıştırılır (bayraktan bağımsız)', () => {
    expect(yeniSuzgecleriOku(adresiOku(adres))).toEqual({ grup: G, tur: T, marka: M, stok: 'var' })
    expect(yeniSuzgecleriOku(adresiOku('lk-s-stok=yok')).stok).toBe('yok')
  })

  it('bozuk değer yok sayılır: UUID olmayan grup/tür/marka ve var|yok dışı stok', () => {
    const y = yeniSuzgecleriOku(adresiOku('lk-s-grup=abc&lk-s-tur=1&lk-s-marka=%27%3Bdrop&lk-s-stok=belki'))
    expect(y).toEqual({ grup: null, tur: null, marka: null, stok: null })
    expect(yeniSuzgecleriOku(adresiOku('')).stok).toBeNull()
  })

  it('KAPALIYKEN urunSorgusu A2 anahtarını HİÇ üretmez (mevcut sözleşme aynen)', () => {
    const p = urunSorgusu(adresiOku(adres), false)
    expect(Object.keys(p)).not.toContain('p_grup')
    expect(Object.keys(p)).not.toContain('p_stok')
    expect(urunSuzgecVar(p)).toBe(false)
    expect(p).toEqual(urunSorgusu(adresiOku(''), false))
  })

  it('AÇIKKEN (rpcHazir = true) parametreler üretilir; bozuk değer null kalır', () => {
    const p = urunSorgusu(adresiOku(adres), true)
    expect(p).toMatchObject({ p_grup: G, p_tur: T, p_marka: M, p_stok: 'var' })
    expect(urunSuzgecVar(p)).toBe(true)
    const bos = urunSorgusu(adresiOku('lk-s-grup=abc&lk-s-stok=x'), true)
    expect(bos).toMatchObject({ p_grup: null, p_tur: null, p_marka: null, p_stok: null })
    expect(urunSuzgecVar(bos)).toBe(false)
  })

  it('rpcArgumanlari: kapalıyken A2 argümanı yok, açıkken yalnız dolu olanlar (null gönderilmez)', () => {
    const acik = urunSorgusu(adresiOku(`lk-s-grup=${G}&lk-s-stok=yok`), true)
    expect(Object.keys(rpcArgumanlari(KIRACI, acik, 1, false))).not.toContain('p_grup')
    const a = rpcArgumanlari(KIRACI, acik, 1, true)
    expect(a).toMatchObject({ p_grup: G, p_stok: 'yok' })
    expect(Object.keys(a)).not.toContain('p_tur')
    expect(Object.keys(a)).not.toContain('p_marka')
  })

  it('urunleriOku: kapalıyken gerçek RPC gövdesine yeni parametre girmez', async () => {
    const { supabase, govdeler } = istemci({ toplam: 0, sayfa: 1, boyut: 50, satirlar: [] })
    await urunleriOku(supabase, KIRACI, urunSorgusu(adresiOku(adres), false))
    expect(govdeler).toHaveLength(1)
    const anahtarlar = Object.keys(govdeler[0] ?? {})
    expect(anahtarlar).toContain('p_tenant')
    expect(anahtarlar.filter((k) => ['p_grup', 'p_tur', 'p_marka', 'p_stok'].includes(k))).toEqual([])
  })
})

describe('A2 satır alanları (okuma): yoksa anahtar da yok, varsa değer ya da null', () => {
  it('bugünkü yanıt (alan yok): hiçbir yeni anahtar üretilmez', () => {
    expect(ekAlanlariCoz({ id: 'x', sku: 's' })).toEqual({})
    expect(Object.keys(ekAlanlariCoz({ id: 'x' }))).toEqual([])
  })

  it('yeni yanıt: alanlar eşlenir; boş metin ve geçersiz sayı null', () => {
    const ek = ekAlanlariCoz({
      marka_id: M, tur_id: T, tur_ad_tr: 'Fan', tur_ad_en: 'Fan EN', grup_id: G, grup_ad_tr: 'Havalandırma', grup_ad_en: null,
      gorsel_url: 'https://cdn.ornek.com/a.jpg', barkod: '869000000001', dusuk_stok_esigi: '5',
    })
    expect(ek).toEqual({
      markaId: M, turId: T, turAdTr: 'Fan', turAdEn: 'Fan EN', grupId: G, grupAdTr: 'Havalandırma', grupAdEn: null,
      gorselUrl: 'https://cdn.ornek.com/a.jpg', barkod: '869000000001', dusukStokEsigi: 5,
    })
    expect(ekAlanlariCoz({ tur_ad_tr: '', barkod: '', dusuk_stok_esigi: 'x', gorsel_url: null })).toEqual({ turAdTr: null, barkod: null, dusukStokEsigi: null, gorselUrl: null })
  })

  it('görsel adresi yalnız tam https: http, javascript:, göreli, boş elenir', () => {
    expect(gorselAdresiCoz('https://cdn.ornek.com/a.jpg')).toBe('https://cdn.ornek.com/a.jpg')
    for (const kotu of ['http://cdn.ornek.com/a.jpg', 'javascript:alert(1)', '/a.jpg', '', 'https://', 'data:image/png;base64,AA', 5, null, undefined]) {
      expect(gorselAdresiCoz(kotu)).toBeNull()
    }
  })

  it('urunleriOku: yeni alanlı satır satıra taşınır', async () => {
    const satir = {
      id: 'm1', sku: 'S1', model_kodu: null, ad_tr: 'Fan', ad_en: null, aile_id: null, aile_ad_tr: null, marka_ad: null, durum: 'yayinda', teklif_modu: false,
      kdv_orani: null, gorsel_sayisi: 1, stok_adedi: null, fiyat: null, tur_ad_tr: 'Fan', barkod: '869', dusuk_stok_esigi: 3, gorsel_url: 'https://cdn.ornek.com/a.jpg',
    }
    const { supabase } = istemci({ toplam: 1, sayfa: 1, boyut: 50, satirlar: [satir] })
    const okuma = await urunleriOku(supabase, KIRACI, urunSorgusu(adresiOku('')))
    expect(okuma.durum).toBe('tamam')
    if (okuma.durum === 'tamam') expect(okuma.sayfa.satirlar[0]).toMatchObject({ turAdTr: 'Fan', barkod: '869', dusukStokEsigi: 3, gorselUrl: 'https://cdn.ornek.com/a.jpg' })
  })
})

const temel: UrunSatiri = {
  id: 'm1', sku: 'S1', modelKodu: null, adTr: 'Fan', adEn: null, aileId: null, aileAdTr: null, markaAd: null, durum: 'yayinda', teklifModu: false,
  kdvOrani: null, gorselSayisi: 0, stokAdedi: null, fiyat: null,
}

describe('liste hücreleri (UL-10, UL-12, UL-19, UL-20)', () => {
  it('alan yoksa hepsi undefined (bugünkü "Henüz açık değil"), görsel null (boş kutu)', () => {
    expect(turAdiYaz(temel, 'tr')).toBeUndefined()
    expect(barkodYaz(temel)).toBeUndefined()
    expect(kritikStokYaz(temel, 'tr')).toBeUndefined()
    expect(gorselAdresiYaz(temel)).toBeNull()
    expect(yeniAlanVarMi([temel])).toBe(false)
  })

  it('alan var ama boşsa null ("—"); doluysa metin', () => {
    const bos: UrunSatiri = { ...temel, turAdTr: null, barkod: null, dusukStokEsigi: null }
    expect(turAdiYaz(bos, 'tr')).toBeNull()
    expect(barkodYaz(bos)).toBeNull()
    expect(kritikStokYaz(bos, 'tr')).toBeNull()
    expect(yeniAlanVarMi([temel, bos])).toBe(true)
  })

  it('tür adı: EN ad_en, yoksa TR; kritik stok dile göre biçimlenir', () => {
    const dolu: UrunSatiri = { ...temel, turAdTr: 'Fan', turAdEn: 'Fan EN', dusukStokEsigi: 1250, barkod: '869', gorselUrl: 'https://cdn.ornek.com/a.jpg' }
    expect(turAdiYaz(dolu, 'tr')).toBe('Fan')
    expect(turAdiYaz(dolu, 'en')).toBe('Fan EN')
    expect(turAdiYaz({ ...dolu, turAdEn: null }, 'en')).toBe('Fan')
    expect(kritikStokYaz(dolu, 'tr')).toBe('1.250')
    expect(kritikStokYaz(dolu, 'en')).toBe('1,250')
    expect(barkodYaz(dolu)).toBe('869')
    expect(gorselAdresiYaz(dolu)).toBe('https://cdn.ornek.com/a.jpg')
  })
})

describe('agaciOku (katalog_panel_kategori_agaci)', () => {
  const agacYaniti = { gruplar: [{ id: G, kod: 'g', ad_tr: 'Grup', ad_en: null, sira: 1, model_sayisi: 3, markalar: [{ id: M, kod: 'm', ad: 'Marka', model_sayisi: 3 }], turler: [] }] }

  it('kiracı yoksa RPC çağrılmaz ve null döner', async () => {
    const { supabase, govdeler } = istemci(agacYaniti)
    expect(await agaciOku(supabase, null)).toBeNull()
    expect(govdeler).toHaveLength(0)
  })

  it('tek çağrı p_tenant ile; yanıt ağaca çevrilir', async () => {
    const { supabase, govdeler } = istemci(agacYaniti)
    const agac = await agaciOku(supabase, KIRACI)
    expect(govdeler).toEqual([{ p_tenant: KIRACI }])
    expect(agac?.gruplar[0]?.markalar[0]).toEqual({ id: M, ad: 'Marka', modelSayisi: 3 })
  })

  it('bozuk şekil null: liste bozulmaz, bloklar "Henüz açık değil" kalır', async () => {
    const { supabase } = istemci({ gruplar: 'x' })
    expect(await agaciOku(supabase, KIRACI)).toBeNull()
  })
})
