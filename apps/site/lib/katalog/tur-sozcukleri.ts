import type { Dil } from '@/lib/dil'

/**
 * Seri adı ürünün türünü söylüyor mu (URN-245, Recep kararı 20 Ara). Söylüyorsa kartın seri satırına tür eklenmez
 * ("Vort HR Isı Geri Kazanım"). Kural sözcük tabanlıdır, dile göre; seri kodu listesi yoktur.
 */
const TUR_SOZCUKLERI: Record<Dil, RegExp> = {
  tr: /fan|aspiratör|vantilatör|perde|cihaz|ısıtıcı|soğutucu|anahtar|sürücü|ünite|batarya|s[ae]p[ae]ratör|klape|filtre|susturucu|panjur|menfez|kumanda|regülatör|sensör|geri kazanım|nem alma|konvertör|invertör|aksesuar/,
  en: /fan|curtain|unit|heater|cooler|switch|drive|controller|coil|separator|damper|filter|silencer|louvre|grille|regulator|sensor|recovery|dehumidifier|ventilator|exchanger|converter|inverter|accessor/,
}

export function turYaziyor(ad: string, dil: Dil): boolean {
  return TUR_SOZCUKLERI[dil].test(ad.toLocaleLowerCase(dil === 'en' ? 'en-US' : 'tr-TR'))
}

/**
 * Kısa tekil tür adı sözlük anahtarı, kategori düğümünün KANONİK koduna göre (URN-403, Recep onaylı liste, OPS 25 Ara). Ad metninden
 * türetilmez; çoğul → tekil çekimi yoktur. Listede olmayan kategori (ör. `spare-parts-sensors`: onay yok) kartta tür eklemez.
 * Isı geri kazanım türlerinde prototipin kısa adı zaten sözlükte var (`kat.igk.kisa`); yinelenmez.
 */
export const TUR_TEKIL_ANAHTARLARI = {
  'bathroom-toilet-fans': 'tur.tekil.bathroom-toilet-fans',
  'axial-industrial-fans': 'tur.tekil.axial-industrial-fans',
  'centrifugal-fans': 'tur.tekil.centrifugal-fans',
  'ducted-central-hrv': 'kat.igk.kisa',
  'single-room-hrv': 'kat.igk.kisa',
  'duct-fans': 'tur.tekil.duct-fans',
  'smoke-exhaust-fans': 'tur.tekil.smoke-exhaust-fans',
  'roof-fans': 'tur.tekil.roof-fans',
  'cabinet-fans': 'tur.tekil.cabinet-fans',
  'jet-fans': 'tur.tekil.jet-fans',
  'atex-fans': 'tur.tekil.atex-fans',
  'acid-resistant-fans': 'tur.tekil.acid-resistant-fans',
  'frequency-converters': 'tur.tekil.frequency-converters',
  'plug-fans': 'tur.tekil.plug-fans',
  'merkezi-egzoz': 'tur.tekil.merkezi-egzoz',
  'mekanik-aksesuar': 'tur.tekil.mekanik-aksesuar',
  dehumidifiers: 'tur.tekil.dehumidifiers',
  'unheated-air-curtains': 'tur.tekil.unheated-air-curtains',
  'electric-heated-air-curtains': 'tur.tekil.electric-heated-air-curtains',
  'chimney-fans': 'tur.tekil.chimney-fans',
  'industrial-ceiling-fans': 'tur.tekil.industrial-ceiling-fans',
  'speed-controllers': 'tur.tekil.speed-controllers',
  'electric-duct-heaters': 'tur.tekil.electric-duct-heaters',
  'water-coil-duct-heaters': 'tur.tekil.water-coil-duct-heaters',
  'shelter-ventilation': 'tur.tekil.shelter-ventilation',
} as const

/**
 * Karşılaştırma dilden bağımsız katlanır: tr-TR'de "VORTICE" küçülünce "vortıce" olur ve "Vortice" ile eşleşmezdi (İ, ı, I hepsi i).
 * Uzunluğu korur (İ ve ı tek karakter kalır), böylece katlanmış metindeki konum özgün metne uygulanabilir.
 */
const kat = (s: string): string => s.replace(/[İı]/g, 'i').toLocaleLowerCase('en-US')

/** `metin` içinde `marka` sözcük sınırıyla geçiyor mu ("Vortice Vorticel" içinde "Vortice" geçer, "Vort" geçmez). */
function markaGeciyor(metin: string, marka: string): boolean {
  const m = kat(metin)
  const k = kat(marka)
  for (let yer = m.indexOf(k); yer !== -1; yer = m.indexOf(k, yer + 1)) {
    const once = yer === 0 || /\s/.test(m.charAt(yer - 1))
    const sonra = yer + k.length >= m.length || /\s/.test(m.charAt(yer + k.length))
    if (once && sonra) return true
  }
  return false
}

/** Baştaki marka (sözcük sınırıyla) atılır; geriye bir şey kalmıyorsa ad dokunulmaz. */
function bastakiMarkayiAt(ad: string, marka: string): string {
  const m = kat(ad)
  const k = kat(marka)
  if (!m.startsWith(k) || !(m.length === k.length || /\s/.test(m.charAt(k.length)))) return ad
  const kalan = ad.slice(marka.length).trimStart()
  return kalan === '' ? ad : kalan
}

/** Marka adı baştan arka arkaya tekrarlanıyorsa ("Vortice Vortice X") tek bırakılır. */
function markaTekrariniAt(ad: string, marka: string): string {
  let kalan = ad.trim()
  const k = kat(marka)
  const tekrar = `${k} ${k}`
  // Sözcük sınırı şart: "Vortice Vorticel" markanın iki kez yazılması değildir.
  const tekrarVar = (): boolean => {
    const m = kat(kalan)
    return m.startsWith(tekrar) && (m.length === tekrar.length || /\s/.test(m.charAt(tekrar.length)))
  }
  while (tekrarVar()) kalan = kalan.slice(marka.length + 1).trimStart()
  return kalan
}

export interface SeriSatiriGirdisi {
  /** Serinin KISA adı (`aileKisaAdi`; yoksa uzun ad). */
  seriAdi: string | null
  /** Kartın başlığı (ürün adı) olarak çizilen metin: marka içeriyorsa seri satırında marka yazılmaz (`markaAyri` false iken ölçülür). */
  urunAdi: string
  /** Kategorinin kısa tekil tür adı (`turTekilAdlari`); yoksa tür eklenmez. */
  turAdi?: string | undefined
  markaAdi?: string | undefined
  /**
   * Marka kartta/satırda AYRI bir alanda yazılıyor (grup, tür sayfası, arama satırları: GR-65, URN-374). True iken marka seri satırına
   * EKLENMEZ ve kısa adın başında varsa atılır. False (ana sayfa ve mahal kartı: marka ayrı yazılmaz) iken marka ürün adında yoksa başa eklenir.
   */
  markaAyri?: boolean
  dil: Dil
}

/**
 * Ürün kartının seri satırı, TEK yazıcı (URN-403, OPS hükmü 25 Ara): "<seri kısa adı> · <kısa tekil tür>".
 *  - Marka kartın hiçbir yerinde yazılmıyorsa (ana sayfa, mahal: `markaAyri` false) ürün adı markayı içermiyorsa marka seri adının başına bir kez
 *    gelir ("Casals NIMUS"); ürün adı markayı içeriyorsa ya da kısa adın kendisi markayı içeriyorsa tekrar yoktur. Marka ayrı alandaysa
 *    (`markaAyri` true: grup, tür, arama satırları) seri satırına marka girmez, kısa adın başındaki marka atılır.
 *  - Ad türü zaten söylüyorsa ya da tür adı yoksa tür eklenmez.
 * Ana sayfa, mahal şeridi, tür ve grup listesi ile arama kartları bunu kullanır. Ad yoksa null. Uzun ad yalnız seri sayfasındadır.
 */
export function seriSatiri({ seriAdi, urunAdi, turAdi, markaAdi, markaAyri = false, dil }: SeriSatiriGirdisi): string | null {
  if (seriAdi === null) return null
  const marka = markaAdi?.trim() ?? ''
  let ad = seriAdi.trim()
  if (marka !== '') {
    ad = markaTekrariniAt(ad, marka)
    if (markaAyri || markaGeciyor(urunAdi, marka)) ad = bastakiMarkayiAt(ad, marka)
    else if (!markaGeciyor(ad, marka)) ad = `${marka} ${ad}`
  }
  const tur = turAdi?.trim() ?? ''
  return tur === '' || turYaziyor(ad, dil) || kat(ad).includes(kat(tur)) ? ad : `${ad} · ${tur}`
}
