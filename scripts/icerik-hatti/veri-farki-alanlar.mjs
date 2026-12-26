/**
 * KTL-354 · FARK ÜRETİCİ ALAN GENİŞLEMESİ: prototip föy/kart metni ↔ UnoPIM ↔ canlı `katalog_model.teknik`, müşterinin ürün sayfasında gördüğü
 * öbür teknik alanlar (ağırlık, çap, IP, faz, gerilim, güç, sıcaklık, atex, filtre ...). Bugüne dek yalnız yedi alan ölçülüyordu (veri-farki-kurallar.mjs).
 * SAF modül: dosya, ağ, veritabanı yok; CLI `veri-farki-uret.mjs --alanlar` girdileri okuyup buraya verir; vitest bozma testiyle kilitler.
 *
 * Eşleme kaynağı: apps/site/lib/katalog/sayfa/teknik-alanlar.json (prototip alan sözlüğü, `db` anahtarları) ve ürün sayfasının ek kuralları
 * (teknik-gruplari.ts, ikinci-paket.ts): sıcaklık min+max çalışma çifti, hava hızı min–max aralığı, besleme = voltage_v + frequency_hz, yalıtım/koruma sınıfı.
 * Sözlükte karşılığı olmayan ya da biçimi belirsiz satır "ölçülemedi" sınıfına düşer, SESSİZCE ATLANMAZ (neden yazılı). Bu modül hiçbir yere yazmaz.
 *
 * Durum (canlı ve UnoPIM tarafı için ayrı): ayni · farkli · bos (prototipte dolu, o tarafta boş) · olculemedi (ayrıştırılamadı ya da eşleme belirsiz) · sku_yok.
 * İşaretler: `farkliAlan` (tutan alan, sayfanın gösterdiği ilk dolu alan değil) · `kismi` (föyde birden çok değer/ucu var, sayfa ya da karşılaştırma bir kısmını görüyor).
 * Hüküm (OPS-936 kuralı, veri-farki-kurallar.mjs `paketSatirlari` ile aynı mantık): UnoPIM = prototip ve canlı farklı → paket adayı; canlı = UnoPIM ve prototip farklı →
 * prototip düzeltmesi (canlıya dokunulmaz); üçü de birbirinden farklı → elle bakılacak; yalnız birinde değer → doldurma adayı (bu iş KTL-280/295'te kapandı, burada yalnız sayılır).
 * Eşitlik toleransı alanın YAZILDIĞI basamağa bağlıdır (sayiAyni): sabit pay yok.
 */

/** Daha önce ölçülen alanların föy anahtarları: burada tekrar ölçülmez. */
export const ZATEN_OLCULEN = new Set(['debi', 'basinc', 'ses', 'devir', 'akim'])
/** Kart-dili nesnesinde bulunup ölçülmeyen (alan değil, uyumluluk listesi). */
export const KART_ATLANAN = new Set(['uyumlu'])

const FAKTOR = { W: 1, kW: 1000, mm: 1, cm: 10, m: 1000, kg: 1, V: 1, A: 1, '%': 1, saat: 1, 'm/s': 1, l: 1, 'dB(A)': 1, 'l/24 h': 1, 'kWh/m²·yıl': 1, '°C': 1, '': 1 }

/**
 * Föy anahtarı → canlı alan eşlemesi. `canli`: [{alan, birim}] (birim canlı alan adındaki birim; föy değeri bu birime çevrilir).
 * tip: 'sayi' | 'metin'. `ozel`: genel yolu olmayan, ürün sayfasının kuralını izleyen karşılaştırma (aşağıda).
 */
export const ALAN_ESLEME = {
  agirlik: { canli: [{ alan: 'weight_kg', birim: 'kg' }], tip: 'sayi' },
  cap: { canli: [{ alan: 'diameter_mm', birim: 'mm' }], tip: 'sayi' },
  pervane: { canli: [{ alan: 'blade_diameter_mm', birim: 'mm' }], tip: 'sayi' },
  guc: { canli: [{ alan: 'max_absorbed_power_w', birim: 'W' }, { alan: 'rated_power_w', birim: 'W' }], tip: 'sayi', coklu: true },
  motorGucu: { canli: [{ alan: 'permissible_motor_power_w', birim: 'W' }], tip: 'sayi' },
  cikisAkim: { canli: [{ alan: 'rated_output_current_a', birim: 'A' }], tip: 'sayi' },
  /** Gerilim: voltage_v boşsa sayfa min/max çiftini gösterir (gerilimOku); föy tek sayıdır, çiftin bir ucuna eşitse aynı ama kısmi (alt/üst sınır tek başına). */
  gerilim: { canli: [{ alan: 'voltage_v', birim: 'V' }], tip: 'sayi', ozel: 'gerilim' },
  kutup: { canli: [{ alan: 'motor_poles', birim: '' }], tip: 'sayi' },
  sec: { canli: [{ alan: 'sec_kwh_m2_yil', birim: 'kWh/m²·yıl' }], tip: 'sayi' },
  sesLw: { canli: [{ alan: 'noise_lwa_db', birim: 'dB(A)' }], tip: 'sayi' },
  nemAlma: { canli: [{ alan: 'humidity_removed_l_24h', birim: 'l/24 h' }], tip: 'sayi' },
  esanjor: { canli: [{ alan: 'thermal_efficiency_pct', birim: '%' }], tip: 'sayi' },
  tank: { canli: [{ alan: 'tank_capacity_l', birim: 'l' }], tip: 'sayi' },
  omur: { canli: [{ alan: 'motor_life_h', birim: 'saat' }], tip: 'sayi' },
  isitma: { canli: [{ alan: 'heating_capacity_kw', birim: 'kW' }, { alan: 'heating_power_w', birim: 'W' }], tip: 'sayi', coklu: true },
  /** Hava hızı: sayfa min ve max ikisi de doluysa "min–max" aralığı yazar (URN-339); föy tek değerdir, aralıkla karşılaştırılamaz → ölçülemedi. */
  havaHizi: { canli: [{ alan: 'airflow_speed_max_ms', birim: 'm/s' }, { alan: 'airflow_speed_min_ms', birim: 'm/s' }], tip: 'sayi', ozel: 'havaHizi' },
  /**
   * Sıcaklık (URN-350): sayfa min ve max çalışma sıcaklığı ikisi de doluysa "min / max °C" aralığı yazar; yoksa ortam/en yüksek tek değer. Föy "alt / üst" aralığı çiftle,
   * tek değer ortam (max_ambient_temp_c) ya da en yüksek çalışma sıcaklığıyla karşılaştırılır.
   */
  sicaklik: { canli: [{ alan: 'max_ambient_temp_c', birim: '°C' }, { alan: 'max_operating_temperature_c', birim: '°C' }, { alan: 'min_operating_temperature_c', birim: '°C' }], tip: 'sayi', ust: true, ozel: 'sicaklik' },
  ip: { canli: [{ alan: 'ip_rating', birim: '' }], tip: 'metin', norm: 'ip' },
  faz: { canli: [{ alan: 'phase', birim: '' }], tip: 'metin', norm: 'faz' },
  /** Yalıtım: föy satırı I/II/III koruma sınıfını ve B/F/H yalıtım sınıfını karışık taşır; canlıda "Class II" insulation_class içinde de görülür. İkisine de bakılır, tutan alan işaretlenir. */
  yalitim: { canli: [{ alan: 'insulation_class', birim: '' }, { alan: 'electrical_protection_class', birim: '' }], tip: 'metin', norm: 'yalitim' },
  yangin: { canli: [{ alan: 'fire_rating', birim: '' }], tip: 'metin', norm: 'yangin' },
  filtre: { canli: [{ alan: 'filter_classes', birim: '' }], tip: 'metin', norm: 'filtre' },
  /** ATEX: sayfa db listesinden İLK DOLUyu gösterir (atex_marking, yoksa atex_zone). */
  atex: { canli: [{ alan: 'atex_marking', birim: '' }, { alan: 'atex_zone', birim: '' }], tip: 'metin', norm: 'atex', ilkDolu: true },
  montaj: { canli: [{ alan: 'mounting_height_text', birim: '' }], tip: 'metin', norm: 'metin' },
  /** Ölçü: yalnız "A 156 · B 123 · ØD 97" harf biçimi size_x_mm ile karşılaştırılır; "A × B × C" ve "a / b / c" sırası föyde yazılı değil → ölçülemedi. */
  olcu: { canli: [], tip: 'sayi', ozel: 'olcu' },
}

export const DURUM = ['ayni', 'farkli', 'bos', 'olculemedi', 'sku_yok']
export const HUKUM = ['ayni', 'paket_adayi', 'prototip_duzelt', 'elle_bak', 'canli_bos', 'ikisi_bos', 'olculemedi', 'sku_yok']

const bosMu = (v) => v == null || (typeof v === 'string' && v.trim() === '')

/** Yazılan ondalık basamak sayısı (JS'in en kısa gösterimi: 13.5 → 1, 0.25 → 2, 40 → 0). */
export const basamak = (x) => { const s = String(Math.abs(x)); const i = s.indexOf('.'); return s.includes('e') ? 6 : i < 0 ? 0 : s.length - i - 1 }

/**
 * Alanın YAZILDIĞI BASAMAĞA bağlı eşitlik (OPS, KTL-354): iki değerin kaba olanının yarım basamağından KÜÇÜK fark yuvarlama sayılır, eşit ya da fazlası gerçek farktır.
 * Sabit pay kW, A, m/s gibi küçük değerlerde gerçek farkı (0,10 ↔ 0,15) "aynı" sayardı. Tolerans canlı alanın birimindedir: föy tarafı kaynak birimden hedef birime çevrilir.
 * Çevrilemeyen birimde null (ölçülemedi).
 */
export function sayiAyni(foyDeger, foyBirim, canliDeger, hedefBirim) {
  const carpan = birimCevir(1, foyBirim, hedefBirim)
  if (carpan == null) return null
  const tol = Math.max(0.5 * 10 ** -basamak(foyDeger) * carpan, 0.5 * 10 ** -basamak(canliDeger))
  return Math.abs(foyDeger * carpan - canliDeger) < tol - 1e-9
}

/** Hüküm için değer eşitliği: sayılar kayan nokta gürültüsünden bağımsız (1,1 kW × 1000), öbürleri metin. */
const ayniDeger = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) : String(a) === String(b))

/** Sayı ayrıştırma: sayı, "12,5", "−20" (Unicode eksi), birimli "12 kg", UnoPIM nesnesi. Aralık, binlik belirsizliği, ek açıklama, boş = ölçülemedi. */
export function sayiAyristir(ham) {
  // UnoPIM ölçü alanı: { amount: "37.0000", symbol: "kg", unit: "KILOGRAM", ... }
  // UnoPIM amount'u makine biçimidir ("1.2400"): binlik/ondalık belirsizliği yoktur, doğrudan sayıya çevrilir
  if (ham && typeof ham === 'object' && 'amount' in ham) {
    const n = Number(ham.amount)
    return ham.amount === '' || ham.amount == null || !Number.isFinite(n) ? { olculemedi: `UnoPIM ölçü değeri sayı değil: "${String(ham.amount).slice(0, 20)}"` } : { deger: n, birim: typeof ham.symbol === 'string' ? ham.symbol : '' }
  }
  if (typeof ham === 'number') return Number.isFinite(ham) ? { deger: ham } : { olculemedi: 'sayı sonlu değil' }
  if (typeof ham !== 'string') return { olculemedi: 'değer sayı ya da metin değil' }
  const s = ham.trim().replace(/[−–—]/g, '-').replace(/\s+/g, ' ')
  if (!s) return { olculemedi: 'boş metin' }
  if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) return { olculemedi: `binlik ayracı mı ondalık mı belirsiz: "${s}"` }
  const m = s.match(/^(-?\d+(?:[.,]\d+)?)(?:\s*[A-Za-z%°²³/.·()µ-]+(?:\s*[A-Za-z%°²³/.·()µ-]+)*)?$/)
  if (!m) return { olculemedi: `sayıya çevrilemedi: "${s.slice(0, 40)}"` }
  return { deger: Number(m[1].replace(',', '.')) }
}

/** Sıcaklık: tek sayı ya da "alt / üst", "alt … üst", "alt – üst", "-20ºC to 60ºC"; üst sınır `deger`, alt sınır `alt`. Ek açıklamalı ("80 (istek üzerine 120)") ölçülemedi. */
export function sicaklikAyristir(ham) {
  if (typeof ham === 'number' || (ham && typeof ham === 'object' && 'amount' in ham)) return sayiAyristir(ham)
  if (typeof ham !== 'string') return { olculemedi: 'değer sayı ya da metin değil' }
  const s = ham.trim().replace(/[−–—]/g, '-').replace(/…/g, '/').replace(/\s*[°º]\s*C\b/gi, '').replace(/\s+to\s+/gi, ' / ').replace(/\s+/g, ' ')
  const tek = s.match(/^[+-]?\d+(?:[.,]\d+)?$/)
  if (tek) return { deger: Number(s.replace(',', '.')) }
  const aralik = s.match(/^([+-]?\d+(?:[.,]\d+)?)\s*(?:\/|\s-\s|-(?=[+]?\d))\s*([+-]?\d+(?:[.,]\d+)?)$/)
  if (aralik) { const a = Number(aralik[1].replace(',', '.')); const b = Number(aralik[2].replace(',', '.')); return { deger: Math.max(a, b), alt: Math.min(a, b), aralik: true } }
  return { olculemedi: `sıcaklık biçimi tanınmadı: "${s.slice(0, 40)}"` }
}

/** Metin normalleri. Her biri { deger } ya da { olculemedi } döner. */
export const NORMAL = {
  ip: (h) => { const m = String(h ?? '').toUpperCase().replace(/\s+/g, '').match(/^IP([0-9X]{2})$/); return m ? { deger: `IP${m[1]}` } : { olculemedi: `IP biçimi tanınmadı: "${String(h ?? '').slice(0, 30)}"` } },
  faz: (h) => { const m = String(h ?? '').trim().match(/^([13])\s*~?$/); return m ? { deger: m[1] } : { olculemedi: `faz biçimi tanınmadı: "${String(h ?? '').slice(0, 30)}"` } },
  yangin: (h) => { const s = String(h ?? '').toUpperCase().replace(/\s+/g, ''); return /^F\d{3}(\/\d+)?$/.test(s) ? { deger: s } : { olculemedi: `yangın sınıfı biçimi tanınmadı: "${String(h ?? '').slice(0, 30)}"` } },
  metin: (h) => { const s = String(h ?? '').toLowerCase().replace(/\u0307/g, '').replace(/\s+/g, ''); return s ? { deger: s } : { olculemedi: 'boş metin' } },
  /** Yalıtım/koruma sınıfı: Roman rakam (I, II, III) ya da B/F/H; "sınıf II", "Class F", "I (topraklama gerekli)" → değer. Kavram (koruma/yalıtım) değerden türer. */
  yalitim: (h) => {
    const s = String(h ?? '').replace(/\u00a0/g, ' ').trim()
    const m = s.match(/^(?:s[ıiİI]n[ıiİI]f|class)?\s*(III|II|I|B|F|H)\b/i)
    if (!m) return { olculemedi: `yalıtım/koruma sınıfı tanınmadı: "${s.slice(0, 40)}"` }
    const v = m[1].toUpperCase()
    return { deger: v, kavram: /^[IV]+$/.test(v) ? 'electrical_protection_class' : 'insulation_class' }
  },
  /** Filtre: sınıf kodları kümesi (G2-G4, M5-M6, F7-F9). "ISO Coarse > %80 (G3), yıkanabilir" → G3; "ePM10 %50 (M5) + Coarse %30 (G3)" → G3+M5. */
  filtre: (h) => {
    const kodlar = [...new Set(String(h ?? '').toUpperCase().match(/\b(?:G[1-4]|M[5-6]|F[5-9])\b/g) ?? [])].sort()
    return kodlar.length ? { deger: kodlar.join('+') } : { olculemedi: `filtre sınıfı kodu yok: "${String(h ?? '').slice(0, 40)}"` }
  },
  /**
   * ATEX: bölge (Zone/Bölge N, çok haneli), kategori (2G, 3D; "2G/D" iki belirteç; "3 G" boşluklu) belirteç kümesi. Roman "Zone II" bölge sayılmaz (grup işareti).
   * T sıcaklık sınıfı (T3/T4) karşılaştırılmaz.
   */
  atex: (h) => {
    const s = String(h ?? '')
    const t = new Set()
    for (const m of s.matchAll(/(?:zone|b[öo]lge)\s*(\d{1,2})\b/gi)) t.add(`zone${m[1]}`)
    for (const m of s.matchAll(/\b(\d)\s?([GD])(?:\s*\/\s*([GD]))?\b/gi)) { t.add(`kat${m[1]}${m[2].toUpperCase()}`); if (m[3]) t.add(`kat${m[1]}${m[3].toUpperCase()}`) }
    return t.size ? { deger: [...t].sort().join('+'), belirtec: t } : { olculemedi: `ATEX belirteci yok: "${s.slice(0, 40)}"` }
  },
}

/**
 * Ham föy girdisini ([değer, birim]) eşleme kuralına göre ayrıştırır.
 * @returns {{ deger?: number|string, birim?: string, olculemedi?: string, alt?: number, aralik?: boolean, kavram?: string, belirtec?: Set<string>, harfler?: Record<string, number> }}
 */
export function foyAyristir(anahtar, girdi) {
  const kural = ALAN_ESLEME[anahtar]
  if (!kural) return { olculemedi: `eşleme tablosunda yok: ${anahtar}` }
  if (!Array.isArray(girdi) || girdi.length < 1 || bosMu(girdi[0])) return { olculemedi: 'föy girdisi boş' }
  const [ham, birim = ''] = girdi
  if (kural.ozel === 'olcu') return olcuAyristir(ham, birim)
  if (kural.tip === 'metin') {
    const r = NORMAL[kural.norm](ham)
    return r.olculemedi ? r : { ...r, birim }
  }
  const r = kural.ust ? sicaklikAyristir(ham) : sayiAyristir(ham)
  if (r.olculemedi) return r
  if (!(birim in FAKTOR) && birim !== '') return { olculemedi: `birim tanınmadı: "${birim}"` }
  return { ...r, birim }
}

/** Ölçü harf biçimi: "A 156 · B 123 · C 25 · ØD 97" → { A:156, B:123, C:25, D:97 }. Tekrarlı harf, "tip A ·" öneki, "A × B × C" ve "a / b / c" sırası ölçülemedi. */
export function olcuAyristir(ham, birim) {
  const s = String(ham ?? '').trim()
  const parcalar = s.split(/\s*·\s*/)
  const harfler = {}
  for (const p of parcalar) {
    const m = p.match(/^Ø?([A-Z])\s*(\d+(?:[.,]\d+)?)$/)
    if (!m) return { olculemedi: s.includes('×') || s.includes('/') ? 'ölçü sırası (uzunluk × genişlik × yükseklik) föyde yazılı değil' : `ölçü biçimi tanınmadı: "${s.slice(0, 40)}"` }
    if (m[1] in harfler) return { olculemedi: `ölçü harfi tekrarlı: ${m[1]}` }
    harfler[m[1]] = Number(m[2].replace(',', '.'))
  }
  return { deger: null, harfler, birim }
}

/** Föy değerini canlı alanın birimine çevirir (kW ↔ W); birim farkı tanımsızsa null (ölçülemedi). */
export function birimCevir(deger, kaynakBirim, hedefBirim) {
  if (kaynakBirim === hedefBirim || kaynakBirim === '' || hedefBirim === '') return deger
  const a = FAKTOR[kaynakBirim]; const b = FAKTOR[hedefBirim]
  if (a == null || b == null) return null
  const guc = new Set(['W', 'kW']); const uzun = new Set(['mm', 'cm', 'm'])
  const ayniOlcu = (guc.has(kaynakBirim) && guc.has(hedefBirim)) || (uzun.has(kaynakBirim) && uzun.has(hedefBirim))
  return ayniOlcu ? (deger * a) / b : null
}

/** Canlı/UnoPIM nesnesindeki bir alan değerini aynı normallerle okur; { deger } | { bos } | { olculemedi }. */
export function tarafOku(nesne, kural, alan, birim) {
  const ham = nesne?.[alan]
  if (bosMu(ham)) return { bos: true }
  if (kural.tip === 'sayi') {
    const r = kural.ust ? sicaklikAyristir(ham) : sayiAyristir(ham)
    if (r.olculemedi) return { olculemedi: `${alan}: ${r.olculemedi}` }
    // UnoPIM nesnesi kendi birimini taşır: canlı alanın birimine çevrilir, çevrilemezse ölçülemedi
    if (r.birim && birim && r.birim !== birim) {
      const c = birimCevir(r.deger, r.birim, birim)
      return c == null ? { olculemedi: `${alan}: birim ${r.birim} → ${birim} çevrilemedi` } : { deger: c, alan, birim }
    }
    return { deger: r.deger, alan, birim }
  }
  const r = NORMAL[kural.norm](ham)
  return r.olculemedi ? { olculemedi: `${alan}: ${r.olculemedi}` } : { ...r, alan, birim }
}

/** Sayı alanı (UnoPIM nesnesi dahil) okur: null = boş, undefined = ayrıştırılamadı. */
const sayiOku = (nesne, alan) => { const h = nesne?.[alan]; if (bosMu(h)) return null; const r = sayiAyristir(h); return r.olculemedi ? undefined : r.deger }

const metinAyni = (f, c, kural) => {
  if (kural.norm === 'atex') return [...f.belirtec].every((b) => c.belirtec?.has(b))
  return f.deger === c.deger
}

/** Sıcaklık: sayfa kuralını (min+max çalışma çifti, yoksa ortam/en yüksek) izler. */
function sicaklikTaraf(foy, nesne) {
  const minOp = sayiOku(nesne, 'min_operating_temperature_c'); const maxOp = sayiOku(nesne, 'max_operating_temperature_c'); const amb = sayiOku(nesne, 'max_ambient_temp_c')
  if ([minOp, maxOp, amb].includes(undefined)) return { durum: 'olculemedi', neden: 'canlı sıcaklık alanı sayıya çevrilemedi' }
  const ayni = (a, b) => sayiAyni(a, '°C', b, '°C') === true
  if (foy.aralik) {
    if (minOp != null && maxOp != null) return { durum: ayni(foy.alt, minOp) && ayni(foy.deger, maxOp) ? 'ayni' : 'farkli', alan: 'min+max_operating_temperature_c', deger: `${minOp}/${maxOp}` }
    const u = maxOp ?? amb
    if (u == null) return minOp != null ? { durum: 'olculemedi', neden: 'canlıda yalnız en düşük çalışma sıcaklığı dolu' } : { durum: 'bos' }
    return { durum: ayni(foy.deger, u) ? 'ayni' : 'farkli', alan: maxOp != null ? 'max_operating_temperature_c' : 'max_ambient_temp_c', deger: u, kismi: true } // alt sınırın canlı karşılığı boş: karşılaştırılmadı
  }
  const adaylar = [amb, maxOp].filter((x) => x != null)
  if (!adaylar.length) return { durum: 'bos' }
  const tutan = adaylar.find((x) => ayni(foy.deger, x))
  return tutan != null ? { durum: 'ayni', alan: tutan === amb ? 'max_ambient_temp_c' : 'max_operating_temperature_c', deger: tutan } : { durum: 'farkli', alan: amb != null ? 'max_ambient_temp_c' : 'max_operating_temperature_c', deger: adaylar[0] }
}

/** Hava hızı: sayfa min ve max birlikte doluysa aralık yazar; föy tek değerdir, karşılaştırılamaz. */
function havaHiziTaraf(foy, nesne) {
  const mx = sayiOku(nesne, 'airflow_speed_max_ms'); const mn = sayiOku(nesne, 'airflow_speed_min_ms')
  if (mx === undefined || mn === undefined) return { durum: 'olculemedi', neden: 'canlı hava hızı sayıya çevrilemedi' }
  if (mx != null && mn != null && mx !== mn) return { durum: 'olculemedi', neden: `sayfa ${mn}–${mx} m/s aralığı gösterir; föy tek değer (${foy.deger}): karşılaştırılamaz` }
  const u = mx ?? mn
  if (u == null) return { durum: 'bos' }
  return { durum: sayiAyni(foy.deger, 'm/s', u, 'm/s') ? 'ayni' : 'farkli', alan: mx != null ? 'airflow_speed_max_ms' : 'airflow_speed_min_ms', deger: u }
}

function gerilimTaraf(foy, nesne) {
  const g = gerilimOku(nesne)
  if (g.olculemedi) return { durum: 'olculemedi', neden: g.olculemedi }
  if (g.bos) return { durum: 'bos' }
  if (g.aralik) {
    const [a, b] = g.aralik
    return { durum: foy.deger === a || foy.deger === b ? 'ayni' : 'farkli', alan: 'min+max_voltage_v', deger: `${a}-${b}`, kismi: true } // föy tek sayı, sayfa aralık gösterir
  }
  return { durum: sayiAyni(foy.deger, 'V', g.nokta, 'V') ? 'ayni' : 'farkli', alan: 'voltage_v', deger: g.nokta }
}

/** Ölçü harfleri: size_x_mm alanlarıyla; canlıda dolu olan her harf aynı olmalı, hiç harf dolu değilse boş. */
function olcuTaraf(foy, nesne) {
  let karsilastirilan = 0
  let fark = false
  for (const [harf, d] of Object.entries(foy.harfler)) {
    const c = sayiOku(nesne, `size_${harf.toLowerCase()}_mm`)
    if (c === undefined) return { durum: 'olculemedi', neden: `size_${harf.toLowerCase()}_mm sayıya çevrilemedi` }
    if (c == null) continue
    karsilastirilan++
    if (sayiAyni(d, 'mm', c, 'mm') !== true) fark = true
  }
  if (!karsilastirilan) return { durum: 'bos' }
  return { durum: fark ? 'farkli' : 'ayni', alan: 'size_*_mm', deger: `${karsilastirilan}/${Object.keys(foy.harfler).length} harf`, kismi: karsilastirilan < Object.keys(foy.harfler).length }
}

/** Taraf (canlı ya da UnoPIM) için durum: ayni / farkli / bos / olculemedi / sku_yok + eşleşen alan ve işaretler. */
export function tarafDurumu(foy, nesne, kural) {
  if (nesne == null) return { durum: 'sku_yok' }
  if (foy.olculemedi) return { durum: 'olculemedi', neden: foy.olculemedi }
  if (kural.ozel === 'sicaklik') return sicaklikTaraf(foy, nesne)
  if (kural.ozel === 'havaHizi') return havaHiziTaraf(foy, nesne)
  if (kural.ozel === 'olcu') return olcuTaraf(foy, nesne)
  if (kural.ozel === 'gerilim') return gerilimTaraf(foy, nesne)
  const dolu = []
  const sorunlar = []
  if (kural.ilkDolu) {
    // sayfa db listesinden ilk doluyu gösterir (atex): yalnız o karşılaştırılır
    for (const { alan } of kural.canli) {
      if (bosMu(nesne[alan])) continue
      const r = NORMAL[kural.norm](nesne[alan])
      if (r.olculemedi) return { durum: 'olculemedi', neden: `${alan}: ${r.olculemedi}` }
      const zonesiz = ![...r.belirtec].some((b) => b.startsWith('zone')) // canlı bölge yazmamışsa yalnız kategori karşılaştırılır
      const f = zonesiz ? { belirtec: new Set([...foy.belirtec].filter((b) => !b.startsWith('zone'))) } : foy
      if (zonesiz && !f.belirtec.size) return { durum: 'olculemedi', neden: 'föyde yalnız bölge var, canlıda bölge yazılı değil' }
      return { durum: metinAyni(f, r, kural) ? 'ayni' : 'farkli', alan, deger: nesne[alan], kismi: zonesiz && [...foy.belirtec].some((b) => b.startsWith('zone')) }
    }
    return { durum: 'bos' }
  }
  for (const { alan, birim } of kural.canli) {
    const t = tarafOku(nesne, kural, alan, birim)
    if (t.bos) continue
    if (t.olculemedi) { sorunlar.push(t.olculemedi); continue }
    dolu.push(t)
  }
  if (!dolu.length) return sorunlar.length ? { durum: 'olculemedi', neden: sorunlar.join('; ') } : { durum: 'bos' }
  const eslesen = dolu.find((t) => (kural.tip === 'metin' ? metinAyni(foy, t, kural) : sayiAyni(foy.deger, foy.birim, t.deger, t.birim) === true))
  // Birincil alan: sözlükteki ilk DOLU canlı alan (ürün sayfası sırayla ilk doluyu gösterir). Tutan öbürüyse "farklı alan" işaretlenir (müşteri başka değer görür).
  if (eslesen) return { durum: 'ayni', alan: eslesen.alan, deger: eslesen.deger, birincil: dolu[0].alan, farkliAlan: eslesen.alan !== dolu[0].alan }
  if (kural.tip === 'sayi' && dolu.every((t) => birimCevir(foy.deger, foy.birim, t.birim) == null)) return { durum: 'olculemedi', neden: `birim çevrimi tanımsız: ${foy.birim} → ${dolu[0].birim}` }
  return { durum: 'farkli', alan: dolu[0].alan, deger: dolu[0].deger }
}

/**
 * Föy + kart-dili satırlarından (sku, anahtar) → ayrıştırılmış prototip değeri. Föy kart-dilinden önce gelir (kurallar.mjs gosterilenKume sırası).
 * Zaten ölçülen alanların föy anahtarları dışarıda kalır. `besleme` iki alt kurala ayrılır. Föy ile kart-dili çakışması ve atlananlar ayrıca sayılır (foyCakismalari, atlananSayilari).
 * @returns {{sku:string, anahtar:string, foy:object, ham:string, kaynak:'foy'|'kart'}[]}
 */
export function foyHucreleri(teknikDegerler, kartDili) {
  const cikti = []
  const gorulen = new Set()
  const ekle = (sku, anahtar, girdi, kaynak) => {
    const k = `${sku}|${anahtar}`
    if (gorulen.has(k)) return
    gorulen.add(k)
    cikti.push({ sku, anahtar, foy: foyAyristir(anahtar, girdi), ham: JSON.stringify(girdi), kaynak })
  }
  for (const [sku, alanlar] of Object.entries(teknikDegerler?.d ?? {})) {
    for (const [anahtar, girdi] of Object.entries(alanlar ?? {})) {
      if (ZATEN_OLCULEN.has(anahtar)) continue
      if (anahtar === 'besleme') { besleme(cikti, gorulen, sku, girdi); continue }
      ekle(sku, anahtar, girdi, 'foy')
    }
  }
  for (const nesne of kartNesneleri(kartDili)) {
    for (const [anahtar, girdi] of Object.entries(nesne.n)) {
      if (ZATEN_OLCULEN.has(anahtar) || KART_ATLANAN.has(anahtar) || !ALAN_ESLEME[anahtar]) continue
      ekle(nesne.sku, anahtar, girdi, 'kart')
    }
  }
  return cikti
}

/** Kart-dili model satırlarının (sku, nesne) listesi: satır[1] = sku, satır[9] = föy benzeri alan nesnesi. */
function kartNesneleri(kartDili) {
  const liste = []
  for (const grup of Object.values(kartDili?.dal ?? {})) {
    for (const seri of Object.values(grup ?? {})) {
      for (const satir of seri ?? []) {
        const sku = satir?.[1]; const n = satir?.[9]
        if (sku && n && typeof n === 'object') liste.push({ sku, n })
      }
    }
  }
  return liste
}

/** Föy ve kart-dilinde AYNI (sku, alan) için farklı değer: sessiz kalmasın, ayrıca listelenir (föy kazanır, kart-dili ikinci). */
export function foyCakismalari(teknikDegerler, kartDili) {
  const cikti = []
  const foyler = teknikDegerler?.d ?? {}
  const goruldu = new Set()
  for (const { sku, n } of kartNesneleri(kartDili)) {
    for (const [anahtar, girdi] of Object.entries(n)) {
      if (ZATEN_OLCULEN.has(anahtar) || KART_ATLANAN.has(anahtar) || !ALAN_ESLEME[anahtar]) continue
      const f = foyler[sku]?.[anahtar]
      const k = `${sku}|${anahtar}`
      if (f == null || goruldu.has(k)) continue
      goruldu.add(k)
      const a = foyAyristir(anahtar, f); const b = foyAyristir(anahtar, girdi)
      if (a.olculemedi || b.olculemedi) continue
      if (!ayniDeger(a.deger, b.deger) || a.birim !== b.birim) cikti.push({ sku, anahtar, foy: f, kart: girdi })
    }
  }
  return cikti
}

/** Karşılaştırmaya girmeyen kart-dili anahtarları ve zaten ölçülenler (sayıyla raporlanır, sessiz atlama yok). */
export function atlananSayilari(teknikDegerler, kartDili) {
  const say = { zatenOlculenFoy: 0, zatenOlculenKart: 0, kartAtlanan: {}, kartEslemesiz: {} }
  for (const alanlar of Object.values(teknikDegerler?.d ?? {})) for (const a of Object.keys(alanlar ?? {})) if (ZATEN_OLCULEN.has(a)) say.zatenOlculenFoy++
  for (const { n } of kartNesneleri(kartDili)) {
    for (const a of Object.keys(n)) {
      if (ZATEN_OLCULEN.has(a)) say.zatenOlculenKart++
      else if (KART_ATLANAN.has(a)) say.kartAtlanan[a] = (say.kartAtlanan[a] ?? 0) + 1
      else if (!ALAN_ESLEME[a]) say.kartEslemesiz[a] = (say.kartEslemesiz[a] ?? 0) + 1
    }
  }
  return say
}

/** BAĞIMSIZ beklenen hücre sayısı (toplam kapısı için): foyHucreleri'nden ayrı, ham dosyadan sayar. */
export function beklenenHucreSayisi(teknikDegerler, kartDili) {
  const anahtarlar = new Set()
  for (const [sku, alanlar] of Object.entries(teknikDegerler?.d ?? {})) {
    for (const a of Object.keys(alanlar ?? {})) {
      if (ZATEN_OLCULEN.has(a)) continue
      if (a === 'besleme') { anahtarlar.add(`${sku}|besleme_gerilim`); anahtarlar.add(`${sku}|besleme_frekans`) } else anahtarlar.add(`${sku}|${a}`)
    }
  }
  for (const { sku, n } of kartNesneleri(kartDili)) for (const a of Object.keys(n)) if (!ZATEN_OLCULEN.has(a) && !KART_ATLANAN.has(a) && a in ALAN_ESLEME) anahtarlar.add(`${sku}|${a}`)
  return anahtarlar.size
}

/**
 * Besleme metni: tüm tire/eksi/üç nokta işaretleri normalleştirilir; TÜM gerilim aralıkları ve noktaları toplanır ("230-400 V ya da 400-690 V");
 * frekans "50 Hz", "50/60 Hz", "50–60 Hz" kümesidir. "220/380 · 240/415 V" gibi çift gerilim çifti hangi gerilimin kastedildiği belirsiz → belirsiz.
 */
export function beslemeAyristir(metin) {
  const s = String(metin ?? '').replace(/\u00a0/g, ' ').replace(/[−–—…]/g, '-')
  const frekans = new Set()
  for (const m of s.matchAll(/(\d+)\s*(?:[-/]\s*(\d+))?\s*Hz/gi)) { frekans.add(Number(m[1])); if (m[2]) frekans.add(Number(m[2])) }
  const v = s.replace(/\d+\s*(?:[-/]\s*\d+)?\s*Hz/gi, ' ').replace(/\d+(?:[.,]\d+)?\s*A(?![A-Za-z])/g, ' ').replace(/\d+\s*kutup/gi, ' ')
  const f = [...frekans].sort((a, b) => a - b)
  if (!/\d\s*V\b/i.test(v)) return { noktalar: [], araliklar: [], frekans: f, belirsiz: null }
  if (/\d+\/\d+[^·]*·\s*\d+\/\d+/.test(v)) return { noktalar: [], araliklar: [], frekans: f, belirsiz: 'çift gerilim çifti (hangi gerilim kastedildiği belirsiz)' }
  const araliklar = [...v.matchAll(/(\d+)\s*-\s*(\d+)/g)].map((m) => [Math.min(Number(m[1]), Number(m[2])), Math.max(Number(m[1]), Number(m[2]))])
  const kalan = v.replace(/(\d+)\s*-\s*(\d+)/g, ' ')
  const noktalar = [...new Set([...kalan.matchAll(/\d+/g)].map((m) => Number(m[0])).filter((n) => n >= 5))]
  return { noktalar, araliklar, frekans: f, belirsiz: null }
}

function besleme(cikti, gorulen, sku, girdi) {
  const metin = Array.isArray(girdi) ? girdi[0] : null
  const p = beslemeAyristir(metin)
  const ham = JSON.stringify(girdi)
  const k1 = `${sku}|besleme_gerilim`; const k2 = `${sku}|besleme_frekans`
  if (!gorulen.has(k1)) {
    gorulen.add(k1)
    const foy = p.belirsiz ? { olculemedi: p.belirsiz } : p.noktalar.length || p.araliklar.length ? { deger: null, gerilimNoktalari: p.noktalar, gerilimAraliklari: p.araliklar } : { olculemedi: `besleme metninde gerilim yok ya da belirsiz: "${String(metin ?? '').slice(0, 40)}"` }
    cikti.push({ sku, anahtar: 'besleme_gerilim', foy, ham, kaynak: 'foy' })
  }
  if (!gorulen.has(k2)) {
    gorulen.add(k2)
    const foy = p.frekans.length ? { deger: null, frekanslar: p.frekans } : { olculemedi: `besleme metninde frekans yok: "${String(metin ?? '').slice(0, 40)}"` }
    cikti.push({ sku, anahtar: 'besleme_frekans', foy, ham, kaynak: 'foy' })
  }
}

/**
 * Sayfanın gerilim kuralı (model-sayfasi.ts, gerilim-araligi.ts): voltage_v doluysa o; boşsa min_voltage_v ve max_voltage_v İKİSİ de dolu ise "min–max V";
 * yalnız biri doluysa o tek sayı. Dönüş: { nokta } | { aralik: [a, b] } | { bos: true } | { olculemedi }.
 */
export function gerilimOku(nesne) {
  const v = sayiOku(nesne, 'voltage_v'); const mn = sayiOku(nesne, 'min_voltage_v'); const mx = sayiOku(nesne, 'max_voltage_v')
  if (v === undefined || mn === undefined || mx === undefined) return { olculemedi: 'gerilim alanı sayıya çevrilemedi' }
  if (v) return { nokta: v }
  if (mn && mx) return mn === mx ? { nokta: mn } : { aralik: [Math.min(mn, mx), Math.max(mn, mx)] }
  const tek = mn || mx
  return tek ? { nokta: tek } : { bos: true }
}

/** Besleme alt kuralları için taraf durumu: ürün sayfası yalnız voltage_v (boşsa min/max çifti) ve frequency_hz(+alt) gösterir. */
function beslemeTaraf(h, nesne) {
  if (nesne == null) return { durum: 'sku_yok' }
  if (h.foy.olculemedi) return { durum: 'olculemedi', neden: h.foy.olculemedi }
  if (h.anahtar === 'besleme_gerilim') {
    const g = gerilimOku(nesne)
    if (g.olculemedi) return { durum: 'olculemedi', neden: g.olculemedi }
    if (g.bos) return { durum: 'bos' }
    const parca = h.foy.gerilimNoktalari.length + h.foy.gerilimAraliklari.length
    if (g.aralik) {
      // voltage_v boş, sayfa min/max çiftinden "min–max V" yazar (KTL-354 ek): föy aralığı AYNEN bu çift olmalı; nokta/üst-alt tek başına aynı sayılmaz
      const [a, b] = g.aralik
      const ayni = h.foy.gerilimAraliklari.some(([x, y]) => x === a && y === b) || (h.foy.gerilimNoktalari.includes(a) && h.foy.gerilimNoktalari.includes(b))
      return { durum: ayni ? 'ayni' : 'farkli', alan: 'min+max_voltage_v', deger: `${a}-${b}`, kismi: parca > 1 }
    }
    const v = g.nokta
    const nokta = h.foy.gerilimNoktalari.includes(v)
    const aralikta = h.foy.gerilimAraliklari.some(([a, b]) => v >= a && v <= b)
    return { durum: nokta || aralikta ? 'ayni' : 'farkli', alan: 'voltage_v', deger: v, aralikta: aralikta && !nokta, kismi: parca > 1 } // sayfa yalnız voltage_v gösterir: föydeki öbür gerilim görünmez
  }
  const f1 = sayiOku(nesne, 'frequency_hz'); const f2 = sayiOku(nesne, 'frequency_alt_hz')
  if (f1 === undefined || f2 === undefined) return { durum: 'olculemedi', neden: 'frequency_hz sayıya çevrilemedi' }
  if (f1 === null) return { durum: 'bos' }
  const canli = [f1, f2].filter((x) => x != null).sort((a, b) => a - b)
  const foy = [...h.foy.frekanslar].sort((a, b) => a - b)
  return { durum: canli.length === foy.length && canli.every((x, i) => x === foy[i]) ? 'ayni' : 'farkli', alan: 'frequency_hz', deger: canli.join('/') }
}

/** OPS-936 mantığı: durum çifti (canlı, UnoPIM) → hüküm. */
export function hukum(canli, unopim) {
  if (canli.durum === 'sku_yok') return 'sku_yok'
  if (canli.durum === 'olculemedi') return 'olculemedi'
  if (canli.durum === 'ayni') return 'ayni'
  if (canli.durum === 'bos') return unopim.durum === 'bos' || unopim.durum === 'sku_yok' ? 'ikisi_bos' : 'canli_bos'
  // canlı farklı
  if (unopim.durum === 'ayni') return 'paket_adayi'
  if (unopim.durum === 'bos' || unopim.durum === 'sku_yok' || unopim.durum === 'olculemedi') return 'elle_bak'
  // UnoPIM de prototipten farklı: ikisi aynı değerdeyse prototip yanlış
  return canli.deger != null && unopim.deger != null && ayniDeger(canli.deger, unopim.deger) ? 'prototip_duzelt' : 'elle_bak'
}

/**
 * Üçlü alan karşılaştırması. `unopim` ve `canli`: Map<sku, nesne>.
 * @returns {object[]} her satır: { sku, anahtar, kaynak, ham, prototip, canli, unopim, durum (canlı), unopimDurum, hukum, neden, farkliAlan, kismi }
 */
export function alanKarsilastir(hucreler, unopim, canli) {
  return hucreler.map((h) => {
    const kural = ALAN_ESLEME[h.anahtar]
    const taraf = (nesne) => (h.anahtar.startsWith('besleme_') ? beslemeTaraf(h, nesne) : tarafDurumu(h.foy, nesne, kural))
    const c = taraf(canli.get(h.sku)); const u = taraf(unopim.get(h.sku))
    const neden = h.foy.olculemedi ?? c.neden ?? null
    return {
      sku: h.sku, anahtar: h.anahtar, kaynak: h.kaynak, ham: h.ham,
      prototip: h.foy.deger ?? h.foy.gerilimNoktalari ?? h.foy.frekanslar ?? h.foy.harfler ?? null,
      canli: c.deger ?? null, canliAlan: c.alan ?? null, unopim: u.deger ?? null,
      farkliAlan: Boolean(c.farkliAlan), birincilAlan: c.birincil ?? null, kismi: Boolean(c.kismi),
      durum: c.durum, unopimDurum: u.durum, hukum: hukum(c, u), neden, aralik: Boolean(h.foy.aralik || h.foy.alt != null || c.aralikta),
    }
  })
}

/** Alan başına özet: { anahtar: { toplam, ayni, farkli, bos, olculemedi, sku_yok, farkliAlan, kismi, aralikta, hukum:{...}, ornek:{farkli:[…10], bos:[…10], olculemedi:[…10]} } }. */
export function alanOzetle(satirlar, ornekSayisi = 10) {
  const ozet = {}
  for (const s of satirlar) {
    const o = (ozet[s.anahtar] ??= { toplam: 0, ayni: 0, farkli: 0, bos: 0, olculemedi: 0, sku_yok: 0, farkliAlan: 0, kismi: 0, aralikta: 0, hukum: Object.fromEntries(HUKUM.map((h) => [h, 0])), ornek: { farkli: [], bos: [], olculemedi: [] } })
    o.toplam++; o[s.durum]++; o.hukum[s.hukum]++
    if (s.farkliAlan) o.farkliAlan++
    if (s.kismi) o.kismi++
    if (s.aralik && s.durum === 'ayni') o.aralikta++
    if (s.durum === 'farkli' && o.ornek.farkli.length < ornekSayisi) o.ornek.farkli.push({ sku: s.sku, prototip: s.prototip, canli: s.canli, unopim: s.unopim, hukum: s.hukum, ham: s.ham })
    if (s.durum === 'bos' && o.ornek.bos.length < ornekSayisi) o.ornek.bos.push({ sku: s.sku, prototip: s.prototip, ham: s.ham })
    if (s.durum === 'olculemedi' && o.ornek.olculemedi.length < ornekSayisi) o.ornek.olculemedi.push({ sku: s.sku, neden: s.neden, ham: s.ham })
  }
  return ozet
}

/** Toplam kapısı: her satır tam bir duruma düşmeli, toplam alan başına tutmalı ve BAĞIMSIZ beklenen hücre sayısıyla eşit olmalı. İhlal listesi döner. */
export function alanToplamKontrol(ozet, satirSayisi, beklenen = satirSayisi) {
  const ihlal = []
  let genel = 0
  for (const [a, o] of Object.entries(ozet)) {
    const t = o.ayni + o.farkli + o.bos + o.olculemedi + o.sku_yok
    if (t !== o.toplam) ihlal.push(`${a}: durum toplamı ${t} ≠ satır ${o.toplam}`)
    genel += o.toplam
  }
  if (genel !== satirSayisi) ihlal.push(`alan toplamı ${genel} ≠ karşılaştırılan satır ${satirSayisi}`)
  if (satirSayisi !== beklenen) ihlal.push(`karşılaştırılan satır ${satirSayisi} ≠ ham dosyadan bağımsız sayılan ${beklenen}`)
  return ihlal
}

/** Alan başına bozma kapısı: temizde "aynı" olan her alan bozulunca aynı kaybetmeli, yoksa o alanın kontrolü kördür. */
export function alanBozmaKorlari(temizOzet, bozukOzet) {
  const kor = []
  for (const [a, o] of Object.entries(temizOzet)) if (o.ayni > 0 && (bozukOzet[a]?.ayni ?? 0) >= o.ayni) kor.push(a)
  return kor
}

/** BOZMA: ayrıştırılmış prototip değerini bilerek bozar (sayı ×1,2+10, metin bozuk işaret). Kontrol bunu yakalamıyorsa kördür. */
export function alanBozmaUygula(hucreler) {
  return hucreler.map((h) => {
    if (h.foy.olculemedi) return h
    const f = { ...h.foy }
    if (typeof f.deger === 'number') { f.deger = f.deger * 1.2 + 10; if (f.alt != null) f.alt = f.alt * 1.2 + 10 }
    else if (typeof f.deger === 'string') f.deger = `${f.deger}!bozuk`
    if (f.belirtec) f.belirtec = new Set([...f.belirtec, 'zone99'])
    if (f.gerilimNoktalari) f.gerilimNoktalari = f.gerilimNoktalari.map((x) => x * 1.2 + 10)
    if (f.gerilimAraliklari) f.gerilimAraliklari = f.gerilimAraliklari.map((r) => r.map((x) => x * 1.2 + 1000))
    if (f.frekanslar) f.frekanslar = f.frekanslar.map((x) => x * 1.2 + 10)
    if (f.harfler) f.harfler = Object.fromEntries(Object.entries(f.harfler).map(([k, x]) => [k, x * 1.2 + 10]))
    return { ...h, foy: f }
  })
}
