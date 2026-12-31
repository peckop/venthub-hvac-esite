import { DILLER, type Dil } from '@/lib/dil'
import { ACIK_ARACLAR } from '@/lib/hesaplayici/araclar'
import { ROTA_TABLOSU, adresParcala, kayitAdresi, type RotaKaydi } from '@/lib/rota'
import { yaziAdresi } from '@/lib/yazi/adres'
import type { YayinKumeleri } from './kumeler'

/**
 * Site haritası girdileri (kart ALT-385): rota tablosu × yayın kümeleri. SAF işlevdir (veritabanı, ağ, ortam okumaz); okuma `kumeler.ts`te, önbellek ve
 * son iyi harita `onbellek.ts`te, XML `xml.ts`tedir.
 *
 * KURAL (hangi adres haritaya girer): yalnız dizine AÇIK ve sayfası ÇİZİLEN, 200 veren, kendi kendine kanonik sayfa.
 *  1. Katalog sayfaları (kategori, seri, üst aile, model, marka, uygulama alanı): tablodaki adres ve sayfanın okuduğu satır yayında olmalı (kümelerle
 *     kesişim). Yönlenen kayıt (`yonlenir`, ayrı sayfa çizmez) girmez.
 *  2. Kök sayfalar (`kok`): ürünler, markalar, uygulama alanları, bilgi merkezi.
 *  3. Sabit sayfalar: YALNIZ `SABIT_SAYFALAR` listesindekiler (sayfası bugün çizilenler). Tohumda `noindex` ya da `sitemap: false` olan sabit (teklif, sepet,
 *     ödeme, karşılaştır, hesap, arama, auth) listede bulunamaz; bu iki koşul `girdiler.test.ts`te her liste girdisi için ölçülür.
 *  4. Rehber yazısı: tablodaki `rehber` kaydından DEĞİL, yayındaki yazı kümesinden (`k.yazi`) eklenir; sayfa yalnız TR'de açılır (EN yazı rotası yok),
 *     girdi tek dillidir.
 *  5. Ana sayfa (`/tr`, `/en`) tabloda kaydı olmayan kök adrestir; elle eklenir.
 *
 * Dil başına karar: bir adres yalnız o dilin sayfası yayındaysa o dilin girdisine yazılır; `alternates` yalnız GİRMİŞ dillerin adreslerini taşır
 * (hreflang karşılıklı olur: B'yi gösteren A'yı da gösterir; haritada olmayan sayfaya hreflang verilmez). Tek dilli girdi alternates taşımaz.
 */

/** Sayfası bugün çizilen ve dizine açık sabit kayıtlar. Yeni sayfa yazılınca buraya eklenir; test tablo ve tohum bayraklarıyla çelişkiyi yakalar. */
export const SABIT_SAYFALAR: readonly string[] = [
  'belgeler',
  'hesapla',
  'destek',
  'iletisim',
  'hakkimizda',
  'site-haritasi',
  'yasal-kvkk',
  'yasal-gizlilik',
  'yasal-cerez',
  'yasal-kullanim',
  'yasal-garanti',
  'yasal-iade',
  'yasal-teslimat',
]

/**
 * Açık Hesapla araçlarının sabit kayıtları (TSR-331, HS3-16): kimlikler araç kaydından okunur (`lib/hesaplayici/araclar.ts`); kapalı araç (`acik:false`) buraya girmez,
 * yani adresi haritaya çıkmaz. Kayıtlar tohumda değil site ekindedir (`lib/rota/site-eki.ts`), bu yüzden `SABIT_SAYFALAR` ile (tohum bayrağı kapısı) ayrı tutulur.
 */
export const HESAPLA_ARAC_SAYFALARI: readonly string[] = ACIK_ARACLAR.map((a) => a.adresKimligi)

export interface HaritaGirdisi {
  /** İlk (kanonik) adres: tam URL. */
  readonly url: string
  /** Dil → tam URL; yalnız haritaya girmiş diller. En az bir dil. */
  readonly diller: Readonly<Partial<Record<Dil, string>>>
}

type Kume = readonly string[]

function uyeMi(kume: Kume | undefined, deger: string): boolean {
  return kume !== undefined && kume.includes(deger)
}

/** Kayıt bu dilde haritaya girebilir mi (kümeyle kesişim); adres ayrıca boş olmamalıdır. */
function dilGirer(kayit: RotaKaydi, dil: Dil, adres: string, k: YayinKumeleri): boolean {
  switch (kayit.tur) {
    case 'kok':
      return true
    case 'sabit':
      return (SABIT_SAYFALAR.includes(kayit.kimlik) || HESAPLA_ARAC_SAYFALARI.includes(kayit.kimlik)) && !adres.includes('{')
    case 'kategori':
    case 'aile':
    case 'aileSayfa':
    case 'urun': {
      const parca = adresParcala(adres)
      return parca !== null && uyeMi(k[kayit.tur][dil], parca.ad)
    }
    case 'marka': {
      const parca = adresParcala(adres)
      return parca !== null && uyeMi(k.marka, parca.ad)
    }
    case 'uygulama':
      return uyeMi(k.uygulama, kayit.kimlik)
    case 'rehber':
      return false
  }
}

function girdi(kok: string, adresler: Partial<Record<Dil, string>>): HaritaGirdisi | null {
  const diller: Partial<Record<Dil, string>> = {}
  for (const dil of DILLER) {
    const adres = adresler[dil]
    if (adres !== undefined) diller[dil] = `${kok}${adres === '/' ? '' : adres}`
  }
  const ilk = DILLER.map((d) => diller[d]).find((u): u is string => u !== undefined)
  return ilk === undefined ? null : { url: ilk, diller }
}

/**
 * Haritanın tüm girdileri, sıralı (kararlı çıktı: aynı kümeden bayt bayt aynı harita). `kok` sitenin tam adres kökü (`siteKoku()`, sonda eğik çizgi yok).
 * Sıra: ana sayfa, ardından tür ve kimliğe göre.
 */
export function haritaGirdileri(k: YayinKumeleri, kok: string, tablo: readonly RotaKaydi[] = ROTA_TABLOSU): HaritaGirdisi[] {
  const cikti: HaritaGirdisi[] = []
  const ana = girdi(kok, { tr: '/tr', en: '/en' })
  if (ana !== null) cikti.push(ana)

  for (const kayit of tablo) {
    if (kayit.yonlenir !== undefined) continue
    const adresler: Partial<Record<Dil, string>> = {}
    for (const dil of DILLER) {
      const adres = kayitAdresi(kayit, dil)
      if (adres !== null && dilGirer(kayit, dil, adres, k)) adresler[dil] = adres
    }
    const g = girdi(kok, adresler)
    if (g !== null) cikti.push(g)
  }
  const gorulen = new Set<string>()
  for (const y of k.yazi) {
    const adres = yaziAdresi(y.kod, y.slugTr, 'tr')
    if (adres === null || gorulen.has(adres)) continue
    gorulen.add(adres)
    const g = girdi(kok, { tr: adres })
    if (g !== null) cikti.push(g)
  }
  return [...cikti.slice(0, 1), ...cikti.slice(1).sort((a, b) => (a.url < b.url ? -1 : a.url > b.url ? 1 : 0))]
}
