/**
 * KTL-209 · kategori SSS paketi: SAF kurallar (ağ yok, dosya yok). Yazıcı `sss-yaz.mjs`, veri `sss-manifest.json`.
 *
 * Yükleme biçimi katalog_yukle(katalog_kategori_sss): kategori başına SİL-YAZ (soru-cevabın doğal anahtarı yoktur). Bu yüzden her
 * kategori için canlıdaki MEVCUT satırlar da pakete girer (silinip aynen yeniden yazılır); mevcut satırlar manifestte kilitlidir:
 * canlıdaki satırlar manifestteki `mevcut` ile birebir aynı değilse kategori yazılmaz ('kilit').
 */
import { yasakMi } from './yayin-paketi-kurallar.mjs'

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const ALANLAR = ['sira', 'soru_tr', 'soru_en', 'cevap_tr', 'cevap_en', 'durum', 'kaynak']
const METIN = ['soru_tr', 'soru_en', 'cevap_tr', 'cevap_en']

const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const norm = (s) => ALANLAR.reduce((o, k) => ({ ...o, [k]: s?.[k] ?? null }), {})
const anahtar = (s) => JSON.stringify(ALANLAR.map((k) => (s?.[k] === undefined ? null : s[k])))
const kume = (satirlar) => (satirlar ?? []).map(anahtar).sort()

/** Manifest ihlalleri (boş liste = geçerli). */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  if (!Array.isArray(m?.kategoriler) || m.kategoriler.length === 0) return [...h, 'kategoriler boş']
  const kodlar = new Set()
  for (const k of m.kategoriler) {
    if (bos(k.kod)) { h.push('kategori kodu boş'); continue }
    if (kodlar.has(k.kod)) h.push(`${k.kod}: kategori iki kez`)
    kodlar.add(k.kod)
    if (!Array.isArray(k.yeni) || k.yeni.length === 0) h.push(`${k.kod}: yeni soru yok`)
    const siralar = new Set()
    for (const [tur, liste] of [['mevcut', k.mevcut ?? []], ['yeni', k.yeni ?? []]]) {
      for (const s of liste) {
        if (!Number.isInteger(s.sira) || s.sira < 0) h.push(`${k.kod}.${tur}: sıra tamsayı >= 0 olmalı`)
        if (siralar.has(s.sira)) h.push(`${k.kod}: sıra ${s.sira} iki kez`)
        siralar.add(s.sira)
        if (tur === 'yeni') {
          for (const a of METIN) if (bos(s[a])) h.push(`${k.kod}[${s.sira}]: ${a} boş (yayında iki dil de dolu olmalı)`)
          if (s.durum !== 'yayinda') h.push(`${k.kod}[${s.sira}]: durum yayinda olmalı`)
          if (bos(s.kaynak)) h.push(`${k.kod}[${s.sira}]: kaynak yazılmamış`)
          for (const a of METIN) if (yasakMi(s[a])) h.push(`${k.kod}[${s.sira}]: sağlık beyanı sözcüğü ${a} içinde`)
        }
      }
    }
    // yeni sıralar mevcutların ardından gelir (mevcut satır ezilmez)
    const enBuyukMevcut = Math.max(-1, ...(k.mevcut ?? []).map((s) => s.sira))
    for (const s of k.yeni ?? []) if (s.sira <= enBuyukMevcut) h.push(`${k.kod}[${s.sira}]: yeni sıra mevcut sıraların ardında olmalı`)
  }
  return h
}

/** Bir kategori için karar: canlı satırlar (kategori_id'siz) ↔ manifest. */
export function kategoriKarari(canli, k) {
  const c = kume(canli)
  if (kume([...(k.mevcut ?? []), ...k.yeni]).join('|') === c.join('|')) return { durum: 'zaten-yeni' }
  if (kume(k.mevcut ?? []).join('|') === c.join('|')) return { durum: 'yazilacak' }
  return { durum: 'kilit', canliSayisi: c.length, beklenenSayisi: (k.mevcut ?? []).length }
}

/** RPC satırları (sil-yaz: mevcut + yeni). */
export function yazilacakSatirlar(k, kategoriId) {
  return [...(k.mevcut ?? []), ...k.yeni].map((s) => ({ kategori_id: kategoriId, ...norm(s) }))
}

/**
 * Geri alma satırları: önceden satırı olan kategori eski haline (mevcut) döner; satırı olmayan kategoride satır SİLİNEMEZ
 * (veritabanı fiziksel silmeyi engeller), yeni satırlar `arsiv` durumuna çekilir (vitrin yalnız yayında okur).
 */
export function geriAlSatirlari(k, kategoriId) {
  if ((k.mevcut ?? []).length) return (k.mevcut).map((s) => ({ kategori_id: kategoriId, ...norm(s) }))
  return k.yeni.map((s) => ({ kategori_id: kategoriId, ...norm({ ...s, durum: 'arsiv' }) }))
}

/** Geri alma öncesi canlı durumun yazılan manifestle birebir aynı olduğunu doğrular (başka kimse araya yazmamış). */
export function geriAlKarari(canli, k) {
  return kume(canli).join('|') === kume([...(k.mevcut ?? []), ...k.yeni]).join('|') ? { durum: 'geri-alinabilir' } : { durum: 'kilit' }
}

/**
 * Yedek, onaylı manifestle bağlanır: yedekteki her kategori manifestte olmalı (bilinmeyen/yinelenen kod yasak) ve `mevcut` + `yeni` satırları
 * manifesttekiyle aynı olmalı. Geri alma satırları yedekten değil MANIFESTTEN kurulur; yedek yalnız hangi kategorilerin yazıldığını seçer.
 * @returns {string[]} ihlaller (boş = temiz)
 */
export function yedekIhlalleri(yedek, manifest) {
  const h = []
  const goruldu = new Set()
  for (const k of yedek?.kategoriler ?? []) {
    const m = manifest.kategoriler.find((x) => x.kod === k.kod)
    if (!m) { h.push(`yedekteki kategori ${k.kod} manifestte yok`); continue }
    if (goruldu.has(k.kod)) h.push(`yedekte ${k.kod} iki kez`)
    goruldu.add(k.kod)
    if (kume(k.mevcut).join('|') !== kume(m.mevcut).join('|')) h.push(`${k.kod}: yedeğin mevcut satırları manifestle aynı değil`)
    if (kume(k.yeni).join('|') !== kume(m.yeni).join('|')) h.push(`${k.kod}: yedeğin yeni satırları manifestle aynı değil`)
  }
  return h
}

export { norm }
