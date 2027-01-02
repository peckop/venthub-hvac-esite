/**
 * Misafir (üyeliksiz) teklif talebi, İSTEMCİ ayağı (STS-7 PR-1; eski karşılığı quoteService.createGuestQuoteRequest).
 *
 * NE YAPAR: iletişim, kaynak, kalemler ve KVKK beyanından `quote-request-guest` uç gövdesini kurar ve uca gönderir.
 * Yazımı Edge yapar (service_role; teklif tablolarının RLS yüzeyi genişlemez); kimliğin yerini alan kapılar uçtadır
 * (alan doğrulaması, IP + e-posta hız limiti, idempotency damgası). İstemci yalnız GÖVDEYİ şemaya uygun kurar ve uç
 * kodlarını kullanıcıya dönük sözlük anahtarına çevirir.
 *
 * SÖZLEŞME: gövde anahtarları ortak şemaya (src/lib/sozlesme/edgeSozlesmeleri.ts) bağlıdır. Bu dosya kök src'yi import
 * ETMEZ; bağ testtedir (misafir-teklif.sozlesme.test.ts, INV-SOZLESME-TEKLIF-1). Tel biçimindeki anahtar adları
 * (`contact`, `productId`, `kvkkOnay`...) Edge ile aynıdır ve ÇEVRİLMEZ; Türkçe adlar yalnız girdi tarafındadır.
 *
 * DI (kural 2): ağ çağrısı yapan işlevin ilk parametresi `supabase`; modül düzeyinde istemci yok.
 *
 * FİYAT YOK: teklif müşteri yüzü fiyat yazmaz (quote-standard Q3/R5). `productName` gövdede taşınır ama Edge BİLEREK okumaz:
 * ad veritabanından çözülür (güvenlik incelemesi KRİTİK bulgu 1, istemci adı e-postaya basılırsa uç kimlik avı rölesi olurdu).
 *
 * IDEMPOTENCY: istemci anahtar GÖNDERMEZ. Çift gönderim koruması sunucudadır (e-posta + sepet imzası, 10 dakika; ikinci
 * istek 409 `ayni_talep_yeni_gonderildi`). Eski istemci de böyleydi; gövdeye anahtar eklemek şema dışı alandır.
 *
 * SEÇİM BAĞLAMI (STS-3, quote-standard §3.2.1): kalem başına İSTEĞE BAĞLI `secimBaglami` gövdede `selectionContext` olarak gider
 * (DB kolonu `venthub_quote_items.selection_context`). Bağlam yoksa anahtar HİÇ gönderilmez (null değil): eski tel biçimi bozulmaz.
 * İstemci bağlamı doğrulamadan taşır (tip derleme anında, şema `secim-baglami.ts`); GEÇERSİZ kaydı NULL'a çeviren ve teklifi
 * reddetmeyen taraf Edge'dir (tanısal alan satış talebini düşürmez). Edge okuması ayrı PR ve migration'dan SONRA gelir: o güne dek
 * Edge alanı yok sayar (bağ testi: src/__tests__/conformance/sozlesme-misafir-teklif.test.ts).
 *
 * KULLANICI METNİ: bu modül i18n'e erişmez; hatalar makine kodu ve sözlük ANAHTARI taşır (metin Dalga 3 / I18N).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'

import type { SecimBaglami } from './secim-baglami'

export const MISAFIR_TEKLIF_UCU = 'quote-request-guest'

/** `venthub_quotes.source` CHECK kısıtı ve Edge `GECERLI_KAYNAKLAR` ile aynı üç değer (testle ortak şemaya bağlı). */
export const TEKLIF_KAYNAKLARI = ['pdp', 'cart', 'project'] as const
export type TeklifKaynagi = (typeof TEKLIF_KAYNAKLARI)[number]

/** `quote-request-guest` ucunun `{ error }` ile döndürdüğü her kod (testle Edge kaynağına bağlı). */
export const MISAFIR_TEKLIF_EDGE_HATALARI = [
  'CONFIG_MISSING',
  'ayni_talep_yeni_gonderildi',
  'cok_fazla_istek',
  'gecersiz_kaynak',
  'iletisim_bilgisi_eksik',
  'invalid_json',
  'kalem_adedi_gecersiz',
  'kalem_kimligi_gecersiz',
  'kalem_sayisi_gecersiz',
  'kvkk_onay_gerekli',
  'method_not_allowed',
  'product_lookup_failed',
  'quote_insert_failed',
  'quote_items_insert_failed',
  'rate_limit_unavailable',
] as const
export type MisafirTeklifEdgeHatasi = (typeof MISAFIR_TEKLIF_EDGE_HATALARI)[number]

/** Uç kodları artı iki istemci kodu: `ag_hatasi` (uca ulaşılamadı) ve `bilinmiyor` (tanınmayan ya da okunamayan hata). */
export type MisafirTeklifHataKodu = MisafirTeklifEdgeHatasi | 'ag_hatasi' | 'bilinmiyor'

/**
 * Hata kodu → kullanıcıya gösterilecek metnin SÖZLÜK ANAHTARI. Metin burada yazılmaz (Dalga 3 / I18N ekler).
 * Kullanıcının YAPABİLECEĞİ dört ayrım ayrı anahtardır (çift gönderim, hız sınırı, KVKK, iletişim); ağ ayrıdır; kalan her kod
 * genel hata anahtarına iner (ham kod kullanıcıya gösterilmez).
 */
export const MISAFIR_TEKLIF_HATA_ANAHTARLARI: Record<MisafirTeklifHataKodu, string> = {
  CONFIG_MISSING: 'teklif.misafir.hata.genel',
  ayni_talep_yeni_gonderildi: 'teklif.misafir.hata.tekrar_gonderim',
  cok_fazla_istek: 'teklif.misafir.hata.cok_fazla_istek',
  gecersiz_kaynak: 'teklif.misafir.hata.genel',
  iletisim_bilgisi_eksik: 'teklif.misafir.hata.iletisim_bilgisi_eksik',
  invalid_json: 'teklif.misafir.hata.genel',
  kalem_adedi_gecersiz: 'teklif.misafir.hata.genel',
  kalem_kimligi_gecersiz: 'teklif.misafir.hata.genel',
  kalem_sayisi_gecersiz: 'teklif.misafir.hata.genel',
  kvkk_onay_gerekli: 'teklif.misafir.hata.kvkk_onay_gerekli',
  method_not_allowed: 'teklif.misafir.hata.genel',
  product_lookup_failed: 'teklif.misafir.hata.genel',
  quote_insert_failed: 'teklif.misafir.hata.genel',
  quote_items_insert_failed: 'teklif.misafir.hata.genel',
  rate_limit_unavailable: 'teklif.misafir.hata.genel',
  ag_hatasi: 'teklif.misafir.hata.ag',
  bilinmiyor: 'teklif.misafir.hata.genel',
}

export interface MisafirTeklifIletisimi {
  ad: string
  eposta: string
  telefon: string
}

export interface MisafirTeklifKalemi {
  /** Gerçek ürün kimliği (UUID): katalog dışı serbest kalem kabul edilmez (quote-standard §3.2). */
  urunId: string
  urunAdi: string
  adet: number
  not?: string | null
  /** Müşterinin seçim ekranında girdiği bilgi (yöntem, debi, basınç, kademe, çalışma noktası, hat, hüküm). Yoksa verilmez. */
  secimBaglami?: SecimBaglami
}

export interface MisafirTeklifGirdisi {
  iletisim: MisafirTeklifIletisimi
  kaynak: TeklifKaynagi
  kalemler: MisafirTeklifKalemi[]
  /** KVKK aydınlatma metninin okunduğu beyanı. YALNIZ boolean `true` geçer; başka her değer uca hiç gitmez. */
  kvkkOnay: boolean
  /** Bal tuzağı: gerçek kullanıcı bu alanı görmez ve doldurmaz. Verilmezse boş dize gider. */
  website?: string
}

/** `quote-request-guest` istek gövdesi. Anahtarlar ortak şemayla birebir aynı olmak zorundadır (testle bağlı). */
export type MisafirTeklifGovdesi = {
  contact: { name: string; email: string; phone: string }
  source: TeklifKaynagi
  items: Array<{ productId: string; productName: string; qty: number; note: string | null; selectionContext?: SecimBaglami }>
  kvkkOnay: true
  website: string
}

export type MisafirTeklifHatasi = { tur: 'hata'; kod: MisafirTeklifHataKodu; sozlukAnahtari: string }
export type MisafirTeklifGovdeSonucu = { tur: 'hazir'; govde: MisafirTeklifGovdesi } | MisafirTeklifHatasi
export type MisafirTeklifSonucu = { tur: 'tamam'; teklifId: string } | MisafirTeklifHatasi

function hata(kod: MisafirTeklifHataKodu): MisafirTeklifHatasi {
  return { tur: 'hata', kod, sozlukAnahtari: MISAFIR_TEKLIF_HATA_ANAHTARLARI[kod] }
}

function edgeHatasiMi(ham: unknown): ham is MisafirTeklifEdgeHatasi {
  return typeof ham === 'string' && (MISAFIR_TEKLIF_EDGE_HATALARI as readonly string[]).includes(ham)
}

/** Uçtan gelen kodu tanır; şemada olmayan her şey `bilinmiyor` olur (ham kod kullanıcıya sızmaz, `ag_hatasi` sunucudan kabul edilmez). */
function uctanKod(ham: unknown): MisafirTeklifHataKodu {
  return edgeHatasiMi(ham) ? ham : 'bilinmiyor'
}

/**
 * Gövdeyi kurar; ağa ÇIKMADAN önce iki kapı: KVKK beyanı yalnız boolean true ve en az bir kalem. Diğer doğrulamalar
 * (iletişim biçimi, adet aralığı, ürün varlığı) uçtadır ve kodla döner; burada kopyalanmaz (kopya ayrışır).
 */
export function misafirTeklifGovdesiKur(girdi: MisafirTeklifGirdisi): MisafirTeklifGovdeSonucu {
  if (girdi.kvkkOnay !== true) return hata('kvkk_onay_gerekli')
  if (girdi.kalemler.length === 0) return hata('kalem_sayisi_gecersiz')
  return {
    tur: 'hazir',
    govde: {
      contact: { name: girdi.iletisim.ad, email: girdi.iletisim.eposta, phone: girdi.iletisim.telefon },
      source: girdi.kaynak,
      items: girdi.kalemler.map((kalem) => ({
        productId: kalem.urunId,
        productName: kalem.urunAdi,
        qty: kalem.adet,
        // Şema alanı hiç düşmez: not yoksa null gider (Edge `metin(null)` → null okur).
        note: kalem.not ?? null,
        // Bağlam yoksa anahtar HİÇ yok (null değil): isteğe bağlı alan, eski tel biçimi aynen kalır.
        ...(kalem.secimBaglami ? { selectionContext: kalem.secimBaglami } : {}),
      })),
      kvkkOnay: true,
      website: girdi.website ?? '',
    },
  }
}

/**
 * `functions.invoke` non-2xx cevabı GÖVDEYİ `error.context` içinde taşır (data null gelir): kod oradan okunur. Okunamazsa
 * `bilinmiyor`: gitmemiş bir talebi gitmiş göstermek (sessiz başarı) yasaktır.
 */
async function hataKodunuOku(uctanHata: unknown): Promise<MisafirTeklifHataKodu> {
  if (uctanHata === null || typeof uctanHata !== 'object') return 'bilinmiyor'
  if (Reflect.get(uctanHata, 'name') === 'FunctionsFetchError') return 'ag_hatasi'
  const baglam: unknown = Reflect.get(uctanHata, 'context')
  if (baglam === null || typeof baglam !== 'object') return 'bilinmiyor'
  const okuyucu: unknown = Reflect.get(baglam, 'json')
  if (typeof okuyucu !== 'function') return 'bilinmiyor'
  try {
    const govde: unknown = await Reflect.apply(okuyucu, baglam, [])
    if (govde !== null && typeof govde === 'object') return uctanKod(Reflect.get(govde, 'error'))
  } catch {
    // Gövde okunamadıysa genel hataya düşeriz.
  }
  return 'bilinmiyor'
}

export async function misafirTeklifGonder(
  supabase: SupabaseClient<Database>,
  girdi: MisafirTeklifGirdisi,
): Promise<MisafirTeklifSonucu> {
  const kurulan = misafirTeklifGovdesiKur(girdi)
  if (kurulan.tur === 'hata') return kurulan

  let yanit: { data: unknown; error: unknown }
  try {
    yanit = await supabase.functions.invoke<unknown>(MISAFIR_TEKLIF_UCU, { body: kurulan.govde })
  } catch {
    return hata('ag_hatasi')
  }

  if (yanit.error) return hata(await hataKodunuOku(yanit.error))

  // Uç doğrulama reddini 2xx gövdede de taşıyabilir; kimlik olmadan başarı SAYILMAZ.
  const data = yanit.data
  if (data !== null && typeof data === 'object') {
    const teklifId: unknown = Reflect.get(data, 'quoteId')
    if (Reflect.get(data, 'ok') === true && typeof teklifId === 'string' && teklifId !== '') {
      return { tur: 'tamam', teklifId }
    }
    return hata(uctanKod(Reflect.get(data, 'error')))
  }
  return hata('bilinmiyor')
}
