/**
 * KTL-296 (onay 899) · Kademe tablosu paketi (TEK paket): SAF kurallar (ağ ve dosya yok; testli). Üç iş, hepsi yalnız EKLEME ya da BOŞ hücre doldurma:
 *   (1) hücreler: `katalog_model_kademe` satırı var olan ve prototip kademe sayısıyla eşleşen modellerde yalnız BOŞ guc_w, akim_a, devir_dk, debi_m3h, basinc_pa;
 *   (2) satirlar: kademe satırı HİÇ olmayan ya da yalnız eğri satırı (kademe_no 1) olan modellere yeni ölçü satırları; kademe_no 1 eğri için AYRILIR (KTL-217 kalıbı), ölçü satırları 2'den başlar;
 *   (3) egri_etiketleri: yalnız eğri satırının BOŞ etiketi "Fan eğrisi / Fan curve" olur (ölçü satırlarının "1. hız"ıyla çakışmasın).
 * Kaynak: Design İçerik veri dosyası `veri/icerik/<seri>.json` `D[kod]` dizileri (W, A, n, q, p; dizin sırası = kademe sırası). Eğriden değer türetilmez.
 * YAZILMAYAN: ses_lp_dba (ölçüm mesafesi yok: KTL-227 kuralı "mesafesiz ses yazılmaz"), dolu hücre (ezilmez), satırı olmayan model, satır sayısı farklı model.
 * Hücre kararı: canlı BOŞ → 'yazilacak'; canlı = hedef → 'zaten-yeni'; canlı başka bir değerle dolu → 'dolu-farkli' (HİÇBİRİ yazılmaz, yazım durur).
 * Geri alma: yazılan değer yerindeyse hücre tekrar boşalır (önceden boştu); sonradan değişene dokunulmaz.
 */
import { degerEsit, rpcDenetle } from './ktl238-kurallar.mjs'

export { degerEsit, rpcDenetle }
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
export const TABLO = 'katalog_model_kademe'
export const EGRI_ETIKET = { tr: 'Fan eğrisi', en: 'Fan curve' }
/** Ölçü satırı etiketi: sıra numarası prototip dizisindeki konumdur (1'den); kademe_no ise sıra + 1 (kademe_no 1 eğri satırına ayrılır). */
export const hizEtiketi = (sira) => ({ tr: `${sira}. hız`, en: `Speed ${sira}` })
export const ILK_OLCU_KADEME_NO = 2
/** Yazılabilen kolonlar ve sınırları (sayı, kademe değeri). */
export const ALANLAR = {
  guc_w: { min: 1, max: 500000 },
  akim_a: { min: 0.001, max: 2000 },
  devir_dk: { min: 100, max: 20000 },
  debi_m3h: { min: 1, max: 500000 },
  basinc_pa: { min: 0, max: 20000 },
}
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

export function degerIhlali(alan, deger) {
  const k = ALANLAR[alan]
  if (!k) return 'bu pakette yazılabilen kolon değil'
  if (typeof deger !== 'number' || !Number.isFinite(deger)) return `sayı olmalı (${JSON.stringify(deger)})`
  return deger < k.min || deger > k.max ? `${deger} izinli aralık [${k.min}, ${k.max}] dışında` : null
}

/** Beklenen sayımlar manifestle birlikte sabitlenir: `m.beklenen = { alanlar: {kolon: adet}, model: n }`. */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  if (!m?.beklenen?.alanlar || !Number.isInteger(m?.beklenen?.model)) h.push('manifestte beklenen sayım yok')
  const gorulen = new Set()
  const sayim = {}
  const modeller = new Set()
  for (const s of m?.hucreler ?? []) {
    const ad = `${s?.sku}.k${s?.kademe_no}.${s?.alan}`
    const ih = degerIhlali(s?.alan, s?.deger)
    if (ih) h.push(`${ad}: ${ih}`)
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(String(s?.sku))) h.push(`${ad}: sku biçimi`)
    if (!Number.isInteger(s?.kademe_no) || s.kademe_no < 1) h.push(`${ad}: kademe_no geçersiz`)
    if (bos(s?.kaynak) || String(s.kaynak).length < 10) h.push(`${ad}: kaynak yazılmamış`)
    if (bos(s?.alinti)) h.push(`${ad}: alıntı (prototip ham değeri) yok`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    sayim[s?.alan] = (sayim[s?.alan] ?? 0) + 1
    modeller.add(s?.sku)
  }
  for (const [alan, n] of Object.entries(m?.beklenen?.alanlar ?? {})) if ((sayim[alan] ?? 0) !== n) h.push(`${alan}: ${sayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  for (const alan of Object.keys(sayim)) if (!(alan in (m?.beklenen?.alanlar ?? {}))) h.push(`${alan}: onaylı sayımda yok`)
  if (modeller.size !== m?.beklenen?.model) h.push(`model sayısı ${modeller.size}, onaylı ${m?.beklenen?.model}`)
  /* (2) yeni ölçü satırları */
  const satirAnahtar = new Set()
  const satirModel = new Set()
  const satirSayim = {}
  for (const s of m?.satirlar ?? []) {
    const ad = `${s?.sku}.satir.k${s?.kademe_no}`
    if (!/^[A-Z]{3}-[A-Za-z0-9-]+$/.test(String(s?.sku))) h.push(`${ad}: sku biçimi`)
    if (!Number.isInteger(s?.kademe_no) || s.kademe_no < ILK_OLCU_KADEME_NO) h.push(`${ad}: kademe_no ${ILK_OLCU_KADEME_NO}'den küçük (1 eğri satırına ayrılır)`)
    if (satirAnahtar.has(ad)) h.push(`${ad}: iki kez`)
    satirAnahtar.add(ad)
    satirModel.add(s?.sku)
    const beklenenEtiket = Number.isInteger(s?.kademe_no) ? hizEtiketi(s.kademe_no - 1) : null
    if (!beklenenEtiket || s?.etiket_tr !== beklenenEtiket.tr || s?.etiket_en !== beklenenEtiket.en) h.push(`${ad}: etiket sıra numarasıyla uyuşmuyor`)
    if (s?.kaynak?.tur !== 'prototip' || bos(s?.kaynak?.ref) || String(s.kaynak.ref).length < 10) h.push(`${ad}: kaynak {tur:'prototip', ref} yazılmamış`)
    let dolu = 0
    for (const a of Object.keys(s ?? {})) {
      if (['sku', 'kademe_no', 'etiket_tr', 'etiket_en', 'kaynak'].includes(a)) continue
      const ih = degerIhlali(a, s[a])
      if (ih) h.push(`${ad}.${a}: ${ih}`)
      else dolu++
      satirSayim[a] = (satirSayim[a] ?? 0) + 1
    }
    if (!dolu) h.push(`${ad}: hiç ölçü değeri yok (boş satır yazılmaz)`)
  }
  const bk = m?.beklenen ?? {}
  if ((m?.satirlar ?? []).length !== (bk.satir ?? 0)) h.push(`yeni satır sayısı ${(m?.satirlar ?? []).length}, onaylı ${bk.satir ?? 0}`)
  if (satirModel.size !== (bk.satir_model ?? 0)) h.push(`yeni satırlı model sayısı ${satirModel.size}, onaylı ${bk.satir_model ?? 0}`)
  for (const [alan, n] of Object.entries(bk.satir_alanlari ?? {})) if ((satirSayim[alan] ?? 0) !== n) h.push(`yeni satır ${alan}: ${satirSayim[alan] ?? 0} değer, onaylı sayım ${n}`)
  for (const alan of Object.keys(satirSayim)) if (!(alan in (bk.satir_alanlari ?? {}))) h.push(`yeni satır ${alan}: onaylı sayımda yok`)
  /* (3) eğri satırı etiketi */
  const etiketSku = new Set()
  for (const e of m?.egri_etiketleri ?? []) {
    const ad = `${e?.sku}.egri-etiket`
    if (e?.kademe_no !== 1) h.push(`${ad}: kademe_no 1 olmalı`)
    if (e?.etiket_tr !== EGRI_ETIKET.tr || e?.etiket_en !== EGRI_ETIKET.en) h.push(`${ad}: etiket "${EGRI_ETIKET.tr}" / "${EGRI_ETIKET.en}" olmalı`)
    if (etiketSku.has(e?.sku)) h.push(`${ad}: iki kez`)
    etiketSku.add(e?.sku)
    if (!satirModel.has(e?.sku)) h.push(`${ad}: ölçü satırı eklenmeyen modelin eğri etiketi yazılmaz`)
  }
  if ((m?.egri_etiketleri ?? []).length !== (bk.egri_etiket ?? 0)) h.push(`eğri etiketi sayısı ${(m?.egri_etiketleri ?? []).length}, onaylı ${bk.egri_etiket ?? 0}`)
  if (!gorulen.size && !(m?.satirlar ?? []).length) h.push('paket boş')
  return h
}

/** satir: canlı kademe satırı (ya da undefined). */
export function hucreKarari(satir, hucre) {
  if (!satir) return { durum: 'satir-yok', onceki: null }
  const onceki = satir[hucre.alan]
  if (bos(onceki)) return { durum: 'yazilacak', onceki: null }
  if (degerEsit(onceki, hucre.deger)) return { durum: 'zaten-yeni', onceki }
  return { durum: 'dolu-farkli', onceki }
}

/** Geri alma: yazılan değer yerindeyse hücre boşalır. */
export function hucreGeriAl(satir, hucre) {
  if (!satir || !degerEsit(satir[hucre.alan], hucre.deger)) return { durum: 'atla' }
  return { durum: 'geri' }
}

const SAYISAL = Object.keys(ALANLAR)
const satirDegerleri = (s) => SAYISAL.filter((a) => s[a] !== undefined)

/**
 * Yeni ölçü satırı kararı. `canli`: modelin canlı kademe satırları. Aynı kademe_no'da satır YOKSA 'eklenecek'; VARSA ve manifestle birebir aynıysa 'zaten-yeni'
 * (yarım kalmış yazımı yeniden koşmak güvenlidir); başka değerle varsa 'dolu-satir' (yazım DURUR). Modelde kademe_no 1 dışında bu paketin olmayan bir satır varsa
 * 'sinif-degisti': kapsam ölçümü bayatlamıştır, yazım DURUR. `paketSatirlari`: aynı modelin manifestteki satırları.
 */
export function satirKarari(canli, satir, paketSatirlari = []) {
  const ayni = (canli ?? []).find((r) => r.kademe_no === satir.kademe_no)
  if (ayni) {
    const esit = satirDegerleri(satir).every((a) => degerEsit(ayni[a], satir[a])) && ayni.etiket_tr === satir.etiket_tr && ayni.etiket_en === satir.etiket_en
    return esit ? { durum: 'zaten-yeni' } : { durum: 'dolu-satir', onceki: ayni }
  }
  const yabanci = (canli ?? []).filter((r) => r.kademe_no !== 1 && !paketSatirlari.some((x) => x.kademe_no === r.kademe_no))
  if (yabanci.length) return { durum: 'sinif-degisti', onceki: yabanci[0] }
  return { durum: 'eklenecek' }
}

/** Eğri satırı etiketi kararı: satır yok → 'satir-yok'; satırda ölçü değeri varsa → 'sinif-degisti'; iki etiket de boş → 'yazilacak'; aynı → 'zaten-yeni'; başka dolu → 'dolu-farkli'. */
export function egriEtiketKarari(satir, e) {
  if (!satir) return { durum: 'satir-yok' }
  if (SAYISAL.some((a) => !bos(satir[a])) || !bos(satir.ses_lp_dba)) return { durum: 'sinif-degisti' }
  if (satir.etiket_tr === e.etiket_tr && satir.etiket_en === e.etiket_en) return { durum: 'zaten-yeni' }
  if (bos(satir.etiket_tr) && bos(satir.etiket_en)) return { durum: 'yazilacak' }
  return { durum: 'dolu-farkli', onceki: { etiket_tr: satir.etiket_tr, etiket_en: satir.etiket_en } }
}

/** Geri alma: eklenen satır yerindeyse ve değerleri aynıysa 'geri' (arşive çekilir: fiziksel silme engelli, okuyucu yalnız yayındakini görür); değişmişse atlanır. */
export function satirGeriAl(satir, hedef) {
  if (!satir || satir.durum === 'arsiv') return { durum: 'atla' }
  const esit = satirDegerleri(hedef).every((a) => degerEsit(satir[a], hedef[a])) && satir.etiket_tr === hedef.etiket_tr && satir.etiket_en === hedef.etiket_en
  return esit ? { durum: 'geri' } : { durum: 'atla' }
}

/** Geri alma: eğri satırı etiketi yazılan değerdeyse boşalır. */
export function egriEtiketGeriAl(satir, e) {
  return satir && satir.etiket_tr === e.etiket_tr && satir.etiket_en === e.etiket_en ? { durum: 'geri' } : { durum: 'atla' }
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

/** İki boş (null/undefined) eşittir; biri boşsa eşit değildir; ikisi doluysa sayısal/metin eşitliği. */
const ayniDeger = (x, y) => (bos(x) && bos(y)) || (!bos(x) && !bos(y) && degerEsit(x, y))
const IZLENEN = [...SAYISAL, 'ses_lp_dba', 'etiket_tr', 'etiket_en', 'durum']
export const anahtarOf = (r) => `${r.model_id}|${r.kademe_no}`

/**
 * Yazım sonrası denetim: yazımdan ÖNCEKİ her satır duruyor (silinen yok); izlenen kolonlardaki her değişiklik manifestin hedeflediği hücrelerden biri;
 * sayı = önceki + eklenen. `once`/`sonra`: Map(model_id|kademe_no → satır). `hedefHucreler`: Set('model_id|kademe_no|kolon'). `eklenenAnahtarlar`: Set('model_id|kademe_no').
 */
export function sonDenetim(once, sonra, hedefHucreler, eklenenAnahtarlar) {
  const h = []
  for (const [k, e] of once) {
    const y = sonra.get(k)
    if (!y) { h.push(`${k}: satır yok oldu`); continue }
    for (const a of IZLENEN) {
      if (!ayniDeger(e[a], y[a]) && !hedefHucreler.has(`${k}|${a}`)) h.push(`${k}.${a}: hedef dışı değişiklik (${JSON.stringify(e[a] ?? null)} → ${JSON.stringify(y[a] ?? null)})`)
    }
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
