/**
 * KTL-236 — Nimus/Nimax canlıda ve UnoPIM'de boş ağırlık, debi ve akım hücrelerinin YALNIZ BOŞ alana yazımı (iki baskının aynı değeri verdiği hücreler): saf kurallar.
 * Hedefler iki yer: UnoPIM (values.common, ölçü nesnesi) ve canlı katalog_model.teknik (jsonb, düz sayı). Alan DOLUYSA satır yazılmaz, raporlanır.
 * OPS-803 boş alan paketiyle aynı yöntem (betikleri silindi, git geçmişinde); yalnız alan kümesi ve beklenen sayım farklıdır.
 */

/** UnoPIM ölçü alanları: birim, aile, taban birim, base_data böleni. `base_data` = değer / bolen (6 hane). */
export const OLCU = {
  max_delivery_m3h: { birim: 'CUBIC_METER_PER_HOUR', aile: 'VolumeFlow', tabanBirim: 'CUBIC_METER_PER_SECOND', bolen: 3600, sembol: 'm³/h' },
  weight_kg: { birim: 'KILOGRAM', aile: 'Weight', tabanBirim: 'KILOGRAM', bolen: 1, sembol: 'kg' },
  absorbed_current_a: { birim: 'AMPERE', aile: 'Intensity', tabanBirim: 'AMPERE', bolen: 1, sembol: 'A' },
}
export const BEKLENEN_SAYIM = {"weight_kg":22,"max_delivery_m3h":18,"absorbed_current_a":4}
/** Bu paketin DIŞINDA kalan alanlar (OPS hükmü): manifest bunları taşıyamaz. */
export const YASAK_ALANLAR = ['min_delivery_m3h', 'noise_level_db_a', 'noise_lpa_3m_db']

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
 * Alan boş mu (KATI; apply ve yazılı-onay rollback kapısı AYNI yüklemi kullanır, ARC-432): yok, null, boş/boşluk metni ya da
 * miktarı boş ÖLÇÜ nesnesi (anahtarlar yalnız amount/unit/family/base_data/base_unit/symbol). 0 DOLU sayılır.
 * Çözümlenemeyen DOLU değerler ("abc", "230/400", true, [], {foo:1}, {amount:"abc"}) DOLUDUR: ezilmez ('dolu-farkli'),
 * eskiden sayısal okuma null verince "boş" sayılıp ezilebiliyordu.
 */
const OLCU_ANAHTARLARI = new Set(['amount', 'unit', 'family', 'base_data', 'base_unit', 'symbol'])
const bosDize = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
export function bosMu(v) {
  if (bosDize(v)) return true
  if (typeof v !== 'object' || Array.isArray(v)) return false
  return Object.keys(v).every((a) => OLCU_ANAHTARLARI.has(a)) && bosDize(v.amount) && (v.base_data === undefined || bosDize(v.base_data))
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
  if (sayiOku(simdiki) !== sayiOku(yazilan)) return { eylem: 'atla', neden: 'değer sonradan değişmiş' }
  return onceki === null || onceki === undefined || onceki === '' ? { eylem: 'sil' } : { eylem: 'eski', deger: onceki }
}
