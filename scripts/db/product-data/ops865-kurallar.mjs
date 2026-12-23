/**
 * OPS-865: Lineo üç ailenin (vortice-lineo, vortice-lineo-es, vortice-lineo-quiet-es) katalog_aile.olcu_cizimi alanına A harfi: SAF kurallar (ağ ve dosya yok; testli).
 * Eklenen: harf listesinin başına 'A', her modelin olcu satırına A değeri, çizimin konum nesnesine A konumu. Başka hiçbir şey değişmez.
 * Eski değer kilidi: canlı olcu_cizimi'nin (anahtar sırasından bağımsız) sha256 parmak izi manifestteki ile aynı olmalı; aksi halde yazım durur.
 */
import { createHash } from 'node:crypto'
import { raporDenetle as cizimRaporDenetle } from '../../icerik-hatti/katalog-olcu-cizimi.mjs'

export const TABLO = 'katalog_aile'
export const KOLON = 'olcu_cizimi'
export const rpcDenetle = cizimRaporDenetle

const SHA = /^[0-9a-f]{64}$/
const ILKINE = 'A'

const sirala = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)
/** Anahtar sırasından bağımsız parmak izi. */
export const parmakIzi = (x) => createHash('sha256').update(JSON.stringify(x, (_, v) => sirala(v))).digest('hex')
const esit = (a, b) => parmakIzi(a) === parmakIzi(b)

/** Manifest iç tutarlılığı. */
export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  if (m?.onay_karti !== 'OPS-865') h.push('onay_karti OPS-865 olmalı')
  if (!m?.kaynak?.belge || !SHA.test(m.kaynak.pdf_hash ?? '')) h.push('kaynak belge ya da pdf_hash eksik')
  const aileler = Object.entries(m?.aileler ?? {})
  if (!aileler.length) h.push('aile yok')
  let model = 0
  for (const [kod, a] of aileler) {
    if (!/^vortice-lineo/.test(kod)) h.push(`${kod}: beklenmeyen aile`)
    if (!SHA.test(a.eski_sha256 ?? '')) h.push(`${kod}: eski_sha256 yok`)
    if (!Number.isInteger(a.sayfa)) h.push(`${kod}: sayfa yok`)
    if (!Array.isArray(a.konum_A) || a.konum_A.length !== 2 || !a.konum_A.every((x) => typeof x === 'number' && x >= 0 && x <= 1)) h.push(`${kod}: konum_A [x, y] (0-1) olmalı`)
    if (!a.konum_notu) h.push(`${kod}: konum notu yok`)
    if (!Array.isArray(a.harf_eski) || a.harf_eski.includes(ILKINE)) h.push(`${kod}: harf_eski dizi olmalı ve A içermemeli`)
    const modeller = Object.entries(a.olcu ?? {})
    if (!modeller.length) h.push(`${kod}: model yok`)
    for (const [sku, o] of modeller) {
      model++
      if (!/^VRT-\d{5}$/.test(sku)) h.push(`${kod} ${sku}: sku biçimi geçersiz`)
      if (!(Number.isFinite(o.A) && o.A > 0)) h.push(`${kod} ${sku}: A geçersiz`)
      if (o.teknik_size_a_mm !== null && Number(o.teknik_size_a_mm) !== o.A) h.push(`${kod} ${sku}: A (${o.A}) teknik size_a_mm (${o.teknik_size_a_mm}) ile uyuşmuyor, pakete girmez`)
      if (!o.kaynak_satir) h.push(`${kod} ${sku}: kaynak satırı yok`)
    }
  }
  let bos = 0
  for (const [kod, a] of aileler) {
    for (const [sku, harfler] of Object.entries(a.bosaltma ?? {})) {
      if (!a.olcu?.[sku]) h.push(`${kod} ${sku}: boşaltılan hücrenin modeli pakette yok`)
      for (const [hf, b] of Object.entries(harfler)) {
        bos++
        if (!a.harf_eski?.includes(hf)) h.push(`${kod} ${sku} ${hf}: harf listesinde yok`)
        if (!(typeof b?.eski === 'number' && b.eski > 0)) h.push(`${kod} ${sku} ${hf}: boşaltma eski değeri pozitif sayı olmalı (kilit)`)
        if (typeof b?.kaynak !== 'string' || b.kaynak.length < 10 || !b?.alinti) h.push(`${kod} ${sku} ${hf}: boşaltma kaynak ve alıntı eksik`)
      }
    }
  }
  if ((m?.beklenen_bosaltma_hucre ?? 0) !== bos) h.push(`beklenen_bosaltma_hucre ${m?.beklenen_bosaltma_hucre ?? 0}, manifestte ${bos}`)
  if (m?.beklenen_aile !== aileler.length) h.push(`beklenen_aile ${m?.beklenen_aile}, manifestte ${aileler.length}`)
  if (m?.beklenen_model_satiri !== model) h.push(`beklenen_model_satiri ${m?.beklenen_model_satiri}, manifestte ${model}`)
  return h
}

/** Canlı olcu_cizimi'ne A'yı ekler (derin kopya); harf başa, olcu satırlarına A, her çizimin konumuna A. */
export function olcuCizimiUret(canli, a) {
  const y = JSON.parse(JSON.stringify(canli))
  if (!y.harf.includes(ILKINE)) y.harf = [ILKINE, ...y.harf]
  for (const [sku, o] of Object.entries(a.olcu)) y.olcu[sku] = { A: o.A, ...y.olcu[sku] }
  for (const c of y.cizim) c.konum = { A: a.konum_A, ...(c.konum ?? {}) }
  // Boşaltma (eski değer kilitli): hücre yalnız manifestteki ESKİ değerdeyse çıkarılır; başka değerdeyse dokunulmaz.
  for (const [sku, harfler] of Object.entries(a.bosaltma ?? {})) {
    for (const [hf, b] of Object.entries(harfler)) if (y.olcu[sku] && y.olcu[sku][hf] === b.eski) delete y.olcu[sku][hf]
  }
  return y
}

/**
 * Hedef satırlar (aile başına {kod, olcu_cizimi}). Çelişki: aile canlıda yok; canlı olcu_cizimi manifestteki parmak izinden farklı
 * (ve zaten hedefte değil); manifestteki model canlı olcu'da yok; tek çizim dışı yapı. Zaten hedefteyse listeye girmez.
 */
export function satirlariKur(manifest, mevcut) {
  const celiski = []
  const satirlar = []
  const harita = new Map(mevcut.map((x) => [x.kod, x]))
  for (const [kod, a] of Object.entries(manifest.aileler)) {
    const s = harita.get(kod)
    if (!s || !s.olcu_cizimi) { celiski.push(`${kod}: aile ya da olcu_cizimi canlıda yok`); continue }
    const hedef = olcuCizimiUret(s.olcu_cizimi, a)
    if (esit(s.olcu_cizimi, hedef)) continue
    if (parmakIzi(s.olcu_cizimi) !== a.eski_sha256) { celiski.push(`${kod}: canlı olcu_cizimi manifest alındığından beri değişmiş (kilit tutmadı, yeni onay)`); continue }
    if (!Array.isArray(s.olcu_cizimi.cizim) || !s.olcu_cizimi.cizim.length) { celiski.push(`${kod}: çizim yok`); continue }
    const eksik = Object.keys(a.olcu).filter((sku) => !(sku in s.olcu_cizimi.olcu))
    if (eksik.length) { celiski.push(`${kod}: canlı olcu'da olmayan model: ${eksik.join(', ')}`); continue }
    satirlar.push({ kod, [KOLON]: hedef })
  }
  satirlar.sort((p, q) => (p.kod < q.kod ? -1 : 1))
  return { satirlar, celiski }
}

/** Geri alma: yedekteki (yazım öncesi) olcu_cizimi, manifestteki ailelerin hepsi için. */
export function geriHedefi(manifest, yedekSatirlar) {
  const yedek = new Map(yedekSatirlar.map((s) => [s.kod, s]))
  const eksik = []
  const satirlar = []
  for (const kod of Object.keys(manifest.aileler)) {
    const e = yedek.get(kod)
    if (!e) { eksik.push(kod); continue }
    satirlar.push({ kod, [KOLON]: e[KOLON] ?? null })
  }
  return { satirlar, eksik }
}

/** Yazım sonrası: yalnız hedef satırlar değişmiş, hepsi istenen değerde olmalı; yazılmayan aileye dokunulmamış olmalı. */
export function sonDenetim(once, sonra, hedef) {
  const h = []
  const yeni = new Map(sonra.map((s) => [s.kod, s]))
  const hedefKod = new Set(hedef.map((t) => t.kod))
  for (const e of once) {
    const y = yeni.get(e.kod)
    if (!y) { h.push(`${e.kod}: satır yok`); continue }
    if (!hedefKod.has(e.kod) && !esit(e[KOLON], y[KOLON])) h.push(`${e.kod}: beklenmeyen değişiklik`)
  }
  for (const t of hedef) {
    const y = yeni.get(t.kod)
    if (!y || !esit(y[KOLON], t[KOLON])) h.push(`${t.kod}: olcu_cizimi istenen değerde değil`)
  }
  return h
}
