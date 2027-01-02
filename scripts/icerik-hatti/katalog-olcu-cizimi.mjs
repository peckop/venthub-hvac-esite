#!/usr/bin/env node
/**
 * KTL-178: seri başına ölçü çizimi + harf → mm tablosunu `katalog_aile.olcu_cizimi` jsonb alanına yazar (karar: ölçü model teknik'ine
 * yazılmaz; UnoPIM aktarımı teknik anahtarını ezebilir, prototip de ölçüyü seri başına tutar). Kaynak: prototipin
 * olcu-cizimi-dizin.json dosyası (`veri/olcu-cizimi-dizin.json`, Design-İÇERİK 2026-11-24). Başka tabloya ve kolona dokunmaz.
 *
 * Biçim (aile başına): { birim, harf: [sıralı harf adları], cizim: [{ gorsel, kaynakSayfa, modeller, konum? }], olcu: { <sku>: { <harf>: değer } },
 * kaynak: { belge, sayfa } }. Sayı sayı, metin metin kalır; yalnız canlıda YAYINDA olan modelin satırı ve çizimdeki model listesi girer.
 * Ölçüsü yalnız çizim üstünde yazan 6 seride (`olcuYeri: "cizim"`) olcu boştur ve alan olcuYeri taşır.
 *
 * ÖN KOŞUL: ALTYAPI'nın migration'ı (katalog_aile.olcu_cizimi) canlıda olmalı; kolon yokken kuru koşu BAŞLAMAZ. Çizim görselleri
 * medya adresine (https://medya.venthub.com.tr/olcu/<ad>.png, 24 Kasım yüklemesi) çevrilir ve HEAD ile doğrulanır; medyada olmayan
 * çizim kayıttan ÇIKARILIR ve sayılır (paket reddedilmez). Tek yazım yolu `katalog_yukle` RPC'sidir (karar 413); varsayılan KURU KOŞU,
 * `--yaz` yalnız OPS'ta. Eşleşmeyen modeller `--cikti` dizinine ayrı liste olarak yazılır.
 *
 * Kullanım:
 *   node --env-file=<.env> scripts/icerik-hatti/katalog-olcu-cizimi.mjs --kiraci <uuid> --cikti <dizin> [--yaz] [--sadece-paket] [--geri-al <yedek.json>]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { jsonbEsit } from './jsonb-esit.mjs'
import { atlandiDurdur, atlandiHatalari } from '../db/product-data/atlandi-denetimi.mjs'

const BURASI = dirname(fileURLToPath(import.meta.url))
export const TABLO = 'katalog_aile'
export const KOLON = 'olcu_cizimi'
export const MEDYA = 'https://medya.venthub.com.tr'
/** Canlı SKU önekleri (prototipte önek eksik anahtarlar için; yalnız tek önekle eşleşirse kullanılır). */
export const SKU_ONEKLERI = ['VRT-', 'AVE-', 'SEA-']

export const dizinOku = (yol = join(BURASI, 'veri', 'olcu-cizimi-dizin.json')) => JSON.parse(readFileSync(yol, 'utf8')).seri

/**
 * KTL-186: çizim başına harf konumu (Design prototipi assets/veri/icerik/olcu-etiket-konum-2026-11-27.json, seri → görsel dosya adı → konum).
 * Konum nesnesi AYNEN taşınır: harf → [x, y] (0-1 oranı) ya da "çizimde yok" / "veri yok" (ikisi de anlamlı) ve isteğe bağlı etiketEk
 * (öteki yerler). Prototip okuyucusu: templates/_kart/katalog.js olcuHalka, Aile.dc.html.
 */
export const konumOku = (yol = join(BURASI, 'veri', 'olcu-etiket-konum.json')) => JSON.parse(readFileSync(yol, 'utf8'))

/** jsonb::text boyutu (Postgres anahtar ve değerden sonra boşluk koyar: `{"a": 1, "b": [1, 2]}`); CHECK octet_length ≤ 65536 için. */
export function pgBayt(v) {
  const m = (x) => {
    if (x === null || typeof x !== 'object') return JSON.stringify(x)
    if (Array.isArray(x)) return `[${x.map(m).join(', ')}]`
    return `{${Object.entries(x).map(([k, d]) => `${JSON.stringify(k)}: ${m(d)}`).join(', ')}}`
  }
  return Buffer.byteLength(m(v), 'utf8')
}
export const BAYT_SINIRI = 65536

/**
 * Kaynak sayfasına karşı doğrulanmış düzeltmeler (seri → sku → harf satırı). Prototip tablosunun satırı katalog sayfasıyla uyuşmuyorsa
 * satırın TAMAMI sayfadaki değerle değiştirilir; kanıt: sayfa görüntüsü.
 * VRT-17166 (LINEO 315 QUIET): prototipte A 120, B 180, C 240, ØD 300, G "0", ØM 240 (başka bir tablonun satırı);
 * Vortice LINEO kataloğu 193047 s.19 (görselle okundu, 22 Aralık): A 415,5 · B 496,5 · C 940 · ØD 307 · E 244 · F 441 · G 309 · H 110 · L 255 · ØM 8,5 · N 780.
 */
export const DUZELTMELER = {
  /**
   * In-line Fans 191875: s.43 teknik tablosunda "CA 100 MD*, CA 125 MD*, CA 150 Q MD*, CA 150 MD*, CA 200 MD*, CA 250 MD*, CA 315 MD*" satırları
   * (kodlar 16107, 16108, 16109, 16153, 16155, 16156, 16157) "* Available only for the Extra EU market" ile işaretli; s.45'te ölçü tablosu iki tane
   * ve ikincisi "AVAILABLE ONLY FOR EXTRA EU MARKET". Satılan kodlar MD (extra EU) olduğu için C ikinci tablodan: 300/300/300/424/424/394/458.
   * (İkinci tabloda CA160 ve CA250 için B = 375 basılı; birinci tabloda 275. Aynı gövdede iki ayrı değer olduğundan B'ye dokunulmadı.)
   */
  'vortice-vort-commercial-in-line-circular': {
    'VRT-16107': { C: 300 }, 'VRT-16108': { C: 300 }, 'VRT-16109': { C: 300 }, 'VRT-16153': { C: 424 }, 'VRT-16155': { C: 424 }, 'VRT-16156': { C: 394 }, 'VRT-16157': { C: 458 },
  },
  'vortice-lineo-quiet': {
    'VRT-17166': { A: 415.5, B: 496.5, C: 940, 'ØD': 307, E: 244, F: 441, G: 309, H: 110, L: 255, 'ØM': 8.5, N: 780 },
  },
  /** LINEO QUIET ES 193047 s.13 (görselle): 17173 ØD basılı 156,5; prototipte bozuk metin "156.5 N". */
  'vortice-lineo-quiet-es': { 'VRT-17173': { 'ØD': 156.5 } },
  /**
   * ARIETT 186926 s.67 (görselle): LL I / LL I T satırında A 252 · B 23 · C 65 · D 214,5 · E 228 · F 135,5; prototip bu altı değeri
   * ARIETT LL satırından (s.59) kopyalamış. G sütununda iki alt satır (31,5 ve 76,7) var; hangisinin hangi modele ait olduğu
   * kaynaktan çıkmadığı için G yazılmaz. H 96,5 · I 180 · L 92 · M 76 prototipte doğru.
   */
  'vortice-ariett': {
    'VRT-12010': { A: 252, B: 23, C: 65, D: 214.5, E: 228, F: 135.5 },
    'VRT-12011': { A: 252, B: 23, C: 65, D: 214.5, E: 228, F: 135.5 },
  },
  /** MPC-HP 163043 s.67 ve MPC-ED s.61 (görselle): 800 mm gövdede F aralığı "450–840" (prototip "67–840" / "61–840"). */
  'vortice-mpc-hp': { 'VRT-HP-800': { F: '450–840' }, 'VRT-HP-800-D': { F: '450–840' } },
  'vortice-mpc-ed': { 'VRT-ED-800': { F: '450–840' }, 'VRT-ED-800-D': { F: '450–840' } },
  /** NIMUS Casals AF katalog s.15–18 (görselle): O sütunu yalnız sayı; "20x18" / "24x18" N2xØ2 sütununun değeri ve O'ya yapışmış. */
  'avens-nimus': {
    NS501611281: { O: 100 }, NS501611282: { O: 100 }, NS501612586: { O: 100 }, NS501612588: { O: 100 }, NS501614106: { O: 130 }, NS501614107: { O: 130 },
  },
  /**
   * SEAT (SEAT 35, s.18, görselle): 1450 d/dk 7,5 kW ATEX satırı P 822 · S 432 · X1 132 · X2 600. 51352003/04 için ATEX satırının mı 1450 satırının mı
   * geçerli olduğu, 730 d/dk ve 1720 d/dk EC kodları için de hangi boyut satırının geçerli olduğu kaynaktan çıkmıyor: bu satırlar paketten çıkarılır (null).
   */
  'seat-serisi': {
    'SEA-51352001': { P: 822, S: 432, X1: 132, X2: 600 },
    // KTL-181 (görselle s.18): 51352003 ve 51352004 de 400/690 V ATEX; "1450 ATEX or 7,5 kW" satırı geçerli
    'SEA-51352003': { P: 822, S: 432, X1: 132, X2: 600 },
    'SEA-51352004': { P: 822, S: 432, X1: 132, X2: 600 },
    // 730 d/dk ve 1720 d/dk EC kodları için kaynakta boyut satırı yok (yalnız 930 ve 1450): satır çıkarılır
    'SEA-51350000': null, '52302000': null, '52302010': null, '52352000': null,
  },
  /** HRI FLAT 188510 s.64 (KTL-181): E hücresine Ø yapışmış ("551 125", "650 150"); E yalnız 551 ve 650. Ø nominal çap ayrı sütun (harf listesinde yok). */
  'vortice-hri-flat': { 'VRT-11281': { E: 551 }, 'VRT-11282': { E: 650 } },
  /**
   * ISI GERİ KAZANIM 188510 (KTL-181): s.47 ortak satır (10911, 12106) A712 B845 C455 D700 E215 F410 G220 Ø150: prototipte G 455 ve E 220 kaymış.
   * 10930 için boyut satırı yok (prototip 10924 satırıyla aynı), 12101 için s.53 harf başlığı okunamadı: bu iki satır çıkarılır.
   */
  'vortice-isi-geri-kazanim': {
    'VRT-10911': { G: 220, E: 215 }, 'VRT-12106': { G: 220, E: 215 },
    'VRT-10930': null, 'VRT-12101': null,
  },
  /**
   * VORT PRESS 186926 (KTL-181, görselle s.80): 11971/11972 (140 LL I) prototip satırı s.80'de birebir doğru. 11995/11996 (110 LL I) prototipte
   * s.72'deki 110 LL satırından (A202 B147 C30 ØD97 E60) alınmış, yanlış ürün; s.80 110 LL I satırı: A 252 · B 23 · C 65 · ØD 214,5 · E 228 · F 135,5 ·
   * G 31,5 / 76,7 (hangi alt sürüme ait olduğu çıkmıyor, yazılmaz) · H 96,5 · ØI 180 (L 92, M 76: harf listesinde yok).
   */
  'vortice-vort-press': {
    'VRT-11995': { $tam: true, A: 252, B: 23, C: 65, 'ØD': 214.5, E: 228, F: 135.5, H: 96.5, I: 180 },
    'VRT-11996': { $tam: true, A: 252, B: 23, C: 65, 'ØD': 214.5, E: 228, F: 135.5, H: 96.5, I: 180 },
  },
  /**
   * VORTICENT C-E 163043 (basılı s.89, görselle/metinle): A–R bloğu boyut satırına göre (prototip 12 modelde "C 10/2" satırını kopyalamış).
   * C 15 (30902, 30951) · C 20 (30321, 30322) · C 25/2 M (30323) · C 30/2 (30325, 30326) · C 30/4 (30327, 30328) · C 35/4 M (30330) · C 37/4 M (30332) · C 40/4 M (30334).
   */
  'vortice-vorticent-c-e': {
    'VRT-30902': { A: 281, 'ØB': 234, C: 206, D: 108, E: 100, F: 7, G: 56, H: 83, L: 88, 'ØM': 108, N: 99, P: 79, Q: 36, R: 71 },
    'VRT-30951': { A: 281, 'ØB': 234, C: 206, D: 108, E: 100, F: 7, G: 56, H: 83, L: 88, 'ØM': 108, N: 99, P: 79, Q: 36, R: 71 },
    'VRT-30321': { A: 350, 'ØB': 258, C: 232, D: 123, E: 123, F: 8.5, G: 71, H: 102, L: 98, 'ØM': 108, N: 117, P: 87, Q: 45, R: 90 },
    'VRT-30322': { A: 350, 'ØB': 258, C: 232, D: 123, E: 123, F: 8.5, G: 71, H: 102, L: 98, 'ØM': 108, N: 117, P: 87, Q: 45, R: 90 },
    'VRT-30323': { A: 369, 'ØB': 258, C: 232, D: 124, E: 142, F: 8.5, G: 71, H: 115, L: 98, 'ØM': 108, N: 117, P: 87, Q: 45, R: 90 },
    'VRT-30325': { A: 366, 'ØB': 308, C: 272, D: 126, E: 137, F: 8.5, G: 71, H: 117, L: 108, 'ØM': 132, N: 131, P: 111, Q: 45, R: 90 },
    'VRT-30326': { A: 366, 'ØB': 308, C: 272, D: 126, E: 137, F: 8.5, G: 71, H: 117, L: 108, 'ØM': 132, N: 131, P: 111, Q: 45, R: 90 },
    'VRT-30327': { A: 352, 'ØB': 308, C: 272, D: 126, E: 137, F: 8.5, G: 71, H: 117, L: 108, 'ØM': 132, N: 131, P: 111, Q: 45, R: 90 },
    'VRT-30328': { A: 352, 'ØB': 308, C: 272, D: 126, E: 137, F: 8.5, G: 71, H: 117, L: 108, 'ØM': 132, N: 131, P: 111, Q: 45, R: 90 },
    'VRT-30330': { A: 390, 'ØB': 400, C: 340, D: 164, E: 174, F: 8.5, G: 71, H: 149, L: 137, 'ØM': 170, N: 152, P: 144, Q: 45, R: 90 },
    'VRT-30332': { A: 437, 'ØB': 471, C: 416.5, D: 220, E: 182, F: 8.5, G: 80, H: 149, L: 187, 'ØM': 199, N: 181.5, P: 146, Q: 50, R: 100 },
    'VRT-30334': { A: 468, 'ØB': 472, C: 418, D: 214, E: 208, F: 8.5, G: 80, H: 185, L: 187, 'ØM': 199, N: 181.5, P: 147, Q: 50, R: 100 },
  },
  /**
   * VORTICENT CMS 193646 (görselle/metinle): s.9 ilk tablo 30187–30190 satırları (prototip 30158 satırını kopyalamış; satır tümüyle değişir, "$tam");
   * s.7 S sütununda sayı 0T sütunuyla yapışmış ("282 9" → 282); s.8 X sütunu 30159–30168'de yıldız ya da 400/415/438, Z 30159/60/63/64/65'te yıldız ya da 200: prototipin 11 ve 13 değerleri kaynakta yok, silinir (null).
   */
  'vortice-vorticent-cms': {
    'VRT-30187': { $tam: true, A2: 292.4, B: 22.5, B1: 266.2, B2: 352.6, 'ØC': 289, 'ØD': 394.5, 'ØD1': 11.5, 'ØD2': 20, E: 383.5, F: 406.52, G: 233, H: 35.5, HC: 460.6, I: 116.5, J: 412.8, K: 224.3, L: 270, M: 92, N: 304, N1: 224 },
    'VRT-30188': { $tam: true, A2: 328.2, B: 22.5, B1: 294.3, B2: 396.1, 'ØC': 325, 'ØD': 438, 'ØD1': 11.5, 'ØD2': 20, E: 380.5, F: 406.5, G: 261, H: 38.5, HC: 510.6, I: 130.5, J: 464, K: 253, L: 270, M: 106, N: 332, N1: 252 },
    'VRT-30189': { $tam: true, A2: 367.7, B: 22.5, B1: 325.4, B2: 444, 'ØC': 365, 'ØD': 485, 'ØD1': 11.5, 'ØD2': 20, E: 539.15, F: 526.6, G: 293, H: 48.5, HC: 570.6, I: 146.5, J: 520.3, K: 284.3, L: 385, M: 112, N: 364, N1: 284 },
    'VRT-30190': { $tam: true, A2: 367.7, B: 22.5, B1: 325.4, B2: 444, 'ØC': 365, 'ØD': 485, 'ØD1': 11.5, 'ØD2': 20, E: 539.15, F: 526.6, G: 293, H: 48.5, HC: 570.6, I: 146.5, J: 520.3, K: 284.3, L: 385, M: 112, N: 364, N1: 284 },
    'VRT-30150': { S: 282 }, 'VRT-30151': { S: 282 }, 'VRT-30152': { S: 314 }, 'VRT-30153': { S: 314 }, 'VRT-30154': { S: 364 },
    'VRT-30155': { S: 282 }, 'VRT-30156': { S: 314 }, 'VRT-30157': { S: 364 }, 'VRT-30185': { S: 282 },
    'VRT-30159': { X: null, Z: null }, 'VRT-30160': { X: null, Z: null }, 'VRT-30161': { X: null }, 'VRT-30162': { X: null },
    'VRT-30163': { X: null, Z: null }, 'VRT-30164': { X: null, Z: null }, 'VRT-30165': { X: null, Z: null },
    'VRT-30166': { X: null }, 'VRT-30167': { X: null }, 'VRT-30168': { X: null },
  },
}

/** DÜZELTMELER'i bir satıra uygular: undefined → ham; null (sku) → satır çıkar; $tam → ham yok sayılır; harf null → harf silinir. */
export function duzeltmeUygula(ham, duz) {
  if (duz === undefined) return ham
  if (duz === null) return null
  const { $tam, ...yeni } = duz
  const sonuc = $tam ? { ...yeni } : { ...ham, ...yeni }
  for (const [h, d] of Object.entries(sonuc)) if (d === null) delete sonuc[h]
  return sonuc
}

/** 'gorsel/olcu/ariett.png' → 'https://medya.venthub.com.tr/olcu/ariett.png' */
export const gorselAdresi = (dosya) => `${MEDYA}/olcu/${basename(dosya)}`

/** 'Vortice LINEO (193047) · s.35' → { belge: 'Vortice LINEO (193047)', sayfa: '35' }; ayrılamazsa belge metnin tamamı, sayfa null. */
export function kaynakAyir(metin) {
  if (typeof metin !== 'string' || !metin) return { belge: null, sayfa: null }
  const m = metin.match(/^(.*?)\s*·\s*[sp]\.\s*(.+)$/)
  return m ? { belge: m[1].trim(), sayfa: m[2].trim() } : { belge: metin.trim(), sayfa: null }
}

/**
 * KTL-190: kaynak belge ham numara olarak gelmişse ("163043") prototipteki gibi ad + numara olsun ("Vortice Industrial Ventilation (163043)").
 * Ad tablosu dizinin KENDİ kayıtlarından çıkar: kaynak metni "<ad> (<numara>)" biçiminde olan her seri o numaranın adını verir.
 * Bir numaraya birden çok yazım düşerse en sık geçen seçilir (eşitlikte seçilmez); hiç ad yoksa belge değişmez (uydurma ad yazılmaz) ve rapora girer.
 * @param {Record<string, object>} dizin
 * @returns {Map<string, string>} numara → ad
 */
export function belgeAdlari(dizin) {
  const adaylar = new Map()
  for (const s of Object.values(dizin)) {
    const metin = s?.olcu?.kaynak?.tr ?? (s?.cizim ?? [])[0]?.kaynak
    const { belge } = kaynakAyir(metin)
    const m = typeof belge === 'string' ? belge.match(/^(.*\S)\s*\((\d{5,6})\)$/) : null
    if (m && /[A-Za-z]{3}/.test(m[1])) { const k = adaylar.get(m[2]) ?? new Map(); k.set(belge, (k.get(belge) ?? 0) + 1); adaylar.set(m[2], k) }
  }
  const sonuc = new Map()
  for (const [numara, yazimlar] of adaylar) {
    const sirali = [...yazimlar].sort((a, b) => b[1] - a[1])
    if (sirali.length === 1 || sirali[0][1] > sirali[1][1]) sonuc.set(numara, sirali[0][0])
  }
  return sonuc
}

/** Ham numara ("163043") ad + numaraya çevrilir; zaten adlıysa ya da adı bilinmiyorsa aynen döner. */
export function belgeAdiTamamla(belge, adlar) {
  if (typeof belge !== 'string' || !/^\d{5,6}$/.test(belge.trim())) return { belge, tamamlandi: false, adsiz: false }
  const ad = adlar.get(belge.trim())
  return ad ? { belge: ad, tamamlandi: true, adsiz: false } : { belge, tamamlandi: false, adsiz: true }
}

/**
 * Paket: canliModeller = Map(sku → durum), aileKodlari = Set (canlıda var olan aile kodları), yuklu = medyada var olan adresler
 * (null = denetleme). Döner: satırlar + dışarıda kalanlar (eşleşmeyen model, olmayan aile, medyada olmayan çizim, boş kalan seri).
 * @param {Record<string, any>} dizin
 * @param {Map<string, string>} canliModeller
 * @param {Set<string>} aileKodlari
 * @param {Set<string> | null} [yuklu]
 * @param {Record<string, Record<string, any>> | null} [konumlar] KTL-186: seri → görsel dosya adı → harf konumu (konumOku)
 */
export function paketKur(dizin, canliModeller, aileKodlari, yuklu = null, konumlar = null) {
  const satirlar = []
  const eslesmeyen = []
  const aileYok = []
  const eksikGorsel = []
  const bosKalan = []
  const sayim = { model: 0, deger: 0, cizim: 0, konumlu: 0, konumsuz: 0, konumluSeri: 0, enBuyukBayt: 0, belgeAdiTamamlanan: 0 }
  const adTablosu = belgeAdlari(dizin)
  /** Ham numarası kalan ve adı dizinde bulunmayan belgeler (belge değişmez, burada raporlanır). */
  const belgeAdsiz = []
  /** Konum verisinde olup dizinde karşılığı olmayan (seri, dosya) çiftleri; konumu olmayan çizimler. */
  const konumsuzCizim = []
  const artikKonum = []
  if (konumlar) {
    for (const [seri, d] of Object.entries(konumlar)) {
      const dosyalar = new Set(((dizin[seri] ?? {}).cizim ?? []).map((z) => basename(z.dosya)))
      for (const dosya of Object.keys(d)) if (!dosyalar.has(dosya)) artikKonum.push({ seri, dosya })
    }
  }
  for (const [kod, s] of Object.entries(dizin)) {
    if (!aileKodlari.has(kod)) { aileYok.push(kod); continue }
    // Prototip anahtarlarının bir kısmı önek taşımaz ("17147", "52302000"); canlı SKU'da önek vardır (VRT-, AVE-, SEA-). Tek önekle eşleşiyorsa canlı SKU kullanılır.
    const kanon = (sku) => {
      if (canliModeller.has(sku)) return sku
      const adaylar = SKU_ONEKLERI.filter((o) => canliModeller.has(o + sku))
      return adaylar.length === 1 ? adaylar[0] + sku : sku
    }
    const yayinda = (sku) => canliModeller.get(kanon(sku)) === 'yayinda'
    const cizim = []
    for (const z of s.cizim ?? []) {
      const gorsel = gorselAdresi(z.dosya)
      if (yuklu && !yuklu.has(gorsel)) { eksikGorsel.push({ seri: kod, gorsel }); continue }
      const oge = { gorsel, kaynakSayfa: z.kaynakSayfa ?? null, modeller: (z.modeller ?? []).filter(yayinda).map(kanon) }
      if (konumlar) {
        const konum = konumlar[kod]?.[basename(z.dosya)]
        if (konum !== undefined) { oge.konum = konum; sayim.konumlu++ } else { sayim.konumsuz++; konumsuzCizim.push({ seri: kod, dosya: basename(z.dosya) }) }
      }
      cizim.push(oge)
    }
    if (konumlar && cizim.some((c) => c.konum !== undefined)) sayim.konumluSeri++
    const olcu = {}
    for (const [ham0, ham] of Object.entries(s.olcu?.deger ?? {})) {
      const sku = kanon(ham0)
      const duzTablo = DUZELTMELER[kod] ?? {}
      // null "satırı çıkar" anlamına gelir; bu yüzden ?? değil, anahtarın varlığına bakılır
      const duz = Object.hasOwn(duzTablo, ham0) ? duzTablo[ham0] : duzTablo[sku]
      const harfler = duzeltmeUygula(ham, duz)
      if (harfler === null) { eslesmeyen.push({ seri: kod, sku, neden: 'kaynakta satır eşlemesi doğrulanamadı' }); continue }
      if (yayinda(sku)) { olcu[sku] = harfler; sayim.model++; sayim.deger += Object.keys(harfler).length } else eslesmeyen.push({ seri: kod, sku, neden: canliModeller.has(sku) ? `yayında değil (${canliModeller.get(sku)})` : 'canlıda yok' })
    }
    if (!cizim.length && !Object.keys(olcu).length) { bosKalan.push(kod); continue }
    const kay = kaynakAyir(s.olcu?.kaynak?.tr ?? (s.cizim ?? [])[0]?.kaynak)
    const bel = belgeAdiTamamla(kay.belge, adTablosu)
    if (bel.tamamlandi) sayim.belgeAdiTamamlanan++
    if (bel.adsiz) belgeAdsiz.push({ seri: kod, belge: kay.belge })
    const kayit = { birim: s.olcu?.birim ?? 'mm', harf: s.olcu?.harf ?? [], cizim, olcu, kaynak: { belge: bel.belge, sayfa: kay.sayfa } }
    if (s.olcuYeri) kayit.olcuYeri = s.olcuYeri
    sayim.cizim += cizim.length
    sayim.enBuyukBayt = Math.max(sayim.enBuyukBayt, pgBayt(kayit))
    satirlar.push({ kod, [KOLON]: kayit })
  }
  return { satirlar, eslesmeyen, aileYok, eksikGorsel, bosKalan, konumsuzCizim, artikKonum, belgeAdsiz, sayim }
}

/** Kuru koşu raporu: beklenen satır sayısı, 0 hata, silme/ekleme yok, hedef dışı kolon yok. */
export function raporDenetle(rapor, adet) {
  const h = []
  const o = rapor.ozet ?? {}
  if (!rapor.ok || o.hata) {
    for (const s of rapor.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  h.push(...atlandiHatalari(o))
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  for (const s of rapor.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => k !== KOLON && k !== 'kod')
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

const DEGERLI = ['kiraci', 'cikti', 'geri-al', 'dizin', 'konum']
export function argumanlar(argv) {
  const a = { yaz: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'yaz') { a.yaz = true; continue }
    if (ad === 'sadece-paket') { a['sadece-paket'] = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    const deger = argv[++i]
    if (!deger || deger.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[ad] = deger
  }
  return a
}

/**
 * KTL-306 (OPS kararı, 24 Aralık): bu motorun paketi canlı `olcu_cizimi` değerinin GERİSİNDE (26 aile farkı ölçüldü: Lineo A harfi OPS-865,
 * CA V0 dört model, CA WE D bağıntı, kaynak notları). Yazım bayrağı bu yüzden durur; olcu_cizimi değişikliği genel yazıcıyla (`scripts/db/product-data/veri-paketi-yaz.mjs`)
 * satır satır yapılır. Geri alma (`--geri-al <yedek>`) ve kuru koşu etkilenmez.
 */
export function yazimDurdur(a) {
  if (a.yaz && !a['geri-al']) {
    throw new Error('YAZIM DURDURULDU: canlı olcu_cizimi bu motorun paketinden daha ileride (KTL-306: 26 aile farkı); paketi yazmak canlıdaki doğru veriyi siler. Genel yazıcıyı kullan: scripts/db/product-data/veri-paketi-yaz.mjs. Geri alma ve kuru koşu çalışır.')
  }
}

async function adresVarMi(adres) {
  const r = await fetch(adres, { method: 'HEAD', signal: AbortSignal.timeout(8000) })
  if (r.status === 200) return true
  if (r.status === 404) return false
  throw new Error(`HEAD ${adres} beklenmeyen durum ${r.status}`)
}

async function main() {
  const a = argumanlar(process.argv.slice(2))
  yazimDurdur(a)
  const { kiraci, cikti, yaz } = a
  if (!kiraci || !cikti) throw new Error('Kullanım: --kiraci <uuid> --cikti <dizin> [--yaz] [--geri-al <yedek.json>]')
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anahtar) throw new Error('SUPABASE_URL (ya da NEXT_PUBLIC_SUPABASE_URL) ve SUPABASE_SERVICE_ROLE_KEY gerekli')
  const baslik = { apikey: anahtar, Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }
  const istek = async (yol, secenek = {}) => {
    const r = await fetch(`${url}/rest/v1/${yol}`, { ...secenek, headers: baslik, signal: AbortSignal.timeout(20000) })
    const g = await r.json().catch(() => null)
    if (!r.ok) throw new Error(`${yol.split('?')[0]}: HTTP ${r.status} ${g?.message ?? ''}`)
    return g
  }
  const yukle = (satirlar, kuru) => istek('rpc/katalog_yukle', {
    method: 'POST',
    body: JSON.stringify({ p_tenant_id: kiraci, p_tablo: TABLO, p_satirlar: satirlar, p_kaynak: 'katalog_betigi', p_kuru_kosu: kuru }),
  })
  // --sadece-paket: kolon yokken de paketi kurar ve sayıları basar (RPC çağrılmaz, hiçbir şey yazılmaz).
  const sadecePaket = a['sadece-paket'] === true
  if (!sadecePaket) {
    try { await istek(`${TABLO}?select=${KOLON}&limit=1`) } catch (e) {
      throw new Error(`${TABLO}.${KOLON} kolonu canlıda yok (ALTYAPI migration'ı uygulanmadı): kuru koşu başlatılmadı. ${e.message}`)
    }
  }
  const k = encodeURIComponent(kiraci)
  const dizin = dizinOku(a.dizin)
  const aileler = await istek(`${TABLO}?select=id,kod,durum${sadecePaket ? '' : `,${KOLON}`}&tenant_id=eq.${k}&limit=1000`)
  if (aileler.length >= 1000) throw new Error('aile sayısı 1000 sınırında: sayfalama gerekir')
  const modeller = []
  for (let off = 0; ; off += 1000) {
    const s = await istek(`katalog_model?select=sku,durum&tenant_id=eq.${k}&order=sku&limit=1000&offset=${off}`)
    modeller.push(...s)
    if (s.length < 1000) break
  }
  const geriAl = a['geri-al']
  let satirlar
  let rapor = null
  if (geriAl) {
    const y = JSON.parse(readFileSync(geriAl, 'utf8'))
    if (y.tablo !== TABLO || y.kiraci !== kiraci || !Array.isArray(y.satirlar)) throw new Error('yedek dosyası bu iş ya da kiracı için değil')
    satirlar = y.satirlar.map((s) => ({ kod: s.kod, [KOLON]: s[KOLON] ?? null }))
  } else {
    const adresler = [...new Set(Object.values(dizin).flatMap((s) => (s.cizim ?? []).map((z) => gorselAdresi(z.dosya))))]
    const yuklu = new Set()
    for (let i = 0; i < adresler.length; i += 10) {
      const ok = await Promise.all(adresler.slice(i, i + 10).map(adresVarMi))
      adresler.slice(i, i + 10).forEach((ad, j) => { if (ok[j]) yuklu.add(ad) })
    }
    rapor = paketKur(dizin, new Map(modeller.map((m) => [m.sku, m.durum])), new Set(aileler.map((x) => x.kod)), yuklu, konumOku(a.konum))
    satirlar = rapor.satirlar
    mkdirSync(cikti, { recursive: true })
    writeFileSync(join(cikti, 'olcu-cizimi-disarida-kalanlar.json'), JSON.stringify({ eslesmeyenModel: rapor.eslesmeyen, canlidaOlmayanAile: rapor.aileYok, medyadaOlmayanCizim: rapor.eksikGorsel, bosKalanSeri: rapor.bosKalan, konumsuzCizim: rapor.konumsuzCizim, artikKonum: rapor.artikKonum, belgeAdsiz: rapor.belgeAdsiz }, null, 1))
    console.log(`PAKET: ${satirlar.length} aile · ${rapor.sayim.model} model · ${rapor.sayim.deger} değer · ${rapor.sayim.cizim} çizim (${adresler.length} görsel adresi, medyada olmayan çizim ${rapor.eksikGorsel.length})`)
    console.log(`BELGE ADI: ${rapor.sayim.belgeAdiTamamlanan} seride ham numara ad + numaraya çevrildi · adı bulunamayan ham numara ${rapor.belgeAdsiz.length}`)
    console.log(`KONUM: ${rapor.sayim.konumluSeri} seri · ${rapor.sayim.konumlu} çizimde konum · konumsuz çizim ${rapor.sayim.konumsuz} · artık konum kaydı ${rapor.artikKonum.length} · en büyük satır ${rapor.sayim.enBuyukBayt} bayt (sınır ${BAYT_SINIRI})`)
    if (rapor.sayim.enBuyukBayt > BAYT_SINIRI) throw new Error(`olcu_cizimi satırı ${rapor.sayim.enBuyukBayt} bayt: CHECK sınırı ${BAYT_SINIRI} aşılıyor`)
    console.log(`DIŞARIDA: eşleşmeyen model ${rapor.eslesmeyen.length} · canlıda olmayan aile ${rapor.aileYok.length} · boş kalan seri ${rapor.bosKalan.length} (liste: ${join(cikti, 'olcu-cizimi-disarida-kalanlar.json')})`)
  }
  if (sadecePaket) return console.log('SADECE PAKET: kolon denetlenmedi, RPC çağrılmadı, hiçbir şey yazılmadı.')
  console.log(`${geriAl ? 'GERİ ALMA' : 'HEDEF'}: ${TABLO}.${KOLON} · ${satirlar.length} satır · ${yaz ? 'YAZIM' : 'KURU KOŞU'}`)
  const kuru = await yukle(satirlar, true)
  console.log(`RPC kuru koşu: ${JSON.stringify(kuru.ozet)}`)
  const sorun = raporDenetle(kuru, satirlar.length)
  if (sorun.length) throw new Error(`KURU KOŞU REDDEDİLDİ\n  ${sorun.join('\n  ')}`)
  if (!yaz) return console.log('KURU KOŞU temiz; hiçbir şey yazılmadı.')

  mkdirSync(cikti, { recursive: true })
  const damga = new Date().toISOString().replace(/[:.]/g, '-')
  const yedek = join(cikti, `yedek-${TABLO}-${KOLON}-${damga}.json`)
  if (!geriAl) writeFileSync(yedek, JSON.stringify({ tablo: TABLO, kiraci, satirlar: aileler.map((x) => ({ kod: x.kod, [KOLON]: x[KOLON] ?? null })) }, null, 1))
  console.log(geriAl ? 'Geri alma: yedek yeniden yazılmadı.' : `Yedek: ${yedek}`)
  const r = await yukle(satirlar, false)
  writeFileSync(join(cikti, `yazim-${TABLO}-${KOLON}-${damga}.json`), JSON.stringify(r, null, 1))
  const sonra = await istek(`${TABLO}?select=kod,${KOLON}&tenant_id=eq.${k}&limit=1000`)
  const yanlis = satirlar.filter((s) => !jsonbEsit(sonra.find((x) => x.kod === s.kod)?.[KOLON], s[KOLON]))
  if (yanlis.length) throw new Error(`YAZILDI ama ${yanlis.length} satır istenen değerde değil (yedek: ${yedek})`)
  atlandiDurdur(r.ozet)
  console.log(`YAZILDI ve doğrulandı: ${JSON.stringify(r.ozet)}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => { console.error(e.message); process.exit(1) })
}
