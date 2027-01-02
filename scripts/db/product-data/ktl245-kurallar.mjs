/**
 * KTL-245 (OPS-854) saf kurallar: Vortice CA V0 "Extra EU" dört modelinin taslağa çekilmesi (VRT-16034/16044/16054/16064) ve AVE-11569 slug düzeltmesi.
 * Her satır "eski değer KİLİTLİ": alan yalnız manifestteki eski değerdeyse değişir; başka değerdeyse HİÇBİR ŞEY yazılmaz.
 * Yazıcı `ktl245-yaz.mjs`; veri `ktl245-manifest.json`. UnoPIM'e dokunulmaz.
 */
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const ADIMLAR = ['taslak', 'slug']
const IZINLI = { taslak: { sku: /^VRT-16(034|044|054|064)$/, alanlar: ['durum'] }, slug: { sku: /^AVE-11569$/, alanlar: ['slug_tr', 'slug_en'] } }

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const s = m?.satirlar
  if (!Array.isArray(s) || !s.length) return [...h, 'satırlar boş ya da dizi değil']
  const gorulen = new Set()
  const sayim = {}
  for (const x of s) {
    const ad = `${x?.adim}/${x?.sku}/${x?.alan}`
    const kural = IZINLI[x?.adim]
    if (!kural) { h.push(`${ad}: adım geçersiz`); continue }
    if (!kural.sku.test(x.sku ?? '')) h.push(`${ad}: bu adımda bu sku yazılamaz`)
    if (!kural.alanlar.includes(x.alan)) h.push(`${ad}: bu adımda bu alan yazılamaz`)
    if (typeof x.eski !== 'string' || !x.eski) h.push(`${ad}: eski değer (kilit) yazılmamış`)
    if (typeof x.yeni !== 'string' || !x.yeni || x.yeni === x.eski) h.push(`${ad}: yeni değer eksik ya da eskiyle aynı`)
    if (x.adim === 'taslak' && (x.eski !== 'yayinda' || x.yeni !== 'taslak')) h.push(`${ad}: yalnız yayinda → taslak`)
    if (typeof x.kaynak !== 'string' || x.kaynak.length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[x.adim] = (sayim[x.adim] ?? 0) + 1
  }
  if (sayim.taslak !== 4) h.push(`taslak: ${sayim.taslak ?? 0} satır, beklenen 4`)
  if (sayim.slug !== 2) h.push(`slug: ${sayim.slug ?? 0} satır, beklenen 2`)
  return h
}

/** 'zaten-yeni' · 'yazilacak' (eski değerde) · 'beklenmeyen' (DURDURUR). */
export function hedefKarari(onceki, satir) {
  if (onceki === satir.yeni) return { durum: 'zaten-yeni', onceki }
  if (onceki === satir.eski) return { durum: 'yazilacak', onceki }
  return { durum: 'beklenmeyen', onceki: onceki ?? null }
}

const slugEsit = (m, s) => m?.slug_tr === s.slug_tr && m?.slug_en === s.slug_en

/**
 * AVE-11569 slug geçişi: `katalog_yukle` yayındaki satırın slug'ını değiştirmediği için üç aşama (taslağa çek, slug yaz, yayına al).
 * Durum veritabanından okunur; yarıda kesilen koşu kaldığı yerden sürer. 'hata' = ne eski ne yeni hâl (DURDURUR).
 * @returns {'taslak-yap' | 'slug-yaz' | 'yayina-al' | 'bitti' | 'hata'}
 */
export function slugAsamasi(m, eski, yeni) {
  if (m?.durum === 'yayinda' && slugEsit(m, eski)) return 'taslak-yap'
  if (m?.durum === 'taslak' && slugEsit(m, eski)) return 'slug-yaz'
  if (m?.durum === 'taslak' && slugEsit(m, yeni)) return 'yayina-al'
  if (m?.durum === 'yayinda' && slugEsit(m, yeni)) return 'bitti'
  return 'hata'
}

/** Slug geçişinin geri alınışı (ters sıra). @returns {'taslak-yap' | 'slug-eski' | 'yayina-al' | 'bitti' | 'hata'} */
export function slugGeriAsamasi(m, eski, yeni) {
  if (m?.durum === 'yayinda' && slugEsit(m, yeni)) return 'taslak-yap'
  if (m?.durum === 'taslak' && slugEsit(m, yeni)) return 'slug-eski'
  if (m?.durum === 'taslak' && slugEsit(m, eski)) return 'yayina-al'
  if (m?.durum === 'yayinda' && slugEsit(m, eski)) return 'bitti'
  return 'hata'
}

/** Geri alma: yazılan hâl yerindeyse eskiye dönülür; değişmişse dokunulmaz. */
export function geriAlKarari(simdiki, satir) {
  return simdiki === satir.yeni ? { eylem: 'geri' } : { eylem: 'atla', neden: 'değer sonradan değişmiş' }
}
