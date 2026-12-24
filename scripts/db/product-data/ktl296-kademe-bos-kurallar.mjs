/**
 * KTL-296 (onay 899) · Kademe tablosu BOŞ hücre paketi: SAF kurallar (ağ ve dosya yok; testli).
 * Kapsam: `katalog_model_kademe` satırı ZATEN var olan ve prototip kademe sayısıyla eşleşen modellerde, yalnız BOŞ hücreler: guc_w, akim_a, devir_dk, debi_m3h, basinc_pa.
 * Kaynak: Design İçerik veri dosyası `veri/icerik/<seri>.json` `D[kod]` dizileri (W, A, n, q, p; dizin sırası = kademe sırası). Eğriden değer türetilmez.
 * YAZILMAYAN: ses_lp_dba (ölçüm mesafesi yok: KTL-227 kuralı "mesafesiz ses yazılmaz"), dolu hücre (ezilmez), satırı olmayan model, satır sayısı farklı model.
 * Hücre kararı: canlı BOŞ → 'yazilacak'; canlı = hedef → 'zaten-yeni'; canlı başka bir değerle dolu → 'dolu-farkli' (HİÇBİRİ yazılmaz, yazım durur).
 * Geri alma: yazılan değer yerindeyse hücre tekrar boşalır (önceden boştu); sonradan değişene dokunulmaz.
 */
import { degerEsit, rpcDenetle } from './ktl238-kurallar.mjs'

export { degerEsit, rpcDenetle }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const TABLO = 'katalog_model_kademe'
/** Yazılabilen kolonlar ve sınırları (sayı, kademe değeri). */
export const ALANLAR = {
  guc_w: { min: 1, max: 500000 },
  akim_a: { min: 0.001, max: 2000 },
  devir_dk: { min: 100, max: 20000 },
  debi_m3h: { min: 1, max: 500000 },
  basinc_pa: { min: 0, max: 20000 },
}
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

export function degerIhlali(alan, deger) {
  const k = ALANLAR[alan]
  if (!k) return 'bu pakette yazılabilen kolon değil'
  if (typeof deger !== 'number' || !Number.isFinite(deger)) return `sayı olmalı (${JSON.stringify(deger)})`
  return deger < k.min || deger > k.max ? `${deger} izinli aralık [${k.min}, ${k.max}] dışında` : null
}

/** Beklenen sayımlar manifestle birlikte sabitlenir: `m.beklenen = { alanlar: {kolon: adet}, model: n }`. */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  if (!m?.beklenen?.alanlar || !Number.isInteger(m?.beklenen?.model)) h.push('manifestte beklenen sayım yok')
  const gorulen = new Set()
  const sayim = {}
  const modeller = new Set()
  for (const s of m?.hucreler ?? []) {
    const ad = `${s?.sku}.k${s?.kademe_no}.${s?.alan}`
    const ih = degerIhlali(s?.alan, s?.deger)
    if (ih) h.push(`${ad}: ${ih}`)
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(String(s?.sku))) h.push(`${ad}: sku biçimi`)
    if (!Number.isInteger(s?.kademe_no) || s.kademe_no < 1) h.push(`${ad}: kademe_no geçersiz`)
    if (bos(s?.kaynak) || String(s.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(s?.alinti)) h.push(`${ad}: alıntı (prototip ham değeri) yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[s?.alan] = (sayim[s?.alan] ?? 0) + 1
    modeller.add(s?.sku)
  }
  for (const [alan, n] of Object.entries(m?.beklenen?.alanlar ?? {})) if ((sayim[alan] ?? 0) !== n) h.push(`${alan}: ${sayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  for (const alan of Object.keys(sayim)) if (!(alan in (m?.beklenen?.alanlar ?? {}))) h.push(`${alan}: onaylı sayımda yok`)
  if (modeller.size !== m?.beklenen?.model) h.push(`model sayısı ${modeller.size}, onaylı ${m?.beklenen?.model}`)
  if (!gorulen.size) h.push('paket boş')
  return h
}

/** satir: canlı kademe satırı (ya da undefined). */
export function hucreKarari(satir, hucre) {
  if (!satir) return { durum: 'satir-yok', onceki: null }
  const onceki = satir[hucre.alan]
  if (bos(onceki)) return { durum: 'yazilacak', onceki: null }
  if (degerEsit(onceki, hucre.deger)) return { durum: 'zaten-yeni', onceki }
  return { durum: 'dolu-farkli', onceki }
}

/** Geri alma: yazılan değer yerindeyse hücre boşalır. */
export function hucreGeriAl(satir, hucre) {
  if (!satir || !degerEsit(satir[hucre.alan], hucre.deger)) return { durum: 'atla' }
  return { durum: 'geri' }
}
