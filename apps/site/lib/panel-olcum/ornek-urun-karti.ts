import type { OlcumEk } from '@/components/panel/urunler/olcum-ek'

import type { PanelOlcumVerisi, PanelSatir } from './sahte-istemci'

/**
 * Panel ÖLÇÜM YOLU › Ürün kartı örnek verisi (URN-404 ölçüm rotası). Ürün kartı okumalarının (`lib/panel/urunler/kart-*.ts`) ürün listesi RPC'sinin (`ornek-veri.ts`) ÖTESİNDE
 * ihtiyaç duyduğu veri burada durur: model okuma RPC'si (`katalog_panel_model_oku`), ilişki tablosu (`katalog_model_iliski`) ve kartta SKU çözümleyen liste çağrısına
 * tür adı. Model kimlikleri `ornek-veri.ts`'teki `katalog_model`, `katalog_model_gorsel` ve `ORNEK_MODELLER` satırlarıyla AYNIDIR (md-1, md-2); görsel, komşu SKU ve
 * ilişki karşı uçları o satırlardan okunur. Gerçek ürün, firma ya da kişi verisi YOKTUR ("Örnek ..." adları, uydurma değerler). Bu dosya `ornek-veri.ts`'i içe ALMAZ
 * (o bunu içe alır): kiracı kimliği ve taban liste işlevi parametre olarak gelir.
 */

/** Ölçüm adresleri için örnek SKU'lar: `/<dil>/panel-olcum/urunler/<SKU>`. */
export const ORNEK_KART_SKULARI = {
  /** Elle eklenen ürün (kaynak `panel`): düzenlenebilir form, görseller, ilişkiler, iki yönde komşu. */
  dolu: 'ORNEK-A1-125',
  /** Merkezi katalog ürünü (kaynak `unopim`): salt okunur bant, ilişkisiz, yalnız sonraki komşu. */
  merkezi: 'ORNEK-A1-100',
  /**
   * Prototip eşdeğeri (URN-404 yan yana ölçüm): `PanelUrun.dc.html`'in katalog ürünü AVE-13034, prototip katalog kaydı `katalog-2026-10-04.json` `urun["AVE-13034"]` ile AYNI değerlerle
   * (ad, seri, marka, teknik değerler; satış fiyatı prototipte "–" olduğundan YOK). Yalnız ürün kartı ölçüm rotasında vardır (`urunKartiOlcumVerisi`); ortak ölçüm verisine (Ürünler, Görseller listeleri) EKLENMEZ.
   */
  prototip: 'AVE-13034',
} as const

const GUNCELLEME = '2026-12-20T09:00:00.000000+00:00'

/** Kart okuma RPC'sinin döndürdüğü `katalog_model` satırı (kolon adları gerçek şemadır). */
const MODELLER: readonly PanelSatir[] = [
  {
    id: 'md-2',
    aile_id: 'a-1',
    sku: ORNEK_KART_SKULARI.dolu,
    model_kodu: 'A1-125',
    slug_en: 'example-duct-fan-125',
    ad_tr: 'Örnek Kanal Fanı 125',
    ad_en: 'Example Duct Fan 125',
    kisa_aciklama_tr: 'Kanal tipi montaja uygun, düşük gürültülü örnek fan.',
    kisa_aciklama_en: 'Example low-noise fan suited to duct mounting.',
    // Gerçek veritabanı anahtarları (URN-425: Teknik sekmesi türün alanlarını `db` listesinden eşler; prototip `teknik-alanlar` dosyası).
    teknik: { max_delivery_m3h: [1250, 'm³/h'], max_static_pressure_pa: [180, 'Pa'], diameter_mm: 125, ip_rating: 'IP44' },
    ekstra: ['Düşük gürültülü çalışma', 'Kanal tipi montaj'],
    durum: 'yayinda',
    teklif_modu: false,
    kdv_orani: 20,
    kaynak: 'panel',
    updated_at: GUNCELLEME,
  },
  {
    id: 'md-1',
    aile_id: 'a-1',
    sku: ORNEK_KART_SKULARI.merkezi,
    model_kodu: 'A1-100',
    slug_en: 'example-duct-fan-100',
    ad_tr: 'Örnek Kanal Fanı 100',
    ad_en: 'Example Duct Fan 100',
    kisa_aciklama_tr: 'Merkezi katalogdan gelen örnek fan.',
    kisa_aciklama_en: null,
    teknik: { debi: [450, 'm³/h'], basinc: [120, 'Pa'] },
    ekstra: null,
    durum: 'yayinda',
    teklif_modu: false,
    kdv_orani: 20,
    kaynak: 'unopim',
    updated_at: GUNCELLEME,
  },
]

/** Aile (seri) → tür: `ornek-veri.ts`'teki `katalog_aile.kategori_id` ve `katalog_kategori` adlarıyla aynıdır (kart listesinde tür adı bunlardır). */
const TURLER: Readonly<Record<string, { tr: string; en: string }>> = {
  'a-1': { tr: 'Örnek Kanal Fanları', en: 'Example Duct Fans' },
  'a-2': { tr: 'Örnek Kanal Fanları', en: 'Example Duct Fans' },
  'a-3': { tr: 'Örnek Çatı Fanları', en: 'Example Roof Fans' },
}

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

type ListeIslevi = (arguman: Record<string, unknown>) => unknown

/**
 * Kartın SKU çözümlemesi liste RPC'sini `p_sirala = sku` ve `p_boyut = 200` ile çağırır (`kart-okuma.ts`); yalnız o çağrının satırlarına tür adı (TR/EN) eklenir ki kart
 * "Tür" alanını ve UK-22 teknik ölçütünü (türün liste sütunları) çizsin. Ürünler listesi başka boyutla çağırır: görünümü DEĞİŞMEZ.
 */
function kartListesi(taban: ListeIslevi): ListeIslevi {
  return (arguman) => {
    const yanit = taban(arguman)
    if (arguman.p_sirala !== 'sku' || arguman.p_boyut !== 200 || !nesneMi(yanit) || !Array.isArray(yanit.satirlar)) return yanit
    return {
      ...yanit,
      satirlar: (yanit.satirlar as unknown[]).map((s) => {
        if (!nesneMi(s) || typeof s.aile_id !== 'string') return s
        const tur = TURLER[s.aile_id]
        return tur === undefined ? s : { ...s, tur_ad_tr: tur.tr, tur_ad_en: tur.en }
      }),
    }
  }
}

/** `katalog_panel_model_oku(p_tenant, p_id)`: kayıtlı modelin satırı; bulunamazsa `null` (gerçek RPC de satır yok ve başka kiracıyı ayırt etmez). */
function modelOku(arguman: Record<string, unknown>): unknown {
  return MODELLER.find((m) => m.id === arguman.p_id) ?? null
}

/** Ölçüm RPC kayıtlarına EKLENECEK ürün kartı okumaları (`ornek-veri.ts` `rpcler` içine yayılır); `taban` ürün listesi işlevidir. */
export function urunKartiRpcleri(taban: ListeIslevi): Readonly<Record<string, ListeIslevi>> {
  return { katalog_panel_model_liste: kartListesi(taban), katalog_panel_model_oku: modelOku }
}

/** Ölçüm tablolarına EKLENECEK ürün kartı tabloları (`ornek-veri.ts` `tablolar` içine yayılır): `md-2` kaynağından iki giden ilişki (karşı uçlar `katalog_model` md-1, md-3). */
export function urunKartiTablolari(kiraciId: string): Readonly<Record<string, readonly PanelSatir[]>> {
  return {
    katalog_model_iliski: [
      { tenant_id: kiraciId, kaynak_model_id: 'md-2', hedef_model_id: 'md-1', tur: 'alternatif', sira: 2 },
      { tenant_id: kiraciId, kaynak_model_id: 'md-2', hedef_model_id: 'md-3', tur: 'aksesuar', sira: 1 },
    ],
  }
}

/** Ortak liste (`ornek-veri.ts` `PROTOTIP_MODELLER`) AVE-13034'ü zaten taşır (`pm-1`): kart ayrı bir satır EKLEMEZ, o satırın kimliğini kullanır. */
const AVE_MODEL_ID = 'pm-1'

/** Prototip katalog kaydı AVE-13034 (`katalog-2026-10-04.json`): adı, serisi, markası, teknik değerleri (`t`) AYNIDIR (satış fiyatı prototipte "–": örnekte fiyat YOK); stok ve ilişki verisi prototipte de yoktur. */
const AVE_MODEL: PanelSatir = {
  id: AVE_MODEL_ID,
  aile_id: 'pa-1',
  sku: ORNEK_KART_SKULARI.prototip,
  model_kodu: null,
  slug_en: null,
  ad_tr: '12 kW Elektrikli Isıtıcı',
  ad_en: '12 kW Electric Duct Heater',
  kisa_aciklama_tr: null,
  kisa_aciklama_en: null,
  // Prototip değerleri: faz 3, 380 V, 50 Hz, 12 kW (12000 W), uyumlu model AVenS 4000, nominal debi 4000 m³/h.
  // Canlı katalogdaki gibi ÇIPLAK sayı (birim yok); birim özellik sözlüğündedir (voltage_v → V, frequency_hz → Hz, nominal_delivery_m3h → m³/h; `heating_power_w` sözlükte birimsiz, 12000 W → "12 kW").
  teknik: { phase: 3, voltage_v: 380, frequency_hz: 50, heating_power_w: 12000, compatible_model: 'AVenS 4000', nominal_delivery_m3h: 4000 },
  ekstra: null,
  durum: 'yayinda',
  teklif_modu: false,
  kdv_orani: 20,
  kaynak: 'unopim',
  updated_at: GUNCELLEME,
}

/** Prototip katalog kaydının tek fotoğrafı (`g[0]`); yol medya adresi kısıtına uyar. */
const AVE_FOTO = 'https://medya.venthub.com.tr/urun/5da7ffe7a72f2ab1.webp'

/** `ozellik-sozlugu-2026-10-04.json` karşılıkları: alan adı (TR, EN), grup ve birim prototipteki gibidir. */
const AVE_OZELLIKLERI = [
  { anahtar: 'phase', etiket_tr: 'Faz', etiket_en: 'Phase', grup: 'elektrik', birim: null, sira: 10 },
  { anahtar: 'voltage_v', etiket_tr: 'Besleme gerilimi', etiket_en: 'Supply voltage', grup: 'elektrik', birim: 'V', sira: 11 },
  { anahtar: 'frequency_hz', etiket_tr: 'Frekans', etiket_en: 'Frequency', grup: 'elektrik', birim: 'Hz', sira: 13 },
  { anahtar: 'heating_power_w', etiket_tr: 'Isıtma gücü', etiket_en: 'Heating power', grup: 'performans', birim: null, sira: 42 },
  { anahtar: 'nominal_delivery_m3h', etiket_tr: 'Nominal debi', etiket_en: 'Nominal airflow', grup: 'performans', birim: 'm³/h', sira: 11 },
  { anahtar: 'compatible_model', etiket_tr: 'Uyumlu model', etiket_en: 'Compatible model', grup: 'diger', birim: null, sira: 21 },
  // ORNEK-A1-125 kaydının "Kanal çapı / ağız" ve "Koruma sınıfı" değerleri (URN-423): gerçek sözlük anahtarları (`teknik-alanlar.json`: cap → diameter_mm, ip → ip_rating); adı sözlükte olmayan ham anahtar ekrana çıkmaz.
  { anahtar: 'diameter_mm', etiket_tr: 'Kanal çapı / ağız', etiket_en: 'Duct diameter / spigot', grup: 'boyut', birim: 'mm', sira: 30 },
  { anahtar: 'ip_rating', etiket_tr: 'Koruma sınıfı', etiket_en: 'Protection class', grup: 'calisma', birim: null, sira: 40 },
] as const

/**
 * `duct-fans` türünün özellik sözlüğündeki (katalog_ozellik) karşılıkları: site sözlüğünün (`teknik-alanlar.json`) `db` listesinin İLK anahtarı; `noise_lwa_db`, `motor_life_h` ve `sec_kwh_m2_yil`
 * canlı `katalog_ozellik`te yayındadır (OPS ölçümü). `besleme` ve `olcu` alanlarının tek `db` anahtarı YOKTUR (her biri tek metin, canlıda karşılığı birden çok ayrı alan): burada karşılıkları
 * da yoktur, Teknik sekmesinde kapalı kalır ("Henüz açık değil") ve anahtar uydurulmaz (URN-425).
 */
const KANAL_FANI_OZELLIKLERI = [
  { anahtar: 'max_delivery_m3h', etiket_tr: 'Debi', etiket_en: 'Airflow', grup: 'performans', birim: 'm³/h', sira: 11 },
  { anahtar: 'max_static_pressure_pa', etiket_tr: 'Basınç', etiket_en: 'Pressure', grup: 'performans', birim: 'Pa', sira: 12 },
  { anahtar: 'noise_lpa_3m_db', etiket_tr: 'Ses basıncı Lp', etiket_en: 'Sound pressure Lp', grup: 'performans', birim: 'dB(A)', sira: 13 },
  { anahtar: 'noise_lwa_db', etiket_tr: 'Ses gücü LwA', etiket_en: 'Sound power LwA', grup: 'performans', birim: 'dB(A)', sira: 13.5 },
  { anahtar: 'motor_life_h', etiket_tr: 'Motor ömrü', etiket_en: 'Motor life', grup: 'calisma', birim: 'saat', sira: 43 },
  { anahtar: 'sec_kwh_m2_yil', etiket_tr: 'SEC (ortalama iklim)', etiket_en: 'SEC (average climate)', grup: 'elektrik', birim: 'kWh/m²·yıl', sira: 25 },
  { anahtar: 'rpm_max', etiket_tr: 'Devir', etiket_en: 'Speed', grup: 'performans', birim: 'd/dk', sira: 14 },
  { anahtar: 'max_absorbed_power_w', etiket_tr: 'Güç', etiket_en: 'Power', grup: 'elektrik', birim: 'W', sira: 20 },
  { anahtar: 'absorbed_current_a', etiket_tr: 'Akım', etiket_en: 'Current', grup: 'elektrik', birim: 'A', sira: 21 },
  { anahtar: 'phase', etiket_tr: 'Faz', etiket_en: 'Phase', grup: 'elektrik', birim: null, sira: 22 },
  { anahtar: 'motor_type', etiket_tr: 'Motor', etiket_en: 'Motor', grup: 'elektrik', birim: null, sira: 23 },
  { anahtar: 'number_of_speeds', etiket_tr: 'Hız kademesi', etiket_en: 'Speed steps', grup: 'elektrik', birim: null, sira: 24 },
  { anahtar: 'weight_kg', etiket_tr: 'Ağırlık', etiket_en: 'Weight', grup: 'boyut', birim: 'kg', sira: 31 },
  { anahtar: 'max_operating_temperature_c', etiket_tr: 'Çalışma sıcaklığı', etiket_en: 'Operating temperature', grup: 'calisma', birim: '°C', sira: 41 },
  { anahtar: 'insulation_class', etiket_tr: 'Yalıtım / ısıl sınıf', etiket_en: 'Insulation class', grup: 'calisma', birim: null, sira: 42 },
] as const

const islevMi = (x: unknown): x is ListeIslevi => typeof x === 'function'

/**
 * Ürün kartı ölçüm rotasının VERİSİ (URN-404): ortak ölçüm verisi + prototip eşdeğeri AVE-13034 (ortak listedeki satır). Satış fiyatı prototipte "–" olduğundan örnek veriye fiyat EKLENMEZ (OPS kararı 26 Aralık);
 * gerçek yolda fiyat varsa kart gösterir. Eklenenler yalnız kart okumalarının bulduğu yerlerdedir: model okuma RPC'si,
 * görsel galerisi, teknik özellik sözlüğü ve tür satırı. Ortak ölçüm verisi (`PANEL_OLCUM_VERISI`) DEĞİŞMEZ: Ürünler listesi, Görseller ve Teknik alanlar ekranlarının sayıları ve ORNEK-A1-100'ün
 * komşuları aynen kalır (AVE-13034 `katalog_model` tablosuna girmez: komşu okuması onu yalnız kendi kartında "sonraki: ORNEK-A1-100" olarak görür).
 */
export function urunKartiOlcumVerisi(taban: PanelOlcumVerisi): PanelOlcumVerisi {
  const T = taban.kullanici.kiraciId
  const oku = taban.rpcler.katalog_panel_model_oku
  const tablo = (ad: string): readonly PanelSatir[] => taban.tablolar[ad] ?? []
  return {
    ...taban,
    tablolar: {
      ...taban.tablolar,
      // Ürünler ilişkileri ekranının ortak örneği (URN-413: yedi ilişki) DEĞİŞMESİN diye kartın md-2 ilişkileri yalnız bu kart varyantına eklenir.
      katalog_model_iliski: [...tablo('katalog_model_iliski'), ...(urunKartiTablolari(T).katalog_model_iliski ?? [])],
      katalog_model_gorsel: [
        ...tablo('katalog_model_gorsel'),
        { id: 'g-ave-1', tenant_id: T, model_id: AVE_MODEL_ID, yol: AVE_FOTO, foto_turu: 'model', sira: 1, alt_tr: '12 kW Elektrikli Isıtıcı', alt_en: '12 kW Electric Duct Heater', durum: 'yayinda', created_at: '2026-12-11T10:00:00Z' },
      ],
      katalog_kategori: [
        // Örnek kanal fanı türü prototipteki türle aynı kodu taşır (`duct-fans`); liste sütunları prototipin varsayılanıdır (debi, basınç, ses → gerçek anahtarlar).
        ...tablo('katalog_kategori').map((k) => (k.id === 'k-1' ? { ...k, kod: 'duct-fans', kart_kolonlari: ['max_delivery_m3h', 'max_static_pressure_pa', 'noise_lpa_3m_db'] } : k)),
        { id: 'k-3', tenant_id: T, kod: 'electric-duct-heaters', ad_tr: 'Elektrikli Kanal Isıtıcıları', ad_en: 'Electric Duct Heaters', baslik: false, durum: 'yayinda', kart_kolonlari: [] },
      ],
      katalog_ozellik_grup: [
        ...tablo('katalog_ozellik_grup'),
        { tenant_id: T, kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 3, durum: 'yayinda' },
        { tenant_id: T, kod: 'boyut', etiket_tr: 'Boyut ve ağırlık', etiket_en: 'Size and weight', sira: 4, durum: 'yayinda' },
        { tenant_id: T, kod: 'calisma', etiket_tr: 'Çalışma koşulu', etiket_en: 'Operating conditions', sira: 5, durum: 'yayinda' },
        { tenant_id: T, kod: 'diger', etiket_tr: 'Diğer özellikler', etiket_en: 'Other features', sira: 6, durum: 'yayinda' },
      ],
      katalog_ozellik: [
        ...tablo('katalog_ozellik'),
        ...AVE_OZELLIKLERI.map((o): PanelSatir => ({ tenant_id: T, ...o, durum: 'yayinda' })),
        ...KANAL_FANI_OZELLIKLERI.filter((o) => !AVE_OZELLIKLERI.some((a) => a.anahtar === o.anahtar)).map((o): PanelSatir => ({ tenant_id: T, ...o, durum: 'yayinda' })),
      ],
    },
    rpcler: {
      ...taban.rpcler,
      ...(islevMi(oku) ? { katalog_panel_model_oku: (arguman: Record<string, unknown>): unknown => (arguman.p_id === AVE_MODEL_ID ? AVE_MODEL : oku(arguman)) } : {}),
    },
  }
}

/**
 * Kartın BOŞ hâli (`?bos=1`): verilen kart ölçüm verisinin (liste ve kayıtlar DOLU kalır) üstüne, kartta görsel ve ilişki OLMAYAN ürün çizilsin diye iki tablo boşaltılır. Kart, komşu ve teknik sözlük aynen kalır
 * (kayıt VAR ama görseli ve ilişkisi YOK hâli); kayıt bulunmayan hâl `404` ölçümüdür (var olmayan SKU).
 */
export function urunKartiBosVerisi(veri: PanelOlcumVerisi): PanelOlcumVerisi {
  return { ...veri, tablolar: { ...veri.tablolar, katalog_model_gorsel: [], katalog_model_iliski: [] } }
}

/**
 * Ölçüm EK verisi (yalnız prototip ürünü AVE-13034): prototipte değeri olan ama depoda GERÇEK veri yolu bulunmayan kutular. Değerler `PanelUrun.dc.html` açıkken ölçülen kareden
 * alınmıştır (1366, AVE-13034, veri yüklendikten sonra): Stok, Yolda, Ayrılmış "0 adet", Son alış "–"; Tekliflerde 0, 0, 0; Bağlantılar Ürün ağacı 0, Tedarik 0; Eksik bilgiler
 * (Tedarikçi / alış fiyatı yok, GTİP yok; Satış fiyatı yok karttan hesaplanır, prototipteki "Teknik değer yok" bu örnekte teknik değer olduğundan çıkmaz); Ürün tipi Mamul, Faturalama "Teslim edilen miktar", Satış birimi "adet"; GTİP, Menşei ve Barkod prototipte DEĞER değil ipucudur
 * (8414.59, Ör. Türkiye, 8690000000000), burada da ipucu olarak çizilir. Başka SKU için ek veri yoktur (`undefined`): o kartlar "Henüz açık değil" der. Metinler çağıranın sözlüğünden gelir.
 */
export function prototipOlcumEki(sku: string, metin: Readonly<Record<string, string>>): OlcumEk | undefined {
  if (sku.trim().toLowerCase() !== ORNEK_KART_SKULARI.prototip.toLowerCase()) return undefined
  return {
    stok: { stok: 0, yolda: 0, ayrilmis: 0, sonAlis: null },
    teklif: { acik: 0, kazanilan: 0, toplam: 0 },
    baglanti: { agac: 0, tedarik: 0 },
    eksik: [
      { id: 'tedarik', sekme: 'tedarik' },
      { id: 'gtip', sekme: 'genel' },
    ],
    alanlar: {
      tip: { deger: metin['pk.tip-mamul'] ?? '' },
      'fat-pol': { deger: metin['pk.fat-pol-teslim'] ?? '' },
      'lj-birim': { deger: metin['pk.b-adet'] ?? '' },
      'lj-gtip': { yerTutucu: '8414.59' },
      'lj-mensei': { yerTutucu: metin['pk.lj-mensei-ipucu'] ?? '' },
      barkod: { yerTutucu: '8690000000000' },
    },
  }
}
