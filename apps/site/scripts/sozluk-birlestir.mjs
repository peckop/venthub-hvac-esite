/**
 * ALT-261 Dalga 0, parça B: yeni sitenin BİRLEŞİK sözlüğünü üretir.
 * Cetvel: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.3 ve §2.7 (geçici cetvel), docs/standards/i18n-localization-standard.md,
 * CLAUDE.md kural 7.
 *
 * Kural (§2.7 + K12 kararı, OPS 11 Aralık 2026):
 *   1. Panel sözlüğü ESASTIR (TR: sozluk-s5 + sozluk-ek, ek kazanır; EN: tek dosya sozluk.en.json).
 *   2. Yalnız vitrinde bulunan anahtarlar eklenir (vitrinin s5 + ek birleşimi, ek kazanır).
 *   3. İki tarafta da olup değeri FARKLI olan anahtarda PANEL değeri kalır; k12-kararlar.json'un `vitrin` listesindeki
 *      anahtarlarda (ziyaretçinin ya da müşterinin gördüğü metin, ALT-328) VİTRİN değeri kazanır. Çakışma kümesi
 *      kayıtla BİREBİR karşılaştırılır: kayıtta olmayan çakışma hatadır, hiçbir dosya yazılmaz.
 *   4. Alt çizgi önekli anahtarlar (_damga, _not, _eksik, _not.kat) kaynak damgasıdır, metin değildir; çıktıya girmez.
 *   5. Anahtar yapısı kaynaktaki gibi DÜZ kalır (anahtarlar "tx.incele" gibi noktalı, değerler dizgi). İç içe nesneye
 *      çevrilmez: kaynakta anahtarlar cümle olabilir ("js.Hesap oluşturursanız ... yeterli.") ve nokta ayırıcı değildir.
 *   6. Çıktı anahtarları UTF-16 kod birimi sırasıyla sıralanır (dile bağlı sıralama YOK); değerlere dokunulmaz
 *      (kırpma, Unicode normalleştirme, İ/I dönüşümü yok); satır sonu LF, BOM yok.
 *   7. Çıktı TypeScript modülüdür (tr.ts, en.ts), JSON değil: depo döküm kapısı (R1) düz JSON sözlüğündeki etiket
 *      anahtarlarını kişisel alan sayar; eski sitenin sözlükleri de .ts'dir. Kapı gevşetilmedi.
 *   8. ÇIKARILAN ANAHTARLAR (STS-30): prototipte olup yeni sitenin sözlüğüne ALINMAYAN anahtarlar `cikarilan-anahtarlar.json`
 *      kaydındadır; birleştirmeden sonra iki dilden de düşürülür. Prototip kaynağı depoda olmadığı için metin kaynaktan
 *      silinemez; kayıt, yeniden üretimin düşürdüğü anahtarı geri getirmemesini sağlar. Her satır düşürdüğü kaynak değeri
 *      taşır: anahtar kaynakta yoksa ya da değeri değişmişse, K12 çakışma ya da vitrine özgü kümesindeyse betik hata verir.
 *
 * Kullanım (kaynak klasörü CI'da YOK; betik yerelde, prototip kopyasıyla koşar):
 *   node apps/site/scripts/sozluk-birlestir.mjs --kaynak C:/tmp/ops653/site            # yazar
 *   node apps/site/scripts/sozluk-birlestir.mjs --kaynak C:/tmp/ops653/site --kontrol  # yazmaz; çıktıyla bayt bayt kıyaslar
 * Kaynak klasörü VENTHUB_SOZLUK_KAYNAK ortam değişkeninden de gelir.
 *
 * Çıktılar (apps/site/i18n/sozluk/): tr.ts, en.ts, kaynak-ozeti.json (kaynak sha256 + sayımlar + K12 satırları;
 * CI'da kaynak olmadığı için kapı testi bu özete bakar). Saf işlevler dışa açıktır; kapı testi onları sınar.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/** Kaynak dosyalar, prototip kök klasörüne göre. Sıra önemlidir: aynı dilde sonraki dosya öncekinin üstüne yazar. */
export const KAYNAK_DOSYALARI = Object.freeze({
  'panel.tr.s5': 'panel/assets/ornek/sozluk-s5.tr.json',
  'panel.tr.ek': 'panel/assets/ornek/sozluk-ek.tr.json',
  'panel.en': 'panel/assets/ornek/sozluk.en.json',
  'vitrin.tr.s5': 'vitrin/assets/ornek/sozluk-s5.tr.json',
  'vitrin.tr.ek': 'vitrin/assets/ornek/sozluk-ek.tr.json',
  'vitrin.en.s5': 'vitrin/assets/ornek/sozluk-s5.en.json',
  'vitrin.en.ek': 'vitrin/assets/ornek/sozluk-ek.en.json',
  // TSR-265: panel/ klasörü eskidir (9 Aralık); bazı modüller yalnız stok/ klasöründe (15 Aralık). Yalnız STOK_ONEKLERI alınır.
  'stok.tr.ek': 'stok/assets/ornek/sozluk-ek.tr.json',
  'stok.en': 'stok/assets/ornek/sozluk.en.json',
  // ALT-463 (OPS, 26 Aralık): servis/ klasöründen YALNIZ SERVIS_ANAHTARLARI alınır (TR: ek dosyası, EN: sozluk.en.json).
  'servis.tr.ek': 'servis/assets/ornek/sozluk-ek.tr.json',
  'servis.en': 'servis/assets/ornek/sozluk.en.json',
})

/**
 * ALT-463 (TSR-285 panel menüsü): servis/ kaynağından alınan anahtarlar, ADLA (önek değil, bütün klasör açılmaz). Sonraki ihtiyaçta
 * satır eklenir. Kural stok ile aynı: panel/vitrin/stok kaynağında da varsa ve metni FARKLIysa betik durur; aynıysa yok sayılır;
 * kaynakta (TR ya da EN) bulunmayan adlı anahtar hatadır (sessizce atlanmaz).
 */
export const SERVIS_ANAHTARLARI = Object.freeze([
  'pn.firsatlar',
  'pn.ay-eposta',
  'pn.ay-onay-kural',
  'pn.ay-ortak',
  'ik.dizin-baslik',
  'ik.dizin-alt',
  'ik.dizin-not',
  'ma.yetki-firma-not',
  // ALT-477: ürün kartı Barkod alanı "?" yardımı (prototipte yd.barkod; servis, stok, satis, cari kopyalarında aynı metin)
  'yd.barkod',
  // URN-413 B (Ortak listeler, OPS 26 Aralık): Ayar yedeği menü satırı (yalnız super_admin) ve telefondaki "Yedeği indir" kartının açıklaması.
  'pn.ayar-yukle',
  'bk.yd-indir',
])

/** Ham kaynak nesnesinden yalnız verilen ADLI anahtarları alır; adlı anahtar kaynakta yoksa hata verir (yeni nesne döner). */
export function anahtarSec(nesne, adlar, etiket) {
  if (nesne === null || typeof nesne !== 'object' || Array.isArray(nesne)) throw new Error('anahtar süzgeci: kök bir nesne olmalı')
  const eksik = adlar.filter((ad) => !Object.prototype.hasOwnProperty.call(nesne, ad))
  if (eksik.length) throw new Error(`${etiket}: adlı anahtar kaynakta yok (${eksik.length}): ${eksik.join(', ')}`)
  return Object.fromEntries(adlar.map((ad) => [ad, nesne[ad]]))
}

/**
 * TSR-265 (OPS onayı, 25 Aralık): stok/ klasöründen YALNIZ bu önekli anahtarlar alınır; öteki hiçbir anahtara dokunulmaz.
 * Sonraki modülde satır eklemek yeter. Kural: aynı anahtar panel ya da vitrin kaynağında da varsa ve metni FARKLIysa betik
 * durur ve farkları listeler (sessizce ezilmez); metni aynıysa yok sayılır. pi. = Ürün ilişkileri (URN-383), ol. = Ortak listeler
 * (Ölçü birimleri dahil).
 */
export const STOK_ONEKLERI = Object.freeze(['pi.', 'ol.', 'seo.', 'yon.'])

/** Ham kaynak nesnesinden yalnız verilen önekli, meta olmayan anahtarları alır (yeni nesne döner). */
export function onekFiltrele(nesne, onekler) {
  if (nesne === null || typeof nesne !== 'object' || Array.isArray(nesne)) throw new Error('önek süzgeci: kök bir nesne olmalı')
  return Object.fromEntries(Object.entries(nesne).filter(([anahtar]) => !metaMi(anahtar) && onekler.some((onek) => anahtar.startsWith(onek))))
}

const BU_KLASOR = path.dirname(fileURLToPath(import.meta.url))
export const CIKTI_KLASORU = path.resolve(BU_KLASOR, '../i18n/sozluk')
export const K12_DOSYASI = path.join(CIKTI_KLASORU, 'k12-kararlar.json')
export const CIKARILAN_DOSYASI = path.join(CIKTI_KLASORU, 'cikarilan-anahtarlar.json')

export function satirSonuLF(metin) {
  return metin.replace(/\r\n/g, '\n')
}

/** sha256 (hex), satır sonu LF'ye çevrildikten sonra: Windows checkout'u CRLF verse de özet değişmez. */
export function ozetle(metin) {
  return createHash('sha256').update(satirSonuLF(metin), 'utf8').digest('hex')
}

/** Alt çizgi önekli anahtar kaynak damgasıdır (_damga, _not, _eksik, _not.kat), sözlük metni değildir. */
export function metaMi(anahtar) {
  return anahtar.startsWith('_')
}

/** UTF-16 kod birimi sırası: dile ve ortama bağlı değildir (localeCompare KULLANILMAZ). */
export function kodBirimiSirasi(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function yapraklar(nesne, etiket) {
  if (nesne === null || typeof nesne !== 'object' || Array.isArray(nesne)) {
    throw new Error(`${etiket}: kök bir nesne olmalı`)
  }
  const harita = new Map()
  for (const [anahtar, deger] of Object.entries(nesne)) {
    if (metaMi(anahtar)) continue
    if (typeof deger !== 'string') {
      throw new Error(`${etiket}: "${anahtar}" bir dizgi değil (${Array.isArray(deger) ? 'dizi' : typeof deger})`)
    }
    harita.set(anahtar, deger)
  }
  return harita
}

function ustuneYaz(haritalar) {
  const sonuc = new Map()
  for (const harita of haritalar) {
    for (const [anahtar, deger] of harita) sonuc.set(anahtar, deger)
  }
  return sonuc
}

function dilBirlestir(panel, vitrin, vitrinKazanan) {
  const cikti = new Map(panel)
  const cakisma = []
  const vitrineOzgu = []
  for (const [anahtar, deger] of vitrin) {
    if (!panel.has(anahtar)) {
      cikti.set(anahtar, deger)
      vitrineOzgu.push(anahtar)
    } else if (panel.get(anahtar) !== deger) {
      const kazanan = vitrinKazanan.has(anahtar) ? 'vitrin' : 'panel'
      if (kazanan === 'vitrin') cikti.set(anahtar, deger)
      cakisma.push({ anahtar, panel: panel.get(anahtar), vitrin: deger, kazanan })
    }
  }
  cakisma.sort((a, b) => kodBirimiSirasi(a.anahtar, b.anahtar))
  vitrineOzgu.sort(kodBirimiSirasi)
  return { cikti, cakisma, vitrineOzgu }
}

/**
 * stok ek kümesini çıktıya ekler. `kaynaklar`: stok anahtarının başka kaynakta da bulunabileceği haritalar (panel, vitrin).
 * Metni FARKLI olan ortak anahtar varsa hata fırlatır (hiçbir şey yazılmaz); aynı olan yok sayılır; yeni olan eklenir.
 */
function stokEkle(cikti, stok, kaynaklar, etiket, kume = 'stok') {
  const fark = []
  const eklenen = []
  for (const [anahtar, deger] of stok) {
    let varMi = false
    for (const [ad, harita] of kaynaklar) {
      if (!harita.has(anahtar)) continue
      varMi = true
      if (harita.get(anahtar) !== deger) fark.push(`${etiket} ${anahtar}: ${kume} ${JSON.stringify(deger)} ≠ ${ad} ${JSON.stringify(harita.get(anahtar))}`)
    }
    if (!varMi) {
      cikti.set(anahtar, deger)
      eklenen.push(anahtar)
    }
  }
  if (fark.length) throw new Error(`${kume} ek kümesi başka kaynakla çelişiyor (${fark.length}):\n  ${fark.join('\n  ')}`)
  return eklenen.sort(kodBirimiSirasi)
}

function kumeFarki(a, b) {
  return [...a.keys()].filter((anahtar) => !b.has(anahtar)).sort(kodBirimiSirasi)
}

/**
 * Saf birleştirme. Girdi: her dil için ham JSON nesneleri, ÖNCELİK SIRASIYLA (sonraki öncekinin üstüne yazar).
 * { panelTr: [s5, ek], panelEn: [tek], vitrinTr: [s5, ek], vitrinEn: [s5, ek] }
 * `vitrinKazanan`: çakışmada vitrin değerinin kazandığı anahtarlar (k12-kararlar.json `vitrin`); gerisinde panel kalır.
 * Kaynak yapısı bozuksa (dizgi olmayan yaprak) ya da çıktıda TR ve EN anahtar kümeleri farklıysa hata fırlatır.
 */
export function birlestir(girdi, vitrinKazanan) {
  const kazananlar = new Set(vitrinKazanan)
  const panelTr = ustuneYaz(girdi.panelTr.map((n, i) => yapraklar(n, `panelTr[${i}]`)))
  const panelEn = ustuneYaz(girdi.panelEn.map((n, i) => yapraklar(n, `panelEn[${i}]`)))
  const vitrinTr = ustuneYaz(girdi.vitrinTr.map((n, i) => yapraklar(n, `vitrinTr[${i}]`)))
  const vitrinEn = ustuneYaz(girdi.vitrinEn.map((n, i) => yapraklar(n, `vitrinEn[${i}]`)))

  const tr = dilBirlestir(panelTr, vitrinTr, kazananlar)
  const en = dilBirlestir(panelEn, vitrinEn, kazananlar)
  const stokTr = ustuneYaz((girdi.stokTr ?? []).map((n, i) => yapraklar(n, `stokTr[${i}]`)))
  const stokEn = ustuneYaz((girdi.stokEn ?? []).map((n, i) => yapraklar(n, `stokEn[${i}]`)))
  const stokEkTr = stokEkle(tr.cikti, stokTr, [['panel', panelTr], ['vitrin', vitrinTr]], 'tr')
  const stokEkEn = stokEkle(en.cikti, stokEn, [['panel', panelEn], ['vitrin', vitrinEn]], 'en')
  // ALT-463: servis ek kümesi; stok kümesiyle de karşılaştırılır (sıra: panel, vitrin, stok).
  const servisTr = ustuneYaz((girdi.servisTr ?? []).map((n, i) => yapraklar(n, `servisTr[${i}]`)))
  const servisEn = ustuneYaz((girdi.servisEn ?? []).map((n, i) => yapraklar(n, `servisEn[${i}]`)))
  const servisEkTr = stokEkle(tr.cikti, servisTr, [['panel', panelTr], ['vitrin', vitrinTr], ['stok', stokTr]], 'tr', 'servis')
  const servisEkEn = stokEkle(en.cikti, servisEn, [['panel', panelEn], ['vitrin', vitrinEn], ['stok', stokEn]], 'en', 'servis')

  const trFazla = kumeFarki(tr.cikti, en.cikti)
  const enFazla = kumeFarki(en.cikti, tr.cikti)
  if (trFazla.length || enFazla.length) {
    throw new Error(
      `TR ve EN anahtar kümeleri eşit değil: yalnız TR'de ${trFazla.length}, yalnız EN'de ${enFazla.length}. ` +
        `İlk farklar: TR ${JSON.stringify(trFazla.slice(0, 5))} EN ${JSON.stringify(enFazla.slice(0, 5))}`,
    )
  }

  return {
    tr: tr.cikti,
    en: en.cikti,
    cakisma: { tr: tr.cakisma, en: en.cakisma },
    vitrineOzgu: { tr: tr.vitrineOzgu, en: en.vitrineOzgu },
    stokEk: { tr: stokEkTr, en: stokEkEn },
    servisEk: { tr: servisEkTr, en: servisEkEn },
    sayim: { panelTr: panelTr.size, panelEn: panelEn.size, vitrinTr: vitrinTr.size, vitrinEn: vitrinEn.size },
  }
}

/**
 * Haritayı sıralı TypeScript modülü metnine çevirir: bir anahtar bir satır (dosyadaki sıra TAM sıralı: tamsayı benzeri
 * anahtarlar da). `ad` dışa aktarılan sabitin adıdır ('tr' | 'en'). Anahtar ve değerler JSON dizgi sözdizimiyle yazılır
 * (geçerli TS dizgisi). ÇIKTI .ts'dir, .json değil: depo döküm kapısı (R1) düz JSON'daki etiket anahtarlarını
 * (ak.k-eposta, ca.tckn, ge.vkn) kişisel alan sayıyordu; eski sitenin sözlükleri de .ts'dir (OPS kararı, 11 Aralık).
 */
export function sozlukMetni(harita, ad) {
  const satirlar = [...harita.keys()].sort(kodBirimiSirasi).map((anahtar) => `  ${JSON.stringify(anahtar)}: ${JSON.stringify(harita.get(anahtar))},`)
  return [
    '// ÜRETİLMİŞ DOSYA: elle düzenlenmez. Üreten: apps/site/scripts/sozluk-birlestir.mjs (ALT-261, plan §2.7).',
    '// Kaynak özeti: kaynak-ozeti.json. Anahtarlar düz noktalı ve kod birimi sırasıyla sıralı; yeniden üretim betiğin README satırında.',
    `export const ${ad} = {`,
    ...satirlar,
    '} as const satisfies Readonly<Record<string, string>>',
    '',
  ].join('\n')
}

/** Boş (tam olarak '') değerli anahtarlar, dil başına. Kapı (sozluk.test.ts) bu sayıyı sabitler; bkz. kaynak-ozeti.json bosDeger. */
export function bosDegerler(tr, en) {
  const bul = (harita) => [...harita].filter(([, deger]) => deger === '').map(([anahtar]) => anahtar).sort(kodBirimiSirasi)
  return { tr: bul(tr), en: bul(en) }
}

/** Yalnız boşluktan oluşan (ama boş olmayan) değerli anahtarlar, dil başına. */
export function yalnizBosluk(tr, en) {
  const bul = (harita) => [...harita].filter(([, deger]) => deger !== '' && deger.trim() === '').map(([anahtar]) => anahtar).sort(kodBirimiSirasi)
  return { tr: bul(tr), en: bul(en) }
}

/** Tek tek dolu olup TR ile EN değeri aynı olan anahtar sayısı (çeviri kalitesi listesi için sayı; kapı değil). */
export function trEsitEnSayisi(tr, en) {
  let sayi = 0
  for (const [anahtar, deger] of tr) {
    if (deger !== '' && en.get(anahtar) === deger) sayi++
  }
  return sayi
}

/**
 * K12 doğrulaması: hesaplanan çakışma anahtarları kararın listesiyle BİREBİR aynı mı? `vitrin` listesindeki her anahtar da
 * iki dilin listesinde olmalı: çakışmayan anahtara verilmiş sınıf ölü satırdır, tek dilde kalan sınıf TR ile EN'i ayırır.
 * Dönen dizi boşsa tutuyor; doluysa her eleman bir sorundur.
 */
export function k12Dogrula(cakisma, k12) {
  const sorunlar = []
  for (const dil of ['tr', 'en']) {
    const beklenen = new Set(k12[dil])
    if (beklenen.size !== k12[dil].length) sorunlar.push(`${dil}: K12 listesinde tekrarlanan anahtar var`)
    const bulunan = new Set(cakisma[dil].map((satir) => satir.anahtar))
    for (const anahtar of beklenen) {
      if (!bulunan.has(anahtar)) sorunlar.push(`${dil}: K12'de var, veride çakışmıyor: ${JSON.stringify(anahtar)}`)
    }
    for (const anahtar of bulunan) {
      if (!beklenen.has(anahtar)) sorunlar.push(`${dil}: veride çakışıyor, K12'de yok: ${JSON.stringify(anahtar)}`)
    }
    for (const anahtar of new Set(k12.vitrin)) {
      if (!beklenen.has(anahtar)) sorunlar.push(`${dil}: vitrin sınıfında ama çakışma listesinde yok: ${JSON.stringify(anahtar)}`)
    }
  }
  if (new Set(k12.vitrin).size !== k12.vitrin.length) sorunlar.push('vitrin: K12 listesinde tekrarlanan anahtar var')
  return sorunlar
}

/**
 * Çıkarılan anahtar kaydının kaynakla uyumu: `sonuc` birleştirme çıktısıdır (düşürmeden ÖNCE). Dönen dizi boşsa tutuyor;
 * doluysa her eleman bir sorundur. Anahtar iki dilde de kaynakta bulunmalı ve değeri kayıttaki kaynak değerine eşit olmalı
 * (prototip düzelmişse ya da değişmişse kayıt gözden geçirilir); K12 çakışma ya da vitrine özgü kümesindeki anahtar
 * çıkarılamaz, çünkü özetin o listeleri çıktıyla tutmaz.
 */
export function cikarmaSorunlari(sonuc, cikarilan) {
  const sorunlar = []
  const cakisanlar = new Set(['tr', 'en'].flatMap((dil) => sonuc.cakisma[dil].map((satir) => satir.anahtar)))
  const ozguler = new Set([...sonuc.vitrineOzgu.tr, ...sonuc.vitrineOzgu.en])
  for (const [anahtar, satir] of Object.entries(cikarilan.anahtarlar)) {
    for (const dil of ['tr', 'en']) {
      if (!sonuc[dil].has(anahtar)) sorunlar.push(`${dil} ${anahtar}: kaynakta yok (prototip düzelmiş olabilir); satırı sil`)
      else if (sonuc[dil].get(anahtar) !== satir.kaynak[dil]) {
        sorunlar.push(`${dil} ${anahtar}: prototip metni değişti; kaydı yeni metne göre gözden geçir ya da sil`)
      }
    }
    if (cakisanlar.has(anahtar)) sorunlar.push(`${anahtar}: K12 çakışma kümesinde; çıkarılırsa özet çıktıyla tutmaz`)
    if (ozguler.has(anahtar)) sorunlar.push(`${anahtar}: vitrine özgü; çıkarılırsa özet çıktıyla tutmaz`)
  }
  return sorunlar
}

/** Kayıttaki anahtarları iki dilden düşürür; girdi haritalarına dokunmaz, yeni haritalar döner. */
export function cikar(sonuc, cikarilan) {
  const anahtarlar = new Set(Object.keys(cikarilan.anahtarlar))
  const dusur = (harita) => new Map([...harita].filter(([anahtar]) => !anahtarlar.has(anahtar)))
  return { tr: dusur(sonuc.tr), en: dusur(sonuc.en) }
}

/** Kaynak klasöründen yedi dosyayı okur: { ad: { dosya, metin, nesne } }. Eksik dosya açık hata verir. */
export function kaynaklariOku(klasor) {
  const sonuc = {}
  for (const [ad, goreli] of Object.entries(KAYNAK_DOSYALARI)) {
    const tam = path.join(klasor, goreli)
    if (!existsSync(tam)) throw new Error(`kaynak dosya yok: ${tam}`)
    const metin = readFileSync(tam, 'utf8')
    sonuc[ad] = { dosya: goreli, metin, nesne: JSON.parse(metin) }
  }
  return sonuc
}

/**
 * Kaynak klasöründen üç çıktının METNİNİ üretir; hiçbir dosyaya yazmaz. K12 ya da çıkarılan anahtar kaydı uyuşmazlığında
 * hata fırlatır. Aynı kaynak + aynı K12 dosyası + aynı çıkarılan anahtar kaydı = bayt bayt aynı çıktı.
 */
export function uret(klasor, k12, cikarilan) {
  const k = kaynaklariOku(klasor)
  const sonuc = birlestir({
    panelTr: [k['panel.tr.s5'].nesne, k['panel.tr.ek'].nesne],
    panelEn: [k['panel.en'].nesne],
    vitrinTr: [k['vitrin.tr.s5'].nesne, k['vitrin.tr.ek'].nesne],
    vitrinEn: [k['vitrin.en.s5'].nesne, k['vitrin.en.ek'].nesne],
    stokTr: [onekFiltrele(k['stok.tr.ek'].nesne, STOK_ONEKLERI)],
    stokEn: [onekFiltrele(k['stok.en'].nesne, STOK_ONEKLERI)],
    servisTr: [anahtarSec(k['servis.tr.ek'].nesne, SERVIS_ANAHTARLARI, 'servis TR')],
    servisEn: [anahtarSec(k['servis.en'].nesne, SERVIS_ANAHTARLARI, 'servis EN')],
  }, k12.vitrin)
  const sorunlar = k12Dogrula(sonuc.cakisma, k12)
  if (sorunlar.length) throw new Error(`K12 listesiyle çakışma kümesi uyuşmuyor (${sorunlar.length}):\n  ${sorunlar.join('\n  ')}`)
  const cikarSorunlari = cikarmaSorunlari(sonuc, cikarilan)
  if (cikarSorunlari.length) {
    throw new Error(`Çıkarılan anahtar kaydı kaynakla uyuşmuyor (${cikarSorunlari.length}):\n  ${cikarSorunlari.join('\n  ')}`)
  }
  const cikti = cikar(sonuc, cikarilan)

  const trMetin = sozlukMetni(cikti.tr, 'tr')
  const enMetin = sozlukMetni(cikti.en, 'en')
  const bos = bosDegerler(cikti.tr, cikti.en)
  const kaynaklar = {}
  for (const [ad, { dosya, metin, nesne }] of Object.entries(k)) {
    const anahtarlar = Object.keys(nesne)
    kaynaklar[ad] = {
      dosya,
      sha256: ozetle(metin),
      ustAnahtar: anahtarlar.length,
      yaprak: anahtarlar.filter((anahtar) => !metaMi(anahtar)).length,
      meta: anahtarlar.filter(metaMi).sort(kodBirimiSirasi),
    }
  }
  const ozet = {
    aciklama:
      'apps/site/scripts/sozluk-birlestir.mjs tarafından üretilir; elle düzenlenmez. CI kaynak klasörünü görmez, kapı testi bu özete ve çıktı dosyalarına bakar.',
    kural:
      'Panel sözlüğü esas, yalnız vitrinde olan anahtarlar eklenir, iki tarafta farklı değerde panel değeri kalır; k12-kararlar.json vitrin listesindeki anahtarlarda vitrin değeri kazanır (K12, ALT-328). Alt çizgi önekli kaynak damgaları atılır. TSR-265: stok/ klasöründen yalnız stokOnekleri alınır; başka kaynakla metni farklı çıkan anahtarda betik durur.',
    kaynaklar,
    sayim: {
      panelTr: sonuc.sayim.panelTr,
      panelEn: sonuc.sayim.panelEn,
      vitrinTr: sonuc.sayim.vitrinTr,
      vitrinEn: sonuc.sayim.vitrinEn,
      vitrineOzgu: sonuc.vitrineOzgu.tr.length,
      stokEk: sonuc.stokEk.tr.length,
      servisEk: sonuc.servisEk.tr.length,
      cikarilan: Object.keys(cikarilan.anahtarlar).length,
      cikti: cikti.tr.size,
      cakismaTr: sonuc.cakisma.tr.length,
      cakismaEn: sonuc.cakisma.en.length,
      trEsitEn: trEsitEnSayisi(cikti.tr, cikti.en),
    },
    cakisma: { karar: 'sinif', tr: sonuc.cakisma.tr, en: sonuc.cakisma.en },
    vitrineOzgu: sonuc.vitrineOzgu.tr,
    stokOnekleri: [...STOK_ONEKLERI],
    stokEk: sonuc.stokEk.tr,
    servisAnahtarlari: [...SERVIS_ANAHTARLARI],
    servisEk: sonuc.servisEk.tr,
    cikarilan: Object.keys(cikarilan.anahtarlar).sort(kodBirimiSirasi),
    bosDeger: {
      olcumNotu:
        'Kaynaktaki bilinçli boş yuvalar (cümle öneki/soneki dile göre değişir). Kapı sayıyı sabitler (sozluk.test.ts): artarsa kırmızı.',
      ...bos,
    },
    cikti: {
      'tr.ts': { sha256: ozetle(trMetin), yaprak: cikti.tr.size },
      'en.ts': { sha256: ozetle(enMetin), yaprak: cikti.en.size },
    },
  }
  return { sonuc, cikti, trMetin, enMetin, ozet, ozetMetin: `${JSON.stringify(ozet, null, 2)}\n` }
}

function argumanlar(argv) {
  const sonuc = { kaynak: process.env.VENTHUB_SOZLUK_KAYNAK ?? '', kontrol: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--kaynak') sonuc.kaynak = argv[++i] ?? ''
    else if (argv[i] === '--kontrol') sonuc.kontrol = true
    else throw new Error(`bilinmeyen argüman: ${argv[i]}`)
  }
  return sonuc
}

function yaz(metin) {
  process.stdout.write(`${metin}\n`)
}

function main() {
  const arg = argumanlar(process.argv.slice(2))
  if (!arg.kaynak) {
    yaz('Kullanım: node apps/site/scripts/sozluk-birlestir.mjs --kaynak <prototip kökü> [--kontrol]')
    process.exitCode = 2
    return
  }
  const k12 = JSON.parse(readFileSync(K12_DOSYASI, 'utf8'))
  const cikarilan = JSON.parse(readFileSync(CIKARILAN_DOSYASI, 'utf8'))
  const { sonuc, cikti, trMetin, enMetin, ozet, ozetMetin } = uret(path.resolve(arg.kaynak), k12, cikarilan)

  yaz(`Kaynak yaprak (alt çizgi önekli meta hariç): panel TR ${sonuc.sayim.panelTr}, panel EN ${sonuc.sayim.panelEn}, vitrin TR ${sonuc.sayim.vitrinTr}, vitrin EN ${sonuc.sayim.vitrinEn}`)
  yaz(`Vitrine özgü: TR ${sonuc.vitrineOzgu.tr.length}, EN ${sonuc.vitrineOzgu.en.length}`)
  yaz(`stok ek kümesi (${STOK_ONEKLERI.join(' ')}): TR ${sonuc.stokEk.tr.length}, EN ${sonuc.stokEk.en.length}`)
  yaz(`servis ek kümesi (${SERVIS_ANAHTARLARI.length} adlı anahtar): TR ${sonuc.servisEk.tr.length}, EN ${sonuc.servisEk.en.length}`)
  yaz(`Çıkarılan anahtar (kayıtta, kaynakta bulundu ve düşürüldü): ${Object.keys(cikarilan.anahtarlar).length} [${Object.keys(cikarilan.anahtarlar).join(', ')}]`)
  yaz(`Çıktı yaprak: TR ${cikti.tr.size}, EN ${cikti.en.size} (eşit)`)
  yaz(`Çakışma: TR ${sonuc.cakisma.tr.length}, EN ${sonuc.cakisma.en.length}`)
  for (const dil of ['tr', 'en']) {
    for (const { anahtar, panel, vitrin, kazanan } of sonuc.cakisma[dil]) {
      yaz(`  [${dil}] ${anahtar} → ${kazanan}\n      panel : ${panel}\n      vitrin: ${vitrin}`)
    }
  }
  yaz(`K12 listesiyle birebir: TR ${k12.tr.length}, EN ${k12.en.length} satır, fark 0`)
  yaz(`Boş değer (ölçüm): TR ${ozet.bosDeger.tr.length} [${ozet.bosDeger.tr.join(', ')}], EN ${ozet.bosDeger.en.length} [${ozet.bosDeger.en.join(', ')}]`)
  yaz(`TR ile EN değeri aynı olan dolu anahtar: ${ozet.sayim.trEsitEn}`)

  const hedefler = [
    ['tr.ts', trMetin],
    ['en.ts', enMetin],
    ['kaynak-ozeti.json', ozetMetin],
  ]
  if (arg.kontrol) {
    let fark = 0
    for (const [ad, metin] of hedefler) {
      const dosya = path.join(CIKTI_KLASORU, ad)
      const mevcut = existsSync(dosya) ? satirSonuLF(readFileSync(dosya, 'utf8')) : null
      const ayni = mevcut === metin
      if (!ayni) fark++
      yaz(`${ayni ? 'AYNI  ' : 'FARKLI'} ${ad}`)
    }
    process.exitCode = fark ? 1 : 0
    return
  }
  mkdirSync(CIKTI_KLASORU, { recursive: true })
  for (const [ad, metin] of hedefler) {
    writeFileSync(path.join(CIKTI_KLASORU, ad), metin, 'utf8')
    yaz(`yazıldı ${ad}`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    main()
  } catch (hata) {
    process.stderr.write(`HATA: ${hata instanceof Error ? hata.message : String(hata)}\n`)
    process.exitCode = 1
  }
}
