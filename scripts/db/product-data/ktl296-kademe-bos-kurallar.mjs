/**
 * KTL-296 (onay 899) · Kademe tablosu paketi (TEK paket): SAF kurallar (ağ ve dosya yok; testli). Yalnız EKLEME ya da BOŞ alan doldurma; kapsam: prototipte HIZ ADI olan modeller.
 * Prototip kuralı (Urun.dc.html kadAd/kolK/dolu): tablo sütunları hız ADLARINDAN gelir (önce `ses[kod].kademe`, yoksa `D[kod].kademeAd`); ad yoksa sütun boş kalır ve tablo çizilmez.
 *   (1) hucreler: kademe satırı var olan, kademe sayısı prototiple eşit ve prototipte adı olan modelde yalnız BOŞ guc_w, akim_a, devir_dk, debi_m3h, basinc_pa hücreleri;
 *   (2) satirlar: kademe satırı HİÇ olmayan adlı modele yeni satırlar (kademe_no i = prototip hız i; etiket = prototip hız adı);
 *   (3) doldur: var olan satırın BOŞ alanları (etiket ve ölçü): eğri satırı sayısı hız sayısına eşit olan yalnız-eğri modelde kademe i satırı ↔ hız i (ayrı satır açılmaz); kademe sayısı eşit
 *       ölçü satırlarında boş etiket.
 * Adsız modele satır, değer ya da etiket yazılmaz. Eğriden değer türetilmez. Geri alma: yazılan değer yerindeyse boşalır; eklenen satır arşive çekilir.
 */
import { isDeepStrictEqual } from 'node:util'
import { degerEsit, rpcDenetle } from './ktl238-kurallar.mjs'

export { degerEsit, rpcDenetle }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const TABLO = 'katalog_model_kademe'
/** Yazılabilen ölçü kolonları ve sınırları (sayı, kademe değeri). */
export const ALANLAR = {
  guc_w: { min: 1, max: 500000 },
  akim_a: { min: 0.001, max: 2000 },
  devir_dk: { min: 100, max: 20000 },
  debi_m3h: { min: 1, max: 500000 },
  basinc_pa: { min: 0, max: 20000 },
}
const SAYISAL = Object.keys(ALANLAR)
const ETIKETLER = ['etiket_tr', 'etiket_en']
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const nesneMi = (x) => x !== null && typeof x === 'object'
// Nesne anahtar SIRASINDAN bağımsız (jsonb okumada anahtar sırası değişir), dizi sırası korunur
const derinEsit = (x, y) => isDeepStrictEqual(x, y)
const ayniDeger = (x, y) => (bos(x) && bos(y)) || (!bos(x) && !bos(y) && (nesneMi(x) || nesneMi(y) ? derinEsit(x, y) : typeof x === 'string' || typeof y === 'string' ? String(x).trim() === String(y).trim() : degerEsit(x, y)))
export const EGRI_EN_AZ_NOKTA = 8

/**
 * Eğri biçimi (karar B; birim: debi m³/h, basınç Pa): en az 8 nokta, her nokta [q, p] sonlu sayı çifti, q kesin artan ve 0..500000, p 0..20000.
 * Biçim ya da nokta sayısı bozuk eğri yazılmaz (KTL-244 ve OPS-882 emsali: eğri dönüşümünde birim ve nokta sayısı denetimi).
 */
export function egriBicimiHatalari(pq) {
  if (!Array.isArray(pq) || pq.length < EGRI_EN_AZ_NOKTA) return [`eğri en az ${EGRI_EN_AZ_NOKTA} nokta olmalı`]
  if (!pq.every((n) => Array.isArray(n) && n.length === 2 && Number.isFinite(n[0]) && Number.isFinite(n[1]))) return ['eğri noktaları [q, p] sayı çifti olmalı']
  const h = []
  for (let i = 1; i < pq.length; i++) if (!(pq[i][0] > pq[i - 1][0])) { h.push(`q artmıyor (nokta ${i})`); break }
  if (pq.some((n) => n[0] < 0 || n[0] > 500000)) h.push('debi (m³/h) 0..500000 dışında')
  if (pq.some((n) => n[1] < 0 || n[1] > 20000)) h.push('basınç (Pa) 0..20000 dışında')
  return h
}

/**
 * Monotonluk kapısı (OPS 899, karar B): hız adı düşükten yükseğe giderken güç ya da debi AZALIYORSA o modelin o kolonu hiç yazılmaz, listelenir.
 * İstisna: hız adları emiş/egzoz yönü olan modeller (hız sırası şiddet değil yöndür; örnek VRT-12416). `seri`: hız sırasıyla değerler (boş olanlar atlanır).
 */
export const YON_ADLARI = ['emiş yönü', 'egzoz yönü']
export const yonModeliMi = (adlar) => adlar.length > 0 && adlar.every((a) => YON_ADLARI.includes(String(a.tr ?? a).trim().toLowerCase()))
export function monotonIhlali(seri) {
  const d = seri.filter((v) => typeof v === 'number' && Number.isFinite(v))
  for (let i = 1; i < d.length; i++) if (d[i] < d[i - 1]) return { sira: i, onceki: d[i - 1], deger: d[i] }
  return null
}

export function degerIhlali(alan, deger) {
  if (ETIKETLER.includes(alan)) return typeof deger === 'string' && deger.trim() !== '' && deger.length <= 80 ? null : `etiket boş ya da 80 karakterden uzun (${JSON.stringify(deger)})`
  const k = ALANLAR[alan]
  if (!k) return 'bu pakette yazılabilen kolon değil'
  if (typeof deger !== 'number' || !Number.isFinite(deger)) return `sayı olmalı (${JSON.stringify(deger)})`
  return deger < k.min || deger > k.max ? `${deger} izinli aralık [${k.min}, ${k.max}] dışında` : null
}

const SKU = /^[A-Z]{3}-[A-Za-z0-9-]+$/

/** Beklenen sayımlar manifestle birlikte sabitlenir (`m.beklenen`). */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const bk = m?.beklenen
  if (!bk?.alanlar || !Number.isInteger(bk?.model)) h.push('manifestte beklenen sayım yok')
  /* (1) hücreler */
  const gorulen = new Set()
  const sayim = {}
  const modeller = new Set()
  for (const s of m?.hucreler ?? []) {
    const ad = `${s?.sku}.k${s?.kademe_no}.${s?.alan}`
    const ih = SAYISAL.includes(s?.alan) ? degerIhlali(s?.alan, s?.deger) : 'hücre yalnız ölçü kolonu olabilir'
    if (ih) h.push(`${ad}: ${ih}`)
    if (!SKU.test(String(s?.sku))) h.push(`${ad}: sku biçimi`)
    if (!Number.isInteger(s?.kademe_no) || s.kademe_no < 1) h.push(`${ad}: kademe_no geçersiz`)
    if (bos(s?.kaynak) || String(s.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(s?.alinti)) h.push(`${ad}: alıntı (prototip ham değeri) yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[s?.alan] = (sayim[s?.alan] ?? 0) + 1
    modeller.add(s?.sku)
  }
  for (const [alan, n] of Object.entries(bk?.alanlar ?? {})) if ((sayim[alan] ?? 0) !== n) h.push(`${alan}: ${sayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  for (const alan of Object.keys(sayim)) if (!(alan in (bk?.alanlar ?? {}))) h.push(`${alan}: onaylı sayımda yok`)
  if (modeller.size !== bk?.model) h.push(`model sayısı ${modeller.size}, onaylı ${bk?.model}`)

  /* (2) yeni satırlar: adlı, satırsız modelin hız i = kademe_no i */
  const satirAnahtar = new Set()
  const modelKademeleri = new Map()
  const satirSayim = {}
  let egriSatir = 0
  for (const s of m?.satirlar ?? []) {
    const ad = `${s?.sku}.satir.k${s?.kademe_no}`
    if (!SKU.test(String(s?.sku))) h.push(`${ad}: sku biçimi`)
    if (!Number.isInteger(s?.kademe_no) || s.kademe_no < 1) h.push(`${ad}: kademe_no geçersiz`)
    if (satirAnahtar.has(ad)) h.push(`${ad}: iki kez`)
    satirAnahtar.add(ad)
    ;(modelKademeleri.get(s?.sku) ?? modelKademeleri.set(s?.sku, []).get(s?.sku)).push(s?.kademe_no)
    const trIh = degerIhlali('etiket_tr', s?.etiket_tr)
    if (trIh) h.push(`${ad}.etiket_tr: ${trIh}`)
    if (s?.etiket_en !== undefined) { const enIh = degerIhlali('etiket_en', s.etiket_en); if (enIh) h.push(`${ad}.etiket_en: ${enIh}`) }
    if (s?.kaynak?.tur !== 'prototip' || bos(s?.kaynak?.ref) || String(s.kaynak.ref).length < 10) h.push(`${ad}: kaynak {tur:'prototip', ref} yazılmamış`)
    let dolu = 0
    if (s?.egri_pq !== undefined) {
      const eh = egriBicimiHatalari(s.egri_pq)
      if (eh.length) h.push(`${ad}.egri_pq: ${eh.join('; ')}`)
      egriSatir++
      if (s.egri_kaynak !== undefined && (!nesneMi(s.egri_kaynak) || bos(JSON.stringify(s.egri_kaynak)))) h.push(`${ad}.egri_kaynak: nesne olmalı`)
    }
    for (const a of Object.keys(s ?? {})) {
      if (['sku', 'kademe_no', 'etiket_tr', 'etiket_en', 'kaynak', 'egri_pq', 'egri_kaynak'].includes(a)) continue
      const ih = SAYISAL.includes(a) ? degerIhlali(a, s[a]) : 'yeni satırda yalnız ölçü kolonu olabilir'
      if (ih) h.push(`${ad}.${a}: ${ih}`)
      else dolu++
      satirSayim[a] = (satirSayim[a] ?? 0) + 1
    }
    if (!dolu) h.push(`${ad}: hiç ölçü değeri yok (boş satır yazılmaz)`)
  }
  // Hız i = kademe i: yeni satırlar + aynı modelin doldurulan (var olan) satırları birlikte 1..n sıralı olmalı (eğri satırı kademe 1'de kalan modellerde yeni satırlar 2'den başlar).
  for (const [sku, no] of modelKademeleri) {
    const dolduru = (m?.doldur ?? []).filter((d) => d?.sku === sku).map((d) => d.kademe_no)
    const sirali = [...no, ...dolduru.filter((n) => !no.includes(n))].sort((x, y) => x - y)
    if (sirali.some((n, i) => n !== i + 1)) h.push(`${sku}: kademe_no'lar (yeni + doldurulan) 1..n sıralı olmalı (hız i = kademe i)`)
  }
  /* (2b) eğri taşıma: tek canlı eğri hangi hızın eğrisiyse o hızın satırına; kimden satırı yalnız eğrisini bırakır */
  const tasiAnahtar = new Set()
  let egriKimden = 0
  for (const t of m?.egriTasi ?? []) {
    const ad = `${t?.sku}.egriTasi.k${t?.kimden}>k${t?.kime}`
    if (tasiAnahtar.has(t?.sku)) h.push(`${ad}: modelde iki taşıma`)
    tasiAnahtar.add(t?.sku)
    const hedef = (m?.satirlar ?? []).find((s) => s?.sku === t?.sku && s?.kademe_no === t?.kime)
    if (!hedef) h.push(`${ad}: kime satırı yeni satırlarda yok`)
    else if (!Array.isArray(hedef.egri_pq) || !nesneMi(hedef.egri_kaynak)) h.push(`${ad}: kime satırında egri_pq ve egri_kaynak (eski eğri kaynağı) olmalı`)
    if (!(t?.kimden >= 1) || t.kimden === t.kime) h.push(`${ad}: kimden/kime geçersiz`)
    if (!(m?.doldur ?? []).some((d) => d?.sku === t?.sku && d?.kademe_no === t?.kimden)) h.push(`${ad}: kimden satırı doldurulan satırlarda yok (eğri gidince satır etiket ve değer alır)`)
    if (!nesneMi(t?.kaynak) || t?.kaynak?.tur !== 'prototip') h.push(`${ad}: kimden satırının yeni kaynağı {tur:'prototip', ref} olmalı`)
    if (t?.yeni_egri_pq !== undefined) {
      const eh = egriBicimiHatalari(t.yeni_egri_pq)
      if (eh.length) h.push(`${ad}.yeni_egri_pq: ${eh.join('; ')}`)
      egriKimden++
    }
  }
  if (egriKimden !== (bk?.egri_kimden ?? 0)) h.push(`kimden satırına yeni eğri sayısı ${egriKimden}, onaylı ${bk?.egri_kimden ?? 0}`)
  for (const s of m?.satirlar ?? []) if (nesneMi(s?.egri_kaynak) && !(m?.egriTasi ?? []).some((t) => t.sku === s.sku && t.kime === s.kademe_no)) h.push(`${s.sku}.satir.k${s.kademe_no}: egri_kaynak var ama taşıma kaydı yok`)
  if (egriSatir !== (bk?.egri_satir ?? 0)) h.push(`eğrili yeni satır sayısı ${egriSatir}, onaylı ${bk?.egri_satir ?? 0}`)
  if ((m?.egriTasi ?? []).length !== (bk?.egri_tasi ?? 0)) h.push(`eğri taşıma sayısı ${(m?.egriTasi ?? []).length}, onaylı ${bk?.egri_tasi ?? 0}`)
  if ((m?.satirlar ?? []).length !== (bk?.satir ?? 0)) h.push(`yeni satır sayısı ${(m?.satirlar ?? []).length}, onaylı ${bk?.satir ?? 0}`)
  if (modelKademeleri.size !== (bk?.satir_model ?? 0)) h.push(`yeni satırlı model sayısı ${modelKademeleri.size}, onaylı ${bk?.satir_model ?? 0}`)
  for (const [alan, n] of Object.entries(bk?.satir_alanlari ?? {})) if ((satirSayim[alan] ?? 0) !== n) h.push(`yeni satır ${alan}: ${satirSayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  for (const alan of Object.keys(satirSayim)) if (!(alan in (bk?.satir_alanlari ?? {}))) h.push(`yeni satır ${alan}: onaylı sayımda yok`)

  /* (3) var olan satırın boş alanları */
  const doldurAnahtar = new Set()
  const doldurSayim = {}
  for (const d of m?.doldur ?? []) {
    const ad = `${d?.sku}.doldur.k${d?.kademe_no}`
    if (!SKU.test(String(d?.sku))) h.push(`${ad}: sku biçimi`)
    if (!Number.isInteger(d?.kademe_no) || d.kademe_no < 1) h.push(`${ad}: kademe_no geçersiz`)
    if (doldurAnahtar.has(ad)) h.push(`${ad}: iki kez`)
    doldurAnahtar.add(ad)
    if (bos(d?.kaynak) || String(d.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    const alanlar = Object.keys(d?.alanlar ?? {})
    if (!alanlar.length) h.push(`${ad}: doldurulacak alan yok`)
    for (const a of alanlar) {
      const ih = degerIhlali(a, d.alanlar[a])
      if (ih) h.push(`${ad}.${a}: ${ih}`)
      if (gorulen.has(`${d?.sku}.k${d?.kademe_no}.${a}`)) h.push(`${ad}.${a}: hücreler listesinde de var (çift yazım)`)
      doldurSayim[a] = (doldurSayim[a] ?? 0) + 1
    }
  }
  if ((m?.doldur ?? []).length !== (bk?.doldur ?? 0)) h.push(`doldurulacak satır sayısı ${(m?.doldur ?? []).length}, onaylı ${bk?.doldur ?? 0}`)
  for (const [alan, n] of Object.entries(bk?.doldur_alanlari ?? {})) if ((doldurSayim[alan] ?? 0) !== n) h.push(`doldur ${alan}: ${doldurSayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  for (const alan of Object.keys(doldurSayim)) if (!(alan in (bk?.doldur_alanlari ?? {}))) h.push(`doldur ${alan}: onaylı sayımda yok`)
  if (!gorulen.size && !(m?.satirlar ?? []).length && !(m?.doldur ?? []).length) h.push('paket boş')
  return h
}

/** satir: canlı kademe satırı (ya da undefined). */
export function hucreKarari(satir, hucre) {
  if (!satir) return { durum: 'satir-yok', onceki: null }
  const onceki = satir[hucre.alan]
  if (bos(onceki)) return { durum: 'yazilacak', onceki: null }
  if (ayniDeger(onceki, hucre.deger)) return { durum: 'zaten-yeni', onceki }
  return { durum: 'dolu-farkli', onceki }
}

/** Geri alma: yazılan değer yerindeyse hücre boşalır. */
export function hucreGeriAl(satir, hucre) {
  if (!satir || !ayniDeger(satir[hucre.alan], hucre.deger)) return { durum: 'atla' }
  return { durum: 'geri' }
}

const satirDegerleri = (s) => [...SAYISAL, ...ETIKETLER, 'egri_pq'].filter((a) => s[a] !== undefined)

/**
 * Yeni satır kararı (adlı, satırsız model). `canli`: modelin canlı kademe satırları. Aynı kademe_no'da satır YOKSA 'eklenecek'; VARSA ve manifestle birebir aynıysa 'zaten-yeni'
 * (yarım kalmış yazımı yeniden koşmak güvenlidir); başka değerle varsa 'dolu-satir' (yazım DURUR). Modelde bu paketin olmayan başka bir satır varsa 'sinif-degisti': kapsam ölçümü
 * bayatlamıştır, yazım DURUR. `paketSatirlari`: aynı modelin manifestteki satırları.
 */
export function satirKarari(canli, satir, paketSatirlari = []) {
  const ayni = (canli ?? []).find((r) => r.kademe_no === satir.kademe_no)
  if (ayni) {
    const esit = satirDegerleri(satir).every((a) => ayniDeger(ayni[a], satir[a]))
    return esit ? { durum: 'zaten-yeni' } : { durum: 'dolu-satir', onceki: ayni }
  }
  const yabanci = (canli ?? []).filter((r) => !paketSatirlari.some((x) => x.kademe_no === r.kademe_no))
  if (yabanci.length) return { durum: 'sinif-degisti', onceki: yabanci[0] }
  return { durum: 'eklenecek' }
}

/** Geri alma: eklenen satır yerindeyse ve değerleri aynıysa 'geri' (arşive çekilir: fiziksel silme engelli, okuyucu yalnız yayındakini görür); değişmişse atlanır. */
export function satirGeriAl(satir, hedef) {
  if (!satir || satir.durum === 'arsiv') return { durum: 'atla' }
  return satirDegerleri(hedef).every((a) => ayniDeger(satir[a], hedef[a])) ? { durum: 'geri' } : { durum: 'atla' }
}

/**
 * Var olan satırın boş alanlarını doldurma kararı (`d.alanlar`): satır yok → 'satir-yok'; her alan canlıda boş ya da zaten aynı → 'yazilacak' (en az biri boşsa) / 'zaten-yeni'; herhangi
 * bir alan başka değerle doluysa → 'dolu-farkli' (yazım DURUR). Yazılacak alanlar `yazilacak` listesindedir.
 */
export function doldurKarari(satir, d) {
  if (!satir) return { durum: 'satir-yok', yazilacak: [] }
  const yazilacak = []
  for (const [a, v] of Object.entries(d.alanlar)) {
    if (bos(satir[a])) yazilacak.push(a)
    else if (!ayniDeger(satir[a], v)) return { durum: 'dolu-farkli', alan: a, onceki: satir[a], yazilacak: [] }
  }
  return { durum: yazilacak.length ? 'yazilacak' : 'zaten-yeni', yazilacak }
}

/**
 * Eğri taşıma kararı (tek canlı eğri hangi hızın eğrisiyse o hızın satırına). `kimden`: canlı satır; `t`: manifestteki taşıma; `kimeSatiri`: manifestteki yeni satır (egri_pq + egri_kaynak).
 * 'tasinacak': kimden satırında eğri manifestteki eğriyle ve kaynağıyla aynı (yazımdan önce); 'zaten-tasindi': kimden'de eğri yok ve kaynağı yeni kaynak (yarım kalmış yazımı yeniden koşmak güvenli);
 * 'egri-degisti': başka bir durum (eğri sonradan değişmiş, ezilmez: yazım DURUR). Eğrinin eşlik alanları (egri_pw, basinc_turu, kalite) boş olmalıdır: dolu olanı taşımayız.
 */
export function egriTasiKarari(kimden, t, kimeSatiri) {
  if (!kimden) return { durum: 'egri-degisti', neden: 'kimden satırı yok' }
  if (!bos(kimden.egri_pw) || !bos(kimden.basinc_turu) || !bos(kimden.kalite)) return { durum: 'egri-degisti', neden: 'eğrinin eşlik alanları dolu (egri_pw/basinc_turu/kalite)' }
  if (ayniDeger(kimden.kaynak, t.kaynak) && (t.yeni_egri_pq ? ayniDeger(kimden.egri_pq, t.yeni_egri_pq) : bos(kimden.egri_pq))) return { durum: 'zaten-tasindi' }
  if (!ayniDeger(kimden.egri_pq, kimeSatiri.egri_pq)) return { durum: 'egri-degisti', neden: 'canlı eğri manifestteki eğriyle aynı değil' }
  if (!ayniDeger(kimden.kaynak, kimeSatiri.egri_kaynak)) return { durum: 'egri-degisti', neden: 'canlı eğri kaynağı manifestteki eski kaynakla aynı değil' }
  return { durum: 'tasinacak' }
}

/**
 * Geri alma: kime satırında eğri yedekteki (eski) eğriyle aynıysa ve kimden satırı yazdığımız hâlde duruyorsa (eğri boş ya da manifestin yeni_egri_pq'su) eğri ve kaynak eski yerine döner;
 * sonradan değişene dokunulmaz.
 */
export function egriTasiGeriAl(kimden, kime, yedek, t) {
  if (!kimden || !kime) return { durum: 'atla' }
  const kimdenYazdigimiz = (t?.yeni_egri_pq ? ayniDeger(kimden.egri_pq, t.yeni_egri_pq) : bos(kimden.egri_pq)) && ayniDeger(kimden.kaynak, t?.kaynak)
  return kimdenYazdigimiz && ayniDeger(kime.egri_pq, yedek.egri_pq) ? { durum: 'geri' } : { durum: 'atla' }
}

/** Geri alma: yazılan alan yerindeyse boşalır. */
export function doldurGeriAl(satir, d) {
  return Object.keys(d.alanlar).filter((a) => satir && !bos(satir[a]) && ayniDeger(satir[a], d.alanlar[a]))
}

/**
 * Bir dilimin RPC kuru koşu raporu beklenen biçimde mi: toplam, ekle ve güncelle sayıları TAM tutar, silme ve hata yok, değişmeyen satır yok,
 * hedef dışı kolon değişmiyor. `izinli`: yazılabilen kolonlar (model_id ve kademe_no her zaman serbest).
 */
export function dilimDenetle(rapor, { toplam, ekle, guncelle }, izinli) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== toplam) h.push(`satır sayısı ${o.toplam}, beklenen ${toplam}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if ((o.ekle ?? 0) !== ekle) h.push(`${o.ekle ?? 0} satır ekleniyor, beklenen ${ekle}`)
  if ((o.guncelle ?? 0) !== guncelle) h.push(`${o.guncelle ?? 0} satır güncelleniyor, beklenen ${guncelle}`)
  if (o.degismez) h.push(`${o.degismez} satır değişmiyor (plan canlıyla uyuşmuyor)`)
  const serbest = new Set([...izinli, 'model_id', 'kademe_no'])
  for (const s of rapor?.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !serbest.has(k))
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

const IZLENEN = [...SAYISAL, 'ses_lp_dba', 'etiket_tr', 'etiket_en', 'durum', 'egri_pq', 'kaynak']
export const anahtarOf = (r) => `${r.model_id}|${r.kademe_no}`

/**
 * Yazım sonrası denetim: yazımdan ÖNCEKİ her satır duruyor (silinen yok); izlenen kolonlardaki her değişiklik manifestin hedeflediği hücrelerden biri;
 * sayı = önceki + eklenen. `once`/`sonra`: Map(model_id|kademe_no → satır). `hedefHucreler`: Set('model_id|kademe_no|kolon'). `eklenenAnahtarlar`: Set('model_id|kademe_no').
 * `tasinanlar`: [{ kimden: 'model_id|kademe_no', kime: 'model_id|kademe_no' }]: eğri kimden'de önceki değeriyle bulunmuyor, kime'de AYNEN (ezilmeden, kayıpsız) duruyor.
 */
export function sonDenetim(once, sonra, hedefHucreler, eklenenAnahtarlar, tasinanlar = []) {
  const h = []
  for (const [k, e] of once) {
    const y = sonra.get(k)
    if (!y) { h.push(`${k}: satır yok oldu`); continue }
    for (const a of IZLENEN) {
      if (!ayniDeger(e[a], y[a]) && !hedefHucreler.has(`${k}|${a}`)) h.push(`${k}.${a}: hedef dışı değişiklik (${JSON.stringify(e[a] ?? null)} → ${JSON.stringify(y[a] ?? null)})`)
    }
  }
  for (const t of tasinanlar) {
    const e = once.get(t.kimden)?.egri_pq
    if (!ayniDeger(sonra.get(t.kime)?.egri_pq, e)) h.push(`${t.kime}: taşınan eğri ${t.kimden} satırındaki eğriyle aynı değil (eğri kaybı ya da ezilme)`)
    // Kaynak satır taşımadan sonra ya boş ya da kendi yeni eğrisini (yeni_egri_pq) taşır; eski eğrinin kalması hatadır.
    const beklenen = t.yeni_egri_pq ?? null
    const kalan = sonra.get(t.kimden)?.egri_pq
    if (beklenen === null) {
      if (!bos(kalan)) h.push(`${t.kimden}: eğri taşındıktan sonra satırda kaldı`)
    } else if (!ayniDeger(kalan, beklenen)) h.push(`${t.kimden}: eğri taşındıktan sonra satırda beklenen yeni eğriden başka eğri kaldı`)
  }
  for (const k of sonra.keys()) if (!once.has(k) && !eklenenAnahtarlar.has(k)) h.push(`${k}: beklenmeyen yeni satır`)
  for (const k of eklenenAnahtarlar) if (!sonra.has(k)) h.push(`${k}: eklenmesi beklenen satır yok`)
  if (sonra.size !== once.size + eklenenAnahtarlar.size) h.push(`satır sayısı ${sonra.size}, beklenen ${once.size + eklenenAnahtarlar.size}`)
  return h
}

/**
 * Modelleri bölünmeden dilimler: her model TEK dilimde (model başına tek RPC çağrısı; tazeleme kuyruğu o modelin satırlarını birlikte görür), dilim ≤ `ust` satır
 * (RPC sınırı 50). `birimler`: [{ sku, satirlar }]. Bir model `ust`'tan büyükse hata verir (bölmek yerine durur).
 */
export function dilimle(birimler, ust = 50) {
  const dilimler = []
  let akim = []
  let say = 0
  for (const b of birimler) {
    if (b.satirlar.length > ust) throw new Error(`${b.sku}: ${b.satirlar.length} satır tek dilime sığmıyor (en çok ${ust})`)
    if (say + b.satirlar.length > ust) { dilimler.push(akim); akim = []; say = 0 }
    akim.push(b)
    say += b.satirlar.length
  }
  if (akim.length) dilimler.push(akim)
  return dilimler
}
