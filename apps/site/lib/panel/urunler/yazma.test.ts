import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'

import { slugUret } from './slug'
import { rpcHatasiniEsle, urunuEkle, urunuGuncelle } from './yazma'

/**
 * TSR-260 PR2: yazma servisi. Ağ yok, CANLI VERİTABANI YOK: Supabase istemcisi sahte; her RPC çağrısı kaydedilir.
 * Beyaz liste, kaynak kuralı, kiracı kimliği, hata eşlemesi ve sızıntı testleri burada.
 */
const KIRACI = '11111111-1111-4111-8111-111111111111'
const ID = '33333333-3333-4333-8333-333333333333'
const SERI = '22222222-2222-4222-8222-222222222222'
const YENI_SERI = '77777777-7777-4777-8777-777777777777'
const DAMGA = '2026-12-24T22:15:03.123456+00:00'
const YENI_DAMGA = '2026-12-25T10:00:00.654321+00:00'

interface Yanit {
  data?: unknown
  error?: { code?: string; message?: string } | null
}
interface Cagri {
  ad: string
  arg: Record<string, unknown>
}

const listeSatiri = (ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID, sku: 'FAN-1', model_kodu: 'MK-1', ad_tr: 'Fan 1', ad_en: 'Fan EN 1', aile_id: SERI, aile_ad_tr: 'Lineo', marka_ad: 'Vortice', durum: 'yayinda',
  teklif_modu: true, kdv_orani: 20, kaynak: 'unopim', guncelleme: DAMGA, gorsel_sayisi: 2, stok_adedi: null, fiyat: null, ...ek,
})
const modelSatiri = (ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID, tenant_id: KIRACI, aile_id: SERI, sku: 'FAN-1', model_kodu: 'MK-1', ad_tr: 'Fan 1', ad_en: 'Fan EN 1', kisa_aciklama_tr: 'Sessiz fan', kisa_aciklama_en: null,
  teknik: { debi: [1250, 'm3/h'], ip: 'IP44' }, ekstra: ['Sessiz', 'Enerji sınıfı A'], durum: 'yayinda', teklif_modu: true, kdv_orani: 20, kaynak: 'unopim', updated_at: DAMGA, ...ek,
})

function istemci(o: { model?: Record<string, unknown>; yaz?: Yanit | Error; liste?: Record<string, unknown> }) {
  const cagrilar: Cagri[] = []
  const rpc = vi.fn(async (ad: string, arg: Record<string, unknown>) => {
    cagrilar.push({ ad, arg })
    if (ad === 'katalog_panel_model_liste') {
      const satir = o.liste ?? listeSatiri({ kaynak: o.model?.kaynak ?? 'unopim' })
      return { data: { toplam: 1, sayfa: 1, boyut: 200, satirlar: [satir] }, error: null }
    }
    if (ad === 'katalog_panel_model_oku') return { data: o.model ?? modelSatiri(), error: null }
    if (ad === 'katalog_urun_guncelle' || ad === 'katalog_urun_ekle') {
      if (o.yaz instanceof Error) throw o.yaz
      return { data: o.yaz?.data ?? null, error: o.yaz?.error ?? null }
    }
    return { data: null, error: null }
  })
  const yazmalar = () => cagrilar.filter((c) => c.ad.startsWith('katalog_urun_'))
  return { supabase: { rpc } as unknown as SupabaseClient<Database>, cagrilar, yazmalar }
}

const tamam = (islem: string, sku = 'FAN-1'): Yanit => ({ data: { id: ID, sku, updated_at: YENI_DAMGA, islem } })
const panelUrunu = (ek: Record<string, unknown> = {}) => modelSatiri({ kaynak: 'panel', slug_en: 'fan-en-1', ...ek })
const hataYaniti = (code: string, message = 'katalog_urun_guncelle: ham sql ayrintisi tenant=' + KIRACI): Yanit => ({ error: { code, message } })

describe('UnoPIM ürünü: beyaz liste (HL-6, derinlemesine savunma)', () => {
  it('durum, teklif_modu, kdv_orani RPC çağrısına AYNEN girer', async () => {
    const k = istemci({ yaz: tamam('guncelle') })
    const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { durum: 'taslak', teklif_modu: false, kdv_orani: 10 })
    expect(s).toEqual({ ok: true, islem: 'guncelle', sku: 'FAN-1', guncelleme: YENI_DAMGA })
    expect(k.yazmalar()).toHaveLength(1)
    expect(k.yazmalar()[0]).toEqual({
      ad: 'katalog_urun_guncelle',
      arg: { p_tenant_id: KIRACI, p_id: ID, p_alanlar: { durum: 'taslak', teklif_modu: false, kdv_orani: 10 }, p_beklenen_guncelleme: DAMGA },
    })
  })

  for (const alan of ['ad_tr', 'ad_en', 'kisa_aciklama_tr', 'kisa_aciklama_en', 'ekstra', 'teknik', 'model_kodu', 'sku', 'slug_tr', 'slug_en', 'kaynak', 'tenant_id', 'id', 'updated_at', 'created_at', 'hiz_profili', 'isi_egrisi', 'kontrol']) {
    it(`UnoPIM: ${alan} gönderilirse RPC ÇAĞRILMAZ ve kod hatası döner`, async () => {
      const k = istemci({ yaz: tamam('guncelle') })
      const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { durum: 'taslak', [alan]: alan === 'teknik' ? { debi: 5 } : 'x' })
      expect(s).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
      expect(k.yazmalar()).toHaveLength(0)
    })
  }

  // URN-430 (sunucu sınavı b): katalog (UnoPIM) ürününde seri DEĞİŞMEZ. Kaynak sunucuda okunur; aile_id RPC'nin 42501'iyle aynı sonucu (yetkisiz) alır ve RPC'ye ulaşmaz.
  for (const kaynak of ['unopim', null, 'baska']) {
    it(`UnoPIM (kaynak ${String(kaynak)}): geçerli bir aile_id bile gönderilse RPC ÇAĞRILMAZ ve yetkisiz döner`, async () => {
      const k = istemci({ model: modelSatiri({ kaynak }), yaz: tamam('guncelle') })
      const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { durum: 'taslak', aile_id: YENI_SERI })
      expect(s).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
      expect(k.yazmalar()).toHaveLength(0)
    })
  }

  it('kaynak NULL ya da bilinmeyen değerse UnoPIM sayılır (kilitli)', async () => {
    for (const kaynak of [null, 'baska', '']) {
      const k = istemci({ model: modelSatiri({ kaynak }), yaz: tamam('guncelle') })
      const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { ad_tr: 'Yeni ad' })
      expect(s, String(kaynak)).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
      expect(k.yazmalar()).toHaveLength(0)
    }
  })

  it('istemci kaynak beyan edemez: gövdedeki kaynak alanı reddedilir (panel ürünü gibi davranılmaz)', async () => {
    const k = istemci({ yaz: tamam('guncelle') })
    const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { kaynak: 'panel', ad_tr: 'Yeni' })
    expect(s.ok).toBe(false)
    expect(k.yazmalar()).toHaveLength(0)
  })
})

describe('panel ürünü: yazılabilir küme ve sistem alanları', () => {
  it('Genel ve Teknik alanları kabul edilir; slug/sku/kaynak gövdede YOK', async () => {
    const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
    const girdi = { ad_tr: 'Fan 1B', ad_en: null, kisa_aciklama_tr: 'Yeni', ekstra: ['Bir', 'İki'], teknik: { ip: 'IP54', debi: [1500, 'm3/h'] }, durum: 'taslak', teklif_modu: false, kdv_orani: 20 }
    const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, girdi)
    expect(s.ok).toBe(true)
    const arg = k.yazmalar()[0]?.arg as { p_alanlar: Record<string, unknown> }
    expect(arg.p_alanlar).toEqual(girdi)
    for (const yasak of ['sku', 'kaynak', 'tenant_id', 'id', 'created_at', 'updated_at', 'hiz_profili', 'isi_egrisi', 'hiz_profili_kaynak', 'isi_egrisi_kaynak', 'aile_id', 'model_kodu']) {
      expect(Object.keys(arg.p_alanlar), yasak).not.toContain(yasak)
    }
  })

  // URN-430: elle eklenen ürün başka seriye taşınabilir (aile_id); marka ve tür seriden gelir, teknik alana dokunulmaz.
  describe('seri değişimi (aile_id)', () => {
    it('(c) geçerli seri aile_id olarak p_alanlar\'a gider; p_beklenen_guncelleme korunur; teknik hiç gönderilmez', async () => {
      const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
      const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: YENI_SERI })
      expect(s).toEqual({ ok: true, islem: 'guncelle', sku: 'FAN-1', guncelleme: YENI_DAMGA })
      expect(k.yazmalar()).toEqual([{ ad: 'katalog_urun_guncelle', arg: { p_tenant_id: KIRACI, p_id: ID, p_alanlar: { aile_id: YENI_SERI }, p_beklenen_guncelleme: DAMGA } }])
    })

    it('(c) seri ve başka alan birlikte: ikisi de gider, teknik yoksa teknik yok', async () => {
      const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
      await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: YENI_SERI, ad_tr: 'Fan 1B' })
      const arg = k.yazmalar()[0]?.arg as { p_alanlar: Record<string, unknown> }
      expect(arg.p_alanlar).toEqual({ aile_id: YENI_SERI, ad_tr: 'Fan 1B' })
      expect(Object.keys(arg.p_alanlar)).not.toContain('teknik')
    })

    it('(d) aile_id kartın mevcut serisiyle aynıysa p_alanlar\'a EKLENMEZ: başka alan yoksa RPC hiç çağrılmaz (degismez)', async () => {
      const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
      expect(await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: SERI })).toEqual({ ok: true, islem: 'degismez', sku: 'FAN-1', guncelleme: DAMGA })
      expect(k.yazmalar()).toHaveLength(0)
      const k2 = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
      await urunuGuncelle(k2.supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: SERI, ad_tr: 'Fan 1B' })
      expect((k2.yazmalar()[0]?.arg as { p_alanlar: Record<string, unknown> }).p_alanlar).toEqual({ ad_tr: 'Fan 1B' })
    })

    it('(a) başka kiracının serisi: katalog_yukle "ebeveyn yok" reddi (23514) Seri alan hatası olur; seri değişmeden gelen 23514 eski eşlemede kalır', async () => {
      const k = istemci({ model: panelUrunu(), yaz: hataYaniti('23514', 'katalog_yukle: 1 satır reddedildi tenant=' + KIRACI) })
      const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: YENI_SERI })
      expect(s).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { aile_id: 'gecersiz' } } })
      expect(JSON.stringify(s)).not.toContain(KIRACI)
      const k2 = istemci({ model: panelUrunu(), yaz: hataYaniti('23514') })
      expect(await urunuGuncelle(k2.supabase, KIRACI, 'FAN-1', DAMGA, { ad_tr: 'Y' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: {} } })
    })

    it('(a) dış anahtar ihlali (23503) de alan hatası olur, ham mesaj ve kiracı sızmaz', async () => {
      const k = istemci({ model: panelUrunu(), yaz: hataYaniti('23503', 'insert or update on table "katalog_model" violates foreign key constraint "katalog_model_aile_fk" tenant=' + KIRACI) })
      const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: YENI_SERI })
      expect(s).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { aile_id: 'gecersiz' } } })
      expect(JSON.stringify(s)).not.toContain(KIRACI)
      expect(JSON.stringify(s)).not.toContain('katalog_model_aile_fk')
    })

    it('(a) güncelleme RPC\'si 42501 (kaynak kuralı) verirse yetkisiz; eski sürüm VH409 eski kalır', async () => {
      expect(await urunuGuncelle(istemci({ model: panelUrunu(), yaz: hataYaniti('42501') }).supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: YENI_SERI })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
      expect(await urunuGuncelle(istemci({ model: panelUrunu(), yaz: hataYaniti('VH409') }).supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: YENI_SERI })).toEqual({ ok: false, hata: { kod: 'eski' } })
    })

    it('uuid olmayan aile_id alan hatasıdır ve RPC çağrılmaz', async () => {
      const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
      expect(await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: 'x' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { aile_id: 'gecersiz' } } })
      expect(await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { aile_id: null })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { aile_id: 'zorunlu' } } })
      expect(k.yazmalar()).toHaveLength(0)
    })

    it('kiracı yoksa RPC çağrılmaz (yetkisiz)', async () => {
      const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
      expect(await urunuGuncelle(k.supabase, null, 'FAN-1', DAMGA, { aile_id: YENI_SERI })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
      expect(k.cagrilar).toHaveLength(0)
    })
  })

  for (const alan of ['sku', 'kaynak', 'tenant_id', 'id', 'created_at', 'updated_at', 'hiz_profili', 'isi_egrisi', 'hiz_profili_kaynak', 'isi_egrisi_kaynak', 'model_kodu', 'slug_tr', 'bilinmeyen']) {
    it(`panel: ${alan} güncellemede ASLA gönderilemez (RPC çağrılmaz)`, async () => {
      const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
      const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { ad_tr: 'Yeni ad', [alan]: 'x' })
      expect(s).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
      expect(k.yazmalar()).toHaveLength(0)
    })
  }

  it('teknik: kartta bulunmayan yeni anahtar kod hatası (PR2 yeni anahtar eklemez)', async () => {
    const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
    const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { teknik: { yeni_anahtar: 5 } })
    expect(s).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(k.yazmalar()).toHaveLength(0)
  })

  it('teknik: açık null o anahtarı siler (gövdede null aynen gider)', async () => {
    const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
    await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { teknik: { ip: null } })
    expect((k.yazmalar()[0]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ teknik: { ip: null } })
  })

  it('ekstra / teknik: gönderilmediyse çağrıda YOK; gönderildiyse tam değer (kısmi dizi dönüştürülmez)', async () => {
    const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
    await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { ad_tr: 'Yeni ad' })
    const a1 = (k.yazmalar()[0]?.arg as { p_alanlar: Record<string, unknown> }).p_alanlar
    expect(a1).toEqual({ ad_tr: 'Yeni ad' })
    expect('ekstra' in a1).toBe(false)
    await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { ekstra: ['Sessiz', 'Enerji sınıfı A', 'Yeni madde'] })
    expect((k.yazmalar()[1]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ ekstra: ['Sessiz', 'Enerji sınıfı A', 'Yeni madde'] })
  })

  it('değişen alan yoksa RPC çağrılmaz ve `degismez` döner (beklenen damga korunur)', async () => {
    const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
    const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, {})
    expect(s).toEqual({ ok: true, islem: 'degismez', sku: 'FAN-1', guncelleme: DAMGA })
    expect(k.yazmalar()).toHaveLength(0)
  })

  it('RPC `degismez` döndürürse sonuç degismez + yeni damga', async () => {
    const k = istemci({ model: panelUrunu(), yaz: tamam('degismez') })
    const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { ad_tr: 'Fan 1' })
    expect(s).toEqual({ ok: true, islem: 'degismez', sku: 'FAN-1', guncelleme: YENI_DAMGA })
  })

  it('yayına alırken slug_en boşsa ad_en\'den SUNUCUDA üretilir; dolu slug_en varsa gönderilmez', async () => {
    const k1 = istemci({ model: panelUrunu({ durum: 'taslak', slug_en: null }), yaz: tamam('guncelle') })
    await urunuGuncelle(k1.supabase, KIRACI, 'FAN-1', DAMGA, { durum: 'yayinda' })
    expect((k1.yazmalar()[0]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ durum: 'yayinda', slug_en: 'fan-en-1' })
    const k2 = istemci({ model: panelUrunu({ durum: 'taslak', slug_en: 'fan-en-1' }), yaz: tamam('guncelle') })
    await urunuGuncelle(k2.supabase, KIRACI, 'FAN-1', DAMGA, { durum: 'yayinda' })
    expect((k2.yazmalar()[0]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ durum: 'yayinda' })
    const k3 = istemci({ model: panelUrunu({ durum: 'taslak', slug_en: null }), yaz: tamam('guncelle') })
    await urunuGuncelle(k3.supabase, KIRACI, 'FAN-1', DAMGA, { kdv_orani: 10 })
    expect((k3.yazmalar()[0]?.arg as { p_alanlar: unknown }).p_alanlar).toEqual({ kdv_orani: 10 })
  })
})

describe('girdi doğrulama (uzunluk, tip, sınır)', () => {
  const dene = async (girdi: unknown, model = panelUrunu()) => {
    const k = istemci({ model, yaz: tamam('guncelle') })
    return { sonuc: await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, girdi), k }
  }

  it('ad 200, kısa açıklama 2000, madde 500, madde sayısı 50 sınırları: aşan alan hatası, RPC çağrılmaz', async () => {
    const uzun = (n: number) => 'a'.repeat(n + 1)
    for (const [girdi, alan] of [
      [{ ad_tr: uzun(200) }, 'ad_tr'],
      [{ ad_en: uzun(200) }, 'ad_en'],
      [{ kisa_aciklama_tr: uzun(2000) }, 'kisa_aciklama_tr'],
      [{ ekstra: [uzun(500)] }, 'ekstra'],
      [{ ekstra: Array.from({ length: 51 }, (_, i) => `m${i}`) }, 'ekstra'],
      [{ kdv_orani: 101 }, 'kdv_orani'],
      [{ kdv_orani: -1 }, 'kdv_orani'],
      [{ durum: 'silindi' }, 'durum'],
    ] as const) {
      const { sonuc, k } = await dene(girdi)
      expect(sonuc, alan).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { [alan]: 'gecersiz' } } })
      expect(k.yazmalar()).toHaveLength(0)
    }
  })

  it('ad_tr boş: zorunlu; tipi yanlış değerler gecersiz', async () => {
    expect((await dene({ ad_tr: '   ' })).sonuc).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { ad_tr: 'zorunlu' } } })
    expect((await dene({ kdv_orani: '20' })).sonuc).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { kdv_orani: 'gecersiz' } } })
    expect((await dene({ teklif_modu: 'evet' })).sonuc).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { teklif_modu: 'gecersiz' } } })
  })

  it('teknik değer boyutu ve türü sınırlıdır; sonsuz/NaN sayı reddedilir; NUL karakteri reddedilir', async () => {
    const k = (await dene({ teknik: { ip: 'x'.repeat(501) } })).sonuc
    expect(k).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { 'teknik.ip': 'gecersiz' } } })
    expect((await dene({ teknik: { ip: { icerik: 1 } } })).sonuc.ok).toBe(false)
    expect((await dene({ teknik: { ip: Number.POSITIVE_INFINITY } })).sonuc.ok).toBe(false)
    expect((await dene({ ad_tr: 'a' + String.fromCharCode(0) + 'b' })).sonuc.ok).toBe(false)
    expect((await dene({ teknik: JSON.parse('{"__proto__":1}') as unknown })).sonuc.ok).toBe(false)
    expect((await dene({ __proto__: 1, ...(JSON.parse('{"__proto__":1}') as object) })).sonuc.ok).toBe(false)
  })

  it('gövde nesne değilse kod hatası; beklenen damga biçimsizse RPC çağrılmaz', async () => {
    for (const bozuk of [null, 'x', 5, ['a']]) expect((await dene(bozuk)).sonuc).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
    for (const damga of ['', 'now', 'infinity', '2026-12-24 22:15:03', 'x'.repeat(100)]) {
      expect(await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', damga, { ad_tr: 'Y' }), damga).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    }
    expect(k.yazmalar()).toHaveLength(0)
  })
})

describe('kiracı kimliği YALNIZ oturumdan (parametre)', () => {
  it('kiracı yoksa (belirteçte yok) hiçbir RPC çağrılmaz: yetkisiz', async () => {
    const k = istemci({ yaz: tamam('guncelle') })
    expect(await urunuGuncelle(k.supabase, null, 'FAN-1', DAMGA, { durum: 'taslak' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(await urunuEkle(k.supabase, null, { sku: 'A-1', aile_id: SERI, ad_tr: 'Ad' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(k.cagrilar).toHaveLength(0)
  })

  it('gövdedeki tenant_id kiracı yerine geçmez: reddedilir; RPC her zaman parametredeki kiracıyla çağrılır', async () => {
    const baska = '99999999-9999-4999-8999-999999999999'
    const k = istemci({ model: panelUrunu(), yaz: tamam('guncelle') })
    expect((await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { tenant_id: baska, ad_tr: 'Y' })).ok).toBe(false)
    expect((await urunuEkle(k.supabase, KIRACI, { tenant_id: baska, sku: 'A-1', aile_id: SERI, ad_tr: 'Ad' })).ok).toBe(false)
    expect(k.yazmalar()).toHaveLength(0)
    await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { ad_tr: 'Y' })
    expect(k.cagrilar.every((c) => c.arg.p_tenant_id === KIRACI || c.arg.p_tenant === KIRACI)).toBe(true)
    expect(JSON.stringify(k.yazmalar())).not.toContain(baska)
  })
})

describe('okuma hâlleri (yazmadan önce)', () => {
  it('ürün yok: P0002 benzeri `yok`, RPC yazılmaz', async () => {
    const k = istemci({ yaz: tamam('guncelle') })
    const bos = vi.fn(async () => ({ data: { toplam: 0, sayfa: 1, boyut: 200, satirlar: [] }, error: null }))
    const s = await urunuGuncelle({ rpc: bos } as unknown as SupabaseClient<Database>, KIRACI, 'YOK-1', DAMGA, { durum: 'taslak' })
    expect(s).toEqual({ ok: false, hata: { kod: 'yok' } })
    expect(k.yazmalar()).toHaveLength(0)
  })

  it('okuma çöktüyse `ag` (yazma denenmez); okuma 42501 ise `yetkisiz`', async () => {
    const coktu = vi.fn(async () => {
      throw new Error('ağ')
    })
    expect(await urunuGuncelle({ rpc: coktu } as unknown as SupabaseClient<Database>, KIRACI, 'FAN-1', DAMGA, { durum: 'taslak' })).toEqual({ ok: false, hata: { kod: 'ag' } })
    const yetkisiz = vi.fn(async () => ({ data: null, error: { code: '42501' } }))
    expect(await urunuGuncelle({ rpc: yetkisiz } as unknown as SupabaseClient<Database>, KIRACI, 'FAN-1', DAMGA, { durum: 'taslak' })).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
  })
})

describe('hata kodu → HL eşlemesi ve sızıntı yok (HL-7..HL-10)', () => {
  const durumlar: [string, unknown][] = [
    ['22004', { kod: 'dogrulama', alanlar: {} }],
    ['22023', { kod: 'kayit-yapilamadi' }],
    ['VH409', { kod: 'eski' }],
    ['P0002', { kod: 'yok' }],
    ['42501', { kod: 'yetkisiz' }],
    ['54000', { kod: 'ag' }],
    ['XX000', { kod: 'kayit-yapilamadi' }],
  ]
  for (const [kod, beklenen] of durumlar) {
    it(`güncelleme: ${kod} → ${JSON.stringify(beklenen)}; ham SQL/kiracı sonuçta yok`, async () => {
      const k = istemci({ model: panelUrunu({ durum: 'taslak' }), yaz: hataYaniti(kod) })
      const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { kdv_orani: 10 })
      expect(s).toEqual({ ok: false, hata: beklenen })
      const metin = JSON.stringify(s)
      expect(metin).not.toContain('ham sql')
      expect(metin).not.toContain(KIRACI)
      expect(metin).not.toContain('katalog_urun')
    })
  }

  it('23514: yayında + ad_en boş → alan hatası ad_en; teknik gönderildiyse teknik; başka durumda genel', async () => {
    const yayin = istemci({ model: panelUrunu({ durum: 'taslak', ad_en: null }), yaz: hataYaniti('23514') })
    expect(await urunuGuncelle(yayin.supabase, KIRACI, 'FAN-1', DAMGA, { durum: 'yayinda' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { ad_en: 'zorunlu' } } })
    const teknik = istemci({ model: panelUrunu({ durum: 'taslak' }), yaz: hataYaniti('23514') })
    expect(await urunuGuncelle(teknik.supabase, KIRACI, 'FAN-1', DAMGA, { teknik: { ip: 'x' } })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { teknik: 'gecersiz' } } })
    const genel = istemci({ model: panelUrunu({ durum: 'taslak' }), yaz: hataYaniti('23514') })
    expect(await urunuGuncelle(genel.supabase, KIRACI, 'FAN-1', DAMGA, { kdv_orani: 5 })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: {} } })
  })

  it('ağ kopması: postgrest-js FIRLATMAZ, { error: { code: "" } } döner → `ag`; geçici kodlar (57014, 55P03) ve fırlatan istemci de `ag`', async () => {
    for (const yaz of [{ error: { code: '' } }, { error: {} }, hataYaniti('57014'), hataYaniti('55P03'), new Error('fetch failed')]) {
      const k = istemci({ model: panelUrunu(), yaz })
      expect(await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { kdv_orani: 5 })).toEqual({ ok: false, hata: { kod: 'ag' } })
    }
    const k = istemci({ model: panelUrunu(), yaz: new Error('fetch failed') })
    expect(await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { kdv_orani: 5 })).toEqual({ ok: false, hata: { kod: 'ag' } })
  })

  it('RPC dönüşü beklenen şekilde değilse `ag` (yeni damga bilinmiyor: istemci eski damgayla yeniden dener, VH409 yenilemeye yol açar)', async () => {
    const k = istemci({ model: panelUrunu(), yaz: { data: { id: ID } } })
    expect(await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { kdv_orani: 5 })).toEqual({ ok: false, hata: { kod: 'ag' } })
  })

  it('rpcHatasiniEsle: 23505 yalnız RPC\'nin sku çakışmasında model kodu hatasıdır', () => {
    const ip = { adEnBos: false, teknikGonderildi: false, yayinda: false }
    expect(rpcHatasiniEsle('23505', 'katalog_urun_ekle: sku zaten var: FAN-1', ip)).toEqual({ kod: 'dogrulama', alanlar: { sku: 'var' } })
    expect(rpcHatasiniEsle('23505', 'duplicate key value violates unique constraint "katalog_model_slug_key"', ip)).toEqual({ kod: 'kayit-yapilamadi' })
    expect(rpcHatasiniEsle(undefined, undefined, ip)).toEqual({ kod: 'ag' })
    expect(rpcHatasiniEsle('', undefined, ip)).toEqual({ kod: 'ag' })
    expect(rpcHatasiniEsle('XX999', undefined, ip)).toEqual({ kod: 'kayit-yapilamadi' })
  })
})

describe('güvenlik incelemesi düzeltmeleri (B2, B3, B6)', () => {
  it('B2: yayına geçişte 23514 teknik alanını suçlamaz (genel hata); yayına geçiş yokken teknik ipucu sürer', async () => {
    const yayin = istemci({ model: panelUrunu({ durum: 'taslak' }), yaz: hataYaniti('23514') })
    expect(await urunuGuncelle(yayin.supabase, KIRACI, 'FAN-1', DAMGA, { durum: 'yayinda', teknik: { ip: 'x' } })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: {} } })
    const kalici = istemci({ model: panelUrunu({ durum: 'yayinda' }), yaz: hataYaniti('23514') })
    expect(await urunuGuncelle(kalici.supabase, KIRACI, 'FAN-1', DAMGA, { teknik: { ip: 'x' } })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: {} } })
    const taslak = istemci({ model: panelUrunu({ durum: 'taslak' }), yaz: hataYaniti('23514') })
    expect(await urunuGuncelle(taslak.supabase, KIRACI, 'FAN-1', DAMGA, { teknik: { ip: 'x' } })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { teknik: 'gecersiz' } } })
  })

  it('B2: yeni üründe yayında 23514, ad_en doluysa yanlış alan gösterilmez (genel)', async () => {
    const k = istemci({ yaz: hataYaniti('23514') })
    expect(await urunuEkle(k.supabase, KIRACI, { sku: 'A-1', aile_id: SERI, ad_tr: 'Fan', ad_en: 'Fan', durum: 'yayinda' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: {} } })
  })

  it('B3: maddeler tanınmayan biçimdeyken ekstra gelirse RPC çağrılmaz', async () => {
    const k = istemci({ model: panelUrunu({ ekstra: { a_tr: 'x' } }), yaz: tamam('guncelle') })
    expect(await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { ekstra: ['Yeni'] })).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(k.yazmalar()).toHaveLength(0)
    expect((await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { kdv_orani: 5 })).ok).toBe(true)
  })

  it('B6: sku büyük harf genişlemesiyle (ß→SS) sınırı aşamaz; ASCII dışı sku reddedilir', async () => {
    const k = istemci({ yaz: tamam('ekle') })
    const tabanGirdi = { aile_id: SERI, ad_tr: 'Fan' }
    expect(await urunuEkle(k.supabase, KIRACI, { ...tabanGirdi, sku: 'ß'.repeat(51) })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { sku: 'gecersiz' } } })
    expect(await urunuEkle(k.supabase, KIRACI, { ...tabanGirdi, sku: 'ß' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { sku: 'gecersiz' } } })
    expect(await urunuEkle(k.supabase, KIRACI, { ...tabanGirdi, sku: 'A'.repeat(101) })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { sku: 'gecersiz' } } })
    expect(k.cagrilar).toHaveLength(0)
    expect((await urunuEkle(k.supabase, KIRACI, { ...tabanGirdi, sku: 'A'.repeat(100) })).ok).toBe(true)
  })
})

describe('teslim günü (URN-409): katalog_urun_ekle/guncelle p_satir ve p_alanlar teslim_gun, tam sayı 0-365', () => {
  const guncelle = async (kaynak: 'unopim' | 'panel', girdi: unknown) => {
    const k = istemci({ model: kaynak === 'panel' ? panelUrunu() : modelSatiri(), yaz: tamam('guncelle') })
    return { sonuc: await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, girdi), k }
  }

  for (const kaynak of ['unopim', 'panel'] as const) {
    it(`${kaynak}: 0, 14 ve 365 RPC p_alanlar içine AYNEN girer; null o alanı boşaltır`, async () => {
      for (const gun of [0, 14, 365, null]) {
        const { sonuc, k } = await guncelle(kaynak, { teslim_gun: gun })
        expect(sonuc, String(gun)).toMatchObject({ ok: true })
        expect(k.yazmalar()[0]?.arg).toMatchObject({ p_alanlar: { teslim_gun: gun } })
      }
    })

    it(`${kaynak}: -1, 366, ondalık, metin, NaN ve nesne teslim_gun alan hatasıdır (gecersiz); RPC çağrılmaz`, async () => {
      for (const kotu of [-1, 366, 2.5, '7', Number.NaN, {}, true]) {
        const { sonuc, k } = await guncelle(kaynak, { teslim_gun: kotu })
        expect(sonuc, String(kotu)).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { teslim_gun: 'gecersiz' } } })
        expect(k.yazmalar(), String(kotu)).toHaveLength(0)
      }
    })
  }

  it('ekle: teslim_gun p_satir içine girer; aralık dışı değer alan hatasıdır ve RPC çağrılmaz', async () => {
    const k = istemci({ yaz: tamam('ekle', 'FAN-9') })
    expect(await urunuEkle(k.supabase, KIRACI, { sku: 'fan-9', aile_id: SERI, ad_tr: 'Fan', teslim_gun: 0 })).toMatchObject({ ok: true })
    expect((k.cagrilar[0]?.arg as { p_satir: Record<string, unknown> }).p_satir.teslim_gun).toBe(0)
    const kotu = istemci({ yaz: tamam('ekle') })
    expect(await urunuEkle(kotu.supabase, KIRACI, { sku: 'fan-9', aile_id: SERI, ad_tr: 'Fan', teslim_gun: 366 })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { teslim_gun: 'gecersiz' } } })
    expect(kotu.cagrilar).toHaveLength(0)
  })
})

describe('yeni ürün (HL-5, UK-19)', () => {
  const GIRDI = { sku: 'fan-9', aile_id: SERI, ad_tr: 'Çatı Fanı Şık', ad_en: 'Roof Fan' }

  it('slug üretimi: Türkçe harfler, tire, bicim; boş sonuç boş', () => {
    expect(slugUret('Çatı Fanı Şık İğne')).toBe('cati-fani-sik-igne')
    expect(slugUret('  Fan -- 100 (m³/h)  ')).toBe('fan-100-m3-h')
    expect(slugUret('ÖĞÜŞ Iıİi')).toBe('ogus-iiii')
    expect(slugUret('***')).toBe('')
    expect(slugUret('a'.repeat(300)).length).toBeLessThanOrEqual(200)
    expect(slugUret('Fan').match(/^[a-z0-9]+(-[a-z0-9]+)*$/)).not.toBeNull()
  })

  it('RPC gövdesi: sku büyük harf, model_kodu = sku, slug_tr/slug_en sunucuda türetilir, durum taslak; kaynak/tenant_id YOK', async () => {
    const k = istemci({ yaz: tamam('ekle', 'FAN-9') })
    const s = await urunuEkle(k.supabase, KIRACI, GIRDI)
    expect(s).toEqual({ ok: true, islem: 'ekle', sku: 'FAN-9', guncelleme: YENI_DAMGA })
    expect(k.cagrilar).toHaveLength(1)
    expect(k.cagrilar[0]).toEqual({
      ad: 'katalog_urun_ekle',
      arg: {
        p_tenant_id: KIRACI,
        p_satir: { sku: 'FAN-9', aile_id: SERI, ad_tr: 'Çatı Fanı Şık', ad_en: 'Roof Fan', durum: 'taslak', model_kodu: 'FAN-9', slug_tr: 'cati-fani-sik', slug_en: 'roof-fan' },
      },
    })
  })

  it('ad_en yoksa slug_en gönderilmez', async () => {
    const k = istemci({ yaz: tamam('ekle', 'FAN-9') })
    await urunuEkle(k.supabase, KIRACI, { sku: 'FAN-9', aile_id: SERI, ad_tr: 'Fan' })
    const satir = (k.cagrilar[0]?.arg as { p_satir: Record<string, unknown> }).p_satir
    expect('slug_en' in satir).toBe(false)
    expect('ad_en' in satir).toBe(false)
  })

  it('zorunlu alanlar tek turda: seri, model adı, model kodu', async () => {
    const k = istemci({ yaz: tamam('ekle') })
    expect(await urunuEkle(k.supabase, KIRACI, {})).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { sku: 'zorunlu', aile_id: 'zorunlu', ad_tr: 'zorunlu' } } })
    expect(await urunuEkle(k.supabase, KIRACI, { sku: 'a b', aile_id: 'seri-degil', ad_tr: 'x' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { sku: 'gecersiz', aile_id: 'gecersiz' } } })
    expect(k.cagrilar).toHaveLength(0)
  })

  it('ad yalnız simgeden oluşuyorsa (slug üretilemez) ad_tr geçersiz; RPC çağrılmaz', async () => {
    const k = istemci({ yaz: tamam('ekle') })
    expect(await urunuEkle(k.supabase, KIRACI, { sku: 'A-1', aile_id: SERI, ad_tr: '***' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { ad_tr: 'gecersiz' } } })
    expect(k.cagrilar).toHaveLength(0)
  })

  for (const alan of ['kaynak', 'tenant_id', 'id', 'created_at', 'updated_at', 'slug_tr', 'slug_en', 'model_kodu', 'hiz_profili', 'isi_egrisi', 'teknik']) {
    it(`ekle: ${alan} istemciden KABUL EDİLMEZ`, async () => {
      const k = istemci({ yaz: tamam('ekle') })
      expect(await urunuEkle(k.supabase, KIRACI, { ...GIRDI, [alan]: 'x' })).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
      expect(k.cagrilar).toHaveLength(0)
    })
  }

  it('23505 (sku var) → model kodu alanı altı; VH409 olmayan ekleme hatası eşlemesi', async () => {
    const k = istemci({ yaz: hataYaniti('23505', 'katalog_urun_ekle: sku zaten var: FAN-9') })
    expect(await urunuEkle(k.supabase, KIRACI, GIRDI)).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { sku: 'var' } } })
  })

  it('yayında + ad_en yok: RPC 23514 → ad_en alan hatası', async () => {
    const k = istemci({ yaz: hataYaniti('23514') })
    expect(await urunuEkle(k.supabase, KIRACI, { sku: 'A-1', aile_id: SERI, ad_tr: 'Fan', durum: 'yayinda' })).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { ad_en: 'zorunlu' } } })
  })

  it('ağ kopması: `ag`; sızıntı yok (hem fırlatan hem boş kodlu dönüş)', async () => {
    const bos = istemci({ yaz: { error: { code: '', message: 'FetchError ' + KIRACI } } })
    expect(await urunuEkle(bos.supabase, KIRACI, GIRDI)).toEqual({ ok: false, hata: { kod: 'ag' } })
    const k = istemci({ yaz: new Error('fetch failed ' + KIRACI) })
    const s = await urunuEkle(k.supabase, KIRACI, GIRDI)
    expect(s).toEqual({ ok: false, hata: { kod: 'ag' } })
    expect(JSON.stringify(s)).not.toContain(KIRACI)
  })
})

describe('bilinmeyen SQLSTATE: sunucu günlüğü yalnız kod ve RPC adını taşır', () => {
  const gunlukSatirlari = (yaz: { readonly mock: { readonly calls: readonly (readonly unknown[])[] } }): string[] => yaz.mock.calls.map((c) => String(c[0]))

  it('güncellemede: günlükte SQLSTATE ve RPC adı var; mesaj, girdi ve kiracı kimliği yok; istemci sonucu değişmez', async () => {
    const yaz = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    try {
      const k = istemci({ model: panelUrunu(), yaz: hataYaniti('XX999', 'ham ayrinti tenant=' + KIRACI + ' girdi=GIZLI-ADI') })
      const s = await urunuGuncelle(k.supabase, KIRACI, 'FAN-1', DAMGA, { ad_tr: 'GIZLI-ADI' })
      expect(s).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
      const satirlar = gunlukSatirlari(yaz)
      expect(satirlar).toHaveLength(1)
      expect(satirlar[0]).toContain('XX999')
      expect(satirlar[0]).toContain('katalog_urun_guncelle')
      for (const yasak of [KIRACI, 'GIZLI-ADI', 'ham ayrinti']) expect(satirlar[0]).not.toContain(yasak)
    } finally {
      yaz.mockRestore()
    }
  })

  it('eklemede RPC adı katalog_urun_ekle; bilinen kodlar günlüğe yazılmaz', async () => {
    const yaz = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    try {
      const bilinmeyen = istemci({ yaz: hataYaniti('XX999') })
      await urunuEkle(bilinmeyen.supabase, KIRACI, { sku: 'A-1', aile_id: SERI, ad_tr: 'Fan' })
      expect(gunlukSatirlari(yaz).join('')).toContain('katalog_urun_ekle')
      yaz.mockClear()
      for (const kod of ['23505', '23514', '22023', 'VH409', 'P0002', '42501', '54000', '57014']) {
        await urunuEkle(istemci({ yaz: hataYaniti(kod) }).supabase, KIRACI, { sku: 'A-1', aile_id: SERI, ad_tr: 'Fan' })
      }
      expect(gunlukSatirlari(yaz)).toEqual([])
    } finally {
      yaz.mockRestore()
    }
  })

  it('kod biçimi bozuksa ham değer günlüğe girmez', () => {
    const yaz = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    try {
      rpcHatasiniEsle('x\nsahte satir ' + KIRACI, undefined, { adEnBos: false, teknikGonderildi: false, yayinda: false }, 'katalog_urun_ekle')
      const satirlar = gunlukSatirlari(yaz)
      expect(satirlar).toHaveLength(1)
      expect(satirlar[0]).not.toContain(KIRACI)
      expect(satirlar[0]?.trimEnd().split('\n')).toHaveLength(1)
    } finally {
      yaz.mockRestore()
    }
  })
})
