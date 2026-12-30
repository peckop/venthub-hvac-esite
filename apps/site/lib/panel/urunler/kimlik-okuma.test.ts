// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { adresiOku } from '@/lib/panel/liste/adres'

import { urunSorgusu } from './esleme'
import { KIMLIK_SAYFA_BOYU, KIMLIK_SAYFA_TAVANI, urunKimlikleriOku, urunleriOku } from './okuma'
import { type RpcCagrisi, type RpcYaniti, rpcIstemcisi } from './rpc-test-destek'
import { seriSorgusu } from './seri-esleme'
import { KIMLIK_SAYFA_BOYU as SERI_KIMLIK_BOYU, seriKimlikleriOku, serileriListele } from './seri-okuma'
import { aileSatiri, aralik, type KayitliIstek, sahteIstemci, type YanitSaglayici } from './seri-test-destek'

/** URN-435: "Süzgece uyan N satırın hepsini seç" kimlik okumaları. Ağ yok: gerçek Supabase istemcisi + sahte PostgREST/RPC. */

const KIRACI = '11111111-1111-4111-8111-111111111111'
const p = (sorgu = '') => urunSorgusu(adresiOku(sorgu))

const satir = (n: number): Record<string, unknown> => ({
  id: `id-${n}`, sku: `SKU-${n}`, model_kodu: null, ad_tr: `Model ${n}`, ad_en: null, aile_id: null, aile_ad_tr: null, marka_ad: null, durum: 'yayinda', teklif_modu: true,
  kdv_orani: null, kaynak: null, guncelleme: '2026-12-01T00:00:00Z', gorsel_sayisi: 0, stok_adedi: null, fiyat: { min: null, max: null, para_birimi: null },
})

/** Sahte RPC: `toplam` satırlık bir küme, istenen sayfa ve boyuta göre dilimlenir (gerçek RPC gibi). */
const kume = (toplam: number): ((c: RpcCagrisi) => RpcYaniti) => (c) => {
  const sayfa = Number(c.arg.p_sayfa)
  const boyut = Number(c.arg.p_boyut)
  const bas = (sayfa - 1) * boyut
  const adet = Math.max(0, Math.min(boyut, toplam - bas))
  return { data: { toplam, sayfa, boyut, satirlar: Array.from({ length: adet }, (_, i) => satir(bas + i + 1)) } }
}

describe('urunKimlikleriOku', () => {
  it('kiracı yoksa RPC çağrılmaz, yetkisiz', async () => {
    const { supabase, cagrilar } = rpcIstemcisi(kume(10))
    expect(await urunKimlikleriOku(supabase, null, p())).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(cagrilar).toHaveLength(0)
  })

  it('PARİTE: aynı p ile liste sayfasının kimlikleri kimlik okumasının alt kümesidir ve toplam eşittir (450 satır, 3 sayfa)', async () => {
    const { supabase } = rpcIstemcisi(kume(450))
    const girdi = p('lk-q=fan&lk-s-durum=yayinda')
    const liste = await urunleriOku(supabase, KIRACI, girdi)
    const kimlik = await urunKimlikleriOku(supabase, KIRACI, girdi)
    if (liste.durum !== 'tamam' || !kimlik.ok) throw new Error('tamam beklendi')
    expect(kimlik.kesildi).toBeUndefined()
    expect(kimlik.kimlikler).toHaveLength(liste.sayfa.toplam)
    const hepsi = new Set(kimlik.kimlikler)
    expect(liste.sayfa.satirlar.every((s) => hepsi.has(s.id))).toBe(true)
    expect(hepsi.size).toBe(kimlik.kimlikler.length)
  })

  it('AYNI süzgeç: kimlik çağrıları listeyle aynı RPC argümanlarını taşır (yalnız sayfa ve boyut farklı)', async () => {
    const { supabase, cagrilar } = rpcIstemcisi(kume(450))
    const girdi = p('lk-q=fan&lk-s-durum=taslak&lk-o=ad%3Aazalan')
    await urunleriOku(supabase, KIRACI, girdi)
    await urunKimlikleriOku(supabase, KIRACI, girdi)
    // Sayfa ve boyut dışındaki bütün argümanlar (kiracı, arama, süzgeç, sıra) aynı olmalı.
    const ortakArg = (arg: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(arg).filter(([k]) => k !== 'p_sayfa' && k !== 'p_boyut'))
    const liste = ortakArg(cagrilar[0]?.arg ?? {})
    const kimlikCagrilari = cagrilar.slice(1)
    expect(kimlikCagrilari.map((c) => c.arg.p_sayfa)).toEqual([1, 2, 3])
    for (const c of kimlikCagrilari) {
      expect(c.arg.p_boyut).toBe(KIMLIK_SAYFA_BOYU)
      expect(ortakArg(c.arg)).toEqual(liste)
      expect(c.arg.p_tenant).toBe(KIRACI)
    }
  })

  it('tek sayfaya sığan küme tek çağrıyla biter; boş küme boş liste verir', async () => {
    const bir = rpcIstemcisi(kume(7))
    expect(await urunKimlikleriOku(bir.supabase, KIRACI, p())).toEqual({ ok: true, kimlikler: ['id-1', 'id-2', 'id-3', 'id-4', 'id-5', 'id-6', 'id-7'] })
    expect(bir.cagrilar).toHaveLength(1)
    expect(await urunKimlikleriOku(rpcIstemcisi(kume(0)).supabase, KIRACI, p())).toEqual({ ok: true, kimlikler: [] })
  })

  it('okuma sırasında satır kayarsa yinelenen kimlik tek sayılır', async () => {
    let n = 0
    const { supabase } = rpcIstemcisi(() => {
      n += 1
      const bas = n === 1 ? 0 : KIMLIK_SAYFA_BOYU - 5
      return { data: { toplam: KIMLIK_SAYFA_BOYU + 10, sayfa: n, boyut: KIMLIK_SAYFA_BOYU, satirlar: Array.from({ length: n === 1 ? KIMLIK_SAYFA_BOYU : 15 }, (_, i) => satir(bas + i + 1)) } }
    })
    const sonuc = await urunKimlikleriOku(supabase, KIRACI, p())
    if (!sonuc.ok) throw new Error('ok beklendi')
    expect(sonuc.kimlikler.length).toBe(new Set(sonuc.kimlikler).size)
  })

  it('üst sınır: toplam sınırı aşarsa ilk sınır kadar kimlik döner ve kesildi işaretlenir', async () => {
    const sinir = KIMLIK_SAYFA_TAVANI * KIMLIK_SAYFA_BOYU
    const { supabase, cagrilar } = rpcIstemcisi(kume(sinir + 500))
    const sonuc = await urunKimlikleriOku(supabase, KIRACI, p())
    if (!sonuc.ok) throw new Error('ok beklendi')
    expect(sonuc.kesildi).toBe(true)
    expect(sonuc.kimlikler).toHaveLength(sinir)
    expect(cagrilar).toHaveLength(KIMLIK_SAYFA_TAVANI)
  })

  it('tam sınırda biten küme kesilmiş sayılmaz', async () => {
    const sinir = KIMLIK_SAYFA_TAVANI * KIMLIK_SAYFA_BOYU
    const sonuc = await urunKimlikleriOku(rpcIstemcisi(kume(sinir)).supabase, KIRACI, p())
    if (!sonuc.ok) throw new Error('ok beklendi')
    expect(sonuc.kesildi).toBeUndefined()
    expect(sonuc.kimlikler).toHaveLength(sinir)
  })

  it('42501 yetkisiz; başka hata, ağ hatası ve bozuk dönüş okunamadi; yarım liste dönmez', async () => {
    expect(await urunKimlikleriOku(rpcIstemcisi(() => ({ error: { code: '42501' } })).supabase, KIRACI, p())).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(await urunKimlikleriOku(rpcIstemcisi(() => ({ error: { code: '22023' } })).supabase, KIRACI, p())).toEqual({ ok: false, hata: 'okunamadi' })
    expect(await urunKimlikleriOku(rpcIstemcisi(() => ({ ag: true })).supabase, KIRACI, p())).toEqual({ ok: false, hata: 'okunamadi' })
    expect(await urunKimlikleriOku(rpcIstemcisi(() => ({ data: 'bozuk' })).supabase, KIRACI, p())).toEqual({ ok: false, hata: 'okunamadi' })
    // İkinci sayfada hata: ilk sayfanın kimlikleriyle "tam" liste verilmez.
    let n = 0
    const ikinciHata = rpcIstemcisi((c) => {
      n += 1
      return n === 1 ? kume(450)(c) : { error: { code: '22023' } }
    })
    expect(await urunKimlikleriOku(ikinciHata.supabase, KIRACI, p())).toEqual({ ok: false, hata: 'okunamadi' })
  })
})

describe('seriKimlikleriOku', () => {
  const sp = (sorgu = '', dil: 'tr' | 'en' = 'tr') => seriSorgusu(adresiOku(sorgu), dil)
  const aileler = (toplam: number): YanitSaglayici => (istek: KayitliIstek) => {
    if (istek.kaynak === 'marka') return { veri: [] }
    if (istek.kaynak !== 'aile') return { veri: [] }
    const { bas, adet } = aralik(istek)
    return { veri: Array.from({ length: Math.max(0, Math.min(adet, toplam - bas)) }, (_, i) => aileSatiri(bas + i + 1, { marka_id: null, kategori_id: null })), toplam }
  }

  it('kiracı yoksa sorgu atılmaz, yetkisiz', async () => {
    const istekler: KayitliIstek[] = []
    expect(await seriKimlikleriOku(sahteIstemci(aileler(3), istekler), null, sp())).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('PARİTE: liste sayfası kimlikleri ⊆ kimlik okuması, toplam eşit; süzgeç ve sıra liste sorgusuyla AYNI (yalnız select farklı)', async () => {
    const istekler: KayitliIstek[] = []
    const girdi = sp('lk-s-durum=taslak&lk-o=ad%3Aazalan', 'en')
    const liste = await serileriListele(sahteIstemci(aileler(120), istekler), KIRACI, girdi)
    const kimlik = await seriKimlikleriOku(sahteIstemci(aileler(120), istekler), KIRACI, girdi)
    if (liste.durum !== 'tamam' || !kimlik.ok) throw new Error('tamam beklendi')
    expect(kimlik.kimlikler).toHaveLength(liste.sayfa.toplam)
    expect(new Set(kimlik.kimlikler).size).toBe(120)
    const hepsi = new Set(kimlik.kimlikler)
    expect(liste.sayfa.satirlar.every((s) => hepsi.has(s.id))).toBe(true)
    const aile = istekler.filter((i) => i.kaynak === 'aile')
    const listeIstegi = aile[0]
    const kimlikIstegi = aile[aile.length - 1]
    for (const anahtar of ['tenant_id', 'durum', 'order', 'or']) {
      expect(kimlikIstegi?.adres.searchParams.get(anahtar), anahtar).toBe(listeIstegi?.adres.searchParams.get(anahtar))
    }
    expect(kimlikIstegi?.adres.searchParams.get('select')).toBe('id')
  })

  it('1000\'den büyük küme sayfalanır ve bütün kimlikler toplanır; 42501 yetkisiz; ağ ve bozuk dönüş okunamadi', async () => {
    const buyuk = await seriKimlikleriOku(sahteIstemci(aileler(SERI_KIMLIK_BOYU + 250)), KIRACI, sp())
    if (!buyuk.ok) throw new Error('ok beklendi')
    expect(buyuk.kimlikler).toHaveLength(SERI_KIMLIK_BOYU + 250)
    expect(await seriKimlikleriOku(sahteIstemci(() => ({ kod: '42501' })), KIRACI, sp())).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(await seriKimlikleriOku(sahteIstemci(() => ({ ag: true })), KIRACI, sp())).toEqual({ ok: false, hata: 'okunamadi' })
    expect(await seriKimlikleriOku(sahteIstemci(() => ({ veri: [{ id: 5 }], toplam: 1 })), KIRACI, sp())).toEqual({ ok: false, hata: 'okunamadi' })
  })
})
