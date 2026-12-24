/**
 * KTL-277 (OPS-892): KTL-264'ün (882) dışarıda bıraktığı modellere kademe satırı (egri_pq) paketi: SAF kurallar (ağ ve dosya yok; testli).
 * OPS ilkesi (24 Aralık): prototipte çizilen eğri sitede de çizilir. Sitedeki tablo değeriyle (ya da UnoPIM eğrisiyle) ÇELİŞMEYEN eğri pakete girer;
 * ÇELİŞEN eğri yazılmaz, yalnız ayrı listede durur (model ve iki değer). 882'den fark: fan yasasıyla türetilmiş eğri, tablo değeri/UnoPIM olmayan model ve
 * "bağımsız çürütme" listesindeki NIC DD artık çelişki sayılmaz (karşılaştırılacak değer yok ⇒ çelişki yok); türetilmiş eğri manifestte `turetilmis` ve
 * satırın `kaynak` alanında açıkça yazılır. ≤%5 eşiği, kesik uç istisnası, biçim ve etiket kuralları 882 ile aynıdır (ops882-egri-kurallar.mjs).
 */
import { ESIK, KOLONLAR, TABLO, arayaDeger, egriBicimiHatalari, geriAlmaSatirlari, kesikUcIstisnasi, raporDenetle, sonDenetim, tabloDegerleri, tamHizIndeksi, turetilmisMi, unoEgrisi } from './ops882-egri-kurallar.mjs'

export { ESIK, KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim, tabloDegerleri, unoEgrisi }

const sapma = (a, b) => Math.abs((a - b) / b)
const pozitif = (x) => Number.isFinite(x) && x > 0
const SHA = /^[0-9a-f]{64}$/

/**
 * Tek modelin hükmü: { karar: 'yaz'|'yazma', sebep, celiski, notlar[], turetilmis, tamHiz }.
 * `celiski` yalnız gerçek çelişkide dolu: { alan, egri, tablo } (listeye yazılacak iki değer).
 */
export function modelHukmu(egriler, teknik, uno) {
  const notlar = []
  const yazma = (sebep, celiski = null) => ({ karar: 'yazma', sebep, celiski, notlar, turetilmis: false, tamHiz: null })
  if (!egriler?.length) return yazma('prototipte eğri yok')
  if (egriler.some((e) => !e.tr?.trim() || !e.en?.trim())) return yazma('etiketsiz eğri')
  for (const [i, e] of egriler.entries()) {
    const b = egriBicimiHatalari(e.pq)
    if (b.length) return yazma(`eğri ${i + 1} biçimi: ${b.join('; ')}`)
  }
  const etiketler = egriler.map((e) => `${e.tr}|${e.en}`)
  if (new Set(etiketler).size !== etiketler.length) return yazma('aynı etikete sahip birden çok eğri')
  const turetilmis = egriler.some((e) => turetilmisMi(e))
  if (turetilmis) notlar.push('türetilmiş: etiket eğrinin fan yasasıyla ölçeklendiğini söylüyor (prototip)')
  const ix = tamHizIndeksi(egriler)
  const tam = egriler[ix].pq
  const qn = tam[tam.length - 1][0]
  const p0 = tam[0][1]
  const t = tabloDegerleri(teknik)
  let karsilastirildi = false
  const c = (alan, egri, tablo, birim) => yazma(`${alan} tabloyla uyuşmuyor (eğri ${egri}, tablo ${tablo} ${birim}, %${(sapma(egri, tablo) * 100).toFixed(1)})`, { alan, egri, tablo })
  if (pozitif(t.maxQ)) {
    karsilastirildi = true
    if (sapma(qn, t.maxQ) > ESIK && kesikUcIstisnasi(egriler[ix], tam, teknik, t)) {
      notlar.push(`kesik uç istisnası: eğri ucu ${qn}, tablo ${t.maxQ} m³/h; devir tabloyla aynı, nominalde sapma ≤%2`)
    } else if (sapma(qn, t.maxQ) > ESIK) return c('serbest üfleme debisi', qn, t.maxQ, 'm³/h')
    if (pozitif(t.maxP)) {
      if (sapma(p0, t.maxP) > ESIK) return c('en yüksek basınç', p0, t.maxP, 'Pa')
    } else notlar.push('basınç kıyaslanamadı (tabloda en çok basınç yok)')
  }
  if (pozitif(t.nomQ) && pozitif(t.nomP)) {
    karsilastirildi = true
    const p = arayaDeger(tam, t.nomQ)
    if (p === null) return yazma(`nominal debi (${t.nomQ} m³/h) eğri aralığının dışında (${tam[0][0]}–${qn})`, { alan: 'nominal debi aralığı', egri: `${tam[0][0]}–${qn}`, tablo: t.nomQ })
    if (sapma(p, t.nomP) > ESIK) return c('nominal noktada basınç', Number(p.toFixed(1)), t.nomP, 'Pa')
    notlar.push('nominal nokta eğriyle doğrulandı')
  }
  const u = unoEgrisi(uno)
  if (u) {
    const uq = u[u.length - 1][0]
    const up = u[0][1]
    if (pozitif(uq) && sapma(qn, uq) > ESIK) return yazma(`UnoPIM eğrisiyle çelişiyor (serbest üfleme debisi eğri ${qn}, UnoPIM ${uq})`, { alan: 'UnoPIM serbest üfleme debisi', egri: qn, tablo: uq })
    if (pozitif(up) && sapma(p0, up) > ESIK) return yazma(`UnoPIM eğrisiyle çelişiyor (en yüksek basınç eğri ${p0}, UnoPIM ${up})`, { alan: 'UnoPIM en yüksek basınç', egri: p0, tablo: up })
    notlar.push('UnoPIM eğrisiyle uyuşuyor')
    karsilastirildi = true
  }
  if (!karsilastirildi) notlar.push('tabloda ve UnoPIM\'de karşılaştırılacak değer yok: çelişki yok, prototip eğrisi esas')
  return { karar: 'yaz', sebep: '', celiski: null, notlar, turetilmis, tamHiz: ix }
}

/** Manifest tutarlılığı: kaynak dosyalar, her eğrinin biçimi ve etiketi, hüküm yeniden hesaplanır ve 'yaz' çıkmalı, beklenen satır. */
export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  if (!Array.isArray(m?.kaynak_dosyalar) || !m.kaynak_dosyalar.length) h.push('kaynak_dosyalar yok')
  else for (const k of m.kaynak_dosyalar) if (typeof k?.yol !== 'string' || !SHA.test(k?.sha256 ?? '')) h.push(`kaynak_dosyalar kaydı geçersiz: ${JSON.stringify(k)?.slice(0, 80)}`)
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
    else if (Boolean(mod.turetilmis) !== hk.turetilmis) h.push(`${sku}: turetilmis bayrağı ${mod.turetilmis}, hüküm ${hk.turetilmis}`)
  }
  if (!Number.isInteger(m?.beklenen_satir) || m.beklenen_satir <= 0) h.push('beklenen_satir pozitif tam sayı olmalı')
  else if (m.beklenen_satir !== adet) h.push(`beklenen_satir ${m.beklenen_satir}, manifestteki kademe ${adet}`)
  return h
}

/**
 * Hedef satırlar: manifestteki her (model, kademe) için YENİ satır; çelişkiler 882 ile aynıdır (model yok/yayında değil, canlıda zaten eğrisi var,
 * kademe satırı var, canlı tablo değeri manifesttekinden farklı). Türetilmiş eğri `kaynak.ref` içinde açıkça yazılır.
 */
export function satirlariKur(manifest, modeller, mevcut) {
  const celiski = []
  const satirlar = []
  const kimlik = new Map(modeller.map((x) => [x.sku, x]))
  const mevcutHarita = new Map(mevcut.map((s) => [`${s.model_id}#${s.kademe_no}`, s]))
  const egriliModel = new Set(mevcut.filter((s) => (Array.isArray(s.egri_pq) ? s.egri_pq.length : s.egri_pq && Object.keys(s.egri_pq).length)).map((s) => s.model_id))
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
        kaynak: { tur: 'prototip_veri_icerik', ref: `Venthub New prototip güncel kopya (24 Aralık 2026): veri/icerik/${mod.dosya}.json, egri[${mod.anahtar}] · ${k.etiket_en}${mod.turetilmis ? ' · TÜRETİLMİŞ (prototipte fan yasasıyla ölçeklenmiş eğri)' : ''}` }, durum: 'yayinda',
      })
    }
  }
  satirlar.sort((a, b) => (a.model_id === b.model_id ? a.kademe_no - b.kademe_no : a.model_id < b.model_id ? -1 : 1))
  return { satirlar, celiski }
}
