/**
 * KTL-244 · OPS-856: Lineo ES (17158, 17179, 17183) ikinci eğri paketi: SAF kurallar (ağ ve dosya yok; testli).
 * Tek satır yazımında üç işlem AYRI sayılır: tablo hücresi (tablo ÖNCE), boş eğri doldurma, eğri değiştirme.
 * Eğri kaynağı 191875 s.32 vektör grafiği; her eğri, YAZILACAK tablo değerleriyle sınanır (OPS kuralı + kaynak yuvarlaması).
 * Kaynak yuvarlaması (OPS kararı, modele özel istisna YOK): debi ≤%2 ve basınç farkı kitabın basamak çözünürlüğünü (0,1 mmH₂O ≈ 1 Pa) geçmiyorsa kabul.
 */
import { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim } from '../../icerik-hatti/katalog-lineo-es-kademe.mjs'
import { egriBicimiHatalari, geriHedefi, sinamaKarari as sinamaOps } from './ktl244-egri-kurallar.mjs'

export { KOLONLAR, TABLO, geriAlmaSatirlari, raporDenetle, sonDenetim, geriHedefi }

const SHA = /^[0-9a-f]{64}$/
const ESIK_DAR = 0.02
const ESIK_PA_YUVARLAMA = 1
const TABLO_KOLONLARI = ['debi_m3h', 'devir_dk', 'basinc_pa']
const KABUL = ['gecti', 'gecti-okuma-payi', 'gecti-kaynak-yuvarlamasi']

/** OPS eşik kuralı + kaynak yuvarlaması. */
export function sinamaKarari(pq, tabloDebi, tabloBasinc) {
  const k = sinamaOps(pq, tabloDebi, tabloBasinc)
  if (k !== 'kaldi') return k
  const q = pq[pq.length - 1][0]
  const p = pq[0][1]
  const eq = Math.abs((q - tabloDebi) / tabloDebi)
  const dPa = Math.round(Math.abs(p - tabloBasinc) * 100) / 100
  if (eq <= ESIK_DAR && dPa <= ESIK_PA_YUVARLAMA) return 'gecti-kaynak-yuvarlamasi'
  return 'kaldi'
}

const bos = (x) => x === null || x === undefined
const sayi = (x) => (bos(x) ? null : Number(x))

/** Manifest tutarlılığı. */
export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  if (m?.onay_karti !== 'OPS-856') h.push('onay_karti OPS-856 olmalı')
  const kaynaklar = Object.entries(m?.kaynaklar ?? {})
  if (!kaynaklar.length) h.push('kaynak yok')
  for (const [ad, k] of kaynaklar) {
    if (!k.belge || !SHA.test(k.pdf_hash ?? '')) h.push(`kaynak ${ad}: belge ya da pdf_hash eksik`)
    if (!Number.isInteger(k.tablo_sayfa) || !Number.isInteger(k.grafik_sayfa)) h.push(`kaynak ${ad}: sayfa eksik`)
    if (!k.alinti) h.push(`kaynak ${ad}: alıntı yok`)
  }
  const say = { tablo_hucresi: 0, bos_egri_doldurma: 0, egri_degistirme: 0 }
  let adet = 0
  const modeller = Object.entries(m?.modeller ?? {})
  if (!modeller.length) h.push('model yok')
  for (const [sku, mod] of modeller) {
    if (!/^VRT-\d+$/.test(sku)) h.push(`${sku}: geçersiz sku`)
    if (!m.kaynaklar?.[mod.kaynak]) h.push(`${sku}: kaynak tanımsız`)
    const kad = Object.entries(mod.kademeler ?? {})
    if (!kad.length) h.push(`${sku}: kademe yok`)
    for (const [no, k] of kad) {
      adet++
      const e = `${sku}#${no}`
      const tablo = k.tablo ?? {}
      for (const [kol, v] of Object.entries(tablo)) {
        say.tablo_hucresi++
        if (!TABLO_KOLONLARI.includes(kol)) h.push(`${e}: tablo kolonu izinli değil: ${kol}`)
        if (!('eski' in v) || !(Number.isFinite(v.yeni) && v.yeni > 0)) h.push(`${e}.${kol}: eski/yeni geçersiz`)
        const kay = v.kaynak
        if (!kay || !kay.belge || !SHA.test(kay.pdf_hash ?? '') || !Number.isInteger(kay.sayfa) || !kay.alinti || !kay.gerekce) h.push(`${e}.${kol}: tablo hücresi kaynağı eksik (belge, pdf_hash, sayfa, alıntı, gerekçe)`)
      }
      const g = k.egri
      if (!g) { h.push(`${e}: egri yok`); continue }
      if (g.islem === 'doldur') say.bos_egri_doldurma++
      else if (g.islem === 'degistir') { say.egri_degistirme++; if (!Array.isArray(g.eski_pq)) h.push(`${e}: eğri değiştirme eski_pq kilidi ister`) }
      else h.push(`${e}: egri.islem doldur ya da degistir olmalı`)
      for (const x of egriBicimiHatalari(g.pq)) h.push(`${e}: ${x}`)
      if (tablo.debi_m3h && tablo.debi_m3h.yeni !== g.tablo_debi_m3h) h.push(`${e}: tablo debi yeni değeri ile eğri sınama debisi aynı olmalı`)
      if (tablo.basinc_pa && tablo.basinc_pa.yeni !== g.tablo_basinc_pa) h.push(`${e}: tablo basınç yeni değeri ile eğri sınama basıncı aynı olmalı`)
      const karar = sinamaKarari(g.pq, g.tablo_debi_m3h, g.tablo_basinc_pa)
      if (!KABUL.includes(karar)) h.push(`${e}: tablo sınamasından geçmiyor (${karar})`)
      else if (g.sinama !== karar) h.push(`${e}: kayıtlı sınama "${g.sinama}", hesaplanan "${karar}"`)
    }
  }
  if (!Number.isInteger(m?.beklenen_satir) || m.beklenen_satir !== adet) h.push(`beklenen_satir ${m?.beklenen_satir}, manifestteki kademe ${adet}`)
  if (JSON.stringify(m?.sayim) !== JSON.stringify(say)) h.push(`sayim ${JSON.stringify(m?.sayim)} ≠ hesaplanan ${JSON.stringify(say)}`)
  return h
}

const esit = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Hedef satırlar: her (model, kademe) için canlı satır; tablo hücreleri ÖNCE yeni değere, sonra egri_pq; diğer kolonlar aynen.
 * Çelişki: satır yok / tablo hücresi ne eski ne yeni / egri doldurma ama canlıda dolu ve farklı / eğri değiştirme ama canlı eski_pq değil / tablo yazıldıktan sonra sınama değerleriyle uyumsuz.
 * Satır zaten hedefteyse (hepsi yeni) listeye girmez.
 */
export function satirlariKur(manifest, modelKimlikleri, mevcut) {
  const celiski = []
  const satirlar = []
  const harita = new Map(mevcut.map((s) => [`${s.model_id}#${s.kademe_no}`, s]))
  for (const [sku, mod] of Object.entries(manifest.modeller)) {
    const id = modelKimlikleri[sku]
    if (!id) { celiski.push(`${sku}: model canlıda yok`); continue }
    for (const [no, k] of Object.entries(mod.kademeler)) {
      const e = `${sku}#${no}`
      const s = harita.get(`${id}#${Number(no)}`)
      if (!s) { celiski.push(`${e}: kademe satırı canlıda yok`); continue }
      const yeni = Object.fromEntries(KOLONLAR.map((c) => [c, s[c] ?? null]))
      let degisti = false
      let sorun = false
      for (const [kol, v] of Object.entries(k.tablo ?? {})) {
        const c = sayi(s[kol])
        if (c === v.yeni) continue
        if (c !== sayi(v.eski)) { celiski.push(`${e}.${kol}: canlı ${s[kol]}, manifest eski ${v.eski} (kilit tutmadı, yeni onay)`); sorun = true; continue }
        yeni[kol] = v.yeni
        degisti = true
      }
      const sd = sayi(yeni.debi_m3h)
      const sb = sayi(yeni.basinc_pa)
      if (sd !== k.egri.tablo_debi_m3h || sb !== k.egri.tablo_basinc_pa) { celiski.push(`${e}: tablo (${sd} · ${sb}) eğri sınama değerleriyle (${k.egri.tablo_debi_m3h} · ${k.egri.tablo_basinc_pa}) uyuşmuyor`); sorun = true }
      if (k.egri.islem === 'doldur') {
        if (!bos(s.egri_pq) && !esit(s.egri_pq, k.egri.pq)) { celiski.push(`${e}: egri_pq canlıda dolu ve manifestten farklı (boş doldurma)`); sorun = true }
      } else if (!esit(s.egri_pq, k.egri.eski_pq) && !esit(s.egri_pq, k.egri.pq)) { celiski.push(`${e}: canlı egri_pq eski_pq kilidiyle eşleşmiyor`); sorun = true }
      if (sorun) continue
      if (!esit(s.egri_pq, k.egri.pq)) { yeni.egri_pq = k.egri.pq; degisti = true }
      if (degisti) satirlar.push({ model_id: id, kademe_no: Number(no), ...yeni })
    }
  }
  satirlar.sort((a, b) => (a.model_id === b.model_id ? a.kademe_no - b.kademe_no : a.model_id < b.model_id ? -1 : 1))
  return { satirlar, celiski }
}

export const rpcDenetle = raporDenetle
