import { DILLER, type Dil } from '@/lib/dil'
import { ROTA_TABLOSU, adresCoz, kayitAdresi, type RotaKaydi } from '@/lib/rota'
import { sayfaBolumu } from './bolum'
import { sayfaYolu } from './cozum'
import { sayfaTuruMu, type SayfaTuru } from './tur'

/**
 * `[bolum]/[slug]` adresinin rota tablosundaki kaydı (`sayfaCoz`un veritabanından ÖNCEKİ adımları; ALT-375). Saf ve veritabanısız:
 * proxy bunu bilinmeyen adresi sayfa çizilmeden 404'e çevirmek için kullanır (aksi halde bilinmeyen adresin 404 yanıtı ISR önbelleğine
 * adres başına kalıcı kayıt olarak girer). Kayıt yoksa sayfa DB'ye bakmadan da 404'tür, yani proxy kararı sayfa kararıyla aynıdır.
 */
const KAYIT_DIZINI: ReadonlyMap<string, RotaKaydi> = new Map(ROTA_TABLOSU.map((k) => [`${k.tur}\u0000${k.kimlik}`, k]))

export interface TabloKaydi {
  readonly tur: SayfaTuru
  readonly kimlik: string
  readonly kayit: RotaKaydi
}

/** Bölüm bu dilde geçerli, adres tabloda, çözülen adres istenenle TAM aynı ve tür bu rotanın türlerinden ise kayıt; değilse `null`. */
export function tabloKaydi(dil: Dil, bolum: string, slug: string): TabloKaydi | null {
  if (sayfaBolumu(dil, bolum) === null) return null
  const yol = sayfaYolu(dil, bolum, slug)
  const hedef = adresCoz(yol)
  if (hedef === null || hedef.dil !== dil || !sayfaTuruMu(hedef.tur)) return null
  const kayit = KAYIT_DIZINI.get(`${hedef.tur}\u0000${hedef.kimlik}`)
  if (kayit === undefined || kayitAdresi(kayit, dil) !== yol) return null
  return { tur: hedef.tur, kimlik: hedef.kimlik, kayit }
}

/**
 * Dil önekinden sonraki İLK parça (`/tr/<ad>`) bu dilde bilinen bir adresin parçası mı? Bilinen: rota tablosundaki herhangi bir kaydın (şablonlu ve alt yollu
 * dahil) ilk parçası ve klasörü tabloda olmayan `panel` (ERP kabuğu). Bilinmeyen ilk parça (`/tr/rastgele`) sayfa çizilmeden 404'tür; aksi halde her
 * rastgele ad ISR önbelleğine kalıcı 404 kaydı bırakırdı (ALT-375). Tek kaynak tablodur; yeni kök klasör eklenirse `kok-parcasi.test.ts` kırmızı verir.
 */
const KLASORU_TABLODA_OLMAYAN_KOKLER: ReadonlySet<string> = new Set(['panel', ...(process.env.NODE_ENV === 'production' ? [] : ['panel-olcum', 'hesap-olcum'])])

const BILINEN_KOKLER: ReadonlyMap<Dil, ReadonlySet<string>> = new Map(
  DILLER.map((dil) => [
    dil,
    new Set([
      ...KLASORU_TABLODA_OLMAYAN_KOKLER,
      ...ROTA_TABLOSU.flatMap((k) => {
        const adres = k.adres[dil]
        const parca = adres === '' ? undefined : adres.split('/')[2]
        return parca === undefined || parca === '' ? [] : [parca]
      }),
    ]),
  ]),
)

export function kokParcasiBilinirMi(dil: Dil, ad: string): boolean {
  return BILINEN_KOKLER.get(dil)?.has(ad) === true
}

/**
 * Alt adı (`/<dil>/<kök>/<ad>`) rota tablosundan SAYILAMAYAN kökler: parametreli ya da kabuk sayfa taşıyanlar (`teklif/[no]`,
 * ERP `panel` ve yerel `panel-olcum`) ile `bilgi-merkezi` (yazılar veritabanındaki `slug_tr` ile çözülür ve derlemeyi beklemeden yayımlanır: tabloda olmayan
 * yeni yazı 404 olmamalı, `lib/yazi/adres.ts`; kalan kayıt riski ALT-467 kartında). Bunların altındaki adrese proxy karar vermez. Başka her kökte (yasal, auth, sepet,
 * odeme, hesap, arama...) alt ad YALNIZ tablodaki kayıtlardan gelir; `alt-ad-kok-eslik.test.ts` klasörlerle tabloyu birebir ölçer.
 */
export const ALT_ADI_ACIK_KOKLER: ReadonlySet<string> = new Set(['teklif', 'panel', 'panel-olcum', 'hesap-olcum', 'bilgi-merkezi'])

const ALT_ADLAR: ReadonlyMap<Dil, ReadonlyMap<string, ReadonlySet<string>>> = new Map(
  DILLER.map((dil) => {
    const kokler = new Map<string, Set<string>>()
    for (const k of ROTA_TABLOSU) {
      const adres = k.adres[dil]
      if (adres === '') continue
      const parca = adres.split('/')
      if (parca.length !== 4) continue
      const [, , kok = '', ad = ''] = parca
      let kume = kokler.get(kok)
      if (kume === undefined) kokler.set(kok, (kume = new Set()))
      kume.add(ad)
    }
    return [dil, kokler] as const
  }),
)

/**
 * Açık kökler DİLE göre: `ALT_ADI_ACIK_KOKLER` Türkçe klasör adlarıdır; İngilizce dış adı (`quote`, `request-quote`) aynı kaydın o dildeki adresinden
 * türetilir (tek kaynak tablo). Tabloda kaydı olmayan açık kök (`panel`, `panel-olcum`) her dilde aynı adla açıktır.
 */
const ACIK_KOKLER_DILE_GORE: ReadonlyMap<Dil, ReadonlySet<string>> = new Map(
  DILLER.map((dil) => {
    const acik = new Set<string>(ALT_ADI_ACIK_KOKLER)
    for (const k of ROTA_TABLOSU) {
      const tr = k.adres.tr.split('/')[2]
      const bu = k.adres[dil].split('/')[2]
      // Yazı yalnız TR'dir (`lib/yazi/statik.ts`): EN `knowledge-hub` altında yazı sayfası yok, alt ad tablodan gelir (kapalı kalır).
      if (tr !== undefined && bu !== undefined && bu !== '' && ALT_ADI_ACIK_KOKLER.has(tr) && !(tr === 'bilgi-merkezi' && dil !== 'tr')) acik.add(bu)
    }
    return [dil, acik] as const
  }),
)

/** Bilinen kökün altındaki `ad`, tabloda var mı (alt adı açık kökler her zaman `true`)? Proxy bilinmeyen alt adı sayfa çizilmeden 404'e çevirir (kayıt oluşmaz, ALT-467). */
export function altAdiBilinirMi(dil: Dil, kok: string, ad: string): boolean {
  if (ACIK_KOKLER_DILE_GORE.get(dil)?.has(kok) === true) return true
  return ALT_ADLAR.get(dil)?.get(kok)?.has(ad) === true
}
