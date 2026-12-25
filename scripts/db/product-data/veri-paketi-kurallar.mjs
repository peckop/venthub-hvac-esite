/**
 * OPS-911 · Genel veri paketi yazıcısının SAF kuralları (ağ yok, dosya yok). Yazıcı `veri-paketi-yaz.mjs`, veri `paketler/<ad>.json`.
 * Bir paket = tablo, hücre, beklenen eski değer, yeni değer, kaynak. Paket başına yeni program yazılmaz; yeni paket yalnız yeni veri dosyasıdır.
 * Kurallar KTL-238/270/300 yazıcılarından genelleştirildi (yalnız boş hücreye yaz, dolu-farklıya dokunma, geri almada sonradan değişene dokunma).
 */
import { SSS_TABLO, sssIhlalleri } from './veri-paketi-sss.mjs'

export const ONAYLI_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'

/**
 * Yazılabilir tablolar: anahtar kolonu, yazılabilir kolonlar, yayında şartı. Yeni tablo eklemek kod değişikliğidir (PR + OPS onayı).
 * KTL-334: her yazılabilir kolon `katalog_tablo_kurali()`nın paket (P) kümesindedir; panel (Y) ve sistem kolonu buraya girmez (testli).
 */
export const TABLOLAR = {
  katalog_model: { anahtar: 'sku', kolonlar: ['teknik', 'sira', 'kisa_aciklama_tr', 'kisa_aciklama_en', 'ad_en', 'slug_tr', 'slug_en', 'ekstra', 'kontrol', 'hiz_profili', 'hiz_profili_kaynak', 'isi_egrisi', 'isi_egrisi_kaynak'], yayindaSart: true, anahtarBicimi: /^[A-Z]{3}-[A-Za-z0-9-]+$/ },
  katalog_aile: { anahtar: 'kod', kolonlar: ['olcu_cizimi', 'seri_kaydi', 'aciklama_tr', 'aciklama_en', 'kisa_ad_tr', 'kisa_ad_en', 'kapak_gorsel_yol'], yayindaSart: false, anahtarBicimi: /^[a-z0-9-]+$/ },
  // KTL-334: özellik sözlüğü etiket ve grup; rehber yazısının EN metinleri (KTL-161 ile RPC kapsamında; KTL-289 gibi yalnız yayındaki yazı). Adres (slug_en) burada YAZILMAZ.
  katalog_ozellik: { anahtar: 'anahtar', kolonlar: ['etiket_tr', 'etiket_en', 'grup'], yayindaSart: false, anahtarBicimi: /^[a-z0-9]+([-_][a-z0-9]+)*$/ },
  icerik_yazi: { anahtar: 'kod', kolonlar: ['baslik_en', 'ozet_en', 'kart_ozeti_en'], yayindaSart: true, anahtarBicimi: /^[a-z0-9]+(-[a-z0-9]+)*$/ },
  // KTL-306 D1b: hız kademesi eğrisi. Anahtar BİLEŞİKTİR: `<sku>#<kademe_no>` (model_id canlıda sku'dan çözülür); satır EKLENMEZ (kademe satırı canlıda yoksa 'canlida-yok'),
  // yayında şartı ebeveyn modele uygulanır. Eğri birimi m³/h ve Pa'dır (paket `alan_kurallari` açıklamasında ve kaynak alıntısında sabitlenir); yalnız egri_pq (basınç eğrisi).
  // KTL-306 D1c-a: var olan kademe satırında BOŞ hücre doldurma (satır EKLENMEZ; beklenen_eski her zaman null). Kolon başına sabit tür ve sınır `KADEME_ALANLARI`'ndadır (paket kuralı bunu gevşetemez).
  katalog_model_kademe: { anahtar: 'sku', kolonlar: ['egri_pq', 'guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_mesafe_m', 'ses_lw', 'etiket_tr', 'etiket_en'], yayindaSart: true, bilesik: true, anahtarBicimi: /^[A-Z]{3}-[A-Za-z0-9-]+#[1-9][0-9]?$/ },
}

const METIN_ALANI = { tur: 'metin' }
const SLUG_ALANI = { tur: 'metin', bicim: /^[a-z0-9]+(-[a-z0-9]+)*$/ }
/**
 * KTL-334 D1d: adres kolonları. `katalog_yukle` yayındaki satırın adresini değiştirmez (cetvel §4), bu yüzden öteki model kolonlarının tersine
 * yalnız TASLAK modele yazılır (ve geri alınır). Taslağa çekmek ya da yayına almak (`durum`) bu yazıcıda yoktur.
 */
export const ADRES_KOLONLARI = ['katalog_model.slug_tr', 'katalog_model.slug_en']
/**
 * KTL-334 · düz (bütün yazılan JSON kolonları dahil) kolonların SABİT kuralı (`<tablo>.<kolon>`): paketin `alan_kurallari` türü bununla aynı olmalı. Kolon bütün olarak yazılır (alt alan yok).
 * `bosaltilamaz`: DB'de NOT NULL ya da yayında zorunlu (yeni: null kabul edilmez). `taramasiz`: görünen metin değil (sağlık beyanı taraması yapılmaz).
 */
export const DUZ_ALANLARI = {
  'katalog_model.sira': { tur: 'sayi', min: 1, max: 2147483647, tam: true },
  'katalog_model.kisa_aciklama_tr': METIN_ALANI,
  'katalog_model.kisa_aciklama_en': METIN_ALANI,
  // model kolonu yayındaki modele yazılır ve yayında ad_en zorunludur (katalog_model_yayinda_ad_en_ck)
  'katalog_model.ad_en': { tur: 'metin', bosaltilamaz: true },
  'katalog_model.slug_tr': { ...SLUG_ALANI, bosaltilamaz: true },
  'katalog_model.slug_en': SLUG_ALANI,
  'katalog_model.ekstra': { tur: 'metin-dizisi' },
  'katalog_model.kontrol': { tur: 'metin', maksUzunluk: 500 },
  // profil/eğri doluysa kendi _kaynak kolonu da dolu olmalı (tablo CHECK'i; kuru koşuda RPC reddeder): ikisi aynı pakette yazılır
  'katalog_model.hiz_profili': { tur: 'nokta-dizisi' },
  'katalog_model.hiz_profili_kaynak': { tur: 'kaynak-nesnesi' },
  'katalog_model.isi_egrisi': { tur: 'nokta-dizisi' },
  'katalog_model.isi_egrisi_kaynak': { tur: 'kaynak-nesnesi' },
  'katalog_aile.kapak_gorsel_yol': { tur: 'metin', bicim: /^https:\/\/medya\.venthub\.com\.tr\/[^\s"'()<>\\]+$/, taramasiz: true },
  'katalog_aile.aciklama_tr': METIN_ALANI,
  'katalog_aile.aciklama_en': METIN_ALANI,
  'katalog_aile.kisa_ad_tr': METIN_ALANI,
  'katalog_aile.kisa_ad_en': METIN_ALANI,
  'katalog_ozellik.etiket_tr': { tur: 'metin', bosaltilamaz: true },
  'katalog_ozellik.etiket_en': METIN_ALANI,
  'katalog_ozellik.grup': { tur: 'metin', bosaltilamaz: true, bicim: /^[a-z0-9]+([-_][a-z0-9]+)*$/, taramasiz: true },
  'icerik_yazi.baslik_en': METIN_ALANI,
  'icerik_yazi.ozet_en': METIN_ALANI,
  'icerik_yazi.kart_ozeti_en': METIN_ALANI,
}

const doluMetin = (v, en) => typeof v === 'string' && v !== '' && v.trim() === v && v.length <= en
/** JSON kolon türleri → ihlal metni (yoksa null). Sınırlar: ekstra panel kuralıdır (50 madde, 500 karakter); nokta dizisi en çok 200 nokta; kaynak en çok 4096 bayt. */
export const JSON_DENETIMLERI = {
  'metin-dizisi': (v) => (Array.isArray(v) && v.length >= 1 && v.length <= 50 && v.every((m) => doluMetin(m, 500)) ? null : '1-50 adet dolu, kırpılmış, en çok 500 karakterlik metin dizisi olmalı'),
  'nokta-dizisi': (v) => {
    const cift = (n) => Array.isArray(n) && n.length === 2 && n.every((q) => typeof q === 'number' && Number.isFinite(q) && q >= 0)
    if (!Array.isArray(v) || v.length < 3 || v.length > 200 || !v.every(cift)) return '3-200 noktalı, negatif olmayan [x, y] sayı çiftlerinden oluşan dizi olmalı'
    return v.every((n, k) => k === 0 || n[0] > v[k - 1][0]) ? null : 'x değerleri kesin artan olmalı'
  },
  'kaynak-nesnesi': (v) =>
    v && typeof v === 'object' && !Array.isArray(v) && doluMetin(v.ref, 500) && v.ref.length >= 10 && doluMetin(v.tur, 80) && JSON.stringify(v).length <= 4096
      ? null
      : 'kaynak {ref (belge, sayfa; en az 10 karakter), tur} nesnesi olmalı (en çok 4096 karakter)',
}
const KURAL_TURLERI = ['sayi', 'metin', 'dizi', 'nesne', ...Object.keys(JSON_DENETIMLERI)]

/**
 * KTL-306 D1c-a · katalog_model_kademe kolon başına SABİT kural (KTL-296 sınırları): paketin `alan_kurallari` türü bununla aynı olmalı, aralık yalnız daraltılabilir.
 * `tam: true` tam sayı (devir_dk integer kolonu), `ondalik` en çok ondalık hane (numeric ölçeği: DB fazlasını SESSİZCE yuvarlar, kuru koşu görmez, geri alma eşleşmez; bu yüzden pakette reddedilir).
 */
export const KADEME_ALANLARI = {
  egri_pq: { tur: 'dizi' },
  guc_w: { tur: 'sayi', min: 1, max: 500000, ondalik: 2 },
  akim_a: { tur: 'sayi', min: 0.001, max: 2000, ondalik: 3 },
  devir_dk: { tur: 'sayi', min: 100, max: 20000, tam: true },
  debi_m3h: { tur: 'sayi', min: 1, max: 500000, ondalik: 2 },
  basinc_pa: { tur: 'sayi', min: 0, max: 20000, ondalik: 2 },
  ses_lp_mesafe_m: { tur: 'sayi', min: 0.1, max: 99.9, ondalik: 1 },
  ses_lw: { tur: 'ses-nesnesi' },
  etiket_tr: { tur: 'metin', maksUzunluk: 80 },
  etiket_en: { tur: 'metin', maksUzunluk: 80 },
}
/** ses_lw nesnesinin izinli yol anahtarları (ses gücü, dB(A)); değerler 0..200 sonlu sayı. */
export const SES_LW_ANAHTARLARI = ['emis', 'ufleme', 'govde', 'oda']

/** @returns {string|null} ses_lw şema ihlali (nesne, ≥1 izinli anahtar, 0..200 sonlu sayı) */
export function sesLwIhlali(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'nesne olmalı'
  const k = Object.keys(d)
  if (!k.length) return 'boş nesne'
  const fazla = k.filter((x) => !SES_LW_ANAHTARLARI.includes(x))
  if (fazla.length) return `izinli anahtar değil: ${fazla.join(', ')} (izinli: ${SES_LW_ANAHTARLARI.join(', ')})`
  const kotu = k.filter((x) => typeof d[x] !== 'number' || !Number.isFinite(d[x]) || d[x] <= 0 || d[x] > 200)
  return kotu.length ? `değer 0..200 arası sonlu sayı olmalı: ${kotu.join(', ')}` : null
}

/** Hız adı yön olan modellerde (emiş/egzoz) sıra şiddet değildir; monotonluk kapısı uygulanmaz (KTL-296 emsali). */
const YON_ADLARI = ['emiş yönü', 'egzoz yönü']
export const yonModeliMi = (adlar) => adlar.length > 0 && adlar.every((a) => YON_ADLARI.includes(String(a ?? '').trim().toLocaleLowerCase('tr')))
/** Hız sırasıyla değerlerde azalış varsa ilk ihlal ({sira, onceki, deger}), yoksa null. */
export function monotonIhlali(seri) {
  const d = seri.filter((v) => typeof v === 'number' && Number.isFinite(v))
  for (let i = 1; i < d.length; i++) if (d[i] < d[i - 1]) return { sira: i, onceki: d[i - 1], deger: d[i] }
  return null
}

const pozitifSayi = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) && Number(v) > 0
/** Ses basıncı değeri var mı: ses_lp_dba pozitif sayı ya da ses_lp NESNESİNDE en az bir pozitif sayı (boş anahtar, dizi, 0 dB sayılmaz). */
const sesDegeriVar = (m) => pozitifSayi(m?.ses_lp_dba) || (!!m?.ses_lp && typeof m.ses_lp === 'object' && !Array.isArray(m.ses_lp) && Object.values(m.ses_lp).some(pozitifSayi))

/**
 * KTL-306 D1c-a · kademe satırları için YAZIM ÖNCESİ iki kapı (canlı satırlara bakar, bu yüzden paket ihlali değil plan aşamasında koşar).
 *  (1) 'ses-yok': ses_lp_mesafe_m yazılacak satırda canlıda ses basıncı değeri (ses_lp_dba ya da ses_lp) yoksa REDDEDİLİR (mesafe değersiz ölçüme bağlanmaz).
 *  (2) 'monoton-ihlali': pakette güç (guc_w) ya da debi (debi_m3h) yazılan modelde, hız sırasında (kademe_no) değer AZALIYORSA o model reddedilir (yön adlı modeller hariç).
 * @param {Map<string, object>} canli  `<sku>#<kademe_no>` → canlı satır (etiket_tr, guc_w, debi_m3h, ses_lp_dba, ses_lp)
 * @param {Map<string, object>} birikim `<sku>#<kademe_no>` → yazılacak kolonlar
 * @returns {{anahtar: string, durum: string, ayrinti: string}[]}
 */
export function kademeKapilari(canli, birikim) {
  const sonuc = []
  for (const [anahtar, kol] of birikim) {
    if ('ses_lp_mesafe_m' in kol && !sesDegeriVar(canli.get(anahtar))) sonuc.push({ anahtar, durum: 'ses-yok', ayrinti: 'aynı satırda ses basıncı değeri (ses_lp_dba/ses_lp) yok' })
  }
  const modeller = new Map()
  for (const [anahtar, kol] of birikim) {
    const b = bilesikAyir(anahtar)
    if (!b) continue
    const m = modeller.get(b.sku) ?? new Set()
    for (const c of ['guc_w', 'debi_m3h']) if (c in kol) m.add(c)
    modeller.set(b.sku, m)
  }
  for (const [sku, kolonlar] of modeller) {
    if (!kolonlar.size) continue
    const satirlar = [...canli.keys()].map((a) => ({ a, b: bilesikAyir(a) })).filter((x) => x.b?.sku === sku).sort((x, y) => x.b.kademe_no - y.b.kademe_no)
    // yön muafiyeti: paketin yazdığı etiket canlıdakinin üstüne uygulanır ve TÜM kademe satırlarının etiketi dolu olmalı (kısmi etiketle muafiyet yok)
    const etiketler = satirlar.map((x) => birikim.get(x.a)?.etiket_tr ?? canli.get(x.a)?.etiket_tr)
    if (etiketler.length && etiketler.every((e) => !bos(e)) && yonModeliMi(etiketler)) continue
    for (const c of kolonlar) {
      const seri = satirlar.map((x) => (c in (birikim.get(x.a) ?? {}) ? birikim.get(x.a)[c] : canli.get(x.a)?.[c]))
      const ih = monotonIhlali(seri.map((v) => (bos(v) ? null : Number(v))))
      if (ih) sonuc.push({ anahtar: sku, durum: 'monoton-ihlali', ayrinti: `${c}: hız sırasında azalıyor (${ih.onceki} → ${ih.deger}, ${ih.sira + 1}. değer)` })
    }
  }
  return sonuc
}

/** Bileşik anahtar `<sku>#<kademe_no>` → { sku, kademe_no } (yalnız `bilesik` tablolar); biçim dışıysa null. */
export function bilesikAyir(anahtar) {
  const m = /^([A-Z]{3}-[A-Za-z0-9-]+)#([1-9][0-9]?)$/.exec(String(anahtar ?? ''))
  return m ? { sku: m[1], kademe_no: Number(m[2]) } : null
}

export const PAKET_AD = /^[a-z0-9][a-z0-9-]{2,60}$/
const bos = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
const nesne = (t) => (t && typeof t === 'object' && !Array.isArray(t) ? t : {})

/** 'teknik.voltage_v' → { kolon:'teknik', alan:'voltage_v' }; 'olcu_cizimi' → { kolon, alan:null } */
export function hucreAyir(hucre) {
  const p = String(hucre ?? '').split('.')
  if (p.length > 2 || !p[0] || (p.length === 2 && !p[1])) return null
  return { kolon: p[0], alan: p[1] ?? null }
}

/** jsonb değerlerini anahtar sırasından bağımsız karşılaştırır (KTL-184); sayı/metin ayrımı korunur, "1,5" sayıya çevrilmez. */
export function jsonbEsit(a, b) {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => jsonbEsit(x, b[i]))
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && jsonbEsit(a[k], b[k]))
}

/** Sayı ya da metin eşitliği: ikisi de sayıya çevrilebiliyorsa sayı olarak (KTL-238), nesnelerde jsonbEsit. */
export function degerEsit(a, b) {
  if (a === undefined || a === null || b === undefined || b === null) return false
  if (typeof a === 'object' || typeof b === 'object') return jsonbEsit(a, b)
  const na = typeof a === 'number' ? a : typeof a === 'string' && a.trim() !== '' ? Number(a.replace(',', '.')) : NaN
  const nb = typeof b === 'number' ? b : typeof b === 'string' && b.trim() !== '' ? Number(b.replace(',', '.')) : NaN
  if (Number.isFinite(na) && Number.isFinite(nb)) return na === nb
  return String(a) === String(b)
}

/** KTL-302: komşu sapma taraması eşiği (%) ve onu uygulayan ilk onay numarası (eski paketlerin kayıtlı özeti değişmesin). */
export const EGRI_SAPMA_ESIK_YUZDE = 1.5
export const EGRI_SAPMA_ILK_ONAY_NO = 924

/**
 * Her iç noktanın, iki komşusundan geçen düz çizgiye göre sapması (%). Payda: o x'teki çizgi değeri, tabanı eğri tepesinin %10'u
 * (kuyruğa yakın küçük değerlerde yüzde şişmesin). Dönüş: [{ x, y, beklenen, sapma_yuzde }] (yalnız iç noktalar).
 */
export function egriKomsuSapmalari(noktalar) {
  if (!Array.isArray(noktalar) || noktalar.length < 3) return []
  const zirve = Math.max(...noktalar.map((n) => n[1]))
  const cikti = []
  for (let i = 1; i < noktalar.length - 1; i++) {
    const [x0, y0] = noktalar[i - 1]
    const [x1, y1] = noktalar[i]
    const [x2, y2] = noktalar[i + 1]
    const beklenen = y0 + ((y2 - y0) * (x1 - x0)) / (x2 - x0)
    const payda = Math.max(Math.abs(beklenen), 0.1 * zirve) || 1
    cikti.push({ x: x1, y: y1, beklenen, sapma_yuzde: (Math.abs(y1 - beklenen) / payda) * 100 })
  }
  return cikti
}

export const katalogSayilari =(metin) => [...String(metin ?? '').matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')))

/** @returns {string[]} ihlaller (boş = geçerli) */
export function paketIhlalleri(p) {
  const h = []
  if (!PAKET_AD.test(p?.paket ?? '')) h.push('paket adı geçersiz')
  if (!/^\d{1,4}$/.test(String(p?.onay_no ?? ''))) h.push('onay_no (OPS iş numarası) yok ya da geçersiz')
  if (p?.kiraci !== ONAYLI_KIRACI) h.push(`kiracı ${p?.kiraci} onaylı kiracı değil`)
  // §6.9: prototipten okuyan paket kaynak dosya özetini taşır; taşımıyorsa nedenini yazar (örn. yalnız PDF'ten okunan değer)
  const kd = p?.kaynak_dosyalar
  if (!Array.isArray(kd)) h.push('kaynak_dosyalar yok (liste zorunlu; prototipten okumuyorsa boş liste + kaynak_dosyasiz_gerekce)')
  else if (kd.length === 0 && bos(p?.kaynak_dosyasiz_gerekce)) h.push('kaynak_dosyalar boş: kaynak_dosyasiz_gerekce yazılmamış')
  else for (const [i, k] of kd.entries()) if (typeof k?.yol !== 'string' || !/^[0-9a-f]{64}$/.test(k?.sha256 ?? '')) h.push(`kaynak_dosyalar[${i}]: yol ya da 64 haneli sha256 eksik`)
  const kurallar = p?.alan_kurallari ?? {}
  const gorulen = new Set()
  /** KTL-334 denetçi 6: aynı kolonda hem bütün hücre hem alt alan hücresi yazılamaz (sonuç sıraya bağlı olurdu); anahtar tablo/anahtar/kolon -> {butun, alt} */
  const kolonKipi = new Map()
  const sayim = {}
  const hedefler = new Set()
  for (const [i, s] of (p?.satirlar ?? []).entries()) {
    const ad = `${s?.tablo}/${s?.anahtar}.${s?.hucre}`
    const t = TABLOLAR[s?.tablo]
    if (!t) { h.push(`satır ${i}: tablo "${s?.tablo}" bu programda yazılamaz`); continue }
    if (!t.anahtarBicimi.test(String(s.anahtar ?? ''))) h.push(`${ad}: anahtar biçimi geçersiz`)
    const hc = hucreAyir(s.hucre)
    if (!hc || !t.kolonlar.includes(hc.kolon)) { h.push(`${ad}: hücre bu tabloda yazılamaz (izinli kolonlar: ${t.kolonlar.join(', ')})`); continue }
    if (hc.alan && TABLOLAR[s.tablo].bilesik) { h.push(`${ad}: ${s.tablo} kolonları bütün olarak yazılır (alt alan "${hc.alan}" yazılamaz)`); continue }
    const kural = kurallar[`${s.tablo}.${s.hucre}`]
    if (!kural) { h.push(`${ad}: alan_kurallari içinde "${s.tablo}.${s.hucre}" kuralı yok`); continue }
    // KTL-306 D1c-a denetim B2: paket aralığı verilmişse sonlu sayı olmalı (NaN karşılaştırması sınırı sessizce açar)
    if ((kural.min != null && !Number.isFinite(kural.min)) || (kural.max != null && !Number.isFinite(kural.max))) { h.push(`${ad}: alan_kurallari min/max sonlu sayı olmalı`); continue }
    if (!('beklenen_eski' in s)) h.push(`${ad}: beklenen_eski yazılmamış (boş hücre için açıkça null)`)
    if (t.bilesik) {
      // KTL-306 D1c-a: kademe hücresi yalnız BOŞ alana yazılır (beklenen_eski null) ve kolonun sabit türü/sınırı vardır; paket kuralı bunu gevşetemez
      const sabit = KADEME_ALANLARI[hc.kolon]
      if (s.beklenen_eski !== null) h.push(`${ad}: kademe hücresi yalnız boş alana yazılır (beklenen_eski null olmalı)`)
      if (sabit && kural.tur !== sabit.tur) h.push(`${ad}: kural türü "${sabit.tur}" olmalı (paket "${kural.tur}" yazmış)`)
      else if (sabit?.tur === 'sayi') {
        const lo = Math.max(sabit.min, kural.min ?? sabit.min)
        const hi = Math.min(sabit.max, kural.max ?? sabit.max)
        if (typeof s.yeni === 'number' && Number.isFinite(s.yeni)) {
          if (s.yeni < lo || s.yeni > hi) h.push(`${ad}: ${s.yeni} izinli aralık [${lo}, ${hi}] dışında`)
          if (sabit.tam && !Number.isInteger(s.yeni)) h.push(`${ad}: tam sayı olmalı`)
          if (sabit.ondalik != null && Math.abs(s.yeni * 10 ** sabit.ondalik - Math.round(s.yeni * 10 ** sabit.ondalik)) > 1e-6) h.push(`${ad}: en çok ${sabit.ondalik} ondalık haneli olmalı (DB sütun ölçeği; fazlası yuvarlanır)`)
        }
      } else if (sabit?.tur === 'ses-nesnesi') {
        const sorun = sesLwIhlali(s.yeni)
        if (sorun) h.push(`${ad}: ses_lw ${sorun}`)
      } else if (sabit?.tur === 'metin' && typeof s.yeni === 'string' && s.yeni.length > sabit.maksUzunluk) h.push(`${ad}: etiket ${sabit.maksUzunluk} karakterden uzun`)
    }
    // KTL-334: düz kolonlar bütün olarak yazılır ve sabit türdedir
    const duz = DUZ_ALANLARI[`${s.tablo}.${hc.kolon}`]
    if (duz) {
      if (hc.alan) { h.push(`${ad}: ${hc.kolon} düz kolondur, bütün olarak yazılır (alt alan "${hc.alan}" yazılamaz)`); continue }
      if (kural.tur !== duz.tur) h.push(`${ad}: kural türü "${duz.tur}" olmalı (paket "${kural.tur}" yazmış)`)
      if (duz.tam && s.yeni !== null && !(Number.isInteger(s.yeni) && s.yeni >= duz.min && s.yeni <= duz.max)) h.push(`${ad}: ${duz.min} ile ${duz.max} arası tam sayı olmalı`)
      if (duz.bicim && typeof s.yeni === 'string' && !duz.bicim.test(s.yeni)) h.push(`${ad}: kod biçimi geçersiz (${s.yeni})`)
      if (duz.maksUzunluk && typeof s.yeni === 'string' && s.yeni.length > duz.maksUzunluk) h.push(`${ad}: ${duz.maksUzunluk} karakterden uzun`)
    }
    if (s.yeni === null) {
      // KTL-334: boşaltma ayrı daldır. Yalnız dolu beklenen_eski ile (canlı ona eşitse) yazılır; zorunlu (NOT NULL) kolon boşaltılamaz
      if (bos(s.beklenen_eski)) h.push(`${ad}: yeni null (boşaltma) yalnız dolu beklenen_eski ile yazılır (ikisi de null anlamsız satır)`)
      if (duz?.bosaltilamaz || (s.tablo === 'katalog_model' && hc.kolon === 'teknik' && !hc.alan)) h.push(`${ad}: bu kolon boşaltılamaz (zorunlu kolon)`)
      if (!KURAL_TURLERI.includes(kural.tur)) h.push(`${ad}: kural türü bilinmiyor ya da boşaltmada kullanılamaz (${kural.tur})`)
    } else if (kural.tur === 'sayi') {
      if (typeof s.yeni !== 'number' || !Number.isFinite(s.yeni)) h.push(`${ad}: sayı olmalı (${JSON.stringify(s.yeni)})`)
      else if ((kural.min != null && s.yeni < kural.min) || (kural.max != null && s.yeni > kural.max)) h.push(`${ad}: ${s.yeni} izinli aralık [${kural.min}, ${kural.max}] dışında`)
    } else if (kural.tur === 'metin') {
      if (typeof s.yeni !== 'string' || !s.yeni || s.yeni.trim() !== s.yeni) h.push(`${ad}: dolu, kırpılmış metin olmalı`)
      else if (kural.secenek && !kural.secenek.includes(s.yeni)) h.push(`${ad}: izinli değerlerden değil (${kural.secenek.join(', ')})`)
    } else if (kural.tur === 'dizi') {
      // KTL-306 D1b: eğri noktaları [x, y]; en az min_nokta (varsayılan 3) nokta, sonlu sayılar, x kesin artan, negatif yok (katalog_yukle yalnız çift ve artan x'i denetler)
      const en = kural.min_nokta ?? 3
      const gecerli = Array.isArray(s.yeni) && s.yeni.length >= en && s.yeni.every((n) => Array.isArray(n) && n.length === 2 && n.every((v) => typeof v === 'number' && Number.isFinite(v)))
      if (!gecerli) h.push(`${ad}: en az ${en} noktalı, [x, y] sayı çiftlerinden oluşan dizi olmalı`)
      else {
        if (!s.yeni.every((n, k) => k === 0 || n[0] > s.yeni[k - 1][0])) h.push(`${ad}: x değerleri kesin artan olmalı`)
        if (s.yeni.some((n) => n[0] < 0 || n[1] < 0)) h.push(`${ad}: negatif değer var`)
        // KTL-302: komşu sapma taraması. %1,5 üstü iç nokta, satırda `sapma_aciklamalari: [{ x, neden }]` ile (neden ≥ 10 karakter, grafik kanıtı) açıklanmadıkça pakete giremez.
        if (Number(p?.onay_no) >= EGRI_SAPMA_ILK_ONAY_NO) {
          const aciklanan = new Map((Array.isArray(s.sapma_aciklamalari) ? s.sapma_aciklamalari : []).filter((a) => Number.isFinite(a?.x) && typeof a?.neden === 'string' && a.neden.trim().length >= 10).map((a) => [a.x, a.neden]))
          for (const o of egriKomsuSapmalari(s.yeni)) {
            if (o.sapma_yuzde > EGRI_SAPMA_ESIK_YUZDE && !aciklanan.has(o.x)) h.push(`${ad}: x=${o.x} noktası komşu çizgisinden %${o.sapma_yuzde.toFixed(1)} sapıyor (eşik %${EGRI_SAPMA_ESIK_YUZDE}); sapma_aciklamalari'nda {x, neden} yok`)
          }
        }
      }
    } else if (Object.hasOwn(JSON_DENETIMLERI, kural.tur)) {
      const sorun = duz ? JSON_DENETIMLERI[kural.tur](s.yeni) : 'bu kural türü bu hücrede kullanılamaz'
      if (sorun) h.push(`${ad}: ${sorun}`)
    } else if (kural.tur === 'ses-nesnesi') {
      // ayrıntı yukarıdaki bileşik-tablo bloğunda (sesLwIhlali); bu tür yalnız kademe ses_lw için tanımlıdır
      if (!t.bilesik) h.push(`${ad}: ses-nesnesi türü bu tabloda kullanılamaz`)
    } else if (kural.tur === 'nesne') {
      if (!s.yeni || typeof s.yeni !== 'object') h.push(`${ad}: nesne olmalı`)
    } else h.push(`${ad}: kural türü bilinmiyor (${kural.tur})`)
    if (bos(s.kaynak) || String(s.kaynak).length < 10) h.push(`${ad}: kaynak (belge, sayfa) yazılmamış`)
    if (bos(s.alinti)) h.push(`${ad}: alıntı (kaynaktaki ham değer) yok`)
    if (kural.dogrulama === 'sayi-katalog-metninde' && s.yeni !== null && !katalogSayilari(s.katalog_metni).some((n) => Math.abs(n - s.yeni) < 1e-9)) h.push(`${ad}: ${s.yeni} katalog metnindeki sayılar arasında değil (${s.katalog_metni})`)
    if (gorulen.has(ad)) h.push(`${ad}: iki kez`)
    gorulen.add(ad)
    {
      const kk = `${s.tablo}/${s.anahtar}/${hc.kolon}`
      const kip = kolonKipi.get(kk) ?? { butun: false, alt: false }
      if (hc.alan) kip.alt = true; else kip.butun = true
      kolonKipi.set(kk, kip)
      if (kip.butun && kip.alt) h.push(`${ad}: aynı kolonda hem bütün hücre hem alt alan hücresi yazılamaz (${hc.kolon})`)
    }
    sayim[`${s.tablo}.${s.hucre}`] = (sayim[`${s.tablo}.${s.hucre}`] ?? 0) + 1
    hedefler.add(`${s.tablo}/${s.anahtar}`)
  }
  // KTL-310: satır ekleme (yeni_satirlar) onaylı sayıma ve hedef sayısına katılır
  h.push(...yeniSatirIhlalleri(p))
  if (Array.isArray(p?.yeni_satirlar)) {
    sayim[`${YENI_SATIR_TABLO}.(yeni_satir)`] = p.yeni_satirlar.length
    for (const y of p.yeni_satirlar) hedefler.add(`${y?.tablo}/${y?.anahtar}`)
  }
  // KTL-313: kategori SSS kümesi (sss_kumeler) onaylı sayıma ve hedef sayısına katılır (kategori başına bir hedef)
  h.push(...sssIhlalleri(p))
  if (Array.isArray(p?.sss_kumeler)) {
    sayim[`${SSS_TABLO}.(kume)`] = p.sss_kumeler.length
    for (const k of p.sss_kumeler) hedefler.add(`${SSS_TABLO}/${k?.kod}`)
  }
  if (!gorulen.size && !(Array.isArray(p?.yeni_satirlar) && p.yeni_satirlar.length) && !(Array.isArray(p?.sss_kumeler) && p.sss_kumeler.length)) h.push('paket boş')
  const bs = p?.beklenen_sayim
  if (!bs || typeof bs !== 'object') h.push('beklenen_sayim yok (onaylı hücre sayımı zorunlu)')
  else {
    for (const k of new Set([...Object.keys(bs), ...Object.keys(sayim)])) if ((sayim[k] ?? 0) !== bs[k]) h.push(`${k}: ${sayim[k] ?? 0} değer, onaylı sayım ${bs[k] ?? 0}`)
  }
  if (hedefler.size !== p?.beklenen_hedef) h.push(`hedef (tablo/anahtar) sayısı ${hedefler.size}, onaylı ${p?.beklenen_hedef}`)
  return h
}

/** Hücre yazılan değerde mi: boşaltmada (yeni: null) hücre boş olmalı (KTL-334). */
const yazilanDegerde = (mevcut, yeni) => (yeni === null ? bos(mevcut) : degerEsit(mevcut, yeni))

/** Canlı kolon değeri ↔ satır. Yalnız BOŞ (ya da beklenen eski değerdeki) hücreye yazılır; başka dolu değer ezilmez. */
export function hucreKarari(kolonDegeri, satir) {
  const { alan } = hucreAyir(satir.hucre)
  const mevcut = alan ? nesne(kolonDegeri)[alan] : kolonDegeri
  if (yazilanDegerde(mevcut, satir.yeni)) return { durum: 'zaten-yeni', onceki: mevcut ?? null }
  const uygun = satir.beklenen_eski === null ? bos(mevcut) : degerEsit(mevcut, satir.beklenen_eski)
  if (!uygun) return { durum: 'dolu-farkli', onceki: mevcut ?? null }
  let yeniKolon = satir.yeni
  if (alan) {
    // boşaltmada jsonb alanı anahtarıyla birlikte çıkarılır
    const { [alan]: _cikan, ...kalan } = nesne(kolonDegeri)
    yeniKolon = satir.yeni === null ? kalan : { ...kalan, [alan]: satir.yeni }
  }
  return { durum: 'yazilacak', onceki: mevcut ?? null, yeniKolon }
}

/** Geri alma: yazılan değer yerindeyse beklenen eski değere (boşsa alanı çıkararak / kolonu null yaparak) döner; değişmişse dokunulmaz. */
export function hucreGeriAl(kolonDegeri, satir) {
  const { alan } = hucreAyir(satir.hucre)
  const mevcut = alan ? nesne(kolonDegeri)[alan] : kolonDegeri
  if (!yazilanDegerde(mevcut, satir.yeni)) return { durum: 'atla' }
  if (alan) {
    const { [alan]: _cikan, ...kalan } = nesne(kolonDegeri)
    return { durum: 'geri', yeniKolon: satir.beklenen_eski === null ? kalan : { ...kalan, [alan]: satir.beklenen_eski } }
  }
  return { durum: 'geri', yeniKolon: satir.beklenen_eski }
}

/**
 * KTL-309 · "Eski değer beklenen miydi" denetimi (yazma anındaki yarışa karşı). `katalog_yukle` koşullu güncelleme (beklenen eski değer) almaz; ne yazdığını ise
 * `satirlar[i].fark[kolon].eski` ile bildirir (RPC'nin O ANDA okuduğu değer). Bu işlev bildirilen eski değeri paketteki `beklenen_eski` ile karşılaştırır:
 * boş hücre beklenirken (beklenen_eski null) dolu değer bildirilmişse ya da beklenen değerden farklıysa sapmadır (başka bir yazıcı/panel araya girmiş demektir).
 * @param {{satirlar?: {fark?: Record<string, {eski?: unknown, yeni?: unknown}>}[]}} rapor  RPC yanıtı (dilimler yazım sırasıyla birleştirilmiş)
 * @param {object[]} rpcSatirlari  RPC'ye giden satırlar (rapor.satirlar ile AYNI sırada)
 * @param {object[]} hucreler  bu tablonun YAZILACAK paket satırları (anahtar, hucre, beklenen_eski); zaten-yeni hücreler verilmez
 * @param {(x: object) => string} anahtarFn  RPC satırından paket anahtarı
 * @param {Map<string, Record<string, unknown>> | null} [anlik]  plan anında okunan BÜTÜN kolon değerleri (anahtar → kolon → ham değer); verilirse bildirilen eski kolon onunla karşılaştırılır
 * @returns {{anahtar: string, hucre: string, eski: unknown, beklenen: unknown, kolonEski: unknown}[]}
 */
export function eskiSapmalari(rapor, rpcSatirlari, hucreler, anahtarFn, anlik = null) {
  const raporSatirlari = rapor?.satirlar
  // KTL-309 denetim F5: rapor satırı sayısı gönderilen satır sayısıyla aynı olmalı; eksik dilim dizinleri kaydırıp sapmayı sessizce kaçırır
  if (!Array.isArray(raporSatirlari) || raporSatirlari.length !== rpcSatirlari.length) {
    throw new Error(`RPC raporunda ${Array.isArray(raporSatirlari) ? raporSatirlari.length : 0} satır var, gönderilen ${rpcSatirlari.length}: eski değer denetimi yapılamaz`)
  }
  const sapma = []
  for (const [i, x] of rpcSatirlari.entries()) {
    const fark = raporSatirlari[i]?.fark
    if (!fark) continue
    const anahtar = anahtarFn(x)
    // KTL-309 denetim F1: RPC bütün kolonu yeniden yazar; aynı jsonb kolonun BAŞKA alanına gelen yazım da ezilir. Plan anındaki bütün kolon değeriyle karşılaştırılır.
    const kolonSapmasi = new Set()
    const gorulen = anlik?.get(anahtar)
    if (gorulen) {
      for (const [kolon, f] of Object.entries(fark)) {
        if (!Object.hasOwn(gorulen, kolon) || kolonEsit(f?.eski, gorulen[kolon])) continue
        kolonSapmasi.add(kolon)
        sapma.push({ anahtar, hucre: kolon, kolon, eski: f?.eski ?? null, beklenen: gorulen[kolon] ?? null, kolonEski: f?.eski ?? null })
      }
    }
    // Hücre düzeyi: yalnız YAZILACAK hücreler verilmelidir (zaten-yeni hücre, aynı kolondaki başka bir yazım yüzünden sapma sayılmaz; F2)
    for (const s of hucreler.filter((h) => h.anahtar === anahtar)) {
      const { kolon, alan } = hucreAyir(s.hucre)
      const f = fark[kolon]
      if (!f || kolonSapmasi.has(kolon)) continue
      const eski = alan ? nesne(f.eski)[alan] : f.eski
      const uygun = s.beklenen_eski === null ? bos(eski) : degerEsit(eski, s.beklenen_eski)
      if (!uygun) sapma.push({ anahtar, hucre: s.hucre, eski: eski ?? null, beklenen: s.beklenen_eski, kolonEski: f.eski ?? null })
    }
  }
  return sapma
}

/** Bütün kolon eşitliği: boş (null/undefined/boş nesne) ile boş eşittir; öteki değerler degerEsit ile. */
export function kolonEsit(a, b) {
  const bosMu = (v) => v === undefined || v === null || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0)
  if (bosMu(a) || bosMu(b)) return bosMu(a) && bosMu(b)
  return degerEsit(a, b)
}

/** Kuru koşu RPC yanıtı denetimi (yalnız güncelleme, yalnız izinli kolon). */
export function rpcDenetle(rapor, adet, { izinli, ekleBeklenen = 0 }) {
  const h = []
  const o = rapor?.ozet ?? {}
  if (!rapor?.ok || o.hata) {
    for (const s of rapor?.satirlar ?? []) if (s.hatalar?.length) h.push(`satır ${s.sira}: ${s.hatalar.join('; ')}`)
    if (!h.length) h.push(`rapor başarısız: ${JSON.stringify(o)}`)
  }
  if (o.toplam !== adet) h.push(`satır sayısı ${o.toplam}, beklenen ${adet}`)
  if (o.sil) h.push(`${o.sil} satır siliniyor`)
  // KTL-310: satır ekleme paketinde (ekleBeklenen > 0) RPC'nin bildirdiği ekleme sayısı paketin bildirdiğiyle AYNI olmalı, güncelleme 0 olmalı; öteki paketlerde ekleme yasak
  if ((o.ekle ?? 0) !== ekleBeklenen) h.push(ekleBeklenen ? `${o.ekle ?? 0} satır ekleniyor, paket ${ekleBeklenen} bildirmiş` : `${o.ekle} satır ekleniyor (yalnız güncelleme beklenir)`)
  if (ekleBeklenen && o.guncelle) h.push(`${o.guncelle} satır güncelleniyor (satır ekleme paketi var olan satıra dokunmaz)`)
  // KTL-306 D1b denetim bulgusu: panel kaynaklı ebeveynin satırı RPC'de sessizce 'atlandi' olur (hata değil); kuru koşu yalancı yeşil vermesin
  if (o.atlandi) h.push(`${o.atlandi} satır atlanıyor (katalog_yukle yazmayacak: ebeveyn model panel kaynaklı olabilir)`)
  for (const s of rapor?.satirlar ?? []) {
    const fazla = Object.keys(s.fark ?? {}).filter((k) => !izinli.includes(k))
    if (fazla.length) h.push(`satır ${s.sira}: hedef dışı kolon değişiyor: ${fazla.join(', ')}`)
  }
  return h
}

/**
 * KTL-310 · SATIR EKLEME (yalnız katalog_model_kademe): paketin `yeni_satirlar` listesi canlıda HİÇ kademe satırı olmayan modele kademe satırı ekler.
 * Var olan satıra dokunmaz (modelin canlıda herhangi bir kademe satırı varsa kırmızı), aynı model + kademe_no varsa kırmızı, tavan paketin bildirdiği `yeni_satir_tavani`dır.
 * Geri alma satırı SİLMEZ (DB fiziksel silmeyi engeller): eklenen satır `durum = 'arsiv'` olur (okuyucu yalnız yayındakini görür), yalnız yazılan değerler yerindeyse.
 */
export const YENI_SATIR_TABLO = 'katalog_model_kademe'
export const YENI_SATIR_KOLONLARI = ['etiket_tr', 'etiket_en', 'guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_dba', 'ses_lp_mesafe_m', 'kaynak']
/** ses_lp_dba kolonu (numeric): hücre yazımına KAPALIDIR (yalnız satır eklemede yazılır). */
export const SES_LP_DBA = { tur: 'sayi', min: 0.1, max: 200, ondalik: 1 }
const yeniSatirAlani = (kolon) => (kolon === 'ses_lp_dba' ? SES_LP_DBA : KADEME_ALANLARI[kolon])

function sayiHatasi(ad, kolon, v, sabit) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return `${ad}.${kolon}: sayı olmalı (${JSON.stringify(v)})`
  if (v < sabit.min || v > sabit.max) return `${ad}.${kolon}: ${v} izinli aralık [${sabit.min}, ${sabit.max}] dışında`
  if (sabit.tam && !Number.isInteger(v)) return `${ad}.${kolon}: tam sayı olmalı`
  if (sabit.ondalik != null && Math.abs(v * 10 ** sabit.ondalik - Math.round(v * 10 ** sabit.ondalik)) > 1e-6) return `${ad}.${kolon}: en çok ${sabit.ondalik} ondalık haneli olmalı`
  return null
}

/** @returns {string[]} yeni_satirlar ihlalleri (alan yoksa boş) */
export function yeniSatirIhlalleri(p) {
  const h = []
  if (p?.yeni_satirlar === undefined) return h
  const liste = p.yeni_satirlar
  if (!Array.isArray(liste) || !liste.length) return ['yeni_satirlar boş olmayan dizi olmalı']
  if (!Number.isInteger(p.yeni_satir_tavani) || p.yeni_satir_tavani !== liste.length) h.push(`yeni_satir_tavani ${p.yeni_satir_tavani}, yeni_satirlar ${liste.length} (tavan paketin bildirdiği satır sayısıdır)`)
  const gorulen = new Set()
  const modelBazli = new Map()
  const normalHucreler = new Set((p.satirlar ?? []).map((s) => `${s.tablo}/${s.anahtar}`))
  if ((p.satirlar ?? []).some((s) => s.tablo === YENI_SATIR_TABLO)) h.push(`${YENI_SATIR_TABLO} için hem hücre doldurma (satirlar) hem satır ekleme (yeni_satirlar) aynı pakette olamaz (ayrı paket)`)
  for (const [i, s] of liste.entries()) {
    const ad = `yeni_satirlar[${i}] ${s?.anahtar}`
    if (s?.tablo !== YENI_SATIR_TABLO) { h.push(`${ad}: satır ekleme yalnız ${YENI_SATIR_TABLO} için (tablo "${s?.tablo}")`); continue }
    const b = bilesikAyir(s.anahtar)
    if (!b || !TABLOLAR[YENI_SATIR_TABLO].anahtarBicimi.test(String(s.anahtar))) { h.push(`${ad}: anahtar biçimi geçersiz (<sku>#<kademe_no>)`); continue }
    if (gorulen.has(s.anahtar)) h.push(`${ad}: iki kez`)
    gorulen.add(s.anahtar)
    if (normalHucreler.has(`${s.tablo}/${s.anahtar}`)) h.push(`${ad}: hem satırlar hem yeni_satirlar içinde (var olan satıra dokunulmaz)`)
    const kol = s.kolonlar
    if (!kol || typeof kol !== 'object' || Array.isArray(kol)) { h.push(`${ad}: kolonlar nesne olmalı`); continue }
    const fazla = Object.keys(kol).filter((k) => !YENI_SATIR_KOLONLARI.includes(k))
    if (fazla.length) h.push(`${ad}: yazılamaz kolon: ${fazla.join(', ')} (izinli: ${YENI_SATIR_KOLONLARI.join(', ')})`)
    if (typeof kol.etiket_tr !== 'string' || !kol.etiket_tr || kol.etiket_tr.trim() !== kol.etiket_tr || kol.etiket_tr.length > 80) h.push(`${ad}: etiket_tr dolu, kırpılmış, en çok 80 karakter olmalı`)
    if (kol.etiket_en !== undefined && (typeof kol.etiket_en !== 'string' || !kol.etiket_en || kol.etiket_en.trim() !== kol.etiket_en || kol.etiket_en.length > 80)) h.push(`${ad}: etiket_en dolu, kırpılmış, en çok 80 karakter olmalı`)
    for (const k of Object.keys(kol)) {
      const sabit = yeniSatirAlani(k)
      if (sabit?.tur === 'sayi') { const e = sayiHatasi(ad, k, kol[k], sabit); if (e) h.push(e) }
    }
    if (kol.ses_lp_mesafe_m !== undefined && kol.ses_lp_dba === undefined) h.push(`${ad}: ses_lp_mesafe_m ses değeri (ses_lp_dba) olmadan yazılmaz`)
    const ks = kol.kaynak
    if (!ks || typeof ks !== 'object' || Array.isArray(ks) || bos(ks.ref) || String(ks.ref).length < 10 || bos(ks.tur)) h.push(`${ad}: kaynak {ref (belge, sayfa), tur} yazılmamış`)
    if (bos(s.alinti)) h.push(`${ad}: alıntı (kaynaktaki ham değer) yok`)
    ;(modelBazli.get(b.sku) ?? modelBazli.set(b.sku, []).get(b.sku)).push({ no: b.kademe_no, kol })
  }
  for (const [sku, satirlar] of modelBazli) {
    satirlar.sort((x, y) => x.no - y.no)
    if (!satirlar.every((x, k) => x.no === k + 1)) h.push(`${sku}: kademe numaraları 1'den başlayıp aralıksız olmalı (${satirlar.map((x) => x.no).join(',')})`)
    for (const kolon of ['guc_w', 'debi_m3h', 'ses_lp_dba']) {
      const ihlal = monotonIhlali(satirlar.map((x) => x.kol[kolon]))
      if (ihlal) h.push(`${sku}: hız sırasında ${kolon} azalıyor (${ihlal.onceki} → ${ihlal.deger})`)
    }
  }
  return h
}

/**
 * Satır ekleme plan kararı (canlı okumaya bağlı). `model` {id,durum,ses}, `modelSatirlari` o modelin canlıdaki bütün kademe satırları.
 * @returns {{durum: 'eklenecek'|'canlida-yok'|'yayinda-degil'|'model-kademeli'|'satir-var'}}
 */
export function yeniSatirKarari(model, modelSatirlari, kademeNo) {
  if (!model) return { durum: 'canlida-yok' }
  if (model.durum !== 'yayinda') return { durum: 'yayinda-degil' }
  if (modelSatirlari.some((r) => Number(r.kademe_no) === kademeNo)) return { durum: 'satir-var' }
  if (modelSatirlari.length) return { durum: 'model-kademeli' }
  return { durum: 'eklenecek' }
}

/**
 * En yüksek kademenin ses değeri canlı model değeriyle (teknik.noise_lpa_3m_db) aynı olmalı; tutmayan model pakete girmez.
 * @param {{kol: Record<string, unknown>, no: number}[]} satirlar bir modelin yeni satırları
 * @returns {{durum: 'tamam'|'model-degeri-yok'|'model-degeri-farkli', ayrinti?: string}}
 */
export function modelDegeriKapisi(satirlar, modelSes) {
  const en = [...satirlar].sort((x, y) => y.no - x.no).find((x) => typeof x.kol.ses_lp_dba === 'number')
  if (!en) return { durum: 'tamam' }
  const canli = typeof modelSes === 'string' && modelSes.trim() !== '' ? Number(modelSes.replace(',', '.')) : typeof modelSes === 'number' ? modelSes : NaN
  if (!Number.isFinite(canli)) return { durum: 'model-degeri-yok', ayrinti: 'modelde noise_lpa_3m_db yok' }
  if (Math.abs(canli - en.kol.ses_lp_dba) > 1e-9) return { durum: 'model-degeri-farkli', ayrinti: `en yüksek kademe ${en.kol.ses_lp_dba}, model ${canli}` }
  return { durum: 'tamam' }
}

/** Geri alma: eklenen satır yazılan değerler yerindeyse `arsiv` olur; değişmişse ya da yoksa dokunulmaz. */
export function yeniSatirGeriAl(canli, s) {
  if (!canli) return { durum: 'yok' }
  if (canli.satir_durum === 'arsiv') return { durum: 'zaten-arsiv' }
  const ayni = Object.entries(s.kolonlar).every(([k, v]) => (k === 'kaynak' ? jsonbEsit(canli[k], v) : degerEsit(canli[k], v)))
  return ayni ? { durum: 'geri' } : { durum: 'atla' }
}

/** RPC'ye giden satır (model_id çözümü çağıranda): durum her zaman 'yayinda'. */
export const yeniSatirRpc = (modelId, kademeNo, s) => ({ model_id: modelId, kademe_no: kademeNo, durum: 'yayinda', ...s.kolonlar })
