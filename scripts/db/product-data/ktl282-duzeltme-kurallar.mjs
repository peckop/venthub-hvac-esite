/**
 * KTL-282 · Canlı düzeltme paketi: prototip ile UnoPIM AYNI değeri taşıyor, canlı katalog_model.teknik farklı DOLU (KTL-281 sınıf a): 16 hücre.
 * SAF kurallar (ağ yok, dosya yok; testli). Yazıcı `ktl282-duzeltme-yaz.mjs`, veri `ktl282-duzeltme-manifest.json`, üretici `ktl282-duzeltme-manifest-uret.mjs`.
 * ESKİ DEĞER KİLİDİ: her satırda `eski` (canlıda beklenen değer) vardır; canlı değer ne `eski` ne `deger` ise hücre "beklenmeyen"dir ve YAZIM DURUR (HİÇBİRİ yazılmaz).
 * Geri alma: canlı değer yazılan `deger` ise `eski`ye döner; sonradan değişene dokunulmaz. Karar/denetim ortak kuralları KTL-238'dendir.
 */
import { degerEsit, rpcDenetle } from './ktl238-kurallar.mjs'

export { degerEsit, rpcDenetle }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const sayi = (min, max) => ({ tur: 'sayi', min, max })
export const ALANLAR = {
  ip_rating: { tur: 'metin', desen: /^IP[0-9X]{2}$/ },
  voltage_v: sayi(100, 1000),
  weight_kg: sayi(0.01, 5000),
}
export const BEKLENEN_SAYIM = { ip_rating: 12, voltage_v: 3, weight_kg: 1 }
export const BEKLENEN_MODEL = 15
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const nesne = (t) => (t && typeof t === 'object' && !Array.isArray(t) ? t : {})

export function degerIhlali(alan, deger) {
  const k = ALANLAR[alan]
  if (!k) return 'bu pakette yazılabilen anahtar değil'
  if (k.tur === 'sayi') return typeof deger === 'number' && Number.isFinite(deger) && deger >= k.min && deger <= k.max ? null : `sayı ve [${k.min}, ${k.max}] içinde olmalı (${JSON.stringify(deger)})`
  return typeof deger === 'string' && k.desen.test(deger) ? null : `metin biçimi geçersiz (${JSON.stringify(deger)})`
}

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const gorulen = new Set()
  const sayim = {}
  const modeller = new Set()
  for (const t of m?.model_teknik ?? []) {
    const ad = `${t?.sku}.${t?.alan}`
    const a = degerIhlali(t?.alan, t?.deger)
    if (a) h.push(`${ad}: deger ${a}`)
    const e = degerIhlali(t?.alan, t?.eski)
    if (e) h.push(`${ad}: eski ${e}`)
    if (degerEsit(t?.eski, t?.deger)) h.push(`${ad}: eski ile yeni aynı`)
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(String(t?.sku))) h.push(`${ad}: sku biçimi`)
    if (bos(t?.kaynak) || String(t.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(t?.alinti)) h.push(`${ad}: alıntı (prototip ve UnoPIM ham değeri) yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[t?.alan] = (sayim[t?.alan] ?? 0) + 1
    modeller.add(t?.sku)
  }
  for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) if ((sayim[alan] ?? 0) !== n) h.push(`${alan}: ${sayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  if (modeller.size !== BEKLENEN_MODEL) h.push(`model sayısı ${modeller.size}, onaylı ${BEKLENEN_MODEL}`)
  if (!gorulen.size) h.push('paket boş')
  return h
}

/** Hücre kararı: 'zaten-yeni' · 'yazilacak' (canlı = beklenen eski) · 'beklenmeyen' (üçüncü değer ya da boş: HİÇBİRİ yazılmaz). */
export function duzeltmeKarari(teknik, satir) {
  const t = nesne(teknik)
  const onceki = t[satir.alan]
  if (degerEsit(onceki, satir.deger)) return { durum: 'zaten-yeni', onceki }
  if (!bos(onceki) && degerEsit(onceki, satir.eski)) return { durum: 'yazilacak', onceki, yeniTeknik: { ...t, [satir.alan]: satir.deger } }
  return { durum: 'beklenmeyen', onceki: onceki ?? null }
}

/** Geri alma: canlı değer yazılan değerse eski değere döner; değişmişse dokunulmaz. */
export function duzeltmeGeriAl(teknik, satir) {
  const t = nesne(teknik)
  if (!degerEsit(t[satir.alan], satir.deger)) return { durum: 'atla' }
  return { durum: 'geri', yeniTeknik: { ...t, [satir.alan]: satir.eski } }
}
