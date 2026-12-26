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

/**
 * Kartın BOŞ hâli (`?bos=1`): verilen boş ölçüm verisinin üstüne, kartta görsel ve ilişki OLMAYAN ürün çizilsin diye iki tablo boşaltılır. Kart, komşu ve teknik sözlük aynen kalır
 * (kayıt VAR ama görseli ve ilişkisi YOK hâli); kayıt bulunmayan hâl `404` ölçümüdür (var olmayan SKU).
 */
export function urunKartiBosVerisi(bosVeri: PanelOlcumVerisi): PanelOlcumVerisi {
  return { ...bosVeri, tablolar: { ...bosVeri.tablolar, katalog_model_gorsel: [], katalog_model_iliski: [] } }
}
