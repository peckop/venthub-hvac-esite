/**
 * KTL-274 · Prototipten okuyan paket betikleri için kaynak dosya özeti kapısı (catalog-ingestion-standard.md §6.9).
 * Manifestte `kaynak_dosyalar: [{ yol, sha256 }]` bulunur; yazıcı, kuru koşu dahil HER koşuda diskteki dosyayı okur ve özeti karşılaştırır.
 * Dosya yoksa ya da özet farklıysa DURUR (paket başka bir kopyadan üretilmiş demektir; yeniden üretilir, yeni onay alınır).
 * Yalnız dosya okur (ağ yok). Özet CRLF → LF çevrilerek alınır (Windows/Git farkı yanlış alarm vermesin).
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

/** @param {string} yol */
export function dosyaOzeti(yol) {
  const bayt = readFileSync(yol)
  const metin = bayt.toString('utf8')
  // ikili dosyada çevrilmez; metin dosyasında CRLF → LF
  const girdi = metin.includes('\uFFFD') ? bayt : Buffer.from(metin.replace(/\r\n/g, '\n'), 'utf8')
  return createHash('sha256').update(girdi).digest('hex')
}

/**
 * Manifestin kaynak dosya bildirimini denetler.
 * @param {{ kaynak_dosyalar?: Array<{ yol?: string, sha256?: string }> }} manifest
 * @param {(yol: string) => string} [ozetle] testte değiştirilebilir
 * @param {(yol: string) => boolean} [varMi] testte değiştirilebilir
 * @returns {string[]} ihlaller (boş = geçerli)
 */
export function kaynakDosyaIhlalleri(manifest, ozetle = dosyaOzeti, varMi = existsSync) {
  const h = []
  const liste = manifest?.kaynak_dosyalar
  if (!Array.isArray(liste) || liste.length === 0) return ['manifestte kaynak_dosyalar yok (prototipten okuyan paket kaynak dosya özetini taşımak zorunda)']
  for (const [i, k] of liste.entries()) {
    if (!k || typeof k.yol !== 'string' || !/^[0-9a-f]{64}$/.test(k.sha256 ?? '')) { h.push(`kaynak_dosyalar[${i}]: yol ya da 64 haneli sha256 eksik`); continue }
    if (!varMi(k.yol)) { h.push(`kaynak dosya yok: ${k.yol}`); continue }
    const disk = ozetle(k.yol)
    if (disk !== k.sha256) h.push(`kaynak dosya değişmiş: ${k.yol} (manifest ${k.sha256.slice(0, 12)}…, disk ${disk.slice(0, 12)}…)`)
  }
  return h
}

/** Yazıcıların girişinde çağrılır; ihlal varsa fırlatır. */
export function kaynakDosyaKapisi(manifest) {
  const h = kaynakDosyaIhlalleri(manifest)
  if (h.length) throw new Error(`KAYNAK DOSYA KAPISI: ${h.join(' · ')} — paket yeniden üretilmeden koşmaz`)
}
