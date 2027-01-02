import { cache } from 'react'
import type { Database, Json } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { DILLER, type Dil } from '@/lib/dil'
import { modelAdresiniAyir } from '@/lib/katalog/model-adresi'
import { aileIcerigiCoz } from '@/lib/katalog/sayfa/aile-icerik'
import { etiket } from '@/lib/tazeleme/etiket'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'
import { supabaseOkumaIstemcisi } from '@/lib/supabase/okuma'
import { derlemeAsamasiMi } from '@/lib/supabase/derleme-asamasi'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { vitrinFiyatlari, type VitrinFiyati } from './fiyat'
import {
  aileAgirGetir,
  aileGetir,
  aileModelleri,
  aileModelSiralari,
  aileUygulamaAlanlari,
  aileUygulamaEtiketleri,
  bolumKalemleri,
  fotografliModeller,
  seriGorselYollari,
  kategoriAgaci,
  kategoriGetir,
  kategoriModelSayilari,
  kategoriSerileri,
  kategoriSss,
  tumSss,
  mahalListesi,
  mahalParcalari,
  markaGetir,
  markaListesi,
  markaSerileri,
  modelAdresiylaGetir,
  modelGetir,
  modelGorselleri,
  modelKademeleri,
  topluAileModelleri,
  topluModelGorselleri,
  tumModelGorselleri,
  yayindakiModelAdlari,
  yayindakiSkular,
  tumModelKademeleri,
  seriEgriKademeleri,
  seriSesKademeleri,
  ozellikSozlugu,
  ozellikleriCoz,
  rehberAileBaglari,
  rehberler,
  ustAileGetir,
  ustAileIcerikGetir,
  ustAileKimlikleGetir,
  ustAileSerileri,
  uygulamaAlanlari,
  uygulamaBolumleri,
  vitrinAyari,
  yasalMetinGetir,
  yasalMetinleri,
  yayindakiSeriler,
  yaziGetir,
  yaziOzetleri,
  type KatalogModelGorsel,
  type KatalogModelOzet,
  type KatalogYasalMetin,
  type KatalogYasalOzet,
} from './index'
import { birKezOku, derlemeKatalogu, type KatalogOkuyucu } from './derleme-okuma'
import { GALERI_TOPLU_AZAMI, SERI_TOPLU_AZAMI } from './model'
import { katalogOnbellegi, sayfaAdresi } from './onbellek'
import { EGRI_KADEME_KOLONLARI, SES_KADEME_KOLONLARI, type KatalogModelKademe } from './tipler'
import { bugunTarihi, isoTarihGecerliMi, yasalKoduGecerliMi } from './yasal'

/**
 * RSC yükleyicileri (URN-188 D3; CLAUDE.md kural 6: ağaçta tekrarlanabilen Supabase sorguları `React.cache` ile
 * tekilleştirilir). Servisler (`./index`) saf kalır ve istemciyi parametre alır (kural 2); bu modül istemciyi fabrikadan
 * alıp servise bağlar: katalog için çerezsiz `supabaseOkumaIstemcisi`, fiyat için çerezli `supabaseSunucuIstemcisi`. Bir sayfa ağacında aynı veriyi isteyen N bileşen tek
 * sorgu atar (örnek: breadcrumb ve sayfa gövdesi aynı kategoriyi ister).
 *
 * İKİ KATMAN (katalog yükleyicileri):
 *  - DIŞTA `React.cache`: bir render içinde tekilleştirir, render bitince düşer.
 *  - İÇTE kalıcı veri önbelleği (URN-193, `./onbellek`: `unstable_cache`, etiketli): istekler arası kalır ve webhook'un
 *    `revalidateTag`ı onu düşürür. Etiketler `etiket.*` kurucularıyla ve `lib/tazeleme/esleme.ts`'in tablo -> etiket
 *    eşlemesine göre seçilir: bir tabloyu okuyan yükleyici, o tablonun olayının çektiği etiketlerden en az birini taşır
 *    (kanıt: `yukleyici.tazeleme.test.ts` C). Anahtar ve etiketlerde kiracı ve dil vardır (kural 12).
 *  - FİYAT BU KATMANA GİRMEZ (aşağıda): oturuma bağlıdır.
 *
 * Kurallar:
 *  - `React.cache` argümanları `Object.is` ile karşılaştırır: yükleyiciler YALNIZ dizgi argüman alır (nesne her
 *    çağrıda yeni olur ve hiç isabet etmez). Bu yüzden `modelOzellikleriYukle` `teknik` nesnesini bellek anahtarı
 *    yapmaz; bellekli olan `ozellikSozlugunuYukle` sözlüğüdür, çözümleme saf ve ucuzdur.
 *  - Dile göre kolon seçen yükleyicilerde (`kategoriYukle`, `aileYukle`, `ustAileYukle`, `modelAdresiyleYukle`) dil argümandır ve
 *    kalıcı girdi tek dilli ve tek dil etiketlidir. Dil bağımsız yükleyiciler (ağaç, liste, sözlük, kimlikle okuma) iki dilin
 *    kolonlarını birlikte getirir; kalıcı girdisi iki dilin etiketini birlikte taşır (anahtarda `tr+en`), seçimi çizen taraf yapar.
 *    Kiracı bilinmez: okuma RLS'te `jwt_tenant_id()` ile kapsanır (anon için varsayılan kiracı); anahtar ve etiket vitrin
 *    kiracısını (`VITRIN_KIRACI_ID`, plan §2.10) taşır, Faz 2'de kiracı çözülünce argüman olur.
 *  - Sayfa sahibi tek satır okumaları (`kategoriYukle`, `aileYukle`, `ustAileYukle`, `markaYukle`, `modelAdresiyleYukle`) satırın
 *    KENDİ sayfa adresinin etiketini taşır (`sayfaAdresi`, webhook ile aynı adres kurucusu). SKU ile okuma (`modelYukle`) adresi
 *    bilmez: katalog_model olayının her zaman çektiği `liste(urun)` etiketini taşır (fazla tazeler, bayat kalmaz).
 *  - Çocuk okumalar (`modelGorselleriYukle`, `modelKademeleriYukle`, `kategoriSssYukle`) EBEVEYN satırın kimliğiyle ve kimliksiz geniş
 *    etiketle etiketlenir (olay yalnız FK taşır, adres değil). Tek satırlı ayar okuması (`vitrinAyariYukle`) kimliksizdir:
 *    `vitrin-ayari` etiketi yalnız kiracı ve dildir.
 *  - Yasal metin okumaları (`yasalMetniYukle`, `yasalMetinleriYukle`, URN-197) TARİHE bağlı sonuç verir (hangi sürümün yürürlükte olduğu "bugün"e
 *    göre seçilir, `./yasal` sürüm kuralı); gün dönünce veritabanında hiçbir olay olmaz, yani webhook bu bayatlığı düşüremez. Bu yüzden
 *    önbellek girdisinin ANAHTARINA gün girer (`girdiler: [kod, bugün]`): gün dönünce yeni anahtar, yeni okuma, dünkü girdi ise (24 saat
 *    emniyet süresine kadar) yalnız dünün gününü sorana hizmet eder. Gün anahtarı İstanbul takvim günüdür (`bugunTarihi`). Başlık ve gövde iki
 *    dilde birlikte geldiği için etiket ikisini de taşır; etiket kimliksiz geniş `yasal`dır (tablo olayı kod ve sürüm değil yalnız kiracı ve dil
 *    taşır). Kural dışı kod ya da bozuk tarih girdi açmaz (kod `null`, tarih `RangeError`), aksi hâlde uydurma girdilerle sınırsız önbellek açılırdı.
 *  - MENÜ okumaları (`menuKategoriAgaciYukle`, `kategoriModelSayilariYukle`, URN-213) YALNIZ `liste(menu)` etiketini taşır (iki dil): kabuk
 *    her sayfada çizilir, menü verisi `liste(urun|aile|kategori)` taşısaydı tek bir model yazımı bütün siteyi bayatlatırdı. Bu, yukarıdaki
 *    "tablonun HER olayı etiketi çeker" kuralının KOŞULLU hâlidir: tablo -> `liste(menu)` eşlemesi `lib/tazeleme/esleme.ts` kural 6'dadır
 *    (`menuAlanlari`, ALT-313 P3, #3048). Menünün okuduğu üç tabloda (`katalog_kategori`, `katalog_aile`, `katalog_model`) INSERT, DELETE ya da
 *    menünün OKUDUĞU bir alanın değişimi `liste(menu)`yu çeker; menüde okunmayan alan (model teknik alanı gibi) çekmez. 24 saat yine emniyet
 *    kemeridir. Menü çıktısını etkileyen yeni bir alan eklenirse `esleme.ts` alan listesi (`MENU_*_ALANLARI`) ve `esleme.test.ts`
 *    (INV-YENI-SITE-TAZELEME-11) tablosu birlikte değişir. Menünün ağacı sayfaların ağacından AYRI okumadır (ayrı `ad`, ayrı girdi,
 *    ayrı etiket), veri aynı servisten gelir (`kategoriAgaci`).
 *  - Hata yutulmaz: istemci kurulamazsa ya da sorgu hata verirse yükleyici aynı hatayla reddeder; hata önbelleğe YAZILMAZ.
 */

/**
 * Vitrin KATALOG okumasının TEK giriş noktası: çerezsiz anon fabrikası (ALT-280, #2938). `cookies()` okumadığı için
 * statik/ISR vitrin sayfası statik kalır (rendering-cache-standard). Katalog okuması oturuma bağlı değildir (RLS: anon + yayında).
 */
const vitrinOkumaIstemcisi = () => supabaseOkumaIstemcisi()

/**
 * FİYAT okumasının TEK giriş noktası: ÇEREZLİ sunucu fabrikası. OPS kararı (12 Ara, URN-188): fiyat oturuma bağlıdır
 * (kademeli/bayi fiyatı); çerezsiz istemci burada sessizce anon standart fiyatı döndürürdü. Bu satır çerezsiz fabrikaya
 * ÇEVRİLMEZ; yukleyici.test.ts bunu ölçer.
 */
const fiyatOkumaIstemcisi = () => supabaseSunucuIstemcisi()

/**
 * KATALOG SATIRI OKUYUCUSU (ALT-426, Dilim A): kategori, seri (aile), üst aile ve model satırlarının tek satır ve küçük liste okumaları. Çalışma anında
 * doğrudan servis işlevidir (eski davranış, aynen); derlemede (`NEXT_PHASE = phase-production-build`) `derleme-okuma.ts` anlık görüntüsüdür (tablo başına sayfalı
 * tek okuma; istek sayısı sayfa ve model sayısından bağımsız). İki kol AYNI `KatalogOkuyucu` sözleşmesidir; seçim her okumada yapılır, önbellek anahtarı ve etiketleri
 * yolu bilmez (`oku` işlevinin içindedir, `katalogOnbellegi` sarmalı aynıdır).
 */
const dogrudanOkuyucu: KatalogOkuyucu = {
  aileGetir,
  aileAgirGetir,
  kategoriGetir,
  kategoriSerileri,
  ustAileGetir,
  ustAileKimlikleGetir,
  ustAileSerileri,
  aileModelleri,
  yayindakiSkular,
  topluAileModelleri,
  markaSerileri,
  modelGetir,
  modelAdresiylaGetir,
}

const okuyucu = (): KatalogOkuyucu => (derlemeAsamasiMi() ? derlemeKatalogu : dogrudanOkuyucu)

// Yükleyici gövdeleri `oku: () => <ad>(vitrinOkumaIstemcisi(), ...)` biçimini korur (yukleyici.test.ts kaynak bekçisi bu biçimi sayar); yol seçimi çağrı anındadır.
const aileOku: KatalogOkuyucu['aileGetir'] = (...argumanlar) => okuyucu().aileGetir(...argumanlar)
const aileAgirOku: KatalogOkuyucu['aileAgirGetir'] = (...argumanlar) => okuyucu().aileAgirGetir(...argumanlar)
const kategoriOku: KatalogOkuyucu['kategoriGetir'] = (...argumanlar) => okuyucu().kategoriGetir(...argumanlar)
const kategoriSerileriOku: KatalogOkuyucu['kategoriSerileri'] = (...argumanlar) => okuyucu().kategoriSerileri(...argumanlar)
const ustAileOku: KatalogOkuyucu['ustAileGetir'] = (...argumanlar) => okuyucu().ustAileGetir(...argumanlar)
const ustAileKimlikleOku: KatalogOkuyucu['ustAileKimlikleGetir'] = (...argumanlar) => okuyucu().ustAileKimlikleGetir(...argumanlar)
const ustAileSerileriOku: KatalogOkuyucu['ustAileSerileri'] = (...argumanlar) => okuyucu().ustAileSerileri(...argumanlar)
const aileModelleriOku: KatalogOkuyucu['aileModelleri'] = (...argumanlar) => okuyucu().aileModelleri(...argumanlar)
const topluAileModelleriOku: KatalogOkuyucu['topluAileModelleri'] = (...argumanlar) => okuyucu().topluAileModelleri(...argumanlar)
const markaSerileriOku: KatalogOkuyucu['markaSerileri'] = (...argumanlar) => okuyucu().markaSerileri(...argumanlar)
const yayindakiSkularOku: KatalogOkuyucu['yayindakiSkular'] = (...argumanlar) => okuyucu().yayindakiSkular(...argumanlar)
const modelOku: KatalogOkuyucu['modelGetir'] = (...argumanlar) => okuyucu().modelGetir(...argumanlar)
const modelAdresiylaOku: KatalogOkuyucu['modelAdresiylaGetir'] = (...argumanlar) => okuyucu().modelAdresiylaGetir(...argumanlar)

export const kategoriAgaciYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'kategori-agaci',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'kategori')],
    oku: () => kategoriAgaci(vitrinOkumaIstemcisi()),
  }),
)

/**
 * Mega menünün kategori ağacı (URN-213): `kategoriAgaciYukle` ile AYNI servisten (`kategoriAgaci`, tek veri kaynağı) ama AYRI önbellek girdisi ve
 * AYRI etiket (`liste(menu)`). Neden ayrı: kabuk her sayfada çizilir; menü, sayfaların `liste(kategori)` girdisini paylaşsaydı sayfa tarafındaki her
 * kategori olayı menüyü de, menü tarafındaki her tazeleme isteği de sayfaları da birbirine bağlardı. Menü okuması yalnız menü etiketine bağlıdır.
 * Okunan tablo: `katalog_kategori`.
 */
export const menuKategoriAgaciYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'menu-kategori-agaci',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'menu')],
    oku: () => kategoriAgaci(vitrinOkumaIstemcisi()),
  }),
)

export const kategoriYukle = cache(async (slug: string, dil: Dil) =>
  katalogOnbellegi({
    ad: 'kategori',
    kiraciId: VITRIN_KIRACI_ID,
    diller: [dil],
    girdiler: [slug],
    etiketler: (kiraciId, d) => [etiket.sayfa(kiraciId, d, sayfaAdresi('kategori', slug, slug, d))],
    oku: () => kategoriOku(vitrinOkumaIstemcisi(), slug, dil),
  }),
)

export const markaListesiYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'marka-listesi',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'marka')],
    oku: () => markaListesi(vitrinOkumaIstemcisi()),
  }),
)

/** Marka slug'ı dilden bağımsızdır (`/tr/markalar/<m>` ↔ `/en/brands/<m>`): iki dilin sayfa etiketini taşır. */
export const markaYukle = cache(async (slug: string) =>
  katalogOnbellegi({
    ad: 'marka',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [slug],
    etiketler: (kiraciId, dil) => [etiket.sayfa(kiraciId, dil, sayfaAdresi('marka', slug, slug, dil))],
    oku: () => markaGetir(vitrinOkumaIstemcisi(), slug),
  }),
)

/**
 * Markaya göre okunabilir seriler (URN-202, marka listesi ve marka sayfası): her seri `marka_id` ve yayındaki model sayısıyla gelir, modeli olmayan
 * seri yoktur. Argümansız ve dil bağımsız: iki sayfa türü aynı girdiyi paylaşır, marka süzgeci çağıranda. Okunan tablolar `katalog_aile` ve
 * `katalog_model` (gömülü): etiket `liste(aile)` ve `liste(urun)`; seri ya da model yayını ve kaldırılışı ikisinden birini çeker (marka sayfası ve
 * listede "ürünü var mı" kararı bu okumadandır). Marka satırının kendisi `markaListesiYukle` / `markaYukle`'dedir.
 */
export const markaSerileriYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'marka-serileri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'aile'), etiket.liste(kiraciId, dil, 'urun')],
    oku: () => markaSerileriOku(vitrinOkumaIstemcisi()),
  }),
)

export const aileYukle = cache(async (slug: string, dil: Dil) =>
  katalogOnbellegi({
    ad: 'aile',
    kiraciId: VITRIN_KIRACI_ID,
    diller: [dil],
    girdiler: [slug],
    etiketler: (kiraciId, d) => [etiket.sayfa(kiraciId, d, sayfaAdresi('aile', slug, slug, d))],
    oku: () => aileOku(vitrinOkumaIstemcisi(), slug, dil),
  }),
)

/**
 * Serinin AĞIR alanları (`olcu_cizimi`, `seri_kaydi`) KİMLİKLE (ALT-460): model sayfası ve karşılaştır sayfası yalnız KENDİ serisinin ağır alanını okur; liste yükleyicileri
 * (`markaSerileriYukle`, `yayindakiSerilerYukle`, `kategoriSerileriYukle`, `ustAileSerileriYukle`) bunları taşımaz. Dil bağımsızdır (iki dilin metni aynı jsonb içindedir):
 * etiket seri olayının çektiği `liste(aile)` (iki dil). Satır yayında değilse `null`. Okunan tablo: `katalog_aile`.
 */
export const aileAgirYukle = cache(async (aileId: string) =>
  katalogOnbellegi({
    ad: 'aile-agir',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [aileId],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'aile')],
    oku: () => aileAgirOku(vitrinOkumaIstemcisi(), aileId),
  }),
)

/** Serinin model listesi (kart görünümü): model satırlarını listeler, `liste(urun)` etiketini taşır. */
export const aileModelleriYukle = cache(async (aileId: string) =>
  katalogOnbellegi({
    ad: 'aile-modelleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [aileId],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'urun')],
    oku: () => aileModelleriOku(vitrinOkumaIstemcisi(), aileId),
  }),
)

/** Toplu seri modelleri parçasının önbellek değeri (`unstable_cache` JSON'a çevirir, düz kayıt): seri kimliği → modeller ve `[model kimliği, sıra]` çiftleri. */
type SeriModelParcasi = Record<string, { modeller: KatalogModelOzet[]; sira: Array<[string, number]> }>

/**
 * ÇALIŞMA ANI toplu seri modelleri (ALT-460 madde 5, ikinci PR): ürün türü sayfası her seri için ayrı `aileModelleriYukle` + `aileModelSiralariYukle` girdisi açıyordu (soğuk sayfada
 * seri sayısının iki katı okuma). Bu yükleyici AYNI sonucu (model sırası ve `sira` kuralı dahil) en çok `SERI_TOPLU_AZAMI` serilik parçalar hâlinde tek `in(aile_id)` okumasıyla verir.
 * TAZELİK AYNEN: etiket `liste(urun)` (iki dil), `aileModelleriYukle` ile aynı: model olayı parçayı düşürür, 24 saat emniyeti geçerli. Parça kimliği sıralı seri kimlik kümesidir.
 */
const seriModelleriParcasiYukle = (parca: string) =>
  katalogOnbellegi({
    ad: 'aile-modelleri-parcasi',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [parca],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'urun')],
    oku: () => seriModelleriParcasiOku(vitrinOkumaIstemcisi(), parca),
  })

/** Parçanın okuması: tek `in(aile_id)` okuması, düz kayıt döner (`unstable_cache` JSON'a çevirir). */
async function seriModelleriParcasiOku(supabase: SupabaseClient<Database>, parca: string): Promise<SeriModelParcasi> {
  const { modeller, siralar } = await topluAileModelleriOku(supabase, parca.split(','))
  const sonuc: SeriModelParcasi = {}
  for (const [aile, liste] of modeller) sonuc[aile] = { modeller: liste, sira: [...(siralar.get(aile) ?? [])] }
  return sonuc
}

/** Aynı seri kümesi bir render içinde bir kez derlenir (`React.cache`; argüman dizgi): modeli olmayan seri haritada yoktur. */
const seriModelleriBirlestirYukle = cache(async (kimlikler: string) => {
  const harita = new Map<string, { modeller: KatalogModelOzet[]; sira: Map<string, number> }>()
  const liste = kimlikler === '' ? [] : kimlikler.split(',')
  const parcalar: string[] = []
  for (let bas = 0; bas < liste.length; bas += SERI_TOPLU_AZAMI) parcalar.push(liste.slice(bas, bas + SERI_TOPLU_AZAMI).join(','))
  const sonuclar = await Promise.all(parcalar.map((parca) => seriModelleriParcasiYukle(parca)))
  for (const sonuc of sonuclar) for (const [aile, deger] of Object.entries(sonuc)) harita.set(aile, { modeller: deger.modeller, sira: new Map(deger.sira) })
  return harita
})

/** Serilerin modelleri ve model sıraları, parça parça önbellekli (`aileModelleriYukle` + `aileModelSiralariYukle` sonucunun aynısı, seri başına okuma yok). */
export function seriModelleriTopluYukle(aileIdleri: readonly string[]) {
  return seriModelleriBirlestirYukle([...new Set(aileIdleri)].sort().join(','))
}

/** Serinin model sırası (URN-286, `katalog_model.sira`): model listesiyle AYNI etiket (`liste(urun)`; model satırı değişince sıra da tazelenir). */
export const aileModelSiralariYukle = cache(async (aileId: string) =>
  katalogOnbellegi({
    ad: 'aile-model-siralari',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [aileId],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'urun')],
    oku: async () => [...(await aileModelSiralari(vitrinOkumaIstemcisi(), aileId))],
  }),
)

/** Verilen SKU'lardan yayındakiler (URN-346: seri ölçü tablosundaki kardeş seri modelleri); model listesiyle AYNI etiket (`liste(urun)`). */
export const yayindakiSkularYukle = cache(async (skular: readonly string[]) => {
  const sirali = [...new Set(skular)].sort()
  return katalogOnbellegi({
    ad: 'yayindaki-skular',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [sirali.join(',')],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'urun')],
    oku: () => yayindakiSkularOku(vitrinOkumaIstemcisi(), sirali),
  })
})

/** Verilen SKU'lardan yayındakiler ADLARIYLA (seri ölçü tablosunda başka seride duran kardeş modelin sütun başlığı); model listesiyle AYNI etiket (`liste(urun)`). */
export const yayindakiModelAdlariYukle = cache(async (skular: readonly string[]) => {
  const sirali = [...new Set(skular)].sort()
  return katalogOnbellegi({
    ad: 'yayindaki-model-adlari',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [sirali.join(',')],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'urun')],
    oku: () => yayindakiModelAdlari(vitrinOkumaIstemcisi(), sirali),
  })
})

/** Üst aile sayfası (URN-190): slug dile göre kolon seçtiği için dil anahtarın parçasıdır. */
export const ustAileYukle = cache(async (slug: string, dil: Dil) =>
  katalogOnbellegi({
    ad: 'ust-aile',
    kiraciId: VITRIN_KIRACI_ID,
    diller: [dil],
    girdiler: [slug],
    etiketler: (kiraciId, d) => [etiket.sayfa(kiraciId, d, sayfaAdresi('aileSayfa', slug, slug, d))],
    oku: () => ustAileOku(vitrinOkumaIstemcisi(), slug, dil),
  }),
)

/**
 * Üst aile satırı KİMLİKLE (URN-260, seri sayfası kırıntısı ve "Bu ürün X serisinden"): ad tek kolondur (dile göre çevrilmez) ama iki dilin
 * slug'ı satırda gelir, bu yüzden her iki dilin etiketi taşınır. Etiket `liste(aileSayfa)`dir: `katalog_ust_aile` olayı `esleme.ts`'te bu
 * etiketi zaten çeker (listeler: ['aileSayfa']); kimlik slug bilmediği için sayfa etiketi kurulamaz.
 */
export const ustAileKimlikleYukle = cache(async (ustAileId: string) =>
  katalogOnbellegi({
    ad: 'ust-aile-kimlik',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [ustAileId],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'aileSayfa')],
    oku: () => ustAileKimlikleOku(vitrinOkumaIstemcisi(), ustAileId),
  }),
)

/**
 * Üst aile sayfa içeriği KİMLİKLE (URN-333, KTL-224: `katalog_ust_aile.icerik`): aile sayfası ve seri sayfası aynı girdiyi paylaşır. Ham jsonb
 * burada `aileIcerigiCoz` ile `AileIcerik | null`a çevrilir (kolon null, yayında olmayan üst aile ya da içeriksiz/bozuk biçim `null`; bozuk değer
 * sayfayı düşürmez, içeriğe bağlı bölümler çizilmez). Etiket `ustAileKimlikleYukle` ile aynıdır: `liste(aileSayfa)` (iki dil); `katalog_ust_aile`
 * olayı bu etiketi `esleme.ts`'te zaten çeker (listeler: ['aileSayfa']), slug değişmeyen içerik güncellemesi de dahil. Çözülmüş değer düz nesnedir
 * (`unstable_cache` JSON'a çevirir).
 */
export const ustAileIcerikYukle = cache(async (ustAileId: string) =>
  aileIcerigiCoz(
    await katalogOnbellegi({
      ad: 'ust-aile-icerik',
      kiraciId: VITRIN_KIRACI_ID,
      diller: DILLER,
      girdiler: [ustAileId],
      etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'aileSayfa')],
      oku: () => ustAileIcerikGetir(vitrinOkumaIstemcisi(), ustAileId),
    }),
  ),
)

/** Üst ailenin serileri: seri (`katalog_aile`) satırlarını listeler, `liste(aile)` etiketini taşır. */
export const ustAileSerileriYukle = cache(async (ustAileId: string) =>
  katalogOnbellegi({
    ad: 'ust-aile-serileri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [ustAileId],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'aile')],
    oku: () => ustAileSerileriOku(vitrinOkumaIstemcisi(), ustAileId),
  }),
)

/**
 * Kategorinin serileri (URN-189 D1, kategori sayfasının seri kartları): seri (`katalog_aile`) satırlarını listeler, üst aile
 * serileriyle aynı `liste(aile)` etiketini taşır (seri eklenince, kalkınca ya da kategorisi değişince olay `katalog_aile`'den gelir).
 */
export const kategoriSerileriYukle = cache(async (kategoriId: string) =>
  katalogOnbellegi({
    ad: 'kategori-serileri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [kategoriId],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'aile')],
    oku: () => kategoriSerileriOku(vitrinOkumaIstemcisi(), kategoriId),
  }),
)

/**
 * Kategori başına yayındaki model sayısı, seri kapağı ve (URN-244, menünün seri kademesi) kategorinin serileri (kimlik, ad, kısa ad, slug, kapak, model sayısı;
 * AYNI sorgudan, yeni okuma yok; seri adı, kısa adı ve slug'ı `esleme.ts` `MENU_AILE_ALANLARI`nda henüz yoktur, değişimleri 24 saat emniyetine kadar bekler) (URN-213, mega menü): tek sorguda seri (`katalog_aile`: kategori, kapak) ve gömülü model kimlikleri
 * (`katalog_model(id)`, sayıyı dizi uzunluğu verir). Okunan tablolar: `katalog_aile` ve `katalog_model` (yayın durumu sayıma girer: seri ve model olayı
 * sayıyı değiştirir). Etiket YALNIZ `liste(menu)` (iki dil; neden ve tablo eşlemesi dosya başında): `liste(urun)` ve `liste(aile)` taşımaz. Dil bağımsızdır
 * (sayılar dile göre değişmez). Kategori ağacı (ad, adres, sıra, görsel) ayrı okumadır (`menuKategoriAgaciYukle`); menüyü ikisinden kuran `lib/katalog/menu`dur.
 */
export const kategoriModelSayilariYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'kategori-model-sayilari',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'menu')],
    oku: () => kategoriModelSayilari(vitrinOkumaIstemcisi()),
  }),
)

/** SKU ile okuma sayfa adresini bilmez (slug satırdadır): `liste(urun)` etiketini taşır, bkz. dosya başı. */
export const modelYukle = cache(async (sku: string) =>
  katalogOnbellegi({
    ad: 'model',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [sku],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'urun')],
    oku: () => modelOku(vitrinOkumaIstemcisi(), sku),
  }),
)

/** Ürün sayfası: adres parçası `<slug>-p-<sku>`; kanonik olmayan parça etiket üretmez ve önbelleksiz okunur (sorgu da atılmaz). */
export const modelAdresiyleYukle = cache(async (parca: string, dil: Dil) =>
  katalogOnbellegi({
    ad: 'model-adresi',
    kiraciId: VITRIN_KIRACI_ID,
    diller: [dil],
    girdiler: [parca],
    etiketler: (kiraciId, d) => {
      const ayrik = modelAdresiniAyir(parca)
      if (ayrik === null) throw new Error('kanonik olmayan model adresi')
      return [etiket.sayfa(kiraciId, d, sayfaAdresi('urun', ayrik.sku, parca, d))]
    },
    oku: () => modelAdresiylaOku(vitrinOkumaIstemcisi(), parca, dil),
  }),
)

/**
 * DERLEME toplu okuması (ALT-361): `next build` her model sayfası için ayrı galeri ve kademe sorgusu atıyordu (4 saatte ~55 bin istek, canlı
 * veritabanı zaman aşımına düştü). Derleme aşamasında (`NEXT_PHASE = phase-production-build`) galeri ve kademe TEK sayfalı okumayla bir kez
 * alınır ve model kimliğine göre bellekten dağıtılır; istek sayısı model sayısıyla ARTMAZ. Çalışma anı değişmez: önbellek etiketleri, anahtar ve
 * tazeleme aynen kalır (toplu okuma yalnız `oku` işlevinin içindedir, `katalogOnbellegi` sarmalı aynıdır). Okuma hatası yutulmaz ve yarım
 * harita saklanmaz: reddedilen söz bellekten atılır, sonraki çağrı yeniden dener.
 */
const derlemeAsamasi = derlemeAsamasiMi

const derlemeGorselleri = birKezOku(tumModelGorselleri)
const derlemeKademeleri = birKezOku(tumModelKademeleri)

/** Galeri okuması: derlemede toplu haritadan, çalışma anında model başına (eski davranış). */
async function gorselleriOku(supabase: SupabaseClient<Database>, modelId: string) {
  return derlemeAsamasi() ? ((await derlemeGorselleri.al(supabase)).get(modelId) ?? []) : modelGorselleri(supabase, modelId)
}

/** Kademe okuması: derlemede toplu haritadan, çalışma anında model başına (eski davranış). */
async function kademeleriOku(supabase: SupabaseClient<Database>, modelId: string) {
  return derlemeAsamasi() ? ((await derlemeKademeleri.al(supabase)).get(modelId) ?? []) : modelKademeleri(supabase, modelId)
}

/**
 * Seri sayfasının ses tablosu için kademe okuması (ALT-364): derlemede `seriSesKademeleri` serinin her sayfası için ayrı sorgu atıyordu (derleme başına ~200 istek);
 * derlemede model kademeleri zaten TEK toplu haritada (`derlemeKademeleri`) olduğundan seri okuması o haritadan süzülür, ek istek atmaz. Sonuç çalışma anı sorgusuyla
 * AYNI: yalnız `ses_lp_dba` dolu satırlar, yalnız SES_KADEME_KOLONLARI alanları, `(model_id, kademe_no)` sırası. Boş kimlik listesi okuma yapmaz. Çalışma anı değişmez.
 */
async function seriSesKademeleriOku(supabase: SupabaseClient<Database>, sirali: readonly string[]) {
  if (!derlemeAsamasi()) return seriSesKademeleri(supabase, sirali)
  if (sirali.length === 0) return []
  const harita = await derlemeKademeleri.al(supabase)
  return seriKademeleriSuz(harita, sirali, (k) => k.ses_lp_dba !== null, SES_KADEME_KOLONLARI)
}

/** Seri sayfasının "Fan performansı" için kademe okuması (ALT-364): `seriSesKademeleriOku` ile aynı kalıp; yalnız `egri_pq` dolu satırlar, EGRI_KADEME_KOLONLARI alanları. */
async function seriEgriKademeleriOku(supabase: SupabaseClient<Database>, sirali: readonly string[]) {
  if (!derlemeAsamasi()) return seriEgriKademeleri(supabase, sirali)
  if (sirali.length === 0) return []
  const harita = await derlemeKademeleri.al(supabase)
  return seriKademeleriSuz(harita, sirali, (k) => k.egri_pq !== null, EGRI_KADEME_KOLONLARI)
}

/** Toplu haritadan serinin modellerinin kademelerini süzer: model kimliği artan, her modelde `kademe_no` artan (haritada zaten o sırada); yalnız istenen kolonlar. */
function seriKademeleriSuz<K extends keyof KatalogModelKademe>(
  harita: ReadonlyMap<string, KatalogModelKademe[]>,
  sirali: readonly string[],
  tutulsun: (kademe: KatalogModelKademe) => boolean,
  kolonlar: readonly K[],
): Array<Pick<KatalogModelKademe, K>> {
  const sonuc: Array<Pick<KatalogModelKademe, K>> = []
  for (const modelId of [...new Set(sirali)].sort()) {
    for (const kademe of harita.get(modelId) ?? []) {
      if (!tutulsun(kademe)) continue
      sonuc.push(Object.fromEntries(kolonlar.map((kolon) => [kolon, kademe[kolon]])) as Pick<KatalogModelKademe, K>)
    }
  }
  return sonuc
}

/** Test için: derleme toplu okumasının belleğini boşaltır (üretim kodu çağırmaz). */
export function derlemeBelleginiSifirla(): void {
  derlemeGorselleri.sifirla()
  derlemeKademeleri.sifirla()
  derlemeKatalogu.sifirla()
}

/** Çocuk okuma: ebeveyn modelin kimliğiyle etiketlenir; kimliksiz geniş etiket de (UUID olmayan FK geniş etiket çeker). */
export const modelGorselleriYukle = cache(async (modelId: string) =>
  katalogOnbellegi({
    ad: 'model-gorselleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [modelId],
    etiketler: (kiraciId, dil) => [etiket.gorsel(kiraciId, dil, modelId), etiket.gorsel(kiraciId, dil)],
    oku: () => gorselleriOku(vitrinOkumaIstemcisi(), modelId),
  }),
)

/**
 * ÇALIŞMA ANI toplu galeri (ALT-460 madde 5): soğuk bir tür ya da seri sayfası, fotoğraflı her model için ayrı `modelGorselleriYukle` girdisi açıyordu (yayın sonrası
 * önbellek boşken tür sayfası ~100 okuma; canlıda 27 Aralık saatte 600-900 görsel isteği). Bu yükleyici AYNI sonucu en çok `GALERI_TOPLU_AZAMI` modellik
 * parçalar hâlinde tek `in(model_id)` okumasıyla verir; çağıranın sayfa çıktısı değişmez (model başına galeri, `modelGorselleri` ile aynı sıra).
 *
 * TAZELİK AYNEN: parça girdisi, içindeki HER modelin `gorsel(model)` etiketini ve kimliksiz geniş `gorsel` etiketini taşır (iki dil); bir modelin galeri olayı o
 * modelin parçasını düşürür, bayatlık sözü `modelGorselleriYukle` ile aynıdır (webhook birincil, 24 saat emniyet). Etiket sayısı: parça başına en çok
 * 50 model × 2 dil + 2 geniş = 102, Next'in 128 etiket sınırının altında. Parça kimliği sıralı kimlik kümesidir: aynı küme aynı girdiyi paylaşır, küme değişirse
 * (yeni fotoğraflı model) yeni girdi açılır. Derlemede toplu galeri haritasından (`derlemeGorselleri`) dağıtılır, canlıya ek istek atmaz.
 * Dönüş düz kayıttır (`unstable_cache` JSON'a çevirir); `modelGalerileriYukle` onu `Map`e çevirir. Çalışma anı model sayfası tek model okur: `modelGorselleriYukle`.
 */
const galeriParcasiYukle = (parca: string) =>
  katalogOnbellegi({
    ad: 'model-galeri-parcasi',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [parca],
    etiketler: (kiraciId, dil) => [...parca.split(',').map((id) => etiket.gorsel(kiraciId, dil, id)), etiket.gorsel(kiraciId, dil)],
    oku: () => galeriParcasiOku(vitrinOkumaIstemcisi(), parca),
  })

/** Galeri parçasının okuması: çalışma anında tek `in(model_id)` okuması, derlemede toplu galeri haritasından (canlıya ek istek yok). Düz kayıt döner (`unstable_cache` JSON'a çevirir). */
async function galeriParcasiOku(supabase: SupabaseClient<Database>, parca: string): Promise<Record<string, KatalogModelGorsel[]>> {
  const kimlikler = parca.split(',')
  const harita = derlemeAsamasi() ? await derlemeGorselleri.al(supabase) : await topluModelGorselleri(supabase, kimlikler)
  const sonuc: Record<string, KatalogModelGorsel[]> = {}
  for (const kimlik of kimlikler) {
    const satirlar = harita.get(kimlik)
    if (satirlar !== undefined) sonuc[kimlik] = satirlar
  }
  return sonuc
}

/** Aynı model kümesi bir render içinde bir kez derlenir (`React.cache`; argüman dizgi olmalı): parçaları birleştirir, galerisi olmayan model haritada yoktur. */
const galerileriBirlestirYukle = cache(async (kimlikler: string) => {
  const harita = new Map<string, KatalogModelGorsel[]>()
  const liste = kimlikler === '' ? [] : kimlikler.split(',')
  const parcalar: string[] = []
  for (let bas = 0; bas < liste.length; bas += GALERI_TOPLU_AZAMI) parcalar.push(liste.slice(bas, bas + GALERI_TOPLU_AZAMI).join(','))
  const sonuclar = await Promise.all(parcalar.map((parca) => galeriParcasiYukle(parca)))
  for (const sonuc of sonuclar) for (const [kimlik, satirlar] of Object.entries(sonuc)) harita.set(kimlik, satirlar)
  return harita
})

/** Modellerin galerileri (model kimliğine göre), parça parça önbellekli; galerisi olmayan model haritada yoktur. Boş girdi okuma yapmaz. */
export function modelGalerileriYukle(modelIdleri: readonly string[]): Promise<Map<string, KatalogModelGorsel[]>> {
  return galerileriBirlestirYukle([...new Set(modelIdleri)].sort().join(','))
}

/**
 * Model fotoğrafı olan model kimlikleri (URN-212, ana sayfa şerit seçimi): argümansız, TÜM galerinin tek taraması (şeritler ve seriler
 * aynı girdiyi paylaşır; canlıda 1126 satır, 3 sayfa). Okunan tablo: `katalog_model_gorsel`. Etiket `liste(urun)`: galeri olayı onu çeker
 * (`esleme.ts`: `katalog_model_gorsel` -> `liste(urun)` ve model kimlikli `gorsel`); okuma model kimliğine bağlı olmadığı için kimlikli
 * çocuk etiketi taşımaz, kimliksiz geniş `gorsel` etiketi de gerekmez (olay onu çekmez).
 */
export const fotografliModellerYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'fotografli-modeller',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'urun')],
    oku: () => fotografliModeller(vitrinOkumaIstemcisi()),
  }),
)

/**
 * Seri türündeki galeri satırlarının model kimliği ve yolu (URN-245, ana sayfa şerit seçimi: SKU adlı seri fotoğrafı modelin fotoğrafı sayılır).
 * `fotografliModellerYukle` ile aynı tarama ve aynı etiket: galeri olayı `liste(urun)` etiketini çeker.
 */
export const seriGorselYollariYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'seri-gorsel-yollari',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'urun')],
    oku: () => seriGorselYollari(vitrinOkumaIstemcisi()),
  }),
)

/**
 * Hız kademeleri (URN-195), çocuk okuma: ebeveyn modelin kimliğiyle etiketlenir; kimliksiz geniş etiket de (UUID olmayan FK geniş etiket çeker).
 * İki dilin kolonlarını (`etiket_tr/en`) birlikte getirir: iki dilin etiketini taşır, seçimi çizen taraf yapar.
 */
export const modelKademeleriYukle = cache(async (modelId: string) =>
  katalogOnbellegi({
    ad: 'model-kademeleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [modelId],
    etiketler: (kiraciId, dil) => [etiket.kademe(kiraciId, dil, modelId), etiket.kademe(kiraciId, dil)],
    oku: () => kademeleriOku(vitrinOkumaIstemcisi(), modelId),
  }),
)

/** Bir önbellek girdisinin taşıyabileceği en çok model etiketi (Next girdi başına 128 etiket sınırı; kimliksiz geniş etiket ve pay bırakılır). */
const SES_KADEME_EN_COK_MODEL = 100

/**
 * Serinin modellerinin Lp dolu kademeleri, TEK toplu okuma (URN-260; seri başına model sayısı kadar `modelKademeleriYukle` yerine). Mevcut kademe
 * olayının çektiği etiketle aynı: her modelin `kademe(kiraciId, dil, modelId)` etiketi (olay yalnız FK = model kimliği taşır) + kimliksiz geniş
 * etiket. Tek dil (sayfanın dili) için tutulur: etiket sayısı dilin payına düşer. Model sayısı sınırı aşarsa etiket üretimi fırlatır ve okuma
 * önbelleksiz yapılır (stale kalmaktansa önbelleksiz). Girdi anahtarı sıralı kimlik listesidir: modeller değişince girdi de değişir.
 */
export const seriSesKademeleriYukle = cache(async (modelIdleri: readonly string[], dil: Dil) => {
  const sirali = [...new Set(modelIdleri)].sort()
  return katalogOnbellegi({
    ad: 'seri-ses-kademeleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: [dil],
    girdiler: [sirali.join(',')],
    etiketler: (kiraciId, d) => {
      if (sirali.length > SES_KADEME_EN_COK_MODEL) throw new Error('seri ses kademeleri: model sayısı etiket sınırını aşıyor')
      return [etiket.kademe(kiraciId, d), ...sirali.map((id) => etiket.kademe(kiraciId, d, id))]
    },
    oku: () => seriSesKademeleriOku(vitrinOkumaIstemcisi(), sirali),
  })
})

/**
 * Serinin modellerinin eğrisi dolu kademeleri, TEK toplu okuma (URN-278, seri sayfası "Fan performansı"). `seriSesKademeleriYukle` ile aynı
 * etiket kalıbı: her modelin `kademe(kiraciId, dil, modelId)` etiketi + kimliksiz geniş etiket (kademe olayı model kimliği taşır); tek dil;
 * model sayısı sınırı aşarsa etiket üretimi fırlatır ve okuma önbelleksiz yapılır. Girdi anahtarı sıralı kimlik listesidir.
 */
export const seriEgriKademeleriYukle = cache(async (modelIdleri: readonly string[], dil: Dil) => {
  const sirali = [...new Set(modelIdleri)].sort()
  return katalogOnbellegi({
    ad: 'seri-egri-kademeleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: [dil],
    girdiler: [sirali.join(',')],
    etiketler: (kiraciId, d) => {
      if (sirali.length > SES_KADEME_EN_COK_MODEL) throw new Error('seri egri kademeleri: model sayısı etiket sınırını aşıyor')
      return [etiket.kademe(kiraciId, d), ...sirali.map((id) => etiket.kademe(kiraciId, d, id))]
    },
    oku: () => seriEgriKademeleriOku(vitrinOkumaIstemcisi(), sirali),
  })
})

/**
 * Kategori soru-cevapları (URN-195), çocuk okuma: ebeveyn kategorinin kimliğiyle etiketlenir (paket kategori başına sil-yazar, her
 * satır olayı o kimliği taşır); kimliksiz geniş etiket de eklenir. Soru ve cevap iki dilde gelir: iki dilin etiketini taşır.
 */
export const kategoriSssYukle = cache(async (kategoriId: string) =>
  katalogOnbellegi({
    ad: 'kategori-sss',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [kategoriId],
    etiketler: (kiraciId, dil) => [etiket.sss(kiraciId, dil, kategoriId), etiket.sss(kiraciId, dil)],
    oku: () => kategoriSss(vitrinOkumaIstemcisi(), kategoriId),
  }),
)

/** Bütün yayındaki SSS, tek önbellekli okuma (arama önerisi, URN-203): kategori başına okuma yerine; kategori liste etiketi her SSS yazımında düşer (esleme.ts: katalog_kategori_sss listeler). */
export const tumSssYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'tum-sss',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'kategori')],
    oku: () => tumSss(vitrinOkumaIstemcisi()),
  }),
)

/** Vitrin ayarı (URN-195, garanti süresi ve stok gösterim kipi): kiracı başına tek satır, kimliksiz geniş etiket `vitrin-ayari`. */
export const vitrinAyariYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'vitrin-ayari',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.vitrinAyari(kiraciId, dil)],
    oku: () => vitrinAyari(vitrinOkumaIstemcisi()),
  }),
)

/**
 * Yasal metin (URN-197): kodun BUGÜN yürürlükte olan tek sürümü ya da `null` (yürürlükte sürüm yok: çağıranın notFound yolu; boş metin değil).
 * "Bugün" varsayılanı sarmalın DIŞINDA çözülür ve günlük sarmala argüman olarak girer: `React.cache` ve kalıcı önbellek anahtarı gün taşır
 * (dosya başı). Parametre test içindir; sürüm kuralı ve geçersiz parametre davranışı `./yasal`dadır.
 */
const yasalMetniGunluk = cache(async (kod: string, bugun: string) =>
  katalogOnbellegi({
    ad: 'yasal-metin',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [kod, bugun],
    etiketler: (kiraciId, dil) => {
      if (!yasalKoduGecerliMi(kod) || !isoTarihGecerliMi(bugun)) throw new Error('kural dışı yasal metin girdisi')
      return [etiket.yasal(kiraciId, dil)]
    },
    oku: () => yasalMetinGetir(vitrinOkumaIstemcisi(), kod, bugun),
  }),
)

export async function yasalMetniYukle(kod: string, bugun: string = bugunTarihi()): Promise<KatalogYasalMetin | null> {
  return yasalMetniGunluk(kod, bugun)
}

/** Bugün yürürlükte sürümü olan her yasal kodun özeti (kod sırasıyla; gövde yok): sayfa listesi ve site haritası için. Gün anahtarı yukarıdaki gibidir. */
const yasalMetinleriGunluk = cache(async (bugun: string) =>
  katalogOnbellegi({
    ad: 'yasal-metinleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [bugun],
    etiketler: (kiraciId, dil) => {
      if (!isoTarihGecerliMi(bugun)) throw new Error('kural dışı yasal metin girdisi')
      return [etiket.yasal(kiraciId, dil)]
    },
    oku: () => yasalMetinleri(vitrinOkumaIstemcisi(), bugun),
  }),
)

export async function yasalMetinleriYukle(bugun: string = bugunTarihi()): Promise<KatalogYasalOzet[]> {
  return yasalMetinleriGunluk(bugun)
}

export const ozellikSozlugunuYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'ozellik-sozlugu',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.ozellik(kiraciId, dil)],
    oku: () => ozellikSozlugu(vitrinOkumaIstemcisi()),
  }),
)

export const uygulamaAlanlariYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'uygulama-alanlari',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'uygulama')],
    oku: () => uygulamaAlanlari(vitrinOkumaIstemcisi()),
  }),
)

/**
 * Ana sayfa mahal seçimi okumaları (URN-212 D3): mahal, parça, bölüm ve kalem tabloları YALNIZ `liste(uygulama)` etiketini taşır (`esleme.ts`: bu tabloların her olayı o
 * etiketi çeker). Seri etiketi (`katalog_aile_uygulama`) olayı `liste(aile)` ve `liste(uygulama)` çeker, ikisini de taşır; tüm seriler `liste(aile)` taşır. Hepsi argümansızdır
 * (kimliksiz toplu okuma), iki dilin kolonlarını birlikte getirir ve seçimi çizen taraf yapar.
 */
export const mahalListesiYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'mahal-listesi',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'uygulama')],
    oku: () => mahalListesi(vitrinOkumaIstemcisi()),
  }),
)

export const mahalParcalariYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'mahal-parcalari',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'uygulama')],
    oku: () => mahalParcalari(vitrinOkumaIstemcisi()),
  }),
)

export const uygulamaBolumleriYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'uygulama-bolumleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'uygulama')],
    oku: () => uygulamaBolumleri(vitrinOkumaIstemcisi()),
  }),
)

export const bolumKalemleriYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'bolum-kalemleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'uygulama')],
    oku: () => bolumKalemleri(vitrinOkumaIstemcisi()),
  }),
)

export const aileUygulamaEtiketleriYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'aile-uygulama-etiketleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'aile'), etiket.liste(kiraciId, dil, 'uygulama')],
    oku: () => aileUygulamaEtiketleri(vitrinOkumaIstemcisi()),
  }),
)

export const yayindakiSerilerYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'yayindaki-seriler',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'aile')],
    oku: () => yayindakiSeriler(vitrinOkumaIstemcisi()),
  }),
)

/**
 * Bilgi Merkezi yazı kartları (URN-212 D4). `icerik_yazi` olayı `liste(rehber)` çeker; yazı ↔ seri bağının olayı (`icerik_yazi_aile`)
 * `liste(rehber)` ve `liste(aile)` çeker (`esleme.ts`).
 */
export const rehberListesiYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'rehber-listesi',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'rehber')],
    oku: () => rehberler(vitrinOkumaIstemcisi()),
  }),
)

/**
 * Bilgi Merkezi yazı özetleri (URN-204): liste sayfası, `vh:yazi` çözücü, site haritası ve slug çözümü için TEK toplu okuma (kart alanları + `okuma_dk` +
 * `guncelleme_tarihi`, gövde yok). Argümansız: bilinmeyen slug yazı başına önbellek girdisi AÇMAZ (slug önce bu listeden çözülür). `icerik_yazi` olayı `liste(rehber)` çeker.
 */
export const yaziOzetleriYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'yazi-ozetleri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'rehber')],
    oku: () => yaziOzetleri(vitrinOkumaIstemcisi()),
  }),
)

/**
 * Tek yazının gövdesi (URN-204), yazı KODUYLA: çağıran kodu yalnız `yaziOzetleriYukle` listesinden alır, yani önbellek girdisi yalnız gerçek yazılar kadardır.
 * Yazı dil bağımsız okunur (gövde TR); `icerik_yazi` olayı hem `liste(rehber)` hem `sayfa` etiketini çeker (`esleme.ts`): liste etiketi yeter (bayat kalmaz).
 */
export const yaziYukle = cache(async (kod: string) =>
  katalogOnbellegi({
    ad: 'yazi',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [kod],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'rehber')],
    oku: () => yaziGetir(vitrinOkumaIstemcisi(), kod),
  }),
)

export const rehberAileBaglariYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'rehber-aile-baglari',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'rehber'), etiket.liste(kiraciId, dil, 'aile')],
    oku: () => rehberAileBaglari(vitrinOkumaIstemcisi()),
  }),
)

/** Serinin uygulama alanları: bağlantı (`katalog_aile_uygulama`) ve alan (`uygulama_alani`) olayları `liste(uygulama)` çeker. */
export const aileUygulamaAlanlariYukle = cache(async (aileId: string) =>
  katalogOnbellegi({
    ad: 'aile-uygulama-alanlari',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [aileId],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'uygulama')],
    oku: () => aileUygulamaAlanlari(vitrinOkumaIstemcisi(), aileId),
  }),
)

/**
 * Fiyat (URN-188 D4). TEK `React.cache` sarmalı, ANAHTARI dizgidir: dizi argümanı `Object.is` ile hiç isabet etmez, bu yüzden
 * kümeyi sıralı ve tekilleştirilmiş, virgülle birleşik bir dizgiye çeviririz (kimlikler UUID'dir, virgül içermez). Sonuç
 * oturuma bağlı olabilir (taslak §2: anon standart liste, oturumlu organizations.tier_level); `React.cache` bir sunucu isteğiyle
 * sınırlıdır ve kullanıcılar arasında taşımaz. `unstable_cache` fiyatta ASLA kullanılmaz (URN-193 sonrası da: kalıcı önbellek
 * katmanı `./onbellek` bu sarmala girmez; `fiyat` etiketinin tüketicisi yoktur ve bilerek yoktur; `satis-kipi` tüketicisi bu kartta
 * yazılmadı, önbelleğe girip girmeyeceği ayrı karardır).
 * Yüzey kuralı çağıranındır: önce `fiyatGosterilirMi(yuzey)` (fiyat.ts); liste, kart ve arama yüzeyleri bu yükleyiciyi çağırmaz.
 */
const fiyatlariAnahtarlaYukle = cache(async (anahtar: string) => vitrinFiyatlari(await fiyatOkumaIstemcisi(), anahtar.split(',')))

/** Model kümesinin fiyatı: sonuç, istenen her kimlik için fiyat ya da teklif taşır. Boş küme RPC atmaz. */
export async function vitrinFiyatlariYukle(modelIdleri: readonly string[]): Promise<ReadonlyMap<string, VitrinFiyati>> {
  if (modelIdleri.length === 0) return new Map()
  return fiyatlariAnahtarlaYukle([...new Set(modelIdleri)].sort().join(','))
}

/** Tek modelin fiyatı (PDP). Sonuçta kimlik yoksa bile TEKLİF döner (fail-closed: belirsiz fiyat gösterilmez). */
export async function modelFiyatiYukle(modelId: string): Promise<VitrinFiyati> {
  return (await vitrinFiyatlariYukle([modelId])).get(modelId) ?? { durum: 'teklif' }
}

/** Modelin teknik özelliği: sözlük istek başına bir kez okunur (bellekli), çözümleme her çağrıda saf yapılır. */
export async function modelOzellikleriYukle(teknik: Json, dil: Dil) {
  return ozellikleriCoz(teknik, await ozellikSozlugunuYukle(), dil)
}
