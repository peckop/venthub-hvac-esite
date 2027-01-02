/**
 * KTL-210 · biriken veri düzeltmeleri: SAF kurallar (ağ yok, dosya yok). Yazıcı `ktl210-yaz.mjs`, veri `ktl210-manifest.json`.
 * Üç bölüm: (1) katalog_aile.ad_en düzeltmesi (eski değer kilitli), (2) SSS satırlarında kaynak adı düzeltmesi (812 ve 815 hâlinden bağımsız),
 * (3) katalog_model.teknik boş alanına değer (yalnız BOŞ alan; dolu alan ezilmez).
 */
import { yasakMi } from './yayin-paketi-kurallar.mjs'

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const SSS_ALANLARI = ['sira', 'soru_tr', 'soru_en', 'cevap_tr', 'cevap_en', 'durum', 'kaynak']
/** Bu pakette yazılabilen teknik alanlar (bölüm 3). */
export const TEKNIK_ALANLARI = ['diameter_mm', 'max_operating_temperature_c']

const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const sssNorm = (s) => SSS_ALANLARI.reduce((o, k) => ({ ...o, [k]: s?.[k] ?? null }), {})
const sssAnahtar = (s) => JSON.stringify(SSS_ALANLARI.map((k) => (s?.[k] === undefined ? null : s[k])))
const kume = (liste) => (liste ?? []).map(sssAnahtar).sort().join('|')

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const aile = m?.aile_ad_en ?? []
  const kodlar = new Set()
  for (const a of aile) {
    if (bos(a.kod)) h.push('aile_ad_en: kod boş')
    if (kodlar.has(a.kod)) h.push(`aile_ad_en: ${a.kod} iki kez`)
    kodlar.add(a.kod)
    if (bos(a.beklenen)) h.push(`aile_ad_en ${a.kod}: beklenen (eski değer) boş`)
    if (bos(a.deger) || typeof a.deger !== 'string' || a.deger !== a.deger.trim() || /[\r\n]/.test(a.deger) || a.deger.length > 80) h.push(`aile_ad_en ${a.kod}: değer dolu, kırpılmış, tek satır, en çok 80 karakter olmalı`)
    if (a.deger === a.beklenen) h.push(`aile_ad_en ${a.kod}: değer eskisiyle aynı`)
    if (bos(a.kaynak)) h.push(`aile_ad_en ${a.kod}: kaynak yazılmamış`)
    if (yasakMi(a.deger)) h.push(`aile_ad_en ${a.kod}: sağlık beyanı sözcüğü`)
  }
  const s = m?.sss_kaynak_adi
  if (s) {
    if (bos(s.kategori) || bos(s.eski) || bos(s.yeni)) h.push('sss_kaynak_adi: kategori/eski/yeni dolu olmalı')
    if (s.eski === s.yeni) h.push('sss_kaynak_adi: eski ve yeni aynı')
    if (!Array.isArray(s.durumlar) || s.durumlar.length === 0) h.push('sss_kaynak_adi: bilinen durumlar yok')
    for (const [i, d] of (s.durumlar ?? []).entries()) {
      if (bos(d.ad) || !Array.isArray(d.satirlar) || d.satirlar.length === 0) { h.push(`sss_kaynak_adi.durumlar[${i}]: ad ve satırlar dolu olmalı`); continue }
      if (!d.satirlar.some((x) => String(x.kaynak ?? '').includes(s.eski))) h.push(`sss_kaynak_adi.durumlar[${i}]: eski kaynak adı hiçbir satırda geçmiyor`)
      const siralar = d.satirlar.map((x) => x.sira)
      if (new Set(siralar).size !== siralar.length) h.push(`sss_kaynak_adi.durumlar[${i}]: sıra yinelenir`)
    }
  }
  const sku = new Set()
  for (const t of m?.model_teknik ?? []) {
    if (bos(t.sku)) h.push('model_teknik: sku boş')
    if (!TEKNIK_ALANLARI.includes(t.alan)) h.push(`model_teknik ${t.sku}: alan ${t.alan} bu pakette yazılamaz`)
    if (typeof t.deger !== 'number' || !Number.isFinite(t.deger) || t.deger <= 0) h.push(`model_teknik ${t.sku}.${t.alan}: değer pozitif sayı olmalı`)
    if (bos(t.kaynak)) h.push(`model_teknik ${t.sku}.${t.alan}: kaynak (belge, sayfa) yazılmamış`)
    const k = `${t.sku}|${t.alan}`
    if (sku.has(k)) h.push(`model_teknik ${k}: iki kez`)
    sku.add(k)
  }
  if (!aile.length && !s && !(m?.model_teknik ?? []).length) h.push('paket boş')
  return h
}

/** Bölüm 1: canlı ad_en ↔ manifest. */
export function aileKarari(canliAdEn, satir) {
  if (canliAdEn === satir.deger) return { durum: 'zaten-yeni' }
  if (canliAdEn === satir.beklenen) return { durum: 'yazilacak' }
  return { durum: 'kilit', canli: canliAdEn ?? null }
}

/** Bölüm 2: bir durumun satırlarında kaynak adı değiştirilmiş hâli. */
export function kaynakDegistir(satirlar, eski, yeni) {
  return satirlar.map((x) => (String(x.kaynak ?? '').includes(eski) ? { ...x, kaynak: String(x.kaynak).split(eski).join(yeni) } : x))
}

/**
 * Bölüm 2: canlı SSS satırları ↔ bilinen durumlar (812 tek başına ya da 812+815). Canlı bilinen bir durumsa o durumun düzeltilmiş hâli yazılır;
 * zaten düzeltilmiş hâldeyse değişmez; başka her şey KİLİT (başkası araya yazmış).
 * @returns {{durum: 'yazilacak'|'zaten-yeni'|'kilit', durumAdi?: string, hedef?: object[]}}
 */
export function sssKarari(canli, s) {
  const c = kume(canli)
  for (const d of s.durumlar) {
    const hedef = kaynakDegistir(d.satirlar, s.eski, s.yeni)
    if (c === kume(hedef)) return { durum: 'zaten-yeni', durumAdi: d.ad }
    if (c === kume(d.satirlar)) return { durum: 'yazilacak', durumAdi: d.ad, hedef }
  }
  return { durum: 'kilit', canliSayisi: (canli ?? []).length }
}

/** Bölüm 2 RPC satırları (sil-yaz). */
export function sssSatirlari(hedef, kategoriId) {
  return hedef.map((x) => ({ kategori_id: kategoriId, ...sssNorm(x) }))
}

const boslukMu = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const sayiOku = (v) => {
  if (typeof v === 'number') return v
  if (v && typeof v === 'object' && 'value' in v) return sayiOku(v.value)
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v.replace(',', '.')))) return Number(v.replace(',', '.'))
  return null
}

/** Bölüm 3: canlı teknik ↔ satır. Yalnız BOŞ alana yazılır; dolu farklı değer ezilmez. */
export function teknikKarari(teknik, satir) {
  const t = teknik && typeof teknik === 'object' && !Array.isArray(teknik) ? teknik : {}
  const onceki = t[satir.alan]
  if (sayiOku(onceki) === satir.deger) return { durum: 'zaten-yeni', onceki }
  if (!boslukMu(onceki)) return { durum: 'dolu-farkli', onceki }
  return { durum: 'yazilacak', onceki: onceki ?? null, yeniTeknik: { ...t, [satir.alan]: satir.deger } }
}

/** Geri alma (bölüm 3): yazılan değer yerindeyse alan çıkarılır (önceden yoktu); değişmişse dokunulmaz. */
export function teknikGeriAl(teknik, satir) {
  const t = teknik && typeof teknik === 'object' && !Array.isArray(teknik) ? teknik : {}
  if (sayiOku(t[satir.alan]) !== satir.deger) return { durum: 'atla' }
  const { [satir.alan]: _cikan, ...kalan } = t
  return { durum: 'geri', yeniTeknik: kalan }
}

/** Kuru koşu RPC yanıtı denetimi (tablo başına izinli kolonlarla). */
export function rpcDenetle(rapor, adet, { izinli, silEkle = false }) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (!silEkle) {
    if (o.sil) h.push(`${o.sil} satır siliniyor`)
    if (o.ekle) h.push(`${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
    for (const s of rapor?.satirlar ?? []) {
      const fazla = Object.keys(s.fark ?? {}).filter((k) => !izinli.includes(k))
      if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
    }
  }
  return h
}

export { kume as sssKume }
