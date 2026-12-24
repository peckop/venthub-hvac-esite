import { describe, expect, it, vi } from 'vitest'
import type { KatalogAile, KatalogMarka, KatalogUstAile } from '@/lib/services/katalog/tipler'
import { aileOzetiSayi, aileSayfasi, type AileYukleyicileri } from './aile-sayfasi'
import type { SeriSayfasi } from './seri-sayfasi'

/**
 * Seri ailesi sayfası okuyucusu: sahte olan yalnız DB satırları ve alt seri sayfası; adres çözümü (rota tablosu), kapak kuralı ve sayı birleşimi
 * GERÇEKTİR. Beklenen değerler düz yazıdır (bağımsız kaynak: prototip `Aile.dc.html` 21 ve 157-159, canlı Lineo ailesi ölçümü).
 */

const BAZ: KatalogAile = {
  id: 'a-l', marka_id: 'm-v', kategori_id: 'k-kanal', ust_aile_id: 'u-lineo', kod: 'vortice-lineo', seri_kodu: 'LINEO',
  ad_tr: 'Vortice Lineo', ad_en: 'Vortice Lineo', kisa_ad_tr: null, kisa_ad_en: null, olcu_cizimi: null, seri_kaydi: null,
  slug_tr: 'vortice-lineo-kanal-fanlari', slug_en: 'vortice-lineo-inline-duct-fans',
  aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 1,
}
const ES: KatalogAile = { ...BAZ, id: 'a-es', kod: 'vortice-lineo-es', ad_tr: 'Vortice Lineo ES', ad_en: 'Vortice Lineo ES', slug_tr: 'vortice-lineo-es-kanal-tipi-fanlar', slug_en: 'vortice-lineo-es-in-duct-fans', sira: 2 }
const QUIET: KatalogAile = { ...BAZ, id: 'a-lq', kod: 'vortice-lineo-quiet', ad_tr: 'Vortice Lineo Quiet', ad_en: 'Vortice Lineo Quiet', slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans', sira: 3 }
const YOK: KatalogAile = { ...BAZ, id: 'a-yok', kod: 'yok', ad_tr: 'Adresi Çözülmeyen', ad_en: 'Unresolvable', slug_tr: 'rota-tablosunda-olmayan-seri', slug_en: 'unresolvable-series', sira: 4 }

const UST: KatalogUstAile = { id: 'u-lineo', marka_id: 'm-v', kod: 'lineo', ad: 'Lineo', slug_tr: 'vortice-lineo-serisi', slug_en: 'vortice-lineo-range', sira: 1 }
const MARKA: KatalogMarka = {
  id: 'm-v', kod: 'vortice', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
  yetkili_distributor: true, web_url: null, logo_yol: 'https://medya.venthub.com.tr/marka/vortice.svg', foto_yollari: [], sira: 1,
}

function seri(ad: string, ek: Partial<SeriSayfasi> = {}): SeriSayfasi {
  return {
    ad,
    adres: '/tr/urunler/x',
    marka: { ad: 'Vortice' },
    tanim: `${ad} açıklaması.`,
    kapakFoto: `https://medya.venthub.com.tr/urun/${ad}.webp`,
    kategoriler: [{ ad: 'Ticari ve Endüstriyel Fanlar' }, { ad: 'Kanal Tipi Fanlar' }],
    ustAile: { ad: 'Lineo' },
    modelSayisi: 4,
    modeller: [],
    sutunlar: [],
    suzgecler: [],
    ozet: { ses: '30,0', cap: 'Ø100–200', debi: '800', basinc: '300' },
    ozetSayi: { ses: 30, capAlt: 100, capUst: 200, debi: 800, basinc: 300 },
    ses: [],
    sesTablosuVar: false,
    egri: null,
    ailedekiler: [],
    tur: null,
    olcu: null,
    olcuAdlari: {},
    kayit: null,
    kasalar: [],
    ...ek,
  }
}

const BOS_SAYI = { ses: null, capAlt: null, capUst: null, debi: null, basinc: null }

function yukleyici(sayfalar: Record<string, SeriSayfasi | null>, ek: Partial<AileYukleyicileri> = {}): AileYukleyicileri {
  return {
    ustAile: async (slug) => (slug === UST.slug_tr || slug === UST.slug_en ? UST : null),
    ustAileSerileri: async () => [BAZ, ES, QUIET],
    markalar: async () => [MARKA],
    seri: async (slug) => sayfalar[slug] ?? null,
    icerik: async () => null,
    ...ek,
  }
}

const ADRES = '/tr/urunler/vortice-lineo-serisi'

describe('aileSayfasi: kapak (prototip heroV)', () => {
  it('ana fotoğraf en sessiz serinin; küçük resimler fotoğrafı olan her alt seri, seri sırasıyla', async () => {
    const y = yukleyici({
      'vortice-lineo-kanal-fanlari': seri('Lineo', { ozetSayi: { ses: 35, capAlt: 100, capUst: 315, debi: 2890, basinc: 526 } }),
      'vortice-lineo-es-kanal-tipi-fanlar': seri('Lineo ES', { ozetSayi: { ses: 33, capAlt: 100, capUst: 200, debi: 700, basinc: 250 } }),
      'vortice-lineo-quiet-sessiz-kanal-fanlari': seri('Lineo Quiet', { ozetSayi: { ses: 25, capAlt: 100, capUst: 315, debi: 2890, basinc: 526 } }),
    })
    const s = await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', y)
    expect(s?.kapak.foto).toBe('https://medya.venthub.com.tr/urun/Lineo Quiet.webp')
    expect(s?.kapak.kucukler.map((k) => k.ad)).toEqual(['Lineo', 'Lineo ES', 'Lineo Quiet'])
    expect(s?.kapak.kucukler[0]?.alt).toBe('Vortice · Lineo · Kanal Tipi Fanlar')
    expect(s?.kapak.alt).toBe('Vortice · Lineo · Kanal Tipi Fanlar')
    expect(s?.etiket).toBe('Vortice · Kanal Tipi Fanlar')
  })

  it('hiçbir seride ses yoksa fotoğrafı olan ilk seri ana fotoğraf olur; fotoğrafsız alt seri küçük resme girmez ve boş listesine yazılır', async () => {
    const y = yukleyici({
      'vortice-lineo-kanal-fanlari': seri('Lineo', { ozetSayi: BOS_SAYI }),
      'vortice-lineo-es-kanal-tipi-fanlar': seri('Lineo ES', { kapakFoto: undefined, ozetSayi: BOS_SAYI }),
      'vortice-lineo-quiet-sessiz-kanal-fanlari': seri('Lineo Quiet', { ozetSayi: BOS_SAYI }),
    })
    const s = await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', y)
    expect(s?.kapak.foto).toBe('https://medya.venthub.com.tr/urun/Lineo.webp')
    expect(s?.kapak.kucukler.map((k) => k.ad)).toEqual(['Lineo', 'Lineo Quiet'])
    expect(s?.bos).toContain('seri:vortice-lineo-es:foto')
    expect(s?.bos).toContain('seri:vortice-lineo:ses')
    expect(s?.ozet).toEqual({ ses: null, cap: null, debi: null, basinc: null })
  })

  it('hiçbir alt seride fotoğraf yoksa kapakta fotoğraf alanı yok ve küçük resim boş (uydurma yok)', async () => {
    const y = yukleyici({
      'vortice-lineo-kanal-fanlari': seri('Lineo', { kapakFoto: undefined }),
      'vortice-lineo-es-kanal-tipi-fanlar': seri('Lineo ES', { kapakFoto: undefined }),
      'vortice-lineo-quiet-sessiz-kanal-fanlari': seri('Lineo Quiet', { kapakFoto: undefined }),
    })
    const s = await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', y)
    expect(s?.kapak.foto).toBeUndefined()
    expect(s?.kapak.kucukler).toEqual([])
    expect(s?.bos).toContain('aile:foto')
  })
})

describe('aileSayfasi: sayılar, açıklama, seri listesi', () => {
  const ucSeri = {
    'vortice-lineo-kanal-fanlari': seri('Lineo', { tanim: null, modelSayisi: 8, ozetSayi: { ses: 35, capAlt: 100, capUst: 315, debi: 2890, basinc: 526 } }),
    'vortice-lineo-es-kanal-tipi-fanlar': seri('Lineo ES', { tanim: 'EC motorlu sürüm.', modelSayisi: 5, ozetSayi: { ses: 33, capAlt: 125, capUst: 200, debi: 700, basinc: 250 } }),
    'vortice-lineo-quiet-sessiz-kanal-fanlari': seri('Lineo Quiet', { tanim: 'Sessiz sürüm.', modelSayisi: 12, ozetSayi: { ses: 25, capAlt: 100, capUst: 315, debi: 2890, basinc: 526 } }),
  }

  it('aile sayıları alt serilerin birleşimi: en düşük ses, çap alt-üst, en yüksek debi ve basınç; model sayısı toplam', async () => {
    const s = await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', yukleyici(ucSeri))
    expect(s?.ozet).toEqual({ ses: '25,0', cap: 'Ø100–315', debi: '2.890', basinc: '526' })
    expect(s?.modelSayisi).toBe(25)
  })

  it('aile cümlesi ilk dolu seri açıklaması; hiçbirinde yoksa null ve boş listesine yazılır', async () => {
    expect((await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', yukleyici(ucSeri)))?.tanim).toBe('EC motorlu sürüm.')
    const bos = Object.fromEntries(Object.entries(ucSeri).map(([k, v]) => [k, { ...v, tanim: null }]))
    const s = await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', yukleyici(bos))
    expect(s?.tanim).toBeNull()
    expect(s?.bos).toContain('aile:tanim')
  })

  it('seriler katalog sırasıyla, adresleri rota tablosundan; adresi çözülmeyen satır atlanır, sayfası olmayan seri boş listesine yazılır', async () => {
    const y = yukleyici(
      { ...ucSeri, 'vortice-lineo-es-kanal-tipi-fanlar': null },
      { ustAileSerileri: async () => [BAZ, ES, QUIET, YOK] },
    )
    const seriMock = vi.spyOn(y, 'seri')
    const s = await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', y)
    expect(s?.seriler.map((x) => x.ad)).toEqual(['Lineo', 'Lineo Quiet'])
    expect(s?.seriler[0]?.adres).toBe('/tr/urunler/vortice-lineo-kanal-fanlari')
    expect(s?.bos).toContain('seri:vortice-lineo-es:sayfa')
    expect(seriMock).toHaveBeenCalledTimes(3)
  })

  it('kısa ad varsa kartta o görünür; marka ve logo satırdan gelir', async () => {
    const y = yukleyici({ ...ucSeri, 'vortice-lineo-kanal-fanlari': seri('Vortice Lineo', { kisaAd: 'Lineo' }) })
    const s = await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', y)
    expect(s?.seriler[0]?.ad).toBe('Lineo')
    expect(s?.seriler[0]?.kisaAd).toBe('Lineo')
    expect(s?.marka).toEqual({ ad: 'Vortice', logo: 'https://medya.venthub.com.tr/marka/vortice.svg' })
  })
})

describe('aileSayfasi: yok ve hata yolları', () => {
  it('üst aile yoksa null; adı boşsa null', async () => {
    expect(await aileSayfasi('olmayan', ADRES, 'tr', yukleyici({}))).toBeNull()
    const bosAd = yukleyici({}, { ustAile: async () => ({ ...UST, ad: '  ' }) })
    expect(await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', bosAd)).toBeNull()
  })

  it('hiç seri yoksa sayfa yine döner: boş seri listesi, sayı null, kapak fotoğrafsız', async () => {
    const y = yukleyici({}, { ustAileSerileri: async () => [] })
    const s = await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', y)
    expect(s?.seriler).toEqual([])
    expect(s?.modelSayisi).toBe(0)
    expect(s?.ozet).toEqual({ ses: null, cap: null, debi: null, basinc: null })
    expect(s?.kapak.kucukler).toEqual([])
  })

  it('marka satırı yoksa marka alanı yok ve etikette yalnız tür; okuma hatası yutulmaz', async () => {
    const y = yukleyici({ 'vortice-lineo-kanal-fanlari': seri('Lineo', { marka: undefined }) }, { markalar: async () => [] })
    const s = await aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', y)
    expect(s?.marka).toBeUndefined()
    expect(s?.etiket).toBe('Kanal Tipi Fanlar')
    expect(s?.bos).toContain('aile:marka')
    const hatali = yukleyici({}, { ustAileSerileri: async () => { throw new Error('okuma yok') } })
    await expect(aileSayfasi('vortice-lineo-serisi', ADRES, 'tr', hatali)).rejects.toThrow('okuma yok')
  })

  it('EN dilinde EN slug, EN ad ve EN sayı biçimi kullanılır', async () => {
    const y = yukleyici({
      'vortice-lineo-inline-duct-fans': seri('Lineo', { ozetSayi: { ses: 25.5, capAlt: 100, capUst: 315, debi: 2890, basinc: 526 } }),
    })
    const s = await aileSayfasi('vortice-lineo-range', '/en/products/vortice-lineo-range', 'en', y)
    expect(s?.seriler[0]?.adres).toBe('/en/products/vortice-lineo-inline-duct-fans')
    expect(s?.ozet.ses).toBe('25.5')
    expect(s?.ozet.debi).toBe('2,890')
  })
})

describe('aileOzetiSayi', () => {
  it('tanımsız ve boş özetleri atlar', () => {
    expect(aileOzetiSayi([undefined, BOS_SAYI])).toEqual(BOS_SAYI)
    expect(aileOzetiSayi([{ ses: 40, capAlt: 100, capUst: 150, debi: 1, basinc: 2 }, undefined, { ses: 30, capAlt: 80, capUst: 120, debi: 5, basinc: 1 }])).toEqual({ ses: 30, capAlt: 80, capUst: 150, debi: 5, basinc: 2 })
  })
})
