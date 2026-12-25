/**
 * ÜÇLÜ KONTROL: gerekçeli "KABUL EDİLEN FARK" listesi (KTL-192, OPS hükmü 22 Aralık). SAF veri modülü (dosya, ağ yok).
 *
 * Bir satır yalnız TAM OLARAK bu değer çiftinde (İçerik, UnoPIM, canlı) kabul edilir; üç değerden biri değişirse kayıt eşleşmez ve satır
 * yeniden KIRMIZI olur (kabul sessizce kalıcı olmaz). Her kayıtta neden ve kanıt dosyası zorunludur (testle kilitli).
 * Kanıt dosyası: docs/audits/kabul-edilen-farklar-2026-12-22.md (sayfa ve ölçüm ayrıntısı orada).
 *
 * Kapsam DIŞI (kabul listesinde olmayanlar): AVE-248636106, VRT-11177, VRT-11903, VRT-16257 (üretici sayfası İçerik'i doğruladı, UnoPIM düzeltilir: duzeltme4 paketi),
 * SEA-61103110 rpm_max (kod sayfada yok, üretici sorusu bekliyor).
 */

const KANIT = 'docs/audits/kabul-edilen-farklar-2026-12-22.md'

const STORM_NEDEN = 'İçerik q/p alanı, SEAT broşürü "NOISE LEVELS" tablosundaki ses ölçüm noktasının debi ve basıncını taşır (çalışma noktası, eğrinin ortasında; en yüksek debi ya da basınç değil). UnoPIM değeri P.23 seri zarfıdır (model değeri değil). İkisi farklı büyüklüktür, eşitlenmez.'

/** [sku, alan, İçerik, UnoPIM, canlı] — Storm 28 değer (SEAT broşürü Kasım 2024, P.23-P.31). */
const STORM = [
  ['SEA-61102000', 'max_delivery_m3h', 80, 200, 200], ['SEA-61102000', 'max_static_pressure_pa', 79, 600, 600],
  ['SEA-61102003', 'max_delivery_m3h', 80, 200, 200], ['SEA-61102003', 'max_static_pressure_pa', 79, 600, 600],
  ['SEA-61102010', 'max_delivery_m3h', 80, 200, null], ['SEA-61102010', 'max_static_pressure_pa', 79, 600, null],
  ['SEA-61103000', 'max_delivery_m3h', 157, 200, 200], ['SEA-61103000', 'max_static_pressure_pa', 308, 600, 600],
  ['SEA-61103003', 'max_delivery_m3h', 157, 200, 200], ['SEA-61103003', 'max_static_pressure_pa', 308, 600, 600],
  ['SEA-61103010', 'max_delivery_m3h', 157, 200, 200], ['SEA-61103010', 'max_static_pressure_pa', 308, 600, 600],
  ['SEA-61122000', 'max_delivery_m3h', 175, 500, 500], ['SEA-61122003', 'max_delivery_m3h', 175, 500, 500], ['SEA-61122010', 'max_delivery_m3h', 175, 500, 500],
  ['SEA-61123000', 'max_delivery_m3h', 346, 500, 500], ['SEA-61123003', 'max_delivery_m3h', 346, 500, 500], ['SEA-61123010', 'max_delivery_m3h', 346, 500, 500],
  ['SEA-61143000', 'max_delivery_m3h', 780, 1000, 1000], ['SEA-61143000', 'max_static_pressure_pa', 1155, 1700, 1700],
  ['SEA-61143003', 'max_delivery_m3h', 780, 1000, 1000], ['SEA-61143003', 'max_static_pressure_pa', 1155, 1700, 1700],
  ['SEA-61143010', 'max_delivery_m3h', 780, 1000, 1000], ['SEA-61143010', 'max_static_pressure_pa', 1155, 1700, 1700],
  ['SEA-61163000', 'max_delivery_m3h', 855, 1800, 1800], ['SEA-61163000', 'max_static_pressure_pa', 1970, 3000, 3000],
  ['SEA-61163003', 'max_delivery_m3h', 855, 1800, 1800], ['SEA-61163003', 'max_static_pressure_pa', 1970, 3000, 3000],
]

/** HRI flat, Vorticel E, tiracamino: ayrı gerekçeler. */
const DIGER = [
  { sku: 'VRT-11281', alan: 'max_delivery_m3h', icerik: 206, unopim: 210, canli: 210, neden: 'MEV 188510 aynı katalogda iki farklı tablo basar: s.64 teknik tablo 206, s.66 "MAX FLOW RATE" tablosu 210. İçerik s.64, UnoPIM s.66 değerini taşır; hangisinin "en çok" olduğu başlıktan çıkmaz, üretici sorusu defterde (HRI flat).' },
  { sku: 'VRT-11281', alan: 'max_pressure_pa', icerik: 426, unopim: 475, canli: 475, neden: 'Aynı sayfa çifti: s.64 "(PA)" sütunu 426, s.66 "MAX PRESSURE Pa" 475. Hangisinin en yüksek basınç olduğu başlıktan çıkmaz, üretici sorusu defterde (HRI flat).' },
  { sku: 'VRT-41154', alan: 'max_delivery_m3h', icerik: 3900, unopim: 4800, canli: 4800, neden: 'Industrial Ventilation 163043 s.5: 41154 kodu iki satıra basılı (E 454 T 3900 m³/h, E 504 T 4800 m³/h); İçerik birini, UnoPIM ötekini almış, kodun hangi modele ait olduğu sayfadan çıkmaz; üretici sorusu defterde (Vorticel E).' },
  { sku: 'VRT-41154', alan: 'max_pressure_pa', icerik: 147, unopim: 115, canli: 115, neden: 'Aynı sayfa ve aynı çift satır: E 454 T 147 Pa, E 504 T 115 Pa; üretici sorusu defterde (Vorticel E).' },
  { sku: 'VRT-15000', alan: 'max_delivery_m3h', icerik: 910, unopim: 750, canli: 750, neden: 'Tiracamino için değer kaynağı kaynak dizininde YOK: İçerik değerinin dayandığı belge (Tiracamino ürün kataloğu ya da OPS-327 teknik veri föyü) dizine alınmadı; 910 hiçbir sayfada doğrulanamadı, UnoPIM 750 yalnız AVenS fiyat listesi s.29\'da. Belge dizine girince kaydı yeniden değerlendirilir (defter §2.5).' },
  { sku: 'VRT-15000', alan: 'max_pressure_pa', icerik: 255, unopim: 186, canli: 186, neden: 'Aynı belge eksikliği: 255 ve 186 hiçbir kaynak sayfada doğrulanamadı (defter §2.5, tiracamino).' },
]

/** @type {Array<{sku:string, alan:string, icerik:number, unopim:number, canli:number|null, neden:string, kanit:string}>} */
export const KABUL_EDILEN_FARKLAR = [
  ...STORM.map(([sku, alan, icerik, unopim, canli]) => ({ sku, alan, icerik, unopim, canli, neden: STORM_NEDEN, kanit: KANIT })),
  ...DIGER.map((d) => ({ ...d, kanit: KANIT })),
]
