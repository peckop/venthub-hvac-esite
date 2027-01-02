/**
 * KTL-325 · ÖLÇÜ HARFİ BÖLÜMÜ + KALICI PROTOTİP KOPYASI ÇÖZÜCÜSÜ (üçlü kontrol aracının saf çekirdeği; dosya/ağ yok, çağıran okur).
 * Cetvel: docs/standards/catalog-ingestion-standard.md §6.9 (kaynak özeti) ve pim-hatti-standard.md (üçlü kontrol).
 *
 * 1) Ölçü harfi bölümü: prototip `icerik/olcu-cizimi-dizin.json` `seri[kod].olcu.deger[sku][harf]` ↔ canlı `katalog_aile.olcu_cizimi.olcu[sku][harf]`.
 *    Sınıflar: AYNI (iki değer sayı ya da metin olarak eşit) · ISTISNA (kayıtlı kabul: (seri, sku, harf, prototip, site) beşlisinde TAM eşleşme; değer
 *    değişirse yeniden kırmızı) · SITE_BOS (sitede yok, prototipte dolu, istisna değil) · FARKLI (iki taraf dolu ve farklı, istisna değil).
 *    İstisna kaydı kaynak sayfasını ve hükmünü taşır: S (site = PDF; düzeltilecek prototip, Design listesi) · S* (PDF'in iki baskısı çelişiyor) ·
 *    T (üretici teyidi gerekir; site bilerek böyle) · X (site boş, prototip yanlış, PDF'te değer var) · Y (üretici belgesinde bu modelin ölçüsü yok; prototip
 *    değeri başka bir modelin satırından alınmış, site boş kalır) · "—" (PDF'te model başına değer yok).
 *    CANLIDA_YOK (ayrı sınıf, hata değil): model canlı katalog_model'de hiç yok, vitrinde görünmez; `canliSku` verilirse sitede boş hücreler SITE_BOS yerine buraya düşer.
 * 2) Kalıcı kopya: karşılaştırma kaynağı HER ZAMAN `venthub-pdf-ingestor/icerik-kaynak/prototip` (KAYNAK.json sürümüyle); C:/tmp dışa aktarımları kaynak DEĞİLDİR
 *    (OPS kuralı, 25 Aralık). KAYNAK.json yoksa ya da dosya özeti tutmuyorsa durulur; Design sürümüyle tutmayan dosyalar UYARI olarak basılır.
 */
import { join } from 'node:path'

export const OLCU_HUKUMLERI = ['S', 'S*', 'T', 'X', 'Y', '—']

const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const sayi = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && /^-?\d+(?:[.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(',', '.')) : NaN)

/** Sayı ya da metin eşitliği; "156.5" ile 156.5 ve "156,5" eşittir, "156.5 N" ile 156.5 eşit DEĞİLDİR. */
export function olcuEsit(a, b) {
  if (bos(a) || bos(b)) return false
  const na = sayi(a)
  const nb = sayi(b)
  if (Number.isFinite(na) && Number.isFinite(nb)) return na === nb
  return String(a).trim() === String(b).trim()
}

/** Prototip ölçü dizininden düz hücre listesi: [{ seri, sku, harf, prototip }] */
export function olcuHucreleri(dizin) {
  const cikti = []
  for (const [seri, kayit] of Object.entries(dizin?.seri ?? {})) {
    const deger = kayit?.olcu?.deger
    if (!deger || typeof deger !== 'object') continue
    for (const [sku, harfler] of Object.entries(deger)) {
      if (!harfler || typeof harfler !== 'object') continue
      for (const [harf, prototip] of Object.entries(harfler)) cikti.push({ seri, sku, harf, prototip })
    }
  }
  return cikti
}

/** Canlı katalog_aile satırlarından Map<kod, olcu_cizimi.olcu> */
export function canliOlcuHaritasi(aileler) {
  const harita = new Map()
  for (const a of aileler ?? []) if (a?.kod && a.olcu_cizimi?.olcu) harita.set(a.kod, a.olcu_cizimi.olcu)
  return harita
}

/** Dizin SKU'sunda önek eksik olabilir (KTL-181: VRT-/AVE-/SEA-); tam anahtar yoksa önekli adayları dener. */
const SKU_ONEKLERI = ['VRT-', 'AVE-', 'SEA-']
export function siteOlcuDegeri(olcu, sku, harf) {
  if (!olcu) return undefined
  if (olcu[sku]) return olcu[sku][harf]
  for (const o of SKU_ONEKLERI) if (olcu[o + sku]) return olcu[o + sku][harf]
  return undefined
}

const skuCekirdek = (sku) => String(sku).replace(/^(VRT|AVE|SEA)-/, '')
const istisnaAnahtar = (k) => [k.seri, skuCekirdek(k.sku), k.harf].join('|')

/**
 * @param {Array<{seri:string,sku:string,harf:string,prototip:unknown}>} hucreler
 * @param {Map<string, Record<string, Record<string, unknown>>>} canli seri kodu → olcu
 * @param {Array<{seri:string,sku:string,harf:string,prototip:unknown,site:unknown,pdf:unknown,sayfa:string,hukum:string}>} istisna
 * @param {Set<string>|null} [canliSku] canlı katalog_model SKU'ları (önek farkından bağımsız karşılaştırılır); null ise CANLIDA_YOK sınıfı kapalıdır
 */
export function olcuSiniflaTum(hucreler, canli, istisna, canliSku = null) {
  const harita = new Map((istisna ?? []).map((k) => [istisnaAnahtar(k), k]))
  const sayim = { AYNI: 0, ISTISNA: 0, SITE_BOS: 0, FARKLI: 0, CANLIDA_YOK: 0 }
  const canliCekirdek = canliSku ? new Set([...canliSku].map(skuCekirdek)) : null
  const satirlar = hucreler.map((h) => {
    const site = siteOlcuDegeri(canli.get(h.seri), h.sku, h.harf)
    const kayit = harita.get(istisnaAnahtar(h))
    let sinif
    if (olcuEsit(h.prototip, site)) sinif = 'AYNI'
    else if (kayit && (bos(kayit.site) ? bos(site) : olcuEsit(kayit.site, site)) && String(kayit.prototip).trim() === String(h.prototip).trim()) sinif = 'ISTISNA'
    else if (bos(site) && canliCekirdek && !canliCekirdek.has(skuCekirdek(h.sku))) sinif = 'CANLIDA_YOK'
    else if (bos(site)) sinif = 'SITE_BOS'
    else sinif = 'FARKLI'
    sayim[sinif]++
    return { ...h, site: bos(site) ? null : site, sinif, hukum: sinif === 'ISTISNA' ? kayit.hukum : undefined, sayfa: sinif === 'ISTISNA' ? kayit.sayfa : undefined }
  })
  return { satirlar, sayim }
}

/** İstisna kayıtlarının biçim ihlalleri (boş = geçerli). */
export function olcuIstisnaIhlalleri(liste) {
  const h = []
  const gorulen = new Set()
  for (const [i, k] of (liste ?? []).entries()) {
    const ad = `istisna[${i}] ${k?.seri}/${k?.sku}.${k?.harf}`
    for (const alan of ['seri', 'sku', 'harf', 'sayfa', 'hukum']) if (bos(k?.[alan])) h.push(`${ad}: ${alan} boş`)
    if (!OLCU_HUKUMLERI.includes(k?.hukum)) h.push(`${ad}: hüküm ${k?.hukum} tanımsız`)
    if (typeof k?.sayfa === 'string' && k.sayfa.trim().length < 5) h.push(`${ad}: sayfa kaynağı belirsiz`)
    if (!('prototip' in (k ?? {})) || !('site' in (k ?? {})) || !('pdf' in (k ?? {}))) h.push(`${ad}: prototip, site ve pdf alanları zorunlu (boş değer için null)`)
    const a = istisnaAnahtar(k ?? {})
    if (gorulen.has(a)) h.push(`${ad}: yinelenen kayıt`)
    gorulen.add(a)
  }
  return h
}

/** Kalıcı kopya klasörü adayları (sıra: ortam değişkeni, depo kardeşi). */
export function prototipKopyasiAdaylari(env, home) {
  const adaylar = []
  if (env?.KATALOG_PROTOTIP_KOPYASI) adaylar.push(env.KATALOG_PROTOTIP_KOPYASI)
  adaylar.push(join(home, 'venthub-pdf-ingestor', 'icerik-kaynak', 'prototip'))
  return adaylar
}

/**
 * Kalıcı kopya doğrulaması. `kaynak` = KAYNAK.json (yoksa null), `ozetler` = Map<göreli yol, sha256 (ham bayt)> (diskteki dosyalar).
 * İhlal = dur (kopya kalıcı kopya değil ya da bozuk). Uyarı = Design sürümüyle tutmayan dosya (karşılaştırma yapılır, sonuç sürümlü sayılmaz).
 */
export function prototipKopyasiKontrol(kaynak, ozetler) {
  const ihlal = []
  const uyari = []
  if (!kaynak || typeof kaynak !== 'object') return { ihlal: ['KAYNAK.json yok: bu klasör kalıcı kopya değil (eski dışa aktarım olabilir)'], uyari, surum: null, tutmayan: [] }
  if (bos(kaynak.prototip_surumu)) ihlal.push('KAYNAK.json prototip_surumu boş')
  const beklenen = kaynak.dosyalar && typeof kaynak.dosyalar === 'object' ? kaynak.dosyalar : null
  if (!beklenen) ihlal.push('KAYNAK.json dosyalar özeti yok')
  else {
    for (const [yol, ozet] of Object.entries(beklenen)) {
      const var_ = ozetler.get(yol)
      if (var_ === undefined) ihlal.push(`dosya yok: ${yol}`)
      else if (var_ !== ozet) ihlal.push(`özet tutmuyor (kopya KAYNAK.json'dan sonra değişmiş): ${yol}`)
    }
  }
  const tutmayan = (kaynak.surum_kiyasi?.tutmayan ?? []).map((t) => t.dosya)
  for (const yol of tutmayan) uyari.push(`Design sürümüyle tutmuyor (yerel birleşim): ${yol}`)
  return { ihlal, uyari, surum: kaynak.prototip_surumu ?? null, tutmayan }
}

/** Ölçü bölümü hangi dosyalara dayanıyor ve bunlardan kaçı sürümle tutmuyor: uyarı metni + dayanan hücre sayısı. */
export function olcuDayanakUyarisi(tutmayan, hucreSayisi) {
  const dayanak = 'icerik/olcu-cizimi-dizin.json'
  if (!tutmayan.includes(dayanak)) return null
  return { dosya: dayanak, hucre: hucreSayisi, metin: `ölçü bölümünün ${hucreSayisi} prototip değeri yalnız ${dayanak} dosyasından okunuyor ve bu dosya Design sürümüyle tutmuyor (yerel birleşim); sonuçlar sürümlü sayılmaz` }
}
