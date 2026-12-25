/**
 * YAYIN PAKETİ (KTL-206 Sanikit, KTL-207 CA WE D): saf kurallar (ağ yok, dosya yok; testli).
 * Bir serinin yayına alınması: aile alanları → model görsel satırı → aile yayında → model alanları + yayında → görsel yayında.
 * Her alan için ESKİ DEĞER KİLİTLİDİR (`beklenen`): canlıdaki değer beklenene eşit değilse paket DURUR, hiçbir şey yazılmaz.
 * Boşluk yüklemi KATIDIR (ARC-432 kalıbı): yalnız undefined/null/boş metin boştur; dolu değer ezilmez.
 */
import { jsonbEsit } from '../../icerik-hatti/jsonb-esit.mjs'

export const MEDYA = 'https://medya.venthub.com.tr'
export const PAKETLER = {
  sanikit: { aile: 'vortice-sanikit', skular: ['VRT-25095', 'VRT-25096'] },
  'ca-we-d': { aile: 'vortice-ca-we-d', skular: ['VRT-16087', 'VRT-16088', 'VRT-16089', 'VRT-16091', 'VRT-16092', 'VRT-16093'] },
}
export const AILE_ALANLARI = ['kapak_gorsel_yol', 'aciklama_tr', 'aciklama_en', 'olcu_cizimi']
export const MODEL_ALANLARI = ['kisa_aciklama_tr', 'kisa_aciklama_en']
/** Katalogdaki sağlık beyanları metne konmaz (OPS kararı 22 Aralık). "arit" kökü ayrı kontrol edilir (ARIT_KOKU, aşağıda). */
export const YASAK_SOZCUK = /virus|bakteri|bacteri|covid|pathogen|patojen|alerjen|allergen|alerji|allerg|mikrop|steril|dezenfek|disinfect|hijyen|hygien|enfeksiyon|infection|mikroorganizma|microorganism|sanitasy|sanitis|sanitiz|purif|antimikrob|antimicrob|germicid|microb|mikrob/
/** Yazılı onay yolu (OPS-804): paket başına ayrı OPS iş numarası; bir paketin onayı ötekini açamaz. */
export const OPS_ONAY_NO = { sanikit: '809', 'ca-we-d': '810' }
/** Büyük İ, ü ve birleşik (NFD) karakterlerle atlatılmaz: aksan ve birleşik işaretler soyulur, küçük harfe çevrilir, sonra aranır. */
export const normalMetin = (t) => String(t).replace(/\u00A0/g, '').normalize('NFKD').replace(/[\p{M}\p{Cf}\u00A0\u2010-\u2015-]/gu, '').replace(/ı/g, 'i').toLowerCase()
/** KTL-334: "arit" (arıtma, arıtım, arıtıcı, arıtılır, arıtıp, arıtacak, arıtsın ...) kelime BAŞINDA aranır: önünde harf yok, arkasında "h" yok (Arithmetic). Harita, Clarity, Parity, Maritime, Charity takılmaz; ek listesi yok, bütün çekimler yakalanır.
 *  Tire, NBSP ve benzeri ayırıcılar bu kontrolde boşluk sayılır ("hava-arıtıcı" kelime başı kalır); öteki sözcükler için normalMetin ayırıcıları siler. */
export const ARIT_KOKU = /(?<!\p{L})arit(?!h)/u
const aritMetni = (t) => String(t).replace(/[\u00A0\u2010-\u2015-]/g, ' ').normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '').replace(/ı/g, 'i').toLowerCase()
export const yasakMi = (t) => typeof t === 'string' && (YASAK_SOZCUK.test(normalMetin(t)) || ARIT_KOKU.test(aritMetni(t)))
/** Kiracı SABİTTİR: manifestteki değer buna eşit olmayan paket çalışmaz (onaysiz-paket-yaz.mjs ONAYLI_KIRACI kalıbı). */
export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
/** Performans değeri olmayan alanlara dokunulmaz: paket yalnız yukarıdaki alanları ve durumu yazar. */
export const YASAK_ANAHTAR = ['teknik', 'ekstra', 'kontrol', 'hiz_profili', 'isi_egrisi', 'slug_tr', 'slug_en', 'ad_tr', 'ad_en']

/** KATI boşluk: undefined, null ve yalnız boşluktan oluşan metin boştur; 0, '0', dizi, nesne doludur. */
export const bosMu = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
export const esit = (a, b) => (bosMu(a) && bosMu(b)) || (a !== null && b !== null && typeof a === 'object' && typeof b === 'object' ? jsonbEsit(a, b) : a === b)

/** @returns {string[]} ihlaller (boş = temiz) */
export function manifestIhlalleri(m, adi) {
  const h = []
  const tanim = PAKETLER[m?.paket]
  if (!tanim) return [`paket bilinmiyor: ${m?.paket}`]
  if (adi && m.paket !== adi) h.push(`manifest paketi ${m.paket}, istenen ${adi}`)
  if (m.aile?.kod !== tanim.aile) h.push(`aile ${m.aile?.kod}, beklenen ${tanim.aile}`)
  const skular = (m.modeller ?? []).map((x) => x.sku)
  if (JSON.stringify([...skular].sort()) !== JSON.stringify([...tanim.skular].sort())) h.push(`modeller ${skular.join(',')} beklenen kümeyle aynı değil`)
  const yeniAile = m.aile?.yeni ?? {}
  for (const k of Object.keys(yeniAile)) if (!AILE_ALANLARI.includes(k)) h.push(`aile için izinsiz alan: ${k}`)
  for (const k of AILE_ALANLARI) if (bosMu(yeniAile[k])) h.push(`aile.${k} boş`)
  for (const k of AILE_ALANLARI) if (!(k in (m.aile?.beklenen ?? {}))) h.push(`aile.beklenen.${k} yok (eski değer kilidi)`)
  if (!('durum' in (m.aile?.beklenen ?? {}))) h.push('aile.beklenen.durum yok')
  // canlıya giden olcu_cizimi JSON'undaki bütün metin yaprakları da taranır (belge adı, konum notu ...)
  const yapraklar = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(yapraklar) : [])
  const metinler = [yeniAile.aciklama_tr, yeniAile.aciklama_en, ...yapraklar(yeniAile.olcu_cizimi)]
  const yollar = new Set()
  for (const x of m.modeller ?? []) {
    for (const k of Object.keys(x.yeni ?? {})) if (!MODEL_ALANLARI.includes(k)) h.push(`${x.sku} için izinsiz alan: ${k}`)
    for (const k of MODEL_ALANLARI) {
      if (bosMu(x.yeni?.[k])) h.push(`${x.sku}.${k} boş`)
      if (!(k in (x.beklenen ?? {}))) h.push(`${x.sku}.beklenen.${k} yok (eski değer kilidi)`)
      metinler.push(x.yeni?.[k])
    }
    if (!('durum' in (x.beklenen ?? {}))) h.push(`${x.sku}.beklenen.durum yok`)
    if (!x.gorseller?.length) h.push(`${x.sku}: görsel yok (yayına geçen modelin görseli şart)`)
    for (const g of x.gorseller ?? []) {
      if (!String(g.yol).startsWith(`${MEDYA}/`)) h.push(`${x.sku}: görsel yolu medya adresinde değil: ${g.yol}`)
      if (/[\s()"'<>\\]/.test(String(g.yol))) h.push(`${x.sku}: görsel yolunda yasak karakter: ${g.yol}`)
      metinler.push(g.alt_tr, g.alt_en)
      if (!['model', 'seri'].includes(g.foto_turu)) h.push(`${x.sku}: foto_turu model|seri olmalı`)
      if (bosMu(g.alt_tr) || bosMu(g.alt_en)) h.push(`${x.sku}: görsel alt metni (tr ve en) boş`)
      if (!Number.isInteger(g.sira) || g.sira < 1) h.push(`${x.sku}: görsel sırası tamsayı >= 1 olmalı`)
      if (yollar.has(`${x.sku}|${g.yol}`)) h.push(`${x.sku}: aynı görsel yolu iki kez`)
      yollar.add(`${x.sku}|${g.yol}`)
    }
  }
  if (m.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${m.kiraci} onaylı kiracı değil`)
  for (const t of metinler) if (yasakMi(t)) h.push(`sağlık beyanı sözcüğü metinde: ${t.slice(0, 60)}`)
  if (yeniAile.kapak_gorsel_yol && !String(yeniAile.kapak_gorsel_yol).startsWith(`${MEDYA}/`)) h.push('kapak_gorsel_yol medya adresinde değil')
  const oc = yeniAile.olcu_cizimi
  if (oc) {
    if (!oc.olcu || typeof oc.olcu !== 'object') h.push('olcu_cizimi.olcu yok')
    for (const c of oc.cizim ?? []) {
      if (c.gorsel && !String(c.gorsel).startsWith(`${MEDYA}/`)) h.push(`olcu_cizimi.cizim görseli medya adresinde değil: ${c.gorsel}`)
      for (const s of c.modeller ?? []) if (!skular.includes(s)) h.push(`olcu_cizimi.cizim modeli paketin dışında: ${s}`)
      // her harf için konum ya da açık "çizimde yok"; konum çizim görselinin 0-1 aralığında oranıdır
      for (const harf of oc.harf ?? []) {
        const k = c.konum?.[harf]
        const gecerli = k === 'çizimde yok' || (Array.isArray(k) && k.length === 2 && k.every((q) => typeof q === 'number' && q >= 0 && q <= 1))
        if (!gecerli) h.push(`olcu_cizimi.cizim (s.${c.kaynakSayfa}) konum[${harf}] geçersiz: ${JSON.stringify(k)}`)
      }
    }
    h.push(...oranIhlalleri(oc))
    h.push(...bagintiIhlalleri(oc))
    for (const s of skular) {
      const satir = oc.olcu?.[s]
      if (!satir) { h.push(`olcu_cizimi.olcu[${s}] yok`); continue }
      for (const harf of Object.keys(satir)) {
        if (!oc.harf?.includes(harf)) h.push(`olcu_cizimi.olcu[${s}] harfi ${harf} harf listesinde yok`)
        if (typeof satir[harf] !== 'number' || !Number.isFinite(satir[harf]) || satir[harf] <= 0) h.push(`olcu_cizimi.olcu[${s}].${harf} pozitif sayı değil`)
      }
    }
  }
  for (const y of m.yuklenecekGorseller ?? []) {
    if (!String(y.hedef).startsWith(`${MEDYA}/`)) h.push(`yüklenecek görselin hedefi medya adresinde değil: ${y.hedef}`)
    for (const k of y.kaynaklar ?? []) {
      // iki geçerli kaynak: üretici sitesindeki dosya (adres) ya da resmî katalog PDF'inin bir sayfası (belge + sayfa + kırpma; kaynak dizininde olan baskı)
      const pdf = !k.adres && typeof k.belge === 'string' && Number.isInteger(k.sayfa) && k.sayfa > 0 && Array.isArray(k.kirpma?.x) && Array.isArray(k.kirpma?.y)
      if (!pdf && !String(k.adres).startsWith('https://www.vortice.com/')) h.push(`yükleme kaynağı üretici sitesinde ya da katalog sayfası kırpması değil: ${k.adres ?? k.belge}`)
    }
  }
  return h
}

/**
 * Ölçü tablosu bağıntısı (KTL-209, OPS kuralı): bazı ölçüler aynı gövdede sabit toplam verir (CA WE D: H + E/2). `oc.baginti` bildirilirse,
 * `grup` harfi (gövde boyu, ör. A) aynı olan satırlarda terimler toplamı eşit olmalı; sapan satır kaynağı çelişkilidir (baskı hatası, satır tekrarı).
 * Bildirim yoksa kontrol atlanır (eski manifestlerin özeti değişmesin diye).
 */
export function bagintiIhlalleri(oc) {
  const h = []
  for (const b of oc?.baginti ?? []) {
    const gruplar = new Map()
    for (const [sku, satir] of Object.entries(oc.olcu ?? {})) {
      if (typeof satir[b.grup] !== 'number') continue
      const t = b.terimler.map(([harf, k]) => (typeof satir[harf] === 'number' ? satir[harf] * k : null))
      if (t.includes(null)) { h.push(`olcu_cizimi.baginti ${b.ad}: ${sku} satırında terim eksik`); continue }
      const toplam = t.reduce((x, y) => x + y, 0)
      gruplar.set(satir[b.grup], [...(gruplar.get(satir[b.grup]) ?? []), { sku, toplam }])
    }
    for (const [g, satirlar] of gruplar) {
      const ilk = satirlar[0].toplam
      for (const x of satirlar) if (Math.abs(x.toplam - ilk) > (b.tolerans ?? 0.01)) h.push(`olcu_cizimi.baginti ${b.ad}: ${b.grup}=${g} grubunda ${x.sku} toplamı ${x.toplam}, ${satirlar[0].sku} toplamı ${ilk}`)
    }
  }
  return h
}

const ORAN_TOLERANSI = 0.15
const ORAN_EN_AZ_PX = 50

/**
 * Ölçü çizimi oran kontrolü (KTL-208, OPS kuralı): çizimde bir ölçünün çizgi uzunluğu (piksel, `olcumPx`) ile tablodaki değeri
 * (`referansModel` satırı) aynı ölçekte olmalı; ölçek, harflerin mm/piksel oranlarının ortancasıdır. Bir harf ortancadan
 * %15'ten fazla sapıyorsa tablo çizimle çelişiyordur (sütun kayması, baskı hatası): değer pakete konmaz ya da ikinci
 * üretici kaynağıyla düzeltilir; sapma gerekçesi `oranIstisna[harf]` metniyle yazılırsa kabul edilir. Piksel olcumPx
 * yoksa kontrol atlanır (eski manifestlerin özeti değişmesin diye); yeni paketlerde olcumPx zorunlu tutulur (PR kuralı).
 * 50 pikselden kısa çizgiler ölçü hatası payı yüzünden karşılaştırılmaz.
 */
export function oranIhlalleri(oc) {
  const h = []
  for (const c of oc?.cizim ?? []) {
    if (!c.olcumPx) continue
    const ref = c.referansModel
    const satir = oc.olcu?.[ref]
    if (!satir) { h.push(`olcu_cizimi.cizim (s.${c.kaynakSayfa}) referansModel ${ref} ölçü tablosunda yok`); continue }
    const orani = {}
    for (const [harf, px] of Object.entries(c.olcumPx)) {
      if (typeof px !== 'number' || px < ORAN_EN_AZ_PX || typeof satir[harf] !== 'number') continue
      orani[harf] = satir[harf] / px
    }
    const degerler = Object.values(orani).sort((a, b) => a - b)
    if (degerler.length < 3) { h.push(`olcu_cizimi.cizim (s.${c.kaynakSayfa}) oran kontrolü için en az 3 ölçülebilir harf gerekir`); continue }
    const ortanca = degerler[Math.floor(degerler.length / 2)]
    for (const [harf, o] of Object.entries(orani)) {
      const sapma = Math.abs(o / ortanca - 1)
      if (sapma > ORAN_TOLERANSI && bosMu(c.oranIstisna?.[harf])) {
        h.push(`olcu_cizimi.cizim (s.${c.kaynakSayfa}) ${ref} ${harf}: tablo ${satir[harf]} çizimle çelişiyor (ölçekten beklenen ≈ ${Math.round(c.olcumPx[harf] * ortanca)}, sapma %${Math.round(sapma * 100)})`)
      }
    }
  }
  return h
}

/**
 * Bir satırın alan kümesi için karar. `canli` canlıdaki satır, `beklenen` kilitli eski değerler, `yeni` hedef.
 * 'zaten-yeni': hepsi yeni değerde; 'yazilacak': hiç olmazsa biri farklı ve farklı olan HER alan beklenene eşit; 'kilit': farklı alan beklenene eşit değil.
 */
export function alanKarari(canli, beklenen, yeni) {
  const fark = {}
  const kilit = []
  for (const k of Object.keys(yeni)) {
    if (esit(canli?.[k], yeni[k])) continue
    if (esit(canli?.[k], beklenen?.[k])) fark[k] = { onceki: canli?.[k] ?? null, yeni: yeni[k] }
    else kilit.push({ alan: k, canli: canli?.[k] ?? null, beklenen: beklenen?.[k] ?? null })
  }
  if (kilit.length) return { durum: 'kilit', kilit }
  return Object.keys(fark).length ? { durum: 'yazilacak', fark } : { durum: 'zaten-yeni', fark }
}

/** Görsel satırı: canlıda (model_id, yol) varsa eşitse 'zaten-yeni', farklıysa kilit; yoksa 'yazilacak'. */
export function gorselKarari(canliSatirlar, g) {
  const var_ = (canliSatirlar ?? []).find((c) => c.yol === g.yol)
  if (!var_) return { durum: 'yazilacak' }
  const ayni = var_.foto_turu === g.foto_turu && var_.sira === g.sira && var_.alt_tr === g.alt_tr && var_.alt_en === g.alt_en
  return ayni ? { durum: 'zaten-yeni' } : { durum: 'kilit', canli: { foto_turu: var_.foto_turu, sira: var_.sira } }
}

/**
 * Uygulama planı (saf): manifest + canlı okuma → adım listesi. Adım sırası RPC kurallarından türer
 * (ebeveyn yayında olmadan çocuk yayına geçmez; yayına geçen modelin görseli olmalı):
 *  1 aile-alan · 2 gorsel(taslak) · 3 aile-durum · 4 model(alan + yayinda) · 5 gorsel-durum(yayinda).
 * @param {object} m manifest
 * @param {{ aile: object|null, modeller: Record<string, {satir: object, gorseller: object[]}> }} canli
 */
export function planKur(m, canli) {
  const ihlal = []
  const adimlar = { aile_alan: null, gorseller: [], aile_durum: null, modeller: [], gorsel_durum: [] }
  if (!canli.aile) return { ihlal: [`aile ${m.aile.kod} canlıda yok`], adimlar }
  const a = alanKarari(canli.aile, m.aile.beklenen, m.aile.yeni)
  if (a.durum === 'kilit') ihlal.push(`aile ${m.aile.kod}: ${a.kilit.map((k) => k.alan).join(', ')} beklenen değerde değil`)
  else adimlar.aile_alan = a
  if (canli.aile.durum !== 'yayinda') {
    if (esit(canli.aile.durum, m.aile.beklenen.durum)) adimlar.aile_durum = { onceki: canli.aile.durum, yeni: 'yayinda' }
    else ihlal.push(`aile durumu ${canli.aile.durum}, beklenen ${m.aile.beklenen.durum}`)
  }
  for (const x of m.modeller) {
    const c = canli.modeller[x.sku]
    if (!c?.satir) { ihlal.push(`model ${x.sku} canlıda yok`); continue }
    const k = alanKarari(c.satir, x.beklenen, x.yeni)
    if (k.durum === 'kilit') ihlal.push(`model ${x.sku}: ${k.kilit.map((q) => q.alan).join(', ')} beklenen değerde değil`)
    let durum = null
    if (c.satir.durum !== 'yayinda') {
      if (esit(c.satir.durum, x.beklenen.durum)) durum = { onceki: c.satir.durum, yeni: 'yayinda' }
      else ihlal.push(`model ${x.sku}: durum ${c.satir.durum}, beklenen ${x.beklenen.durum}`)
    }
    adimlar.modeller.push({ sku: x.sku, model_id: c.satir.id, alan: k.durum === 'kilit' ? null : k, durum })
    for (const g of x.gorseller) {
      const gk = gorselKarari(c.gorseller, g)
      if (gk.durum === 'kilit') ihlal.push(`model ${x.sku}: görsel ${g.yol} canlıda farklı (${JSON.stringify(gk.canli)})`)
      else {
        const canliG = (c.gorseller ?? []).find((q) => q.yol === g.yol)
        // arşivdeki (örn. geri alma sonrası) aynı görsel de taslak adımına girer: model yayına geçmeden önce arşivden çıkmalı (mevcut satır: güncelleme)
        if (gk.durum === 'yazilacak') adimlar.gorseller.push({ sku: x.sku, model_id: c.satir.id, ...g, durum: 'taslak', mevcut: false })
        else if (canliG?.durum === 'arsiv') adimlar.gorseller.push({ sku: x.sku, model_id: c.satir.id, ...g, durum: 'taslak', mevcut: true })
        if (!canliG || canliG.durum !== 'yayinda') adimlar.gorsel_durum.push({ sku: x.sku, model_id: c.satir.id, yol: g.yol, onceki: canliG?.durum ?? null })
      }
    }
    // yayına geçecek modelin yayında ya da taslağa alınacak en az bir görseli olmalı; yoksa sıralı hata sayılıp gizlenmesin
    if (durum) {
      const kapsanir = x.gorseller.some((g) => {
        const q = (c.gorseller ?? []).find((r) => r.yol === g.yol)
        return (q && q.durum !== 'arsiv') || adimlar.gorseller.some((t) => t.sku === x.sku && t.yol === g.yol)
      })
      if (!kapsanir) ihlal.push(`model ${x.sku}: yayına geçecek ama arşivden çıkarılacak ya da yayında görseli yok`)
    }
  }
  return { ihlal, adimlar }
}

/** Kuru koşu hatası, önceki adımların henüz yazılmamış olmasından kaynaklanıyorsa 'sinanmadi' sayılır. */
export const SIRALI_HATA = /ebeveyni yayında değil|görseli yok|yayına geçen modelin/i
export const siraliHataMi = (iletiler) => iletiler.length > 0 && iletiler.every((i) => SIRALI_HATA.test(i))

/**
 * Geri alma kararı (saf): yedekteki `yazilan` değer yerinde duruyorsa eskiye döner; değişmişse DOKUNULMAZ.
 * Boş eski değer ('' ve null dahil) null olarak geri yazılır; nesne eski değer olduğu gibi döner.
 */
export function geriAlKarari(simdiki, yazilan, onceki) {
  if (bosMu(yazilan)) return { eylem: 'atla', neden: 'yedekteki yazılan değer boş (bozuk yedek)' }
  if (!esit(simdiki, yazilan)) return { eylem: 'atla', neden: 'değer sonradan değişmiş' }
  return { eylem: 'geri', deger: bosMu(onceki) ? null : onceki }
}
