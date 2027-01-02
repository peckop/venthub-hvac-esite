/**
 * ALT-261 Dalga 0, parça E: eski adres -> yeni adres 308 haritasını ÜRETİR (elle yazılmaz).
 * Cetvel: docs/standards/adres-semasi-standard.md (A7 eski adres hedefinde sorgu atılır, A9 tek sıçrama 308, A11 önbellek
 * başlığı, §3 eski adresler, A15 yönlenen sabitler), docs/standards/canonical-url-standard.md, plan
 * docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.8 madde 5, K3 (adreslerde esas Vitrin-ERP prototipi).
 *
 * KAYNAKLAR (aynı eski adres için ilk GEÇERLİ hedef kazanır, sıra bu):
 *   0. karar: `KARAR_GIRDILERI` (sahibinin kararı bu dosyaya girdi olarak yazılır; kaynaklarda bulunmayan ya da hedefi
 *      yayında olmayan karar üreticiyi durdurur).
 *   1. adres: prototip `adres.json` `yonlenSabit` çiftleri (prototipin kendi 308 kuralı). Hedefteki `#parça` atılır (haritada
 *      `#` yasak; parça sunucu yönlendirmesiyle taşınmaz, A7). `aile[*].yeniKimlik` (3 kayıt) KULLANILMAZ: o seri adresleri
 *      yeni sitede yaşıyor (200); yaşayan adres yönlendirilemez. `cevir` (eski SKU -> yeni SKU) ve `sorun` adres üretmez:
 *      eski adres listesi yok. `_sayim.yonlendirme` (2396) yalnız SAYIDIR, liste prototipte yoktur (ALT-263, 11 Aralık).
 *   2. alt263: ALT-263 çekişme tablosu (11 Aralık, güncel prototiple türetilmiş). `karar gerek` diyen tür 2/3 satırı
 *      haritaya GİRMEZ, `karar-bekliyor` listesine yazılır (Recep kararı yok).
 *   3. urn157: URN-157 eski-yeni.csv (10 Kasım; sonradan değişen prototip yüzünden BAYAT olabilir). Hedefi güncel adreslerde
 *      yoksa: ALT-263 aynı hedefin yeni adını tek anlamlı gösteriyorsa güncellenir, yoksa `hedefsiz` listesine düşer.
 *
 * HARİTAYA GİRMEYENLER (ayrı dosya, `bekleyenler.ts`): karar bekleyenler; hedefi olmayanlar (prototipte karşılığı yok,
 * hedefi bayat kalan); `?sku=` taşıyan model satırları (862): proxy yalnız yola bakar, sorgu anahtara giremez, yol anahtarı
 * ailenin kendi satırıdır (A7: hedefte sorgu yok). Anahtarı yeni sitenin yaşayan adresi olan satır da girmez (yeni adres
 * yönlendirilemez); aynı şekilde panel kökündeki (`VITRIN_DISI_KOKLER`) ve eski uygulamada yaşayan admin kökündeki
 * (`ESKI_UYGULAMA_KOKLERI`, plan §2.1) anahtar girmez, hedefsiz listesine düşer. Oturum kökü (`/<dil>/auth/*`) için kural
 * daha dardır: haritaya YALNIZ `KARAR_GIRDILERI` ile girer. adres/alt263/urn157 kaynaklı hedefi olan auth satırı da hedefsiz
 * 'vrp36-bekliyor' olur: yeni sitenin `app/[lang]/auth/**` sayfa ve route handler'ları (callback, confirm) rota tablosunda
 * görünmez; bir kaynak satırı bunlardan birini vitrine 308'lerse OAuth dönüşü kırılır (proxy haritayı önce okur). VRP-36
 * adresleri gelince her oturum satırı için karar girdisi YAZILIR (410 DEĞİL, hedefsiz bekler).
 *
 * GONE (`gone.ts`, proxy 410): gerçekten kalkmış eski adresler. Yalnız (a) URN-157'de 410 olup başka hiçbir kaynağın bir şey
 * demediği satırlar ve (b) sahibinin açık kararı (`GONE_GIRDILERI`). `/admin/**` GONE'a GİRMEZ (plan §2.1: eski uygulamaya
 * geçer). Anahtar kuralları haritayla aynıdır; harita ile GONE kesişemez (kapı INV-ADRES-HARITA-1).
 *
 * Kullanım (ALT-263 tablosu ve prototip klasörü CI'da YOK; betik yerelde koşar, kapı testi çıktıya ve özete bakar):
 *   node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv>            # yazar
 *   node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv> --kontrol  # yazmaz; bayt bayt kıyaslar
 * Prototip kökü VENTHUB_ADRES_KAYNAK, ALT-263 tablosu VENTHUB_ALT263_TABLO ortam değişkeninden de gelir. URN-157 klasörü ve
 * canlı site haritası görüntüsü depodan okunur.
 *
 * Çıktılar (apps/site/lib/yonlendirme/): harita.ts, gone.ts, bekleyenler.ts, kaynak-ozeti.json. LF satır sonu.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BU_KLASOR = path.dirname(fileURLToPath(import.meta.url))
const DEPO_KOKU = path.resolve(BU_KLASOR, '../../..')
export const CIKTI_KLASORU = path.resolve(BU_KLASOR, '../lib/yonlendirme')
export const URN_KLASORU = path.join(DEPO_KOKU, 'docs/plans/rec-300-adres-esleme')

/** Prototip kök klasörüne göre adres dosyası. */
export const ADRES_DOSYASI = 'vitrin/assets/veri/adres.json'

/** Kaynakların tarihi (kaynağın kendi damgası; betiğin koştuğu gün değil, aksi `--kontrol` günlük değişirdi). */
export const KAYNAK_TARIHLERI = Object.freeze({
  urn157: '2026-12-10',
  alt263: '2026-12-11',
  siteHaritasiOnGoruntusu: '2026-12-10',
})

export const KAYNAK_ONCELIGI = Object.freeze(['karar', 'adres', 'alt263', 'urn157'])
const DILLER = ['tr', 'en']

/**
 * KARAR GİRDİLERİ: bekleyen bir satır için sahibinin kararı gelince haritaya BURADAN alınır (harita.ts elle düzenlenmez).
 * Anahtar kaynaklarda (ALT-263 / URN-157) bulunmalı ve hedef yayında olmalı; aksi üretici durur (bayat karar sessiz kalmaz).
 * Kaynak kodu `karar` en yüksek önceliktir. Dayanak `kaynak-ozeti.json`'a yazılır.
 *
 * Hedef iki biçimde yazılır: sabit adres (`hedef`) ya da seri kimliği (`aile`). `aile` verilirse hedef, prototipin o anki
 * `adres.aile[<kimlik>][<dil>]` adresinden çözülür; prototip seri adresini değiştirdiğinde karar bayatlamaz (VRP-39 uzun seri
 * adresleri, 11 Aralık). Kimlik prototipte yoksa üretici durur.
 */
const LINEO_KARARLARI = [
  {
    eski: '/en/products/vortice-lineo-quiet-sessiz-kanal-fanlari',
    aile: 'vortice-lineo-quiet',
    dayanak:
      'OPS 2026-12-11 (PR 2878): ALT-263 önerisi doğru. Ölçüm: prototip seri kaydı modeller 12 = adres.json model aile 12 (vortice-lineo-quiet); _aileler.json seri kimlikleri vortice-lineo-quiet ve vortice-lineo-quiet-es',
  },
  {
    eski: '/tr/products/vortice-lineo-quiet-sessiz-kanal-fanlari',
    aile: 'vortice-lineo-quiet',
    dayanak:
      'OPS 2026-12-11 (PR 2878): ALT-263 önerisi doğru. Ölçüm: prototip seri kaydı modeller 12 = adres.json model aile 12 (vortice-lineo-quiet); _aileler.json seri kimlikleri vortice-lineo-quiet ve vortice-lineo-quiet-es',
  },
]

const OPS_2878 = 'OPS 2026-12-11 (PR 2878): '

/** Hesap alt sayfaları (canlıda `/<dil>/account/<alt>`); yeni sitede tek hesap kökü var (tohum `sabit.hesap`). */
const HESAP_ALT_SAYFALARI = [
  'addresses',
  'data-requests',
  'favorites',
  'invoices',
  'orders',
  'orders/detail',
  'profile',
  'projects',
  'quotes',
  'quotes/detail',
  'returns',
  'security',
  'shipments',
]
const HESAP_KARARLARI = [
  ['tr', '/tr/hesap'],
  ['en', '/en/account'],
].flatMap(([dil, hedef]) =>
  HESAP_ALT_SAYFALARI.map((alt) => ({
    eski: `/${dil}/account/${alt}`,
    hedef,
    dayanak: `${OPS_2878}hesap alt sayfaları hesap köküne 308 (tohum sabit.hesap). Panel karşılığı yok (user rolü panelsiz); ALT-263 seçeneği "308 → /hesap"; e-posta bağlantıları buraya gidiyor`,
  })),
)

/** Jet-fan kategorileri: URN-157'nin 11-10 tarihli 410'u bayat; prototipte kategori `jet-fans` (grup-tur, Recep 11-17) var. */
const JET_DAYANAK = `${OPS_2878}jet-fan kategorileri 308: prototipte kategori jet-fans (grup-tur, Recep 11-17) var, URN-157 11-10 tarihli 410 bayat; ALT-263 kardeş satırları (/en/category/jet-fans, /tr/category/otopark-jet-fanlari) aynı hedefte`
const JET_KARARLARI = [
  ['/en/category/fans/jet-fans', '/en/products/jet-fans'],
  ['/en/category/fans/parking-jet-fan', '/en/products/jet-fans'],
  ['/en/category/parking-jet-fan', '/en/products/jet-fans'],
  ['/tr/category/fanlar/otopark-jet-fan', '/tr/urunler/jet-fanlar'],
  ['/tr/category/fanlar/otopark-jet-fanlari', '/tr/urunler/jet-fanlar'],
  ['/tr/category/fans/parking-jet-fan', '/tr/urunler/jet-fanlar'],
  ['/tr/category/otopark-jet-fan', '/tr/urunler/jet-fanlar'],
].map(([eski, hedef]) => ({ eski, hedef, dayanak: JET_DAYANAK }))

/**
 * Hesaplayıcı konuları ve eski hesaplayıcı sayfaları (TSR-331, HS3-26): her aracın artık kendi adresi var (OPS-1001, 30 Aralık 19:30); eski adres, kastettiği araca TEK 308 ile gider
 * (zincir yok). HRV hesaplayıcısı yoktur (OPS-701) ve araç sayfası da yoktur: giriş ekranına gider. `kanal` = Oda için fan. Hedef adresler `lib/rota/site-eki.ts` kayıtlarıdır.
 */
const KONULAR_DAYANAK = `${OPS_2878}hesaplayıcı aramaları iki dilde hesaplayıcı merkezine; TSR-331 (OPS-1001, HS3-26): her eski adres kastettiği aracın kendi adresine, hrv girişe (tek 308, zincir yok)`
const HESAPLA_ADRESLERI = {
  tr: { giris: '/tr/hesapla', fan: '/tr/hesapla/oda-icin-fan', perde: '/tr/hesapla/hava-perdesi', jet: '/tr/hesapla/jet-fan' },
  en: { giris: '/en/calculate', fan: '/en/calculate/room-fan', perde: '/en/calculate/air-curtain', jet: '/en/calculate/jet-fan' },
}
/** Eski adres parçası -> araç (`giris` = araç sayfası yok). */
const KONU_ARACI = { 'air-curtain': 'perde', 'hava-perdesi': 'perde', hrv: 'giris', 'jet-fan': 'jet' }
const HESAPLAYICI_ARACI = { '': 'giris', 'hava-perdesi': 'perde', hrv: 'giris', 'jet-fan': 'jet', kanal: 'fan' }
const KONULAR_KARARLARI = ['tr', 'en'].flatMap((dil) => [
  ...Object.entries(KONU_ARACI).map(([konu, arac]) => ({ eski: `/${dil}/destek/konular/${konu}`, hedef: HESAPLA_ADRESLERI[dil][arac], dayanak: KONULAR_DAYANAK })),
  ...Object.entries(HESAPLAYICI_ARACI).map(([parca, arac]) => ({ eski: parca === '' ? `/${dil}/destek/hesaplayicilar` : `/${dil}/destek/hesaplayicilar/${parca}`, hedef: HESAPLA_ADRESLERI[dil][arac], dayanak: KONULAR_DAYANAK })),
])

export const KARAR_GIRDILERI = Object.freeze([...LINEO_KARARLARI, ...HESAP_KARARLARI, ...JET_KARARLARI, ...KONULAR_KARARLARI])

/**
 * GONE GİRDİLERİ: sahibinin "bu adres kalıcı olarak kalktı (410)" kararı buraya yazılır (`{eski, dayanak}`); harita ve
 * `gone.ts` elle düzenlenmez. Anahtar kaynaklarda bulunmalı, haritayla ve karar girdileriyle çakışamaz, yasak köke (panel,
 * admin) ve yeni sitenin yaşayan adresine düşemez; aksi üretici durur. Şu an boş: URN-157'nin 9 adet 410 satırının hepsi
 * jet-fan kategorisidir ve ya ALT-263 hedefiyle ya da karar girdisiyle 308'e gitti (OPS 2878).
 */
export const GONE_GIRDILERI = Object.freeze([])

/**
 * Vitrin dışı kök segmentleri (`app/[lang]/(panel)/panel`): bu kökün altındaki yol yeni sitenin kendi rotasıdır; eski adres
 * anahtarı OLAMAZ (yönlendirilirse sayfa hiç açılmaz). Kapı testi `app/[lang]` dizininden türeyen köklerin bu listede ya da
 * `IZINLI_OTURUM_KOKLERI`'nde olmasını ister (yeni kök eklenip sınıflanmazsa kırmızı). `auth` BU LİSTEDE DEĞİL ama koşullu:
 * eski sitenin `/<dil>/auth/*` adresleri yalnız karar girdisiyle anahtar olabilir (`OTURUM`); `tum` kümesi ve rota tablosu
 * `app/[lang]/auth/**` sayfa ve route handler'larını GÖRMEZ, bu yüzden kaynak satırına güvenilmez. Kapı ayrıca `app/` ağacından
 * yapısal olarak yaşayan rotaları türetir (harita.test.ts).
 */
export const VITRIN_DISI_KOKLER = Object.freeze(['panel', 'panel-olcum'])
/** Eski uygulamada yaşayan kökler (plan §2.1, K16: `/admin/**` ters vekille eski uygulamaya gider): ne harita ne GONE anahtarı olabilir. */
export const ESKI_UYGULAMA_KOKLERI = Object.freeze(['admin'])
const VITRIN_DISI = new RegExp(`^/(?:tr|en)/(?:${VITRIN_DISI_KOKLER.join('|')})(?:/|$)`)
const ESKI_UYGULAMA = new RegExp(`^/(?:tr|en)/(?:${ESKI_UYGULAMA_KOKLERI.join('|')})(?:/|$)`)
/** Oturum yolları: haritaya yalnız karar girdisiyle girer; hedefi olmayan ya da yalnız kaynak hedefi olan satır 'vrp36-bekliyor' ile hedefsizde bekler (410 değil). */
const OTURUM = /^\/(?:tr|en)\/auth(?:\/|$)/

/** Anahtar yasak bir kökte mi: kök sınıfının adı, değilse `null`. */
function yasakKokNedeni(eski) {
  if (VITRIN_DISI.test(eski)) return 'vitrin-disi-kok'
  if (ESKI_UYGULAMA.test(eski)) return 'eski-uygulama-kok'
  return null
}

/** Anahtar biçimi: dil önekli, küçük harf ASCII slug'lar (adres şeması A3). */
const ANAHTAR = /^\/(?:tr|en)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)+$/
const GUVENLI_PARCA = /^[!-~]+$/

export function satirSonuLF(metin) {
  return metin.replace(/\r\n/g, '\n')
}

/** sha256 (hex), satır sonu LF'ye çevrildikten sonra: Windows checkout'u CRLF verse de özet değişmez. */
export function ozetle(metin) {
  return createHash('sha256').update(satirSonuLF(metin), 'utf8').digest('hex')
}

/** Kaynak CSV ayrıştırıcı: tırnaklı alan (`""` kaçışı, alan içi `;` ve satır sonu), BOM ve CRLF. */
export function csvAyristir(metin, ayirac = ';') {
  const satirlar = []
  let satir = []
  let alan = ''
  let tirnak = false
  const govde = metin.replace(/^﻿/, '')
  for (let i = 0; i < govde.length; i++) {
    const c = govde[i]
    if (tirnak) {
      if (c === '"') {
        if (govde[i + 1] === '"') {
          alan += '"'
          i++
        } else {
          tirnak = false
        }
      } else {
        alan += c
      }
    } else if (c === '"') {
      tirnak = true
    } else if (c === ayirac) {
      satir.push(alan)
      alan = ''
    } else if (c === '\n') {
      satir.push(alan.replace(/\r$/, ''))
      satirlar.push(satir)
      satir = []
      alan = ''
    } else {
      alan += c
    }
  }
  if (alan !== '' || satir.length > 0) {
    satir.push(alan.replace(/\r$/, ''))
    satirlar.push(satir)
  }
  return satirlar.filter((s) => !(s.length === 1 && s[0] === ''))
}

/** Başlık satırı + veri satırları -> nesne dizisi. Başlıkta beklenen sütun yoksa fırlatır (sessiz kayma yok). */
export function csvNesneleri(metin, beklenenSutunlar, ad) {
  const [baslik, ...veri] = csvAyristir(metin)
  if (baslik === undefined) throw new Error(`${ad}: boş dosya`)
  for (const sutun of beklenenSutunlar) {
    if (!baslik.includes(sutun)) throw new Error(`${ad}: "${sutun}" sütunu yok (başlık: ${baslik.join('|')})`)
  }
  return veri.map((satir) => Object.fromEntries(baslik.map((b, i) => [b, satir[i] ?? ''])))
}

function dilOnekiOf(yol) {
  const m = /^\/(tr|en)(?:\/|$)/.exec(yol)
  return m ? m[1] : null
}

/**
 * Site eki adresleri (TSR-331): prototipte yok, `lib/rota/site-eki.ts`te. Yayındadırlar, yani 308 hedefi olabilirler ve anahtar OLAMAZLAR (yaşayan adres yönlendirilemez).
 * Liste `site-eki.ts` ile birebir aynı olmak zorundadır; `harita.test.ts` bunu ölçer (üretici TypeScript okumaz).
 */
export const SITE_EKI_HEDEFLERI = Object.freeze([
  { tr: '/tr/hesapla/oda-icin-fan', en: '/en/calculate/room-fan' },
  { tr: '/tr/hesapla/hava-perdesi', en: '/en/calculate/air-curtain' },
  { tr: '/tr/hesapla/jet-fan', en: '/en/calculate/jet-fan' },
  { tr: '/tr/hesapla/otopark', en: '/en/calculate/car-park' },
])

/**
 * Prototip adres kümeleri. `tum`: yeni sitenin her adresi (çakışma denetimi için). `yayinda`: hedef olabilecekler;
 * ayrı sayfa çizilmeyenler (`sayfa:false` seri, `yonlen` mekân), modeli olmayan seri ya da aile sayfası (boş sayfaya
 * 308 vermek yumuşak 404 olur) ve şablon (`{no}`) hedef OLAMAZ.
 */
export function adresKumeleri(adres) {
  const tum = new Set()
  const yayinda = new Set()
  const ekle = (uc, yayindaMi) => {
    for (const dil of DILLER) {
      const a = uc[dil]
      if (typeof a !== 'string') continue
      tum.add(a)
      if (yayindaMi && !a.includes('{')) yayinda.add(a)
    }
  }
  for (const uc of Object.values(adres.kok)) ekle(uc, true)
  for (const uc of Object.values(adres.kategori)) ekle(uc, true)
  const modelSayisi = {}
  for (const uc of Object.values(adres.model)) modelSayisi[uc.aile] = (modelSayisi[uc.aile] ?? 0) + 1
  const seriModeli = (kimlik) => modelSayisi[kimlik] ?? 0
  for (const uc of Object.values(adres.aileSayfa)) ekle(uc, uc.seriler.reduce((n, s) => n + seriModeli(s), 0) > 0)
  for (const [kimlik, uc] of Object.entries(adres.aile)) ekle(uc, uc.sayfa !== false && seriModeli(kimlik) > 0)
  for (const uc of Object.values(adres.model)) ekle(uc, true)
  for (const uc of Object.values(adres.uygulama.mekan)) ekle(uc, uc.yonlen === undefined)
  for (const uc of Object.values(adres.uygulama.bina)) ekle(uc, true)
  for (const uc of Object.values(adres.marka)) ekle(uc, true)
  for (const uc of Object.values(adres.rehber)) ekle(uc, true)
  for (const uc of Object.values(adres.sabit)) ekle(uc, true)
  for (const uc of SITE_EKI_HEDEFLERI) ekle(uc, true)
  return { tum, yayinda }
}

/** `#parça`yı atar; atılan varsa sayılır (haritada `#` yasak, A7). */
function parcaAt(hedef) {
  const i = hedef.indexOf('#')
  return i === -1 ? { hedef, atildi: false } : { hedef: hedef.slice(0, i), atildi: true }
}

function sirala(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

/**
 * Karar girdisinin hedefini çözer: `hedef` sabitse aynen, `aile` verilmişse prototipteki seri adresinden (anahtarın dili).
 * İkisi birden ya da hiçbiri yoksa, kimlik prototipte yoksa ya da o dilde adres yoksa durur (bayat karar sessiz kalmaz).
 */
export function kararHedefiCoz(girdi, adres) {
  const sabit = typeof girdi.hedef === 'string'
  const aileli = typeof girdi.aile === 'string'
  if (sabit === aileli) throw new Error(`karar girdisi: hedef ya da aile alanından tam biri olmalı: ${girdi.eski}`)
  if (sabit) return girdi
  const dil = dilOnekiOf(girdi.eski)
  const uc = adres.aile?.[girdi.aile]
  if (uc === undefined) throw new Error(`karar girdisi: seri kimliği prototipte yok: ${girdi.eski} -> ${girdi.aile}`)
  const hedef = dil === null ? undefined : uc[dil]
  if (typeof hedef !== 'string') throw new Error(`karar girdisi: seri ${girdi.aile} için ${dil ?? 'dilsiz'} adres yok: ${girdi.eski}`)
  return { ...girdi, hedef }
}

/**
 * Saf birleştirme. Girdi ham kaynak nesneleridir (dosya okuma yok); çıktı harita + GONE + bekleyen listeler + sayımlar.
 * Karar girdisinde hedef `hedef` (sabit adres) ya da `aile` (seri kimliği) ile verilir; bkz. `kararHedefiCoz`.
 * @param {{adres: object, urn: Array<Record<string,string>>, alt263: Array<Record<string,string>>, eslesmeyen: Array<{yol: string, neden: string}>, siteHaritasi: string[], kararGirdileri?: ReadonlyArray<{eski: string, hedef?: string, aile?: string, dayanak: string}>, goneGirdileri?: ReadonlyArray<{eski: string, dayanak: string}>}} girdi
 */
export function haritaKur(girdi) {
  const { adres, urn, alt263, eslesmeyen, siteHaritasi, kararGirdileri = KARAR_GIRDILERI, goneGirdileri = GONE_GIRDILERI } = girdi
  const { tum, yayinda } = adresKumeleri(adres)
  const kararHaritasi = new Map(kararGirdileri.map((g) => [g.eski, kararHedefiCoz(g, adres)]))
  const kararKullanilan = new Set()
  const goneHaritasi = new Map(goneGirdileri.map((g) => [g.eski, g]))
  const goneKullanilan = new Set()

  // --- ham adaylar -------------------------------------------------------------------------------------------------
  const aday = new Map() // eski -> { adres: [], alt263: [], alt263Bos: [], urn308: [], urn410: [], eslesmeyen: [] }
  const al = (eski) => {
    let k = aday.get(eski)
    if (k === undefined) {
      k = { adres: [], alt263: [], alt263Bos: [], urn308: [], urn410: false, eslesmeyen: false }
      aday.set(eski, k)
    }
    return k
  }

  let parcaAtilan = 0
  const yonlenSabit = Array.isArray(adres.yonlenSabit) ? adres.yonlenSabit : []
  for (const cift of yonlenSabit) {
    const [eski, yeni] = cift
    const { hedef, atildi } = parcaAt(yeni)
    if (atildi) parcaAtilan++
    al(eski).adres.push(hedef)
  }

  let urnSorgulu = 0
  let urn410 = 0
  let urn308 = 0
  for (const s of urn) {
    if (s.eski.includes('?')) {
      urnSorgulu++
      continue
    }
    if (s.kod === '410') {
      urn410++
      al(s.eski).urn410 = true
    } else if (s.kod === '308') {
      urn308++
      al(s.eski).urn308.push({ hedef: s.yeni, gecici: /\[gecici\]/.test(s.not ?? '') })
    } else {
      throw new Error(`URN-157: bilinmeyen kod ${s.kod} (${s.eski})`)
    }
  }

  let alt263Sorgulu = 0
  for (const s of alt263) {
    const eski = s['canlı_adres']
    if (eski.includes('?')) {
      alt263Sorgulu++
      continue
    }
    const yeni = s['yeni_adres']
    const karar = /karar gerek/.test(s['öneri'])
    const turNo = s['tür']
    if (yeni === '') al(eski).alt263Bos.push({ karar, tur: turNo, altTur: s['alt_tür'] })
    else al(eski).alt263.push({ hedef: yeni, karar: karar && (turNo === '2' || turNo === '3'), tur: turNo })
  }

  for (const e of eslesmeyen) al(e.yol).eslesmeyen = true

  // --- URN-157 bayat hedef güncellemesi -----------------------------------------------------------------------------
  // Bayat hedef T_eski için ALT-263 aynı eski adreslerde tek bir T_yeni gösteriyorsa, aynı T_eski'yi taşıyan öteki URN-157
  // satırları (takma ad gibi aynı varlığın adları) da T_yeni olur. Birden çok T_yeni ya da hiç yoksa dokunulmaz.
  const yeniAdlar = new Map()
  for (const [, k] of aday) {
    const gecerliAlt = k.alt263.find((a) => !a.karar && yayinda.has(a.hedef))
    if (gecerliAlt === undefined) continue
    for (const { hedef: eskiHedef } of k.urn308) {
      if (yayinda.has(eskiHedef) || eskiHedef === gecerliAlt.hedef) continue
      const set = yeniAdlar.get(eskiHedef) ?? new Set()
      set.add(gecerliAlt.hedef)
      yeniAdlar.set(eskiHedef, set)
    }
  }
  const hedefGuncelleme = new Map()
  for (const [eskiHedef, set] of yeniAdlar) if (set.size === 1) hedefGuncelleme.set(eskiHedef, [...set][0])

  // --- karar ---------------------------------------------------------------------------------------------------------
  const satirlar = []
  const gone = []
  const karar = []
  const hedefsiz = []
  const catismalar = []
  const yeniAdresleCakisan = []
  let guncellenen = 0
  let gecici = 0
  let vitrinDisiAnahtar = 0
  let eskiUygulamaAnahtar = 0
  let oturumKaynakEngellenen = 0
  const kaynakSayisi = { karar: 0, adres: 0, alt263: 0, urn157: 0 }
  const goneKaynakSayisi = { karar: 0, urn157: 0 }
  const hedefsizNedenSayisi = {}

  const anahtarlar = [...aday.keys()].sort(sirala)
  for (const eski of anahtarlar) {
    const k = aday.get(eski)
    if (tum.has(eski)) {
      yeniAdresleCakisan.push(eski)
      continue
    }
    const kararGirdisi = kararHaritasi.get(eski)
    const yasakKok = yasakKokNedeni(eski)
    const goneGirdisi = goneHaritasi.get(eski)
    if (goneGirdisi !== undefined) {
      // Sahibinin açık 410 kararı: kaynaktaki hedeflerin hepsinden önce gelir, ama haritayla ve yasak kökle çakışamaz.
      if (kararGirdisi !== undefined) throw new Error(`gone girdisi karar girdisiyle çakışıyor: ${eski}`)
      if (yasakKok !== null) throw new Error(`gone girdisi yasak kökte (${yasakKok}) olamaz: ${eski}`)
      if (!ANAHTAR.test(eski)) throw new Error(`gone anahtarı biçime uymuyor: ${JSON.stringify(eski)}`)
      goneKullanilan.add(eski)
      gone.push([eski, 'karar'])
      goneKaynakSayisi.karar++
      continue
    }
    const bekleyen = kararGirdisi === undefined ? k.alt263.find((a) => a.karar) : undefined
    if (bekleyen !== undefined) {
      karar.push([eski, bekleyen.hedef, 'alt263-karar-gerek'])
      continue
    }
    const dil = dilOnekiOf(eski)
    const geceriMi = (hedef) => yayinda.has(hedef) && hedef !== eski && (dil === null || dilOnekiOf(hedef) === dil)
    const adaylar = []
    if (kararGirdisi !== undefined) {
      if (!geceriMi(kararGirdisi.hedef)) throw new Error(`karar girdisi: hedef yayında bir adres değil: ${eski} -> ${kararGirdisi.hedef}`)
      adaylar.push({ kaynak: 'karar', hedef: kararGirdisi.hedef })
    }
    for (const h of k.adres) adaylar.push({ kaynak: 'adres', hedef: h })
    // `gecici`: hedef Design'da henüz karşılık bulmamış, en yakın sayfa yazılmış (ALT-263 tür 1, URN-157 `[gecici]`).
    for (const a of k.alt263) adaylar.push({ kaynak: 'alt263', hedef: a.hedef, gecici: a.tur === '1' })
    for (const { hedef: h, gecici } of k.urn308) {
      const guncel = hedefGuncelleme.get(h)
      adaylar.push(
        guncel !== undefined ? { kaynak: 'urn157', hedef: guncel, gecici, guncellendi: true } : { kaynak: 'urn157', hedef: h, gecici },
      )
    }
    const secilen = KAYNAK_ONCELIGI.map((kaynak) => adaylar.find((c) => c.kaynak === kaynak && geceriMi(c.hedef))).find(
      (c) => c !== undefined,
    )
    if (secilen !== undefined && yasakKok !== null) {
      // Yeni sitenin panel köküdür ya da eski uygulamada yaşar (admin): hedefi olsa bile anahtar OLAMAZ.
      if (secilen.kaynak === 'karar') throw new Error(`karar girdisi yasak kökte (${yasakKok}) anahtar olamaz: ${eski}`)
      hedefsiz.push([eski, yasakKok])
      hedefsizNedenSayisi[yasakKok] = (hedefsizNedenSayisi[yasakKok] ?? 0) + 1
      if (yasakKok === 'vitrin-disi-kok') vitrinDisiAnahtar++
      else eskiUygulamaAnahtar++
      continue
    }
    if (secilen !== undefined && OTURUM.test(eski) && secilen.kaynak !== 'karar') {
      // Oturum yolu yalnız sahibinin açık kararıyla haritaya girer: kaynak satırı callback/confirm gibi yaşayan bir route
      // handler'ı vitrine yönlendirebilir (rota tablosu app/[lang]/auth/** görmez).
      hedefsiz.push([eski, 'vrp36-bekliyor'])
      hedefsizNedenSayisi['vrp36-bekliyor'] = (hedefsizNedenSayisi['vrp36-bekliyor'] ?? 0) + 1
      oturumKaynakEngellenen++
      continue
    }
    if (secilen !== undefined) {
      if (!ANAHTAR.test(eski)) throw new Error(`harita anahtarı biçime uymuyor: ${JSON.stringify(eski)}`)
      if (secilen.kaynak === 'karar') kararKullanilan.add(eski)
      satirlar.push([eski, secilen.hedef, secilen.kaynak])
      kaynakSayisi[secilen.kaynak]++
      if (secilen.guncellendi === true) guncellenen++
      if (secilen.gecici === true) gecici++
      const farkli = [...new Set(adaylar.filter((c) => geceriMi(c.hedef) && c.hedef !== secilen.hedef).map((c) => c.hedef))]
      if (farkli.length > 0) catismalar.push([eski, secilen.hedef, farkli.join(',')])
      continue
    }
    // Saf URN-157 410'u: başka hiçbir kaynak bir şey demiyorsa gerçekten kalkmıştır (ALT-263 "karar gerek" diyen satır GONE olmaz;
    // oturum yolu da olmaz: giriş/kayıt/şifre yüzeyinin yeni adresini VRP-36 verecek, 410 yazılmaz).
    const saf410 = k.urn410 && k.alt263Bos.length === 0 && k.alt263.length === 0 && k.adres.length === 0 && k.urn308.length === 0 && !k.eslesmeyen
    if (saf410 && yasakKok === null && !OTURUM.test(eski) && ANAHTAR.test(eski)) {
      gone.push([eski, 'urn157'])
      goneKaynakSayisi.urn157++
      continue
    }
    const nedenler = []
    if (k.urn410) nedenler.push('urn157-410')
    if (k.alt263Bos.length > 0) nedenler.push(k.alt263Bos.some((b) => b.karar) ? 'alt263-prototipte-yok-karar-gerek' : 'alt263-prototipte-yok')
    if (k.urn308.length > 0 || k.alt263.length > 0 || k.adres.length > 0) nedenler.push('hedef-bayat')
    if (k.eslesmeyen) nedenler.push('urn157-eslesmeyen')
    // Oturum yolları: yeni adresi VRP-36 verecek; 410 DEĞİL, adres.json gelince betik yeniden koşulur.
    const neden = OTURUM.test(eski) ? 'vrp36-bekliyor' : nedenler.length > 0 ? nedenler.join('+') : 'kaynakta-hedef-yok'
    hedefsiz.push([eski, neden])
    hedefsizNedenSayisi[neden] = (hedefsizNedenSayisi[neden] ?? 0) + 1
  }

  for (const g of kararGirdileri) {
    if (!kararKullanilan.has(g.eski)) {
      throw new Error(`karar girdisi haritaya girmedi (anahtar kaynaklarda yok ya da yeni sitenin adresi): ${g.eski}`)
    }
  }
  for (const g of goneGirdileri) {
    if (!goneKullanilan.has(g.eski)) {
      throw new Error(`gone girdisi uygulanmadı (anahtar kaynaklarda yok ya da yeni sitenin adresi): ${g.eski}`)
    }
  }

  // --- canlı site haritası kapsamı -----------------------------------------------------------------------------------
  const haritaKumesi = new Set(satirlar.map((s) => s[0]))
  const kararKumesi = new Set(karar.map((s) => s[0]))
  const hedefsizKumesi = new Set(hedefsiz.map((s) => s[0]))
  const goneKumesi = new Set(gone.map((s) => s[0]))
  const kapsam = { harita: 0, gone: 0, 'yeni-adres-ayni-yol': 0, karar: 0, hedefsiz: 0 }
  const eksik = []
  for (const yol of siteHaritasi) {
    if (haritaKumesi.has(yol)) kapsam.harita++
    else if (goneKumesi.has(yol)) kapsam.gone++
    else if (tum.has(yol) || DILLER.some((dil) => yol === `/${dil}`)) kapsam['yeni-adres-ayni-yol']++ // `/tr`: ana sayfa (tohumda kök kaydı yok)
    else if (kararKumesi.has(yol)) kapsam.karar++
    else if (hedefsizKumesi.has(yol)) kapsam.hedefsiz++
    else eksik.push(yol)
  }

  // --- adres.json sayımları ------------------------------------------------------------------------------------------
  const yeniKimlikKayitlari = Object.values(adres.aile).filter((u) => Array.isArray(u.yeniKimlik)).length
  const eskiAdAlani = taraEskiAdAlani(adres)

  const ozet = {
    kaynaklar: {
      // Anahtar adı `prototip` (`adres` DEĞİL): depo döküm kapısı (R1) JSON'daki `adres` etiketini kişisel alan sayar.
      prototip: {
        yonlenSabit: yonlenSabit.length,
        yonlenSabitParcaAtilan: parcaAtilan,
        yeniKimlikKaydi: yeniKimlikKayitlari,
        ceviriSku: Object.keys(adres.cevir ?? {}).length,
        sorun: Array.isArray(adres.sorun) ? adres.sorun.length : 0,
        sayimYonlendirme: adres._sayim?.yonlendirme ?? null,
        vrp37EskiAdAlani: eskiAdAlani.vrp37,
        eskiAlanKimligi: eskiAdAlani.eskiAlan,
      },
      urn157: { satir: urn.length, sorgulu: urnSorgulu, kod308: urn308, kod410: urn410, tarih: KAYNAK_TARIHLERI.urn157 },
      alt263: { satir: alt263.length, sorgulu: alt263Sorgulu, tarih: KAYNAK_TARIHLERI.alt263 },
      siteHaritasi: { yolSayisi: siteHaritasi.length, tarih: KAYNAK_TARIHLERI.siteHaritasiOnGoruntusu },
    },
    sayimlar: {
      harita: satirlar.length,
      haritaKaynaga: kaynakSayisi,
      haritaDile: {
        tr: satirlar.filter((s) => s[0].startsWith('/tr/')).length,
        en: satirlar.filter((s) => s[0].startsWith('/en/')).length,
      },
      urn157HedefiGuncellenen: guncellenen,
      geciciHedefli: gecici,
      gone: gone.length,
      goneKaynaga: goneKaynakSayisi,
      karar: karar.length,
      hedefsiz: hedefsiz.length,
      hedefsizNedene: Object.fromEntries(Object.entries(hedefsizNedenSayisi).sort(([a], [b]) => sirala(a, b))),
      yeniAdresleCakisanAnahtar: yeniAdresleCakisan.length,
      vitrinDisiKokAnahtar: vitrinDisiAnahtar,
      eskiUygulamaKokAnahtar: eskiUygulamaAnahtar,
      oturumKaynakHedefiEngellenen: oturumKaynakEngellenen,
      kaynakCatismasi: catismalar.length,
    },
    // Anahtara göre sıralı (kararlı çıktı; kapı testi haritadaki 'karar' satırlarıyla aynı sırada karşılaştırır).
    kararGirdileri: [...kararHaritasi.values()]
      .map((g) => ({ eski: g.eski, hedef: g.hedef, dayanak: g.dayanak }))
      .sort((a, b) => sirala(a.eski, b.eski)),
    goneGirdileri: goneGirdileri.map((g) => ({ eski: g.eski, dayanak: g.dayanak })).sort((a, b) => sirala(a.eski, b.eski)),
    siteHaritasiKapsami: { ...kapsam, eksik: eksik.length },
  }
  return { satirlar, gone, karar, hedefsiz, catismalar, yeniAdresleCakisan, eksik, ozet }
}

/**
 * Prototipteki "eski ad" alanları: VRP-37 (iptal edildi, OPS 11 Aralık) alanı kullanılmaz; kaç tane olduğu sayılır.
 * `eski_alan` başka şeydir (uygulama alanının eski kimliği, adres değil); ayrı sayılır.
 */
function taraEskiAdAlani(adres) {
  const sonuc = { vrp37: 0, eskiAlan: 0 }
  const gez = (o) => {
    if (Array.isArray(o)) o.forEach(gez)
    else if (o !== null && typeof o === 'object') {
      for (const [k, v] of Object.entries(o)) {
        if (k === 'eski_alan') sonuc.eskiAlan++
        else if (/^(?:eski|onceki)(?:Ad|Adi|Slug|Seri|Kimlik)?$/i.test(k)) sonuc.vrp37++
        gez(v)
      }
    }
  }
  gez(adres)
  return sonuc
}

// --- çıktı yazımı -----------------------------------------------------------------------------------------------------

function tirnakla(dizge) {
  if (!GUVENLI_PARCA.test(dizge) || dizge.includes("'") || dizge.includes('\\')) {
    throw new Error(`çıktıya yazılamayan dizge: ${JSON.stringify(dizge)}`)
  }
  return `'${dizge}'`
}

export function haritaMetni(satirlar) {
  const govde = satirlar.map(([eski, yeni, kaynak]) => `  [${tirnakla(eski)}, ${tirnakla(yeni)}, ${tirnakla(kaynak)}],`).join('\n')
  return `/**
 * ÜRETİLMİŞ DOSYA, elle düzenlenmez: \`node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv>\`.
 * Eski adres -> yeni adres 308 haritası (ALT-261 Dalga 0 parça E). Anahtar: dil önekli eski yol (sorgu ve sondaki \`/\` yok);
 * hedef: yeni sitenin yayında bir adresi, sorgusuz (adres şeması A7). Üç kaynak ve öncelik sırası: betiğin başlığı.
 * Kapı: INV-ADRES-HARITA-1 (\`harita.test.ts\`). Sayılar ve kaynak özetleri: \`kaynak-ozeti.json\`.
 */
export type HaritaKaynagi = 'karar' | 'adres' | 'alt263' | 'urn157'
export type HaritaSatiri = readonly [eski: string, yeni: string, kaynak: HaritaKaynagi]

export const HARITA_SATIRLARI: readonly HaritaSatiri[] = [
${govde}
]
`
}

export function goneMetni(gone) {
  const govde = gone.map(([eski, kaynak]) => `  [${tirnakla(eski)}, ${tirnakla(kaynak)}],`).join('\n')
  return `/**
 * ÜRETİLMİŞ DOSYA, elle düzenlenmez: \`node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv>\`.
 * Kalıcı olarak kalkmış eski adresler (ALT-261 Dalga 0 parça E): \`proxy.ts\` bunlara 410 verir. Anahtar haritayla aynı biçimde
 * (dil önekli, sorgusuz, sondaki \`/\` yok); hedefi yoktur. Harita ile kesişemez, \`/admin/**\` (eski uygulama) buraya girmez.
 * Kaynaklar: 'urn157' (URN-157'de 410 ve başka kaynak yok), 'karar' (\`GONE_GIRDILERI\`). Kapı: INV-ADRES-HARITA-1.
 */
export type GoneKaynagi = 'karar' | 'urn157'
export type GoneSatiri = readonly [eski: string, kaynak: GoneKaynagi]

export const GONE_SATIRLARI: readonly GoneSatiri[] = [
${govde}
]
`
}

export function bekleyenlerMetni(karar, hedefsiz) {
  const kararGovde = karar.map(([eski, aday, neden]) => `  [${tirnakla(eski)}, ${tirnakla(aday)}, ${tirnakla(neden)}],`).join('\n')
  const hedefsizGovde = hedefsiz.map(([eski, neden]) => `  [${tirnakla(eski)}, ${tirnakla(neden)}],`).join('\n')
  return `/**
 * ÜRETİLMİŞ DOSYA, elle düzenlenmez (\`scripts/yonlendirme-uret.mjs\`). Haritaya GİRMEYEN eski adresler.
 * - KARAR_BEKLIYOR: [eski, aday hedef, neden]. Aday hedef bir öneridir, karar gelene dek yönlendirme YOK.
 * - HEDEFSIZ: [eski, neden]. Neden kodları: urn157-410 (URN-157'de 410 ama başka kaynak da konuşuyor; saf 410 GONE'a gider),
 *   alt263-prototipte-yok (prototipte karşılığı yok), alt263-prototipte-yok-karar-gerek, hedef-bayat (kaynak hedefi güncel
 *   adreslerde yok), urn157-eslesmeyen (URN-157 eslesmeyen.txt), vitrin-disi-kok (anahtar yeni sitenin panel kökünde: hedefi
 *   olsa da anahtar olamaz), eski-uygulama-kok (anahtar eski uygulamada yaşayan admin kökünde), vrp36-bekliyor (oturum
 *   adresi: yeni adresi VRP-36 verecek, haritaya yalnız karar girdisiyle girer; 410 DEĞİL), kaynakta-hedef-yok.
 */
export type KararBekleyen = readonly [eski: string, adayHedef: string, neden: string]
export type HedefsizAdres = readonly [eski: string, neden: string]

export const KARAR_BEKLIYOR: readonly KararBekleyen[] = [
${kararGovde}
]

export const HEDEFSIZ: readonly HedefsizAdres[] = [
${hedefsizGovde}
]
`
}

export function ozetMetni(ozet, cikti) {
  return `${JSON.stringify({ _not: 'ÜRETİLMİŞ DOSYA (scripts/yonlendirme-uret.mjs); elle düzenlenmez. Kaynak sha256 değerleri LF satır sonuyla hesaplanır.', ...ozet, cikti }, null, 2)}\n`
}

// --- dosya girişi / çıkışı --------------------------------------------------------------------------------------------

function oku(yol) {
  if (!existsSync(yol)) throw new Error(`kaynak yok: ${yol}`)
  return readFileSync(yol, 'utf8')
}

function argDegeri(argv, ad, ortam) {
  const i = argv.indexOf(ad)
  if (i !== -1) return argv[i + 1]
  return process.env[ortam]
}

/** Kaynakları okur, üretir, çıktı metinlerini döndürür (yazmaz). */
export function uret({ adresYolu, alt263Yolu, urnKlasoru = URN_KLASORU }) {
  const adresMetni = oku(adresYolu)
  const alt263Metni = oku(alt263Yolu)
  const urnMetni = oku(path.join(urnKlasoru, 'eski-yeni.csv'))
  const eslesmeyenMetni = oku(path.join(urnKlasoru, 'eslesmeyen.txt'))
  const siteHaritasiMetni = oku(path.join(urnKlasoru, 'canli-site-haritasi-2026-12-10.txt'))

  const adres = JSON.parse(adresMetni)
  const urn = csvNesneleri(urnMetni, ['eski', 'yeni', 'kod', 'tur', 'kaynak'], 'URN-157 eski-yeni.csv')
  const alt263 = csvNesneleri(alt263Metni, ['tür', 'alt_tür', 'canlı_adres', 'yeni_adres', 'öneri'], 'ALT-263 tablosu')
  const eslesmeyen = satirSonuLF(eslesmeyenMetni)
    .split('\n')
    .filter((s) => s.trim() !== '')
    .map((s) => {
      const [yol = '', , neden = ''] = s.split('\t')
      return { yol, neden }
    })
  const siteHaritasi = satirSonuLF(siteHaritasiMetni)
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s !== '')

  const sonuc = haritaKur({ adres, urn, alt263, eslesmeyen, siteHaritasi })
  const harita = haritaMetni(sonuc.satirlar)
  const gone = goneMetni(sonuc.gone)
  const bekleyenler = bekleyenlerMetni(sonuc.karar, sonuc.hedefsiz)
  const ozet = {
    ...sonuc.ozet,
    kaynaklar: {
      prototip: { ...sonuc.ozet.kaynaklar.prototip, dosya: ADRES_DOSYASI, sha256: ozetle(adresMetni) },
      urn157: { ...sonuc.ozet.kaynaklar.urn157, dosya: 'docs/plans/rec-300-adres-esleme/eski-yeni.csv', sha256: ozetle(urnMetni) },
      alt263: { ...sonuc.ozet.kaynaklar.alt263, dosya: 'alt263-cekisme-tablosu.csv (depo dışı; tıklama sütunları depoya girmez)', sha256: ozetle(alt263Metni) },
      siteHaritasi: {
        ...sonuc.ozet.kaynaklar.siteHaritasi,
        dosya: 'docs/plans/rec-300-adres-esleme/canli-site-haritasi-2026-12-10.txt',
        sha256: ozetle(siteHaritasiMetni),
      },
    },
  }
  const cikti = { 'harita.ts': ozetle(harita), 'gone.ts': ozetle(gone), 'bekleyenler.ts': ozetle(bekleyenler) }
  return {
    sonuc,
    dosyalar: { 'harita.ts': harita, 'gone.ts': gone, 'bekleyenler.ts': bekleyenler, 'kaynak-ozeti.json': ozetMetni(ozet, cikti) },
  }
}

function ana(argv) {
  const kaynakKoku = argDegeri(argv, '--kaynak', 'VENTHUB_ADRES_KAYNAK')
  const alt263Yolu = argDegeri(argv, '--alt263', 'VENTHUB_ALT263_TABLO')
  if (kaynakKoku === undefined || alt263Yolu === undefined) {
    process.stderr.write('Kullanım: node apps/site/scripts/yonlendirme-uret.mjs --kaynak <prototip kökü> --alt263 <csv> [--kontrol]\n')
    return 2
  }
  const { sonuc, dosyalar } = uret({ adresYolu: path.join(kaynakKoku, ADRES_DOSYASI), alt263Yolu })
  if (argv.includes('--kontrol')) {
    const farkli = Object.entries(dosyalar).filter(([ad, metin]) => {
      const yol = path.join(CIKTI_KLASORU, ad)
      return !existsSync(yol) || satirSonuLF(readFileSync(yol, 'utf8')) !== metin
    })
    if (farkli.length > 0) {
      process.stderr.write(`FARKLI: ${farkli.map(([ad]) => ad).join(', ')} (betiği --kontrol olmadan koşturun)\n`)
      return 1
    }
    process.stdout.write(`Tamam: çıktı kaynaklarla bayt bayt aynı (harita ${sonuc.satirlar.length} satır).\n`)
    return 0
  }
  for (const [ad, metin] of Object.entries(dosyalar)) writeFileSync(path.join(CIKTI_KLASORU, ad), metin, 'utf8')
  process.stdout.write(`${JSON.stringify(sonuc.ozet, null, 2)}\n`)
  if (sonuc.eksik.length > 0) process.stdout.write(`UYARI: site haritasında karşılığı olmayan ${sonuc.eksik.length} adres: ${sonuc.eksik.join(' ')}\n`)
  return 0
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = ana(process.argv.slice(2))
}
