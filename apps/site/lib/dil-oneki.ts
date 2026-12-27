import { type Dil, VARSAYILAN_DIL, dilMi, mobilVaryantParcasiMi } from './dil'
import { sayfaBolumu } from './katalog/sayfa/bolum'
import { altAdiBilinirMi, kokParcasiBilinirMi, tabloKaydi } from './katalog/sayfa/tablo-kaydi'
import { icYazimKarari } from './rota/ic-yazim'
import { modelAdresiSkudan } from './rota/sku-adresi'
import { adresKalktiMi, yonlendirmeHedefi } from './yonlendirme'

/**
 * Dil öneki kararı (ALT-261 Dalga 0 parça C). Saf işlev: istek, çerez ya da ağ görmez; `proxy.ts` yanıtı bundan kurar.
 *
 * Kurallar docs/standards/adres-semasi-standard.md'den:
 * - A9 sıçrama bütçesi: eski adres tek sıçrama (308); dil öneksiz adres tek sıçrama (307, dil değişken olduğu için
 *   kalıcı değil). Sondaki `/` önce normalize edilir. Bu yüzden karar SIRASI: önce eski adres haritası, sonra dil
 *   öneki. Ters sırada `/about` önce `/tr/about`'a (307), sonra haritaya (308) giderdi: eski sitede ölçülen çift sıçrama
 *   (docs/plans/ops52-spike-rewrite-usepathname-2026-10-04.md).
 * - A10 dil tespiti: `NEXT_LOCALE` çerezi, yoksa `Accept-Language` öncelik sırasıyla (q ağırlığı; eşitlikte önce
 *   gelen; `q=0` seçilmez), yoksa `tr`. Başlıkta `en` harflerinin geçmesi tercih değildir.
 * - A11 308 yanıtı önbelleğe kalıcı girmesin: başlığı `proxy.ts` koyar. 410 de aynı başlığı taşır (yanlış yazılmış bir satır
 *   düzeltilince ziyaretçi 410'a kilitli kalmaz).
 * - 410 (parça E): kalıcı olarak kalkmış adresler (`gone.ts`) yönlendirilmez, hedefsiz 410 alır. Haritadan SONRA bakılır (kapı
 *   ikisinin kesişimini yasaklar, sıra yalnız ikinci savunmadır); dil öneksiz yol önce dil önekini alır (307), 410'u dilli yolda yer.
 * - Kural 12: harita statik, veritabanı sorgusu YOK. Kural 7: elle `/tr/` yazılmaz; önek `DILLER`'den gelir.
 */

/** Dilden bağımsız yollar: dil öneki ALMAZ (matcher bunları zaten dışlar; ikinci kat savunma, sağlık ucu bunlardan biri). */
const MUAF_ILK_PARCALAR: ReadonlySet<string> = new Set(['api', '_next'])

/** Dilden bağımsız auth kök rotaları (ALT-371): YALNIZ bu iki tam yol muaf; başka `/auth/*` yolu dil önekine gider. Matcher dışıdır, bu ikinci savunma. */
const MUAF_TAM_YOLLAR: ReadonlySet<string> = new Set(['/auth/callback', '/auth/signout'])

/** Harita hedefi için yasak karakterler: sorgu, parça, ters eğik çizgi, boşluk ve denetim karakterleri. */
const YASAK_HEDEF_KARAKTERI = /[?#\\\u0000- ]/

export interface DilSecGirdisi {
  /** `NEXT_LOCALE` çerezinin değeri; desteklenen bir dil değilse yok sayılır. */
  cerez?: string | null | undefined
  acceptLanguage?: string | null | undefined
}

/**
 * `Accept-Language` başlığından desteklenen en çok tercih edilen dil; hiçbiri desteklenmiyorsa `null`.
 * RFC 9110 §12.5.4: öğenin `q` ağırlığı yoksa 1; bozuk `q` 0 sayılır (seçilmez); `*` ve desteklenmeyen diller atlanır.
 */
export function tercihEdilenDil(acceptLanguage: string | null | undefined): Dil | null {
  if (!acceptLanguage) return null
  let secilen: Dil | null = null
  let enYuksek = 0
  for (const oge of acceptLanguage.split(',')) {
    const [etiket = '', ...parametreler] = oge.trim().split(';')
    const birincil = etiket.trim().toLowerCase().split('-')[0] ?? ''
    if (!dilMi(birincil)) continue
    let q = 1
    for (const parametre of parametreler) {
      const [ad = '', deger = ''] = parametre.trim().split('=')
      if (ad.trim().toLowerCase() !== 'q') continue
      const sayi = Number(deger.trim())
      q = Number.isFinite(sayi) ? Math.min(Math.max(sayi, 0), 1) : 0
    }
    if (q > enYuksek) {
      enYuksek = q
      secilen = birincil
    }
  }
  return secilen
}

/** A10: çerez, sonra `Accept-Language`, sonra varsayılan dil. */
export function dilSec(girdi: DilSecGirdisi): Dil {
  if (girdi.cerez && dilMi(girdi.cerez)) return girdi.cerez
  return tercihEdilenDil(girdi.acceptLanguage) ?? VARSAYILAN_DIL
}

/**
 * A9: sondaki `/` kırpılır; kök (`/`) kalır. Doğrusal döngü: istek yolunda düzenli ifade kullanılmaz
 * (sondaki eğik çizgi kırpan desen kare büyür, rota-dili-standard R4).
 */
export function yoluNormallestir(yol: string): string {
  if (yol === '') return '/'
  let son = yol.length
  while (son > 1 && yol.charCodeAt(son - 1) === 47) son--
  return son === yol.length ? yol : yol.slice(0, son)
}

function ilkParca(yol: string): string {
  const bitis = yol.indexOf('/', 1)
  return yol.slice(1, bitis === -1 ? undefined : bitis)
}

/**
 * Harita hedefi güvenli mi: yalnız tek eğik çizgiyle başlayan, sorgu/parça/ters eğik çizgi/boşluk taşımayan, kendisi
 * olmayan site içi yol. Aksi yönlendirme üretmez (açık yönlendirme `//evil.com`, döngü `/a` → `/a`); bozuk harita
 * satırını derleme kapısı (INV-ADRES-HARITA-1) yakalar, çalışma zamanı yalnız güvenli kalır.
 */
function guvenliHedefMi(hedef: string, yol: string): boolean {
  return hedef.startsWith('/') && !hedef.startsWith('//') && hedef !== yol && !YASAK_HEDEF_KARAKTERI.test(hedef)
}

export type DilOnekiKarari =
  /** Dokunma: dil önekli, dilden bağımsız ya da proxy kapsamı dışı yol. */
  | { tur: 'gec' }
  /** Eski adres haritasında var: tek sıçrama, kalıcı. Hedef sorgusuzdur (adres şeması A7). */
  | { tur: 'eski-adres'; durum: 308; hedefYol: string; /** `?sku=` kuralı (ALT-265): hedefe taşınacak sorgu (`sku` hariç), başında `?` ya da boş. Yoksa hedef sorgusuzdur. */ sorgu?: string }
  /** Kalıcı olarak kalkmış adres (`gone.ts`): yönlendirme yok, 410. Sondaki `/` önce normalize edilir (ek sıçrama yok). */
  | { tur: 'gone'; durum: 410 }
  /** Dil önekli yolda sondaki `/` (kök hariç): normalleştirilmiş yola tek sıçrama, kalıcı (sonuç yalnız yola bağlı). */
  | { tur: 'egik-cizgi'; durum: 308; hedefYol: string }
  /** Rota tablosunda olmayan katalog adresi (`/tr/urunler/<rastgele>`, ALT-375): sayfa çizilmeden 404 (bilinmeyen adres ISR kaydı oluşturmasın). */
  | { tur: 'tabloda-yok'; durum: 404 }
  /** İç klasör yolu dışarıdan istendi (`/en/hesap`, ALT-320): 404. */
  | { tur: 'ic-kapali'; durum: 404 }
  /** Dil öneksiz: tespit edilen dilin önekiyle tek sıçrama, geçici (hedef istek başlığına bağlı). */
  | { tur: 'dil-oneki'; durum: 307; hedefYol: string; dil: Dil }

export interface DilOnekiGirdisi extends DilSecGirdisi {
  /** İstek yolu (`pathname`, kodlu hâliyle; sorgu yok). */
  yol: string
  /** Eski adres → yeni adres haritası; verilmezse `lib/yonlendirme` varsayılanı. */
  harita?: ReadonlyMap<string, string> | undefined
  /** Kalıcı olarak kalkmış adresler (410); verilmezse `lib/yonlendirme` varsayılanı. */
  gone?: ReadonlySet<string> | undefined
  /** İstek sorgusu (`search`, başında `?` ya da boş). Yalnız eski adres haritasındaki yolda `?sku=` kuralı için okunur (ALT-265). */
  sorgu?: string | undefined
}

/** `sku` değeri üst sınırı: gerçek SKU kısadır; uzun değer kötü niyetli girdi sayılır ve model eşlemesi aramaz. */
const SKU_UZUNLUK_SINIRI = 64
/** Yeni sitenin model sayfası adresi (`<ad>-p-<sku>`): bu adrese `?sku=` eklenmişse yönlendirilmez (sayfa zaten model). */
const MODEL_SLUG_DESENI = /-p-[a-z0-9-]+$/

/**
 * Eski adres haritasındaki yola `?sku=` eklenmişse (ALT-265): SKU rota tablosunda varsa hedef MODEL sayfasıdır, yoksa harita hedefi (seri sayfası)
 * kalır. İki durumda da `sku` parametresi düşer, ötekiler (utm gibi) hedefe taşınır. `sku` yoksa null (eski davranış: hedef sorgusuzdur, A7).
 */
function skuKarari(yol: string, haritaHedefi: string | null, sorgu: string | undefined): Extract<DilOnekiKarari, { tur: 'eski-adres' }> | null {
  if (sorgu === undefined || !sorgu.includes('sku')) return null
  const parametreler = new URLSearchParams(sorgu)
  if (!parametreler.has('sku')) return null
  const sku = parametreler.get('sku') ?? ''
  parametreler.delete('sku')
  const kalan = parametreler.toString()
  const dil = ilkParca(yol)
  let model = dilMi(dil) && sku.trim() !== '' && sku.length <= SKU_UZUNLUK_SINIRI ? modelAdresiSkudan(dil, sku) : null
  if (model !== null && !guvenliHedefMi(model, yol)) model = null
  const sorguYeni = kalan === '' ? '' : `?${kalan}`
  if (haritaHedefi !== null) return { tur: 'eski-adres', durum: 308, hedefYol: model ?? haritaHedefi, sorgu: sorguYeni }
  // Haritada olmayan yol: İngilizce eski model adresi yeni sitenin seri adresiyle AYNI (`/en/products/<seri>`), haritada anahtarı yoktur. Yalnız aynı ürün
  // kökünün tek parçalı adresinde (`/<dil>/<kök>/<ad>`) ve SKU'nun modeli aynı kökteyse yönlendirilir; yeni sitede `?sku=` hiçbir sayfada okunmaz.
  const parcalar = yol.split('/')
  if (model === null || parcalar.length !== 4 || MODEL_SLUG_DESENI.test(parcalar[3] ?? '') || !model.startsWith(`/${dil}/${parcalar[2] ?? ''}/`)) return null
  return { tur: 'eski-adres', durum: 308, hedefYol: model, sorgu: sorguYeni }
}

/**
 * Karar sırası (A9, değişmez): 1) dilden bağımsız yol geçer, 2) eski adres haritası, 3) kalkmış adres (410), 4) dil öneki
 * varsa sondaki `/` kırpılır (tek 308), sonra iç klasör yolu 404 (`lib/rota/ic-yazim`) ya da geçiş, 5) dil tespiti + önek enjeksiyonu (hedef normalleştirilmiştir).
 *
 * Bilinmeyen önek (`/de/x`, `/TR/x`) dil öneki SAYILMAZ: cetvel yalnız desteklenen dilleri önek bilir (A10), bu yol
 * dil öneksizdir ve `/<dil>/de/x`'e gider; orada rota düzeyi 404 verir (bölüm adı tanınmaz, sayfa `notFound()` çağırır).
 */
export function dilOnekiKarari(girdi: DilOnekiGirdisi): DilOnekiKarari {
  const yol = yoluNormallestir(girdi.yol)
  const ilk = ilkParca(yol)
  if (MUAF_ILK_PARCALAR.has(ilk) || MUAF_TAM_YOLLAR.has(yol)) return { tur: 'gec' }

  // ALT-375: telefon varyantı dil parçası (`/trm`, `/enm`) yalnız proxy'nin İÇ yeniden yazımıdır; dışarıdan istenirse 404 (tek sayfanın tek adresi, A9).
  if (mobilVaryantParcasiMi(ilk)) return { tur: 'ic-kapali', durum: 404 }

  const eskiHedef = yonlendirmeHedefi(yol, girdi.harita)
  if (eskiHedef !== null && guvenliHedefMi(eskiHedef, yol)) {
    const skuyla = skuKarari(yol, eskiHedef, girdi.sorgu)
    if (skuyla !== null) return skuyla
    return { tur: 'eski-adres', durum: 308, hedefYol: eskiHedef }
  }

  if (adresKalktiMi(yol, girdi.gone)) return { tur: 'gone', durum: 410 }

  // `skipTrailingSlashRedirect` açık (next.config.ts): `/tr/x/` artık 200 ikinci kopya olurdu; tek 308 ile kırpılır.
  if (dilMi(ilk)) {
    if (yol !== girdi.yol) return { tur: 'egik-cizgi', durum: 308, hedefYol: yol }
    const skuyaGore = skuKarari(yol, null, girdi.sorgu)
    if (skuyaGore !== null) return skuyaGore
    // ALT-375: `/<dil>/<ürünler|uygulama-alanları|markalar>/<ad>` adresi rota tablosunda yoksa sayfa DB'ye bakmadan 404 verirdi (`sayfaCoz`), ama 404 yanıtı ISR
    // önbelleğine adres başına kalıcı kayıt girerdi (canlıda ölçüldü: MISS → HIT). Kararı proxy verir: sayfa çizilmez, kayıt oluşmaz. Gerçek (tablodaki) adres geçer.
    // İç klasör adı dışarıdan istenirse (/en/hesap) önce bu 404 (düz yanıt); bilinmeyen-ad kararı ondan sonra gelir.
    if (icYazimKarari(yol).tur === 'kapali') return { tur: 'ic-kapali', durum: 404 }
    const parcalar = yol.split('/')
    // /<dil>/<ad>: ilk parça rota tablosunda ve klasörlerde yoksa (/tr/rastgele) sayfa çizilmeden 404; aynı kayıt riski, aynı karar.
    if (parcalar.length === 3 && !kokParcasiBilinirMi(ilk, parcalar[2] ?? '')) return { tur: 'tabloda-yok', durum: 404 }
    // /<dil>/<rastgele>/<ad>: kök parça bilinmiyorsa aynı karar (canlıda ölçüldü, 26 Aralık: `/tr/a/b` MISS → HIT, adres başına kalıcı 404 kaydı).
    if (parcalar.length === 4 && !kokParcasiBilinirMi(ilk, parcalar[2] ?? '')) return { tur: 'tabloda-yok', durum: 404 }
    // /<dil>/<bilinen kök>/<ad>: katalog bölümü değilse alt ad tabloda olmalı (yasal/yok, hesap/yok; ALT-467); parametreli kökler açık (`ALT_ADI_ACIK_KOKLER`).
    if (parcalar.length === 4 && sayfaBolumu(ilk, parcalar[2] ?? '') === null && !altAdiBilinirMi(ilk, parcalar[2] ?? '', parcalar[3] ?? '')) return { tur: 'tabloda-yok', durum: 404 }
    if (parcalar.length === 4 && sayfaBolumu(ilk, parcalar[2] ?? '') !== null && tabloKaydi(ilk, parcalar[2] ?? '', parcalar[3] ?? '') === null) return { tur: 'tabloda-yok', durum: 404 }
    // Dış adres (`/en/account`) geçer; içeride klasöre yazmak `next.config` `rewrites()` işidir.
    return { tur: 'gec' }
  }

  const dil = dilSec(girdi)
  return { tur: 'dil-oneki', durum: 307, hedefYol: yol === '/' ? `/${dil}` : `/${dil}${yol}`, dil }
}
