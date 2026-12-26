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
   * (ad, seri, marka, teknik değerler, net fiyat). Yalnız ürün kartı ölçüm rotasında vardır (`urunKartiOlcumVerisi`); ortak ölçüm verisine (Ürünler, Görseller listeleri) EKLENMEZ.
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
    teknik: { debi: [1250, 'm³/h'], basinc: [180, 'Pa'], cap: 125, ip_sinifi: 'IP44' },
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

const AVE_MODEL_ID = 'md-7'
const AVE_AILE_AD = 'AVenS Elektrikli Kanal Isıtıcıları'

/** Prototip katalog kaydı AVE-13034 (`katalog-2026-10-04.json`): adı, serisi, markası, teknik değerleri (`t`) ve net fiyatı (`p[0]`, KDV hariç) AYNIDIR; stok ve ilişki verisi prototipte de yoktur. */
const AVE_MODEL: PanelSatir = {
  id: AVE_MODEL_ID,
  aile_id: 'a-4',
  sku: ORNEK_KART_SKULARI.prototip,
  model_kodu: null,
  slug_en: null,
  ad_tr: '12 kW Elektrikli Isıtıcı',
  ad_en: '12 kW Electric Duct Heater',
  kisa_aciklama_tr: null,
  kisa_aciklama_en: null,
  // Prototip değerleri: faz 3, 380 V, 50 Hz, 12 kW (12000 W), uyumlu model AVenS 4000, nominal debi 4000 m³/h.
  teknik: { phase: 3, voltage_v: [380, 'V'], frequency_hz: [50, 'Hz'], heating_power_w: [12, 'kW'], compatible_model: 'AVenS 4000', nominal_delivery_m3h: [4000, 'm³/h'] },
  ekstra: null,
  durum: 'yayinda',
  teklif_modu: false,
  kdv_orani: 20,
  kaynak: 'unopim',
  updated_at: GUNCELLEME,
}

/** Ürünler liste RPC'sinin satır biçimi (`ornek-veri.ts` `ORNEK_MODELLER` ile aynı kolonlar) + tür adı; fiyat prototipin net (KDV hariç) liste fiyatıdır. */
const AVE_LISTE_SATIRI: PanelSatir = {
  id: AVE_MODEL_ID,
  sku: ORNEK_KART_SKULARI.prototip,
  model_kodu: null,
  ad_tr: '12 kW Elektrikli Isıtıcı',
  ad_en: '12 kW Electric Duct Heater',
  aile_id: 'a-4',
  aile_ad_tr: AVE_AILE_AD,
  marka_ad: 'AVenS',
  durum: 'yayinda',
  teklif_modu: false,
  kdv_orani: 20,
  gorsel_sayisi: 1,
  stok_adedi: null,
  fiyat: { min: 43925.11, max: 43925.11, para_birimi: 'TRY' },
  tur_ad_tr: 'Elektrikli Kanal Isıtıcıları',
  tur_ad_en: 'Electric Duct Heaters',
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
] as const

const islevMi = (x: unknown): x is ListeIslevi => typeof x === 'function'

/** Kart SKU çözümlemesi (`p_sirala = sku`, `p_boyut = 200`, ilk sayfa) için listeye prototip ürününü ekler; arama SKU'ya uymuyorsa ekleme yapmaz. */
function listeyeEkle(taban: ListeIslevi): ListeIslevi {
  return (arguman) => {
    const yanit = taban(arguman)
    if (arguman.p_sirala !== 'sku' || arguman.p_boyut !== 200 || (arguman.p_sayfa !== undefined && arguman.p_sayfa !== 1)) return yanit
    if (!nesneMi(yanit) || !Array.isArray(yanit.satirlar)) return yanit
    const ara = typeof arguman.p_ara === 'string' ? arguman.p_ara.trim().toLowerCase() : ''
    if (ara !== '' && !ORNEK_KART_SKULARI.prototip.toLowerCase().includes(ara)) return yanit
    return { ...yanit, toplam: typeof yanit.toplam === 'number' ? yanit.toplam + 1 : yanit.toplam, satirlar: [...(yanit.satirlar as unknown[]), AVE_LISTE_SATIRI] }
  }
}

/**
 * Ürün kartı ölçüm rotasının VERİSİ (URN-404): ortak ölçüm verisi + prototip eşdeğeri AVE-13034. Eklenenler yalnız kart okumalarının bulduğu yerlerdedir: kart SKU çözümleme listesi, model okuma RPC'si,
 * görsel galerisi, teknik özellik sözlüğü ve tür satırı. Ortak ölçüm verisi (`PANEL_OLCUM_VERISI`) DEĞİŞMEZ: Ürünler listesi, Görseller ve Teknik alanlar ekranlarının sayıları ve ORNEK-A1-100'ün
 * komşuları aynen kalır (AVE-13034 `katalog_model` tablosuna girmez: komşu okuması onu yalnız kendi kartında "sonraki: ORNEK-A1-100" olarak görür).
 */
export function urunKartiOlcumVerisi(taban: PanelOlcumVerisi): PanelOlcumVerisi {
  const T = taban.kullanici.kiraciId
  const liste = taban.rpcler.katalog_panel_model_liste
  const oku = taban.rpcler.katalog_panel_model_oku
  const tablo = (ad: string): readonly PanelSatir[] => taban.tablolar[ad] ?? []
  return {
    ...taban,
    tablolar: {
      ...taban.tablolar,
      katalog_model_gorsel: [
        ...tablo('katalog_model_gorsel'),
        { id: 'g-ave-1', tenant_id: T, model_id: AVE_MODEL_ID, yol: AVE_FOTO, foto_turu: 'model', sira: 1, alt_tr: '12 kW Elektrikli Isıtıcı', alt_en: '12 kW Electric Duct Heater', durum: 'yayinda', created_at: '2026-12-11T10:00:00Z' },
      ],
      katalog_kategori: [
        ...tablo('katalog_kategori'),
        { id: 'k-3', tenant_id: T, kod: 'elektrikli-kanal-isiticilari', ad_tr: 'Elektrikli Kanal Isıtıcıları', ad_en: 'Electric Duct Heaters', baslik: false, durum: 'yayinda', kart_kolonlari: ['nominal_delivery_m3h', 'heating_power_w', 'compatible_model'] },
      ],
      katalog_ozellik_grup: [
        ...tablo('katalog_ozellik_grup'),
        { tenant_id: T, kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 3, durum: 'yayinda' },
        { tenant_id: T, kod: 'diger', etiket_tr: 'Diğer özellikler', etiket_en: 'Other features', sira: 6, durum: 'yayinda' },
      ],
      katalog_ozellik: [...tablo('katalog_ozellik'), ...AVE_OZELLIKLERI.map((o): PanelSatir => ({ tenant_id: T, ...o, durum: 'yayinda' }))],
    },
    rpcler: {
      ...taban.rpcler,
      ...(islevMi(liste) ? { katalog_panel_model_liste: listeyeEkle(liste) } : {}),
      ...(islevMi(oku) ? { katalog_panel_model_oku: (arguman: Record<string, unknown>): unknown => (arguman.p_id === AVE_MODEL_ID ? AVE_MODEL : oku(arguman)) } : {}),
    },
  }
}

/**
 * Kartın BOŞ hâli (`?bos=1`): verilen boş ölçüm verisinin üstüne, kartta görsel ve ilişki OLMAYAN ürün çizilsin diye iki tablo boşaltılır. Kart, komşu ve teknik sözlük aynen kalır
 * (kayıt VAR ama görseli ve ilişkisi YOK hâli); kayıt bulunmayan hâl `404` ölçümüdür (var olmayan SKU).
 */
export function urunKartiBosVerisi(bosVeri: PanelOlcumVerisi): PanelOlcumVerisi {
  return { ...bosVeri, tablolar: { ...bosVeri.tablolar, katalog_model_gorsel: [], katalog_model_iliski: [] } }
}

/**
 * Ölçüm EK verisi (yalnız prototip ürünü AVE-13034): prototipte değeri olan ama depoda GERÇEK veri yolu bulunmayan kutular. Değerler `PanelUrun.dc.html` açıkken ölçülen kareden
 * alınmıştır (1366, AVE-13034, veri yüklendikten sonra): Stok, Yolda, Ayrılmış "0 adet", Son alış "–"; Tekliflerde 0, 0, 0; Bağlantılar Ürün ağacı 0, Tedarik 0; Eksik bilgiler "2 eksik"
 * (Tedarikçi / alış fiyatı yok, GTİP yok); Ürün tipi Mamul, Faturalama "Teslim edilen miktar", Satış birimi "adet"; GTİP, Menşei ve Barkod prototipte DEĞER değil ipucudur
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
