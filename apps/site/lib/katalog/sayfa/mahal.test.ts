// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type {
  KatalogAile,
  KatalogAileUygulama,
  KatalogBolumKalemi,
  KatalogMahal,
  KatalogMahalParcasi,
  KatalogModelOzet,
  KatalogUygulamaBolumu,
} from '@/lib/services/katalog/tipler'
import { bolumSeriKumeleri, mahalAileKimlikleri, mahalSecimleri, type MahalDunyasi } from './mahal'

/**
 * URN-212 D3: mahal seçimi, prototip `KT.alan` (katalog.js:563-577) + `seritSec` (AnaSayfa.dc.html:175-181) kurallarının SAF portu.
 * Beklenen sayılar prototipten (16 Aralık tarayıcı ölçümü) alınmıştır; sahte veri o sayıları üretecek biçimde kurulur, kod kuralları
 * ayrı ayrı sınanır. Girdiler DEĞİŞMEZ (JSON kıyası).
 */

function aile(kod: string, kategori: string, o: Partial<KatalogAile> = {}): KatalogAile {
  return {
    id: `a-${kod}`, marka_id: null, kategori_id: `k-${kategori}`, ust_aile_id: null, kod, seri_kodu: null, ad_tr: `Seri ${kod}`, ad_en: `Series ${kod}`,
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0, ...o,
  } as KatalogAile
}
function modeller(kod: string, n: number): KatalogModelOzet[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `m-${kod}-${i + 1}`, aile_id: `a-${kod}`, sku: `${kod}-${i + 1}`, model_kodu: null, ad_tr: `Model ${kod} ${i + 1}`, ad_en: `Model ${kod} ${i + 1}`,
    kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: `model-${kod}-${i + 1}`, slug_en: `model-${kod}-${i + 1}`, teknik: {}, teklif_modu: true,
  })) as KatalogModelOzet[]
}
const bolum = (id: string, alan: string, kod: string, sira: number, o: Partial<KatalogUygulamaBolumu> = {}): KatalogUygulamaBolumu =>
  ({ id, alan_id: `u-${alan}`, kod, sira, ad_tr: `Bölüm ${kod}`, ad_en: `Section ${kod}`, kural_etiket: null, kural_tur: [], ...o }) as KatalogUygulamaBolumu
const mahal = (kod: string, tip = 'mekan', o: Partial<KatalogMahal> = {}): KatalogMahal =>
  ({ id: `h-${kod}`, kod, tip, ad_tr: kod, ad_en: kod, mekanlar: [], baslik_tr: null, baslik_en: null, alt_tr: null, alt_en: null, hikaye_metin_tr: null, hikaye_metin_en: null, ...o }) as KatalogMahal
const parca = (mahalKod: string, bolumId: string, sira: number): KatalogMahalParcasi => ({ id: `p-${mahalKod}-${bolumId}`, mahal_id: `h-${mahalKod}`, bolum_id: bolumId, sira })
const etiket = (kod: string, alan: string): KatalogAileUygulama => ({ id: `e-${kod}-${alan}`, aile_id: `a-${kod}`, alan_id: `u-${alan}` })
const kalem = (bolumId: string, kod: string, haric = false): KatalogBolumKalemi => ({ id: `kl-${bolumId}-${kod}`, bolum_id: bolumId, aile_id: `a-${kod}`, sira: 0, haric })

interface SeriTanimi { kod: string; kategori: string; n: number; alanlar?: string[]; foto?: boolean; ad?: Partial<KatalogAile> }

/** Bir dünya kurar: seriler (etiketleriyle), bölümler, mahaller; modeller ve fotoğraflı küme ayrıca döner. */
function dunya(seriler: SeriTanimi[], bolumler: KatalogUygulamaBolumu[], mahaller: KatalogMahal[], parcalar: KatalogMahalParcasi[], kalemler: KatalogBolumKalemi[] = []) {
  const alanlar = [...new Set(bolumler.map((b) => b.alan_id))].map((id) => ({ id, kod: id.replace(/^u-/, '') }))
  const kategoriler = new Map<string, { kod: string; kokKod: string }>()
  for (const s of seriler) kategoriler.set(`k-${s.kategori}`, { kod: s.kategori, kokKod: 'ticari-fan' })
  const d: MahalDunyasi = {
    mahaller, parcalar, bolumler, kalemler, alanlar,
    etiketler: seriler.flatMap((s) => (s.alanlar ?? []).map((a) => etiket(s.kod, a))),
    aileler: seriler.map((s, i) => aile(s.kod, s.kategori, { sira: i, ...s.ad })),
    kategoriler,
  }
  const modelMap = new Map(seriler.map((s) => [`a-${s.kod}`, modeller(s.kod, s.n)] as const))
  const fotografli = new Set(seriler.filter((s) => s.foto).flatMap((s) => (modelMap.get(`a-${s.kod}`) ?? []).map((m) => m.id)))
  return { d, modelMap, fotografli }
}

const seri = (kod: string, kategori: string, n: number, alanlar: string[] = [], o: Partial<SeriTanimi> = {}): SeriTanimi => ({ kod, kategori, n, alanlar, ...o })
const kodlar = (ml: { secilen: { aile: KatalogAile }[] }) => ml.secilen.map((s) => s.aile.kod)
/** Seri kodları, tekil (bir seri birden çok turda kart verebilir). */
const seriKumesi = (ml: { secilen: { aile: KatalogAile }[] }) => [...new Set(kodlar(ml))].sort()

describe('kural: etiket + kategori (prototip kuSet)', () => {
  const S = [
    ...Array.from({ length: 12 }, (_, i) => seri(`b${String(i).padStart(2, '0')}`, 'bathroom-toilet-fans', 5, ['konut'])),
    seri('etiketsiz', 'bathroom-toilet-fans', 9, ['ofis']),
    seri('baska-tur', 'duct-fans', 9, ['konut']),
  ]
  const B = [bolum('b-banyo', 'konut', 'banyo', 0, { kural_etiket: 'konut', kural_tur: ['bathroom-toilet-fans'] })]

  it('yalnız o alan etiketini taşıyan VE kural kategorisindeki seriler girer; şerit en çok 10 kart, seri başına bir model (her seriden ilk tur)', () => {
    const { d, modelMap, fotografli } = dunya(S, B, [mahal('banyo')], [parca('banyo', 'b-banyo', 0)])
    const sonuc = mahalSecimleri(d, 'tr', modelMap, fotografli).get('banyo')
    expect(sonuc?.seritler).toHaveLength(1)
    const serit = sonuc?.seritler[0]
    expect(serit?.id).toBe('as-m-konut-banyo')
    expect(serit?.ad).toBe('Bölüm banyo')
    expect(serit?.secilen).toHaveLength(10)
    expect(new Set(serit?.secilen.map((s) => s.aile.kod)).size).toBe(10)
    expect(serit?.secilen.map((s) => s.aile.kod)).not.toContain('etiketsiz')
    expect(serit?.secilen.map((s) => s.aile.kod)).not.toContain('baska-tur')
  })

  it('seri azsa ikinci ve üçüncü tur: üç seri x 5 model = 10 kart, ilk tur her seriden ilk model', () => {
    const { d, modelMap, fotografli } = dunya([seri('x', 'duct-fans', 5, ['konut']), seri('y', 'duct-fans', 5, ['konut']), seri('z', 'duct-fans', 5, ['konut'])], [bolum('b1', 'konut', 'kanal', 0, { kural_etiket: 'konut', kural_tur: ['duct-fans'] })], [mahal('m')], [parca('m', 'b1', 0)])
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit?.secilen).toHaveLength(10)
    expect(serit?.secilen.slice(0, 3).map((s) => s.model.sku)).toEqual(['x-1', 'y-1', 'z-1'])
    expect(serit?.secilen.slice(3, 6).map((s) => s.model.sku)).toEqual(['x-2', 'y-2', 'z-2'])
  })

  it('model sayısı çoktan aza: çok modelli seri önce (fotoğraf eşitken)', () => {
    const { d, modelMap, fotografli } = dunya([seri('az', 'duct-fans', 2, ['konut']), seri('cok', 'duct-fans', 8, ['konut']), seri('orta', 'duct-fans', 4, ['konut'])], [bolum('b1', 'konut', 'kanal', 0, { kural_etiket: 'konut', kural_tur: ['duct-fans'] })], [mahal('m')], [parca('m', 'b1', 0)])
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && kodlar(serit).slice(0, 3)).toEqual(['cok', 'orta', 'az'])
  })

  it('fotoğraflı seri önce, model sayısından bağımsız', () => {
    const { d, modelMap, fotografli } = dunya([seri('cok', 'duct-fans', 8, ['konut']), seri('fotolu', 'duct-fans', 2, ['konut'], { foto: true })], [bolum('b1', 'konut', 'kanal', 0, { kural_etiket: 'konut', kural_tur: ['duct-fans'] })], [mahal('m')], [parca('m', 'b1', 0)])
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && kodlar(serit).slice(0, 2)).toEqual(['fotolu', 'cok'])
  })
})

describe('sıra: eşit model sayısında önce kural_tur sırası, sonra tür içi sıra, en sonda kalemle eklenenler (prototip [...kural, ...icerik], KT.alan hepsi.sort kararlı)', () => {
  // Yayındaki seri sırası (sira, kod) türleri karıştırır: a1, b1, a2, b2, k1.
  const S = [seri('a1', 'a', 4, ['u']), seri('b1', 'b', 4, ['u']), seri('a2', 'a', 4, ['u']), seri('b2', 'b', 4, ['u']), seri('k1', 'c', 4, [])]
  const kalemli = [kalem('b1', 'k1')]

  it('kural_tur ["b","a"]: önce b türünün serileri (kendi sırasıyla), sonra a, en sonda kalemle eklenen', () => {
    const { d, modelMap, fotografli } = dunya(S, [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['b', 'a'] })], [mahal('m')], [parca('m', 'b1', 0)], kalemli)
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && kodlar(serit).slice(0, 5)).toEqual(['b1', 'b2', 'a1', 'a2', 'k1'])
  })

  it('kural_tur ["a","b"] aynı seri kümesinde farklı sıra verir (sıra seri sırasından değil kural_tur sırasından gelir)', () => {
    const { d, modelMap, fotografli } = dunya(S, [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a', 'b'] })], [mahal('m')], [parca('m', 'b1', 0)], kalemli)
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && kodlar(serit).slice(0, 5)).toEqual(['a1', 'a2', 'b1', 'b2', 'k1'])
  })

  it('kural_etiket boşken de aynı: kural_tur sırası, sonra tür içi sıra', () => {
    const { d, modelMap, fotografli } = dunya(S, [bolum('b1', 'u', 'x', 0, { kural_tur: ['b', 'a'] })], [mahal('m')], [parca('m', 'b1', 0)])
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && kodlar(serit).slice(0, 4)).toEqual(['b1', 'b2', 'a1', 'a2'])
  })

  it('model sayısı sıralamayı yine bozar: çok modelli seri kural sırasının önüne geçer (sıralama kararlı, eşitlikte kural sırası)', () => {
    const S2 = [seri('a1', 'a', 4, ['u']), seri('b1', 'b', 4, ['u']), seri('a-cok', 'a', 9, ['u'])]
    const { d, modelMap, fotografli } = dunya(S2, [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['b', 'a'] })], [mahal('m')], [parca('m', 'b1', 0)])
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && kodlar(serit).slice(0, 3)).toEqual(['a-cok', 'b1', 'a1'])
  })
})

describe('sıra: eşitlikte prototipin mekân seri sırası (KTL-165, prototip `dal.<tür>.aile`)', () => {
  // Genel şeritte qbk önde, mekân şeridinde at önde (prototip aynı çifti iki yerde farklı sıralar).
  const QBK = 'vortice-vort-qbk-sal-kc-evo'
  const AT = 'nicotra-gebhardt-at'
  const ilk = (d: ReturnType<typeof dunya>) => {
    const serit = mahalSecimleri(d.d, 'tr', d.modelMap, d.fotografli).get('m')?.seritler[0]
    return serit && kodlar(serit).slice(0, 3)
  }

  it('kural serileri: eşit sayıda mekân sırası (yayındaki sira eşitse); listede olmayan seri sona düşer', () => {
    const S = [seri('yeni', 'a', 4, ['u']), seri(QBK, 'a', 4, ['u'], { ad: { sira: 0 } }), seri(AT, 'a', 4, ['u'], { ad: { sira: 0 } })]
    const d = dunya(S.map((s) => ({ ...s, ad: { sira: 0 } })), [bolum('b1', 'u', 'x', 0, { kural_tur: ['a'] })], [mahal('m')], [parca('m', 'b1', 0)])
    expect(ilk(d)).toEqual([AT, QBK, 'yeni'])
  })

  it('kalemle eklenenler: kalem sırası eşitse mekân sırası', () => {
    const S = [seri(QBK, 'a', 4), seri(AT, 'a', 4)]
    const d = dunya(S, [bolum('b1', 'u', 'x', 0)], [mahal('m')], [parca('m', 'b1', 0)], [kalem('b1', QBK), kalem('b1', AT)])
    expect(ilk(d)?.slice(0, 2)).toEqual([AT, QBK])
  })

  it('DB sira eşitliği BOZMAZ (prototipte sira yoktur): mekân sırası kazanır; yalnız mekân sırasında olmayan seriler arasında sira sıralar', () => {
    const S = [seri(QBK, 'a', 4, ['u']), seri(AT, 'a', 4, ['u']), seri('yeni-b', 'a', 4, ['u']), seri('yeni-a', 'a', 4, ['u'])]
    const d = dunya(S.map((s, i) => ({ ...s, ad: { sira: 10 - i } })), [bolum('b1', 'u', 'x', 0, { kural_tur: ['a'] })], [mahal('m')], [parca('m', 'b1', 0)])
    expect(ilk(d)?.slice(0, 2)).toEqual([AT, QBK])
    const kume = bolumSeriKumeleri(d.d).get('b1')
    expect(kume?.aileler.map((a) => a.kod)).toEqual([AT, QBK, 'yeni-a', 'yeni-b'])
  })
})

describe('sıra: prototip `KT.alan` ile aynı dizi (URN-410; banyo ve yaşam/çalışma alanı, DB sira değerleri GERÇEK)', () => {
  /** [kod, DB sira, prototip model sayısı]; DB okuma sırası (sira, kod). */
  const BANYO: [string, number, number][] = [
    ['vortice-k-range', 0, 2], ['vortice-notus', 0, 2], ['vortice-vort-press', 0, 10], ['vortice-vort-quadro-evo', 0, 23], ['vortice-vortice-bravo-s', 0, 4],
    ['vortice-punto', 10, 47], ['vortice-vario', 10, 10], ['vortice-vort-quadro', 10, 11], ['vortice-punto-filo', 20, 21], ['vortice-vario-i', 20, 6],
    ['vortice-vort-quadro-i', 20, 9], ['vortice-punto-four', 30, 6], ['vortice-punto-ghost', 40, 11], ['vortice-punto-evo-flexo', 50, 6], ['vortice-punto-evo', 60, 10],
    ['vortice-punto-evo-es', 70, 2], ['vortice-punto-evo-gold', 80, 8], ['vortice-ariett', 90, 5],
  ]
  /** Prototip `KT.alan(konut-havalandirmasi, banyo-tuvalet).seriler` (prototip tarayıcı ölçümü, 26 Aralık). */
  const BANYO_PROTOTIP = [
    'vortice-punto=47', 'vortice-vort-quadro-evo=23', 'vortice-punto-filo=21', 'vortice-punto-ghost=11', 'vortice-vort-quadro=11', 'vortice-punto-evo=10',
    'vortice-vario=10', 'vortice-vort-press=10', 'vortice-vort-quadro-i=9', 'vortice-punto-evo-gold=8', 'vortice-punto-evo-flexo=6', 'vortice-punto-four=6',
    'vortice-vario-i=6', 'vortice-ariett=5', 'vortice-vortice-bravo-s=4', 'vortice-k-range=2', 'vortice-punto-evo-es=2', 'vortice-notus=2',
  ]
  /** Sayfanın seri kartı sırası (uygulama-alanlari.ts: kümenin sırası, model sayısına göre çoktan aza KARARLI). */
  const kartSirasi = (d: ReturnType<typeof dunya>, bolumId: string, n: ReadonlyMap<string, number>) =>
    (bolumSeriKumeleri(d.d).get(bolumId)?.aileler ?? []).map((a) => [a.kod, n.get(a.kod) ?? 0] as const).sort((p, q) => q[1] - p[1]).map(([kod, sayi]) => `${kod}=${sayi}`)

  it('banyo: DB etiketi kuralı genişletse de eşit sayılı serilerin sırası prototipteki gibi (Ghost, Quadro · Evo, Vario, Press · Flexo, Four, Vario I · K, Evo ES, Notus)', () => {
    const kalemde = BANYO.map(([kod]) => kod).filter((kod) => !['vortice-punto-evo-flexo', 'vortice-vortice-bravo-s'].includes(kod))
    const d = dunya(
      BANYO.map(([kod, sira, n]) => seri(kod, 'bathroom-toilet-fans', n, ['konut'], { ad: { sira } })),
      [bolum('b-banyo', 'konut', 'banyo-tuvalet', 0, { kural_etiket: 'konut', kural_tur: ['bathroom-toilet-fans'] })],
      [mahal('banyo-tuvalet')],
      [parca('banyo-tuvalet', 'b-banyo', 0)],
      kalemde.map((kod) => kalem('b-banyo', kod)),
    )
    expect(kartSirasi(d, 'b-banyo', new Map(BANYO.map(([kod, , n]) => [kod, n])))).toEqual(BANYO_PROTOTIP)
  })

  it('yaşam ve çalışma alanı kanal bölümü: etiketli kanal serileri prototip sırasında (RF, W, ES, V0, Lineo ES eşit sayıda dal sırası)', () => {
    const KANAL: [string, number][] = [
      ['vortice-lineo', 18], ['vortice-qbk-he-comfort', 15], ['vortice-qbk-he-sal', 15], ['vortice-lineo-quiet', 12], ['vortice-ca-md-e-rf', 9], ['vortice-ca-md-e-w', 9],
      ['vortice-ca-es', 8], ['vortice-ca-v0', 8], ['vortice-lineo-es', 8], ['vortice-ca-in-line-quiet', 7], ['vortice-ca-in-line', 7], ['vortice-lineo-quiet-es', 7],
    ]
    // Prototip dizisi (CA V0 prototipte 12 model; sitede taslak modeller hariç 8: Katalog verisi): ca-es, ca-v0, lineo-es dal sırası ca-es < ca-v0 < lineo-es.
    const beklenen = ['vortice-lineo=18', 'vortice-qbk-he-comfort=15', 'vortice-qbk-he-sal=15', 'vortice-lineo-quiet=12', 'vortice-ca-md-e-rf=9', 'vortice-ca-md-e-w=9', 'vortice-ca-es=8', 'vortice-ca-v0=8', 'vortice-lineo-es=8', 'vortice-ca-in-line-quiet=7', 'vortice-ca-in-line=7', 'vortice-lineo-quiet-es=7']
    const ters = [...KANAL].reverse()
    const d = dunya(
      ters.map(([kod, n], i) => seri(kod, 'duct-fans', n, ['ofis'], { ad: { sira: i * 10 } })),
      [bolum('b-kanal', 'ofis', 'kanal', 0, { kural_etiket: 'ofis', kural_tur: ['duct-fans'] })],
      [mahal('yasam-calisma-alani')],
      [parca('yasam-calisma-alani', 'b-kanal', 0)],
    )
    expect(kartSirasi(d, 'b-kanal', new Map(KANAL))).toEqual(beklenen)
  })
})

describe('kalem: elle ekle ve çıkar (prototip icerik `tür:seri` ve cikar)', () => {
  it('kuralın dışındaki seri kalemle eklenir; haric kalem seriyi çıkarır', () => {
    const S = [seri('kural-ici', 'atex-fans', 3, ['atex']), seri('kalemli', 'axial', 3, []), seri('cikan', 'atex-fans', 3, ['atex'])]
    const B = [bolum('b1', 'atex', 'atex-fan', 0, { kural_etiket: 'atex', kural_tur: ['atex-fans'] })]
    const { d, modelMap, fotografli } = dunya(S, B, [mahal('m')], [parca('m', 'b1', 0)], [kalem('b1', 'kalemli'), kalem('b1', 'cikan', true)])
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && seriKumesi(serit)).toEqual(['kalemli', 'kural-ici'])
  })
})

describe('kuralsız bölüm (KTL-162: kuralı olmayan bölüm çizilmez, veriyi Katalog doldurur)', () => {
  const S = [
    seri('banyo-a', 'bathroom-toilet-fans', 5, ['konut']),
    seri('penta', 'merkezi-egzoz', 1, ['konut']),
    seri('platt', 'merkezi-egzoz', 1, ['konut']),
  ]
  const B = [
    bolum('b-banyo', 'konut', 'banyo-tuvalet', 0, { kural_etiket: 'konut', kural_tur: ['bathroom-toilet-fans'] }),
    bolum('b-merkezi', 'konut', 'merkezi-egzoz', 5),
  ]

  it('kural_etiket ve kural_tur boşsa bölüm çizilmez: alanda tek kuralsız bölüm olsa ve etiketli sahipsiz seriler bulunsa bile (köprü kuralı yok, tahmin yok)', () => {
    const { d, modelMap, fotografli } = dunya(S, B, [mahal('konut', 'bina')], [parca('konut', 'b-banyo', 0), parca('konut', 'b-merkezi', 1)])
    const seritler = mahalSecimleri(d, 'tr', modelMap, fotografli).get('konut')?.seritler
    expect(seritler?.map((s) => s.id)).toEqual(['as-m-konut-banyo-tuvalet'])
    expect(mahalAileKimlikleri(d)).not.toContain('a-penta')
    expect(mahalAileKimlikleri(d)).not.toContain('a-platt')
  })

  it('kuralsız bölümde yalnız kalemle EKLENEN seri çizilir (kalem kuralın yerini almaz, yalnız ekler)', () => {
    const { d, modelMap, fotografli } = dunya(S, B, [mahal('konut', 'bina')], [parca('konut', 'b-merkezi', 0)], [kalem('b-merkezi', 'penta'), kalem('b-merkezi', 'platt')])
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('konut')?.seritler[0]
    expect(serit?.id).toBe('as-m-konut-merkezi-egzoz')
    expect(serit && seriKumesi(serit)).toEqual(['penta', 'platt'])
  })

  it('kural_etiket dolu ama kural_tur boşsa kesişim boştur: yalnız kalemle eklenenler gelir, etiketli seriler gelmez', () => {
    const B2 = [bolum('b1', 'konut', 'x', 0, { kural_etiket: 'konut', kural_tur: [] }), bolum('b2', 'konut', 'y', 1, { kural_etiket: 'konut', kural_tur: [] })]
    const { d, modelMap, fotografli } = dunya(S, B2, [mahal('m')], [parca('m', 'b1', 0), parca('m', 'b2', 1)], [kalem('b2', 'penta'), kalem('b2', 'platt')])
    expect(mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler.map((s) => s.id)).toEqual(['as-m-konut-y'])
  })

  it('alanda birden çok kuralsız bölüm varsa ikisi de çizilmez (tahmin yok)', () => {
    const S2 = [seri('e1', 'axial', 3, ['endustri']), seri('e2', 'centrifugal', 3, ['endustri'])]
    const B2 = [bolum('b1', 'endustri', 'genel-egzoz', 0), bolum('b2', 'endustri', 'radyal', 1)]
    const { d, modelMap, fotografli } = dunya(S2, B2, [mahal('m')], [parca('m', 'b1', 0), parca('m', 'b2', 1)])
    expect(mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler).toEqual([])
  })

  it('kural_etiket boş + kural_tur dolu: o kategorinin TÜM serileri (prototip: çıplak tür kodu)', () => {
    const S3 = [seri('d1', 'smoke-exhaust-fans', 3), seri('d2', 'smoke-exhaust-fans', 3), seri('baska', 'axial', 3)]
    const { d, modelMap, fotografli } = dunya(S3, [bolum('b1', 'duman', 'duman', 0, { kural_tur: ['smoke-exhaust-fans'] })], [mahal('m')], [parca('m', 'b1', 0)])
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && seriKumesi(serit)).toEqual(['d1', 'd2'])
  })
})

describe('şerit kuralları', () => {
  it('en az 2 kart: tek kartlı bölüm çizilmez, iki kartlı çizilir (prototip: L.length >= 2)', () => {
    const S = [seri('bir', 'a', 1, ['u']), seri('iki-1', 'b', 1, ['u']), seri('iki-2', 'b', 1, ['u'])]
    const B = [bolum('b1', 'u', 'bir', 0, { kural_etiket: 'u', kural_tur: ['a'] }), bolum('b2', 'u', 'iki', 1, { kural_etiket: 'u', kural_tur: ['b'] })]
    const { d, modelMap, fotografli } = dunya(S, B, [mahal('m')], [parca('m', 'b1', 0), parca('m', 'b2', 1)])
    expect(mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler.map((s) => s.id)).toEqual(['as-m-u-iki'])
  })

  it('modeli olmayan seri sayılmaz (prototip: model 0 seri çizilmez)', () => {
    const S = [seri('bos', 'a', 0, ['u']), seri('dolu-1', 'a', 2, ['u']), seri('dolu-2', 'a', 2, ['u'])]
    const { d, modelMap, fotografli } = dunya(S, [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'] })], [mahal('m')], [parca('m', 'b1', 0)])
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && kodlar(serit)).not.toContain('bos')
  })

  it('aynı kategori ikinci bir bölümde yinelenmez: farklı alanın aynı kategoriyi kullanan ikinci bölümü düşer', () => {
    // s3 ve s4 yalnız `v` etiketli: b2'nin adayları b1'in kullandığı modellerden bağımsızdır, düşmesi yalnız tür kuralından gelir (turGor).
    const S = [seri('s1', 'a', 3, ['u', 'v']), seri('s2', 'a', 3, ['u', 'v']), seri('s3', 'a', 3, ['v']), seri('s4', 'a', 3, ['v'])]
    const B = [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'] }), bolum('b2', 'v', 'y', 0, { kural_etiket: 'v', kural_tur: ['a'] })]
    const { d, modelMap, fotografli } = dunya(S, B, [mahal('m')], [parca('m', 'b1', 0), parca('m', 'b2', 1)])
    const seritler = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler ?? []
    expect(seritler).toHaveLength(1)
  })

  it('aynı kullanılan model ikinci şeritte yinelenmez: farklı türdeki iki bölüm aynı seriyi kalemle paylaşır', () => {
    const S = [seri('s1', 'a', 2, ['u']), seri('s2', 'a', 2, ['u']), seri('s3', 'b', 1, ['v'])]
    const B = [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'] }), bolum('b2', 'v', 'y', 0, { kural_etiket: 'v', kural_tur: ['b'] })]
    const { d, modelMap, fotografli } = dunya(S, B, [mahal('m')], [parca('m', 'b1', 0), parca('m', 'b2', 1)], [kalem('b2', 's1'), kalem('b2', 's2')])
    const seritler = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler ?? []
    const ilk = new Set((seritler[0]?.secilen ?? []).map((s) => s.model.id))
    for (const s of seritler[1]?.secilen ?? []) expect(ilk.has(s.model.id), `${s.model.sku} iki şeritte`).toBe(false)
  })

  it('aynı tür bir mahalde bir kez: ikinci bölümün türlerinin hepsi görülmüşse bölüm düşer (banyo-tuvalet mekânında "wc" yok)', () => {
    // wc1 ve wc2 yalnız OFİS etiketli: konut bölümü onları kullanmaz, yani "model zaten kullanıldı" (kul) kuralı wc bölümünü KENDİ BAŞINA düşüremez;
    // b-wc'nin düşmesi yalnız tür kuralından (turGor) gelir. (Eski fikstürde iki bölüm aynı seri ve modelleri paylaştığı için kul kuralı da düşürüyordu.)
    const S = [
      seri('b1', 'bath', 3, ['konut', 'ofis']),
      seri('b2', 'bath', 3, ['konut', 'ofis']),
      seri('wc1', 'bath', 3, ['ofis']),
      seri('wc2', 'bath', 3, ['ofis']),
      seri('nem', 'dehum', 3, ['konut']),
      seri('nem2', 'dehum', 3, ['konut']),
    ]
    const B = [
      bolum('b-banyo', 'konut', 'banyo-tuvalet', 0, { kural_etiket: 'konut', kural_tur: ['bath'] }),
      bolum('b-wc', 'ofis', 'wc', 2, { kural_etiket: 'ofis', kural_tur: ['bath'] }),
      bolum('b-nem', 'konut', 'nem-alma', 3, { kural_etiket: 'konut', kural_tur: ['dehum'] }),
    ]
    const { d, modelMap, fotografli } = dunya(S, B, [mahal('banyo-tuvalet')], [parca('banyo-tuvalet', 'b-banyo', 0), parca('banyo-tuvalet', 'b-wc', 1), parca('banyo-tuvalet', 'b-nem', 2)])
    expect(mahalSecimleri(d, 'tr', modelMap, fotografli).get('banyo-tuvalet')?.seritler.map((s) => s.id)).toEqual(['as-m-konut-banyo-tuvalet', 'as-m-konut-nem-alma'])
  })

  it('parça sırası `uygulama_mahal_parca.sira`dır, girdi sırası değil', () => {
    const S = [seri('a1', 'a', 2, ['u']), seri('a2', 'a', 2, ['u']), seri('b1', 'b', 2, ['u']), seri('b2', 'b', 2, ['u'])]
    const B = [bolum('bx', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'] }), bolum('by', 'u', 'y', 1, { kural_etiket: 'u', kural_tur: ['b'] })]
    const { d, modelMap, fotografli } = dunya(S, B, [mahal('m')], [parca('m', 'bx', 5), parca('m', 'by', 1)])
    expect(mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler.map((s) => s.id)).toEqual(['as-m-u-y', 'as-m-u-x'])
  })
})

describe('dil ve eleme', () => {
  const S = [seri('s1', 'a', 2, ['u']), seri('s2', 'a', 2, ['u'])]

  it('bölüm adı o dilde yoksa bölüm çizilmez (ödünç yok)', () => {
    const { d, modelMap, fotografli } = dunya(S, [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'], ad_en: null })], [mahal('m')], [parca('m', 'b1', 0)])
    expect(mahalSecimleri(d, 'en', modelMap, fotografli).get('m')?.seritler).toEqual([])
    expect(mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler).toHaveLength(1)
  })

  it('adı o dilde olmayan bölüm yine de türünü tüketir (prototip bölümü bırakır): ikinci bölüm EN\'de de TR\'deki gibi düşer; boş adla şerit çizilmez', () => {
    // b1 EN adı yok (alan u, tür a); b2 başka alan (v) ve aynı tür: TR'de turGor b2'yi düşürür. EN'de b1 çizilmese de türü görülmüş sayılmalı.
    const S2 = [seri('s1', 'a', 3, ['u']), seri('s2', 'a', 3, ['u']), seri('s3', 'a', 3, ['v']), seri('s4', 'a', 3, ['v'])]
    const B = [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'], ad_en: null }), bolum('b2', 'v', 'y', 0, { kural_etiket: 'v', kural_tur: ['a'] })]
    const { d, modelMap, fotografli } = dunya(S2, B, [mahal('m')], [parca('m', 'b1', 0), parca('m', 'b2', 1)])
    expect(mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler.map((s) => s.id)).toEqual(['as-m-u-x'])
    const en = mahalSecimleri(d, 'en', modelMap, fotografli).get('m')?.seritler ?? []
    expect(en).toEqual([])
    for (const s of en) expect(s.ad.trim()).not.toBe('')
  })

  it('adı o dilde olmayan bölüm yine de modellerini tüketir: sonraki şeridin kartları TR ve EN\'de AYNIDIR (dil değişince kart dağılımı değişmez)', () => {
    // b1 (EN adı yok) s1 ve s2'den 10 kart alır (12 modelin 2'si kalır); b2 farklı tür (b), kalemle s1 ve s2'yi de ekler.
    const S2 = [seri('s1', 'a', 6, ['u']), seri('s2', 'a', 6, ['u']), seri('s3', 'b', 6, ['v'])]
    const B = [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'], ad_en: null }), bolum('b2', 'v', 'y', 0, { kural_etiket: 'v', kural_tur: ['b'] })]
    const { d, modelMap, fotografli } = dunya(S2, B, [mahal('m')], [parca('m', 'b1', 0), parca('m', 'b2', 1)], [kalem('b2', 's1'), kalem('b2', 's2')])
    const b2 = (dil: 'tr' | 'en') => mahalSecimleri(d, dil, modelMap, fotografli).get('m')?.seritler.find((s) => s.id === 'as-m-v-y')?.secilen.map((s) => s.model.id)
    expect(b2('tr')).toBeDefined()
    expect(b2('en')).toEqual(b2('tr'))
    expect(mahalSecimleri(d, 'en', modelMap, fotografli).get('m')?.seritler.map((s) => s.id)).toEqual(['as-m-v-y'])
  })

  it('yedek, aksesuar ve kasa serileri kartlara girmez; kök grubu `ak` ile başlayan kategori de girmez', () => {
    const T = [seri('yedek-parca', 'a', 2, ['u']), seri('normal-1', 'a', 2, ['u']), seri('normal-2', 'a', 2, ['u']), seri('ak-seri', 'ak-kat', 2, ['u'])]
    const { d: kurulan, modelMap, fotografli } = dunya(T, [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a', 'ak-kat'] })], [mahal('m')], [parca('m', 'b1', 0)])
    // Kök grubu `ak` ile başlayan kategori: aksesuar grubu (prototip `!/^ak/.test(R.aile[f].k)`).
    const d: MahalDunyasi = { ...kurulan, kategoriler: new Map([...kurulan.kategoriler, ['k-ak-kat', { kod: 'ak-kat', kokKod: 'ak-aksesuar' }]]) }
    const serit = mahalSecimleri(d, 'tr', modelMap, fotografli).get('m')?.seritler[0]
    expect(serit && seriKumesi(serit)).toEqual(['normal-1', 'normal-2'])
  })

  it('her mahal sonuçta vardır; parçası olmayan ya da hiç şeridi çıkmayan mahalin şeridi boş dizidir (boş kutu yok)', () => {
    const { d, modelMap, fotografli } = dunya(S, [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'] })], [mahal('dolu'), mahal('bos')], [parca('dolu', 'b1', 0)])
    const sonuc = mahalSecimleri(d, 'tr', modelMap, fotografli)
    expect([...sonuc.keys()].sort()).toEqual(['bos', 'dolu'])
    expect(sonuc.get('bos')?.seritler).toEqual([])
  })

  it('girdiler DEĞİŞMEZ', () => {
    const { d, modelMap, fotografli } = dunya(S, [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'] })], [mahal('m')], [parca('m', 'b1', 0)])
    const once = JSON.stringify([d.aileler, d.bolumler, d.parcalar, d.etiketler, [...modelMap]])
    mahalSecimleri(d, 'tr', modelMap, fotografli)
    mahalAileKimlikleri(d)
    expect(JSON.stringify([d.aileler, d.bolumler, d.parcalar, d.etiketler, [...modelMap]])).toBe(once)
  })
})

describe('mahalAileKimlikleri', () => {
  it('yalnız bir mahalde kullanılan bölümlerin serileri; elenen (yedek) seri ve hiçbir mahalde olmayan bölümün serisi yok; sıralı ve tekil', () => {
    const S = [seri('z-seri', 'a', 2, ['u']), seri('a-seri', 'a', 2, ['u']), seri('yedek-x', 'a', 2, ['u']), seri('yetim', 'b', 2, ['v'])]
    const B = [bolum('b1', 'u', 'x', 0, { kural_etiket: 'u', kural_tur: ['a'] }), bolum('b2', 'v', 'y', 0, { kural_etiket: 'v', kural_tur: ['b'] })]
    const { d } = dunya(S, B, [mahal('m1'), mahal('m2')], [parca('m1', 'b1', 0), parca('m2', 'b1', 0)])
    expect(mahalAileKimlikleri(d)).toEqual(['a-a-seri', 'a-z-seri'])
  })
})
