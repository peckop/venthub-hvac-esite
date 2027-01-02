/**
 * ONAY DIŞI paket (OPS emri 22 Aralık; yalnız hazırla ve kuru koş): yalnız BOŞ alana yazım paketinin saf kuralları (ağ yok, dosya yok; testli).
 * OPS-803 kurallarının (ops803-kurallar.mjs) kopyası, alan kümesi başka: 11 Lineo `max_absorbed_power_w`, 3 Lineo büyük model
 * `noise_lpa_3m_db` (emiş, 3 m), 24 Torrette `min_delivery_m3h`. Canlı yazım Recep'in ayrı onayıyla, OPS koşar.
 * Hedefler iki yer: UnoPIM (values.common, ölçü nesnesi) ve canlı `katalog_model.teknik` (jsonb, düz sayı).
 * Kural: alan DOLUYSA (aynı ya da farklı değer) satır yazılmaz, raporlanır; paket bir değeri asla ezmez.
 */

/** UnoPIM ölçü alanları: birim, aile, taban birim, base_data böleni. `base_data` = değer / bolen (6 hane). */
export const OLCU = {
  max_delivery_m3h: { birim: 'CUBIC_METER_PER_HOUR', aile: 'VolumeFlow', tabanBirim: 'CUBIC_METER_PER_SECOND', bolen: 3600, sembol: 'm³/h' },
  max_pressure_pa: { birim: 'PASCAL', aile: 'Pressure', tabanBirim: 'BAR', bolen: 100000, sembol: 'Pa' },
  voltage_v: { birim: 'VOLT', aile: 'Voltage', tabanBirim: 'VOLT', bolen: 1, sembol: 'V' },
  min_delivery_m3h: { birim: 'CUBIC_METER_PER_HOUR', aile: 'VolumeFlow', tabanBirim: 'CUBIC_METER_PER_SECOND', bolen: 3600, sembol: 'm³/h' },
  max_absorbed_power_w: { birim: 'WATT', aile: 'Power', tabanBirim: 'WATT', bolen: 1, sembol: 'W' },
  noise_lpa_3m_db: { birim: 'DECIBEL', aile: 'Decibel', tabanBirim: 'DECIBEL', bolen: 1, sembol: 'dB' },
}
/** ONAY DIŞI paket: Lineo çekilen güç 11 + Lineo büyük model emiş sesi 3 + Torrette küçük hız debisi 24. */
export const BEKLENEN_SAYIM = { min_delivery_m3h: 24, max_absorbed_power_w: 11, noise_lpa_3m_db: 3 }
/** OPS-803 (onaylı, ayrı paket) alanları ve eski ses alanı bu pakette YOK: aynı alana iki paket yazmasın. */
export const YASAK_ALANLAR = ['max_delivery_m3h', 'max_pressure_pa', 'voltage_v', 'noise_level_db_a']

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
    if (!OLCU[s?.alan]) h.push(`${ad}: alan pakette yok`)
    if (YASAK_ALANLAR.includes(s?.alan)) h.push(`${ad}: bu alan paket dışı (OPS hükmü)`)
    if (typeof s?.deger !== 'number' || !Number.isFinite(s.deger) || s.deger <= 0) h.push(`${ad}: değer sonlu pozitif sayı değil`)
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

/**
 * KATI boşluk (ARC-432 kalıbı): yok, null, boş/boşluk metin ya da miktarı (amount) YOK/null/boş olan ölçü nesnesi.
 * Sayıya çevrilemeyen DOLU değer ("160/200", "n/a", dizi) ve amount anahtarı olmayan nesne ({}, {min,max}) boş SAYILMAZ: paket onu ezmez.
 * 0 DOLU sayılır. `sayiOku(v) === null` tek başına boşluk kanıtı değildir.
 */
export function bosMu(v) {
  if (v === undefined || v === null) return true
  if (typeof v === 'string') return !v.trim()
  if (typeof v === 'object' && !Array.isArray(v)) return Object.prototype.hasOwnProperty.call(v, 'amount') && bosMu(v.amount)
  return false
}

/**
 * Canlı hedef: `teknik` nesnesi ve bir paket satırı → karar.
 * durum: 'yazilacak' (alan boş; yeni teknik = eski + alan) · 'dolu-ayni' · 'dolu-farkli' (ikisi de YAZILMAZ).
 */
export function canliHedef(teknik, satir) {
  const t = teknik && typeof teknik === 'object' && !Array.isArray(teknik) ? teknik : {}
  const onceki = t[satir.alan]
  if (!bosMu(onceki)) {
    return { durum: sayiOku(onceki) === satir.deger ? 'dolu-ayni' : 'dolu-farkli', onceki, yeniTeknik: null }
  }
  return { durum: 'yazilacak', onceki: onceki ?? null, yeniTeknik: { ...t, [satir.alan]: satir.deger } }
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
 * UnoPIM hedef: `values.common` nesnesi + satır → karar (canliHedef ile aynı üç durum).
 * @param {object | null | undefined} common
 * @param {{ alan: string, deger: number }} satir
 * @param {object | null} [donor]
 */
export function unopimHedef(common, satir, donor = null) {
  const c = common && typeof common === 'object' ? common : {}
  const onceki = c[satir.alan]
  if (!bosMu(onceki)) {
    return { durum: sayiOku(onceki) === satir.deger ? 'dolu-ayni' : 'dolu-farkli', onceki, yeni: null }
  }
  return { durum: 'yazilacak', onceki: onceki ?? null, yeni: unopimOlcu(satir.alan, satir.deger, donor) }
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
    const fazla = Object.keys(s.fark ?? {}).filter((k) => k !== 'teknik' && k !== 'sku')
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

/** Geri alma kararı: yazılan değer hâlâ yerinde mi? Evetse anahtar eski hâline döner; hayırsa dokunulmaz. */
export function geriAlKarari(simdiki, yazilan, onceki) {
  // KATI kapı: yazılan değer sayı olmalı (okunamayan yazılan = bozuk yedek) ve yerinde duran değer ona tam eşit olmalı; iki taraf da okunamıyorsa (null === null) EŞİT SAYILMAZ
  const y = sayiOku(yazilan)
  if (y === null) return { eylem: 'atla', neden: 'yedekteki yazılan değer okunamıyor' }
  if (sayiOku(simdiki) !== y) return { eylem: 'atla', neden: 'değer sonradan değişmiş' }
  return onceki === null || onceki === undefined || onceki === '' ? { eylem: 'sil' } : { eylem: 'eski', deger: onceki }
}
