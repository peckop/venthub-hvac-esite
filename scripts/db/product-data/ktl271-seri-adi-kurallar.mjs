/**
 * KTL-271 (OPS-885) · Seri görünen adı: `katalog_aile.kisa_ad_tr` (50 aile) ve `kisa_ad_en` (49 aile) prototipteki yazımla; SAF kurallar (ağ yok, dosya yok; testli).
 * Yazıcı `ktl271-seri-adi-yaz.mjs`, veri `ktl271-seri-adi-manifest.json`. YALNIZ canlıda BOŞ hücreye yazılır; dolu hücre ezilmez (dur).
 * Site sırası: kisa_ad_tr ?? seri_kaydi.kisaAd.tr ?? ad_tr; bu yüzden boş hücreye yazmak görünen adı değiştirir. RPC denetimi KTL-238 kuralıdır.
 */
import { rpcDenetle } from './hucre-kurallari.mjs'

export { rpcDenetle }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const ALANLAR = ['kisa_ad_tr', 'kisa_ad_en']
export const BEKLENEN_SAYIM = { kisa_ad_tr: 50, kisa_ad_en: 49 }
export const BEKLENEN_AILE = 50
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const gorulen = new Set()
  const sayim = {}
  const aileler = new Set()
  for (const s of m?.satirlar ?? []) {
    const ad = `${s?.kod}.${s?.alan}`
    if (!ALANLAR.includes(s?.alan)) { h.push(`${ad}: bu pakette yalnız ${ALANLAR.join(', ')} yazılır`); continue }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(s?.kod))) h.push(`${ad}: aile kodu biçimi`)
    if (s.onceki !== null) h.push(`${ad}: onceki null olmalı (yalnız boş hücreye yazılır)`)
    if (typeof s.deger !== 'string' || bos(s.deger) || s.deger !== s.deger.trim() || s.deger.length > 40) h.push(`${ad}: değer geçersiz (${JSON.stringify(s.deger)})`)
    if (bos(s.kaynak) || String(s.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(s.alinti)) h.push(`${ad}: alıntı yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[s.alan] = (sayim[s.alan] ?? 0) + 1
    aileler.add(s.kod)
  }
  for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) if ((sayim[alan] ?? 0) !== n) h.push(`${alan}: ${sayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  if (aileler.size !== BEKLENEN_AILE) h.push(`aile sayısı ${aileler.size}, onaylı ${BEKLENEN_AILE}`)
  if (!gorulen.size) h.push('paket boş')
  return h
}

/** Canlı aile satırı ↔ manifest satırı. Yalnız BOŞ hücreye yazılır. */
export function aileKarari(aile, satir) {
  const onceki = aile?.[satir.alan]
  if (onceki === satir.deger) return { durum: 'zaten-yeni', onceki }
  if (!bos(onceki)) return { durum: 'dolu-farkli', onceki }
  return { durum: 'yazilacak', onceki: onceki ?? null }
}

/** Geri alma: yazılan değer yerindeyse hücre boşaltılır (önceden NULL'dı); değişmişse dokunulmaz. */
export function aileGeriAl(aile, satir) {
  return aile?.[satir.alan] === satir.deger ? { durum: 'geri' } : { durum: 'atla' }
}
