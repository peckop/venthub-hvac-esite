// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KatalogAile, KatalogEgriKademesi, KatalogMarka, KatalogModelOzet, KatalogSesKademesi } from '@/lib/services/katalog/tipler'
import { TUR_KOSULLARI } from './grup-bulucu-veri'
import { HESAPLA_GRUPLARI, MONTAJ_GRUP, MONTAJ_SERI, adayKur, kullanimCoz, montajTipi, type AdayKurGirdisi } from './hesapla-adaylar'

/**
 * URN-432 Hesapla veri seti kurucusu (HS2-105..113): `FanVeriSeti` sözleşme testi (`lib/hesaplayici/fan-tipler.ts`). Yalnız fikstür: canlı veriyle koşu yok.
 */

const AILE = {
  id: 'a-1', marka_id: 'mk-1', kategori_id: 'k-1', ust_aile_id: null, kod: 'avens-hiz-anahtarlari', seri_kodu: null, ad_tr: 'AVenS Hız Anahtarları',
  ad_en: 'AVenS Speed Switches', kisa_ad_tr: null, kisa_ad_en: null, slug_tr: 'avens-hiz-anahtarlari', slug_en: 'avens-speed-switches', aciklama_tr: null,
  aciklama_en: null, kapak_gorsel_yol: null, sira: 0,
} as KatalogAile
const MARKA = {
  id: 'mk-1', kod: 'avens', slug: 'avens', ad: 'AVenS', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
  yetkili_distributor: false, web_url: null, logo_yol: null, foto_yollari: [], sira: 1,
} as KatalogMarka

function model(o: Partial<KatalogModelOzet> = {}): KatalogModelOzet {
  return {
    id: 'm-1', aile_id: 'a-1', sku: 'AVE-01801', model_kodu: null, ad_tr: '5 A Hız Anahtarı', ad_en: 'AVenS 5 A Speed Controller', kisa_aciklama_tr: null,
    kisa_aciklama_en: null, slug_tr: 'avens-5a-hiz-anahtari', slug_en: 'avens-5a-speed-controller', teknik: {}, teklif_modu: true, ...o,
  } as KatalogModelOzet
}
const egri = (o: Partial<KatalogEgriKademesi> = {}): KatalogEgriKademesi =>
  ({ model_id: 'm-1', kademe_no: 1, etiket_tr: 'en düşük hız', etiket_en: 'lowest speed', egri_pq: [[0, 200], [400, 0]], ...o }) as KatalogEgriKademesi
const ses = (o: Partial<KatalogSesKademesi> = {}): KatalogSesKademesi =>
  ({ model_id: 'm-1', kademe_no: 1, etiket_tr: null, etiket_en: null, ses_lp_dba: 38.5, ses_lp_mesafe_m: 3, ...o }) as KatalogSesKademesi

function girdi(o: Partial<AdayKurGirdisi> = {}): AdayKurGirdisi {
  return {
    seriler: [AILE],
    modeller: new Map([['a-1', { modeller: [model()] }]]),
    markalar: [MARKA],
    kategoriler: new Map([['k-1', { kod: 'duct-fans', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans' }]]),
    egriKademeleri: [],
    sesKademeleri: [],
    kullanimlar: new Map(),
    ...o,
  }
}
const kategori = (kod: string) => new Map([['k-1', { kod, ad_tr: null, ad_en: null }]])

describe('adayKur', () => {
  it('tam kayıtlı model: bütün alanlar kaynağından gelir (TR)', () => {
    const sonuc = adayKur(
      girdi({
        modeller: new Map([['a-1', { modeller: [model({ teknik: { diameter_mm: 125 } })] }]]),
        // Kademeler ters sırada gelir: çıktı `kademe_no` sıralıdır.
        egriKademeleri: [egri({ kademe_no: 2, etiket_tr: 'en yüksek hız', etiket_en: 'highest speed', egri_pq: [[0, 300], [500, 0]] }), egri()],
        sesKademeleri: [ses({ kademe_no: 2, ses_lp_dba: 47 }), ses()],
        kullanimlar: new Map([['a-1', [{ mekan: 'banyo-tuvalet', uygun: 'evet', kaynak: 'Katalog s.58', bina: 'konut' }]]]),
      }),
      'tr',
    )
    expect(sonuc).toEqual({
      model: [{ s: 'AVE-01801', a: 'AVenS 5 A Hız Anahtarı', f: 'avens-hiz-anahtarlari', d: 'duct-fans', c: 125, y: 'kanal', e: 0, k: ['en düşük hız', 'en yüksek hız'], lp: [38.5, 47] }],
      egri: [[[[[0, 200], [400, 0]], null], [[[0, 300], [500, 0]], null]]],
      kullanim: { 'avens-hiz-anahtarlari': { 'banyo-tuvalet': ['evet', 'Katalog s.58'] } },
      dal: { 'duct-fans': 'Kanal Fanları' },
    })
  })

  it('İngilizce: ad, kademe adı ve grup adı İngilizce, başka dilden ödünç yok', () => {
    const s = adayKur(girdi({ egriKademeleri: [egri()] }), 'en')
    expect(s.model[0]).toMatchObject({ a: 'AVenS 5 A Speed Controller', k: ['lowest speed'] })
    expect(s.dal).toEqual({ 'duct-fans': 'Duct Fans' })
    const eksik = adayKur(girdi({ egriKademeleri: [egri({ etiket_en: null })], kategoriler: kategori('duct-fans') }), 'en')
    expect(eksik.model[0]?.k).toEqual([null])
    expect(eksik.dal).toEqual({})
  })

  it('kaydı olmayan alan null kalır ve model listede KALIR: eğrisiz, çapsız, sessiz, tipi belirsiz; kullanım kaydı olmayan seri anahtarsız', () => {
    const s = adayKur(
      girdi({
        modeller: new Map([['a-1', { modeller: [model({ teknik: { diameter_mm: 500 } })] }]]),
        kategoriler: kategori('axial-industrial-fans'),
        kullanimlar: new Map([['a-1', []]]),
      }),
      'tr',
    )
    expect(s.model).toEqual([{ s: 'AVE-01801', a: 'AVenS 5 A Hız Anahtarı', f: 'avens-hiz-anahtarlari', d: 'axial-industrial-fans', c: null, y: null, e: null, k: null, lp: null }])
    expect(s.egri).toEqual([])
    expect(s.kullanim).toEqual({})
    expect('avens-hiz-anahtarlari' in s.kullanim).toBe(false)
  })

  it('ağız çapı yalnız ağzın kanala bağlandığı gruplarda okunur; öteki grupta diameter_mm pervane çapıdır', () => {
    const cap = (grup: string) => adayKur(girdi({ modeller: new Map([['a-1', { modeller: [model({ teknik: { diameter_mm: 315 } })] }]]), kategoriler: kategori(grup) }), 'tr').model[0]?.c
    expect(cap('duct-fans')).toBe(315)
    expect(cap('bathroom-toilet-fans')).toBe(315)
    expect(cap('roof-fans')).toBeNull()
    expect(cap('centrifugal-fans')).toBeNull()
    expect(cap('smoke-exhaust-fans')).toBeNull()
  })

  it('markasız seri (marka listede yok): marka ön eki eklenmez', () => {
    const [m] = adayKur(girdi({ markalar: [] }), 'tr').model
    expect(m?.a).toBe('5 A Hız Anahtarı')
  })

  it('o dilde ad yoksa SKU yazılır (boş ad kalmaz)', () => {
    const [m] = adayKur(girdi({ modeller: new Map([['a-1', { modeller: [model({ ad_en: '' })] }]]) }), 'en').model
    expect(m?.a).toBe('AVE-01801')
  })

  it('tekrarlı eğri TEK kayıt: aynı eğrili modeller aynı kimliği paylaşır, farklı eğri yeni kimlik alır', () => {
    const modeller = [model({ id: 'm-1', sku: 'S1' }), model({ id: 'm-2', sku: 'S2' }), model({ id: 'm-3', sku: 'S3' })]
    const s = adayKur(
      girdi({
        modeller: new Map([['a-1', { modeller }]]),
        egriKademeleri: [egri({ model_id: 'm-1' }), egri({ model_id: 'm-2' }), egri({ model_id: 'm-3', egri_pq: [[0, 90], [100, 0]] })],
      }),
      'tr',
    )
    expect(s.model.map((m) => m.e)).toEqual([0, 0, 1])
    expect(s.egri).toHaveLength(2)
  })

  it('okunamayan (tek noktalı) kademe atlanır; kademe adları ve Lp kalan kademelerle aynı sırada kalır', () => {
    const s = adayKur(
      girdi({ egriKademeleri: [egri({ egri_pq: [[0, 100]] }), egri({ kademe_no: 2, etiket_tr: 'iki' })], sesKademeleri: [ses({ kademe_no: 2, ses_lp_dba: 44 })] }),
      'tr',
    )
    expect(s.model[0]).toMatchObject({ k: ['iki'], lp: [44] })
    expect(s.egri[0]).toHaveLength(1)
  })

  it('Lp: her kademenin 3 m değeri yoksa hiç yazılmaz (eksik dizi kademeyle eşleşmez); mesafesi bilinmeyen ya da başka mesafe sayılmaz', () => {
    const iki = [egri(), egri({ kademe_no: 2 })]
    expect(adayKur(girdi({ egriKademeleri: iki, sesKademeleri: [ses()] }), 'tr').model[0]?.lp).toBeNull()
    expect(adayKur(girdi({ egriKademeleri: iki, sesKademeleri: [ses(), ses({ kademe_no: 2, ses_lp_mesafe_m: 2 })] }), 'tr').model[0]?.lp).toBeNull()
    expect(adayKur(girdi({ egriKademeleri: iki, sesKademeleri: [ses(), ses({ kademe_no: 2, ses_lp_mesafe_m: null })] }), 'tr').model[0]?.lp).toBeNull()
    expect(adayKur(girdi({ egriKademeleri: iki, sesKademeleri: [ses(), ses({ kademe_no: 2, ses_lp_dba: 40 })] }), 'tr').model[0]?.lp).toEqual([38.5, 40])
  })

  it('Lp yedeği: yalnız tek kademeli modelde ve kademe satırında Lp yokken teknik noise_lpa_3m_db (adı 3 m söyler)', () => {
    const teknik = { noise_lpa_3m_db: 41.5 }
    const m = new Map([['a-1', { modeller: [model({ teknik })] }]])
    expect(adayKur(girdi({ modeller: m, egriKademeleri: [egri()] }), 'tr').model[0]?.lp).toEqual([41.5])
    expect(adayKur(girdi({ modeller: m, egriKademeleri: [egri(), egri({ kademe_no: 2 })] }), 'tr').model[0]?.lp).toBeNull()
    expect(adayKur(girdi({ modeller: m }), 'tr').model[0]?.lp).toBeNull()
  })

  it('aracın bilmediği kategori ve yedek parça / aksesuar modeli aday olmaz; model kalmayan serinin kullanım kaydı yazılmaz', () => {
    expect(adayKur(girdi({ kategoriler: kategori('speed-controllers') }), 'tr').model).toEqual([])
    expect(adayKur(girdi({ kategoriler: new Map() }), 'tr').model).toEqual([])
    const s = adayKur(
      girdi({ modeller: new Map([['a-1', { modeller: [model({ ad_tr: 'Montaj kasası' })] }]]), kullanimlar: new Map([['a-1', [{ mekan: 'oda', uygun: 'evet' }]]]) }),
      'tr',
    )
    expect(s).toEqual({ model: [], egri: [], kullanim: {}, dal: {} })
  })

  it('girdi değiştirilmez', () => {
    const g = girdi({ egriKademeleri: [egri({ kademe_no: 2 }), egri()], sesKademeleri: [ses()] })
    const once = JSON.stringify([g.egriKademeleri, g.sesKademeleri, g.modeller.get('a-1')])
    adayKur(g, 'tr')
    expect(JSON.stringify([g.egriKademeleri, g.sesKademeleri, g.modeller.get('a-1')])).toBe(once)
  })

  it('sonuç JSON-güvenlidir (unstable_cache JSON turundan değişmeden çıkar)', () => {
    const s = adayKur(girdi({ egriKademeleri: [egri()], sesKademeleri: [ses()], kullanimlar: new Map([['a-1', [{ mekan: 'oda', uygun: 'evet', kaynak: 'x' }]]]) }), 'tr')
    expect(JSON.parse(JSON.stringify(s))).toEqual(s)
  })
})

describe('montaj tipi tablosu (HS2-109)', () => {
  it('önce seri, sonra ürün grubu; tabloda yoksa boş', () => {
    expect(montajTipi('vortice-ca-md-e-rf', 'duct-fans')).toBe('cati')
    expect(montajTipi('vortice-ca-md-e-w', 'duct-fans')).toBe('duvar')
    expect(montajTipi('vortice-vorticel-ehp', 'axial-industrial-fans')).toBe('duvar')
    expect(montajTipi('vortice-torrette-tr-ed', 'smoke-exhaust-fans')).toBe('cati')
    expect(montajTipi('herhangi', 'duct-fans')).toBe('kanal')
    expect(montajTipi('herhangi', 'bathroom-toilet-fans')).toBe('duvar')
    expect(montajTipi('herhangi', 'roof-fans')).toBe('cati')
    // Metinde de tipi olmayan seriler belirsiz kalır (HS2-109).
    expect(montajTipi('vortice-vorticel-mhp', 'axial-industrial-fans')).toBeNull()
    expect(montajTipi('vortice-vorticel-mpc-e', 'axial-industrial-fans')).toBeNull()
    // Radyal, duman egzoz ve hücreli gruplar grup tablosundan tip almaz.
    expect(montajTipi('x', 'centrifugal-fans')).toBeNull()
  })

  it('grup tablosu bulucunun montaj verisiyle çelişmez ve her satırı bilinen bir gruba bağlıdır', () => {
    for (const [grup, tip] of Object.entries(MONTAJ_GRUP)) {
      expect(HESAPLA_GRUPLARI.has(grup)).toBe(true)
      expect(TUR_KOSULLARI[grup]?.montaj).toContain(tip)
    }
    expect(Object.values(MONTAJ_SERI).every((t) => t === 'cati' || t === 'duvar')).toBe(true)
  })
})

describe('kullanimCoz', () => {
  it('ilk kayıt kazanır; kaynak yoksa boş dizgi; geçersiz girdi ve dizi dışı değer null', () => {
    expect(
      kullanimCoz([
        { mekan: 'mutfak', uygun: 'evet', kaynak: ' s.4 ' },
        { mekan: 'mutfak', uygun: 'hayir' },
        { mekan: '', uygun: 'evet' },
        null,
        { mekan: 'oda', uygun: 3 },
        { mekan: 'depo', uygun: 'kosullu' },
      ]),
    ).toEqual({ mutfak: ['evet', 's.4'], depo: ['kosullu', ''] })
    expect(kullanimCoz(null)).toBeNull()
    expect(kullanimCoz({})).toBeNull()
    expect(kullanimCoz([])).toBeNull()
    expect(kullanimCoz([{ mekan: 'oda' }])).toBeNull()
  })
})
