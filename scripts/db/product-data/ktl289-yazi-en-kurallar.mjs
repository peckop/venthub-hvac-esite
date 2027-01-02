/**
 * KTL-289 · İngilizce ana sayfa rehber kartları: `icerik_yazi.baslik_en` ve `kart_ozeti_en` (3 yazı × 2 hücre = 6 hücre).
 * SAF kurallar (ağ yok, dosya yok; testli). Yazıcı `ktl289-yazi-en-yaz.mjs`, veri `ktl289-yazi-en-manifest.json`.
 * Kaynak: prototipin İngilizce ana sayfasında çizilen `veri/bilgi-merkezi-one-cikan.json` (`ad.en`, `ozet.en`); metin birebir alınır, çevrilmez, düzeltilmez.
 * BOŞ HÜCRE KURALI: hücre yalnız canlıda BOŞSA yazılır. Canlı değer `deger` ise "zaten-yeni"; başka dolu bir değerse "beklenmeyen"
 * ve HİÇBİR hücre yazılmaz (çıkış 3). Geri alma: canlı değer yazılan değerse boşa (null) döner; sonradan değişene dokunulmaz.
 */
import { rpcDenetle } from './hucre-kurallari.mjs'

export { rpcDenetle }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const ALANLAR = ['baslik_en', 'kart_ozeti_en']
export const BEKLENEN_YAZI = 3
export const BEKLENEN_HUCRE = 6
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const gorulen = new Set()
  const yazilar = new Set()
  for (const s of m?.yazi_en ?? []) {
    const ad = `${s?.kod}.${s?.alan}`
    if (!/^[a-z0-9-]{5,80}$/.test(String(s?.kod))) h.push(`${ad}: kod biçimi`)
    if (!ALANLAR.includes(s?.alan)) h.push(`${ad}: bu pakette yazılabilen alan değil`)
    if (typeof s?.deger !== 'string' || s.deger.trim().length < 15 || s.deger.length > 160) h.push(`${ad}: deger 15-160 karakterli metin olmalı`)
    else if (s.deger !== s.deger.trim() || /[\u0000-\u001f]/.test(s.deger)) h.push(`${ad}: deger kenar boşluğu ya da denetim karakteri taşıyor`)
    if (bos(s?.kaynak) || String(s.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    yazilar.add(s?.kod)
  }
  if (gorulen.size !== BEKLENEN_HUCRE) h.push(`${gorulen.size} hücre, onaylı sayım ${BEKLENEN_HUCRE}`)
  if (yazilar.size !== BEKLENEN_YAZI) h.push(`yazı sayısı ${yazilar.size}, onaylı ${BEKLENEN_YAZI}`)
  for (const k of yazilar) for (const a of ALANLAR) if (!gorulen.has(`${k}.${a}`)) h.push(`${k}.${a}: eksik`)
  return h
}

/** Hücre kararı: 'zaten-yeni' · 'yazilacak' (canlı boş) · 'beklenmeyen' (başka dolu değer: HİÇBİRİ yazılmaz). */
export function yaziKarari(canli, satir) {
  const onceki = canli?.[satir.alan]
  if (onceki === satir.deger) return { durum: 'zaten-yeni', onceki }
  if (bos(onceki)) return { durum: 'yazilacak', onceki: onceki ?? null }
  return { durum: 'beklenmeyen', onceki }
}

/** Geri alma: canlı değer yazılan değerse boşa döner; değişmişse dokunulmaz. */
export function yaziGeriAl(canli, satir) {
  return canli?.[satir.alan] === satir.deger ? { durum: 'geri' } : { durum: 'atla' }
}
