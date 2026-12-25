/**
 * KTL-313 · Genel veri paketi yazıcısına KATEGORİ SSS KÜMESİ desteği: SAF kurallar (ağ yok, dosya yok). Yazıcı `veri-paketi-yaz.mjs`.
 *
 * `katalog_kategori_sss` satırının doğal anahtarı yoktur ve `katalog_yukle` bu tabloyu kategori başına SİL-YAZ yükler: partideki her kategorinin
 * canlıdaki BÜTÜN satırları silinir, parti satırları eklenir (sıra, soru, cevap güncellemesi, soru kaldırma hep aynı yolla yapılır). Bu yüzden paket
 * kategori başına TAM kümeyi taşır:
 *   sss_kumeler: [{ kod, beklenen_eski: [satır…], yeni: [satır…], alinti }]  (satır = sira, soru_tr, soru_en, cevap_tr, cevap_en, durum, kaynak)
 * Kurallar: canlı küme `beklenen_eski` ile BİREBİR aynı değilse o kategoride (ve pakette) hiçbir şey yazılmaz; yazımdan önce kümenin tam yedeği alınır;
 * geri alma yedekteki eski kümeyi yazar ve yalnız canlı küme yazılan kümeyle aynıysa; kategorinin eski kümesi boşsa geri alma yeni satırları `arsiv` yapar
 * (fiziksel silme yok). Bir kategorinin satırları RPC dilimleri arasında BÖLÜNMEZ (bölünürse ikinci dilim birincinin satırlarını siler).
 * Kardeş (eski, paket başına) yazıcılar: `sss-yaz.mjs`/`sss2-yaz.mjs` (yalnız "mevcut + sona ekle"); bu modül sıra değişimi, metin güncellemesi ve soru kaldırmayı da kapsar.
 */
// Bu modül HİÇBİR ŞEY içe aktarmaz: onay kapısı (`_ops-onay.mjs`) `veri-paketi-kurallar.mjs` üzerinden buna bağlıdır; kapının bağımlılık zinciri büyümesin.
// Sağlık beyanı taraması (`yasakMi`) yazıcıda (`veri-paketi-yaz.mjs`, `sssIcerikIhlalleri`) yapılır.

export const SSS_TABLO = 'katalog_kategori_sss'
export const SSS_KOLONLARI = ['sira', 'soru_tr', 'soru_en', 'cevap_tr', 'cevap_en', 'durum', 'kaynak']
/** Bir kategorinin kümesi bu kadar satırı geçemez (RPC dilimi 50; kategori dilimler arasında bölünmez). */
export const SSS_KUME_TAVANI = 50
const METIN = ['soru_tr', 'soru_en', 'cevap_tr', 'cevap_en']
const DURUMLAR = ['taslak', 'yayinda', 'arsiv']

const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** Yeni kümelerdeki metinlerin tarayıcıya verilecek listesi (sağlık beyanı taraması yazıcıda): [{ yer, metin }] */
export const sssYeniMetinleri = (p) => (p?.sss_kumeler ?? []).flatMap((k) => (k?.yeni ?? []).flatMap((s, i) => METIN.map((a) => ({ yer: `${k.kod}.yeni[${i}].${a}`, metin: s?.[a] }))))

/** Satırı kolon listesine indirger; eksik/undefined → null (canlı null ile eşit sayılır). */
export const sssNorm = (s) => SSS_KOLONLARI.reduce((o, k) => ({ ...o, [k]: s?.[k] ?? null }), {})
const anahtar = (s) => JSON.stringify(SSS_KOLONLARI.map((k) => sssNorm(s)[k]))
const sirali = (liste) => (liste ?? []).map(anahtar).sort()
/** İki küme (satır listesi) sıradan bağımsız, satır satır birebir aynı mı? */
export const sssKumeEsit = (a, b) => {
  const x = sirali(a)
  const y = sirali(b)
  return x.length === y.length && x.every((v, i) => v === y[i])
}

function kumeSatirlari(ad, liste, tur, h) {
  if (!Array.isArray(liste)) { h.push(`${ad}.${tur}: dizi olmalı`); return }
  if (liste.length > SSS_KUME_TAVANI) h.push(`${ad}.${tur}: ${liste.length} satır, en çok ${SSS_KUME_TAVANI}`)
  const siralar = new Set()
  for (const [i, s] of liste.entries()) {
    const at = `${ad}.${tur}[${i}]`
    if (!s || typeof s !== 'object' || Array.isArray(s)) { h.push(`${at}: nesne olmalı`); continue }
    const fazla = Object.keys(s).filter((k) => !SSS_KOLONLARI.includes(k))
    if (fazla.length) h.push(`${at}: yazılamaz kolon: ${fazla.join(', ')}`)
    if (!Number.isInteger(s.sira) || s.sira < 0) h.push(`${at}: sira tamsayı >= 0 olmalı`)
    else if (siralar.has(s.sira)) h.push(`${at}: sira ${s.sira} iki kez`)
    else siralar.add(s.sira)
    if (!DURUMLAR.includes(s.durum)) h.push(`${at}: durum ${DURUMLAR.join('/')} olmalı`)
    if (tur === 'yeni') {
      for (const a of METIN) {
        if (bos(s[a])) h.push(`${at}: ${a} boş (yayında iki dil de dolu olmalı)`)
        else if (s[a].trim() !== s[a]) h.push(`${at}: ${a} kırpılmış olmalı (baş/son boşluk)`)
      }
      if (s.durum !== 'yayinda') h.push(`${at}: yeni satır durumu yayinda olmalı`)
      if (bos(s.kaynak) || String(s.kaynak).length < 10) h.push(`${at}: kaynak (belge, sayfa ya da prototip dosyası) yazılmamış`)
    }
  }
}

/** @returns {string[]} sss_kumeler ihlalleri (alan yoksa boş) */
export function sssIhlalleri(p) {
  const h = []
  if (p?.sss_kumeler === undefined) return h
  const liste = p.sss_kumeler
  if (!Array.isArray(liste) || !liste.length) return ['sss_kumeler boş olmayan dizi olmalı']
  if (!Number.isInteger(p.sss_kume_tavani) || p.sss_kume_tavani !== liste.length) h.push(`sss_kume_tavani ${p.sss_kume_tavani}, sss_kumeler ${liste.length} (tavan paketin bildirdiği kategori sayısıdır)`)
  const gorulen = new Set()
  for (const [i, k] of liste.entries()) {
    const ad = `sss_kumeler[${i}] ${k?.kod}`
    if (typeof k?.kod !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(k.kod)) { h.push(`${ad}: kategori kodu geçersiz`); continue }
    if (gorulen.has(k.kod)) h.push(`${ad}: kategori iki kez`)
    gorulen.add(k.kod)
    kumeSatirlari(ad, k.beklenen_eski, 'beklenen_eski', h)
    kumeSatirlari(ad, k.yeni, 'yeni', h)
    if (Array.isArray(k.yeni) && !k.yeni.length) h.push(`${ad}.yeni: boş küme yazılamaz (kategoride en az bir soru kalmalı)`)
    if (Array.isArray(k.yeni) && Array.isArray(k.beklenen_eski) && sssKumeEsit(k.yeni, k.beklenen_eski)) h.push(`${ad}: yeni küme beklenen eski kümeyle aynı (değişiklik yok)`)
    if (bos(k.alinti)) h.push(`${ad}: alıntı (kaynaktaki ham soru-cevap ya da dosya/satır) yok`)
  }
  return h
}

/**
 * Plan kararı. `canli` = canlıdaki kümenin satırları (kategori yoksa null).
 * @returns {{durum: 'kategori-yok'|'zaten-yeni'|'yazilacak'|'sss-eski-farkli', ayrinti?: string}}
 */
export function sssKarari(canli, k) {
  if (canli === null || canli === undefined) return { durum: 'kategori-yok' }
  if (sssKumeEsit(canli, k.yeni)) return { durum: 'zaten-yeni' }
  if (sssKumeEsit(canli, k.beklenen_eski)) return { durum: 'yazilacak' }
  return { durum: 'sss-eski-farkli', ayrinti: `canlı ${canli.length} satır, beklenen eski ${k.beklenen_eski.length} satır (içerik farklı)` }
}

/** RPC satırları: kategorinin yeni kümesi (sil-yaz). */
export const sssRpcSatirlari = (k, kategoriId) => k.yeni.map((s) => ({ kategori_id: kategoriId, ...sssNorm(s) }))

/**
 * Geri alma satırları: eski küme doluysa eski satırlar aynen döner; eski küme boşsa (satır SİLİNEMEZ) yeni satırlar `arsiv` olur.
 * Satırlar yedekten değil PAKETTEN kurulur.
 */
export const sssGeriAlSatirlari = (k, kategoriId) => (k.beklenen_eski.length
  ? k.beklenen_eski.map((s) => ({ kategori_id: kategoriId, ...sssNorm(s) }))
  : k.yeni.map((s) => ({ kategori_id: kategoriId, ...sssNorm({ ...s, durum: 'arsiv' }) })))

/** Geri alma yalnız canlı küme yazılan kümeyle birebir aynıysa (araya başkası yazmamışsa). */
export const sssGeriAlKarari = (canli, k) => (canli && sssKumeEsit(canli, k.yeni) ? { durum: 'geri' } : { durum: 'atla' })

/** Satırları kategori başına gruplar; bir kategori hiçbir dilimde bölünmez. Tavandan büyük kategori hata. */
export function sssParcala(satirlar, tavan = SSS_KUME_TAVANI) {
  const gruplar = new Map()
  for (const s of satirlar) (gruplar.get(s.kategori_id) ?? gruplar.set(s.kategori_id, []).get(s.kategori_id)).push(s)
  const parcalar = []
  let simdiki = []
  for (const [id, g] of gruplar) {
    if (g.length > tavan) throw new Error(`kategori ${id}: ${g.length} satır, dilim tavanı ${tavan} (kategori bölünmez)`)
    if (simdiki.length + g.length > tavan) { parcalar.push(simdiki); simdiki = [] }
    simdiki.push(...g)
  }
  if (simdiki.length) parcalar.push(simdiki)
  return parcalar
}

/**
 * Kuru koşu / yazım raporu denetimi (sil-yaz): hata yok, toplam = gönderilen, eklenen = yeni satır sayısı, silinen = canlıda o kategorilerde bulunan satır sayısı,
 * güncelleme/atlanan 0, silinecek kategori listesi (kategori → mevcut satır) beklenenle aynı.
 * @param {{ok?: boolean, ozet?: Record<string, number>, silinecek_kategoriler?: {kategori_id: string, mevcut: number}[]}} rapor
 * @param {{toplam: number, sil: number, silinecek: Map<string, number>}} beklenen  silinecek: kategori_id → canlıdaki satır sayısı (satırı olmayan kategori yazılmaz)
 * @returns {string[]} ihlaller
 */
export function sssRpcDenetle(rapor, beklenen) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  if (o.toplam !== beklenen.toplam) h.push(`satır sayısı ${o.toplam}, beklenen ${beklenen.toplam}`)
  if ((o.ekle ?? 0) !== beklenen.toplam) h.push(`${o.ekle ?? 0} satır ekleniyor, beklenen ${beklenen.toplam} (sil-yaz: her parti satırı yeni satırdır)`)
  if ((o.sil ?? 0) !== beklenen.sil) h.push(`${o.sil ?? 0} satır siliniyor, beklenen eski küme ${beklenen.sil}`)
  if (o.guncelle) h.push(`${o.guncelle} satır güncelleniyor (sil-yaz'da güncelleme beklenmez)`)
  if (o.atlandi) h.push(`${o.atlandi} satır atlanıyor`)
  const bildirilen = new Map((rapor?.silinecek_kategoriler ?? []).map((x) => [x.kategori_id, x.mevcut]))
  for (const [id, n] of beklenen.silinecek) if (bildirilen.get(id) !== n) h.push(`kategori ${id}: silinecek ${bildirilen.get(id) ?? 0}, beklenen ${n}`)
  for (const id of bildirilen.keys()) if (!beklenen.silinecek.has(id)) h.push(`kategori ${id}: pakette olmayan kategori siliniyor`)
  return h
}

/**
 * Yedek paketle bağlanır: yedekteki her kategori pakette olmalı (bilinmeyen/yinelenen kod yasak) ve yedeğin eski/yeni kümesi paketteki
 * beklenen_eski/yeni ile aynı olmalı. Geri alma satırları yedekten değil PAKETTEN kurulur; yedek yalnız hangi kategorilerin yazıldığını seçer.
 */
export function sssYedekIhlalleri(yedek, p) {
  const h = []
  const goruldu = new Set()
  for (const y of yedek?.sss ?? []) {
    const k = (p.sss_kumeler ?? []).find((x) => x.kod === y.kod)
    if (!k) { h.push(`yedekteki kategori ${y.kod} pakette yok`); continue }
    if (goruldu.has(y.kod)) h.push(`yedekte ${y.kod} iki kez`)
    goruldu.add(y.kod)
    if (!sssKumeEsit(y.eski, k.beklenen_eski)) h.push(`${y.kod}: yedeğin eski kümesi paketin beklenen_eski kümesiyle aynı değil`)
    if (!sssKumeEsit(y.yeni, k.yeni)) h.push(`${y.kod}: yedeğin yeni kümesi paketle aynı değil`)
  }
  return h
}
