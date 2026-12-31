// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { KIMLIK_SAYFA_BOYU, SECILI_TARAMA_TAVANI, seciliUrunleriOku } from './okuma'
import { type RpcCagrisi, type RpcYaniti, rpcIstemcisi } from './rpc-test-destek'
import { seciliUrunDosyaSatirlari } from './secili-okuma'
import { turAdlariOku } from './tur-okuma'

vi.mock('./tur-okuma', () => ({ turAdlariOku: vi.fn() }))

/** URN-435: seçili Ürünler dışa aktarma okuması. Ağ yok: gerçek Supabase istemcisi + sahte RPC (listenin kendi RPC'si, kimlikle seçim). */

const KIRACI = '11111111-1111-4111-8111-111111111111'
const BASKA = '99999999-9999-4999-8999-999999999999'
const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const satir = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: id(n), sku: `SKU-${String(n).padStart(5, '0')}`, model_kodu: null, ad_tr: `Model ${n}`, ad_en: null, aile_id: null, aile_ad_tr: null, marka_ad: null, durum: 'yayinda', teklif_modu: true,
  kdv_orani: null, kaynak: null, guncelleme: '2026-12-01T00:00:00Z', gorsel_sayisi: 0, stok_adedi: null, fiyat: { min: null, max: null, para_birimi: null }, ...ek,
})

/** `toplam` satırlık sıralı küme; yalnız `p_tenant` = KIRACI iken satır döner (başka kiracı boş küme görür: gerçek RPC gibi). */
const kume = (toplam: number, kiraci = KIRACI): ((c: RpcCagrisi) => RpcYaniti) => (c) => {
  const sayfa = Number(c.arg.p_sayfa)
  const boyut = Number(c.arg.p_boyut)
  const bas = (sayfa - 1) * boyut
  const sayi = c.arg.p_tenant === kiraci ? toplam : 0
  const adet = Math.max(0, Math.min(boyut, sayi - bas))
  return { data: { toplam: sayi, sayfa, boyut, satirlar: Array.from({ length: adet }, (_, i) => satir(bas + i + 1)) } }
}

const tur = vi.mocked(turAdlariOku)

describe('seciliUrunleriOku', () => {
  it('kiracı yoksa RPC çağrılmaz, yetkisiz', async () => {
    const { supabase, cagrilar } = rpcIstemcisi(kume(5))
    expect(await seciliUrunleriOku(supabase, null, [id(1)])).toEqual({ durum: 'yetkisiz' })
    expect(cagrilar).toHaveLength(0)
  })

  it('SINAV: 1.300 seçili → 1.300 satır (200\'lük sayfalar birleşir, 7 çağrı), süzgeçsiz tarama, kiracı p_tenant', async () => {
    const { supabase, cagrilar } = rpcIstemcisi(kume(1500))
    const secili = Array.from({ length: 1300 }, (_, i) => id(i + 1))
    const s = await seciliUrunleriOku(supabase, KIRACI, secili)
    if (s.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(s.kayitlar).toHaveLength(1300)
    expect(new Set(s.kayitlar.map((k) => k.id)).size).toBe(1300)
    // Erken bitiş: 1300 / 200 = 6,5 → 7 sayfa; 1500'ün tamamı (8 sayfa) taranmaz.
    expect(cagrilar).toHaveLength(7)
    for (const c of cagrilar) {
      expect(c.arg.p_boyut).toBe(KIMLIK_SAYFA_BOYU)
      expect(c.arg.p_tenant).toBe(KIRACI)
      // Seçim süzgeçle KESİŞTİRİLMEZ: RPC'ye hiçbir süzgeç gitmez.
      expect([c.arg.p_ara, c.arg.p_durum, c.arg.p_kaynak, c.arg.p_aile_id, c.arg.p_fotosuz, c.arg.p_teklif_modu].every((d) => d === undefined || d === null)).toBe(true)
    }
  })

  it('seçilmeyen satır dosyaya girmez; büyük harfli kimlik eşleşir; olmayan kimlik sessizce düşer', async () => {
    const { supabase } = rpcIstemcisi(kume(450))
    const s = await seciliUrunleriOku(supabase, KIRACI, [id(3).toUpperCase(), id(400), id(9999)])
    if (s.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(s.kayitlar.map((k) => k.id).sort()).toEqual([id(3), id(400)])
  })

  it('başka kiracının kimliği dosyaya girmez: kiracıya ait olmayan küme boş, kimlik bulunamaz', async () => {
    // RPC yalnız çağıranın kiracısının satırlarını döndürür; başka kiracının kimliği hiçbir sayfada yoktur.
    const { supabase } = rpcIstemcisi(kume(300, BASKA))
    const s = await seciliUrunleriOku(supabase, KIRACI, [id(1), id(2)])
    expect(s).toEqual({ durum: 'tamam', kayitlar: [] })
  })

  it('ERKEN RET: ilk sayfa toplamı tarama tavanından büyükse tek RPC çağrısıyla olculemedi (seçili kimlik ilk sayfada olsa bile)', async () => {
    const { supabase, cagrilar } = rpcIstemcisi(kume(SECILI_TARAMA_TAVANI * KIMLIK_SAYFA_BOYU + 1))
    expect(await seciliUrunleriOku(supabase, KIRACI, [id(1)])).toEqual({ durum: 'olculemedi' })
    expect(cagrilar).toHaveLength(1)
  })

  it('tavana tam sığan küme sonuna kadar taranır; bulunamayan (uydurma) kimlik sessizce düşer, hata değildir', async () => {
    const { supabase, cagrilar } = rpcIstemcisi(kume(SECILI_TARAMA_TAVANI * KIMLIK_SAYFA_BOYU))
    const s = await seciliUrunleriOku(supabase, KIRACI, [id(SECILI_TARAMA_TAVANI * KIMLIK_SAYFA_BOYU + 3000)])
    expect(s).toEqual({ durum: 'tamam', kayitlar: [] })
    expect(cagrilar).toHaveLength(SECILI_TARAMA_TAVANI)
  })

  it('hata yolları: 42501 yetkisiz; başka hata, ağ hatası, bozuk dönüş ve ikinci sayfa hatası olculemedi', async () => {
    expect(await seciliUrunleriOku(rpcIstemcisi(() => ({ error: { code: '42501' } })).supabase, KIRACI, [id(1)])).toEqual({ durum: 'yetkisiz' })
    expect(await seciliUrunleriOku(rpcIstemcisi(() => ({ error: { code: '22023' } })).supabase, KIRACI, [id(1)])).toEqual({ durum: 'olculemedi' })
    expect(await seciliUrunleriOku(rpcIstemcisi(() => ({ ag: true })).supabase, KIRACI, [id(1)])).toEqual({ durum: 'olculemedi' })
    expect(await seciliUrunleriOku(rpcIstemcisi(() => ({ data: 'bozuk' })).supabase, KIRACI, [id(1)])).toEqual({ durum: 'olculemedi' })
    let n = 0
    const ikinciHata = rpcIstemcisi((c) => {
      n += 1
      return n === 1 ? kume(450)(c) : { error: { code: '22023' } }
    })
    expect(await seciliUrunleriOku(ikinciHata.supabase, KIRACI, [id(1), id(300)])).toEqual({ durum: 'olculemedi' })
  })
})

describe('seciliUrunDosyaSatirlari', () => {
  it('seri sözlüğü 100\'lük parçalarla okunur ve Model/Tür değerleri satıra yazılır (aileId boşalır)', async () => {
    tur.mockReset()
    tur.mockImplementation(async (_s, _k, aileler) => ({
      durum: 'tamam',
      adlar: Object.fromEntries(aileler.filter((a): a is string => a !== null).map((a) => [a, { tr: `Tür ${a}`, en: null }])),
      kodlar: {},
    }))
    // 250 farklı seri: her model ayrı bir serinin üyesi.
    const kumeSeri = (c: RpcCagrisi): RpcYaniti => {
      const sayfa = Number(c.arg.p_sayfa)
      const boyut = Number(c.arg.p_boyut)
      const bas = (sayfa - 1) * boyut
      const adet = Math.max(0, Math.min(boyut, 250 - bas))
      return { data: { toplam: 250, sayfa, boyut, satirlar: Array.from({ length: adet }, (_, i) => satir(bas + i + 1, { aile_id: `a-${bas + i + 1}` })) } }
    }
    const { supabase } = rpcIstemcisi(kumeSeri)
    const s = await seciliUrunDosyaSatirlari(supabase, KIRACI, Array.from({ length: 250 }, (_, i) => id(i + 1)), 'tr')
    if (s.durum !== 'tamam') throw new Error('tamam beklendi')
    expect(s.kayitlar).toHaveLength(250)
    expect(tur.mock.calls.map((c) => c[2].length)).toEqual([100, 100, 50])
    expect(s.kayitlar.every((k) => k.aileId === null)).toBe(true)
    expect(s.kayitlar.find((k) => k.id === id(7))?.turAdTr).toBe('Tür a-7')
  })

  it('seri sözlüğünün bir parçası okunamazsa dosya YANLIŞ adla verilmez: olculemedi', async () => {
    tur.mockReset()
    tur.mockResolvedValue({ durum: 'olculemedi' })
    const { supabase } = rpcIstemcisi((c) => ({ data: { toplam: 1, sayfa: Number(c.arg.p_sayfa), boyut: Number(c.arg.p_boyut), satirlar: [satir(1, { aile_id: 'a-1' })] } }))
    expect(await seciliUrunDosyaSatirlari(supabase, KIRACI, [id(1)], 'tr')).toEqual({ durum: 'olculemedi' })
  })

  it('okuma yetkisiz ya da olculemedi ise sözlüğe hiç gidilmez', async () => {
    tur.mockReset()
    expect(await seciliUrunDosyaSatirlari(rpcIstemcisi(() => ({ error: { code: '42501' } })).supabase, KIRACI, [id(1)], 'tr')).toEqual({ durum: 'yetkisiz' })
    expect(tur).not.toHaveBeenCalled()
  })
})
