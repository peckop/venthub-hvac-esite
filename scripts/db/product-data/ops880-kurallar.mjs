/**
 * OPS-880 (kart KTL-261): 16 seri ailesinin (katalog_ust_aile) `icerik` jsonb'u, Venthub New aile dışa aktarımından (`<aile>.tr.json` + `<aile>.en.json`).
 * SAF fonksiyonlar (ağ yok, DB yok); koşucu `ops880-yaz.mjs`, testi `__tests__/ops880-paketi.test.ts`.
 *
 * Biçim (okuyucu `apps/site/lib/katalog/sayfa/aile-icerik.ts`): kaynak {tr,en}, ozet{<seri kodu>:{metin,sinir}}, sss[{s,c}], sesNot {tr,en} (prototipte varsa).
 * `iddia` prototipte yok → yazılmaz. `katalogModu` bu pakette YOK (katalog modu paketi KTL-262, görseller yüklendikten sonra). `aksesuar`, `kesit`, `motorTipi`,
 * `teknikOzet`, `katalog.sayfalar` okuyucunun okumadığı alanlardır, yazılmaz. Metin prototipten aynen; çeviri, yeniden yazım yok: iki dilden biri boşsa o alan yazılmaz.
 * Doğruluk kapısı: `ops880-haric.json` öğe düzeyinde eleme (`ozet.<seri>.metin`, `ozet.<seri>.sinir`, `sss[i]`, `sesNot`, `kaynak`); yalnız icerik'i boş ailelere yazılır.
 */
import { createHash } from 'node:crypto'
import { jsonbEsit } from '../../icerik-hatti/jsonb-esit.mjs'

export const AILELER = ['air-door', 'ca-in-line', 'ca-md', 'punto', 'radon', 'torrette', 'vario', 'vort-hri', 'vort-jet', 'vort-mpc', 'vort-qbk-he', 'vort-quadro', 'vorticel', 'vorticel-novita', 'vorticent-c', 'vorticent-crc']
export const KOLON = 'icerik'
export const TABLO = 'katalog_ust_aile'
export const SINIR_BAYT = 65536
const TR_HARF = /[ğüşıöçĞÜŞİÖÇ]/

export const sha = (s) => createHash('sha256').update(s).digest('hex')
const dolu = (v) => typeof v === 'string' && v.trim() !== ''
const cift = (tr, en) => (dolu(tr) && dolu(en) ? { tr: tr.trim(), en: en.trim() } : null)

/**
 * Bir ailenin icerik'ini kurar. `trVeri`/`enVeri`: prototip dosyaları (ayrıştırılmış); `seriKodlari`: `_aileler.json` satırındaki [[canlı kod, prototip slug]].
 * Dönüş: { icerik, uyari[] } — uyarı: iki dilde sayı farkı, eşlenemeyen seri.
 */
export function icerikKur(trVeri, enVeri, seriKodlari) {
  const uyari = []
  const slugKod = new Map(seriKodlari.map(([kod, slug]) => [slug, kod]))
  const icerik = {}
  const kaynak = cift(trVeri.kaynak, enVeri.kaynak)
  if (kaynak) icerik.kaynak = kaynak
  const ozet = {}
  for (const [slug, o] of Object.entries(trVeri.ozet ?? {})) {
    const kod = slugKod.get(slug)
    if (!kod) { uyari.push(`ozet: ${slug} canlı kodla eşlenmedi`); continue }
    const e = enVeri.ozet?.[slug] ?? {}
    const metin = cift(o.metin, e.metin)
    const sinir = cift(o.sinir, e.sinir)
    if (metin || sinir) ozet[kod] = { metin, sinir }
  }
  if (Object.keys(ozet).length) icerik.ozet = ozet
  const sss = []
  const trS = trVeri.sss ?? []
  const enS = enVeri.sss ?? []
  if (trS.length !== enS.length) uyari.push(`sss: TR ${trS.length}, EN ${enS.length} öğe`)
  trS.forEach((q, i) => {
    const s = cift(q.soru, enS[i]?.soru)
    const c = cift(q.cevap, enS[i]?.cevap)
    if (s && c) sss.push({ s, c })
    else uyari.push(`sss[${i}]: iki dilde dolu değil`)
  })
  if (sss.length) icerik.sss = sss
  const sesNot = cift(trVeri.sesNot, enVeri.sesNot)
  if (sesNot) icerik.sesNot = sesNot
  return { icerik, uyari }
}

/** İçeriğin öğe yolları: kaynak, ozet.<seri>.metin, ozet.<seri>.sinir, sss[i], sesNot (hariç dosyasıyla aynı dil). */
export function ogeYollari(icerik) {
  const y = []
  if (icerik.kaynak) y.push('kaynak')
  for (const [kod, o] of Object.entries(icerik.ozet ?? {})) {
    if (o.metin) y.push(`ozet.${kod}.metin`)
    if (o.sinir) y.push(`ozet.${kod}.sinir`)
  }
  ;(icerik.sss ?? []).forEach((_, i) => y.push(`sss[${i}]`))
  if (icerik.sesNot) y.push('sesNot')
  return y
}

/**
 * Öğeleri çıkarır. Yol kaynak içerikte yoksa `bulunamayan`a girir (koşucu HATA verir). sss öğeleri kaynak sırasına göre numaralıdır (çıkarma sonrası kaydırma yok:
 * önce hepsi işaretlenir, sonra süzülür). Boşalan ozet girdisi düşer; boşalan bölüm anahtarı kalkar.
 */
export function ogeCikar(icerik, yollar) {
  const bulunamayan = []
  const cik = JSON.parse(JSON.stringify(icerik))
  const silSss = new Set()
  let cikarilan = 0
  for (const y of yollar) {
    let m
    if (y === 'kaynak' && cik.kaynak) { delete cik.kaynak; cikarilan++ }
    else if (y === 'sesNot' && cik.sesNot) { delete cik.sesNot; cikarilan++ }
    else if ((m = /^ozet\.([a-z0-9-]+)\.(metin|sinir)$/.exec(y)) && cik.ozet?.[m[1]]?.[m[2]]) { cik.ozet[m[1]][m[2]] = null; cikarilan++ }
    else if ((m = /^sss\[(\d+)\]$/.exec(y)) && icerik.sss?.[Number(m[1])]) { silSss.add(Number(m[1])); cikarilan++ }
    else bulunamayan.push(y)
  }
  if (cik.ozet) {
    for (const [kod, o] of Object.entries(cik.ozet)) if (!o.metin && !o.sinir) delete cik.ozet[kod]
    if (!Object.keys(cik.ozet).length) delete cik.ozet
  }
  if (cik.sss) {
    cik.sss = cik.sss.filter((_, i) => !silSss.has(i))
    if (!cik.sss.length) delete cik.sss
  }
  return { icerik: cik, cikarilan, bulunamayan }
}

/** Biçim ve dil denetimi: her metin {tr,en} dolu; EN Türkçe harf taşımaz; garanti/stok/teslim sözü yok; boyut sınırı. */
export function icerikIhlalleri(icerik) {
  const h = []
  if (!icerik || typeof icerik !== 'object' || Array.isArray(icerik)) return ['icerik nesne değil']
  if (!Object.keys(icerik).length) h.push('icerik boş')
  const enlar = []
  const gez = (x) => { if (x && typeof x === 'object') { if (typeof x.en === 'string') enlar.push(x.en); Object.values(x).forEach(gez) } }
  gez(icerik)
  for (const e of enlar) if (TR_HARF.test(e)) h.push(`EN metin Türkçe harf taşıyor: ${e.slice(0, 60)}`)
  const metin = JSON.stringify(icerik)
  if (Buffer.byteLength(metin) > SINIR_BAYT) h.push(`icerik ${Buffer.byteLength(metin)} bayt (sınır ${SINIR_BAYT})`)
  if (/\bgaranti(?! etmez)|\bstokta|teslim süresi|(?<!not )guarantee(?!d minimum)|in stock|delivery time/i.test(metin)) h.push('garanti/stok/teslim süresi ifadesi var (VentHub sözü yazılmaz; kaynaktan değilse elenir)')
  return h
}

/** Paket özeti: aileler sıralı {kod, icerik}, kaynak dizin sha'sı ve hariç sha'sı. */
export function paketOzeti(hedefler, kaynakSha, haricSha) {
  const sirali = [...hedefler].sort((a, b) => (a.kod < b.kod ? -1 : 1)).map((x) => ({ kod: x.kod, icerik: x.icerik }))
  return sha(JSON.stringify({ hedefler: sirali, kaynakSha, haricSha }))
}

export function dizinOzeti(dosyalar) {
  return sha(JSON.stringify([...dosyalar].sort((a, b) => (a.ad < b.ad ? -1 : 1)).map((d) => [d.ad, sha(d.metin.replace(/\r\n/g, '\n'))])))
}

/** Önceki değer kilidi: her aile canlıda tam 1 satır, yayında ve icerik boş (null); dolu olan yazılmaz, listelenir. */
export function kilit(satirlar, kodlar) {
  const hazir = []
  const atlanan = []
  const h = []
  if (satirlar.length && !(KOLON in satirlar[0])) return { hazir, atlanan, ihlal: ['MIGRATION YOK: katalog_ust_aile.icerik kolonu canlıda yok'] }
  for (const kod of kodlar) {
    const a = satirlar.filter((s) => s.kod === kod)
    if (a.length !== 1) { h.push(`${kod}: canlıda ${a.length} satır (tam 1 beklenir)`); continue }
    if (a[0].durum !== 'yayinda') { h.push(`${kod}: durum ${a[0].durum}, yayında olmalı`); continue }
    if (a[0][KOLON] !== null && a[0][KOLON] !== undefined) { atlanan.push(`${kod}: icerik dolu (yazılmaz)`); continue }
    hazir.push(kod)
  }
  return { hazir, atlanan, ihlal: h }
}

/** Yedek denetimi: yalnız hazır kodların önceki icerik'i, hepsi boş (null) olmalı. */
export function yedekDenetle(yedek, kiraci) {
  const h = []
  if (yedek?.is !== 'ops880' || yedek.kiraci !== kiraci) h.push('yedek dosyası bu iş ya da kiracı için değil')
  const s = yedek?.satirlar ?? []
  if (!s.length) h.push('yedekte satır yok')
  for (const x of s) {
    if (Object.keys(x).sort().join() !== 'icerik,kod') h.push(`yedek satırı yalnız {kod, icerik} taşımalı: ${x.kod}`)
    else if (x.icerik !== null) h.push(`${x.kod}: yedekteki önceki icerik boş (null) olmalı`)
  }
  return h
}

/** Geri alma kilidi: canlı icerik yazılan değer ya da yedek (null) olmalı; üçüncü değer → DUR. */
export function geriAlmaKarari(canli, yazilan) {
  if (canli === null || canli === undefined) return 'is-yok'
  // jsonb anahtar sırasını değiştirir; kıyas sıradan bağımsız olmalı (JSON.stringify kıyası geri almayı hiç çalıştırmazdı)
  return jsonbEsit(canli, yazilan) ? 'geri-al' : 'dur'
}
