import { sozluk, type SozlukAnahtari } from '@/i18n'
import type { Dil } from '@/lib/dil'

/**
 * Ana sayfa (URN-212) metinleri: SUNUCU tarafıdır, `'use client'` dosyası bunu içe almaz (INV-YENI-SITE-SOZLUK-3). Tam sözlük
 * (~1 MB) istemciye taşınmaz (kural 4): istemci uçlarına yalnız kullandıkları anahtarlar gider (`metin.ts` `KART_ANAHTARLARI` /
 * `kartMetniDilden` ile aynı kalıp). Anahtarlar prototipteki karşılıklarıdır (AnaSayfa.dc.html satır 201, 208-212); prototipte karşılığı olan metin
 * yinelenmez, yeni anahtar açılmaz.
 */

/** "Nasıl teklif alınır" adımları, teklif kipi (prototip satır 201: `SAT ? siparis-adim-N : ...`; satış kipi bu dilimde yok). */
export const ADIM_ANAHTARLARI = [
  't.model-kartindaki-teklif-listesine-ekle-ile-ihtiy',
  't.listede-adet-ve-not-girin-proje-bilgisini-ekleyi',
  't.sitede-fiyat-gosterilmez-teklif-gonderdiginiz-li',
] as const satisfies readonly SozlukAnahtari[]

/** Sayfanın sunucuda çizdiği başlık ve bağlantı metinleri. */
export const ANASAYFA_ANAHTARLARI = {
  nasil: 't.nasil-teklif-alinir',
  markalar: 't.markalar',
  markaTumu: 'tx.markaTum',
  tumu: 'tx.e_tumu',
  agac: 'tx.e_agac',
  onceki: 't.onceki',
  sonraki: 't.sonraki',
  hedefli: 'ds.tumunu-gor-hedef',
  baslik: 'ds.kimlik-baslik',
  /** "Son baktıklarınız" şeridi (prototip satır 126: başlık, açıklama, "Temizle"; URN-262). */
  sonBaktiklariniz: 't.son-baktiklariniz',
  sonAlt: 't.bu-cihazda-saklanir-giris-yaparsaniz-listeniz-he',
  temizle: 't.temizle',
} as const satisfies Record<string, SozlukAnahtari>

/**
 * Mahal seçiminin (D3) kapak metinleri: sekme grubu adı, "Genel", çip etiketleri ve kısayol etiketi (prototip `AnaSayfa.dc.html` satır 113-116).
 * Kimlik cümlesinin alt yazısı (`kimlikAlt`) sayılarla tamamlanır: `{m}` marka, `{n}` model (prototip satır 215).
 */
export const MAHAL_ANAHTARLARI = {
  etiket: 'ds.mahal-etiket',
  genel: 'ds.mahal-genel',
  mekanlar: 'ds.mahal-mekanlar',
  sik: 'ds.mahal-sik',
  atla: 'ds.mekan-atla',
  kimlikAlt: 'ds.kimlik-alt',
  tumCozum: 'ds.mekan-tum-cozum',
} as const satisfies Record<string, SozlukAnahtari>

/**
 * Telefonda kapağın altındaki kare karolar (URN-245; prototip `ds.kisa-*`): tam ad, alt yazı (masaüstü köprü kartı) ve karodaki
 * kısa ad. "Bize ulaşın" karosu telefonda gösterilmez (prototip `mobilYok`), bu yüzden yoktur.
 */
export const KISA_YOL_ANAHTARLARI = {
  teklif: { ad: 'ds.kisa-teklif-listem', alt: 'ds.kisa-teklif-listem-alt', kisa: 'ds.kisa-teklif-listem-kisa' },
  ara: { ad: 'ds.kisa-kodla-ara', alt: 'ds.kisa-kodla-ara-alt', kisa: 'ds.kisa-kodla-ara-kisa' },
  belgeler: { ad: 'ds.kisa-belgeler', alt: 'ds.kisa-belgeler-alt', kisa: 'ds.kisa-belgeler-kisa' },
  hesapla: { ad: 'ds.kisa-hesapla', alt: 'ds.kisa-hesapla-alt', kisa: 'ds.kisa-hesapla-kisa' },
} as const satisfies Record<string, Record<'ad' | 'alt' | 'kisa', SozlukAnahtari>>

export type KisaYolKimligi = keyof typeof KISA_YOL_ANAHTARLARI

export interface KisaYolMetni {
  ad: string
  alt: string
  kisa: string
}

/**
 * `ProductCard` ve içindeki düğmelerin kullandığı anahtarlar (bileşen kaynağındaki `M('...')` çağrıları; teklif kipi: KDV
 * anahtarları fiyat kipindedir, bu dilimde çizilmez). `kol.*` özellik satırı etiketleridir (`kart-ozellikleri.ts` sütun kodları).
 */
export const URUN_KARTI_ANAHTARLARI = [
  'kol.akim',
  'kol.basinc',
  'kol.cap',
  'kol.debi',
  'kol.gerilim',
  'kol.guc',
  'kol.isitma',
  'kol.ses',
  'kol.uyumlu',
  'ds.seri-gorseli',
  'ds.karsilastirmadan-cikar',
  'ds.sepette',
  'ds.teklif-adet-et',
  'ds.teklif-listesinde',
  'ds.tost-cikarildi',
  'ds.tost-eklendi',
  'ds.tost-sepete-eklendi',
  'ds.tost-sepetten-cikarildi',
  'qr.listeye-eklendi',
  'qr.sepete-eklendi',
  't.adedi-artir',
  't.adedi-azalt',
  't.karsilastir-2',
  't.listeden-cikar',
  't.sepete-ekle',
  't.sepetten-cikar',
  't.teklif-listesine-ekle',
] as const satisfies readonly SozlukAnahtari[]

/** Bilgi Merkezi bölümünün (D4) başlığı ve "Tüm rehberler →" bağlantısı (prototip satır 208-210). */
export const REHBER_ANAHTARLARI = {
  baslik: 'ds.rehberler',
  tumu: 'tx.e_tumRehber',
} as const satisfies Record<string, SozlukAnahtari>

/** Konu kodu (`icerik_yazi.raf`) → etiket anahtarı. Listede olmayan kodda kart etiketsiz çizilir. */
export const RAF_ANAHTARLARI = {
  verimlilik: 'ds.raf-verimlilik',
  konfor: 'ds.raf-konfor',
  guvenlik: 'ds.raf-guvenlik',
} as const satisfies Record<string, SozlukAnahtari>

/** Sağa bakan ok: prototip "Tümü →" ve "Tüm markalar →" bağlantılarını `A(...) + ' →'` ile kurar (satır 209-210). */
const OK_ISARETI = ' →'

/** Mahal sekmelerinin ve kapağın istemciye düz string olarak giden metinleri. */
export interface MahalMetni {
  /** Sekme grubunun erişilebilir adı ("Mekân"). */
  etiket: string
  /** İlk sekme ("Genel"). */
  genel: string
  /** Bina seçiliyken çip satırının etiketi ("Mekânlar:"). */
  mekanlar: string
  /** Genel'de çip satırının etiketi ("Sık aranan:"). */
  sik: string
  /** Kapaktaki bölüm kısayollarının etiketi ("Bu sayfadaki bölümler:"). */
  atla: string
  /** Mahal şeritlerinin altındaki düğme ("{ad} için tüm çözümler →"); `{ad}` istemcide mahalin adıyla dolar. */
  tumCozum: string
  /** Mahal şeridi başlığındaki "Tümü →" metni. */
  tumu: string
  /** "Tümü →" bağlantı adı şablonu; `{hedef}` istemcide şeridin adıyla dolar. */
  tumuAriaSablonu: string
}

export interface AnaSayfaMetni {
  nasil: string
  adimlar: string[]
  markalar: string
  /** "Tüm markalar →" ve bağlantı adı. */
  markaTumu: { metin: string; aria: string }
  /** Şeritlerin "Tümü →" metni; bağlantı adı hedefle (`tumuAria`) tamamlanır. */
  tumu: string
  /** Son şeridin devam bağlantısı ("Tüm ürün ağacı →"). */
  agac: string
  onceki: string
  sonraki: string
  /** Kapağın başlığı (kimlik cümlesi, sayfanın tek h1'i; mahal seçilince mahalin başlığı onun yerine geçer). */
  baslik: string
  /** "Son baktıklarınız" şeridinin başlığı, açıklaması ve "Temizle" düğmesi. */
  son: { baslik: string; alt: string; temizle: string }
  mahal: MahalMetni
  /** Telefonda kapağın altındaki karoların metni. */
  kisaYollar: Record<KisaYolKimligi, KisaYolMetni>
  /** Bilgi Merkezi başlığı ve "Tüm rehberler →" bağlantısı. */
  rehber: { baslik: string; tumu: { metin: string; aria: string } }
  /** Konu kodunun görünen adı; bilinmeyen kodda ya da kodsuz yazıda `undefined`. */
  rafAdi(raf: string | null): string | undefined
  tumuAria(hedef: string): string
  /** Kapağın Genel alt yazısı; marka ya da model sayısı 0 ise (okunamayan, boş katalog) `undefined`: alt yazı çizilmez, "0 modeli" yazılmaz. */
  kimlikAlt(markaSayisi: number, modelSayisi: number, yerel: string): string | undefined
}

/** Ekran okuyucu bağlantı adı: "Tümü: Konut Havalandırma Ürünleri" (`ds.tumunu-gor-hedef`: `{etiket}: {hedef}`). */
function hedefli(sablon: string, etiket: string, hedef: string): string {
  return sablon.split('{etiket}').join(etiket).split('{hedef}').join(hedef)
}

export function anaSayfaMetni(dil: Dil): AnaSayfaMetni {
  const s = sozluk(dil)
  const markaTumu = s[ANASAYFA_ANAHTARLARI.markaTumu]
  const kisaYol = (k: KisaYolKimligi): KisaYolMetni => {
    const a = KISA_YOL_ANAHTARLARI[k]
    return { ad: s[a.ad], alt: s[a.alt], kisa: s[a.kisa] }
  }
  return {
    kisaYollar: { teklif: kisaYol('teklif'), ara: kisaYol('ara'), belgeler: kisaYol('belgeler'), hesapla: kisaYol('hesapla') },
    nasil: s[ANASAYFA_ANAHTARLARI.nasil],
    adimlar: ADIM_ANAHTARLARI.map((anahtar) => s[anahtar]),
    markalar: s[ANASAYFA_ANAHTARLARI.markalar],
    markaTumu: { metin: `${markaTumu}${OK_ISARETI}`, aria: hedefli(s[ANASAYFA_ANAHTARLARI.hedefli], markaTumu, s[ANASAYFA_ANAHTARLARI.markalar]) },
    tumu: `${s[ANASAYFA_ANAHTARLARI.tumu]}${OK_ISARETI}`,
    agac: s[ANASAYFA_ANAHTARLARI.agac],
    onceki: s[ANASAYFA_ANAHTARLARI.onceki],
    sonraki: s[ANASAYFA_ANAHTARLARI.sonraki],
    baslik: s[ANASAYFA_ANAHTARLARI.baslik],
    son: { baslik: s[ANASAYFA_ANAHTARLARI.sonBaktiklariniz], alt: s[ANASAYFA_ANAHTARLARI.sonAlt], temizle: s[ANASAYFA_ANAHTARLARI.temizle] },
    mahal: {
      etiket: s[MAHAL_ANAHTARLARI.etiket],
      genel: s[MAHAL_ANAHTARLARI.genel],
      mekanlar: s[MAHAL_ANAHTARLARI.mekanlar],
      sik: s[MAHAL_ANAHTARLARI.sik],
      atla: s[MAHAL_ANAHTARLARI.atla],
      tumCozum: s[MAHAL_ANAHTARLARI.tumCozum],
      tumu: `${s[ANASAYFA_ANAHTARLARI.tumu]}${OK_ISARETI}`,
      tumuAriaSablonu: hedefli(s[ANASAYFA_ANAHTARLARI.hedefli], s[ANASAYFA_ANAHTARLARI.tumu], '{hedef}'),
    },
    rehber: {
      baslik: s[REHBER_ANAHTARLARI.baslik],
      tumu: {
        metin: s[REHBER_ANAHTARLARI.tumu],
        aria: hedefli(s[ANASAYFA_ANAHTARLARI.hedefli], s[REHBER_ANAHTARLARI.tumu].split(OK_ISARETI).join(''), s[REHBER_ANAHTARLARI.baslik]),
      },
    },
    rafAdi: (raf) => {
      const anahtar = Object.entries(RAF_ANAHTARLARI).find(([kod]) => kod === raf)?.[1]
      return anahtar === undefined ? undefined : s[anahtar]
    },
    tumuAria: (hedef) => hedefli(s[ANASAYFA_ANAHTARLARI.hedefli], s[ANASAYFA_ANAHTARLARI.tumu], hedef),
    kimlikAlt: (markaSayisi, modelSayisi, yerel) =>
      markaSayisi > 0 && modelSayisi > 0
        ? s[MAHAL_ANAHTARLARI.kimlikAlt].split('{m}').join(String(markaSayisi)).split('{n}').join(modelSayisi.toLocaleString(yerel))
        : undefined,
  }
}

/** Ürün kartının metin parçası: yalnız `URUN_KARTI_ANAHTARLARI`. Anahtar sözlükte yoksa derleme kırmızıdır. */
export function urunKartiMetniDilden(dil: Dil): Record<string, string> {
  const kaynak = sozluk(dil)
  return Object.fromEntries(URUN_KARTI_ANAHTARLARI.map((anahtar) => [anahtar, kaynak[anahtar]]))
}
