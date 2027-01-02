// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ROTA_TABLOSU } from '@/lib/rota'
import { siteHaritasiBolumleri, siteHaritasiGruplari, type HaritaDugumu } from './icerik'
import type { SiteHaritasiSerisi } from './veri'

/**
 * Site haritasının kurucusu (URN-242). Ölçü prototip `templates/site-haritasi/SiteHaritasi.dc.html` + `_kart/katalog.js`
 * `agac()`: grup › tür (ara kademe girintili) › seri; yalnız modeli olan düğüm; tek serili tür açılmaz.
 */
const aileAdresi = ROTA_TABLOSU.find((k) => k.tur === 'aile' && k.adres.tr !== '')!.adres.tr
const sonParca = (adres: string): string => adres.split('/').pop() ?? ''

const dugum = (id: string, ad: string, slug: string, cocuklar: HaritaDugumu[] = []): HaritaDugumu => ({
  id,
  kod: id,
  ad_tr: ad,
  ad_en: `${ad} EN`,
  slug_tr: slug,
  slug_en: null,
  cocuklar,
})

let sira = 0
const seri = (kategori: string, ad: string, model = 1, slug = '', kisa: string | null = null, kod = ''): SiteHaritasiSerisi => ({
  id: `s${++sira}`,
  kod,
  kategori_id: kategori,
  ad_tr: ad,
  ad_en: `${ad} EN`,
  kisa_ad_tr: kisa,
  kisa_ad_en: null,
  kisa_ad_kayit: null,
  slug_tr: slug,
  slug_en: null,
  katalog_model: Array.from({ length: model }, (_, i) => ({ id: `m${i}` })),
})

const AGAC = [
  dugum('konut', 'Konut Havalandırma Ürünleri', 'konut-havalandirma-urunleri', [
    dugum('banyo', 'Banyo Fanları', 'banyo-fanlari'),
    dugum('bos', 'Boş Tür', 'bos'),
  ]),
  dugum('jet', 'Jet Fanlar', 'jet-fanlar'),
  dugum('aks', 'Aksesuarlar', 'aksesuarlar', [
    dugum('elk', 'Elektrik Aksesuarları', 'yok-boyle-adres', [dugum('fc', 'Frekans', 'frekans'), dugum('hiz', 'Hız', 'hiz')]),
    dugum('mek', 'Mekanik Ara', 'mek-ara', [dugum('mekt', 'Mekanik Aksesuarlar', 'mekanik')]),
  ]),
  dugum('nem', 'Modelsiz Grup', 'modelsiz'),
]

const SERILER = [
  seri('banyo', 'Vortice Ariett', 2, sonParca(aileAdresi), 'Ariett'),
  seri('banyo', 'Punto', 1, 'tabloda-olmayan-seri'),
  seri('banyo', 'Modelsiz Seri', 0),
  seri('bos', 'Modelsiz', 0),
  seri('jet', 'Vort JET-A'),
  seri('jet', 'Vort JET-R'),
  seri('fc', 'FC 101'),
  seri('hiz', 'Tek Seri'),
  seri('mekt', 'BVU-LS'),
  seri('mekt', 'Sanikit'),
]

describe('site haritası: katalog ağacı', () => {
  const gruplar = siteHaritasiGruplari(AGAC, SERILER, 'tr')

  it('grup sırası ağaç sırasıdır; modeli olmayan grup ve tür girmez', () => {
    expect(gruplar.map((g) => g.ad)).toEqual(['Konut Havalandırma Ürünleri', 'Jet Fanlar', 'Aksesuarlar'])
    expect(gruplar[0]?.turler.map((t) => t.ad)).toEqual(['Banyo Fanları'])
    expect(gruplar[0]?.href).toBe('/tr/urunler/konut-havalandirma-urunleri')
  })

  it('seri adı kısa addır; modeli olmayan seri yazılmaz; adres yalnız rota tablosunda varsa verilir', () => {
    const seriler = gruplar[0]?.turler[0]?.seriler ?? []
    expect(seriler.map((s) => s.ad)).toEqual(['Ariett', 'Punto'])
    expect(seriler[0]?.href).toBe(aileAdresi)
    expect(seriler[1]?.href).toBeUndefined()
  })

  it('kendi serileri olan kök, grup adlı tek tür kurar', () => {
    expect(gruplar[1]?.turler.map((t) => [t.ad, t.derinlik, t.seriler.map((s) => s.ad)])).toEqual([['Jet Fanlar', 0, ['Vort JET-A', 'Vort JET-R']]])
  })

  it('ara kademe girinti verir; tek çocuklu ara kademe atlanır; tek serili türde seri yazılmaz', () => {
    expect(gruplar[2]?.turler.map((t) => [t.ad, t.derinlik, t.seriler.length])).toEqual([
      ['Elektrik Aksesuarları', 0, 0],
      ['Frekans', 1, 0],
      ['Hız', 1, 0],
      ['Mekanik Aksesuarlar', 0, 2],
    ])
    expect(gruplar[2]?.turler[0]?.href).toBeUndefined()
  })

  it('İngilizce ad İngilizce kolondan; adı boş düğüm girmez', () => {
    expect(siteHaritasiGruplari([{ ...AGAC[1]!, ad_en: '' }], SERILER, 'en')).toEqual([])
    expect(siteHaritasiGruplari(AGAC, SERILER, 'en')[1]?.ad).toBe('Jet Fanlar EN')
  })
})

describe('site haritası: adres kaydı ara başlığı (URN-406 madde 8; prototip kademe "Elektrik Aksesuarları")', () => {
  // Gerçek tohum kodları: frequency-converters, speed-controllers, spare-parts-sensors adres kaydında `baslik: "Elektrik Aksesuarları"`; mekanik-aksesuar kaydında yok.
  const KONTROL = [
    dugum('frequency-converters', 'Frekans Konvertörleri', 'frekans-konvertorleri'),
    dugum('speed-controllers', 'Hız Anahtarları', 'hiz-anahtarlari'),
    dugum('spare-parts-sensors', 'Sensörler ve Koruma', 'sensorler-ve-koruma'),
    dugum('mekanik-aksesuar', 'Mekanik Aksesuarlar', 'mekanik-aksesuarlar'),
  ]
  const agac = [dugum('kontrol', 'Aksesuarlar', 'aksesuarlar', KONTROL)]
  const kontrolSeri = (kategori: string, ad: string) => seri(kategori, ad)
  const hepsi = [
    kontrolSeri('frequency-converters', 'FC 101'),
    kontrolSeri('speed-controllers', 'Hız A'),
    kontrolSeri('spare-parts-sensors', 'PTC'),
    kontrolSeri('mekanik-aksesuar', 'Kelepçe'),
  ]

  it('başlığı adres kaydından okur (kategori adından değil): bağlantısız ara başlık, üyeler bir kademe girintili, kademede olmayan tür sonda', () => {
    const [g] = siteHaritasiGruplari(agac, hepsi, 'tr')
    expect(g?.turler.map((t) => [t.ad, t.derinlik])).toEqual([
      ['Elektrik Aksesuarları', 0],
      ['Frekans Konvertörleri', 1],
      ['Hız Anahtarları', 1],
      ['Sensörler ve Koruma', 1],
      ['Mekanik Aksesuarlar', 0],
    ])
    expect(g?.turler[0]?.href).toBeUndefined()
    expect(g?.turler[0]?.seriler).toEqual([])
  })

  it('modeli olmayan tür çizilmez: kademede tek görünen tür kalırsa başlık da yazılmaz (prototip T.length === 1)', () => {
    const [g] = siteHaritasiGruplari(agac, [kontrolSeri('frequency-converters', 'FC 101'), kontrolSeri('mekanik-aksesuar', 'Kelepçe')], 'tr')
    expect(g?.turler.map((t) => [t.ad, t.derinlik])).toEqual([['Frekans Konvertörleri', 0], ['Mekanik Aksesuarlar', 0]])
    const [iki] = siteHaritasiGruplari(agac, hepsi.filter((s) => s.kategori_id !== 'spare-parts-sensors'), 'tr')
    expect(iki?.turler.map((t) => [t.ad, t.derinlik])).toEqual([['Elektrik Aksesuarları', 0], ['Frekans Konvertörleri', 1], ['Hız Anahtarları', 1], ['Mekanik Aksesuarlar', 0]])
  })

  it('kaydı olmayan kodlar ara başlık üretmez; EN ara başlık prototip kademe adından gelir (AD6); girdi değişmez', () => {
    const [sade] = siteHaritasiGruplari([dugum('g', 'Grup', 'grup', [dugum('x1', 'Bir', 'bir'), dugum('x2', 'İki', 'iki')])], [seri('x1', 'A'), seri('x2', 'B')], 'tr')
    expect(sade?.turler.map((t) => [t.ad, t.derinlik])).toEqual([['Bir', 0], ['İki', 0]])
    const once = JSON.stringify(agac)
    const [en] = siteHaritasiGruplari(agac, hepsi, 'en')
    expect(en?.turler.map((t) => t.derinlik)).toEqual([0, 1, 1, 1, 0])
    expect(en?.turler[0]?.ad).toBe('Electrical Accessories')
    expect(JSON.stringify(agac)).toBe(once)
  })
})

describe('site haritası: kaynaklar, şirket, yasal', () => {
  it('prototipin sırası, adları ve hedefleri (TR)', () => {
    const b = siteHaritasiBolumleri('tr')
    expect(b.map((x) => [x.ad, x.baglantilar.map((l) => [l.ad, l.href])])).toEqual([
      ['Kaynaklar', [
        ['Uygulama alanları', '/tr/uygulama-alanlari'],
        ['Markalar', '/tr/markalar'],
        ['Bilgi Merkezi', '/tr/bilgi-merkezi'],
        ['Hesapla', '/tr/hesapla'],
        ['Oda için fan', '/tr/hesapla/oda-icin-fan'],
        ['Hava perdesi', '/tr/hesapla/hava-perdesi'],
        ['Jet fan', '/tr/hesapla/jet-fan'],
        ['Otopark kat planı', '/tr/hesapla/otopark'],
        ['İndirme Merkezi', '/tr/belgeler'],
      ]],
      ['Şirket', [
        ['Hakkımızda', '/tr/hakkimizda'],
        ['İletişim', '/tr/iletisim'],
        ['Soru sor', '/tr/iletisim'],
        ['Sık sorulan sorular', '/tr/destek'],
      ]],
      ['Yasal', [
        ['KVKK aydınlatma metni', '/tr/yasal/kvkk'],
        ['Gizlilik politikası', '/tr/yasal/gizlilik'],
        ['Çerez politikası', '/tr/yasal/cerez'],
        ['Kullanım koşulları', '/tr/yasal/kullanim-kosullari'],
      ]],
    ])
  })

  it('İngilizce başlıklar; adresler İngilizce dil önekli', () => {
    const b = siteHaritasiBolumleri('en')
    expect(b.map((x) => x.ad)).toEqual(['Resources', 'Company', 'Legal'])
    expect(b.flatMap((x) => x.baglantilar).every((l) => l.href?.startsWith('/en/'))).toBe(true)
  })
})

describe('site haritası: seri sırası prototipin ağaç sırasıdır (URN-410, katalog.js agac -> tur(t).seri = dal.<tür>.aile)', () => {
  // DB okuma sırası (sira, kod) prototipten FARKLI: Notus ve Vort Press başta, Punto Evo ES sonda; prototipte Punto Evo ES, Punto Evo, Vario, Vort Press, Notus.
  const DB_SIRASI = ['vortice-notus', 'vortice-vort-press', 'vortice-vort-quadro', 'vortice-punto-ghost', 'vortice-vario', 'vortice-punto-evo', 'vortice-punto-evo-es', 'yeni-seri']
  const PROTOTIP = ['Punto Evo ES', 'Punto Evo', 'Punto Ghost', 'Vario', 'Vort Press', 'Vort Quadro', 'Notus', 'Yeni Seri']
  const ADLAR: Record<string, string> = {
    'vortice-notus': 'Notus', 'vortice-vort-press': 'Vort Press', 'vortice-vort-quadro': 'Vort Quadro', 'vortice-punto-ghost': 'Punto Ghost', 'vortice-vario': 'Vario',
    'vortice-punto-evo': 'Punto Evo', 'vortice-punto-evo-es': 'Punto Evo ES', 'yeni-seri': 'Yeni Seri',
  }

  it('eşit olmayan DB sırası seri bağlantılarının sırasını bozmaz; listede olmayan seri sonda', () => {
    const girdi = DB_SIRASI.map((kod) => seri('banyo', ADLAR[kod] ?? kod, 1, '', null, kod))
    const kopya = JSON.stringify(girdi)
    const gruplar = siteHaritasiGruplari(AGAC, girdi, 'tr')
    expect(gruplar[0]?.turler[0]?.seriler.map((s) => s.ad)).toEqual(PROTOTIP)
    expect(JSON.stringify(girdi)).toBe(kopya)
  })
})
