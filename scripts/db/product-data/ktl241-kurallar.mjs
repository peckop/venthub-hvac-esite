/**
 * KTL-241 / OPS-844 · Nimus/Nimax 15 modelin ürün kodu (sku) düzeltmesi: SAF kurallar (ağ yok, dosya yok).
 * Yazıcı `ktl241-yaz.mjs`, veri `ktl241-manifest.json`. `katalog_yukle` `katalog_model`'i `sku` anahtarıyla eşler ve `id` yazdırmaz;
 * bu yüzden kod değişimi "yeni satır ekle, eskiyi taslağa çek" olarak yapılır (OPS kararı: A yolu). Eski satırın teknik verisine dokunulmaz.
 *
 * Sıra (her adım ayrı RPC çağrısı, durum veritabanından okunur; yarıda kesilirse yeniden koşu kaldığı yerden sürer):
 *   1 ekle        yeni sku'lu 15 satır TASLAK olarak eklenir (eski satırın bütün paket kolonlarıyla)
 *   2 cocuk       kademe ve görsel satırları yeni model_id'ye TASLAK kopyalanır
 *   3 cizim       aile `olcu_cizimi.olcu` içine yeni anahtarlar eklenir (eskiler yerinde kalır)
 *   4 gecis       TEK çağrıda 30 satır: yeni YAYINDA, eski TASLAK (araya çift ya da hiç model giremez)
 *   5 cocuk-yayin yeni kademe ve görseller yayına alınır
 *   6 cizim-temizle aile `olcu_cizimi.olcu` içinden eski anahtarlar kaldırılır
 */
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
/** katalog_tablo_kurali: paket kaynağının yazabildiği kolonlar (id ve zaman damgaları yok). */
export const MODEL_KOLONLARI = ['aile_id', 'sku', 'model_kodu', 'ad_tr', 'ad_en', 'kisa_aciklama_tr', 'kisa_aciklama_en', 'slug_tr', 'slug_en', 'teknik', 'ekstra', 'kontrol', 'hiz_profili', 'hiz_profili_kaynak', 'isi_egrisi', 'isi_egrisi_kaynak', 'kaynak', 'durum']
export const KADEME_KOLONLARI = ['kademe_no', 'etiket_tr', 'etiket_en', 'guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_dba', 'egri_pq', 'egri_pw', 'ses_lw', 'ses_lp', 'basinc_turu', 'kalite', 'ses_lp_mesafe_m', 'ses_lp_olcut', 'kaynak', 'durum']
export const GORSEL_KOLONLARI = ['yol', 'foto_turu', 'sira', 'alt_tr', 'alt_en', 'kaynak', 'durum']
export const AILE_KODLARI = ['avens-nimax', 'avens-nimus']
export const ADET = 15
const SKU = /^AVE-N[SX][0-9]+$/
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** @returns {string[]} ihlaller (boş = geçerli) */
export function manifestIhlalleri(m) {
  const h = []
  if (m?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m?.kiraci} onaylı kiracı değil`)
  const modeller = m?.modeller ?? []
  if (modeller.length !== ADET) h.push(`${modeller.length} model, beklenen ${ADET}`)
  const eskiler = new Set()
  const yeniler = new Set()
  for (const x of modeller) {
    const ad = `${x?.eski_sku}→${x?.yeni_sku}`
    if (!SKU.test(x?.eski_sku ?? '') || !SKU.test(x?.yeni_sku ?? '')) h.push(`${ad}: sku biçimi geçersiz`)
    if (x?.eski_sku === x?.yeni_sku) h.push(`${ad}: eski ve yeni aynı`)
    if (eskiler.has(x?.eski_sku)) h.push(`${ad}: eski sku iki kez`)
    if (yeniler.has(x?.yeni_sku)) h.push(`${ad}: yeni sku iki kez`)
    eskiler.add(x?.eski_sku); yeniler.add(x?.yeni_sku)
    if (bos(x?.ad)) h.push(`${ad}: model adı yok`)
    const onek = /^AVE-(N[SX])/.exec(x?.eski_sku ?? '')?.[1]
    if (onek && (onek !== /^AVE-(N[SX])/.exec(x?.yeni_sku ?? '')?.[1])) h.push(`${ad}: seri öneki (NS/NX) değişiyor`)
    if (onek && !(String(x?.ad).startsWith(onek === 'NS' ? 'NIMUS' : 'NIMAX'))) h.push(`${ad}: ad ile sku öneki uyuşmuyor`)
    for (const b of ['pdf', 'flipbook']) {
      if (!x?.[b]?.sayfa || !x?.[b]?.satir) h.push(`${ad}: ${b} sayfa/satır yok`)
    }
    if (x?.iki_baski_ayni_kod !== true) h.push(`${ad}: iki baskıda kod aynı değil`)
    if (x?.iki_baski_ayrisan_alan?.length) h.push(`${ad}: iki baskıda ayrışan alan var (${x.iki_baski_ayrisan_alan.join(',')})`)
  }
  for (const y of yeniler) if (eskiler.has(y)) h.push(`${y}: yeni sku aynı zamanda eski sku`)
  return h
}

const secili = (satir, kolonlar) => Object.fromEntries(kolonlar.filter((k) => k in satir).map((k) => [k, satir[k]]))

/**
 * Yeni model satırı: eskinin bütün paket kolonları, sku yeni, durum verilen.
 * @param {Record<string, any>} eski
 * @param {string} yeniSku
 * @param {string} durum
 * @returns {Record<string, any>}
 */
export function yeniModelSatiri(eski, yeniSku, durum) {
  return { ...secili(eski, MODEL_KOLONLARI), sku: yeniSku, durum }
}
export function yeniKademeSatiri(eski, yeniModelId, durum) {
  return { model_id: yeniModelId, ...secili(eski, KADEME_KOLONLARI), durum }
}
export function yeniGorselSatiri(eski, yeniModelId, durum) {
  return { model_id: yeniModelId, ...secili(eski, GORSEL_KOLONLARI), durum }
}

/** Yeni satırın eskiyle aynı olduğunu (sku ve durum dışında, paket kolonlarında) doğrular. Boş = aynı. */
export function modelFarklari(eski, yeni) {
  const fark = []
  for (const k of MODEL_KOLONLARI) {
    if (k === 'sku' || k === 'durum') continue
    if (JSON.stringify(eski?.[k] ?? null) !== JSON.stringify(yeni?.[k] ?? null)) fark.push(k)
  }
  return fark
}
const kademeAnahtari = (k) => String(k.kademe_no)
const gorselAnahtari = (g) => g.yol
const kopyaTamMi = (eskiler, yeniler, anahtar, kolonlar) => {
  if (eskiler.length !== yeniler.length) return false
  const y = new Map(yeniler.map((s) => [anahtar(s), s]))
  return eskiler.every((e) => {
    const s = y.get(anahtar(e))
    return s && kolonlar.every((k) => k === 'durum' || JSON.stringify(e[k] ?? null) === JSON.stringify(s[k] ?? null))
  })
}
export const kademeKopyaTam = (e, y) => kopyaTamMi(e, y, kademeAnahtari, KADEME_KOLONLARI)
export const gorselKopyaTam = (e, y) => kopyaTamMi(e, y, gorselAnahtari, GORSEL_KOLONLARI)

/**
 * Model başına aşama kararı (durum veritabanından okunur; yeniden koşu bu karardan sürer).
 * @param {{eski?: any, yeni?: any, eskiKademe?: any[], yeniKademe?: any[], eskiGorsel?: any[], yeniGorsel?: any[]}} d
 * @returns {{asama: string, hata?: string}}
 *   ekle · cocuk · gecis · cocuk-yayin · bitti · hata
 */
export function modelAsamasi({ eski, yeni, eskiKademe = [], yeniKademe = [], eskiGorsel = [], yeniGorsel = [] }) {
  if (!eski) return { asama: 'hata', hata: 'eski satır canlıda yok' }
  if (!yeni) {
    if (eski.durum !== 'yayinda') return { asama: 'hata', hata: `eski satır yayında değil (${eski.durum}); yeni satır da yok` }
    return { asama: 'ekle' }
  }
  const fark = modelFarklari(eski, yeni)
  if (fark.length) return { asama: 'hata', hata: `yeni satır eskiden farklı: ${fark.join(', ')}` }
  const cocukTam = kademeKopyaTam(eskiKademe, yeniKademe) && gorselKopyaTam(eskiGorsel, yeniGorsel)
  if (eski.durum === 'yayinda' && yeni.durum === 'yayinda') return { asama: 'hata', hata: 'iki satır da yayında (çift)' }
  if (eski.durum === 'yayinda') return { asama: cocukTam ? 'gecis' : 'cocuk' }
  // eski yayında değil
  if (yeni.durum !== 'yayinda') return { asama: 'hata', hata: 'iki satır da yayında değil (hiç)' }
  const hepsiYayinda = yeniKademe.every((k) => k.durum === 'yayinda') && yeniGorsel.every((g) => g.durum === 'yayinda')
  if (!cocukTam) return { asama: 'hata', hata: 'yeni yayında ama kademe/görsel kopyası eksik' }
  return { asama: hepsiYayinda ? 'bitti' : 'cocuk-yayin' }
}

/** Aile olcu_cizimi: eski anahtarın değeri yeni anahtara kopyalanır (eski yerinde kalır). Değişen aile satırı döner, yoksa null. */
export function olcuBirlestir(olcuCizimi, harita) {
  const o = olcuCizimi?.olcu
  if (!o || typeof o !== 'object') return null
  let degisti = false
  const yeni = { ...o }
  for (const [eski, y] of harita) {
    if (eski in o && !(y in o)) { yeni[y] = o[eski]; degisti = true }
  }
  return degisti ? { ...olcuCizimi, olcu: yeni } : null
}
/** Aile olcu_cizimi: eski anahtarlar kaldırılır (yeni anahtar yerinde olmalıdır). */
export function olcuTemizle(olcuCizimi, harita) {
  const o = olcuCizimi?.olcu
  if (!o || typeof o !== 'object') return null
  const yeni = { ...o }
  let degisti = false
  for (const [eski, y] of harita) {
    if (eski in o && y in o) { delete yeni[eski]; degisti = true }
  }
  return degisti ? { ...olcuCizimi, olcu: yeni } : null
}
/** Aile olcu_cizimi: geri alma, yeni anahtarlar kaldırılır (eski yerinde olmalıdır). */
export function olcuGeriAl(olcuCizimi, harita) {
  const o = olcuCizimi?.olcu
  if (!o || typeof o !== 'object') return null
  const yeni = { ...o }
  let degisti = false
  for (const [eski, y] of harita) {
    if (y in o && eski in o) { delete yeni[y]; degisti = true }
  }
  return degisti ? { ...olcuCizimi, olcu: yeni } : null
}

/** Kuru koşu / yazım RPC yanıtı denetimi. */
export function rpcDenetle(rapor, adet, { ekleBeklenen = 0 } = {}) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  if ((o.ekle ?? 0) !== ekleBeklenen) h.push(`${o.ekle ?? 0} satır ekleniyor, beklenen ${ekleBeklenen}`)
  return h
}
