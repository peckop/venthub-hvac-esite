import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { ACIK_ARACLAR } from '@/lib/hesaplayici/araclar'
import { BASLIK_ANAHTARLARI } from '@/lib/katalog/sayfa/metin'
import { rotaAdresi } from '@/lib/rota'
import { DESTEK_SAYFALARI, YASAL_SAYFALARI, yasalIcerigi, type YasalSayfa } from '@/lib/yasal/metin'

import { dilDegeri, durumBul, sekmeBasligi } from './baslik'
import type { SeoSayfasi, SeoTuru } from './tipler'

/**
 * Sabit sayfalar ve bölüm kökleri (SS-8: ana sayfa, ürünler/markalar/uygulama alanları/Bilgi Merkezi kökleri, belgeler, hesapla, destek, iletişim, hakkımızda,
 * site haritası, yasal ve destek metinleri): sitenin site haritasına giren, dizine açık sayfaları (`lib/harita/girdiler.ts` `SABIT_SAYFALAR` + kökler + ana sayfa).
 * Başlık ve açıklama kaynakları vitrin sayfalarının `generateMetadata` işlevleriyle AYNI sözlük anahtarlarıdır; her satırın hangi sayfa dosyasına bağlandığı `kaynak`
 * alanında ve `sabit.test.ts` kaynak bekçisi o dosyanın gerçekten bu anahtarı okuduğunu ölçer (sayfa başlığı değişirse bu liste sessizce bayatlamaz).
 * Adresler rota modülünden gelir; elle dil öneki ya da bölüm adı yazılmaz (kural 7), tek istisna ana sayfadır (`/<dil>`: rota tablosunda kaydı yoktur, sayfanın kendisi de aynı biçimi yazar).
 */

interface SabitTanim {
  /** Kararlı kimlik parçası (`sb:<kimlik>`, rehber kökü `r:kok`). */
  kimlik: string
  tur: Extract<SeoTuru, 'sabit' | 'rehber'>
  adres: (dil: Dil) => string | null
  baslik: (dil: Dil) => string
  /** Sayfa açıklama üretmiyorsa yoktur. */
  aciklama?: (dil: Dil) => string
  /** Üst veriyi üreten vitrin dosyası (köke göre) ve onda geçmesi gereken parça: kaynak bekçisi okur. */
  kaynak: { dosya: string; parca: string }
}

/** Araç sayfası başlığı: `ha.arac-ust-baslik` içindeki {ad} yerine araç adı (`hesaplaAracMetinleri` ile aynı kural). */
const aracBasligi = (dil: Dil, adAnahtari: string): string => {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  return (s['ha.arac-ust-baslik'] ?? '').split('{ad}').join(s[adAnahtari] ?? '')
}
const anahtarla = (anahtar: SozlukAnahtari) => (dil: Dil): string => sozluk(dil)[anahtar]
const sabitAdres = (kimlik: string) => (dil: Dil): string | null => rotaAdresi('sabit', kimlik, dil)
const kokAdres = (kimlik: string) => (dil: Dil): string | null => rotaAdresi('kok', kimlik, dil)

const KOK_SAYFASI = 'app/[lang]/(vitrin)/[bolum]/page.tsx'
const YASAL_ORTAK = 'app/[lang]/(vitrin)/yasal/_bilesen/yasal.tsx'

const YASAL_KIMLIKLERI: readonly YasalSayfa[] = [...YASAL_SAYFALARI, ...DESTEK_SAYFALARI]

export const SABIT_TANIMLAR: readonly SabitTanim[] = [
  {
    kimlik: 'anasayfa',
    tur: 'sabit',
    adres: (dil) => `/${dil}`,
    baslik: anahtarla('ds.kimlik-baslik'),
    kaynak: { dosya: 'app/[lang]/(vitrin)/page.tsx', parca: 'anaSayfaMetni(lang).baslik' },
  },
  {
    kimlik: 'urunler',
    tur: 'sabit',
    adres: kokAdres('urunler'),
    baslik: anahtarla(BASLIK_ANAHTARLARI.urunler),
    kaynak: { dosya: KOK_SAYFASI, parca: 'BASLIK_ANAHTARLARI.urunler' },
  },
  {
    kimlik: 'markalar',
    tur: 'sabit',
    adres: kokAdres('markalar'),
    baslik: anahtarla('tx.markalarB'),
    aciklama: anahtarla('tx.markalarA'),
    kaynak: { dosya: KOK_SAYFASI, parca: "title: s['tx.markalarB'], description: s['tx.markalarA']" },
  },
  {
    kimlik: 'uygulama-alanlari',
    tur: 'sabit',
    adres: kokAdres('uygulama-alanlari'),
    baslik: anahtarla('ds.uygulama-alanlari'),
    aciklama: anahtarla('ds.ua-liste-alt'),
    kaynak: { dosya: KOK_SAYFASI, parca: "title: s['ds.uygulama-alanlari'], description: s['ds.ua-liste-alt']" },
  },
  {
    kimlik: 'belgeler',
    tur: 'sabit',
    adres: sabitAdres('belgeler'),
    baslik: anahtarla('ds.belgeler'),
    kaynak: { dosya: KOK_SAYFASI, parca: "sabitUstVerisi('belgeler', lang, sozluk(lang)['ds.belgeler'])" },
  },
  {
    kimlik: 'hesapla',
    tur: 'sabit',
    adres: sabitAdres('hesapla'),
    baslik: anahtarla('t.hesapla'),
    aciklama: anahtarla('ha.giris-ust-veri'),
    kaynak: { dosya: KOK_SAYFASI, parca: "sabitUstVerisi('hesapla', lang, sozluk(lang)['t.hesapla'], sozluk(lang)['ha.giris-ust-veri'])" },
  },
  // TSR-331 (HS3-28): açık Hesapla araçları, her biri kendi adresinde; başlık ve açıklama `hesaplaAracMetinleri` ile aynı anahtarlardan.
  ...ACIK_ARACLAR.map((arac): SabitTanim => ({
    kimlik: arac.adresKimligi,
    tur: 'sabit',
    adres: sabitAdres(arac.adresKimligi),
    baslik: arac.kimlik === 'otopark' ? anahtarla('ha.ot-baslik') : (dil) => aracBasligi(dil, arac.ad),
    aciklama: anahtarla('ds.hesapla-alt'),
    kaynak: { dosya: 'app/[lang]/(vitrin)/hesapla/[arac]/page.tsx', parca: 'hesaplaAracMetinleri(lang, arac)' },
  })),
  {
    kimlik: 'destek',
    tur: 'sabit',
    adres: sabitAdres('destek'),
    baslik: anahtarla('ds.destek-baslik'),
    kaynak: { dosya: KOK_SAYFASI, parca: "sabitUstVerisi('destek', lang, sozluk(lang)['ds.destek-baslik'])" },
  },
  {
    kimlik: 'iletisim',
    tur: 'sabit',
    adres: sabitAdres('iletisim'),
    baslik: anahtarla('tx.e_iletisim'),
    kaynak: { dosya: KOK_SAYFASI, parca: "sabitUstVerisi('iletisim', lang, sozluk(lang)['tx.e_iletisim'])" },
  },
  {
    kimlik: 'hakkimizda',
    tur: 'sabit',
    adres: sabitAdres('hakkimizda'),
    baslik: anahtarla('tx.hakB'),
    kaynak: { dosya: KOK_SAYFASI, parca: "sabitUstVerisi('hakkimizda', lang, sozluk(lang)['tx.hakB'])" },
  },
  {
    kimlik: 'site-haritasi',
    tur: 'sabit',
    adres: sabitAdres('site-haritasi'),
    baslik: anahtarla('f.harita'),
    kaynak: { dosya: KOK_SAYFASI, parca: "sabitUstVerisi('site-haritasi', lang, sozluk(lang)['f.harita'])" },
  },
  ...YASAL_KIMLIKLERI.map(
    (sayfa): SabitTanim => ({
      kimlik: `yasal-${sayfa}`,
      tur: 'sabit',
      adres: sabitAdres(`yasal-${sayfa}`),
      baslik: (dil) => yasalIcerigi(sayfa, dil).baslik,
      kaynak: { dosya: YASAL_ORTAK, parca: 'title: yasalIcerigi(sayfa, lang).baslik' },
    }),
  ),
  {
    kimlik: 'kok',
    tur: 'rehber',
    adres: kokAdres('bilgi-merkezi'),
    baslik: anahtarla('ds.rehberler'),
    aciklama: anahtarla('ds.bm-liste-alt'),
    kaynak: { dosya: 'app/[lang]/(vitrin)/[bolum]/_bilesen/bilgi-merkezi.tsx', parca: "title: s['ds.rehberler'], description: s['ds.bm-liste-alt']" },
  },
]

/** Sabit sayfaların satırları. `marka`: her dilin sekme başlığı eki (`ds.genel-kapak-ust`). Sayfası o dilde olmayan kayıt o dilde boş kalır. */
export function sabitSayfalar(): SeoSayfasi[] {
  return SABIT_TANIMLAR.map((t) => {
    const adres = dilDegeri((dil) => t.adres(dil))
    const var_ = (dil: Dil): boolean => adres[dil] !== null
    const ad = dilDegeri((dil) => (var_(dil) ? t.baslik(dil) : null))
    const baslik = dilDegeri((dil) => (var_(dil) ? sekmeBasligi(t.baslik(dil), sozluk(dil)['ds.genel-kapak-ust']) : null))
    const aciklama = dilDegeri((dil) => (var_(dil) && t.aciklama !== undefined ? t.aciklama(dil) : null))
    return { id: `${t.tur === 'rehber' ? 'r' : 'sb'}:${t.kimlik}`, tur: t.tur, ad, adres, baslik, aciklama, durum: durumBul(baslik, aciklama) }
  })
}
