/**
 * Hesabım ÖLÇÜM ORTAMI örnek verisi (ALT-392). Yalnız yerelde (localhost, geliştirme sunucusu) ve yalnız `ortam.ts` kapısından geçince okunur.
 * Gerçek kişi, gerçek e-posta, gerçek firma YOKTUR: adlar ve e-posta uydurmadır (`.test` alan adı). İki hesap: DOLU (her bölümde veri) ve BOŞ (hiçbirinde veri yok).
 */

export type OlcumHesabi = 'dolu' | 'bos' | 'cari-yok'

/** Hücre değeri: düz değer ya da iç içe nesne (JSON kolonları: örn. `shipping_address`). */
export type OlcumDegeri = string | number | boolean | null | { readonly [anahtar: string]: OlcumDegeri }

export type OlcumSatiri = Record<string, OlcumDegeri>

export interface OlcumHesapVerisi {
  readonly kullanici: { readonly id: string; readonly eposta: string }
  readonly tablolar: Readonly<Record<string, readonly OlcumSatiri[]>>
  /**
   * RPC yanıtları (`supabase.rpc(ad)`): fonksiyon adı → satırlar. Sahte istemci süzgeç uygulamaz, satırları olduğu gibi döner (gerçek RPC kimliği `auth.uid()`'den alır;
   * bu örnek hesaplar zaten yalnız kendi satırlarını taşır). Kayıtlı olmayan fonksiyon boş liste döner.
   */
  readonly rpcler: Readonly<Record<string, readonly OlcumSatiri[]>>
}

/** "Garantili ürünlerim" örnek satırı (`GarantiSatiri` biçimi): yalnız ölçüm ortamının DOLU hesabında verilir; üretimde cihaz parkı kaynağı yoktur, satır HİÇ üretilmez. */
export interface OlcumGaranti {
  readonly id: string
  readonly ad: string
  readonly sku: string
  readonly seri: string | null
  /** Sevk tarihi (ISO). */
  readonly sevk: string
  /** Garanti bitişi (YYYY-MM-DD). */
  readonly bitis: string
}

const GUN_MS = 86_400_000
const ornekTarih = (simdi: Date, gun: number): string => new Date(simdi.getTime() + gun * GUN_MS).toISOString().slice(0, 10)

/**
 * Dolu hesabın cihaz parkı (ürün adı ve SKU: canlı katalogdaki Vortice ürünleri, ad birebir; `VRT-17160`, `VRT-11313`, `VRT-11521`).
 * Bitiş tarihleri bugüne göre kurulur ki üç hâl hep görünsün: 25 gün kalan (60 günden az: kırmızı), 400 gün kalan (uzun), 30 gün önce dolmuş ("Doldu"). Seri no biri dolu, biri "–".
 * Kişi, firma, gerçek seri no yoktur; seri değeri uydurmadır.
 */
export function olcumGarantiSatirlari(hesap: OlcumHesabi, simdi: Date = new Date()): readonly OlcumGaranti[] {
  if (hesap !== 'dolu') return []
  return [
    { id: 'gar-1', ad: 'Vortice Lineo 100 Quiet', sku: 'VRT-17160', seri: 'ORNEK-SN-0001', sevk: `${ornekTarih(simdi, -340)}T09:00:00Z`, bitis: ornekTarih(simdi, 25) },
    { id: 'gar-2', ad: 'Vortice Punto Evo Flexo MEX 100/4" LL 1S', sku: 'VRT-11313', seri: null, sevk: `${ornekTarih(simdi, -60)}T09:00:00Z`, bitis: ornekTarih(simdi, 400) },
    { id: 'gar-3', ad: 'Vortice Vort Quadro Evo QE 60 LL', sku: 'VRT-11521', seri: 'ORNEK-SN-0003', sevk: `${ornekTarih(simdi, -760)}T09:00:00Z`, bitis: ornekTarih(simdi, -30) },
  ]
}

const DOLU_ID ='00000000-0000-4000-8000-0000000000a1'
const BOS_ID = '00000000-0000-4000-8000-0000000000b2'
const CARI_YOK_ID = '00000000-0000-4000-8000-0000000000c3'

export const OLCUM_HESAPLARI: Readonly<Record<OlcumHesabi, OlcumHesapVerisi>> = {
  dolu: {
    kullanici: { id: DOLU_ID, eposta: 'ornek.musteri@venthub.test' },
    tablolar: {
      user_profiles: [{ id: DOLU_ID, full_name: 'Ayşe Örnek' }],
      user_addresses: [
        {
          id: 'ad-1',
          user_id: DOLU_ID,
          label: 'Ev',
          full_name: 'Ayşe Örnek',
          phone: '+90 555 000 00 01',
          address_line: 'Örnek Mah. Deneme Sk. No: 1 D: 2',
          city: 'İstanbul',
          district: 'Kadıköy',
          postal_code: '34700',
          country: 'TR',
          is_default_shipping: true,
          is_default_billing: false,
          created_at: '2026-12-01T10:00:00Z',
        },
        {
          id: 'ad-2',
          user_id: DOLU_ID,
          label: 'İş yeri',
          full_name: 'Ayşe Örnek',
          phone: null,
          address_line: 'Sanayi Cd. Örnek Plaza Kat: 3',
          city: 'Ankara',
          district: 'Çankaya',
          postal_code: null,
          country: 'TR',
          is_default_shipping: false,
          is_default_billing: true,
          created_at: '2026-12-02T10:00:00Z',
        },
      ],
      user_invoice_profiles: [
        {
          id: 'fp-1',
          user_id: DOLU_ID,
          profile_type: 'individual',
          first_name: 'Ayşe',
          last_name: 'Örnek',
          company_name: null,
          tax_number: '11111111110',
          tax_office: null,
          city: 'İstanbul',
          district: 'Kadıköy',
          address_line: 'Örnek Mah. Deneme Sk. No: 1 D: 2',
          is_default: true,
          country: 'TR',
          created_at: '2026-12-01T10:00:00Z',
          updated_at: '2026-12-01T10:00:00Z',
        },
        {
          id: 'fp-2',
          user_id: DOLU_ID,
          profile_type: 'corporate',
          first_name: null,
          last_name: null,
          company_name: 'Örnek Havalandırma Ltd. Şti.',
          tax_number: '1111111111',
          tax_office: 'Çankaya',
          city: 'Ankara',
          district: 'Çankaya',
          address_line: 'Sanayi Cd. Örnek Plaza Kat: 3',
          is_default: false,
          country: 'TR',
          created_at: '2026-12-02T10:00:00Z',
          updated_at: '2026-12-02T10:00:00Z',
        },
      ],
      // Siparişler (ALT-392 PR3): iyzico DENEME kaydı biçiminde uydurma siparişler; kişisel veri yok. İade örnekleriyle (`order_id`) aynı kimlikler.
      venthub_orders: [
        {
          id: 'ORNEK-1001',
          user_id: DOLU_ID,
          order_number: 'W-1001',
          status: 'confirmed',
          payment_status: 'paid',
          total_amount: 1500,
          currency: 'TRY',
          tracking_number: '123456',
          tracking_url: 'https://kargo.example.test/izle/123456',
          carrier: 'Örnek Kargo',
          shipping_carrier: null,
          shipping_address: { fullAddress: 'Örnek Mah. Deneme Sk. No: 1 D: 2', district: 'Kadıköy', city: 'İstanbul', postalCode: '34700', address_type: 'shipping' },
          created_at: '2026-12-20T10:00:00Z',
        },
        {
          id: 'ORNEK-1002',
          user_id: DOLU_ID,
          order_number: 'W-1002',
          status: 'pending',
          payment_status: 'pending',
          total_amount: 480,
          currency: 'TRY',
          tracking_number: null,
          tracking_url: null,
          shipping_carrier: null,
          shipping_address: { fullAddress: 'Sanayi Cd. Örnek Plaza Kat: 3', district: 'Çankaya', city: 'Ankara', postalCode: '', address_type: 'shipping' },
          created_at: '2026-12-12T09:30:00Z',
        },
        {
          id: 'ORNEK-1003',
          user_id: DOLU_ID,
          order_number: 'W-1003',
          status: 'delivered',
          payment_status: 'paid',
          total_amount: 275.5,
          currency: 'TRY',
          tracking_number: '987654',
          tracking_url: null,
          carrier: 'Örnek Kargo',
          shipping_carrier: null,
          shipping_address: {},
          created_at: '2026-11-15T10:00:00Z',
        },
      ],
      venthub_order_items: [
        { id: 'kalem-1', order_id: 'ORNEK-1001', product_name: 'Örnek ürün', product_sku: 'ORNEK-SKU-1', quantity: 2, unit_price: 600, created_at: '2026-12-20T10:00:00Z' },
        { id: 'kalem-2', order_id: 'ORNEK-1001', product_name: 'Örnek bağlantı seti', product_sku: 'ORNEK-SKU-2', quantity: 1, unit_price: 300, created_at: '2026-12-20T10:00:01Z' },
        { id: 'kalem-3', order_id: 'ORNEK-1002', product_name: 'Örnek filtre', product_sku: 'ORNEK-SKU-3', quantity: 4, unit_price: 120, created_at: '2026-12-12T09:30:00Z' },
        { id: 'kalem-4', order_id: 'ORNEK-1003', product_name: 'Örnek menteşe', product_sku: null, quantity: 1, unit_price: 275.5, created_at: '2026-11-15T10:00:00Z' },
      ],
      venthub_returns: [
        {
          id: 'iade-1',
          user_id: DOLU_ID,
          order_id: 'ORNEK-1001',
          reason: 'yanlis-urun',
          description: 'Örnek iade talebi: yanlış model geldi.',
          status: 'requested',
          created_at: '2026-12-10T09:00:00Z',
        },
        {
          id: 'iade-2',
          user_id: DOLU_ID,
          order_id: 'ORNEK-1002',
          reason: 'hasarli',
          description: null,
          status: 'approved',
          created_at: '2026-12-12T09:00:00Z',
        },
        {
          id: 'iade-3',
          user_id: DOLU_ID,
          order_id: 'ORNEK-1003',
          reason: 'diger',
          description: 'Örnek tamamlanmış iade.',
          status: 'refunded',
          created_at: '2026-11-20T09:00:00Z',
        },
      ],
    },
    // Gönderdiğim talepler (ALT-392): prototip C3 ile aynı üç satır biçimi (geri arama = "Destek sorusu", ürünlü teklif, ürünsüz teklif) ve `hesap_taleplerim()` çıktı kolonları.
    // Kişi adı, e-posta, telefon ve metin YOK (RPC çıktısında da yoktur).
    rpcler: {
      hesap_taleplerim: [
        { id: '3f9a1c20-0000-4000-8000-000000000003', tur: 'geri-arama', durum: 'alindi', created_at: '2026-12-23T09:30:00Z', urun_sayisi: 0, urun_adedi: 0, toplam: 3 },
        { id: '8b2d4e10-0000-4000-8000-000000000002', tur: 'teklif', durum: 'teklif_gonderildi', created_at: '2026-12-21T14:00:00Z', urun_sayisi: 3, urun_adedi: 7, toplam: 3 },
        { id: 'c7e15a30-0000-4000-8000-000000000001', tur: 'teklif', durum: 'alindi', created_at: '2026-12-18T10:15:00Z', urun_sayisi: 0, urun_adedi: 0, toplam: 3 },
      ],
      // İletişim izinleri (ALT-399, HB-41): DOLU hesapta sepet hatırlatma rızası VERİLMİŞ ("İzin verildi: {tarih}" hâli); BOŞ hesapta kayıt yok ("İzin verilmedi", prototip A7).
      // `riza_durumum()` çıktı kolonları; metin özeti ve kiracı çıktıda yoktur.
      riza_durumum: [{ tur: 'sepet_hatirlatma', verildi: true, zaman: '2026-12-22T08:00:00Z', metin_surumu: 'sepet-hatirlatma-taslak-1.tr', kaynak: 'hesap' }],
    },
  },
  bos: {
    kullanici: { id: BOS_ID, eposta: 'bos.musteri@venthub.test' },
    tablolar: {
      user_profiles: [],
      user_addresses: [],
      user_invoice_profiles: [],
      venthub_orders: [],
      venthub_order_items: [],
      venthub_returns: [],
    },
    rpcler: { hesap_taleplerim: [], riza_durumum: [] },
  },
  // Cari kaydı olmayan hesap (Garanti sekmesinin "Hesabınız bir müşteri kaydıyla eşleşmedi" boş hâli): oturum açık, hiçbir bölümde veri yok;
  // fark yalnız garanti boş durumudur (`olcumGarantiBosDurumu`, ortam.ts).
  'cari-yok': {
    kullanici: { id: CARI_YOK_ID, eposta: 'cari.yok@venthub.test' },
    tablolar: {
      user_profiles: [],
      user_addresses: [],
      user_invoice_profiles: [],
      venthub_orders: [],
      venthub_order_items: [],
      venthub_returns: [],
    },
    rpcler: { hesap_taleplerim: [], riza_durumum: [] },
  },
}
