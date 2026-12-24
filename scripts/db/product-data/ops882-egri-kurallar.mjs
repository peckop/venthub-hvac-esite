/**
 * OPS-882 (kart KTL-264): hiç eğrisi olmayan modellere kademe satırı (egri_pq) ekleme paketi: SAF kurallar (ağ ve dosya yok; testli).
 * Kaynak: Venthub New prototip dışa aktarımı `veri/icerik/<seri>.json` egri[<içerik anahtarı>]. Yalnız egri_pq yazılır (egri_pw yazılmaz: site okumuyor, KTL-244 gibi).
 * OPS kuralları (24 Aralık): paket birimi MODEL (yarım eğri takımı yazılmaz); prototipteki etiket aynen, etiketsiz eğri yazılmaz;
 *   (a) tabloda en çok debi varsa eğrinin serbest ucu (son nokta debisi) ≤%5, tabloda en çok basınç da varsa eğrinin ilk nokta basıncı ≤%5; yalnız debi varsa basınç "kıyaslanamadı" diye ayrı sayılır;
 *   (b) yalnız nominal nokta varsa eğri nominal debide nominal basıncı ≤%5 vermeli (doğrusal ara değer), nominal debi eğri aralığı dışındaysa yazılmaz; max alanı da varsa (a) de uygulanır;
 *   tablo değeri tam hız eğrisine aittir (en yüksek serbest üfleme debili eğri); başka devrin eğrisiyle kıyaslanmaz;
 *   (c) fan yasasıyla ölçeklenmiş eğri içeren model pakete girmez (ayrı liste); UnoPIM'de aynı modelin eğrisi varsa uçları ≤%5 uyuşmalı, çelişen yazılmaz;
 *   hiç tablo değeri olmayan modelde UnoPIM eğrisi doğrulamıyorsa yazılmaz.
 */
import { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim } from '../../icerik-hatti/katalog-lineo-es-kademe.mjs'

export const ESIK = 0.05
const SHA = /^[0-9a-f]{64}$/

const sapma = (a, b) => Math.abs((a - b) / b)
const sayi = (x) => (x === null || x === undefined || x === '' ? NaN : Number(x))
const pozitif = (x) => Number.isFinite(x) && x > 0

/** Fan yasasıyla ölçeklenmiş (türetilmiş) eğri etiketi: katalog okuması değildir. */
export const turetilmisMi = (e) => /fan yasas|scaled from/i.test(`${e?.tr ?? ''} ${e?.en ?? ''}`)

/** Eğri biçimi: en az 8 nokta, debi artan, sonlu sayılar, basınç ≥ 0 (q=0'dan başlama şartı yok: bazı eğriler çalışma aralığından başlar). */
export function egriBicimiHatalari(pq) {
  const h = []
  if (!Array.isArray(pq) || pq.length < 8) return ['eğri en az 8 nokta olmalı']
  if (!pq.every((n) => Array.isArray(n) && n.length === 2 && Number.isFinite(n[0]) && Number.isFinite(n[1]))) return ['eğri noktaları [q, p] sayı çifti olmalı']
  for (let i = 1; i < pq.length; i++) if (!(pq[i][0] > pq[i - 1][0])) { h.push(`q artmıyor (nokta ${i})`); break }
  if (pq.some((n) => n[1] < 0)) h.push('negatif basınç noktası var')
  return h
}

/** Modelin tablo değerleri (teknik alanlarından): en çok debi/basınç ve nominal nokta. */
export function tabloDegerleri(teknik = {}) {
  const t = teknik ?? {}
  return {
    maxQ: sayi(t.max_delivery_m3h),
    maxP: [t.max_static_pressure_pa, t.max_pressure_pa, t.max_total_pressure_pa].map(sayi).find(pozitif) ?? NaN,
    nomQ: sayi(t.nominal_delivery_m3h),
    nomP: sayi(t.nominal_static_pressure_pa),
  }
}

/** Doğrusal ara değer; debi eğri aralığının dışındaysa null. */
export function arayaDeger(pq, q) {
  if (!pq?.length || q < pq[0][0] || q > pq[pq.length - 1][0]) return null
  for (let i = 1; i < pq.length; i++) {
    if (q <= pq[i][0]) {
      const [q0, p0] = pq[i - 1]
      const [q1, p1] = pq[i]
      return q1 === q0 ? p1 : p0 + ((p1 - p0) * (q - q0)) / (q1 - q0)
    }
  }
  return null
}

/** Tam hız eğrisi: serbest üfleme debisi (son nokta q) en yüksek olan; eşitse ilki. */
export const tamHizIndeksi = (egriler) => egriler.reduce((b, e, i) => (e.pq[e.pq.length - 1][0] > egriler[b].pq[egriler[b].pq.length - 1][0] ? i : b), 0)

/** UnoPIM pq_curve metni/dizisi → [[q,p],…] ya da null. */
export function unoEgrisi(ham) {
  if (ham === null || ham === undefined || ham === '') return null
  try {
    const a = typeof ham === 'string' ? JSON.parse(ham) : ham
    return Array.isArray(a) && a.length >= 2 && a.every((n) => Array.isArray(n) && n.length === 2) ? a : null
  } catch { return null }
}

export const KESIK_UC_ESIK = 0.02

/**
 * ADLI İSTİSNA (OPS kararı, 24 Aralık, #3590): serbest üfleme debisi tablodan %5'ten fazla ayrışan eğri yine de yazılabilir, yalnız şu şartlar birlikteyse:
 * (1) eğri etiketindeki devir (d/dk) tablodaki en yüksek devirle (`rpm_max`) aynı, (2) tablonun nominal noktasında (debi, statik basınç) eğri ≤%2 sapar
 * (doğrusal ara değer, nominal debi eğri aralığında), (3) eğri olduğu yerde biter: uca nokta eklenmez, uzatılmaz.
 * Genel ≤%5 eşiği GEVŞEMEZ; en yüksek basınç ve diğer denetimler aynen geçerlidir.
 */
export function kesikUcIstisnasi(egri, tam, teknik, t) {
  const devir = Number(/(\d{3,4})\s*d\/dk/i.exec(egri?.tr ?? '')?.[1])
  const tablo = Number(teknik?.rpm_max)
  if (!(devir > 0) || !(tablo > 0) || devir !== tablo) return false
  if (!pozitif(t.nomQ) || !pozitif(t.nomP)) return false
  const p = arayaDeger(tam, t.nomQ)
  return p !== null && sapma(p, t.nomP) <= KESIK_UC_ESIK
}

/**
 * Tek modelin hükmü: { karar: 'yaz'|'yazma', sebep, notlar[], tamHiz }.
 * `egriler`: [{ tr, en, pq }] prototip sırasıyla; `teknik`: canlı model teknik alanı; `uno`: UnoPIM pq_curve (ya da null).
 */
export function modelHukmu(egriler, teknik, uno) {
  const notlar = []
  const yazma = (sebep) => ({ karar: 'yazma', sebep, notlar, tamHiz: null })
  if (!egriler?.length) return yazma('prototipte eğri yok')
  if (egriler.some((e) => turetilmisMi(e))) return yazma('fan yasasıyla ölçeklenmiş eğri içeriyor')
  if (egriler.some((e) => !e.tr?.trim() || !e.en?.trim())) return yazma('etiketsiz eğri')
  for (const [i, e] of egriler.entries()) {
    const b = egriBicimiHatalari(e.pq)
    if (b.length) return yazma(`eğri ${i + 1} biçimi: ${b.join('; ')}`)
  }
  const etiketler = egriler.map((e) => `${e.tr}|${e.en}`)
  if (new Set(etiketler).size !== etiketler.length) return yazma('aynı etikete sahip birden çok eğri')
  const ix = tamHizIndeksi(egriler)
  const tam = egriler[ix].pq
  const qn = tam[tam.length - 1][0]
  const p0 = tam[0][1]
  const t = tabloDegerleri(teknik)
  let karsilastirildi = false
  if (pozitif(t.maxQ)) {
    karsilastirildi = true
    if (sapma(qn, t.maxQ) > ESIK && kesikUcIstisnasi(egriler[ix], tam, teknik, t)) {
      notlar.push(`kesik uç istisnası: eğri ucu ${qn}, tablo ${t.maxQ} m³/h; devir tabloyla aynı, nominalde sapma ≤%2`)
    } else if (sapma(qn, t.maxQ) > ESIK) return yazma(`serbest üfleme debisi tabloyla uyuşmuyor (eğri ${qn}, tablo ${t.maxQ} m³/h, %${(sapma(qn, t.maxQ) * 100).toFixed(1)})`)
    if (pozitif(t.maxP)) {
      if (sapma(p0, t.maxP) > ESIK) return yazma(`en yüksek basınç tabloyla uyuşmuyor (eğri ${p0}, tablo ${t.maxP} Pa, %${(sapma(p0, t.maxP) * 100).toFixed(1)})`)
    } else notlar.push('basınç kıyaslanamadı (tabloda en çok basınç yok)')
  }
  if (pozitif(t.nomQ) && pozitif(t.nomP)) {
    karsilastirildi = true
    const p = arayaDeger(tam, t.nomQ)
    if (p === null) return yazma(`nominal debi (${t.nomQ} m³/h) eğri aralığının dışında (${tam[0][0]}–${qn})`)
    if (sapma(p, t.nomP) > ESIK) return yazma(`nominal noktada basınç tabloyla uyuşmuyor (eğri ${p.toFixed(1)}, tablo ${t.nomP} Pa, %${(sapma(p, t.nomP) * 100).toFixed(1)})`)
    notlar.push('nominal nokta eğriyle doğrulandı')
  }
  const u = unoEgrisi(uno)
  if (u) {
    const uq = u[u.length - 1][0]
    const up = u[0][1]
    if (pozitif(uq) && sapma(qn, uq) > ESIK) return yazma(`UnoPIM eğrisiyle çelişiyor (serbest üfleme debisi eğri ${qn}, UnoPIM ${uq})`)
    if (pozitif(up) && sapma(p0, up) > ESIK) return yazma(`UnoPIM eğrisiyle çelişiyor (en yüksek basınç eğri ${p0}, UnoPIM ${up})`)
    notlar.push('UnoPIM eğrisiyle uyuşuyor')
    karsilastirildi = true
  }
  if (!karsilastirildi) return yazma('tablo değeri ve UnoPIM eğrisi yok (doğrulanamadı)')
  return { karar: 'yaz', sebep: '', notlar, tamHiz: ix }
}

/** Manifest tutarlılığı: kaynak, her eğrinin biçimi ve etiketi, hüküm yeniden hesaplanır ve 'yaz' çıkmalı, beklenen satır. */
export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  if (!m?.kaynak?.dizin_sha256 || !SHA.test(m.kaynak.dizin_sha256)) h.push('kaynak.dizin_sha256 (64 hane) eksik')
  const modeller = Object.entries(m?.modeller ?? {})
  if (!modeller.length) h.push('model yok')
  let adet = 0
  for (const [sku, mod] of modeller) {
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(sku)) h.push(`${sku}: geçersiz sku`)
    if (!mod.dosya || !mod.anahtar) h.push(`${sku}: kaynak dosya/anahtar yok`)
    const kad = Object.entries(mod.kademeler ?? {})
    if (!kad.length) h.push(`${sku}: kademe yok`)
    const egriler = kad.map(([, k]) => ({ tr: k.etiket_tr, en: k.etiket_en, pq: k.pq }))
    adet += kad.length
    kad.forEach(([no]) => { if (!/^\d+$/.test(no)) h.push(`${sku}#${no}: kademe_no sayı olmalı`) })
    const hk = modelHukmu(egriler, mod.tablo, mod.uno)
    if (hk.karar !== 'yaz') h.push(`${sku}: hüküm yazılabilir değil (${hk.sebep})`)
  }
  if (!Number.isInteger(m?.beklenen_satir) || m.beklenen_satir <= 0) h.push('beklenen_satir pozitif tam sayı olmalı')
  else if (m.beklenen_satir !== adet) h.push(`beklenen_satir ${m.beklenen_satir}, manifestteki kademe ${adet}`)
  return h
}

const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Hedef satırlar: manifestteki her (model, kademe) için YENİ satır. Çelişki (yazım durur): model canlıda yok/yayında değil, modelin canlıda herhangi bir kademesinde egri_pq var
 * (yalnız hiç eğrisi olmayan modele eklenir), kademe satırı zaten var, canlı tablo değeri manifesttekinden farklı (bayat hüküm).
 */
export function satirlariKur(manifest, modeller, mevcut) {
  const celiski = []
  const satirlar = []
  const kimlik = new Map(modeller.map((x) => [x.sku, x]))
  const mevcutHarita = new Map(mevcut.map((s) => [`${s.model_id}#${s.kademe_no}`, s]))
  const egriliModel = new Set(mevcut.filter((s) => Array.isArray(s.egri_pq) ? s.egri_pq.length : s.egri_pq && Object.keys(s.egri_pq).length).map((s) => s.model_id))
  for (const [sku, mod] of Object.entries(manifest.modeller)) {
    const m = kimlik.get(sku)
    if (!m) { celiski.push(`${sku}: model canlıda yok`); continue }
    if (m.durum !== 'yayinda') { celiski.push(`${sku}: model yayında değil (${m.durum})`); continue }
    if (egriliModel.has(m.id)) { celiski.push(`${sku}: canlıda zaten eğrisi var (yalnız hiç eğrisi olmayan modele eklenir)`); continue }
    const t = tabloDegerleri(m.teknik)
    const b = tabloDegerleri(mod.tablo)
    for (const k of ['maxQ', 'maxP', 'nomQ', 'nomP']) if (!(Object.is(t[k], b[k]) || t[k] === b[k])) celiski.push(`${sku}: canlı tablo değeri ${k} ${t[k]}, manifest ${b[k]} (bayat hüküm, yeni onay)`)
    for (const [no, k] of Object.entries(mod.kademeler)) {
      if (mevcutHarita.has(`${m.id}#${Number(no)}`)) { celiski.push(`${sku}#${no}: kademe satırı canlıda zaten var`); continue }
      satirlar.push({
        model_id: m.id, kademe_no: Number(no), etiket_tr: k.etiket_tr, etiket_en: k.etiket_en, egri_pq: k.pq,
        kaynak: { tur: 'prototip_veri_icerik', ref: `Venthub New prototip dışa aktarımı (24 Aralık 2026): veri/icerik/${mod.dosya}.json, egri[${mod.anahtar}] · ${k.etiket_en}` }, durum: 'yayinda',
      })
    }
  }
  satirlar.sort((a, b) => (a.model_id === b.model_id ? a.kademe_no - b.kademe_no : a.model_id < b.model_id ? -1 : 1))
  return { satirlar, celiski }
}

/** Geri alma: yazılan her satır yeni satırdır; yedekte yoksa `geriAlmaSatirlari(hedef, [])` hepsini arşive alır (satır silinmez). */
export { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim }

export { esit }
