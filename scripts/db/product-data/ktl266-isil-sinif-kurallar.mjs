/**
 * KTL-266 (madde 4) · Isıl sınıf (`teknik.insulation_class`) canlıda BOŞ 15 modele: SAF kurallar (ağ yok, dosya yok; testli).
 * Yazıcı `ktl266-isil-sinif-yaz.mjs`, veri `ktl266-isil-sinif-manifest.json`. Yalnız BOŞ alana yazılır; dolu alan ezilmez.
 * Yazma/geri alma kararı ve RPC denetimi KTL-238'in kurallarıdır (aynen içe aktarılır).
 * Biçim: canlıdaki çoğunluk biçimi "Class F" / "Class B".
 */
import { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari } from './hucre-kurallari.mjs'

export { degerEsit, rpcDenetle, teknikGeriAl, teknikKarari }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const ALAN = 'insulation_class'
export const IZINLI_DEGER = ['Class F']
/** Heatmaster F400 (11) + Air Door AD900-2000 (4); NIC-11909, VRT-65155..65158 ve 10 çelişkili model bu pakette DEĞİL. */
export const BEKLENEN = { 'VRT-15260': 1, 'VRT-15268': 1, 'VRT-15269': 1, 'VRT-15270': 1, 'VRT-15304': 1, 'VRT-15305': 1, 'VRT-15306': 1, 'VRT-15307': 1, 'VRT-15308': 1, 'VRT-15309': 1, 'VRT-15310': 1, 'VRT-65195': 1, 'VRT-65196': 1, 'VRT-65197': 1, 'VRT-65198': 1 }
export const HARIC = ['NIC-11909', 'VRT-65155', 'VRT-65156', 'VRT-65157', 'VRT-65158']
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const gorulen = new Set()
  for (const t of m?.model_teknik ?? []) {
    const ad = `${t?.sku}.${t?.alan}`
    if (t?.alan !== ALAN) h.push(`${ad}: bu pakette yalnız ${ALAN} yazılır`)
    if (!(t?.sku in BEKLENEN)) h.push(`${ad}: sku onaylı listede değil`)
    if (HARIC.includes(t?.sku)) h.push(`${ad}: bu model pakete girmez`)
    if (!IZINLI_DEGER.includes(t?.deger)) h.push(`${ad}: değer ${JSON.stringify(t?.deger)} (yalnız ${IZINLI_DEGER.join(', ')})`)
    if (bos(t?.kaynak) || String(t.kaynak).length < 10) h.push(`${ad}: kaynak (belge, sayfa) yazılmamış`)
    if (bos(t?.alinti)) h.push(`${ad}: sayfa alıntısı yok`)
    if (gorulen.has(t?.sku)) h.push(`${ad}: iki kez`)
    gorulen.add(t?.sku)
  }
  for (const sku of Object.keys(BEKLENEN)) if (!gorulen.has(sku)) h.push(`${sku}: manifestte yok`)
  if (!gorulen.size) h.push('paket boş')
  return h
}
