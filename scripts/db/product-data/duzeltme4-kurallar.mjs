/**
 * DEĞER DÜZELTME paketi (19 satır; OPS hükmü 22 Aralık, KTL-192 madde 2, KTL-195, KTL-200; yalnız hazırla ve kuru koş): DOLU alanı DEĞİŞTİREN paketin saf kuralları
 * (ağ yok, dosya yok; testli). Önceki paketlerin (boş alana yazım) tersi: burada alan DOLU olmalı ve eski değer manifestte
 * `beklenen` olarak KİLİTLİDİR; canlıdaki/UnoPIM'deki değer `beklenen`e eşit değilse paket DURUR (hiçbir şey yazılmaz).
 * İlk dört değer: AVE-248636106 max_delivery_m3h 14280→14820; VRT-11177 ve VRT-11903 max_pressure_pa 76→86,3; VRT-16257 max_pressure_pa 225→922.
 * KTL-195: sekiz Radon modelinde diameter_mm dış bağlantı çapı (ØD) yerine nominal kanal çapı (147→150, 157→160, 197→200, 97→100, 122→125).
 * Canlı yazım Recep'in ayrı onayıyla, OPS koşar.
 */
/** UnoPIM ölçü alanları: birim, aile, taban birim, base_data böleni. `base_data` = değer / bolen (6 hane). */
export const OLCU = {
  max_delivery_m3h: { birim: 'CUBIC_METER_PER_HOUR', aile: 'VolumeFlow', tabanBirim: 'CUBIC_METER_PER_SECOND', bolen: 3600, sembol: 'm³/h' },
  max_pressure_pa: { birim: 'PASCAL', aile: 'Pressure', tabanBirim: 'BAR', bolen: 100000, sembol: 'Pa' },
  diameter_mm: { birim: 'MILLIMETER', aile: 'Length', tabanBirim: 'METER', bolen: 1000, sembol: 'mm' },
  voltage_v: { birim: 'VOLT', aile: 'Voltage', tabanBirim: 'VOLT', bolen: 1, sembol: 'V' },
  min_delivery_m3h: { birim: 'CUBIC_METER_PER_HOUR', aile: 'VolumeFlow', tabanBirim: 'CUBIC_METER_PER_SECOND', bolen: 3600, sembol: 'm³/h' },
  max_absorbed_power_w: { birim: 'WATT', aile: 'Power', tabanBirim: 'WATT', bolen: 1, sembol: 'W' },
  noise_lpa_3m_db: { birim: 'DECIBEL', aile: 'Decibel', tabanBirim: 'DECIBEL', bolen: 1, sembol: 'dB' },
  rated_power_w: { birim: 'WATT', aile: 'Power', tabanBirim: 'WATT', bolen: 1, sembol: 'W' },
  absorbed_current_a: { birim: 'AMPERE', aile: 'Intensity', tabanBirim: 'AMPERE', bolen: 1, sembol: 'A' },
}
/**
 * On dokuz satır: 2 debi (AVE-248636106 değişir; NIMUS 401 T2 9.660 BOŞ alana yazılır) + 3 basınç (2 Notus, 1 Radon) + 8 kanal çapı
 * (Radon, dış ØD yerine nominal; KTL-195) + NIMUS 401 T2 güç (3000→4000 W) ve akım (5,92→7,63 A) (KTL-200, Casals CV032025 ve Fanware) + 4 metin satırı (ad_tr, ad_en, image_alt_tr, image_alt_en).
 */
export const BEKLENEN_SAYIM = { max_delivery_m3h: 2, max_pressure_pa: 3, diameter_mm: 8, rated_power_w: 1, absorbed_current_a: 1, ad_tr: 1, ad_en: 1, image_alt_tr: 1, image_alt_en: 1 }

/**
 * METİN alanları (KTL-200, OPS kararı): yalnız burada listelenen dört alan metin olarak yazılır; eski değer BİREBİR kilitlidir
 * (boşluk dahil tam eşitlik). `canli`: katalog_model kolonu (null = canlıda karşılığı yok, canlı hedefinde atlanır);
 * `unopim`: values içindeki yol (ad kanal/dil değerinde, görsel alt metni common'da).
 */
export const METIN_ALANLARI = {
  ad_tr: { canli: 'ad_tr', unopim: ['channel_locale_specific', 'default', 'tr_TR', 'name'] },
  ad_en: { canli: 'ad_en', unopim: ['channel_locale_specific', 'default', 'en_US', 'name'] },
  image_alt_tr: { canli: null, unopim: ['common', 'image_alt_tr'] },
  image_alt_en: { canli: null, unopim: ['common', 'image_alt_en'] },
}
export const metinMi = (alan) => Object.prototype.hasOwnProperty.call(METIN_ALANLARI, alan)
/** Bu paketin değiştirdiği alanların DIŞINDAKİ yasaklı alanlar; diğer paketlerin alanları burada YOK. */
export const YASAK_ALANLAR = ['voltage_v', 'min_delivery_m3h', 'max_absorbed_power_w', 'noise_lpa_3m_db', 'noise_level_db_a']

const SKU = /^(VRT|AVE|SEA)-[A-Z0-9]+$/

/** Manifest iç tutarlılığı: ihlal listesi (boşsa temiz). */
export function manifestIhlalleri(m) {
  const h = []
  const satirlar = m?.satirlar
  if (!Array.isArray(satirlar) || !satirlar.length) return ['satırlar boş ya da dizi değil']
  const sayim = {}
  const gorulen = new Set()
  for (const s of satirlar) {
    const ad = `${s?.sku}/${s?.alan}`
    if (!SKU.test(s?.sku ?? '')) h.push(`${ad}: sku biçimi geçersiz`)
    if (!OLCU[s?.alan] && !metinMi(s?.alan)) h.push(`${ad}: alan pakette yok`)
    if (YASAK_ALANLAR.includes(s?.alan)) h.push(`${ad}: bu alan paket dışı (OPS hükmü)`)
    if (metinMi(s?.alan)) {
      if (typeof s?.deger !== 'string' || !s.deger.trim() || s.deger !== s.deger.trim() || /[\r\n]/.test(s.deger)) h.push(`${ad}: metin değeri dolu, kırpılmış, tek satır olmalı`)
      if (typeof s?.beklenen !== 'string' || !s.beklenen.trim()) h.push(`${ad}: beklenen (kilitli eski metin) dolu metin olmalı`)
      else if (s.beklenen === s.deger) h.push(`${ad}: beklenen ile yeni değer aynı (değişiklik yok)`)
      if (typeof s?.kaynak !== 'string' || s.kaynak.length < 10) h.push(`${ad}: kaynak (belge + sayfa) yazılı değil`)
      if (gorulen.has(ad)) h.push(`${ad}: tekrar`)
      gorulen.add(ad)
      sayim[s?.alan] = (sayim[s?.alan] ?? 0) + 1
      continue
    }
    if (typeof s?.deger !== 'number' || !Number.isFinite(s.deger) || s.deger <= 0) h.push(`${ad}: değer sonlu pozitif sayı değil`)
    // `beklenen: null` = hedefte alan BOŞ olmalı (yalnız boş alana yazım; dolu alan paketi durdurur)
    if (s?.beklenen !== null && (typeof s?.beklenen !== 'number' || !Number.isFinite(s.beklenen) || s.beklenen <= 0)) h.push(`${ad}: beklenen (kilitli eski değer) sonlu pozitif sayı ya da null (boş olmalı) değil`)
    else if (s.beklenen === s.deger) h.push(`${ad}: beklenen ile yeni değer aynı (değişiklik yok)`)
    if (typeof s?.kaynak !== 'string' || s.kaynak.length < 10) h.push(`${ad}: kaynak (belge + sayfa) yazılı değil`)
    if (gorulen.has(ad)) h.push(`${ad}: tekrar`)
    gorulen.add(ad)
    sayim[s?.alan] = (sayim[s?.alan] ?? 0) + 1
  }
  for (const [alan, n] of Object.entries(BEKLENEN_SAYIM)) if (sayim[alan] !== n) h.push(`${alan}: ${sayim[alan] ?? 0} satır, beklenen ${n}`)
  for (const alan of Object.keys(sayim)) if (!(alan in BEKLENEN_SAYIM)) h.push(`${alan}: beklenmeyen alan`)
  return h
}

/** Sayı karşılaştırması (metin "1100.0000", sayı 1100 ve ölçü nesnesi aynı kabul edilir; küçük kayan nokta toleransı yok: tam eşitlik). */
export function sayiOku(v) {
  if (v === undefined || v === null) return null
  if (typeof v === 'object') return sayiOku(v.amount)
  if (typeof v === 'string') {
    if (!v.trim()) return null
    const n = Number(v.replace(',', '.'))
    return Number.isFinite(n) ? n : null
  }
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/** Alan boş mu: yok, null, boş metin ya da miktarı boş ölçü nesnesi. 0 DOLU sayılır. */
export const bosMu = (v) => sayiOku(v) === null

/**
 * KESİN boşluk (`beklenen: null` satırları için): ham değer undefined, null, boş/boşluk metin ya da miktarı (amount) undefined/null/boş olan ölçü nesnesi.
 * Sayıya çevrilemeyen DOLU metin ("9650 m³/h", "9.650,0") boş SAYILMAZ; sayiOku'nun null döndürmesi tek başına boşluk kanıtı değildir.
 */
export function kesinBos(v) {
  if (v === undefined || v === null) return true
  if (typeof v === 'string') return !v.trim()
  // amount anahtarı olmayan nesne ({} ya da {min,max}) DOLU sayılır: ölçü nesnesinin boşluğu yalnız amount'un boşluğudur
  if (typeof v === 'object' && !Array.isArray(v)) return Object.prototype.hasOwnProperty.call(v, 'amount') && kesinBos(v.amount)
  return false
}

/** Hedefteki mevcut değer paketin beklediği ESKİ durumda mı: `beklenen` sayıysa o sayıya eşit, `null` ise KESİN boş. */
export function beklenenDurumda(onceki, beklenen) {
  if (beklenen === null) return kesinBos(onceki)
  if (typeof beklenen === 'string') return onceki === beklenen // metin alanı: birebir eşitlik
  return sayiOku(onceki) === beklenen
}

/** Değer eşitliği: iki taraf da metinse birebir (metin alanları), değilse sayiOku ile (ölçü alanları). */
export function degerEsit(a, b) {
  if (typeof a === 'string' && typeof b === 'string') return a === b // sayı biçimli metin ("150" ↔ "150.0") sayısal eşit sayılmaz
  const na = sayiOku(a)
  const nb = sayiOku(b)
  if (na !== null || nb !== null) return na === nb
  // iki taraf da sayıya çevrilemiyor: yalnız ikisi de METİNse ve birebir aynıysa eşit; null/undefined/boş nesne asla eşit sayılmaz
  return typeof a === 'string' && typeof b === 'string' && a === b
}

/**
 * Metin alanı hedefi (canlı kolon ya da UnoPIM yolu): `onceki` = hedefteki ham değer. Birebir `beklenen` ise değişir, zaten `deger` ise değişmez,
 * başka her şeyde (boş dahil) paket DURUR.
 */
export function metinHedef(onceki, satir) {
  if (onceki === satir.deger) return { durum: 'zaten-yeni', onceki, yeni: null }
  if (typeof onceki !== 'string' || onceki !== satir.beklenen) return { durum: 'beklenen-degil', onceki: onceki ?? null, yeni: null }
  return { durum: 'degisecek', onceki, yeni: satir.deger }
}

/**
 * Canlı hedef: `teknik` nesnesi ve bir paket satırı → karar.
 * durum: 'degisecek' (alan DOLU ve değeri `beklenen`e eşit; yeni teknik = eski + yeni değer) · 'zaten-yeni' (değer zaten paketteki; yazılmaz) ·
 * 'beklenen-degil' (başka bir değer: paket DURUR). `beklenen` sayıysa boş alan beklenen değil sayılır; `beklenen: null` ise tersi: yalnız BOŞ alan değişir.
 * @param {Record<string, unknown> | null | undefined} teknik
 * @param {{ alan: string, deger: number, beklenen: number | null }} satir
 */
export function canliHedef(teknik, satir) {
  const t = teknik && typeof teknik === 'object' && !Array.isArray(teknik) ? teknik : {}
  const onceki = t[satir.alan]
  const n = sayiOku(onceki)
  if (n === satir.deger) return { durum: 'zaten-yeni', onceki, yeniTeknik: null }
  if (!beklenenDurumda(onceki, satir.beklenen)) return { durum: 'beklenen-degil', onceki: onceki ?? null, yeniTeknik: null }
  return { durum: 'degisecek', onceki, yeniTeknik: { ...t, [satir.alan]: satir.deger } }
}

const sabit = (n, h) => n.toFixed(h)

/**
 * UnoPIM ölçü nesnesi: bağdaştırıcı (donor) üründen şekil KOPYALANIR (sembol, aile, taban birim UnoPIM'in kendi yazımı);
 * yalnız `amount` ve `base_data` hesaplanır. Donor yoksa OLCU sabitleri.
 * @param {string} alan
 * @param {number} deger
 * @param {object | null} [donor]
 */
export function unopimOlcu(alan, deger, donor = null) {
  const o = OLCU[alan]
  if (!o) throw new Error(`bilinmeyen alan: ${alan}`)
  const d = donor && typeof donor === 'object' ? donor : {}
  return {
    unit: d.unit ?? o.birim,
    amount: sabit(deger, 4),
    family: d.family ?? o.aile,
    base_data: sabit(deger / o.bolen, 6),
    base_unit: d.base_unit ?? o.tabanBirim,
    symbol: d.symbol ?? o.sembol,
  }
}

/**
 * UnoPIM hedef: `values.common` nesnesi + satır → karar (canliHedef ile aynı üç durum; eski ölçü nesnesi geri alma için olduğu gibi saklanır).
 * @param {object | null | undefined} common
 * @param {{ alan: string, deger: number, beklenen: number | null }} satir
 * @param {object | null} [donor]
 */
export function unopimHedef(common, satir, donor = null) {
  const c = common && typeof common === 'object' ? common : {}
  const onceki = c[satir.alan]
  const n = sayiOku(onceki)
  if (n === satir.deger) return { durum: 'zaten-yeni', onceki, yeni: null }
  if (!beklenenDurumda(onceki, satir.beklenen)) return { durum: 'beklenen-degil', onceki: onceki ?? null, yeni: null }
  return { durum: 'degisecek', onceki, yeni: unopimOlcu(satir.alan, satir.deger, donor) }
}

/** Kuru koşu RPC yanıtı denetimi: yalnız `teknik` kolonu değişebilir, yalnız güncelleme beklenir. */
export function rpcDenetle(rapor, adet) {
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
    const fazla = Object.keys(s.fark ?? {}).filter((k) => k !== 'teknik' && k !== 'sku' && k !== 'ad_tr' && k !== 'ad_en')
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

/** Geri alma kararı: yazılan değer hâlâ yerinde mi? Evetse anahtar eski hâline döner; hayırsa dokunulmaz. */
export function geriAlKarari(simdiki, yazilan, onceki) {
  if (!degerEsit(simdiki, yazilan)) return { eylem: 'atla', neden: 'değer sonradan değişmiş' }
  return onceki === null || onceki === undefined || onceki === '' ? { eylem: 'sil' } : { eylem: 'eski', deger: onceki }
}
