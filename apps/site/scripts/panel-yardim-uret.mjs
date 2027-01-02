/**
 * TSR-279: panel yardım sözlüğünü üretir (sayfa adımları). Cetvel: docs/standards/i18n-localization-standard.md, CLAUDE.md kural 7.
 *
 * Neden ayrı betik, `sozluk-birlestir.mjs`'e ek kip değil: birleşik sözlük DÜZ `anahtar: dizgi` haritasıdır ve çıktısı (tr.ts, en.ts,
 * kaynak-ozeti.json) kapı testiyle bayt bayt sabitlidir; yardım ise sayfa → bölümler → { baslik, adimlar[] } yapısıdır (düzleştirilirse
 * "yd.s-…" anahtarına dönüşür ve istemci paketine binen ~1 MB sözlüğe girer). Ortak yardımcılar (özet, sıra, satır sonu) birleştirme
 * betiğinden alınır; kural aynıdır: UTF-16 kod birimi sırası, LF, BOM yok, değerlere dokunulmaz, alt çizgi önekli alan (`_not`) çıktıya girmez.
 *
 * Kullanım (kaynak klasörü CI'da YOK; betik yerelde, prototip kopyasıyla koşar):
 *   node apps/site/scripts/panel-yardim-uret.mjs --kaynak C:/tmp/ops653/site            # yazar
 *   node apps/site/scripts/panel-yardim-uret.mjs --kaynak C:/tmp/ops653/site --kontrol  # yazmaz; çıktıyla bayt bayt kıyaslar
 * Kaynak klasörü VENTHUB_SOZLUK_KAYNAK ortam değişkeninden de gelir.
 *
 * Çıktılar (apps/site/i18n/sozluk/): panel-yardim.tr.json, panel-yardim.en.json, panel-yardim-ozeti.json (kaynak sha256 + sayımlar;
 * CI'da kaynak olmadığı için kapı testi bu özete bakar). EN dosyası yalnız prototipte EN metni YAZILMIŞ sayfaları taşır; eksik sayfa
 * uydurulmaz (çözümde TR'ye düşme prototipin kendi davranışıdır: `lib/panel/yardim/coz.ts`).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { kodBirimiSirasi, metaMi, ozetle, satirSonuLF } from './sozluk-birlestir.mjs'

export const KAYNAK_DOSYASI = 'panel/assets/ornek/panel-yardim.json'

const BU_KLASOR = path.dirname(fileURLToPath(import.meta.url))
export const CIKTI_KLASORU = path.resolve(BU_KLASOR, '../i18n/sozluk')

/** Ham dil nesnesini doğrular ve sıralı, meta alansız hâle getirir: { sayfa: [{ baslik, adimlar }] }. */
export function dilTemizle(nesne, etiket) {
  if (nesne === null || typeof nesne !== 'object' || Array.isArray(nesne)) throw new Error(`${etiket}: kök bir nesne olmalı`)
  const cikti = {}
  for (const anahtar of Object.keys(nesne).filter((a) => !metaMi(a)).sort(kodBirimiSirasi)) {
    const bolumler = nesne[anahtar]
    if (!Array.isArray(bolumler)) throw new Error(`${etiket}: "${anahtar}" bölüm dizisi değil`)
    cikti[anahtar] = bolumler.map((bolum, i) => {
      if (bolum === null || typeof bolum !== 'object' || Array.isArray(bolum)) throw new Error(`${etiket}: "${anahtar}"[${i}] nesne değil`)
      const fazla = Object.keys(bolum).filter((a) => a !== 'baslik' && a !== 'adimlar' && !metaMi(a))
      if (fazla.length) throw new Error(`${etiket}: "${anahtar}"[${i}] bilinmeyen alan ${JSON.stringify(fazla)}`)
      if (typeof bolum.baslik !== 'string') throw new Error(`${etiket}: "${anahtar}"[${i}] başlık dizgi değil`)
      if (!Array.isArray(bolum.adimlar) || bolum.adimlar.some((a) => typeof a !== 'string')) {
        throw new Error(`${etiket}: "${anahtar}"[${i}] adımlar dizgi dizisi değil`)
      }
      return { baslik: bolum.baslik, adimlar: [...bolum.adimlar] }
    })
  }
  return cikti
}

/** Çıktı metni: iki boşluk girintili JSON, LF, BOM yok, sonda tek satır sonu. */
export function jsonMetni(nesne) {
  return `${JSON.stringify(nesne, null, 2)}\n`
}

/** Kaynak metninden iki dilin çıktı nesneleri ve metinleri. TR'de olmayan EN sayfası (ölü kayıt) hatadır. */
export function uret(kaynakMetni) {
  const ham = JSON.parse(kaynakMetni)
  const tr = dilTemizle(ham.tr, 'tr')
  const en = dilTemizle(ham.en, 'en')
  const yetim = Object.keys(en).filter((a) => !(a in tr))
  if (yetim.length) throw new Error(`EN'de olup TR'de olmayan sayfa: ${JSON.stringify(yetim)}`)
  const trMetin = jsonMetni(tr)
  const enMetin = jsonMetni(en)
  const enEksik = Object.keys(tr).filter((a) => !(a in en))
  const ozet = {
    aciklama: 'apps/site/scripts/panel-yardim-uret.mjs tarafından üretilir; elle düzenlenmez. CI kaynak klasörünü görmez, kapı testi bu özete ve çıktı dosyalarına bakar.',
    kaynak: { dosya: KAYNAK_DOSYASI, sha256: ozetle(kaynakMetni) },
    sayim: {
      trSayfa: Object.keys(tr).length,
      enSayfa: Object.keys(en).length,
      trBolum: Object.values(tr).reduce((t, b) => t + b.length, 0),
      trAdim: Object.values(tr).reduce((t, b) => t + b.reduce((s, x) => s + x.adimlar.length, 0), 0),
    },
    enEksikSayfalar: enEksik,
    cikti: {
      'panel-yardim.tr.json': { sha256: ozetle(trMetin) },
      'panel-yardim.en.json': { sha256: ozetle(enMetin) },
    },
  }
  return { tr, en, trMetin, enMetin, ozet, ozetMetin: jsonMetni(ozet) }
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
    yaz('Kullanım: node apps/site/scripts/panel-yardim-uret.mjs --kaynak <prototip kökü> [--kontrol]')
    process.exitCode = 2
    return
  }
  const dosya = path.join(path.resolve(arg.kaynak), KAYNAK_DOSYASI)
  if (!existsSync(dosya)) throw new Error(`kaynak dosya yok: ${dosya}`)
  const { ozet, trMetin, enMetin, ozetMetin } = uret(readFileSync(dosya, 'utf8'))
  yaz(`Sayfa: TR ${ozet.sayim.trSayfa}, EN ${ozet.sayim.enSayfa}; TR bölüm ${ozet.sayim.trBolum}, adım ${ozet.sayim.trAdim}`)
  yaz(`EN'de eksik sayfa (${ozet.enEksikSayfalar.length}): ${ozet.enEksikSayfalar.join(', ')}`)

  const hedefler = [
    ['panel-yardim.tr.json', trMetin],
    ['panel-yardim.en.json', enMetin],
    ['panel-yardim-ozeti.json', ozetMetin],
  ]
  if (arg.kontrol) {
    let fark = 0
    for (const [ad, metin] of hedefler) {
      const hedef = path.join(CIKTI_KLASORU, ad)
      const mevcut = existsSync(hedef) ? satirSonuLF(readFileSync(hedef, 'utf8')) : null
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
