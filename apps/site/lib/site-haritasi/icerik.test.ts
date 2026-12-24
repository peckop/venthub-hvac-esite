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
const seri = (kategori: string, ad: string, model = 1, slug = '', kisa: string | null = null): SiteHaritasiSerisi => ({
  id: `s${++sira}`,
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

describe('site haritası: kaynaklar, şirket, yasal', () => {
  it('prototipin sırası, adları ve hedefleri (TR)', () => {
    const b = siteHaritasiBolumleri('tr')
    expect(b.map((x) => [x.ad, x.baglantilar.map((l) => [l.ad, l.href])])).toEqual([
      ['Kaynaklar', [
        ['Uygulama alanları', '/tr/uygulama-alanlari'],
        ['Markalar', '/tr/markalar'],
        ['Bilgi Merkezi', '/tr/bilgi-merkezi'],
        ['Hesapla', '/tr/hesapla'],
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
