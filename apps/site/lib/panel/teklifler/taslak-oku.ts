import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { rpcHatasiniEsle } from '../yazma-ortak/hata-esle'

import { GRUP_ETIKETI_EN_COK, TASLAK_PARALARI, tarihMi, TEKLIF_TURLERI, type TeklifTuru, uuidMi } from './taslak-yazma'
import { urunleriKimligeGoreOku } from './urun-arama'

/**
 * Panel › Teklifler › Yeni teklif: KAYITLI TASLAĞI kimlikle yeniden açma okuması (STS-178; prototip `teklif-mantik.js`: belge ekranı adresteki `?id` ile açılır). SALT OKUMA, migrationsiz:
 * `venthub_quotes` + `venthub_quote_items` + `venthub_quote_assignments` ve ürün bilgisi (kod, stok, liste fiyatı) mevcut tablolardan, RLS altında okunur; kiracı yalnız doğrulanmış belirteçten gelir
 * ve AÇIKÇA süzülür (kural 12; başka kiracının kimliği `bulunamadi`). DI'lı (ilk parametre oturumlu istemci, kural 2); maliyet sütunu okunmaz.
 *
 * SÜRÜM (güvenlik kuralı B1): `surum` teklif satırının `updated_at` değeridir, METİN olarak AYNEN; kalemler AYNI isteğin içinde (gömülü ilişki) geldiği için ekrandaki içerikle
 * aynı anlık görüntüdendir ("içerikten ayrı okuyup yolla" yok). Date'e çevrilmez.
 *
 * Yalnız ELLE AÇILMIŞ TASLAK açılır (`source = manual`, `status = draft`); başka durum `taslak-degil` (güncelleme işlevi de onları reddeder: 55000/22023). Bozuk satır (tanınmayan tür/para,
 * geçersiz sayı) sessizce düzeltilmez, `okunamadi` döner.
 */
export interface AcilanKalem {
  readonly urunId: string
  readonly ad: string
  readonly kod: string
  readonly stok: number | null
  readonly miktar: number
  readonly fiyat: number
  readonly iskonto: number
  readonly kdv: number
  /** Ürünün KDV hariç TRY liste fiyatı (para birimi değişince buradan çevrilir); bulunamadıysa `null`. */
  readonly listeTL: number | null
  /** Kalem teslim tarihi (YYYY-AA-GG); yoksa `null` (STS-174). */
  readonly teslimIso: string | null
  /** Kalem bölüm etiketi (`group_label`); yoksa boş yazı (STS-174). */
  readonly bolum: string
}

export interface AcilanTaslak {
  readonly id: string
  /** `updated_at`, METİN, aynen. */
  readonly surum: string
  readonly cariId: string
  readonly yetkiliId: string | null
  readonly projeId: string | null
  readonly yerId: string | null
  readonly tur: TeklifTuru
  readonly para: string
  /** Geçerlilik bitişi, İstanbul takvim günü (YYYY-AA-GG); yoksa `null`. */
  readonly gecerlilikIso: string | null
  readonly sorumluId: string
  /** Belge teslim tarihi (YYYY-AA-GG); yoksa `null` (STS-174). */
  readonly teslimIso: string | null
  /** Resimleri gizle; `null` = firma varsayılanı (STS-174). */
  readonly resimleriGizle: boolean | null
  readonly kalemler: readonly AcilanKalem[]
}

export type TaslakOkuKodu = 'yetkisiz' | 'dogrulama' | 'bulunamadi' | 'taslak-degil' | 'okunamadi' | 'ag'
export type TaslakOkuSonucu = { readonly ok: true; readonly taslak: AcilanTaslak } | { readonly ok: false; readonly kod: TaslakOkuKodu }

const sayiMi = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const metinMi = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const istanbulGunu = (d: Date): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

const SUTUNLAR = 'id, status, source, cari_id, yetkili_id, yer_id, sales_project_id, teklif_turu, currency, valid_until, updated_at, teslim_tarihi, resimleri_gizle, venthub_quote_items(product_id, product_name, qty, unit_price, tax_rate, discount_rate, line_no, teslim_tarihi, group_label)'

export async function taslakOku(supabase: SupabaseClient<Database>, kiraciId: string | null, teklifId: unknown, simdi: Date = new Date()): Promise<TaslakOkuSonucu> {
  if (kiraciId === null || !uuidMi(kiraciId)) return { ok: false, kod: 'yetkisiz' }
  if (!uuidMi(teklifId)) return { ok: false, kod: 'dogrulama' }
  try {
    const yanit = await supabase.from('venthub_quotes').select(SUTUNLAR).eq('tenant_id', kiraciId).eq('id', teklifId).limit(2)
    if (yanit.error) return { ok: false, kod: yanit.error.code === '42501' ? 'yetkisiz' : rpcHatasiniEsle(yanit.error).kod === 'ag' ? 'ag' : 'okunamadi' }
    const satirlar = yanit.data
    if (!Array.isArray(satirlar) || satirlar.length === 0) return { ok: false, kod: 'bulunamadi' }
    if (satirlar.length !== 1) return { ok: false, kod: 'okunamadi' }
    const t = satirlar[0]
    if (t === undefined) return { ok: false, kod: 'okunamadi' }
    if (t.source !== 'manual' || t.status !== 'draft') return { ok: false, kod: 'taslak-degil' }
    const tur = TEKLIF_TURLERI.find((x) => x === t.teklif_turu)
    const para = TASLAK_PARALARI.find((x) => x === t.currency)
    if (!uuidMi(t.id) || !uuidMi(t.cari_id) || tur === undefined || para === undefined || !metinMi(t.updated_at)) return { ok: false, kod: 'okunamadi' }
    const ham = Array.isArray(t.venthub_quote_items) ? [...t.venthub_quote_items].sort((a, b) => (a.line_no ?? 0) - (b.line_no ?? 0)) : []
    const gecerli: Array<{ urunId: string; ad: string; miktar: number; fiyat: number; iskonto: number; kdv: number; teslimIso: string | null; bolum: string }> = []
    for (const k of ham) {
      if (!uuidMi(k.product_id) || !metinMi(k.product_name) || !sayiMi(k.qty) || !sayiMi(k.unit_price) || !sayiMi(k.tax_rate)) return { ok: false, kod: 'okunamadi' }
      // Kalem teslim tarihi ve bölüm etiketi: yoksa boş; bozuk değer (tarih değil, çok uzun ya da metin değil) sessizce düzeltilmez.
      if (k.teslim_tarihi !== null && k.teslim_tarihi !== undefined && !tarihMi(k.teslim_tarihi)) return { ok: false, kod: 'okunamadi' }
      if (k.group_label !== null && k.group_label !== undefined && (typeof k.group_label !== 'string' || k.group_label.length > GRUP_ETIKETI_EN_COK)) return { ok: false, kod: 'okunamadi' }
      gecerli.push({ urunId: k.product_id, ad: k.product_name, miktar: k.qty, fiyat: k.unit_price, iskonto: sayiMi(k.discount_rate) ? k.discount_rate : 0, kdv: k.tax_rate, teslimIso: k.teslim_tarihi ?? null, bolum: k.group_label ?? '' })
    }
    if (t.teslim_tarihi !== null && t.teslim_tarihi !== undefined && !tarihMi(t.teslim_tarihi)) return { ok: false, kod: 'okunamadi' }
    if (t.resimleri_gizle !== null && t.resimleri_gizle !== undefined && typeof t.resimleri_gizle !== 'boolean') return { ok: false, kod: 'okunamadi' }
    const atama = await supabase.from('venthub_quote_assignments').select('user_id').eq('tenant_id', kiraciId).eq('quote_id', teklifId).limit(2)
    if (atama.error) return { ok: false, kod: atama.error.code === '42501' ? 'yetkisiz' : 'okunamadi' }
    const sorumluId = atama.data?.length === 1 ? atama.data[0]?.user_id : undefined
    if (!uuidMi(sorumluId)) return { ok: false, kod: 'okunamadi' }
    const urunler = await urunleriKimligeGoreOku(supabase, kiraciId, gecerli.map((k) => k.urunId), simdi)
    if (urunler === 'yetkisiz') return { ok: false, kod: 'yetkisiz' }
    if (urunler === null) return { ok: false, kod: 'okunamadi' }
    const bitis = typeof t.valid_until === 'string' && !Number.isNaN(Date.parse(t.valid_until)) ? istanbulGunu(new Date(t.valid_until)) : null
    return {
      ok: true,
      taslak: {
        id: t.id,
        surum: t.updated_at,
        cariId: t.cari_id,
        yetkiliId: uuidMi(t.yetkili_id) ? t.yetkili_id : null,
        projeId: uuidMi(t.sales_project_id) ? t.sales_project_id : null,
        yerId: uuidMi(t.yer_id) ? t.yer_id : null,
        tur,
        para,
        gecerlilikIso: bitis,
        sorumluId,
        teslimIso: t.teslim_tarihi ?? null,
        resimleriGizle: t.resimleri_gizle ?? null,
        kalemler: gecerli.map((k) => {
          const u = urunler.get(k.urunId)
          return { ...k, kod: u?.kod ?? '', stok: u?.stok ?? null, listeTL: u?.fiyat ?? null }
        }),
      },
    }
  } catch {
    return { ok: false, kod: 'ag' }
  }
}
