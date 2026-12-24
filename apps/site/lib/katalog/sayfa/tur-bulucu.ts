import type { Json } from '@db/database.types'
import { SES_ANAHTARLARI } from './ses-alani'

/**
 * Ürün türü sayfasının "Seçiminiz" paneli kuralı (URN-259; şartname TR-32…TR-46). SAF ve hafiftir: İSTEMCİ paketine de girer, bu yüzden
 * hiçbir ağır modül (sözlük, rota, servis) içe almaz.
 *
 * Kaynak: prototip `UrunTuru.dc` (bulucu: `adayCip`, `secKos`, `yazB`) ve `_kart/katalog.js` v=s115 `kosul.v2.teknik` (soru tanımları).
 * Prototip kuralı aynen: her teknik tercih için türün (seçime uyan) modellerinden değerler sayılır; en az İKİ farklı değer varsa o
 * sorunun en çok modeli olan 4 değeri çip olur ("etiket · n"); seçili tercihin çipi "✕ etiket" olur ve kendi sorusunun öteki çiplerini
 * kaldırır. Seçim adreste `?b=~motor.AC~cap.100` olarak durur (iş seçimi `b=is.<iş>~...` biçimindeki ön parça korunur, bu panelde süzmez).
 *
 * Katalogda karşılığı olmayan iki prototip sorusu bu türde zaten tek değerlidir ve çip üretmez: "kimya" (yalnız asit dayanımlı türde `var`)
 * ve "ısıtıcı"/"cihaz" (yalnız hava perdesi ve hız kontrol türlerinde); tür kimliğinden türediklerinden bir türün modellerinde ikinci
 * değer çıkmaz. Bu yüzden kural dışındadır (rapor: URN-259).
 */

/** Sıra prototip `kosul.v2.teknik` sırasıdır; çipler bu sırayla dizilir. */
export const BULUCU_SORULARI = ['faz', 'motor', 'cap', 'ses', 'kontrol', 'atex', 'sicak', 'ip'] as const
export type BulucuSorusu = (typeof BULUCU_SORULARI)[number]

/** Bir modelin soru başına değeri; değeri olmayan soru yoktur (prototip `f(u) == null`). */
export type BulucuDegerleri = Partial<Record<BulucuSorusu, string>>
export type BulucuKosulu = Partial<Record<BulucuSorusu, string>>

export interface BulucuAdayi {
  soru: BulucuSorusu
  deger: string
  n: number
}

/** Bir soru için en çok gösterilen çip sayısı (prototip: soru başına en çok 4). */
export const SORU_BASINA_CIP = 4

function nesne(teknik: Json): Record<string, Json | undefined> {
  return teknik !== null && typeof teknik === 'object' && !Array.isArray(teknik) ? teknik : {}
}

/** Sayı ya da sayı yazan metin; boş, NaN ve sonsuz `null`. */
function sayi(v: Json | undefined): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

/** Katalog işaret alanı (`has_humidistat`, `has_timer`): `true`, 1 ya da "true". */
function isaret(v: Json | undefined): boolean {
  return v === true || v === 1 || (typeof v === 'string' && v.trim().toLocaleLowerCase('en-US') === 'true')
}

function doluMu(v: Json | undefined): boolean {
  if (v === undefined || v === null || v === false || v === 0) return false
  return typeof v === 'string' ? v.trim() !== '' : true
}

/**
 * Modelin bulucu değerleri (prototip `kosul.v2.teknik[].f`). Ses yalnız dB(A)'dır (3 m ses basıncı ayrı ölçüm, karıştırılmaz);
 * kontrol, hiçbiri yoksa "sade"dir (değeri olmayan model de sensörsüz sayılır: prototip aynı).
 */
export function bulucuDegerleri(teknik: Json): BulucuDegerleri {
  const t = nesne(teknik)
  const sonuc: BulucuDegerleri = {}
  const faz = sayi(t.phase)
  if (faz === 1) sonuc.faz = '1'
  else if (faz === 3) sonuc.faz = '3'
  const motor = typeof t.motor_type === 'string' ? t.motor_type.toLocaleUpperCase('en-US') : ''
  if (motor.includes('EC')) sonuc.motor = 'EC'
  else if (motor.includes('AC')) sonuc.motor = 'AC'
  const cap = sayi(t.diameter_mm)
  if (cap !== null && cap !== 0) sonuc.cap = String(Math.round(cap))
  const ses = sayi(t[SES_ANAHTARLARI[0]]) ?? sayi(t[SES_ANAHTARLARI[1]])
  if (ses !== null) sonuc.ses = ses <= 40 ? 'a' : ses <= 50 ? 'b' : 'c'
  sonuc.kontrol = isaret(t.has_humidistat) ? 'nem' : isaret(t.has_timer) ? 'zaman' : 'sade'
  sonuc.atex = doluMu(t.atex_zone) || doluMu(t.atex_marking) ? 'var' : 'yok'
  const sicak = sayi(t.max_operating_temperature_c) ?? sayi(t.max_ambient_temp_c)
  if (sicak !== null) sonuc.sicak = sicak >= 60 ? 'var' : 'yok'
  const ip = typeof t.ip_rating === 'string' ? /IP\s?(\d)(\d)/i.exec(t.ip_rating) : null
  if (ip !== null) sonuc.ip = Number(ip[1]) >= 5 && Number(ip[2]) >= 5 ? 'dis' : 'ic'
  return sonuc
}

/** Seçili tercihlerin hepsine uyan modeller (VE). Boş seçim hepsini verir. */
export function kosulSuz<M extends { bul: BulucuDegerleri }>(modeller: readonly M[], kosul: BulucuKosulu): M[] {
  const secili = BULUCU_SORULARI.filter((q) => kosul[q] !== undefined)
  return modeller.filter((m) => secili.every((q) => m.bul[q] === kosul[q]))
}

/**
 * Prototipteki TÜM teknik tercih çipleri, prototip sırasıyla (`kosul.v2.teknik`), ve her birinin BEKLEDİĞİ veri alanı (URN-259).
 * Değer ayıran (en az iki değer) soru gerçek çip olur; ayırmayan ya da alanı hiçbir modelde okunmayan soru prototipteki yerinde ve
 * metniyle (`ds.bul-q-<soru>`) YER TUTUCU çip olarak çizilir: tıklanmaz, seçenek ve sayım taşımaz, sonucu DEĞİŞTİRMEZ (sahte sayı ya da
 * süzme yok). Alan dolunca kendiliğinden gerçek çipe döner. `kimya`, `isitici`, `cihaz` tür kimliğinden türediği için bir türün
 * modellerinde tek değerlidir: bu sayfada hep yer tutucudur.
 */
export const CIP_SIRASI = ['faz', 'motor', 'cap', 'ses', 'kontrol', 'atex', 'kimya', 'sicak', 'isitici', 'cihaz', 'ip'] as const
export type CipKimligi = (typeof CIP_SIRASI)[number]

export const CIP_VERI_ALANLARI: Readonly<Record<CipKimligi, string>> = {
  faz: 'katalog_model.teknik.phase (1 | 3)',
  motor: 'katalog_model.teknik.motor_type (EC | AC)',
  cap: 'katalog_model.teknik.diameter_mm',
  ses: 'katalog_model.teknik.noise_lpa_3m_db, yoksa noise_level_db_a (≤40 | 41-50 | >50)',
  kontrol: 'katalog_model.teknik.has_humidistat | has_timer',
  atex: 'katalog_model.teknik.atex_zone | atex_marking (prototipte ayrıca seri adı "atex")',
  kimya: 'tür kodu acid-resistant-fans',
  sicak: 'katalog_model.teknik.max_operating_temperature_c | max_ambient_temp_c (≥60 °C)',
  isitici: 'tür kodu electric-heated-air-curtains | unheated-air-curtains',
  cihaz: 'tür kodu frequency-converters | speed-controllers',
  ip: 'katalog_model.teknik.ip_rating (IP55+ dış ortam)',
}

/** Bir sorunun seçimi kalkmış hâli (girdiyi değiştirmez). */
export function kosulKaldir(kosul: BulucuKosulu, soru: BulucuSorusu): BulucuKosulu {
  const sonuc: BulucuKosulu = {}
  for (const q of BULUCU_SORULARI) {
    const v = kosul[q]
    if (q !== soru && v !== undefined) sonuc[q] = v
  }
  return sonuc
}

/**
 * Henüz seçilmemiş sorular için çip adayları: `kalan` (seçime uyan modeller) üzerinden sayılır; yalnız sonucu AYIRAN soru (en az iki
 * farklı değer) çip üretir; değerler model sayısına göre azalan, eşitlikte ilk görülen sırayla (prototip `Object.keys` sırası).
 */
export function bulucuAdaylari(kalan: ReadonlyArray<{ bul: BulucuDegerleri }>, kosul: BulucuKosulu): BulucuAdayi[] {
  const sonuc: BulucuAdayi[] = []
  for (const soru of BULUCU_SORULARI) {
    if (kosul[soru] !== undefined) continue
    const sayac = new Map<string, number>()
    for (const m of kalan) {
      const v = m.bul[soru]
      if (v !== undefined) sayac.set(v, (sayac.get(v) ?? 0) + 1)
    }
    if (sayac.size < 2) continue
    const sirali = [...sayac.entries()].sort((a, b) => b[1] - a[1]).slice(0, SORU_BASINA_CIP)
    for (const [deger, n] of sirali) sonuc.push({ soru, deger, n })
  }
  return sonuc
}

export interface BAdresi {
  /** Ön parça (`is.<iş>`): bu panelde süzmez, adreste olduğu gibi korunur. */
  on: string
  kosul: BulucuKosulu
  /** Tanınmayan koşullar (örn. `debi.500`): adreste olduğu gibi korunur. */
  ek: string[]
}

const soruMu = (s: string): s is BulucuSorusu => (BULUCU_SORULARI as readonly string[]).includes(s)

/** `?b=` değerini ayrıştırır (prototip `isDurum`/`isKod`). Bozuk ya da boş değer boş seçim verir. */
export function bAdresiniOku(b: string | null): BAdresi {
  const sonuc: BAdresi = { on: '', kosul: {}, ek: [] }
  if (b === null || b.trim() === '') return sonuc
  const parcalar = b.split('~')
  const ilk = parcalar[0] ?? ''
  if (ilk !== '') sonuc.on = ilk
  for (const p of parcalar.slice(1)) {
    const nokta = p.indexOf('.')
    const soru = nokta > 0 ? p.slice(0, nokta) : ''
    const deger = nokta > 0 ? p.slice(nokta + 1) : ''
    if (soruMu(soru) && deger !== '') sonuc.kosul[soru] = deger
    else if (p !== '') sonuc.ek.push(p)
  }
  return sonuc
}

/** `bAdresiniOku`nun tersi; hiçbir şey yoksa boş dize (adresten `b` kalkar). */
export function bAdresiniYaz(on: string, kosul: BulucuKosulu, ek: readonly string[]): string {
  const cift = BULUCU_SORULARI.flatMap((q) => (kosul[q] === undefined ? [] : [`${q}.${kosul[q]}`]))
  const sonrasi = [...cift, ...ek]
  if (on === '' && sonrasi.length === 0) return ''
  return [on, ...sonrasi].join('~')
}
