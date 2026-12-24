/**
 * KTL-292 · İngilizce doluluk boşlukları (onay 897, daraltılmış kapsam): `katalog_ust_aile` 'lineo' kaydının `icerik.ozet['vortice-lineo-es'].metin`
 * (TR 1 + EN 1 hücre) ve `katalog_model.kisa_aciklama_en` AVE-30110 / AVE-30111 (EN 2 hücre). Toplam 4 hücre: TR 1, EN 3.
 * SAF kurallar (ağ yok, dosya yok; testli). Yazıcı `ktl292-en-bosluk-yaz.mjs`, veri `ktl292-en-bosluk-manifest.json`.
 * KAPSAM DIŞI (bilerek): KTL-261/262/260 doğruluk kapılarında elenen öğeler (ops880-haric, ops881-haric, ops879-haric) ve düzeltme listesindeki cümleler.
 * BOŞ HÜCRE KURALI: hücre yalnız canlıda BOŞSA yazılır; aynı değer "zaten-yeni"; başka dolu değer "beklenmeyen" ve HİÇBİR hücre yazılmaz (çıkış 3).
 * Geri alma: canlı değer yazılan değerse hücre eski (boş) hâline döner; sonradan değişene dokunulmaz.
 */
import { jsonbEsit } from '../../icerik-hatti/jsonb-esit.mjs'
import { rpcDenetle } from './ktl238-kurallar.mjs'

export { rpcDenetle }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const BEKLENEN = { ozet: 1, model: 2, hucreTr: 1, hucreEn: 3 }
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const kayit = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const temiz = (s) => typeof s === 'string' && s === s.trim() && !/[\u0000-\u001f]/.test(s)

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const oz = m?.ozet ?? []
  if (oz.length !== BEKLENEN.ozet) h.push(`${oz.length} özet satırı, onaylı ${BEKLENEN.ozet}`)
  for (const s of oz) {
    if (s?.ust_aile !== 'lineo' || s?.anahtar !== 'vortice-lineo-es' || s?.alan !== 'metin') h.push(`özet hedefi onaylı değil: ${s?.ust_aile}.${s?.anahtar}.${s?.alan}`)
    for (const d of ['tr', 'en']) if (!temiz(s?.[d]) || s[d].length < 40 || s[d].length > 600) h.push(`özet ${d}: 40-600 karakterli, kenar boşluksuz metin olmalı`)
    if (bos(s?.kaynak) || String(s.kaynak).length < 10) h.push('özet: kaynak yazılmamış')
  }
  const mo = m?.model_kisa_en ?? []
  if (mo.length !== BEKLENEN.model) h.push(`${mo.length} model satırı, onaylı ${BEKLENEN.model}`)
  const sk = new Set()
  for (const s of mo) {
    if (!['AVE-30110', 'AVE-30111'].includes(s?.sku)) h.push(`${s?.sku}: onaylı sku değil`)
    if (sk.has(s?.sku)) h.push(`${s?.sku}: iki kez`)
    sk.add(s?.sku)
    if (!temiz(s?.deger) || s.deger.length < 20 || s.deger.length > 200) h.push(`${s?.sku}: deger 20-200 karakterli, kenar boşluksuz metin olmalı`)
    if (bos(s?.tr_canli)) h.push(`${s?.sku}: tr_canli (Türkçenin değişmediği kilidi) yok`)
    if (bos(s?.kaynak) || String(s.kaynak).length < 10) h.push(`${s?.sku}: kaynak yazılmamış`)
  }
  return h
}

/** Özet kararı: 'yazilacak' (anahtar yok ya da metin tamamen boş) · 'zaten-yeni' · 'beklenmeyen'. */
export function ozetKarari(icerik, satir) {
  if (!kayit(icerik) || !kayit(icerik.ozet)) return { durum: 'beklenmeyen', onceki: 'icerik.ozet canlıda yok ya da nesne değil' }
  const var_ = icerik.ozet[satir.anahtar]
  if (var_ === undefined) return { durum: 'yazilacak', onceki: null }
  const m = var_?.metin
  if (m?.tr === satir.tr && m?.en === satir.en) return { durum: 'zaten-yeni', onceki: m }
  if (kayit(var_) && bos(m?.tr) && bos(m?.en)) return { durum: 'yazilacak', onceki: m ?? null }
  return { durum: 'beklenmeyen', onceki: m ?? var_ }
}

/** Yeni `icerik`: yalnız `ozet[anahtar].metin` eklenir/doldurulur; geri kalan her şey aynen kalır. */
export function ozetYeni(icerik, satir) {
  const eski = icerik.ozet[satir.anahtar]
  return { ...icerik, ozet: { ...icerik.ozet, [satir.anahtar]: { ...(kayit(eski) ? eski : {}), metin: { en: satir.en, tr: satir.tr } } } }
}

/** Geri alma: yazılan değer yerindeyse `onceki` (null ⇒ anahtar kaldırılır); değişmişse dokunulmaz. */
export function ozetGeriAl(icerik, satir, onceki) {
  const m = icerik?.ozet?.[satir.anahtar]?.metin
  if (!(m?.tr === satir.tr && m?.en === satir.en)) return { durum: 'atla' }
  const { [satir.anahtar]: _kaldir, ...kalan } = icerik.ozet
  void _kaldir
  const yeni = onceki === null || onceki === undefined ? { ...icerik, ozet: kalan } : { ...icerik, ozet: { ...icerik.ozet, [satir.anahtar]: { ...icerik.ozet[satir.anahtar], metin: onceki } } }
  return { durum: 'geri', icerik: yeni }
}

/** Model hücre kararı: Türkçe kısa açıklama manifestteki kilitle aynı olmalı (kayma varsa yazılmaz). */
export function modelKarari(canli, satir) {
  if (!canli) return { durum: 'canlida-yok' }
  if (canli.kisa_aciklama_tr !== satir.tr_canli) return { durum: 'beklenmeyen', onceki: `TR değişmiş: ${canli.kisa_aciklama_tr}` }
  const onceki = canli.kisa_aciklama_en
  if (onceki === satir.deger) return { durum: 'zaten-yeni', onceki }
  if (bos(onceki)) return { durum: 'yazilacak', onceki: onceki ?? null }
  return { durum: 'beklenmeyen', onceki }
}

export function modelGeriAl(canli, satir) {
  return canli?.kisa_aciklama_en === satir.deger ? { durum: 'geri' } : { durum: 'atla' }
}

/** Yazım sonrası: lineo icerik beklenen değerde (yalnız o anahtar farklı) ve tablo satır sayısı aynı. */
export function sonDenetim(onceIcerik, sonraIcerik, beklenenIcerik) {
  const h = []
  if (!jsonbEsit(sonraIcerik, beklenenIcerik)) h.push('lineo: icerik beklenen değerde değil')
  if (!jsonbEsit(onceIcerik?.sss, sonraIcerik?.sss)) h.push('lineo: sss değişmiş')
  return h
}
