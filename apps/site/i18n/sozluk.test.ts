import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  KAYNAK_DOSYALARI,
  SERVIS_ANAHTARLARI,
  STOK_ONEKLERI,
  anahtarSec,
  bosDegerler,
  onekFiltrele,
  birlestir,
  cikar,
  cikarmaSorunlari,
  k12Dogrula,
  kodBirimiSirasi,
  metaMi,
  ozetle,
  satirSonuLF,
  sozlukMetni,
  trEsitEnSayisi,
  uret,
  yalnizBosluk,
  type CikarilanKaydi,
  type CikarilanSatiri,
  type K12Karari,
  type KaynakOzeti,
} from '../scripts/sozluk-birlestir.mjs'
import { ANAHTAR_PARITESI, sozluk } from './index'
import { DUZELTMELER } from './sozluk/duzeltme'
import { en as enModulu } from './sozluk/en'
import { enEk, trEk } from './sozluk/site-ek'
import { tr as trModulu } from './sozluk/tr'

/**
 * INV-YENI-SITE-SOZLUK-1 (ALT-261 Dalga 0, parça B; plan §2.7): birleşik sözlük kapısı.
 * CI'da kaynak (prototip) klasörü YOK; bu yüzden kapı iki ayaktır:
 *   - üretilmiş modüller + `kaynak-ozeti.json` (kaynak sha256, sayımlar, K12 satırları): her ortamda koşar;
 *   - birleştirme çekirdeği, kaynaktan alınmış küçük gerçek fikstürle (Türkçe/İngilizce, İ, I, NBSP): her ortamda koşar.
 * Kaynak klasörü varsa (yerel) çıktı ayrıca bayt bayt yeniden üretilir; kaynak değişmişse bu test kırmızıdır ve
 * betiğin yeniden koşulması gerekir (kaynak-ozeti.json kaynak sha256'larını taşır).
 *
 * BOŞ DEĞER (açık karar): kaynakta bilinçli boş dizge var (TR 6, EN 8): cümle kuran yuvaların önek/soneki dile göre
 * değişir (ds.bul-bas boş TR / dolu EN, ds.bul-son-* tersi). "Hiç boş yok" kapısı mevcut ihlalle açılamaz; bu yüzden kapı
 * SAYIYI SABİTLER: boş değerli anahtar kümesi aşağıdaki ölçülmüş kümenin dışına çıkarsa ya da sayı artarsa kırmızı.
 * Azalmak serbesttir (boş yuva doldurulur); sabit o zaman aşağı çekilir, asla yukarı değil.
 */
const KLASOR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sozluk')
const KAYNAK_KLASORU = process.env.VENTHUB_SOZLUK_KAYNAK // yalnız açıkça verilince; makineye özel varsayılan yok

/** Ölçülmüş bilinçli boş yuvalar (ALT-261, 11 Aralık 2026). Yeni anahtar buraya EKLENMEZ: kapının amacı büyümeyi durdurmak. */
const BOS_YUVA_TAVANI = {
  tr: ['ds.bul-bas', 'ds.kosul-ara1', 'ds.kosul-bas', 'ds.kosul-bas-sorun', 'ge.k-bilgi', 'tx.hakKunyeNot'],
  en: ['ds.bul-kurulacak', 'ds.bul-son-cap', 'ds.bul-son-faz', 'ds.bul-son-motor', 'ds.kosul-ara1', 'ge.k-bilgi', 't.yi-biliyorum', 'tx.hakKunyeNot'],
} as const

function oku(ad: string): string {
  return satirSonuLF(readFileSync(path.join(KLASOR, ad), 'utf8'))
}

const trMetin = oku('tr.ts')
const enMetin = oku('en.ts')
const tr: Readonly<Record<string, string>> = trModulu
const en: Readonly<Record<string, string>> = enModulu
const ozet = JSON.parse(oku('kaynak-ozeti.json')) as KaynakOzeti
const k12 = JSON.parse(oku('k12-kararlar.json')) as K12Karari & { karar: string }
const cikarilan = JSON.parse(oku('cikarilan-anahtarlar.json')) as CikarilanKaydi

const trAnahtar = Object.keys(tr)
const enAnahtar = Object.keys(en)
const haritaOlarak = (nesne: Readonly<Record<string, string>>) => new Map(Object.entries(nesne))

describe('INV-YENI-SITE-SOZLUK-1: üretilmiş birleşik sözlük', () => {
  it('TR ve EN anahtar kümeleri eşit (parite), iki yönde', () => {
    const enKume = new Set(enAnahtar)
    const trKume = new Set(trAnahtar)
    expect(trAnahtar.filter((anahtar) => !enKume.has(anahtar))).toEqual([])
    expect(enAnahtar.filter((anahtar) => !trKume.has(anahtar))).toEqual([])
    expect(trAnahtar.length).toBe(enAnahtar.length)
    expect(trAnahtar.length).toBeGreaterThan(0)
  })

  it('tür düzeyinde de eşit: sozluk() iki dilde aynı anahtarları döndürür, derleme mührü doğru', () => {
    expect(ANAHTAR_PARITESI).toBe(true)
    // sozluk() = üretilmiş modül + site-ek (kesişmez; ek tarafını site-ek.test.ts ölçer) + düzeltme katmanı
    // (sozluk/duzeltme.ts; üretilmiş anahtarı ezer ya da yeni anahtar ekler, ölçen duzeltme.test.ts).
    const katman = Object.keys(DUZELTMELER)
    expect(Object.keys(sozluk('tr')).sort()).toEqual([...new Set([...trAnahtar, ...Object.keys(trEk), ...katman])].sort())
    expect(Object.keys(sozluk('en')).sort()).toEqual([...new Set([...enAnahtar, ...Object.keys(enEk), ...katman])].sort())
    expectTypeOf(sozluk('tr')).toHaveProperty('js.Tekliflerim')
    expect(() => sozluk('de' as never)).toThrow(RangeError)
  })

  it('her değer dizgi; yalnız-boşluk değer yok; alt çizgi önekli kaynak damgası çıktıya girmemiş', () => {
    for (const [dil, sozlugu] of [['tr', tr], ['en', en]] as const) {
      expect(Object.values(sozlugu).filter((deger) => typeof deger !== 'string'), dil).toEqual([])
      expect(yalnizBosluk(haritaOlarak(sozlugu), new Map()).tr, dil).toEqual([])
      expect(Object.keys(sozlugu).filter(metaMi), dil).toEqual([])
    }
  })

  it('boş değer: sayı sabit, küme ölçülmüş kümenin dışına çıkmaz (TR en çok 6, EN en çok 8)', () => {
    const bos = bosDegerler(haritaOlarak(tr), haritaOlarak(en))
    const izinTr: readonly string[] = BOS_YUVA_TAVANI.tr
    const izinEn: readonly string[] = BOS_YUVA_TAVANI.en
    expect(bos.tr.filter((anahtar) => !izinTr.includes(anahtar)), 'TR yeni boş anahtar').toEqual([])
    expect(bos.en.filter((anahtar) => !izinEn.includes(anahtar)), 'EN yeni boş anahtar').toEqual([])
    expect(bos.tr.length).toBeLessThanOrEqual(BOS_YUVA_TAVANI.tr.length)
    expect(bos.en.length).toBeLessThanOrEqual(BOS_YUVA_TAVANI.en.length)
    // Özet ile çıktı aynı sayıyı söyler (özet elle küçültülüp gizlenemez).
    expect(ozet.bosDeger.tr).toEqual(bos.tr)
    expect(ozet.bosDeger.en).toEqual(bos.en)
  })

  it('çıktı kanonik biçimde: sıralı, tek anahtar tek satır, elle değiştirilmemiş', () => {
    expect(sozlukMetni(haritaOlarak(tr), 'tr')).toBe(trMetin)
    expect(sozlukMetni(haritaOlarak(en), 'en')).toBe(enMetin)
    expect(trMetin.endsWith('} as const satisfies Readonly<Record<string, string>>\n')).toBe(true)
    expect(trMetin.includes('\r')).toBe(false)
  })

  it('K12: çakışan satırda çıktı, sınıfının değerini taşır: vitrin listesindeki 13 anahtar VİTRİN, gerisi PANEL (TR 34, EN 43)', () => {
    expect(ozet.cakisma.karar).toBe('sinif')
    expect(ozet.cakisma.tr).toHaveLength(34)
    expect(ozet.cakisma.en).toHaveLength(43)
    expect(k12.vitrin).toHaveLength(13)
    for (const [dil, sozlugu] of [['tr', tr], ['en', en]] as const) {
      for (const satir of ozet.cakisma[dil]) {
        const vitrinMi = k12.vitrin.includes(satir.anahtar)
        expect(satir.kazanan, `${dil} ${satir.anahtar}`).toBe(vitrinMi ? 'vitrin' : 'panel')
        expect(sozlugu[satir.anahtar], `${dil} ${satir.anahtar}`).toBe(vitrinMi ? satir.vitrin : satir.panel)
        expect(satir.panel, `${dil} ${satir.anahtar}`).not.toBe(satir.vitrin)
      }
    }
    expect(k12Dogrula(ozet.cakisma, k12)).toEqual([])
    // Ziyaretçinin menüde gördüğü açıklama prototiptekiyle aynı (ALT-328, TSR-133 bulgusu).
    expect(tr['ds.hesapla-alt-kisa']).toBe('Debi, basınç kaybı, hava perdesi, jet fan')
  })

  it('vitrine özgü anahtarlar iki dilde de çıktıda; çıktı = panel + vitrine özgü', () => {
    for (const anahtar of ozet.vitrineOzgu) {
      expect(tr[anahtar], anahtar).toBeTypeOf('string')
      expect(en[anahtar], anahtar).toBeTypeOf('string')
    }
    expect(ozet.sayim.vitrineOzgu).toBe(ozet.vitrineOzgu.length)
    expect(ozet.sayim.panelTr).toBe(ozet.sayim.panelEn)
    // Çıkarılan anahtarlar (INV-YENI-SITE-SOZLUK-5) kaynakta vardır, çıktıda yoktur: toplamdan düşer.
    // stok ek kümesi (TSR-265): yalnız STOK_ONEKLERI önekli, panel ya da vitrinde olmayan anahtarlar; toplama girer.
    expect(ozet.sayim.panelTr + ozet.sayim.vitrineOzgu + ozet.sayim.stokEk + ozet.sayim.servisEk - ozet.sayim.cikarilan).toBe(ozet.sayim.cikti)
  })
})

describe('INV-YENI-SITE-SOZLUK-1: kaynak özeti (CI kaynak klasörünü görmez)', () => {
  it('çıktı modülleri özette yazılı sha256 ve yaprak sayısıyla tutuyor', () => {
    expect(ozet.cikti['tr.ts']).toEqual({ sha256: ozetle(trMetin), yaprak: trAnahtar.length })
    expect(ozet.cikti['en.ts']).toEqual({ sha256: ozetle(enMetin), yaprak: enAnahtar.length })
    expect(ozet.sayim.cikti).toBe(trAnahtar.length)
  })

  it('yedi kaynak dosya özette adı, yolu ve sha256ı ile var; sayımlar kendi içinde tutarlı', () => {
    expect(Object.keys(ozet.kaynaklar)).toEqual(Object.keys(KAYNAK_DOSYALARI))
    for (const [ad, kayit] of Object.entries(ozet.kaynaklar)) {
      expect(kayit.dosya, ad).toBe(KAYNAK_DOSYALARI[ad])
      expect(kayit.sha256, ad).toMatch(/^[0-9a-f]{64}$/)
      expect(kayit.meta.every(metaMi), ad).toBe(true)
      expect(kayit.yaprak + kayit.meta.length, ad).toBe(kayit.ustAnahtar)
    }
    const k = ozet.kaynaklar
    expect(ozet.sayim.panelEn).toBe(k['panel.en']?.yaprak)
    expect(ozet.sayim.cakismaTr).toBe(ozet.cakisma.tr.length)
    expect(ozet.sayim.cakismaEn).toBe(ozet.cakisma.en.length)
  })

  it('yeniden üretim: kaynak klasörü varsa çıktı bayt bayt aynı; yoksa özetin sha256ları dosyalarla tutar', () => {
    if (KAYNAK_KLASORU && existsSync(path.join(KAYNAK_KLASORU, KAYNAK_DOSYALARI['panel.en'] ?? ''))) {
      const yeni = uret(KAYNAK_KLASORU, k12, cikarilan)
      expect(yeni.trMetin, 'kaynak değişmiş olabilir: betiği yeniden koş').toBe(trMetin)
      expect(yeni.enMetin).toBe(enMetin)
      expect(yeni.ozetMetin).toBe(oku('kaynak-ozeti.json'))
      // İkinci koşu: aynı girdi, aynı bayt.
      expect(uret(KAYNAK_KLASORU, k12, cikarilan).trMetin).toBe(yeni.trMetin)
    } else {
      // CI: kaynak yok. Üretimin çıktısı özette sha256 olarak mühürlü; dosyalar mühürle tutuyor (bkz. önceki test).
      expect(ozet.cikti['tr.ts'].sha256).toBe(ozetle(trMetin))
      expect(ozet.cikti['en.ts'].sha256).toBe(ozetle(enMetin))
    }
  })
})

/** Fikstür: gerçek anahtar ve değerlerden (prototip sözlükleri, 11 Aralık 2026) küçültülmüş; NBSP gerçek veride yok, bilerek eklendi. */
const NBSP = '\u00a0'
const girdi = {
  panelTr: [
    {
      _damga: 'S5 kopyası',
      'ds.ne-zaman-uygun-degil': 'NE ZAMAN UYGUN DEĞİL',
      'js.Tekliflerim': 'Tekliflerim',
      'tx.incele': 'İncele →',
      'ds.kosul-bas': '',
    },
    {
      'ds.ne-zaman-uygun-degil': 'Ne zaman uygun değil',
      'ds.bul-kurulacak': 'kurulacak',
      'ds.kat-sayfa': `s.${NBSP}{n}`,
      '_not.kat': 'Ürün grubu adlarının TEK yeri',
    },
  ],
  panelEn: [
    {
      _not: 'EN sözlük',
      _eksik: [],
      'ds.ne-zaman-uygun-degil': 'When it is not the right choice',
      'js.Tekliflerim': 'My quotes',
      'tx.incele': 'View →',
      'ds.kosul-bas': 'I need a solution',
      'ds.bul-kurulacak': '',
      'ds.kat-sayfa': `p.${NBSP}{n}`,
    },
  ],
  vitrinTr: [
    { _damga: 'S5 kopyası', 'js.Tekliflerim': 'Teklif listem', 'sp.baslik': 'Sepet', 'tx.incele': 'İncele →' },
    { 'sp.bos': 'Sepetiniz boş.' },
  ],
  vitrinEn: [
    { _damga: 'S5 kopyası', _eksik: [], 'js.Tekliflerim': 'My quote list', 'sp.baslik': 'Basket', 'tx.incele': 'View →' },
    { 'sp.bos': 'Your basket is empty.' },
  ],
}

const tersSirali = <T extends Record<string, unknown>>(nesne: T): T => Object.fromEntries(Object.entries(nesne).reverse()) as T

describe('INV-YENI-SITE-SOZLUK-1: birleştirme çekirdeği (gerçek veriden küçültülmüş fikstür)', () => {
  const sonuc = birlestir(girdi, [])

  it('panel esas, vitrine özgü eklenir, çakışmada panel kalır; s5 üstüne ek yazar; meta atılır', () => {
    expect([...sonuc.tr.keys()].sort(kodBirimiSirasi)).toEqual([
      'ds.bul-kurulacak',
      'ds.kat-sayfa',
      'ds.kosul-bas',
      'ds.ne-zaman-uygun-degil',
      'js.Tekliflerim',
      'sp.baslik',
      'sp.bos',
      'tx.incele',
    ])
    expect(sonuc.tr.get('js.Tekliflerim')).toBe('Tekliflerim')
    expect(sonuc.en.get('js.Tekliflerim')).toBe('My quotes')
    expect(sonuc.tr.get('ds.ne-zaman-uygun-degil')).toBe('Ne zaman uygun değil')
    expect(sonuc.tr.get('sp.baslik')).toBe('Sepet')
    expect(sonuc.en.get('sp.baslik')).toBe('Basket')
    expect([...sonuc.tr.keys()].some(metaMi)).toBe(false)
    expect(sonuc.cakisma.tr.map((satir) => satir.anahtar)).toEqual(['js.Tekliflerim'])
    expect(sonuc.cakisma.tr[0]).toEqual({ anahtar: 'js.Tekliflerim', panel: 'Tekliflerim', vitrin: 'Teklif listem', kazanan: 'panel' })
    expect(sonuc.cakisma.en.map((satir) => satir.anahtar)).toEqual(['js.Tekliflerim'])
    expect(sonuc.vitrineOzgu).toEqual({ tr: ['sp.baslik', 'sp.bos'], en: ['sp.baslik', 'sp.bos'] })
    expect(sonuc.sayim).toEqual({ panelTr: 6, panelEn: 6, vitrinTr: 4, vitrinEn: 4 })
  })

  it('stok ek kümesi (TSR-265): yalnız önekli anahtar girer, mevcut anahtara dokunmaz, farklı metinde durur', () => {
    const stokTr = onekFiltrele({ _damga: 'x', 'pi.alt': 'Alt', 'pi.n': '{n} ilişki', 'ol.birim': 'Birim', 'tk.baska': 'girmez', 'js.Tekliflerim': 'girmez' }, STOK_ONEKLERI)
    expect(Object.keys(stokTr)).toEqual(['pi.alt', 'pi.n', 'ol.birim'])
    const stokEn = { 'pi.alt': 'Sub', 'pi.n': '{n} relations', 'ol.birim': 'Unit' }
    const ek = birlestir({ ...girdi, stokTr: [stokTr], stokEn: [stokEn] }, [])
    expect(ek.stokEk).toEqual({ tr: ['ol.birim', 'pi.alt', 'pi.n'], en: ['ol.birim', 'pi.alt', 'pi.n'] })
    expect(ek.tr.get('pi.alt')).toBe('Alt')
    expect(ek.en.get('ol.birim')).toBe('Unit')
    expect(ek.tr.has('tk.baska')).toBe(false)
    // mevcut anahtar: aynı metin yok sayılır (eklenen sayılmaz), farklı metin hata verir ve farkı listeler
    expect(birlestir({ ...girdi, stokTr: [{ 'tx.incele': 'İncele →' }], stokEn: [{ 'tx.incele': sonuc.en.get('tx.incele') ?? '' }] }, []).stokEk).toEqual({ tr: [], en: [] })
    expect(() => birlestir({ ...girdi, stokTr: [{ 'tx.incele': 'Başka' }], stokEn: [{ 'tx.incele': sonuc.en.get('tx.incele') ?? '' }] }, [])).toThrow(/tr tx\.incele/)
    // yalnız bir dilde gelen ek anahtar TR/EN eşitliğini bozar
    expect(() => birlestir({ ...girdi, stokTr: [{ 'pi.x': 'x' }], stokEn: [] }, [])).toThrow(/eşit değil/)
  })

  it('servis ek kümesi (ALT-463): yalnız adlı on bir anahtar girer, eksik adlı anahtar hata verir, farklı metinde durur', () => {
    expect(SERVIS_ANAHTARLARI).toHaveLength(11)
    const kaynak = { _damga: 'x', 'pn.firsatlar': 'Fırsatlar', 'ik.dizin-baslik': 'Planlanan sayfalar', 'tk.baska': 'girmez' }
    expect(anahtarSec(kaynak, ['pn.firsatlar', 'ik.dizin-baslik'], 'servis TR')).toEqual({ 'pn.firsatlar': 'Fırsatlar', 'ik.dizin-baslik': 'Planlanan sayfalar' })
    // adlı anahtar kaynakta yoksa sessizce atlanmaz
    expect(() => anahtarSec(kaynak, ['pn.firsatlar', 'pn.yok'], 'servis TR')).toThrow(/pn\.yok/)
    const tr = { 'pn.firsatlar': 'Fırsatlar' }
    const en = { 'pn.firsatlar': 'Opportunities' }
    const ek = birlestir({ ...girdi, servisTr: [tr], servisEn: [en] }, [])
    expect(ek.servisEk).toEqual({ tr: ['pn.firsatlar'], en: ['pn.firsatlar'] })
    expect(ek.tr.get('pn.firsatlar')).toBe('Fırsatlar')
    // mevcut anahtarla aynı metin yok sayılır, farklı metin hata verir
    expect(birlestir({ ...girdi, servisTr: [{ 'tx.incele': 'İncele →' }], servisEn: [{ 'tx.incele': sonuc.en.get('tx.incele') ?? '' }] }, []).servisEk).toEqual({ tr: [], en: [] })
    expect(() => birlestir({ ...girdi, servisTr: [{ 'tx.incele': 'Başka' }], servisEn: [{ 'tx.incele': sonuc.en.get('tx.incele') ?? '' }] }, [])).toThrow(/tr tx\.incele/)
  })

  it('değerlere dokunmaz: İ, büyük-küçük harf ve NBSP olduğu gibi geçer', () => {
    expect(sonuc.tr.get('tx.incele')).toBe('İncele →')
    expect(sonuc.tr.get('ds.kat-sayfa')).toBe(`s.${NBSP}{n}`)
    expect(sonuc.en.get('ds.kat-sayfa')).toBe(`p.${NBSP}{n}`)
    const metin = sozlukMetni(sonuc.tr, 'tr')
    expect(metin.includes(`s.${NBSP}{n}`)).toBe(true)
    expect(metin.includes('"tx.incele": "İncele →",')).toBe(true)
  })

  it('çıktı modülü geçerli TS dizgisi taşır: tırnak, ters bölü ve satır sonu kaçışlı yazılır', () => {
    const metin = sozlukMetni(new Map([['a.b', 'tırnak " ters \\ satır\nson'], ['c.d', 'x']]), 'tr')
    expect(metin).toContain('"a.b": "tırnak \\" ters \\\\ satır\\nson",')
    expect(metin.startsWith('// ÜRETİLMİŞ DOSYA')).toBe(true)
    expect(metin).toContain('export const tr = {')
  })

  it('deterministik: iki koşu ve ters sıralı girdi bayt bayt aynı çıktıyı verir', () => {
    const birinci = sozlukMetni(birlestir(girdi, []).tr, 'tr')
    expect(sozlukMetni(birlestir(girdi, []).tr, 'tr')).toBe(birinci)
    const ters = birlestir({
      panelTr: girdi.panelTr.map(tersSirali),
      panelEn: girdi.panelEn.map(tersSirali),
      vitrinTr: girdi.vitrinTr.map(tersSirali),
      vitrinEn: girdi.vitrinEn.map(tersSirali),
    }, [])
    expect(sozlukMetni(ters.tr, 'tr')).toBe(birinci)
    expect(sozlukMetni(ters.en, 'en')).toBe(sozlukMetni(sonuc.en, 'en'))
  })

  it('sıra kod birimi sırasıdır, dile bağlı değil: I < i < İ < ı', () => {
    const harita = new Map([['ı.x', '1'], ['İ.x', '2'], ['i.x', '3'], ['I.x', '4']])
    const satirlar = sozlukMetni(harita, 'tr').split('\n').filter((satir) => satir.startsWith('  "'))
    expect(satirlar.map((satir) => satir.slice(3, 6))).toEqual(['I.x', 'i.x', 'İ.x', 'ı.x'])
    expect(['ı', 'İ', 'i', 'I'].sort(kodBirimiSirasi)).toEqual(['I', 'i', 'İ', 'ı'])
  })

  it('bozuk girdide açık hata: dizgi olmayan yaprak, iç içe nesne, TR/EN anahtar farkı', () => {
    expect(() => birlestir({ ...girdi, panelTr: [{ 'a.b': 3 }] }, [])).toThrow(/dizgi değil/)
    expect(() => birlestir({ ...girdi, panelTr: [{ a: { b: 'x' } }] }, [])).toThrow(/dizgi değil/)
    expect(() => birlestir({ ...girdi, panelEn: [{ 'js.Tekliflerim': 'My quotes' }] }, [])).toThrow(/anahtar kümeleri eşit değil/)
  })

  it('"__proto__" anahtarı alt çizgi önekli sayılıp atılır: çıktı modülünde nesne değişmezi prototip atamasına dönüşemez', () => {
    const zehirli = JSON.parse('{"__proto__": "x", "a.b": "y"}') as Record<string, unknown>
    expect(Object.keys(zehirli)).toContain('__proto__')
    const sonuc2 = birlestir({ panelTr: [zehirli], panelEn: [zehirli], vitrinTr: [{}], vitrinEn: [{}] }, [])
    expect([...sonuc2.tr.keys()]).toEqual(['a.b'])
    expect(sozlukMetni(sonuc2.tr, 'tr')).not.toContain('__proto__')
  })

  it('vitrin sınıfındaki çakışmada iki dilde de VİTRİN değeri kazanır; çakışmayan anahtar ve girdi sırası etkilenmez', () => {
    const vitrinli = birlestir(girdi, ['js.Tekliflerim', 'tx.incele'])
    expect(vitrinli.tr.get('js.Tekliflerim')).toBe('Teklif listem')
    expect(vitrinli.en.get('js.Tekliflerim')).toBe('My quote list')
    expect(vitrinli.cakisma.tr.map((satir) => satir.kazanan)).toEqual(['vitrin'])
    const haric = (harita: ReadonlyMap<string, string>) => [...harita].filter(([anahtar]) => anahtar !== 'js.Tekliflerim')
    expect(haric(vitrinli.tr)).toEqual(haric(sonuc.tr))
  })

  it('vitrin sınıfı doğrulaması: çakışmayan, tek dilde kalan ya da tekrarlanan anahtar sorundur', () => {
    const liste = { tr: ['js.Tekliflerim'], en: ['js.Tekliflerim'] }
    expect(k12Dogrula(sonuc.cakisma, { ...liste, vitrin: ['js.Tekliflerim'] })).toEqual([])
    expect(k12Dogrula(sonuc.cakisma, { ...liste, vitrin: ['sp.baslik'] })).toEqual([
      expect.stringContaining('tr: vitrin sınıfında ama çakışma listesinde yok'),
      expect.stringContaining('en: vitrin sınıfında ama çakışma listesinde yok'),
    ])
    expect(k12Dogrula(sonuc.cakisma, { ...liste, vitrin: ['js.Tekliflerim', 'js.Tekliflerim'] })).toEqual([
      expect.stringContaining('tekrarlanan anahtar var'),
    ])
  })

  it('K12 doğrulayıcısı: birebir eşleşme boş, eksik ve fazla anahtar sorun olarak döner (pozitif ve negatif çapa)', () => {
    const tamam: K12Karari = { vitrin: [], tr: ['js.Tekliflerim'], en: ['js.Tekliflerim'] }
    expect(k12Dogrula(sonuc.cakisma, tamam)).toEqual([])
    const fazla = k12Dogrula(sonuc.cakisma, { vitrin: [], tr: ['js.Tekliflerim', 'hs.taleplerim'], en: ['js.Tekliflerim'] })
    expect(fazla).toHaveLength(1)
    expect(fazla[0]).toContain("K12'de var, veride çakışmıyor")
    const eksik = k12Dogrula(sonuc.cakisma, { vitrin: [], tr: [], en: ['js.Tekliflerim'] })
    expect(eksik).toHaveLength(1)
    expect(eksik[0]).toContain("K12'de yok")
    expect(k12Dogrula(sonuc.cakisma, { vitrin: [], tr: ['js.Tekliflerim', 'js.Tekliflerim'], en: ['js.Tekliflerim'] })).toHaveLength(1)
  })

  it('ölçüm dedektörleri: boş değer, yalnız-boşluk değer, TR=EN sayısı (pozitif ve negatif çapa)', () => {
    expect(bosDegerler(sonuc.tr, sonuc.en)).toEqual({ tr: ['ds.kosul-bas'], en: ['ds.bul-kurulacak'] })
    expect(bosDegerler(new Map([['a', 'x']]), new Map([['a', 'y']]))).toEqual({ tr: [], en: [] })
    // NBSP, trim() ile silinir: yalnız-boşluk sayılır; tam boş dizge sayılmaz.
    const bosluk = new Map([['a', `${NBSP} `], ['b', ''], ['c', 'x']])
    expect(yalnizBosluk(bosluk, bosluk)).toEqual({ tr: ['a'], en: ['a'] })
    expect(trEsitEnSayisi(new Map([['a', 'EN'], ['b', ''], ['c', 'x']]), new Map([['a', 'EN'], ['b', ''], ['c', 'y']]))).toBe(1)
  })
})

/**
 * INV-YENI-SITE-SOZLUK-5 (STS-30): ÇIKARILAN ANAHTARLAR. Prototip sözlüğü bir iş kararıyla çelişen metni taşıyorsa ve
 * prototip kaynağı depoda olmadığı için düzeltilemiyorsa, anahtar üretimde düşürülür (`cikarilan-anahtarlar.json`).
 * Düzeltme katmanından ayrılır: düzeltme metni değiştirir ve boş değer kabul etmez; çıkarma anahtarı yeni sitenin
 * sözlüğünden kaldırır. Kayıt prototip düzelene kadar yaşar; prototipte anahtar kalmayınca yerel üretim kırmızıdır, satır silinir.
 */
const CIKARILAN_BEKLENEN = [
  'ck.tut',
  'ck.tut-bitti', // OPS-732: ödeme öncesinde geçici stok ayırma yok; başka anahtar bu testi elle değiştirmeden eklenemez.
  // TSR-194 (Recep kararı 22 Aralık): Hakkımızda yeni yazı; eski metinler sayfadan kalktı.
  't.katalog-kaydi',
  't.sayilar-katalog-kaydindan-okunur-kayitta-olmayan',
  'tx.hak1b',
  'tx.hak1m',
  'tx.hak2b',
  'tx.hak2m',
  'tx.hak3b',
  'tx.hak3m',
  'tx.hakLead',
  'tx.hakNasilB',
].sort()

describe('INV-YENI-SITE-SOZLUK-5: çıkarılan anahtarlar (gerçek kayıt)', () => {
  it('kayıt bugün tam iki anahtarı taşır: ck.tut ve ck.tut-bitti (başkası eklenirse bu liste bilerek değiştirilir)', () => {
    expect(Object.keys(cikarilan.anahtarlar).sort()).toEqual([...CIKARILAN_BEKLENEN])
  })

  it('her satır ezdiği kaynak değeri, dayanağı ve kartı taşır', () => {
    for (const [anahtar, satir] of Object.entries(cikarilan.anahtarlar)) {
      expect(satir.kaynak.tr.trim(), `${anahtar} kaynak.tr`).not.toBe('')
      expect(satir.kaynak.en.trim(), `${anahtar} kaynak.en`).not.toBe('')
      expect(satir.dayanak.trim(), `${anahtar} dayanak`).not.toBe('')
      expect(satir.kart, `${anahtar} kart`).toMatch(/^[A-Z]+-\d+$/)
    }
  })

  it('çıkarılan anahtar HİÇBİR katmanda yok: tr.ts, en.ts, site-ek, düzeltme katmanı ve sozluk() birleşimi', () => {
    for (const anahtar of Object.keys(cikarilan.anahtarlar)) {
      expect(Object.hasOwn(tr, anahtar), `tr.ts ${anahtar}`).toBe(false)
      expect(Object.hasOwn(en, anahtar), `en.ts ${anahtar}`).toBe(false)
      expect(Object.hasOwn(trEk, anahtar), `trEk ${anahtar}`).toBe(false)
      expect(Object.hasOwn(enEk, anahtar), `enEk ${anahtar}`).toBe(false)
      expect(Object.hasOwn(DUZELTMELER, anahtar), `düzeltme ${anahtar}`).toBe(false)
      expect(Object.hasOwn(sozluk('tr'), anahtar), `sozluk('tr') ${anahtar}`).toBe(false)
      expect(Object.hasOwn(sozluk('en'), anahtar), `sozluk('en') ${anahtar}`).toBe(false)
      expect(trMetin.includes(`"${anahtar}"`), `tr.ts metni ${anahtar}`).toBe(false)
      expect(enMetin.includes(`"${anahtar}"`), `en.ts metni ${anahtar}`).toBe(false)
    }
  })

  it('özet çıkarılanları kayıtla birebir yazar ve sayar', () => {
    expect(ozet.cikarilan).toEqual(Object.keys(cikarilan.anahtarlar).sort(kodBirimiSirasi))
    expect(ozet.sayim.cikarilan).toBe(Object.keys(cikarilan.anahtarlar).length)
  })
})

describe('INV-YENI-SITE-SOZLUK-5: çıkarma çekirdeği (fikstür, pozitif ve negatif çapa)', () => {
  const satir = (trDeger: string, enDeger: string): CikarilanSatiri => ({ kaynak: { tr: trDeger, en: enDeger }, dayanak: 'karar §1', kart: 'ALT-1' })
  const kayit = (anahtarlar: Record<string, CikarilanSatiri>): CikarilanKaydi => ({ aciklama: 'fikstür', anahtarlar })
  const sonuc = birlestir(girdi, [])

  it('temiz kayıt: sorun yok (anahtar kaynakta var ve değeri aynen tutuyor)', () => {
    expect(cikarmaSorunlari(sonuc, kayit({ 'tx.incele': satir('İncele →', 'View →') }))).toEqual([])
  })

  it('kaynakta olmayan anahtar kırmızı: prototip düzelmiş, satır silinmeli', () => {
    const sorunlar = cikarmaSorunlari(sonuc, kayit({ 'yok.anahtar': satir('a', 'b') })).join('\n')
    expect(sorunlar).toMatch(/tr yok\.anahtar: kaynakta yok/)
    expect(sorunlar).toMatch(/en yok\.anahtar: kaynakta yok/)
  })

  it('kaynak metni değişince kırmızı: kayıt yeni metne göre gözden geçirilir', () => {
    expect(cikarmaSorunlari(sonuc, kayit({ 'tx.incele': satir('İncele', 'View →') })).join('\n')).toMatch(/tr tx\.incele: prototip metni değişti/)
    expect(cikarmaSorunlari(sonuc, kayit({ 'tx.incele': satir('İncele →', 'View') })).join('\n')).toMatch(/en tx\.incele: prototip metni değişti/)
  })

  it('K12 çakışma anahtarı ve vitrine özgü anahtar çıkarılamaz (özet tutarsız kalırdı)', () => {
    expect(cikarmaSorunlari(sonuc, kayit({ 'js.Tekliflerim': satir('Tekliflerim', 'My quotes') })).join('\n')).toMatch(/js\.Tekliflerim: K12 çakışma kümesinde/)
    expect(cikarmaSorunlari(sonuc, kayit({ 'sp.baslik': satir('Sepet', 'Basket') })).join('\n')).toMatch(/sp\.baslik: vitrine özgü/)
  })

  it('cikar: anahtarı iki dilden düşürür, kalanına ve girdiye dokunmaz', () => {
    const k = kayit({ 'tx.incele': satir('İncele →', 'View →') })
    const cikti = cikar(sonuc, k)
    expect(cikti.tr.has('tx.incele')).toBe(false)
    expect(cikti.en.has('tx.incele')).toBe(false)
    expect(cikti.tr.size).toBe(sonuc.tr.size - 1)
    expect(cikti.en.size).toBe(sonuc.en.size - 1)
    expect(cikti.tr.get('js.Tekliflerim')).toBe('Tekliflerim')
    expect(cikti.en.get('sp.baslik')).toBe('Basket')
    expect(sonuc.tr.has('tx.incele')).toBe(true) // girdi haritası değişmez
    expect(sozlukMetni(cikti.tr, 'tr')).not.toContain('"tx.incele"')
    expect(sozlukMetni(sonuc.tr, 'tr')).toContain('"tx.incele"') // negatif çapa: çıkarmadan metin anahtarı taşır
  })

  it('boş kayıt hiçbir şeyi düşürmez', () => {
    const cikti = cikar(sonuc, kayit({}))
    expect(sozlukMetni(cikti.tr, 'tr')).toBe(sozlukMetni(sonuc.tr, 'tr'))
    expect(sozlukMetni(cikti.en, 'en')).toBe(sozlukMetni(sonuc.en, 'en'))
  })
})
