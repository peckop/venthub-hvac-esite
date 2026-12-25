import { iliskiTuruMu, type IliskiSatiri } from './tipler'

/**
 * Panel › Ürün ilişkileri okuma katmanı, SAF kısım (URN-383; IM-2, IM-3). Bu turda tablo (`katalog_model_iliski`, ALTYAPI B1) ve DB tipi master'da yok:
 * gerçek sorgu YAZILMADI. Burada yalnız ham satırların ekran satırına eşlemesi vardır; ağ ve istemci yok.
 *
 * BAĞLANMA NOKTASI (tip gelince eklenecek, aynı dosya): `iliskileriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<IliskiOkuma>`
 *  - kiracı yoksa sorgu atılmaz, `yetkisiz`; her sorguda `.eq('tenant_id', kiraciId)`; yalnız oturumlu istemci, yazma yok (UI-8);
 *  - `katalog_model_iliski` (`kaynak_model_id, hedef_model_id, tur, sira`) ve `katalog_model` (`id, sku, ad_tr, ad_en`) 500'lük `.range` ile id sırasıyla taranır
 *    (PostgREST 1000'de sessiz keser; sayfa düşerse okuma `olculemedi`, yarım liste dönmez);
 *  - 42501 → `yetkisiz`, başka hata ve `iliskiSatirlariniCoz` null → `olculemedi` (hata ayrıntısı log'a ve ekrana yazılmaz); ham satırlar buradaki işleve verilir;
 *  - boş sonuç → `{ durum: 'bos' }`.
 */

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const metinVeyaNull = (x: unknown): string | null => (metinMi(x) && x.trim() !== '' ? x : null)

interface ModelOzeti {
  kod: string
  adTr: string | null
  adEn: string | null
}

function modelleriCoz(ham: unknown): ReadonlyMap<string, ModelOzeti> | null {
  if (!Array.isArray(ham)) return null
  const harita = new Map<string, ModelOzeti>()
  for (const m of ham as unknown[]) {
    if (!nesneMi(m) || !metinMi(m.id) || m.id === '' || !metinMi(m.sku) || m.sku === '') return null
    // ad_tr null olabilir (ad henüz yok): null kalır. Başka tür (sayı vb.) okunamayan veridir.
    if (m.ad_tr !== null && m.ad_tr !== undefined && !metinMi(m.ad_tr)) return null
    harita.set(m.id, { kod: m.sku, adTr: metinVeyaNull(m.ad_tr), adEn: metinVeyaNull(m.ad_en) })
  }
  return harita
}

/**
 * Ham ilişki ve model satırları → ekran satırları. Ayrıştırılamayan HERHANGİ bir satır bütün okumayı null yapar (yarım liste gösterilmez).
 * IM-2: kaynak ya da hedef modeli bulunamayan kayıt listelenmez (kod uydurulmaz). Sıralama burada yapılmaz (`sorgu.ts`).
 */
export function iliskiSatirlariniCoz(iliskiHam: unknown, modelHam: unknown): readonly IliskiSatiri[] | null {
  if (!Array.isArray(iliskiHam)) return null
  const modeller = modelleriCoz(modelHam)
  if (modeller === null) return null
  const sonuc: IliskiSatiri[] = []
  for (const k of iliskiHam as unknown[]) {
    if (!nesneMi(k)) return null
    const { kaynak_model_id: kaynakId, hedef_model_id: hedefId, tur, sira } = k
    if (!metinMi(kaynakId) || kaynakId === '' || !metinMi(hedefId) || hedefId === '' || !iliskiTuruMu(tur)) return null
    if (typeof sira !== 'number' || !Number.isFinite(sira)) return null
    const kaynak = modeller.get(kaynakId)
    const hedef = modeller.get(hedefId)
    if (kaynak === undefined || hedef === undefined) continue
    sonuc.push({
      id: `${kaynakId}:${hedefId}:${tur}`,
      kaynakKodu: kaynak.kod,
      kaynakAdTr: kaynak.adTr,
      kaynakAdEn: kaynak.adEn,
      hedefKodu: hedef.kod,
      hedefAdTr: hedef.adTr,
      hedefAdEn: hedef.adEn,
      tur,
      sira,
    })
  }
  return sonuc
}
