/**
 * KTL-215 · iki serinin `katalog_aile.seri_kaydi` düzeltmeleri: SAF kurallar (ağ ve dosya yok; testli).
 * Düzeltme = (yol, eski, yeni) üçlüsü. Canlı kayıt `onceki_sha256` ile birebir aynıysa ileri uygulanır; zaten düzeltilmişse dokunulmaz;
 * başka her durum KİLİT (canlıda biri değiştirmiş: paket hiçbir şey yazmaz). Geri alma ters yönde uygulanır, değerler MANİFESTTEN gelir.
 */
import { createHash } from 'node:crypto'
import { raporDenetle } from '../../icerik-hatti/katalog-seri-kaydi.mjs'

export const AILELER = ['vortice-lineo-quiet', 'vortice-vort-commercial-in-line-circular']

/** Anahtar sırasından bağımsız kanonik metin (jsonb anahtar sırasını kendisi değiştirir). */
export const kanonik = (o) => {
  if (Array.isArray(o)) return `[${o.map(kanonik).join(',')}]`
  if (o && typeof o === 'object') return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${kanonik(o[k])}`).join(',')}}`
  return JSON.stringify(o)
}
export const ozet = (o) => createHash('sha256').update(kanonik(o)).digest('hex')

const SHA = /^[0-9a-f]{64}$/
const yolGoster = (yol) => yol.map((k) => (typeof k === 'number' ? `[${k}]` : `.${k}`)).join('')
const yolAl = (o, yol) => yol.reduce((x, k) => (x === null || typeof x !== 'object' ? undefined : x[k]), o)

/** Kayıt kopyasında her düzeltmeyi uygular; beklenen değer yerinde değilse fırlatır (kod: 'kilit'). */
export function opsUygula(kayit, ops, yon = 'ileri') {
  const kopya = JSON.parse(JSON.stringify(kayit))
  for (const op of ops) {
    const beklenen = yon === 'ileri' ? op.eski : op.yeni
    const hedef = yon === 'ileri' ? op.yeni : op.eski
    const ust = yolAl(kopya, op.yol.slice(0, -1))
    const son = op.yol[op.yol.length - 1]
    if (ust === undefined || ust === null || typeof ust !== 'object' || ust[son] !== beklenen) {
      throw Object.assign(new Error(`kilit: ${yolGoster(op.yol)} beklenen değerde değil`), { kod: 'kilit' })
    }
    ust[son] = hedef
  }
  return kopya
}

/** Yazım kararı: yazilacak | zaten-yeni | kilit | manifest-uyumsuz. */
export function ileriKarar(canli, aile) {
  const s = ozet(canli)
  if (s === aile.hedef_sha256) return { durum: 'zaten-yeni' }
  if (s !== aile.onceki_sha256) return { durum: 'kilit', neden: 'canlı kayıt manifestteki önceki hâlde değil' }
  let hedef
  try { hedef = opsUygula(canli, aile.ops, 'ileri') } catch (e) { return { durum: 'kilit', neden: e.message } }
  if (ozet(hedef) !== aile.hedef_sha256) return { durum: 'manifest-uyumsuz', neden: 'düzeltmeler uygulanınca manifestteki hedef özetine ulaşılmadı' }
  return { durum: 'yazilacak', hedef }
}

/** Geri alma kararı: geri | zaten-eski | kilit (yalnız yazılan hâl yerindeyse geri alınır). */
export function geriKarar(canli, aile) {
  const s = ozet(canli)
  if (s === aile.onceki_sha256) return { durum: 'zaten-eski' }
  if (s !== aile.hedef_sha256) return { durum: 'kilit', neden: 'canlı kayıt yazılan hâlde değil, sonradan değişmiş' }
  try {
    const eski = opsUygula(canli, aile.ops, 'geri')
    return ozet(eski) === aile.onceki_sha256 ? { durum: 'geri', hedef: eski } : { durum: 'manifest-uyumsuz', neden: 'geri alma önceki özete ulaşmadı' }
  } catch (e) { return { durum: 'kilit', neden: e.message } }
}

export function manifestIhlalleri(m) {
  const h = []
  if (!m || typeof m.kiraci !== 'string' || !m.kiraci) h.push('kiraci yok')
  if (!Array.isArray(m?.aileler) || !m.aileler.length) return [...h, 'aileler boş']
  const kodlar = m.aileler.map((a) => a.kod)
  if (new Set(kodlar).size !== kodlar.length) h.push('aile kodu tekrarlı')
  for (const a of m.aileler) {
    if (!AILELER.includes(a.kod)) h.push(`${a.kod}: pakete izinli aile değil`)
    if (!SHA.test(a.onceki_sha256 ?? '') || !SHA.test(a.hedef_sha256 ?? '')) h.push(`${a.kod}: özet 64 hane onaltılık olmalı`)
    if (a.onceki_sha256 === a.hedef_sha256) h.push(`${a.kod}: önceki ve hedef özet aynı`)
    if (!Array.isArray(a.ops) || !a.ops.length) { h.push(`${a.kod}: düzeltme yok`); continue }
    const yollar = a.ops.map((o) => JSON.stringify(o.yol))
    if (new Set(yollar).size !== yollar.length) h.push(`${a.kod}: aynı alana iki düzeltme`)
    a.ops.forEach((o, i) => {
      if (!Array.isArray(o.yol) || !o.yol.length || !o.yol.every((k) => typeof k === 'string' || Number.isInteger(k))) h.push(`${a.kod}[${i}]: yol geçersiz`)
      if (typeof o.eski !== 'string' || typeof o.yeni !== 'string' || !o.yeni.trim()) h.push(`${a.kod}[${i}]: eski/yeni dolu metin olmalı`)
      if (o.eski === o.yeni) h.push(`${a.kod}[${i}]: eski ile yeni aynı`)
      if (!o.neden) h.push(`${a.kod}[${i}]: neden (kaynak sayfa) yok`)
    })
  }
  return h
}

/** Kuru koşu raporu: yalnız aile sayısı kadar satır, hata/silme/ekleme yok, yalnız seri_kaydi değişir (seri-kaydi betiğindeki denetimle aynı). */
export const rpcDenetle = raporDenetle
