import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { describe, expect, it, vi } from 'vitest'

import { alanYazilabilirMi, kartSekmesiMi, kaynakSinifi, KART_SEKMELERI, UNOPIM_YAZILABILIR_ALANLAR } from './kart-tipleri'
import { kartKodGecerliMi, kartCoz, urunKartiniOku } from './kart-okuma'
import type { UrunSatiri } from './tipler'

const KIRACI = '11111111-1111-4111-8111-111111111111'
const ID = '33333333-3333-4333-8333-333333333333'
/** Mikrosaniyeli ham damga: dönüştürülürse (Date) bu metin tutmaz. */
const DAMGA = '2026-12-24T22:15:03.123456+00:00'

interface Yanit {
  data?: unknown
  error?: { code?: string } | null
}
interface Cagri {
  ad: string
  arg: Record<string, unknown>
}

/** Ad bazlı sahte istemci: liste ve okuma RPC'leri ayrı yanıtlanır; her çağrı kaydedilir. Ağ yok. */
function istemci(yanitlar: { liste?: Yanit | Yanit[] | Error; oku?: Yanit | Error }): { supabase: SupabaseClient<Database>; cagrilar: Cagri[] } {
  const cagrilar: Cagri[] = []
  let listeSirasi = 0
  const rpc = vi.fn(async (ad: string, arg: Record<string, unknown>) => {
    cagrilar.push({ ad, arg })
    let y: Yanit | Error | undefined
    if (ad === 'katalog_panel_model_liste') {
      const l = yanitlar.liste
      y = Array.isArray(l) ? l[Math.min(listeSirasi, l.length - 1)] : l
      listeSirasi += 1
    } else if (ad === 'katalog_panel_model_oku') y = yanitlar.oku
    if (y instanceof Error) throw y
    return { data: y?.data ?? null, error: y?.error ?? null }
  })
  return { supabase: { rpc } as unknown as SupabaseClient<Database>, cagrilar }
}

const listeSatiri = (sku: string, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID,
  sku,
  model_kodu: 'MK-1',
  ad_tr: 'Fan 1',
  ad_en: 'Fan EN 1',
  aile_id: '22222222-2222-4222-8222-222222222222',
  aile_ad_tr: 'Lineo',
  marka_ad: 'Vortice',
  durum: 'yayinda',
  teklif_modu: true,
  kdv_orani: 20,
  kaynak: 'unopim',
  guncelleme: DAMGA,
  gorsel_sayisi: 2,
  stok_adedi: null,
  fiyat: { min: 1250, max: 1250, para_birimi: 'TRY' },
  ...ek,
})
const sayfa = (satirlar: unknown[], toplam = satirlar.length, s = 1): Yanit => ({ data: { toplam, sayfa: s, boyut: 200, satirlar } })

const modelSatiri = (ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID,
  tenant_id: KIRACI,
  aile_id: '22222222-2222-4222-8222-222222222222',
  sku: 'FAN-1',
  model_kodu: 'MK-1',
  ad_tr: 'Fan 1',
  ad_en: 'Fan EN 1',
  kisa_aciklama_tr: 'Sessiz fan',
  kisa_aciklama_en: null,
  teknik: { debi: [1250, 'm3/h'], ses_db: 34, ip: 'IP44', kanatli: true, bos: '', kapali: false },
  ekstra: ['Sessiz', 'Enerji sınıfı A'],
  durum: 'yayinda',
  teklif_modu: true,
  kdv_orani: 20,
  kaynak: 'unopim',
  updated_at: DAMGA,
  created_at: '2026-12-01T00:00:00+00:00',
  ...ek,
})

const satirTipli = (ek: Record<string, unknown> = {}): UrunSatiri => ({
  id: ID,
  sku: 'FAN-1',
  modelKodu: 'MK-1',
  adTr: 'Fan 1',
  adEn: 'Fan EN 1',
  aileId: '22222222-2222-4222-8222-222222222222',
  aileAdTr: 'Lineo',
  markaAd: 'Vortice',
  durum: 'yayinda',
  teklifModu: true,
  kdvOrani: 20,
  gorselSayisi: 2,
  stokAdedi: null,
  fiyat: { min: 1250, max: 1250, paraBirimi: 'TRY' },
  ...ek,
})

describe('kartCoz: RPC satırı → görünüm modeli (VB-1..VB-14)', () => {
  it('alanlar eşlenir; seri, marka, görsel sayısı ve fiyat aynı ürünün liste satırından gelir', () => {
    const k = kartCoz(modelSatiri(), satirTipli())
    expect(k).not.toBeNull()
    expect(k).toMatchObject({
      id: ID,
      sku: 'FAN-1',
      modelKodu: 'MK-1',
      adTr: 'Fan 1',
      adEn: 'Fan EN 1',
      kisaAciklamaTr: 'Sessiz fan',
      kisaAciklamaEn: null,
      durum: 'yayinda',
      teklifModu: true,
      kdvOrani: 20,
      kaynak: 'unopim',
      seriAd: 'Lineo',
      markaAd: 'Vortice',
      gorselSayisi: 2,
      fiyat: { min: 1250, max: 1250, paraBirimi: 'TRY' },
    })
    expect(k?.maddeler).toEqual({ bicim: 'dizi', maddeler: ['Sessiz', 'Enerji sınıfı A'] })
  })

  it('updated_at HAM metin olarak korunur (mikrosaniye düşmez; PR2 p_beklenen_guncelleme)', () => {
    const k = kartCoz(modelSatiri(), satirTipli())
    expect(k?.guncelleme).toBe(DAMGA)
    expect(k?.guncelleme).not.toBe(new Date(DAMGA).toISOString())
  })

  it('teknik: dolu değerler ham anahtarla, verideki sırayla (sıralama sözlük sirasıyla kartta yapılır); boş metin ve false listelenmez (K7)', () => {
    const k = kartCoz(modelSatiri(), satirTipli())
    expect(k?.teknik).toEqual([
      { anahtar: 'debi', deger: { tur: 'sayi', sayi: 1250, birim: 'm3/h' }, ham: [1250, 'm3/h'] },
      { anahtar: 'ses_db', deger: { tur: 'sayi', sayi: 34, birim: null }, ham: 34 },
      { anahtar: 'ip', deger: { tur: 'metin', metin: 'IP44' }, ham: 'IP44' },
      { anahtar: 'kanatli', deger: { tur: 'evet' }, ham: true },
    ])
  })

  it('teknik nesne değilse (dizi, null) boş liste; karmaşık değer kısaltılmış metin olur', () => {
    expect(kartCoz(modelSatiri({ teknik: [1, 2] }), satirTipli())?.teknik).toEqual([])
    expect(kartCoz(modelSatiri({ teknik: null }), satirTipli())?.teknik).toEqual([])
    const uzun = Array.from({ length: 60 }, (_, i) => ({ q: i, p: i * 2 }))
    const t = kartCoz(modelSatiri({ teknik: { pq_curve: uzun } }), satirTipli())?.teknik[0]
    expect(t?.deger.tur).toBe('metin')
    expect(t?.deger.tur === 'metin' ? t.deger.metin.length : 0).toBeLessThanOrEqual(81)
  })

  it('maddeler: dizi tam, boş/null yok, nesne ya da metin olmayan eleman TANINMAYAN (PR2 göndermez)', () => {
    expect(kartCoz(modelSatiri({ ekstra: null }), satirTipli())?.maddeler).toEqual({ bicim: 'yok' })
    expect(kartCoz(modelSatiri({ ekstra: [] }), satirTipli())?.maddeler).toEqual({ bicim: 'yok' })
    expect(kartCoz(modelSatiri({ ekstra: { sinir_tr: 'x' } }), satirTipli())?.maddeler).toEqual({ bicim: 'taninmayan' })
    expect(kartCoz(modelSatiri({ ekstra: ['a', { x: 1 }] }), satirTipli())?.maddeler).toEqual({ bicim: 'taninmayan' })
  })

  it('kdv_orani metin olarak gelirse (numeric) sayıya çevrilir; sayı değilse satır güvenilmez (null)', () => {
    expect(kartCoz(modelSatiri({ kdv_orani: '10.5' }), satirTipli())?.kdvOrani).toBe(10.5)
    expect(kartCoz(modelSatiri({ kdv_orani: 'abc' }), satirTipli())).toBeNull()
  })

  it('zorunlu alan bozuksa ya da kimlik/SKU liste satırıyla uyuşmuyorsa null (yarım kart gösterilmez)', () => {
    for (const bozuk of [{ id: 5 }, { ad_tr: null }, { durum: 'zzz' }, { teklif_modu: 'evet' }, { updated_at: '' }, { updated_at: null }, { sku: 'BASKA' }, { id: 'baska' }]) {
      expect(kartCoz(modelSatiri(bozuk), satirTipli()), JSON.stringify(bozuk)).toBeNull()
    }
    expect(kartCoz(null, satirTipli())).toBeNull()
    expect(kartCoz([], satirTipli())).toBeNull()
  })

  it('boş metin alanları null olur; liste satırında seri/marka yoksa null (ekran "–" yazar)', () => {
    const k = kartCoz(modelSatiri({ model_kodu: '', ad_en: '', kisa_aciklama_tr: '' }), satirTipli({ aileAdTr: null, markaAd: null }))
    expect(k).toMatchObject({ modelKodu: null, adEn: null, kisaAciklamaTr: null, seriAd: null, markaAd: null })
  })
})

describe('kartCoz: teslim günü (URN-409, katalog_model.teslim_gun)', () => {
  it('0 ve 365 sınır değerleri okunur; NULL ve anahtarın hiç olmaması null (belirtilmemiş)', () => {
    expect(kartCoz(modelSatiri({ teslim_gun: 0 }), satirTipli())?.teslimGun).toBe(0)
    expect(kartCoz(modelSatiri({ teslim_gun: 365 }), satirTipli())?.teslimGun).toBe(365)
    expect(kartCoz(modelSatiri({ teslim_gun: 14 }), satirTipli())?.teslimGun).toBe(14)
    expect(kartCoz(modelSatiri({ teslim_gun: null }), satirTipli())?.teslimGun).toBeNull()
    expect(kartCoz(modelSatiri(), satirTipli())?.teslimGun).toBeNull()
  })

  it('tam sayı olmayan ya da aralık dışı ham değer (366, -1, 2.5, metin, nesne) uydurulmaz: null', () => {
    for (const ham of [366, -1, 2.5, 'x', '7', {}, [3], true]) expect(kartCoz(modelSatiri({ teslim_gun: ham }), satirTipli())?.teslimGun, String(ham)).toBeNull()
  })
})

describe('kaynak ve yazılabilir alan kuralı (VB-12..14, D-3, HL-6)', () => {
  it('kaynak: panel dışındaki her değer (unopim, NULL, bilinmeyen) UnoPIM sayılır', () => {
    expect(kaynakSinifi('panel')).toBe('panel')
    for (const k of ['unopim', null, undefined, '', 'baska', 5]) expect(kaynakSinifi(k)).toBe('unopim')
  })

  it('UnoPIM ürününde yalnız durum, teklif_modu, kdv_orani ve teslim_gun (ticari alan) yazılabilir', () => {
    expect([...UNOPIM_YAZILABILIR_ALANLAR]).toEqual(['durum', 'teklif_modu', 'kdv_orani', 'teslim_gun'])
    for (const a of ['durum', 'teklif_modu', 'kdv_orani', 'teslim_gun']) expect(alanYazilabilirMi('unopim', a), a).toBe(true)
    for (const a of ['ad_tr', 'ad_en', 'model_kodu', 'sku', 'teknik', 'ekstra', 'aile_id', 'kisa_aciklama_tr']) expect(alanYazilabilirMi('unopim', a), a).toBe(false)
  })

  it('elle eklenen üründe paket kolonları yazılır ama sku DEĞİL (güncellemede değişmez, VB-2)', () => {
    for (const a of ['ad_tr', 'ad_en', 'model_kodu', 'teknik', 'ekstra', 'durum', 'kdv_orani', 'teslim_gun']) expect(alanYazilabilirMi('panel', a), a).toBe(true)
    expect(alanYazilabilirMi('panel', 'sku')).toBe(false)
    expect(alanYazilabilirMi('panel', 'kaynak')).toBe(false)
  })
})

describe('sekme kimlikleri (UK-2)', () => {
  it('sekizi, ekrandaki sırayla; geçersiz değer sekme sayılmaz', () => {
    expect([...KART_SEKMELERI]).toEqual(['genel', 'teknik', 'gorsel', 'satis', 'tedarik', 'iliski', 'agac', 'gecmis'])
    expect(kartSekmesiMi('teknik')).toBe(true)
    for (const k of ['', 'TEKNIK', 'constructor', undefined, null, 5, 'yok']) expect(kartSekmesiMi(k), String(k)).toBe(false)
  })
})

describe('kartKodGecerliMi', () => {
  it('1..100 karakter, denetim karakteri yok; bunun dışı RPC\'ye gitmeden "yok"', () => {
    for (const k of ['FAN-1', 'AVE-13034', 'a.b_c']) expect(kartKodGecerliMi(k), k).toBe(true)
    for (const k of ['', 'x'.repeat(101), 'a\nb', 'a\u0000b']) expect(kartKodGecerliMi(k), JSON.stringify(k)).toBe(false)
  })
})

describe('urunKartiniOku (HL-1..HL-4)', () => {
  it('kiracı belirteçte yoksa RPC ÇAĞRILMAZ ve yetkisiz döner', async () => {
    const { supabase, cagrilar } = istemci({})
    expect(await urunKartiniOku(supabase, null, 'FAN-1')).toEqual({ durum: 'yetkisiz' })
    expect(cagrilar).toHaveLength(0)
  })

  it('geçersiz kod ağa çıkmadan "yok"', async () => {
    const { supabase, cagrilar } = istemci({})
    expect(await urunKartiniOku(supabase, KIRACI, 'a\nb')).toEqual({ durum: 'yok' })
    expect(cagrilar).toHaveLength(0)
  })

  it('SKU liste RPC\'siyle kimliğe çözülür (tam eşleşme), sonra kimlikle okunur; yalnız okuma RPC\'leri çağrılır', async () => {
    const { supabase, cagrilar } = istemci({
      liste: sayfa([listeSatiri('FAN-10', { id: 'baska-id' }), listeSatiri('FAN-1')]),
      oku: { data: modelSatiri() },
    })
    const s = await urunKartiniOku(supabase, KIRACI, 'FAN-1')
    expect(s.durum).toBe('tamam')
    expect(s.durum === 'tamam' ? s.kart.id : '').toBe(ID)
    expect(cagrilar.map((c) => c.ad)).toEqual(['katalog_panel_model_liste', 'katalog_panel_model_oku'])
    expect(cagrilar[0]?.arg).toMatchObject({ p_tenant: KIRACI, p_ara: 'FAN-1', p_sirala: 'sku', p_yon: 'asc', p_sayfa: 1, p_boyut: 200 })
    expect(cagrilar[1]?.arg).toEqual({ p_tenant: KIRACI, p_id: ID })
  })

  it('arama parçası eşleşmesi (FAN-10 ararken FAN-1 bulunmaz): tam eşleşme yoksa yok', async () => {
    const { supabase, cagrilar } = istemci({ liste: sayfa([listeSatiri('FAN-10', { id: 'x1' }), listeSatiri('FAN-11', { id: 'x2' })]) })
    expect(await urunKartiniOku(supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'yok' })
    expect(cagrilar.map((c) => c.ad)).toEqual(['katalog_panel_model_liste'])
  })

  it('tam eşleşme ilk sayfada yoksa sonraki sayfalara bakılır (en çok beş)', async () => {
    const { supabase, cagrilar } = istemci({
      liste: [sayfa([listeSatiri('A-1', { id: 'a' })], 450, 1), sayfa([listeSatiri('B-1', { id: 'b' })], 450, 2), sayfa([listeSatiri('FAN-1')], 450, 3)],
      oku: { data: modelSatiri() },
    })
    const s = await urunKartiniOku(supabase, KIRACI, 'FAN-1')
    expect(s.durum).toBe('tamam')
    expect(cagrilar.filter((c) => c.ad === 'katalog_panel_model_liste').map((c) => c.arg.p_sayfa)).toEqual([1, 2, 3])
  })

  it('beş sayfada bulunamayan ama daha çok sonuç olan arama "yok" DEĞİL, ölçülemedi (yanlış 404 verilmez)', async () => {
    const { supabase, cagrilar } = istemci({ liste: sayfa([listeSatiri('Z-1', { id: 'z' })], 5000, 1) })
    expect(await urunKartiniOku(supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'olculemedi' })
    expect(cagrilar.filter((c) => c.ad === 'katalog_panel_model_liste')).toHaveLength(5)
  })

  it('liste sonucu yok → yok (HL-2)', async () => {
    const { supabase } = istemci({ liste: sayfa([], 0) })
    expect(await urunKartiniOku(supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'yok' })
  })

  it('okuma RPC\'si NULL dönerse (satır yok, ya da başka kiracı) yok (HL-2)', async () => {
    const { supabase } = istemci({ liste: sayfa([listeSatiri('FAN-1')]), oku: { data: null } })
    expect(await urunKartiniOku(supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'yok' })
  })

  it('42501 (liste ya da okuma) yetkisiz; başka hata, istisna ve bozuk şekil ölçülemedi (HL-3, HL-4)', async () => {
    expect(await urunKartiniOku(istemci({ liste: { error: { code: '42501' } } }).supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'yetkisiz' })
    expect(await urunKartiniOku(istemci({ liste: sayfa([listeSatiri('FAN-1')]), oku: { error: { code: '42501' } } }).supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'yetkisiz' })
    expect(await urunKartiniOku(istemci({ liste: { error: { code: 'XX000' } } }).supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'olculemedi' })
    expect(await urunKartiniOku(istemci({ liste: sayfa([listeSatiri('FAN-1')]), oku: { error: { code: '57014' } } }).supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'olculemedi' })
    expect(await urunKartiniOku(istemci({ liste: sayfa([listeSatiri('FAN-1')]), oku: new Error('ağ') }).supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'olculemedi' })
    expect(await urunKartiniOku(istemci({ liste: sayfa([listeSatiri('FAN-1')]), oku: { data: { id: ID, sku: 'FAN-1' } } }).supabase, KIRACI, 'FAN-1')).toEqual({ durum: 'olculemedi' })
  })
})

describe('kartCoz: URN-404 (VB-6 tür, stok adedi gösterilmez)', () => {
  it('seri türü liste satırından gelir (TR ve EN); tür yoksa ya da RPC tür vermiyorsa null', () => {
    const k = kartCoz(modelSatiri(), { ...satirTipli(), turAdTr: 'Duvar fanı', turAdEn: 'Wall fan' })
    expect(k).toMatchObject({ turAdTr: 'Duvar fanı', turAdEn: 'Wall fan' })
    expect(kartCoz(modelSatiri(), satirTipli())).toMatchObject({ turAdTr: null, turAdEn: null })
    expect(kartCoz(modelSatiri(), { ...satirTipli(), turAdTr: null, turAdEn: null })).toMatchObject({ turAdTr: null, turAdEn: null })
  })

  it('stok adedi kart modelinde YOKTUR: liste satırında dolu olsa bile karta geçmez (OPS 26 Aralık: stok yalnız hareketten)', () => {
    const k = kartCoz(modelSatiri(), { ...satirTipli(), stokAdedi: 9876543 })
    expect(k).not.toBeNull()
    expect(Object.keys(k ?? {})).not.toContain('stokAdedi')
    expect(JSON.stringify(k)).not.toContain('9876543')
  })
})
