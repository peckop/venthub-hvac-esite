/**
 * KTL-272 (OPS-888, seçim B) · Seri içi model sırası: prototip `aile[seri].urun` dizi sırası → `katalog_model.sira` (yeni kolon, tam sayı, seri içinde 1'den). SAF kurallar (ağ yok, dosya yok; testli).
 * Yazıcı `ktl272-model-sirasi-yaz.mjs`, veri `ktl272-model-sirasi-manifest.json`. Kolonu ALTYAPI'nın migration'ı açar (ekstra kolonu nesne taşımaz: katalog_model_ekstra_dizi_ck); kolon canlıya girmeden kuru koşu yapılamaz.
 * Yalnız boş (null ya da 0) hücreye yazılır; dolu farklıysa durulur; geri alma önceki değere (null ya da 0) döner.
 */
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const BEKLENEN_SERI = 104
export const BEKLENEN_MODEL = 1301
const bos = (v) => v === undefined || v === null

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const sku = new Set()
  const seriler = new Map()
  for (const s of m?.model_siralari ?? []) {
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(String(s?.sku))) h.push(`${s?.sku}: sku biçimi`)
    if (!Number.isInteger(s?.sira) || s.sira < 1) h.push(`${s?.sku}: sira pozitif tam sayı olmalı (${JSON.stringify(s?.sira)})`)
    if (bos(s?.seri) || String(s.seri) === '') h.push(`${s?.sku}: seri yok`)
    if (sku.has(s?.sku)) h.push(`${s?.sku}: iki kez`)
    sku.add(s?.sku)
    if (!seriler.has(s?.seri)) seriler.set(s?.seri, [])
    seriler.get(s?.seri).push(s?.sira)
  }
  // her seride sıra 1..n ardışık ve tekrarsız
  for (const [seri, l] of seriler) {
    const sirali = [...l].sort((a, b) => a - b)
    if (sirali.some((x, i) => x !== i + 1)) h.push(`${seri}: sıralar 1..${l.length} ardışık değil`)
  }
  if (seriler.size !== BEKLENEN_SERI) h.push(`seri sayısı ${seriler.size}, onaylı ${BEKLENEN_SERI}`)
  if (sku.size !== BEKLENEN_MODEL) h.push(`model sayısı ${sku.size}, onaylı ${BEKLENEN_MODEL}`)
  if (!sku.size) h.push('paket boş')
  return h
}

/**
 * Yazma kararı (`katalog_model.sira`): kolon boş (null ya da 0) → yazılacak; aynı sıra → zaten-yeni; başka bir sıra dolu → dolu-farkli (dur: biri paneli kullanmış olabilir).
 * Önceki değer (null ya da 0) yedekte aynen saklanır.
 */
export function siraKarari(mevcut, sira) {
  if (bos(mevcut) || mevcut === 0) return { durum: 'yazilacak', onceki: bos(mevcut) ? null : 0 }
  return mevcut === sira ? { durum: 'zaten-yeni', onceki: mevcut } : { durum: 'dolu-farkli', onceki: mevcut }
}

/** Geri alma: yazılan sıra yerindeyse önceki değere (null ya da 0) döner; sonradan değişene dokunulmaz. */
export function siraGeriAl(mevcut, sira, onceki) {
  if (mevcut !== sira) return { durum: 'atla' }
  return { durum: 'geri', yeniSira: onceki === 0 ? 0 : null }
}

/** Kuru koşu RPC yanıtı denetimi (yalnız güncelleme, yalnız `sira` kolonu). */
export function rpcDenetle(rapor, adet, { izinli }) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  for (const s of rapor?.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !izinli.includes(k))
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}
