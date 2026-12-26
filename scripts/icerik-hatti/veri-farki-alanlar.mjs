/**
 * KTL-354 · FARK ÜRETİCİ ALAN GENİŞLEMESİ: prototip föy/kart metni ↔ UnoPIM ↔ canlı `katalog_model.teknik`, müşterinin ürün sayfasında gördüğü
 * öbür teknik alanlar (ağırlık, çap, IP, faz, gerilim, güç, sıcaklık, atex, filtre ...). Bugüne dek yalnız yedi alan ölçülüyordu (veri-farki-kurallar.mjs).
 * SAF modül: dosya, ağ, veritabanı yok; CLI `veri-farki-uret.mjs --alanlar` girdileri okuyup buraya verir; vitest bozma testiyle kilitler.
 *
 * Eşleme kaynağı: apps/site/lib/katalog/sayfa/teknik-alanlar.json (prototip alan sözlüğü, `db` anahtarları); sözlükte karşılığı olmayan ya da biçimi belirsiz
 * satır "ölçülemedi" sınıfına düşer, SESSİZCE ATLANMAZ (neden yazılı). Bu modül hiçbir yere yazmaz.
 *
 * Durum (canlı ve UnoPIM tarafı için ayrı): ayni · farkli · bos (prototipte dolu, o tarafta boş) · olculemedi (ayrıştırılamadı ya da eşleme belirsiz) · sku_yok.
 * Hüküm (OPS-936 kuralı, veri-farki-kurallar.mjs `paketSatirlari` ile aynı mantık): UnoPIM = prototip ve canlı farklı → paket adayı; canlı = UnoPIM ve prototip farklı →
 * prototip düzeltmesi (canlıya dokunulmaz); üçü de birbirinden farklı → elle bakılacak; yalnız birinde değer → doldurma adayı (bu iş KTL-280/295'te kapandı, burada yalnız sayılır).
 */

import { beslemeGerilimleri } from './veri-farki-kurallar.mjs'

/** Daha önce ölçülen yedi alanın föy anahtarları: burada tekrar ölçülmez. */
export const ZATEN_OLCULEN = new Set(['debi', 'basinc', 'ses', 'devir', 'akim'])

const FAKTOR = { W: 1, kW: 1000, mm: 1, cm: 10, m: 1000, kg: 1, V: 1, A: 1, '%': 1, saat: 1, 'm/s': 1, l: 1, 'dB(A)': 1, 'l/24 h': 1, 'kWh/m²·yıl': 1, '°C': 1, '': 1 }

/**
 * Föy anahtarı → canlı alan eşlemesi. `canli`: [{alan, birim}] (birim canlı alan adındaki birim; föy değeri bu birime çevrilir).
 * tip: 'sayi' | 'metin'. `ayristir`: ham [değer, birim] → { deger } | { olculemedi: sebep } (saf işlev, aşağıda).
 */
export const ALAN_ESLEME = {
  agirlik: { canli: [{ alan: 'weight_kg', birim: 'kg' }], tip: 'sayi' },
  cap: { canli: [{ alan: 'diameter_mm', birim: 'mm' }], tip: 'sayi' },
  pervane: { canli: [{ alan: 'blade_diameter_mm', birim: 'mm' }], tip: 'sayi' },
  guc: { canli: [{ alan: 'max_absorbed_power_w', birim: 'W' }, { alan: 'rated_power_w', birim: 'W' }], tip: 'sayi', coklu: true },
  motorGucu: { canli: [{ alan: 'permissible_motor_power_w', birim: 'W' }], tip: 'sayi' },
  cikisAkim: { canli: [{ alan: 'rated_output_current_a', birim: 'A' }], tip: 'sayi' },
  gerilim: { canli: [{ alan: 'voltage_v', birim: 'V' }], tip: 'sayi' },
  kutup: { canli: [{ alan: 'motor_poles', birim: '' }], tip: 'sayi' },
  sec: { canli: [{ alan: 'sec_kwh_m2_yil', birim: 'kWh/m²·yıl' }], tip: 'sayi' },
  sesLw: { canli: [{ alan: 'noise_lwa_db', birim: 'dB(A)' }], tip: 'sayi' },
  havaHizi: { canli: [{ alan: 'airflow_speed_max_ms', birim: 'm/s' }], tip: 'sayi' },
  nemAlma: { canli: [{ alan: 'humidity_removed_l_24h', birim: 'l/24 h' }], tip: 'sayi' },
  esanjor: { canli: [{ alan: 'thermal_efficiency_pct', birim: '%' }], tip: 'sayi' },
  tank: { canli: [{ alan: 'tank_capacity_l', birim: 'l' }], tip: 'sayi' },
  omur: { canli: [{ alan: 'motor_life_h', birim: 'saat' }], tip: 'sayi' },
  isitma: { canli: [{ alan: 'heating_capacity_kw', birim: 'kW' }, { alan: 'heating_power_w', birim: 'W' }], tip: 'sayi', coklu: true },
  /** Sıcaklık: tek sayı ya da "alt / üst" aralığı; sözlükteki tek alan max_ambient_temp_c ÜST sınırdır, alt sınırın sözlükte karşı alanı yok (karşılaştırılmaz, satırda yazılı). */
  sicaklik: { canli: [{ alan: 'max_ambient_temp_c', birim: '°C' }], tip: 'sayi', ust: true },
  ip: { canli: [{ alan: 'ip_rating', birim: '' }], tip: 'metin', norm: 'ip' },
  faz: { canli: [{ alan: 'phase', birim: '' }], tip: 'metin', norm: 'faz' },
  /** `yalitim` föy satırı iki ayrı kavramı taşır: I/II/III koruma sınıfı (canlı electrical_protection_class), B/F/H yalıtım sınıfı (canlı insulation_class). */
  yalitim: { canli: [{ alan: 'insulation_class', birim: '' }, { alan: 'electrical_protection_class', birim: '' }], tip: 'metin', norm: 'yalitim', ayir: true },
  yangin: { canli: [{ alan: 'fire_rating', birim: '' }], tip: 'metin', norm: 'yangin' },
  filtre: { canli: [{ alan: 'filter_classes', birim: '' }], tip: 'metin', norm: 'filtre' },
  atex: { canli: [{ alan: 'atex_marking', birim: '' }, { alan: 'atex_zone', birim: '' }], tip: 'metin', norm: 'atex', birlesik: true },
  montaj: { canli: [{ alan: 'mounting_height_text', birim: '' }], tip: 'metin', norm: 'metin' },
  /** Ölçüler: "A × B × C" sırası (uzunluk/genişlik/yükseklik) föyde yazılı değil, sözlükte karşı alan yok: ölçülemedi (neden satırda). */
  olcu: { canli: [], tip: 'sayi', olculemez: 'ölçü sırası (uzunluk × genişlik × yükseklik) föyde yazılı değil ve sözlükte karşı alan yok' },
}

/** Tek gerilim/frekans için besleme alt kuralları (föy `besleme` satırı). */
export const BESLEME_ALANLARI = [
  { kural: 'besleme_gerilim', canli: 'voltage_v' },
  { kural: 'besleme_frekans', canli: 'frequency_hz', yedek: 'frequency_alt_hz' },
]

export const DURUM = ['ayni', 'farkli', 'bos', 'olculemedi', 'sku_yok']
export const HUKUM = ['ayni', 'paket_adayi', 'prototip_duzelt', 'elle_bak', 'canli_bos', 'unopim_bos', 'ikisi_bos', 'olculemedi', 'sku_yok']

const bosMu = (v) => v == null || (typeof v === 'string' && v.trim() === '')
const esit = (a, b) => a != null && b != null && Math.abs(a - b) <= Math.max(0.051, Math.abs(b) * 0.005)

/** Sayı ayrıştırma: sayı, "12,5", "−20" (Unicode eksi), birimli "12 kg". Aralık, "≥", ek açıklama, boş = ölçülemedi. */
export function sayiAyristir(ham) {
  // UnoPIM ölçü alanı: { amount: "37.0000", symbol: "kg", unit: "KILOGRAM", ... }
  if (ham && typeof ham === 'object' && 'amount' in ham) { const r = sayiAyristir(ham.amount); return r.olculemedi ? r : { ...r, birim: typeof ham.symbol === 'string' ? ham.symbol : '' } }
  if (typeof ham === 'number') return Number.isFinite(ham) ? { deger: ham } : { olculemedi: 'sayı sonlu değil' }
  if (typeof ham !== 'string') return { olculemedi: 'değer sayı ya da metin değil' }
  const s = ham.trim().replace(/[−–—]/g, '-').replace(/\s+/g, ' ')
  if (!s) return { olculemedi: 'boş metin' }
  const m = s.match(/^(-?\d+(?:[.,]\d+)?)(?:\s*[A-Za-z%°²³/.·()µ-]+(?:\s*[A-Za-z%°²³/.·()µ-]+)*)?$/)
  if (!m) return { olculemedi: `sayıya çevrilemedi: "${s.slice(0, 40)}"` }
  return { deger: Number(m[1].replace(',', '.')) }
}

/** Sıcaklık: tek sayı ya da "alt / üst", "alt … üst", "alt – üst"; üst sınır alınır, alt sınır `alt` alanında kalır. Ek açıklamalı ("80 (istek üzerine 120)") ölçülemedi. */
export function sicaklikAyristir(ham) {
  if (typeof ham === 'number' || (ham && typeof ham === 'object' && 'amount' in ham)) return sayiAyristir(ham)
  if (typeof ham !== 'string') return { olculemedi: 'değer sayı ya da metin değil' }
  const s = ham.trim().replace(/[−–—]/g, '-').replace(/…/g, '/').replace(/\s*[°º]\s*C\b/gi, '').replace(/\s+to\s+/gi, ' / ').replace(/\s+/g, ' ')
  const tek = s.match(/^[+-]?\d+(?:[.,]\d+)?$/)
  if (tek) return { deger: Number(s.replace(',', '.')) }
  const aralik = s.match(/^([+-]?\d+(?:[.,]\d+)?)\s*(?:\/|\s-\s|-(?=[+]?\d))\s*([+-]?\d+(?:[.,]\d+)?)$/) ?? s.match(/^([+-]?\d+(?:[.,]\d+)?)\s*\/\s*([+-]?\d+(?:[.,]\d+)?)$/)
  if (aralik) { const a = Number(aralik[1].replace(',', '.')); const b = Number(aralik[2].replace(',', '.')); return { deger: Math.max(a, b), alt: Math.min(a, b), aralik: true } }
  return { olculemedi: `sıcaklık biçimi tanınmadı: "${s.slice(0, 40)}"` }
}

/** Metin normalleri. Her biri { deger } ya da { olculemedi } döner. */
export const NORMAL = {
  ip: (h) => { const m = String(h ?? '').toUpperCase().replace(/\s+/g, '').match(/^IP([0-9X]{2})$/); return m ? { deger: `IP${m[1]}` } : { olculemedi: `IP biçimi tanınmadı: "${String(h ?? '').slice(0, 30)}"` } },
  faz: (h) => { const m = String(h ?? '').trim().match(/^([13])\s*~?$/); return m ? { deger: m[1] } : { olculemedi: `faz biçimi tanınmadı: "${String(h ?? '').slice(0, 30)}"` } },
  yangin: (h) => { const s = String(h ?? '').toUpperCase().replace(/\s+/g, ''); return /^F\d{3}(\/\d+)?$/.test(s) ? { deger: s } : { olculemedi: `yangın sınıfı biçimi tanınmadı: "${String(h ?? '').slice(0, 30)}"` } },
  metin: (h) => { const s = String(h ?? '').toLowerCase().replace(/\s+/g, ''); return s ? { deger: s } : { olculemedi: 'boş metin' } },
  /** Yalıtım: Roman rakam (I, II, III) koruma sınıfı; B/F/H yalıtım sınıfı. "sınıf II", "class F", "I (topraklama gerekli)" → kavram + değer. */
  yalitim: (h) => {
    const s = String(h ?? '').trim()
    const m = s.match(/^(?:s[ıi]n[ıi]f|class)?\s*(III|II|I|B|F|H)\b/i)
    if (!m) return { olculemedi: `yalıtım/koruma sınıfı tanınmadı: "${s.slice(0, 40)}"` }
    const v = m[1].toUpperCase()
    return { deger: v, kavram: /^[IV]+$/.test(v) ? 'electrical_protection_class' : 'insulation_class' }
  },
  /** Filtre: sınıf kodları kümesi (G2-G4, M5-M6, F7-F9). "ISO Coarse > %80 (G3), yıkanabilir" → G3; "ePM10 %50 (M5) + Coarse %30 (G3)" → G3+M5. */
  filtre: (h) => {
    const kodlar = [...new Set(String(h ?? '').toUpperCase().match(/\b(?:G[1-4]|M[5-6]|F[5-9])\b/g) ?? [])].sort()
    return kodlar.length ? { deger: kodlar.join('+') } : { olculemedi: `filtre sınıfı kodu yok: "${String(h ?? '').slice(0, 40)}"` }
  },
  /** ATEX: bölge (Zone/Bölge N), kategori (2G, 3D ...), işaret (II 2G ...) belirteç kümesi; föy belirteçleri canlıda bulunmalı. */
  atex: (h) => {
    const s = String(h ?? '')
    const t = new Set()
    for (const m of s.matchAll(/(?:zone|b[öo]lge)\s*(\d)/gi)) t.add(`zone${m[1]}`)
    for (const m of s.matchAll(/\b(\d[GD])\b/gi)) t.add(`kat${m[1].toUpperCase()}`)
    for (const m of s.matchAll(/\bII\s*(\d[GD])\b/g)) t.add(`kat${m[1]}`)
    return t.size ? { deger: [...t].sort().join('+'), belirtec: t } : { olculemedi: `ATEX belirteci yok: "${s.slice(0, 40)}"` }
  },
}

/**
 * Ham föy girdisini ([değer, birim]) eşleme kuralına göre ayrıştırır.
 * @returns {{ deger?: number|string, birim?: string, olculemedi?: string, alt?: number, aralik?: boolean, kavram?: string, belirtec?: Set<string> }}
 */
export function foyAyristir(anahtar, girdi) {
  const kural = ALAN_ESLEME[anahtar]
  if (!kural) return { olculemedi: `eşleme tablosunda yok: ${anahtar}` }
  if (kural.olculemez) return { olculemedi: kural.olculemez }
  if (!Array.isArray(girdi) || girdi.length < 1 || bosMu(girdi[0])) return { olculemedi: 'föy girdisi boş' }
  const [ham, birim = ''] = girdi
  if (kural.tip === 'metin') {
    const r = NORMAL[kural.norm](ham)
    return r.olculemedi ? r : { ...r, birim }
  }
  const r = kural.ust ? sicaklikAyristir(ham) : sayiAyristir(ham)
  if (r.olculemedi) return r
  if (!(birim in FAKTOR) && birim !== '') return { olculemedi: `birim tanınmadı: "${birim}"` }
  return { ...r, birim }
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

const metinAyni = (f, c, kural) => {
  if (kural.norm === 'atex') return [...f.belirtec].every((b) => c.belirtec?.has(b))
  return f.deger === c.deger
}

/** Bir taraf (canlı ya da UnoPIM) için durum: ayni / farkli / bos / olculemedi + eşleşen alan. */
export function tarafDurumu(foy, nesne, kural) {
  if (nesne == null) return { durum: 'sku_yok' }
  if (foy.olculemedi) return { durum: 'olculemedi', neden: foy.olculemedi }
  let dolu = []
  const sorunlar = []
  if (kural.birlesik) {
    // atex: marking + zone metni tek belirteç kümesinde birleşir
    const parca = kural.canli.map((c) => nesne[c.alan]).filter((v) => !bosMu(v)).join(' ')
    if (!parca) return { durum: 'bos' }
    const r = NORMAL[kural.norm](parca)
    if (r.olculemedi) return { durum: 'olculemedi', neden: `canlı: ${r.olculemedi}` }
    return metinAyni(foy, r, kural) ? { durum: 'ayni', alan: kural.canli.map((c) => c.alan).join('+'), deger: parca } : { durum: 'farkli', alan: kural.canli.map((c) => c.alan).join('+'), deger: parca }
  }
  for (const { alan, birim } of kural.canli) {
    // yalıtım: föy kavramı (koruma sınıfı ya da yalıtım sınıfı) hangi canlı alana bakacağını belirler
    if (kural.ayir && foy.kavram && alan !== foy.kavram) continue
    const t = tarafOku(nesne, kural, alan, birim)
    if (t.bos) continue
    if (t.olculemedi) { sorunlar.push(t.olculemedi); continue }
    dolu.push(t)
  }
  if (!dolu.length) return sorunlar.length ? { durum: 'olculemedi', neden: sorunlar.join('; ') } : { durum: 'bos' }
  const eslesen = dolu.find((t) => {
    if (kural.tip === 'metin') return metinAyni(foy, t, kural)
    const cevrilen = birimCevir(foy.deger, foy.birim, t.birim)
    return cevrilen != null && esit(cevrilen, t.deger)
  })
  // Birincil alan: sözlükteki ilk DOLU canlı alan (ürün sayfası sırayla ilk doluyu gösterir). Tutan öbürüyse "farklı alan" işaretlenir (müşteri başka değer görür).
  if (eslesen) return { durum: 'ayni', alan: eslesen.alan, deger: eslesen.deger, birincil: dolu[0].alan, farkliAlan: eslesen.alan !== dolu[0].alan }
  if (kural.tip === 'sayi' && dolu.every((t) => birimCevir(foy.deger, foy.birim, t.birim) == null)) return { durum: 'olculemedi', neden: `birim çevrimi tanımsız: ${foy.birim} → ${dolu[0].birim}` }
  return { durum: 'farkli', alan: dolu[0].alan, deger: dolu[0].deger }
}

/**
 * Föy + kart-dili satırlarından (sku, anahtar) → ayrıştırılmış prototip değeri. Föy kart-dilinden önce gelir (kurallar.mjs gosterilenKume sırası).
 * Zaten ölçülen yedi alanın föy anahtarları dışarıda kalır. `besleme` iki alt kurala ayrılır.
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
  for (const grup of Object.values(kartDili?.dal ?? {})) {
    for (const seri of Object.values(grup ?? {})) {
      for (const satir of seri ?? []) {
        const sku = satir?.[1]; const nesne = satir?.[9]
        if (!sku || !nesne || typeof nesne !== 'object') continue
        for (const [anahtar, girdi] of Object.entries(nesne)) {
          if (ZATEN_OLCULEN.has(anahtar) || anahtar === 'uyumlu') continue
          if (!ALAN_ESLEME[anahtar]) continue
          ekle(sku, anahtar, girdi, 'kart')
        }
      }
    }
  }
  return cikti
}

/** Besleme metninden gerilim listesi ve frekans listesi; aralık ("220–240 V") canlı gerilimin ARALIKTA olmasıyla ölçülür (satırda `aralik`). */
export function beslemeAyristir(metin) {
  const s = String(metin ?? '')
  const frekans = [...new Set([...s.matchAll(/(\d+)(?:\s*\/\s*(\d+))?\s*Hz/gi)].flatMap((m) => [m[1], m[2]].filter(Boolean).map(Number)))]
  const aralik = s.match(/(\d+)\s*[–-]\s*(\d+)\s*V/i)
  if (aralik) return { gerilimler: null, aralik: [Number(aralik[1]), Number(aralik[2])], frekans }
  const g = beslemeGerilimleri(s)
  return { gerilimler: g, aralik: null, frekans }
}

function besleme(cikti, gorulen, sku, girdi) {
  const metin = Array.isArray(girdi) ? girdi[0] : null
  const p = beslemeAyristir(metin)
  const ham = JSON.stringify(girdi)
  const k1 = `${sku}|besleme_gerilim`; const k2 = `${sku}|besleme_frekans`
  if (!gorulen.has(k1)) {
    gorulen.add(k1)
    const foy = p.aralik ? { deger: null, gerilimAraligi: p.aralik } : p.gerilimler?.length ? { deger: null, gerilimler: p.gerilimler } : { olculemedi: `besleme metninde gerilim yok ya da belirsiz: "${String(metin ?? '').slice(0, 40)}"` }
    cikti.push({ sku, anahtar: 'besleme_gerilim', foy, ham, kaynak: 'foy' })
  }
  if (!gorulen.has(k2)) {
    gorulen.add(k2)
    const foy = p.frekans.length ? { deger: null, frekanslar: p.frekans } : { olculemedi: `besleme metninde frekans yok: "${String(metin ?? '').slice(0, 40)}"` }
    cikti.push({ sku, anahtar: 'besleme_frekans', foy, ham, kaynak: 'foy' })
  }
}

const sayiOku = (nesne, alan) => { const h = nesne?.[alan]; if (bosMu(h)) return null; const r = sayiAyristir(h); return r.olculemedi ? undefined : r.deger }

/** Besleme alt kuralları için taraf durumu. */
function beslemeTaraf(h, nesne) {
  if (nesne == null) return { durum: 'sku_yok' }
  if (h.foy.olculemedi) return { durum: 'olculemedi', neden: h.foy.olculemedi }
  if (h.anahtar === 'besleme_gerilim') {
    const v = sayiOku(nesne, 'voltage_v')
    if (v === undefined) return { durum: 'olculemedi', neden: 'voltage_v sayıya çevrilemedi' }
    if (v === null) return { durum: 'bos' }
    if (h.foy.gerilimAraligi) { const [a, b] = h.foy.gerilimAraligi; return { durum: v >= a && v <= b ? 'ayni' : 'farkli', alan: 'voltage_v', deger: v, aralikta: true } }
    return { durum: h.foy.gerilimler.includes(v) ? 'ayni' : 'farkli', alan: 'voltage_v', deger: v }
  }
  const f1 = sayiOku(nesne, 'frequency_hz'); const f2 = sayiOku(nesne, 'frequency_alt_hz')
  if (f1 === undefined || f2 === undefined) return { durum: 'olculemedi', neden: 'frequency_hz sayıya çevrilemedi' }
  if (f1 === null) return { durum: 'bos' }
  const canli = [f1, f2].filter((x) => x != null).sort((a, b) => a - b)
  const foy = [...h.foy.frekanslar].sort((a, b) => a - b)
  return { durum: canli.length === foy.length && canli.every((x, i) => x === foy[i]) ? 'ayni' : 'farkli', alan: 'frequency_hz', deger: canli.join('/') }
}

/** OPS-936 mantığı: durum çifti (canlı, UnoPIM) + prototip → hüküm. */
export function hukum(canli, unopim) {
  if (canli.durum === 'sku_yok') return 'sku_yok'
  if (canli.durum === 'olculemedi') return 'olculemedi'
  if (canli.durum === 'ayni') return 'ayni'
  if (canli.durum === 'bos') return unopim.durum === 'bos' || unopim.durum === 'sku_yok' ? 'ikisi_bos' : 'canli_bos'
  // canlı farklı
  if (unopim.durum === 'ayni') return 'paket_adayi'
  if (unopim.durum === 'bos' || unopim.durum === 'sku_yok' || unopim.durum === 'olculemedi') return 'elle_bak'
  // UnoPIM de prototipten farklı: ikisi aynı değerdeyse prototip yanlış
  return canli.deger != null && unopim.deger != null && String(canli.deger) === String(unopim.deger) ? 'prototip_duzelt' : 'elle_bak'
}

/**
 * Üçlü alan karşılaştırması. `unopim` ve `canli`: Map<sku, nesne>.
 * @returns {object[]} her satır: { sku, anahtar, kaynak, ham, prototip, canli, unopim, durum (canlı), unopimDurum, hukum, neden }
 */
export function alanKarsilastir(hucreler, unopim, canli) {
  return hucreler.map((h) => {
    const kural = ALAN_ESLEME[h.anahtar]
    const taraf = (nesne) => (h.anahtar.startsWith('besleme_') ? beslemeTaraf(h, nesne) : tarafDurumu(h.foy, nesne, kural))
    const c = taraf(canli.get(h.sku)); const u = taraf(unopim.get(h.sku))
    const neden = h.foy.olculemedi ?? c.neden ?? null
    return {
      sku: h.sku, anahtar: h.anahtar, kaynak: h.kaynak, ham: h.ham,
      prototip: h.foy.deger ?? h.foy.gerilimler ?? h.foy.frekanslar ?? h.foy.gerilimAraligi ?? null,
      canli: c.deger ?? null, canliAlan: c.alan ?? null, unopim: u.deger ?? null,
      farkliAlan: Boolean(c.farkliAlan), birincilAlan: c.birincil ?? null,
      durum: c.durum, unopimDurum: u.durum, hukum: hukum(c, u), neden, aralik: Boolean(h.foy.aralik || h.foy.gerilimAraligi || h.foy.alt != null || c.aralikta),
    }
  })
}

/** Alan başına özet: { anahtar: { toplam, ayni, farkli, bos, olculemedi, sku_yok, hukum:{...}, ornek:{farkli:[…10], bos:[…10], olculemedi:[…10]} } }. */
export function alanOzetle(satirlar, ornekSayisi = 10) {
  const ozet = {}
  for (const s of satirlar) {
    const o = (ozet[s.anahtar] ??= { toplam: 0, ayni: 0, farkli: 0, bos: 0, olculemedi: 0, sku_yok: 0, farkliAlan: 0, aralikta: 0, hukum: Object.fromEntries(HUKUM.map((h) => [h, 0])), ornek: { farkli: [], bos: [], olculemedi: [] } })
    o.toplam++; o[s.durum]++; o.hukum[s.hukum]++
    if (s.farkliAlan) o.farkliAlan++
    if (s.aralik && s.durum === 'ayni') o.aralikta++
    if (s.durum === 'farkli' && o.ornek.farkli.length < ornekSayisi) o.ornek.farkli.push({ sku: s.sku, prototip: s.prototip, canli: s.canli, unopim: s.unopim, hukum: s.hukum, ham: s.ham })
    if (s.durum === 'bos' && o.ornek.bos.length < ornekSayisi) o.ornek.bos.push({ sku: s.sku, prototip: s.prototip, ham: s.ham })
    if (s.durum === 'olculemedi' && o.ornek.olculemedi.length < ornekSayisi) o.ornek.olculemedi.push({ sku: s.sku, neden: s.neden, ham: s.ham })
  }
  return ozet
}

/** Toplam kapısı: her satır tam bir duruma düşmeli (sessiz atlama yok); toplam = ayni+farkli+bos+olculemedi+sku_yok her alanda. İhlal listesi döner. */
export function alanToplamKontrol(ozet, satirSayisi) {
  const ihlal = []
  let genel = 0
  for (const [a, o] of Object.entries(ozet)) {
    const t = o.ayni + o.farkli + o.bos + o.olculemedi + o.sku_yok
    if (t !== o.toplam) ihlal.push(`${a}: durum toplamı ${t} ≠ satır ${o.toplam}`)
    genel += o.toplam
  }
  if (genel !== satirSayisi) ihlal.push(`alan toplamı ${genel} ≠ karşılaştırılan satır ${satirSayisi}`)
  return ihlal
}

/** BOZMA: ayrıştırılmış prototip değerini bilerek bozar (sayı ×1,2+10, metin bozuk işaret). Kontrol bunu yakalamıyorsa kördür. */
export function alanBozmaUygula(hucreler) {
  return hucreler.map((h) => {
    if (h.foy.olculemedi) return h
    const f = { ...h.foy }
    if (typeof f.deger === 'number') f.deger = f.deger * 1.2 + 10
    else if (typeof f.deger === 'string') f.deger = `${f.deger}!bozuk`
    if (f.belirtec) f.belirtec = new Set([...f.belirtec, 'zone9'])
    if (f.gerilimler) f.gerilimler = f.gerilimler.map((x) => x * 1.2 + 10)
    if (f.frekanslar) f.frekanslar = f.frekanslar.map((x) => x * 1.2 + 10)
    if (f.gerilimAraligi) f.gerilimAraligi = f.gerilimAraligi.map((x) => x * 1.2 + 1000)
    return { ...h, foy: f }
  })
}
