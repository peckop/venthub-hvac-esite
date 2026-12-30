/**
 * İstemci ↔ Edge Function SÖZLEŞMELERİ — tek ortak şema (ALT-126, OPS-180 §7).
 *
 * NİÇİN BURADA: vitrin (src/views, src/components) yeniden yazılacak, arka uç korunuyor (karar 412).
 * Yeni vitrin hangi dosyadan çağırırsa çağırsın gövdeyi BU listelere göre kurar; Edge tarafı aynı
 * listelere conformance testleriyle bağlıdır (src/__tests__/conformance/sozlesme-*.test.ts).
 * Bu dosya vitrin kodu import ETMEZ; vitrin buna bağlanır, tersi değil.
 *
 * Edge fonksiyonları (Deno) bu dosyayı bugün import etmiyor: çalışan ödeme kodunu değiştirmek bu
 * işin kapsamı dışında. Bağ testtedir; sabotaj kolları bağın koptuğunu yakalar.
 */

// ── (1) ÖDEME: buildPaymentRequest → supabase/functions/iyzico-payment ─────────────────────────

/** iyzico-payment gövdesinin üst düzey alanları (istemcinin gönderdiği = Edge'in okuduğu). */
export const ODEME_ISTEGI_ALANLARI = [
  'amount',
  'cartItems',
  'customerInfo',
  'shippingAddress',
  'billingAddress',
  'user_id',
  'invoiceType',
  'invoiceInfo',
  'legalConsents',
  'shippingMethod',
  'couponCode',
] as const

/**
 * Edge'in GERİYE UYUM için ayrıca kabul ettiği eski adlar. İstemci bunları GÖNDERMEZ; yeni vitrin
 * de göndermemeli. Listede olmaları Edge'in okumasının "bilinmeyen alan" sayılmamasını sağlar.
 */
export const ODEME_ISTEGI_ESKI_ADLAR = ['customer', 'shipping', 'shipping_address', 'billing', 'billing_address'] as const

export const ODEME_KALEM_ALANLARI = ['product_id', 'quantity', 'price', 'product_name', 'product_image_url'] as const
export const ODEME_MUSTERI_ALANLARI = ['name', 'email', 'phone'] as const
export const ODEME_ADRES_ALANLARI = ['fullAddress', 'city', 'district', 'postalCode', 'address_type'] as const

/**
 * iyzico-callback'in döndürdüğü sonuç durumu (JSON `status` ve yönlendirmede `?status=`).
 * `needs_review`: para çekildi ama sipariş eşleşmesi doğrulanamadı (REC-355) — müşteriye
 * "başarısız" DENMEZ, iptal SEBEBİ SAYILMAZ.
 */
export const ODEME_SONUC_DURUMLARI = ['success', 'needs_review', 'failure', 'pending'] as const
export type OdemeSonucDurumu = (typeof ODEME_SONUC_DURUMLARI)[number]

// ── (2) MİSAFİR TEKLİF: quoteService.createGuestQuoteRequest → quote-request-guest ────────────

export const MISAFIR_TEKLIF_GOVDE_ALANLARI = ['contact', 'source', 'items', 'kvkkOnay', 'website'] as const
export const MISAFIR_TEKLIF_ILETISIM_ALANLARI = ['name', 'email', 'phone'] as const
export const MISAFIR_TEKLIF_KALEM_ALANLARI = ['productId', 'productName', 'qty', 'note', 'selectionContext'] as const
/**
 * Kalem alanlarından İSTEĞE BAĞLI olanlar (STS-3, quote-standard §3.2.1): bağlam yoksa istemci anahtarı hiç göndermez.
 * `selectionContext` = müşterinin seçim ekranında girdiği bilgi (yöntem, debi, basınç, kademe, çalışma noktası, hat, hüküm);
 * Edge geçersiz kaydı NULL yazar ve teklifi reddetmez. DB kolonu `venthub_quote_items.selection_context` (tel adı camelCase).
 * Dağıtım sırası: Edge okuması migration prod'a uygulandıktan sonra gelir (ayrı PR); o güne dek Edge bu alana dokunmaz ve
 * bağ testi "dokunmuyor ya da tam bağlı" biçiminde koşar (src/__tests__/conformance/sozlesme-misafir-teklif.test.ts).
 */
export const MISAFIR_TEKLIF_ISTEGE_BAGLI_KALEM_ALANLARI = ['selectionContext'] as const
/**
 * İstemci gönderir, Edge BİLEREK okumaz: ürün adı veritabanından çözülür (güvenlik incelemesi
 * KRİTİK bulgu 1 — istemciden gelen ad e-postaya basılınca uç kimlik avı rölesine dönüyordu).
 */
export const MISAFIR_TEKLIF_YOK_SAYILAN_KALEM_ALANLARI = ['productName'] as const
export const TEKLIF_KAYNAKLARI = ['pdp', 'cart', 'project'] as const

// ── (3) KUPON: useCheckoutCoupon → apply-coupon ────────────────────────────────────────────

export const KUPON_ISTEGI_ALANLARI = ['code', 'subtotal'] as const
export const KUPON_YANITI_ALANLARI = ['valid', 'reason', 'discount_amount', 'final_total', 'normalized_code'] as const
/**
 * `valid:false` yanıtının `reason` değerleri. `invalid_code` = kodun uygulanamadığı HER durumun TEK yanıtı (var olmayan,
 * başka kiracının, süresi dolmuş/başlamamış, pasif, limiti dolmuş, alt sınırın altında, sıfır indirim): kodun varlığı sızmasın
 * (STS-87 PR-2; eski `not_found`/`not_applicable`/`zero_discount` kalktı). `internal` aynı zamanda 503 (hız sayacı ölçülemedi) gövdesidir.
 */
export const KUPON_RED_SEBEPLERI = [
  'invalid_code',
  'invalid_subtotal',
  'db_error',
  'internal',
] as const
/** Altyapı reddi (`{error}` gövdesi; `valid` yok): CORS, yöntem, içerik tipi, boyut, hız, ortam. */
export const KUPON_ALTYAPI_HATALARI = [
  'forbidden_origin',
  'method_not_allowed',
  'unsupported_media_type',
  'payload_too_large',
  'rate_limited',
  'missing_env',
] as const

/** İki anahtar kümesinin farkı; boş = sözleşmeye uyuyor. Testler ve sabotaj kolları bunu kullanır. */
export function anahtarFarki(
  gercek: Iterable<string>,
  beklenen: readonly string[],
): { eksik: string[]; fazla: string[] } {
  const g = new Set(gercek)
  const b = new Set(beklenen)
  return {
    eksik: [...b].filter((k) => !g.has(k)).sort(),
    fazla: [...g].filter((k) => !b.has(k)).sort(),
  }
}

// ── (4) HESABIM: yeni vitrinin hesabım servisleri (apps/site/lib/hesap/*) ↔ tablolar ──────────────────────
//
// STS-7 PR-2, plan sözleşme 9 (docs/plans/yeni-site-gecis-tek-resim-2026-11-01.md). Bu bölüm Edge Function DEĞİL,
// doğrudan tablo erişimi sözleşmesidir: hesabım ekranı PostgREST ile okur ve yazar, kapıyı RLS ve tetikler tutar.
// Listeler ESKİ ekranların ve servislerin gerçek kullanımından çıkarıldı (eski ayak:
// src/__tests__/conformance/sozlesme-hesabim.test.ts); yeni servisler yalnız bunları seçer ve yazar
// (yeni ayak: apps/site/lib/hesap/*.sozlesme.test.ts). Her ad tablodaki gerçek kolon adıdır (ÇEVRİLMEZ).
//
// OKUNAN = ekranın dokunduğu kolonlar (`select('*')` yerine açık liste: tenant_id, user_id, iç alanlar istemciye gitmez).
// YAZILAN = INSERT yükünün anahtarları; GUNCELLENEN = UPDATE yamasının anahtarları (user_id, tenant_id yamada YOK).
// `user_id` yeni serviste ÇAĞIRANDAN değil oturumdan gelir (yükte bulunur, girdide bulunmaz).

/** user_addresses: adres defteri. Varsayılan bayraklar kullanıcı başına tekil kısmi indekslidir. */
export const HESAP_ADRES_OKUNAN_KOLONLAR = [
  'id',
  'label',
  'full_name',
  'phone',
  'address_line',
  'city',
  'district',
  'postal_code',
  'country',
  'is_default_shipping',
  'is_default_billing',
] as const
export const HESAP_ADRES_YAZILAN_KOLONLAR = [
  'user_id',
  'address_type',
  'label',
  'full_name',
  'phone',
  'address_line',
  'street_address',
  'city',
  'district',
  'postal_code',
  'country',
  'is_default_shipping',
  'is_default_billing',
] as const
export const HESAP_ADRES_GUNCELLENEN_KOLONLAR = [
  'label',
  'full_name',
  'phone',
  'address_line',
  'street_address',
  'city',
  'district',
  'postal_code',
  'country',
  'is_default_shipping',
  'is_default_billing',
] as const

/** user_invoice_profiles: fatura bilgi profilleri (bireysel/kurumsal). Gerçek fatura belgesi değildir. */
export const HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR = [
  'id',
  'profile_type',
  'first_name',
  'last_name',
  'company_name',
  'tax_number',
  'tax_office',
  'city',
  'district',
  'address_line',
  'is_default',
  // STS-27 güvenlik incelemesi (b): yeni düzenleme formu kayıtlı ülke kodunu gösterir (eski ekran okumaz, yükte 'TR' sabit yazar).
  'country',
] as const
export const HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR = [
  'user_id',
  'profile_type',
  'first_name',
  'last_name',
  'company_name',
  'tax_number',
  'tax_office',
  'city',
  'district',
  'address_line',
  'is_default',
  'country',
] as const
export const HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR = [
  'profile_type',
  'first_name',
  'last_name',
  'company_name',
  'tax_number',
  'tax_office',
  'city',
  'district',
  'address_line',
  'is_default',
  'country',
] as const

/**
 * order_invoices: fatura DEFTERİ, hesabım yüzeyi YALNIZ OKUMA. Yönetici ve iç kolonlar (issued_by, note, created_at) yok.
 * ⚠ ÖLÇÜLEN DURUM: tabloda müşteri SELECT politikası bugün YOKTUR (yalnız yönetici okur); müşteri oturumuyla bu okuma
 * sessizce boş döner. Politika URUN/Recep kararıdır (migration); eklenince eski ayaktaki pin testi ile birlikte güncellenir.
 */
export const HESAP_FATURA_OKUNAN_KOLONLAR = ['id', 'order_id', 'invoice_no', 'invoice_date', 'invoice_type'] as const

/**
 * venthub_orders: fatura okumasından ÖNCE sipariş sahipliği doğrulaması (güvenlik bulgusu D1). Yalnız `id`, her zaman
 * `user_id = oturum kullanıcısı` süzgeciyle; order_invoices'ta kullanıcı kolonu olmadığı için sahiplik bu ayrı okumayla kurulur.
 * Yazma yok. Sipariş ekranı kolonları (numara, tutar, durum...) bu şemanın konusu değildir (sipariş servisi ayrı PR).
 */
export const HESAP_SIPARIS_SAHIPLIK_OKUNAN_KOLONLAR = ['id'] as const

/** user_projects: proje listesi. Güncelleme yolu yoktur (eski servis de yazmaz). */
export const HESAP_PROJE_OKUNAN_KOLONLAR = ['id', 'name', 'description'] as const
export const HESAP_PROJE_YAZILAN_KOLONLAR = ['user_id', 'name', 'description'] as const

/** project_items: proje kalemleri. Ürün bilgisi bu tablodan değil katalogdan çözülür (gömülü products birleşimi YOK). */
export const HESAP_PROJE_KALEM_OKUNAN_KOLONLAR = ['id', 'product_id', 'quantity'] as const
export const HESAP_PROJE_KALEM_YAZILAN_KOLONLAR = ['project_id', 'product_id', 'quantity'] as const

/**
 * data_subject_requests (KVKK): müşteri kendi talebini açar ve izler. Süreç alanları (status, due_at, outcome, completed_at,
 * identity_verified_at, handled_by, retained_data_note) INSERT'te yazılmaz: p_dsr_insert politikasının with check bloğu
 * onları DB varsayılanına sabitler; `applicant_email` JWT e-postasına, `user_id` oturuma eşit olmak zorundadır.
 */
export const HESAP_VERI_TALEBI_OKUNAN_KOLONLAR = [
  'id',
  'request_type',
  'status',
  'received_at',
  'due_at',
  'completed_at',
  'outcome',
  'retained_data_note',
] as const
export const HESAP_VERI_TALEBI_YAZILAN_KOLONLAR = ['applicant_email', 'request_type', 'user_id'] as const
/** DB CHECK kısıtlarının kopyası (eski servis: REQUEST_TYPES / REQUEST_STATUSES). */
export const HESAP_VERI_TALEBI_TURLERI = ['access', 'rectification', 'erasure', 'portability', 'objection', 'restriction'] as const
export const HESAP_VERI_TALEBI_DURUMLARI = ['received', 'identity_pending', 'in_progress', 'completed', 'rejected'] as const

/**
 * venthub_returns: müşteri iadeleri OKUR ve talep AÇAR; durumu istemci YAZMAZ (kural 11, monoton). iade_istemci_kayit_bekcisi
 * tetiği istemciden status ≠ 'requested', refund_amount, admin_notes, approved_at, processed_at, completed_at yazımını
 * reddeder ve istemci UPDATE'ini tümden reddeder. Güncelleme/silme yüzeyi bu sözleşmede YOKTUR.
 */
export const HESAP_IADE_OKUNAN_KOLONLAR = ['id', 'order_id', 'reason', 'description', 'status', 'created_at'] as const
/** Yeni site açık talep eşlemesi (STS-161): liste kolonlarına ek olarak `order_item_id` okunur; eski ekran bunu okumaz (`HESAP_IADE_OKUNAN_KOLONLAR` değişmez). */
export const HESAP_IADE_KALEM_OKUNAN_KOLONLAR = ['id', 'order_id', 'reason', 'description', 'status', 'created_at', 'order_item_id'] as const
export const HESAP_IADE_YAZILAN_KOLONLAR = ['user_id', 'order_id', 'reason', 'description'] as const
/**
 * Yeni site (apps/site) talep yükü (STS-155): eski ekranın dört kolonuna ek olarak kalemi ve miktarı yazar (`order_item_id`, `quantity`; ALT-410 kolonları). Eski ekran (`HESAP_IADE_YAZILAN_KOLONLAR`)
 * bu ikisini yazmaz; ikisi AYRI sözleşmedir. Durum ve yönetici alanları (`status`, `iade_no` ...) her iki ekranda da yazılmaz.
 */
export const HESAP_IADE_KALEM_YAZILAN_KOLONLAR = ['user_id', 'order_id', 'reason', 'description', 'order_item_id', 'quantity'] as const
