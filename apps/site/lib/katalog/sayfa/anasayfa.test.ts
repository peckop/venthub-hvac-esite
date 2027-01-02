// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogMarka, KatalogModelGorsel, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import {
  anaKategoriAdaylari,
  markaKarolari,
  seriAdaylari,
  seritUrunleri,
  torunlar,
  turTekilAdlari,
  urunKarti,
} from './anasayfa'
import { aileKisaAdi } from './icerik'

/**
 * URN-212 ana sayfa (D1 + D2): SAF kurucular. Adresler GERÇEK rota tablosundan doğrulanır (sahte tablo yok); beklenen adresler
 * bilerek düz yazıdır (bağımsız kaynak: tohum `adres.json`). Prototip kuralları: ANA = ['ticari-fan','konut','igk'], en çok
 * 3 şerit, şerit başına en çok 10 kart (en az 3), her seriden sırayla bir model, fiyat yok.
 */

function kategori(o: Partial<KategoriDugumu>): KategoriDugumu {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [],
    sira: 0, cocuklar: [], ...o,
  } as KategoriDugumu
}

function aile(o: Partial<KatalogAile>): KatalogAile {
  return {
    id: 'a', marka_id: 'mk-1', kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null,
    sira: 0, ...o,
  } as KatalogAile
}

function model(o: Partial<KatalogModelOzet>): KatalogModelOzet {
  return {
    id: 'm', aile_id: 'a', sku: 'SKU-1', model_kodu: null, ad_tr: 'Model', ad_en: 'Model', kisa_aciklama_tr: null,
    kisa_aciklama_en: null, slug_tr: null, slug_en: null, teknik: {}, teklif_modu: true, ...o,
  } as KatalogModelOzet
}

function gorsel(o: Partial<KatalogModelGorsel>): KatalogModelGorsel {
  return { id: 'g', model_id: 'm', yol: 'https://medya.venthub.com.tr/a.webp', foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null, ...o } as KatalogModelGorsel
}

function marka(o: Partial<KatalogMarka>): KatalogMarka {
  return {
    id: 'mk', kod: 'kod', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
    yetkili_distributor: false, web_url: null, logo_yol: 'https://medya.venthub.com.tr/vortice.png', foto_yollari: [], sira: 1, ...o,
  } as KatalogMarka
}

/** n tane model: aile kimliği `a-<seri>`, SKU `<seri>-<i>`. */
function modeller(seri: string, n: number, o: Partial<KatalogModelOzet> = {}): KatalogModelOzet[] {
  return Array.from({ length: n }, (_, i) => model({ id: `${seri}-m${i + 1}`, aile_id: `a-${seri}`, sku: `${seri.toUpperCase()}-${i + 1}`, ad_tr: `${seri} ${i + 1}`, ad_en: `${seri} ${i + 1}`, ...o }))
}

describe('anaKategoriAdaylari', () => {
  const kok = (kod: string, o: Partial<KategoriDugumu> = {}) => kategori({ id: `k-${kod}`, kod, ad_tr: `${kod} TR`, ad_en: `${kod} EN`, ...o })

  it('önce ticari-fan, konut, igk sırasıyla; ağaç sırası ne olursa olsun', () => {
    const agac = [kok('konut'), kok('perde'), kok('igk'), kok('ticari-fan')]
    expect(anaKategoriAdaylari(agac, 'tr').map((d) => d.kod)).toEqual(['ticari-fan', 'konut', 'igk'])
  })

  it('ana kategorilerden biri ağaçta yoksa kalan yer ağaç sırasındaki diğer köklerle dolar (en çok 3)', () => {
    const agac = [kok('konut'), kok('ticari-fan'), kok('perde'), kok('isitici')]
    expect(anaKategoriAdaylari(agac, 'tr').map((d) => d.kod)).toEqual(['ticari-fan', 'konut', 'perde'])
  })

  it('hiçbiri ana kategori değilse ilk üç kök; dördüncüsü girmez', () => {
    const agac = [kok('a'), kok('b'), kok('c'), kok('d')]
    expect(anaKategoriAdaylari(agac, 'tr').map((d) => d.kod)).toEqual(['a', 'b', 'c'])
  })

  it('adı o dilde boş olan kök girmez (başka dilden ödünç yok)', () => {
    const agac = [kok('ticari-fan', { ad_en: '  ' }), kok('konut'), kok('igk')]
    expect(anaKategoriAdaylari(agac, 'en').map((d) => d.kod)).toEqual(['konut', 'igk'])
    expect(anaKategoriAdaylari(agac, 'tr').map((d) => d.kod)).toEqual(['ticari-fan', 'konut', 'igk'])
  })

  it('boş ağaç boş liste', () => {
    expect(anaKategoriAdaylari([], 'tr')).toEqual([])
  })
})

describe('torunlar', () => {
  it('düğümün kendisi ve altındakiler, derinlik öncelikli sırayla', () => {
    const agac = kategori({
      id: 'r', kod: 'r',
      cocuklar: [
        kategori({ id: 'c1', kod: 'c1', cocuklar: [kategori({ id: 'c1a', kod: 'c1a' })] }),
        kategori({ id: 'c2', kod: 'c2' }),
      ],
    })
    expect(torunlar(agac).map((d) => d.id)).toEqual(['r', 'c1', 'c1a', 'c2'])
  })

  it('yaprak yalnız kendisi', () => {
    expect(torunlar(kategori({ id: 'y', kod: 'y' })).map((d) => d.id)).toEqual(['y'])
  })
})

describe('seriAdaylari', () => {
  const kok = kategori({
    id: 'k-kok', kod: 'ticari-fan',
    cocuklar: [kategori({ id: 'k-kanal', kod: 'duct-fans' }), kategori({ id: 'k-yedek', kod: 'spare-parts-sensors' })],
  })
  const serilerKategoriye = (liste: Record<string, KatalogAile[]>) => new Map(Object.entries(liste))

  it('seriler ağaç sırasıyla (kök, sonra alt kategoriler); aynı seri tek kez', () => {
    const a1 = aile({ id: 'a1', kod: 'a1' })
    const a2 = aile({ id: 'a2', kod: 'a2' })
    const sonuc = seriAdaylari(kok, serilerKategoriye({ 'k-kok': [a1], 'k-kanal': [a2, a1] }), 'tr')
    expect(sonuc.map((s) => [s.aile.id, s.kategoriKod])).toEqual([['a1', 'ticari-fan'], ['a2', 'duct-fans']])
  })

  it('adı o dilde boş seri girmez', () => {
    const sonuc = seriAdaylari(kok, serilerKategoriye({ 'k-kanal': [aile({ id: 'a1', ad_en: ' ' }), aile({ id: 'a2' })] }), 'en')
    expect(sonuc.map((s) => s.aile.id)).toEqual(['a2'])
  })

  it('yedek parça, aksesuar ve kasa serileri girmez: kategori kodu ya da seri kodu kalıba uyarsa (prototip)', () => {
    const sonuc = seriAdaylari(
      kok,
      serilerKategoriye({
        'k-kanal': [aile({ id: 'a1', kod: 'avens-qe-b-kasa' }), aile({ id: 'a2', kod: 'lineo-housing' }), aile({ id: 'a3', kod: 'lineo-accessories' }), aile({ id: 'a4', kod: 'lineo' })],
        'k-yedek': [aile({ id: 'a5', kod: 'sensor' })],
      }),
      'tr',
    )
    expect(sonuc.map((s) => s.aile.id)).toEqual(['a4'])
  })

  it('seri bulunmayan kategori sorun değil', () => {
    expect(seriAdaylari(kok, new Map(), 'tr')).toEqual([])
  })

  it('kök grup kimliği "ak" ile başlıyorsa (prototip seritSec: R.aile[f].k = serinin kök grubu) o kökün hiçbir serisi aday olmaz', () => {
    // Kök kodu bilerek `aksesuar` içermez: `SERI_ELENEN` kalıbı (aksesuar/yedek/kasa...) değil, yalnız "^ak" kuralı ölçülür.
    const akGrubu = kategori({ id: 'k-ak', kod: 'akustik', cocuklar: [kategori({ id: 'k-ak-alt', kod: 'elektrik' })] })
    const sonuc = seriAdaylari(akGrubu, serilerKategoriye({ 'k-ak': [aile({ id: 'a1', kod: 'a1' })], 'k-ak-alt': [aile({ id: 'a2', kod: 'a2' })] }), 'tr')
    expect(sonuc).toEqual([])
  })

  it('"ak" yalnız kök grup kimliğinin BAŞINDA sayılır: ortada geçen kök ve "ak" ile başlayan SERİ kodu elenmez', () => {
    const bakim = kategori({ id: 'k-bakim', kod: 'bakim-grubu' })
    expect(seriAdaylari(bakim, serilerKategoriye({ 'k-bakim': [aile({ id: 'a1', kod: 'a1' })] }), 'tr').map((s) => s.aile.id)).toEqual(['a1'])
    const sonuc = seriAdaylari(kok, serilerKategoriye({ 'k-kanal': [aile({ id: 'a2', kod: 'akustik-kutu' })] }), 'tr')
    expect(sonuc.map((s) => s.aile.id)).toEqual(['a2'])
  })
})

describe('seritUrunleri', () => {
  /** Fotoğraf bilgisi yok: önceki sıra (model sayısı, ağaç sırası) korunur; fotoğraf kuralları aşağıdaki ayrı blokta. */
  const FOTOSUZ: ReadonlySet<string> = new Set()
  const aday = (seri: string, o: Partial<KatalogAile> = {}) => ({ aile: aile({ id: `a-${seri}`, kod: seri, ...o }), kategoriKod: 'duct-fans' })
  const harita = (liste: Record<string, KatalogModelOzet[]>) => new Map(Object.entries(liste).map(([seri, m]) => [`a-${seri}`, m]))

  it('her seriden sırayla bir model, sonra ikinci tur; çok modelli seri önde', () => {
    const adaylar = [aday('b'), aday('a'), aday('c')]
    const sonuc = seritUrunleri(adaylar, harita({ a: modeller('a', 3), b: modeller('b', 2), c: modeller('c', 1) }), 'tr', FOTOSUZ)
    expect(sonuc?.map((s) => s.model.sku)).toEqual(['A-1', 'B-1', 'C-1', 'A-2', 'B-2', 'A-3'])
  })

  it('en çok 10 kart', () => {
    const adaylar = [aday('a'), aday('b')]
    const sonuc = seritUrunleri(adaylar, harita({ a: modeller('a', 20), b: modeller('b', 20) }), 'tr', FOTOSUZ)
    expect(sonuc).toHaveLength(10)
    expect(sonuc?.slice(0, 4).map((s) => s.model.sku)).toEqual(['A-1', 'B-1', 'A-2', 'B-2'])
  })

  it('eşit model sayısında ağaç sırası korunur', () => {
    const sonuc = seritUrunleri([aday('x'), aday('y')], harita({ x: modeller('x', 2), y: modeller('y', 2) }), 'tr', FOTOSUZ)
    expect(sonuc?.map((s) => s.model.sku)).toEqual(['X-1', 'Y-1', 'X-2', 'Y-2'])
  })

  it('üçten az kart çıkıyorsa şerit yok (null)', () => {
    expect(seritUrunleri([aday('a')], harita({ a: modeller('a', 2) }), 'tr', FOTOSUZ)).toBeNull()
    expect(seritUrunleri([aday('a'), aday('b')], harita({ a: modeller('a', 1), b: modeller('b', 1) }), 'tr', FOTOSUZ)).toBeNull()
  })

  it('boş veri: aday yok, modeli olmayan seri, modeller haritada yok', () => {
    expect(seritUrunleri([], new Map(), 'tr', FOTOSUZ)).toBeNull()
    expect(seritUrunleri([aday('a')], harita({ a: [] }), 'tr', FOTOSUZ)).toBeNull()
    expect(seritUrunleri([aday('a')], new Map(), 'tr', FOTOSUZ)).toBeNull()
  })

  it('adı o dilde boş model ve kasa/yedek/aksesuar adlı model atlanır; başka model kalır', () => {
    const ms = [
      ...modeller('a', 3),
      model({ id: 'a-bos', aile_id: 'a-a', sku: 'A-BOS', ad_tr: 'Boş EN', ad_en: '  ' }),
      model({ id: 'a-kasa', aile_id: 'a-a', sku: 'A-KASA', ad_tr: 'QE-B Kasa', ad_en: 'QE-B Housing' }),
      model({ id: 'a-yedek', aile_id: 'a-a', sku: 'A-YEDEK', ad_tr: 'Yedek Motor', ad_en: 'Spare Motor' }),
    ]
    const sonuc = seritUrunleri([aday('a')], harita({ a: ms }), 'en', FOTOSUZ)
    expect(sonuc?.map((s) => s.model.sku)).toEqual(['A-1', 'A-2', 'A-3'])
  })

  it('her seçimde aile ve model birlikte döner', () => {
    const a = aday('a')
    const sonuc = seritUrunleri([a], harita({ a: modeller('a', 3) }), 'tr', FOTOSUZ)
    expect(sonuc?.every((s) => s.aile.id === 'a-a' && s.model.aile_id === 'a-a')).toBe(true)
  })
})

/**
 * KTL-165: prototipin seri ve model sırası YALNIZ eşitlik bozar (`prototip-sira.json`). Beklenen kodlar ve SKU'lar prototipten
 * elle alınmıştır (katalog-2026-10-04.json `aile` anahtar sırası ve `aile.<seri>.urun` dizisi).
 */
describe('seritUrunleri: prototip sırası yalnız eşitlik bozar', () => {
  const FOTOSUZ: ReadonlySet<string> = new Set()
  const aday = (kod: string) => ({ aile: aile({ id: `a-${kod}`, kod }), kategoriKod: 'centrifugal-fans' })
  const harita = (liste: Record<string, KatalogModelOzet[]>) => new Map(Object.entries(liste).map(([kod, m]) => [`a-${kod}`, m]))
  const QBK = 'vortice-vort-qbk-sal-kc-evo'
  const AT = 'nicotra-gebhardt-at'
  const ilkKodlar = (sonuc: ReturnType<typeof seritUrunleri>) => sonuc?.slice(0, 2).map((s) => s.aile.kod)

  it('eşit model sayısında ağaç sırası değil prototip seri sırası geçerli', () => {
    const veri = harita({ [QBK]: modeller('q', 2), [AT]: modeller('t', 2) })
    expect(ilkKodlar(seritUrunleri([aday(AT), aday(QBK)], veri, 'tr', FOTOSUZ))).toEqual([QBK, AT])
  })

  it('model sayısı farkı seri sırasını ezer', () => {
    const veri = harita({ [QBK]: modeller('q', 2), [AT]: modeller('t', 3) })
    expect(ilkKodlar(seritUrunleri([aday(QBK), aday(AT)], veri, 'tr', FOTOSUZ))).toEqual([AT, QBK])
  })

  it('listede olmayan yeni seri, listedekilerin ardından, kendi aralarında aday sırasıyla düşer', () => {
    const veri = harita({ 'yeni-b': modeller('b', 2), 'yeni-a': modeller('a', 2), [AT]: modeller('t', 2) })
    const sonuc = seritUrunleri([aday('yeni-b'), aday('yeni-a'), aday(AT)], veri, 'tr', FOTOSUZ)
    expect(sonuc?.slice(0, 3).map((s) => s.aile.kod)).toEqual([AT, 'yeni-b', 'yeni-a'])
  })

  it('seri içi model sırası prototipten; listede olmayan SKU sona düşer (okuma sırasıyla)', () => {
    const m = (sku: string) => model({ id: sku, aile_id: 'a-vortice-heatmaster-f400', sku, ad_tr: sku, ad_en: sku })
    const veri = harita({ 'vortice-heatmaster-f400': [m('YENI-2'), m('VRT-15260'), m('VRT-15261'), m('YENI-1')] })
    const sonuc = seritUrunleri([aday('vortice-heatmaster-f400')], veri, 'tr', FOTOSUZ)
    expect(sonuc?.map((s) => s.model.sku)).toEqual(['VRT-15261', 'VRT-15260', 'YENI-2', 'YENI-1'])
  })

  it('fotoğraflı model prototip sırasının önünde kalır', () => {
    const m = (sku: string) => model({ id: sku, aile_id: 'a-vortice-heatmaster-f400', sku, ad_tr: sku, ad_en: sku })
    const veri = harita({ 'vortice-heatmaster-f400': [m('VRT-15260'), m('VRT-15261'), m('VRT-15262')] })
    const sonuc = seritUrunleri([aday('vortice-heatmaster-f400')], veri, 'tr', new Set(['VRT-15260']))
    expect(sonuc?.map((s) => s.model.sku)).toEqual(['VRT-15260', 'VRT-15261', 'VRT-15262'])
  })

  it('boş seri sırası verilirse aday sırası korunur (mekân şeridi)', () => {
    const veri = harita({ [QBK]: modeller('q', 2), [AT]: modeller('t', 2) })
    const sonuc = seritUrunleri([aday(AT), aday(QBK)], veri, 'tr', FOTOSUZ, { seriSirasi: new Map() })
    expect(ilkKodlar(sonuc)).toEqual([AT, QBK])
  })
})

/**
 * Fotoğraf önceliği (prototip `seritSec`, AnaSayfa.dc.html:175): "fotoğraflı seri/model önce, fotoğrafsız boş alanla girer".
 * Dördüncü bağımsız değişken, model fotoğrafı (`foto_turu = 'model'`) olan model kimlikleridir. Beklenen sıralar prototip
 * kuralından elle çıkarılmıştır (modelin kendi fotoğrafı; seri kapağı sayılmaz).
 */
describe('seritUrunleri: fotoğraf önceliği', () => {
  const aday = (seri: string) => ({ aile: aile({ id: `a-${seri}`, kod: seri }), kategoriKod: 'duct-fans' })
  const harita = (liste: Record<string, KatalogModelOzet[]>) => new Map(Object.entries(liste).map(([seri, m]) => [`a-${seri}`, m]))
  const fotolu = (...kimlikler: string[]) => new Set(kimlikler)

  it('seride fotoğraflı model okuma sırasında sonda olsa da ilk turda o seçilir; kalanlar okuma sırasıyla', () => {
    const sonuc = seritUrunleri([aday('a')], harita({ a: modeller('a', 4) }), 'tr', fotolu('a-m3'))
    expect(sonuc?.map((s) => s.model.sku)).toEqual(['A-3', 'A-1', 'A-2', 'A-4'])
  })

  it('fotoğraflı seri, daha çok modelli ama fotoğrafsız seriden önce gelir; fotoğrafsız seri atılmaz, sonra yer alır', () => {
    const sonuc = seritUrunleri([aday('b'), aday('a')], harita({ a: modeller('a', 5), b: modeller('b', 3) }), 'tr', fotolu('b-m2'))
    expect(sonuc?.map((s) => s.model.sku)).toEqual(['B-2', 'A-1', 'B-1', 'A-2', 'B-3', 'A-3', 'A-4', 'A-5'])
  })

  it('fotoğraf durumu eşitse model sayısı, o da eşitse ağaç sırası belirler', () => {
    const adaylar = [aday('c'), aday('a'), aday('b')]
    const sonuc = seritUrunleri(adaylar, harita({ a: modeller('a', 2), b: modeller('b', 4), c: modeller('c', 4) }), 'tr', fotolu('a-m1', 'b-m1', 'c-m1'))
    expect(sonuc?.map((s) => s.model.sku)).toEqual(['C-1', 'B-1', 'A-1', 'C-2', 'B-2', 'A-2', 'C-3', 'B-3', 'C-4', 'B-4'])
  })

  it('elenen model (kasa, yedek, aksesuar) fotoğraflı olsa da seriyi öne almaz: eleme fotoğraftan önce gelir', () => {
    const x = [model({ id: 'x-1', aile_id: 'a-x', sku: 'X-1', ad_tr: 'x 1', ad_en: 'x 1' }), model({ id: 'x-kasa', aile_id: 'a-x', sku: 'X-KASA', ad_tr: 'QE-B Kasa', ad_en: 'QE-B Housing' })]
    const sonuc = seritUrunleri([aday('x'), aday('y')], harita({ x, y: modeller('y', 3) }), 'tr', fotolu('x-kasa'))
    expect(sonuc?.map((s) => s.model.sku)).toEqual(['Y-1', 'X-1', 'Y-2', 'Y-3'])
  })

  it('başka serinin fotoğraflı model kimliği bu seriyi etkilemez; kimlik kümesi boşsa önceki sıra (model sayısı, ağaç sırası)', () => {
    const adaylar = [aday('a'), aday('b')]
    const veri = harita({ a: modeller('a', 2), b: modeller('b', 3) })
    expect(seritUrunleri(adaylar, veri, 'tr', fotolu('baska-m1'))?.map((s) => s.model.sku)).toEqual(['B-1', 'A-1', 'B-2', 'A-2', 'B-3'])
    expect(seritUrunleri(adaylar, veri, 'tr', new Set())?.map((s) => s.model.sku)).toEqual(['B-1', 'A-1', 'B-2', 'A-2', 'B-3'])
  })

  it('girdiler değişmez: aday ve model dizileri aynı sırada kalır', () => {
    const adaylar = [aday('b'), aday('a')]
    const veri = harita({ a: modeller('a', 2), b: modeller('b', 3) })
    const once = JSON.stringify([adaylar, [...veri]])
    seritUrunleri(adaylar, veri, 'tr', fotolu('a-m2', 'b-m3'))
    expect(JSON.stringify([adaylar, [...veri]])).toBe(once)
  })
})

describe('urunKarti', () => {
  const AILE = aile({ id: 'a-1', kod: 'avens-hiz-anahtarlari', ad_tr: 'AVenS Hız Anahtarları', ad_en: 'AVenS Speed Switches', kisa_ad_tr: 'Hız Anahtarları', kisa_ad_en: null, slug_tr: 'avens-hiz-anahtarlari', slug_en: 'avens-speed-switches', kapak_gorsel_yol: 'https://medya.venthub.com.tr/seri-kapak.webp' })
  const MODEL = model({ id: 'm-1', aile_id: 'a-1', sku: 'AVE-01801', ad_tr: '5 A Hız Anahtarı', ad_en: 'AVenS 5 A Speed Controller', slug_tr: 'avens-5a-hiz-anahtari', slug_en: 'avens-5a-speed-controller' })

  it('alanlar: sku, ad, seri (kısa ad; başlık markayı içerdiği için markasız), marka, seri kodu', () => {
    const kart = urunKarti({ aile: AILE, model: MODEL }, { dil: 'tr', markaAdi: 'AVenS', gorseller: [] })
    expect(kart.urun).toMatchObject({ sku: 'AVE-01801', ad: 'AVenS 5 A Hız Anahtarı', seri: 'Hız Anahtarları', marka: 'AVenS', seriSlug: 'avens-hiz-anahtarlari' })
  })

  it('iki dilin adı her dilde aynı kurallarla gelir; o dilde ad yoksa null', () => {
    const ikisi = urunKarti({ aile: AILE, model: MODEL }, { dil: 'tr', markaAdi: 'AVenS', gorseller: [] }).urun.adlar
    expect(ikisi).toEqual({ tr: 'AVenS 5 A Hız Anahtarı', en: 'AVenS 5 A Speed Controller' })
    const tek = urunKarti({ aile: AILE, model: model({ ...MODEL, ad_en: null }) }, { dil: 'tr', gorseller: [] }).urun.adlar
    expect(tek).toEqual({ tr: '5 A Hız Anahtarı', en: null })
  })

  it('iki dilin model yolu: href ile aynı kural; o dilde slug yoksa null', () => {
    const kart = urunKarti({ aile: AILE, model: MODEL }, { dil: 'en', gorseller: [] })
    expect(kart.urun.adresler.en).toBe(kart.href)
    expect(kart.urun.adresler.tr).toContain('avens-5a-hiz-anahtari')
    expect(urunKarti({ aile: AILE, model: model({ ...MODEL, slug_tr: '' }) }, { dil: 'en', gorseller: [] }).urun.adresler.tr).toBeNull()
  })

  it('başlıkta marka ön eki aile bazında: Vortice ailelerinde var (ikisi hariç), diğerlerinde yalnız listedeki ailelerde; ad markayla başlıyorsa ikinci kez yazılmaz', () => {
    const ad = (modelAdi: string, markaAdi?: string, kod = 'baska-aile') =>
      urunKarti({ aile: aile({ ...AILE, kod }), model: model({ ...MODEL, ad_tr: modelAdi }) }, markaAdi === undefined ? { dil: 'tr', gorseller: [] } : { dil: 'tr', gorseller: [], markaAdi }).urun.ad
    expect(ad('VORT HRW 60 MONO EVO HCS', 'Vortice')).toBe('Vortice VORT HRW 60 Mono Evo HCS')
    expect(ad('VORT QBK SAL KC EVO', 'Vortice', 'vortice-vort-qbk-sal-kc-evo')).toBe('VORT QBK SAL KC Evo')
    expect(ad('VORTICENT CMS ATEX 31', 'Vortice', 'vortice-vorticent-cms-atex')).toBe('VORTICENT CMS ATEX 31')
    expect(ad('400 ATEX', 'SEAT', 'seat-serisi')).toBe('SEAT 400 ATEX')
    expect(ad('Vortice Lineo 160', 'Vortice')).toBe('Vortice Lineo 160')
    expect(ad('VORTICENT ATEX 250', 'Vortice')).toBe('Vortice VORTICENT ATEX 250')
    expect(ad('NIMUS 1001 T4', 'Casals')).toBe('NIMUS 1001 T4')
    expect(ad('DD 7/7 147W', 'Nicotra Gebhardt')).toBe('DD 7/7 147W')
    expect(ad('VORT HRW 60')).toBe('VORT HRW 60')
  })

  it('seri satırı serinin KISA adıdır (OPS hükmü 25 Ara, URN-403); uzun ad kullanılmaz, kısa ad yoksa uzun ada düşer', () => {
    // Vortice başlığı markalıdır ("Vortice 5 A Hız Anahtarı"): marka seri satırında yazılmaz.
    const seri = (o: Partial<KatalogAile> & { seri_kaydi?: unknown }) => urunKarti({ aile: aile({ ...AILE, ...o }), model: MODEL }, { dil: 'tr', gorseller: [], markaAdi: 'Vortice' }).urun.seri
    expect(seri({ ad_tr: 'Vortice Lineo Quiet Sessiz Kanal Fanları', kisa_ad_tr: 'Lineo Quiet' })).toBe('Lineo Quiet')
    expect(seri({ ad_tr: 'Vortice Lineo Quiet Sessiz Kanal Fanları', kisa_ad_tr: null, seri_kaydi: null })).toBe('Lineo Quiet Sessiz Kanal Fanları') // kısa ad hiçbir yerde yoksa uzun ad (marka başlıkta var)
    // Casals başlığı ("5 A Hız Anahtarı", aile kodu ön ek listesinde değil) markasızdır: marka seri adının başına bir kez gelir.
    const casals = (o: Partial<KatalogAile>) => urunKarti({ aile: aile({ ...AILE, kod: 'avens-nimus', ...o }), model: MODEL }, { dil: 'tr', gorseller: [], markaAdi: 'Casals' }).urun
    expect(casals({ kisa_ad_tr: 'NIMUS' }).ad).toBe('5 A Hız Anahtarı')
    expect(casals({ kisa_ad_tr: 'NIMUS' }).seri).toBe('Casals NIMUS')
    expect(casals({ kisa_ad_tr: 'Casals NIMUS' }).seri).toBe('Casals NIMUS') // kısa ad markayı içeriyorsa tekrar yok
  })

  it('kısa ad iki biçimden okunur: kolon, kisa_ad_kayit ({tr,en}) ve seri_kaydi.kisaAd; sıra kolon > kisa_ad_kayit > seri_kaydi (ALT-460 geçişi)', () => {
    const ad = (o: Record<string, unknown>, dil: 'tr' | 'en' = 'tr') => aileKisaAdi({ kisa_ad_tr: null, kisa_ad_en: null, kisa_ad_kayit: null, ...o }, dil)
    expect(ad({ seri_kaydi: { kisaAd: { tr: 'Vort HRI DH', en: 'Vort HRI DH EN' } } })).toBe('Vort HRI DH')
    expect(ad({ seri_kaydi: { kisaAd: { tr: 'Vort HRI DH', en: 'Vort HRI DH EN' } } }, 'en')).toBe('Vort HRI DH EN')
    expect(ad({ kisa_ad_kayit: { tr: 'Punto Filo', en: 'Punto Filo EN' } })).toBe('Punto Filo')
    expect(ad({ kisa_ad_kayit: { tr: 'Yeni', en: 'New' }, seri_kaydi: { kisaAd: { tr: 'Eski', en: 'Old' } } })).toBe('Yeni')
    expect(ad({ kisa_ad_tr: 'Kolon', kisa_ad_kayit: { tr: 'Yeni', en: 'New' } })).toBe('Kolon')
    expect(ad({})).toBeNull()
    // Karta iki biçim de ulaşır
    const kart = (o: Partial<KatalogAile> & { seri_kaydi?: unknown }) => urunKarti({ aile: aile({ ...AILE, kisa_ad_tr: null, ...o }), model: MODEL }, { dil: 'tr', gorseller: [], markaAdi: 'AVenS' }).urun.seri
    expect(kart({ seri_kaydi: { kisaAd: { tr: 'Biçim A', en: 'A' } } })).toBe('Biçim A')
    expect(kart({ kisa_ad_kayit: { tr: 'Biçim B', en: 'B' } })).toBe('Biçim B')
  })

  it('seri satırı "<seri adı> · <kısa tekil tür>"; ad türü söylüyorsa ya da tür yoksa yalnız ad; dile göre (URN-403, Recep kararı 25 Ara)', () => {
    const seri = (o: Partial<KatalogAile>, dil: 'tr' | 'en' = 'tr', turAdi?: string, markaAdi = 'Vortice') =>
      urunKarti({ aile: aile({ ...AILE, ...o }), model: MODEL }, { dil, gorseller: [], markaAdi, ...(turAdi === undefined ? {} : { turAdi }) }).urun.seri
    expect(seri({ kisa_ad_tr: 'Punto Filo' }, 'tr', 'Banyo Fanı')).toBe('Punto Filo · Banyo Fanı')
    expect(seri({ kisa_ad_tr: 'Vorticel EHP' }, 'tr', 'Aksiyel Fan')).toBe('Vorticel EHP · Aksiyel Fan')
    expect(seri({ kisa_ad_en: 'Punto Filo' }, 'en', 'Bathroom Fan')).toBe('Punto Filo · Bathroom Fan')
    expect(seri({ kisa_ad_tr: 'Vort HRI DH' }, 'tr', 'Isı Geri Kazanım')).toBe('Vort HRI DH · Isı Geri Kazanım')
    expect(seri({ kisa_ad_tr: 'Isı Geri Kazanım' }, 'tr', 'Isı Geri Kazanım')).toBe('Isı Geri Kazanım') // kısa ad türü söylüyor: tür iki kez geçmez
    expect(seri({ kisa_ad_tr: 'Hız Anahtarları' }, 'tr', 'Hız Anahtarı')).toBe('Hız Anahtarları')
    expect(seri({ kisa_ad_tr: 'Elektrikli Kanal Isıtıcı' }, 'tr', 'Elektrikli Kanal Isıtıcısı')).toBe('Elektrikli Kanal Isıtıcı')
    expect(seri({ kisa_ad_tr: 'SEAT' })).toBe('SEAT') // türü doğrulanmamış kategori: yalnız seri adı
    // Marka başlıkta yoksa seri adının başına gelir: "Nicotra Gebhardt DD · Radyal Fan"
    const nicotra = urunKarti({ aile: aile({ ...AILE, kod: 'nicotra-gebhardt-dd', kisa_ad_tr: 'DD' }), model: model({ ...MODEL, ad_tr: 'DD 7/7 147W' }) }, { dil: 'tr', gorseller: [], markaAdi: 'Nicotra Gebhardt', turAdi: 'Radyal Fan' }).urun
    expect([nicotra.ad, nicotra.seri]).toEqual(['DD 7/7 147W', 'Nicotra Gebhardt DD · Radyal Fan'])
  })

  it('turTekilAdlari: tür kategorinin kanonik koduna göre, iki dilde sözlükten; adı doğrulanmamış kategori girmez (URN-403)', () => {
    const agac = [kategori({ id: 'k-ticari', kod: 'ticari-fan', cocuklar: [kategori({ id: 'k-ax', kod: 'axial-industrial-fans' }), kategori({ id: 'k-sensor', kod: 'spare-parts-sensors' })] }),
      kategori({ id: 'k-igk', kod: 'igk', cocuklar: [kategori({ id: 'k-hrv', kod: 'single-room-hrv' }), kategori({ id: 'k-b', kod: 'bathroom-toilet-fans', ad_tr: 'Başka Ad' })] })]
    expect([...turTekilAdlari(agac, 'tr')]).toEqual([['k-ax', 'Aksiyel Fan'], ['k-hrv', 'Isı Geri Kazanım'], ['k-b', 'Banyo Fanı']])
    expect([...turTekilAdlari(agac, 'en')]).toEqual([['k-ax', 'Axial Fan'], ['k-hrv', 'Heat Recovery'], ['k-b', 'Bathroom Fan']])
  })

  it('hiçbir kombinasyonda marka seri satırında iki kez geçmez ("Vortice Vortice", büyük harf ve Türkçe I farkı dahil) (URN-403)', () => {
    const seri = (kisa: string, markaAdi: string, baslikMarkali: boolean) =>
      urunKarti(
        // Başlığın markalı olması aile koduna bağlıdır (`markaOnEkli`): Vortice varsayılan markalı, iki aile hariç; diğer markalarda dört aile.
        { aile: aile({ ...AILE, kod: markaAdi === 'Vortice' ? (baslikMarkali ? 'x-seri' : 'vortice-vort-qbk-sal-kc-evo') : baslikMarkali ? 'avens-hiz-anahtarlari' : 'x-seri', kisa_ad_tr: kisa }), model: MODEL },
        { dil: 'tr', gorseller: [], turAdi: 'Aksiyel Fan', markaAdi },
      ).urun.seri
    // Başlık markalı: seri satırında marka hiç yok (kısa adın başındaki marka da atılır).
    expect(seri('Vortice Vortice Vorticel EHP', 'Vortice', true)).toBe('Vorticel EHP · Aksiyel Fan')
    expect(seri('Vortice VORTICE VARIO I', 'Vortice', true)).toBe('VARIO I · Aksiyel Fan') // büyük/küçük ve Türkçe I farkı marka tekrarını gizlemez
    expect(seri('Vortice VORTICE VARIO I', 'Vortice', false)).toBe('VORTICE VARIO I · Aksiyel Fan')
    expect(seri('Vorticel EHP', 'Vortice', true)).toBe('Vorticel EHP · Aksiyel Fan') // "Vortice" "Vorticel"in önekidir, marka değildir
    // Başlık markasız: marka bir kez, başta.
    expect(seri('Vortice Vortice Vorticel EHP', 'Vortice', false)).toBe('Vortice Vorticel EHP · Aksiyel Fan')
    expect(seri('VORTICE Vorticel EHP', 'Vortice', false)).toBe('VORTICE Vorticel EHP · Aksiyel Fan')
    expect(seri('Vorticel EHP', 'Vortice', false)).toBe('Vortice Vorticel EHP · Aksiyel Fan')
    expect(seri('Nicotra Gebhardt DD', 'Nicotra Gebhardt', false)).toBe('Nicotra Gebhardt DD · Aksiyel Fan')
  })

  it('kartta tek fotoğraf (prototipte kart galerisi yok: nokta ve üstüne gelince değişme çizilmez)', () => {
    const kart = urunKarti({ aile: AILE, model: MODEL }, { dil: 'tr', gorseller: [gorsel({ id: 'g1', yol: 'https://medya.venthub.com.tr/1.webp' }), gorsel({ id: 'g3', yol: 'https://medya.venthub.com.tr/3.webp' })] })
    expect(kart.urun.gorseller).toEqual(['https://medya.venthub.com.tr/1.webp'])
  })

  it('EN: o dilin adı; kısa ad boşsa seri adı; marka verilmediyse alan yok', () => {
    const kart = urunKarti({ aile: AILE, model: MODEL }, { dil: 'en', gorseller: [] })
    expect(kart.urun.ad).toBe('AVenS 5 A Speed Controller')
    expect(kart.urun.seri).toBe('AVenS Speed Switches') // marka verilmediyse ön ek atılacak marka da yok
    expect(kart.urun.marka).toBeUndefined()
  })

  it('fiyat yok: kartta fiyat, teklif notu, ana değer ve ayrıntı satırı alanı bulunmaz', () => {
    const kart = urunKarti({ aile: AILE, model: MODEL }, { dil: 'tr', markaAdi: 'AVenS', gorseller: [gorsel({})] })
    const anahtarlar = Object.keys(kart.urun)
    for (const yasak of ['fiyat', 'teklifNot', 'deger', 'degerler', 'onSeri']) expect(anahtarlar).not.toContain(yasak)
    expect(JSON.stringify(kart)).not.toMatch(/₺|price|fiyat/i)
  })

  it('model adres ve seri adresi rota tablosundan, dile göre', () => {
    const tr = urunKarti({ aile: AILE, model: MODEL }, { dil: 'tr', gorseller: [] })
    expect(tr.href).toBe('/tr/urunler/avens-5a-hiz-anahtari-p-ave-01801')
    expect(tr.seriHref).toBe('/tr/urunler/avens-hiz-anahtarlari')
    const en = urunKarti({ aile: AILE, model: MODEL }, { dil: 'en', gorseller: [] })
    expect(en.href).toBe('/en/products/avens-5a-speed-controller-p-ave-01801')
    expect(en.seriHref).toBe('/en/products/avens-speed-switches')
  })

  it('tabloda çözülmeyen model ve seri adresine bağlantı verilmez; kart yine çizilir', () => {
    const kart = urunKarti({ aile: aile({ ...AILE, slug_tr: 'olmayan-seri-xyz' }), model: model({ ...MODEL, slug_tr: 'olmayan-model-xyz' }) }, { dil: 'tr', gorseller: [] })
    expect(kart.href).toBeUndefined()
    expect(kart.seriHref).toBeUndefined()
    expect(kart.urun.sku).toBe('AVE-01801')
  })

  it('slug boşsa bağlantı yok', () => {
    const kart = urunKarti({ aile: aile({ ...AILE, slug_tr: '' }), model: model({ ...MODEL, slug_tr: '  ' }) }, { dil: 'tr', gorseller: [] })
    expect(kart.href).toBeUndefined()
    expect(kart.seriHref).toBeUndefined()
  })

  it('görsel: ilk model fotoğrafı (okuma sırasıyla); seri fotoğrafı karışmaz', () => {
    const kart = urunKarti(
      { aile: AILE, model: MODEL },
      { dil: 'tr', gorseller: [gorsel({ id: 'g1', yol: 'https://medya.venthub.com.tr/1.webp' }), gorsel({ id: 'g2', foto_turu: 'seri', yol: 'https://medya.venthub.com.tr/seri.webp' }), gorsel({ id: 'g3', yol: 'https://medya.venthub.com.tr/3.webp' })] },
    )
    expect(kart.urun.gorseller).toEqual(['https://medya.venthub.com.tr/1.webp'])
    expect(kart.urun.seriGorseli).toBeFalsy()
  })

  it('model fotoğrafı yoksa dosya adı SKU olan seri fotoğrafı (URN-448), başka seri fotoğrafından önce gelir; rozet yok', () => {
    const kart = urunKarti(
      { aile: AILE, model: MODEL },
      { dil: 'tr', gorseller: [gorsel({ id: 'g1', foto_turu: 'seri', yol: 'https://medya.venthub.com.tr/seri-ilk.webp' }), gorsel({ id: 'g2', foto_turu: 'seri', yol: 'https://medya.venthub.com.tr/avens/ave-01801.WEBP?v=1' })] },
    )
    expect(kart.urun.gorseller).toEqual(['https://medya.venthub.com.tr/avens/ave-01801.WEBP?v=1'])
    expect(kart.urun.seriGorseli).toBeFalsy()
  })

  it('model fotoğrafı yoksa seri fotoğrafı; "seri görseli" rozeti yazılmaz (prototipte yok)', () => {
    const kart = urunKarti({ aile: AILE, model: MODEL }, { dil: 'tr', gorseller: [gorsel({ foto_turu: 'seri', yol: 'https://medya.venthub.com.tr/seri.webp' })] })
    expect(kart.urun.gorseller).toEqual(['https://medya.venthub.com.tr/seri.webp'])
    expect(kart.urun.seriGorseli).toBeFalsy()
  })

  it('hiç fotoğraf yoksa serinin kapağı; kapak da yoksa boş liste ve işaret yok', () => {
    const kapakli = urunKarti({ aile: AILE, model: MODEL }, { dil: 'tr', gorseller: [] })
    expect(kapakli.urun.gorseller).toEqual(['https://medya.venthub.com.tr/seri-kapak.webp'])
    expect(kapakli.urun.seriGorseli).toBeFalsy()
    const kapaksiz = urunKarti({ aile: aile({ ...AILE, kapak_gorsel_yol: null }), model: MODEL }, { dil: 'tr', gorseller: [] })
    expect(kapaksiz.urun.gorseller).toEqual([])
    expect(kapaksiz.urun.seriGorseli).toBeFalsy()
  })

  it('boş yol dizgisi görsel sayılmaz', () => {
    const kart = urunKarti({ aile: aile({ ...AILE, kapak_gorsel_yol: '  ' }), model: MODEL }, { dil: 'tr', gorseller: [gorsel({ yol: ' ' })] })
    expect(kart.urun.gorseller).toEqual([])
  })
})

describe('markaKarolari', () => {
  it('logosu olan markalar, okuma sırasıyla; adres rota tablosundan', () => {
    const liste = [marka({ id: 'a', slug: 'vortice', ad: 'Vortice' }), marka({ id: 'b', slug: 'seat', ad: 'SEAT', logo_yol: 'https://medya.venthub.com.tr/seat.png' })]
    const tr = markaKarolari(liste, 'tr')
    expect(tr.map((m) => [m.ad, m.logo, m.href])).toEqual([
      ['Vortice', 'https://medya.venthub.com.tr/vortice.png', '/tr/markalar/vortice'],
      ['SEAT', 'https://medya.venthub.com.tr/seat.png', '/tr/markalar/seat'],
    ])
    expect(markaKarolari(liste, 'en').map((m) => m.href)).toEqual(['/en/brands/vortice', '/en/brands/seat'])
  })

  it('logosu boş, boşluk ya da https olmayan marka çizilmez; tamamı logosuzsa liste boş', () => {
    const liste = [marka({ logo_yol: null }), marka({ logo_yol: '  ' }), marka({ logo_yol: 'http://medya.venthub.com.tr/x.png' }), marka({ ad: '  ' })]
    expect(markaKarolari(liste, 'tr')).toEqual([])
  })

  it('marka sayfası tabloda yoksa karo yine çizilir ve bağlantısı Markalar köküne gider (AN-83)', () => {
    const sonuc = markaKarolari([marka({ slug: 'olmayan-marka-xyz', ad: 'Olmayan' })], 'tr')
    expect(sonuc).toHaveLength(1)
    expect(sonuc[0]?.href).toBe('/tr/markalar')
    expect(markaKarolari([marka({ slug: 'olmayan-marka-xyz', ad: 'Olmayan' })], 'en')[0]?.href).toBe('/en/brands')
  })

  it('boş veri boş liste', () => {
    expect(markaKarolari([], 'tr')).toEqual([])
  })
})

describe('urunKarti özellik satırları (URN-245)', () => {
  const AILE = aile({ id: 'a-1', kod: 'lineo' })
  const MODEL = model({ sku: 'VRT-16200', teknik: { max_delivery_m3h: 385, max_pressure_pa: 510, noise_level_db_a: 46.9 } })

  it('seçilen sütunlar degerler olarak verilir', () => {
    const kart = urunKarti({ aile: AILE, model: MODEL }, { dil: 'tr', gorseller: [], sutunlar: ['debi', 'basinc', 'ses'] })
    expect(kart.urun.degerler).toEqual([{ k: 'debi', v: '385', birim: 'm³/h' }, { k: 'basinc', v: '510', birim: 'Pa' }, { k: 'ses', v: '46,9', birim: 'dB(A)' }])
  })

  it('hiçbir sütunun değeri yoksa degerler alanı yok', () => {
    const kart = urunKarti({ aile: AILE, model: model({ teknik: {} }) }, { dil: 'tr', gorseller: [], sutunlar: ['debi'] })
    expect(Object.keys(kart.urun)).not.toContain('degerler')
  })
})
