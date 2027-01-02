import type { Dil } from '@/lib/dil'
import { ROTA_TABLOSU, adresCoz, kayitAdresi, type RotaKaydi } from '@/lib/rota'
import { sayfaBolumu } from './bolum'
import { kasaBolumCapasi, kasaUstSerisi } from './kasa-iliskisi'
import { sayfaTuruMu, type SayfaTuru } from './tur'

/** Adı olan her katalog satırı (kategori, seri, model); `KatalogKategori`, `KatalogAile` ve `KatalogModel` bunu karşılar. */
export interface AdliSatir {
  readonly ad_tr: string
  readonly ad_en: string | null
}

/**
 * Uygulama alanı sayfası satırı (bina türü ya da mekân; URN-233): `uygulama_mahal` kaydı. Rota tablosundaki `uygulama` kaydının kimliği mahal koddur
 * (`banyo-tuvalet`, `konut`); eşleme KOD iledir. Eski eşleme `uygulama_alani.adres_*` kolonuyla yapılıyordu, o kolon eski öneri adreslerini (`/tr/uygulama-alani/...`)
 * taşıyabilir ve sayfa kümesiyle (15 mahal) örtüşmez (UA-143). Adres yine yalnız rota tablosundan gelir.
 */
export interface UygulamaSatiri extends AdliSatir {
  readonly kod: string
}

/**
 * Üst aile satırı (URN-190): adı TEK kolondur (`katalog_ust_aile.ad`, hat adı: Lineo, Punto). Dile göre çevrilen `ad_tr` /
 * `ad_en` kolonu yoktur; hat adı iki dilde de aynıdır (başka dilden ödünç alma değil, tek kaynak). Boşsa sayfa yoktur.
 */
export interface UstAileSatiri {
  readonly ad: string
}

/**
 * Marka satırı (URN-202): adı TEK kolondur (`katalog_marka.ad`, marka adı; dile göre çevrilen ad yoktur). Boşsa sayfa yoktur.
 */
export interface MarkaSatiri {
  readonly ad: string
}

/**
 * Sayfanın DB'den okuduğu altı yükleyici (URN-188 D3, `React.cache` sarmalı). Çözüm mantığı bunlara DI ile bağlanır:
 * saf ve sahtelenebilir kalır; gerçek bağlama `yukleyiciler.ts`'te. Hepsi hatayı aynen yükseltir (yutulmaz).
 */
export interface SayfaYukleyicileri {
  kategori(slug: string, dil: Dil): Promise<AdliSatir | null>
  aile(slug: string, dil: Dil): Promise<AdliSatir | null>
  ustAile(slug: string, dil: Dil): Promise<UstAileSatiri | null>
  /** Modelde `slug` değil adresin TAM son parçası (`<slug>-p-<sku>`) verilir; ayırmayı yükleyici yapar. */
  model(parca: string, dil: Dil): Promise<AdliSatir | null>
  uygulamalar(): Promise<readonly UygulamaSatiri[]>
  /** Marka adres parçası (slug; markada dil ayrımı yok). */
  marka(slug: string): Promise<MarkaSatiri | null>
}

export type SayfaCozumu =
  /** 404: bölüm bu dilde geçersiz, adres tabloda yok, tür bu rotanın dışında ya da kayıt DB'de yok / o dilin adı boş. */
  | { durum: 'yok' }
  /** Ayrı sayfa çizilmeyen kayıt (sığınak mekânı): bağlı kaydın bu dildeki adresine kalıcı yönlenir. */
  | { durum: 'yonlen'; adres: string }
  | {
      durum: 'var'
      tur: SayfaTuru
      dil: Dil
      /** Kaydın bu dildeki adı (kırpılmış, dolu). */
      ad: string
      /** Bu dildeki kanonik adres (`kayitAdresi`); canonical bundan verilir. */
      adres: string
      /** Her dilin adresi (`kayitAdresi`); o dilde sayfa yoksa `null`. hreflang alternates bundan verilir. */
      adresler: Readonly<Record<Dil, string | null>>
    }

const kayitAnahtari = (tur: string, kimlik: string): string => `${tur}\u0000${kimlik}`

/** (tür, kimlik) -> kayıt. Tablo yüklenirken bir kez kurulur; sayfa istek başına tabloyu taramaz. */
const KAYIT_DIZINI: ReadonlyMap<string, RotaKaydi> = new Map(ROTA_TABLOSU.map((k) => [kayitAnahtari(k.tur, k.kimlik), k]))

/**
 * (dil, bölüm, ad) -> `adresCoz` girdisi. K3 şemasının (`/<dil>/<bölüm>/<ad>`) BİRLEŞTİRME yönü `lib/rota/kural.ts`'te yoktur
 * (yalnız ayrıştırma `adresParcala` ve kayıttan üretim `adresUret` var); bu işlev tek yerdir ve yalnız ARAMA ANAHTARI kurar:
 * sonuç, rota modülünün ürettiği kanonik adresle TAM eşit değilse sayfa 404'tür (`sayfaCoz`). `lib/rota` birleştirme
 * yönünü de sunarsa (`adresBirlestir` gibi) bu işlev ona devredilir ve kaynak bekçisindeki "tek birleştirme" satırı kalkar.
 */
export function sayfaYolu(dil: Dil, bolum: string, slug: string): string {
  return `/${dil}/${bolum}/${slug}`
}

/** Dilin adı: o dilin kolonu, kırpılmış. Boş (null, '', yalnız boşluk) ise `null`; başka dilin adı ÖDÜNÇ ALINMAZ (kural 7). */
function dilAdi(satir: AdliSatir, dil: Dil): string | null {
  const ham = dil === 'tr' ? satir.ad_tr : satir.ad_en
  const ad = ham?.trim() ?? ''
  return ad === '' ? null : ad
}

/** Türe göre ilgili yükleyici ve satır seçimi. Adres, çözülen kaydın bu dildeki kanonik adresidir. */
async function satiriYukle(tur: SayfaTuru, dil: Dil, slug: string, kimlik: string, yukleyiciler: SayfaYukleyicileri): Promise<AdliSatir | null> {
  switch (tur) {
    case 'kategori':
      return yukleyiciler.kategori(slug, dil)
    case 'aile':
      return yukleyiciler.aile(slug, dil)
    case 'aileSayfa': {
      // Hat adı dil bağımsızdır: iki dilin adı da aynı kolondur. Boşluk ve boş ad `dilAdi`de elenir (404).
      const ustAile = await yukleyiciler.ustAile(slug, dil)
      return ustAile === null ? null : { ad_tr: ustAile.ad, ad_en: ustAile.ad }
    }
    case 'urun':
      return yukleyiciler.model(slug, dil)
    case 'marka': {
      // Marka adı dil bağımsızdır (tek kolon): iki dilin adı aynıdır. Boşluk ve boş ad `dilAdi`de elenir (404).
      const marka = await yukleyiciler.marka(slug)
      return marka === null ? null : { ad_tr: marka.ad, ad_en: marka.ad }
    }
    case 'uygulama': {
      const alanlar = await yukleyiciler.uygulamalar()
      return alanlar.find((alan) => alan.kod === kimlik) ?? null
    }
  }
}

/**
 * `[bolum]/[slug]` adresini sayfa kararına çevirir (URN-189 D0). Sıra: bölüm dile uyuyor mu, adres tabloda mı (`adresCoz`),
 * çözülen adres istenenle TAM aynı mı, tür bu rotanın türlerinden mi; sonra ayrı sayfa çizilmeyen kayıt yönlenir; son olarak
 * ad DB'den okunur. Önceki adımlarda elenen adres için DB'ye HİÇ gidilmez (rastgele adres sorgu üretmez).
 *
 * Tam eşitlik şartı: `adresCoz` sorgu (`?`) ve parça (`#`) kısmını yok sayar; `fanlar%3Fx` gibi bir slug `fanlar` olarak
 * çözülüp başka bir adreste aynı sayfayı verirdi. Kanonik adresten farklı her yol 404'tür.
 */
export async function sayfaCoz(dil: Dil, bolum: string, slug: string, yukleyiciler: SayfaYukleyicileri): Promise<SayfaCozumu> {
  if (sayfaBolumu(dil, bolum) === null) return { durum: 'yok' }
  const yol = sayfaYolu(dil, bolum, slug)
  const hedef = adresCoz(yol)
  if (hedef === null || hedef.dil !== dil || !sayfaTuruMu(hedef.tur)) return { durum: 'yok' }
  const kayit = KAYIT_DIZINI.get(kayitAnahtari(hedef.tur, hedef.kimlik))
  if (kayit === undefined || kayitAdresi(kayit, dil) !== yol) return { durum: 'yok' }

  if (kayit.yonlenir !== undefined) {
    const baglanan = KAYIT_DIZINI.get(kayitAnahtari(kayit.yonlenir.tur, kayit.yonlenir.kimlik))
    const adres = baglanan === undefined ? null : kayitAdresi(baglanan, dil)
    return adres === null ? { durum: 'yok' } : { durum: 'yonlen', adres }
  }

  // Kasa serisi (SR-101, prototip `kart:false` + `ustSeri`): ayrı sayfası yok, adres üst serinin kasalar bölümüne kalıcı yönlenir (DB'ye gidilmez).
  if (hedef.tur === 'aile') {
    const ust = kasaUstSerisi(hedef.kimlik)
    if (ust !== null) {
      const ustKayit = KAYIT_DIZINI.get(kayitAnahtari('aile', ust.ustKod))
      const ustAdres = ustKayit === undefined ? null : kayitAdresi(ustKayit, dil)
      return ustAdres === null ? { durum: 'yok' } : { durum: 'yonlen', adres: `${ustAdres}#${kasaBolumCapasi(ust.bolumId)}` }
    }
  }

  const satir = await satiriYukle(hedef.tur, dil, slug, hedef.kimlik, yukleyiciler)
  if (satir === null) return { durum: 'yok' }
  const ad = dilAdi(satir, dil)
  if (ad === null) return { durum: 'yok' }
  const adresler: Record<Dil, string | null> = { tr: kayitAdresi(kayit, 'tr'), en: kayitAdresi(kayit, 'en') }
  return { durum: 'var', tur: hedef.tur, dil, ad, adres: yol, adresler }
}
