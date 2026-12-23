/**
 * Hesabım ÖLÇÜM ORTAMI örnek verisi (ALT-392). Yalnız yerelde (localhost, geliştirme sunucusu) ve yalnız `ortam.ts` kapısından geçince okunur.
 * Gerçek kişi, gerçek e-posta, gerçek firma YOKTUR: adlar ve e-posta uydurmadır (`.test` alan adı). İki hesap: DOLU (her bölümde veri) ve BOŞ (hiçbirinde veri yok).
 */

export type OlcumHesabi = 'dolu' | 'bos'

export type OlcumSatiri = Record<string, string | number | boolean | null>

export interface OlcumHesapVerisi {
  readonly kullanici: { readonly id: string; readonly eposta: string }
  readonly tablolar: Readonly<Record<string, readonly OlcumSatiri[]>>
}

const DOLU_ID = '00000000-0000-4000-8000-0000000000a1'
const BOS_ID = '00000000-0000-4000-8000-0000000000b2'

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
      venthub_returns: [
        {
          id: 'iade-1',
          user_id: DOLU_ID,
          order_id: 'ORNEK-1001',
          reason: 'wrong_item',
          description: 'Örnek iade talebi: yanlış model geldi.',
          status: 'requested',
          created_at: '2026-12-10T09:00:00Z',
        },
        {
          id: 'iade-2',
          user_id: DOLU_ID,
          order_id: 'ORNEK-1002',
          reason: 'damaged',
          description: null,
          status: 'approved',
          created_at: '2026-12-12T09:00:00Z',
        },
        {
          id: 'iade-3',
          user_id: DOLU_ID,
          order_id: 'ORNEK-1003',
          reason: 'other',
          description: 'Örnek tamamlanmış iade.',
          status: 'refunded',
          created_at: '2026-11-20T09:00:00Z',
        },
      ],
    },
  },
  bos: {
    kullanici: { id: BOS_ID, eposta: 'bos.musteri@venthub.test' },
    tablolar: {
      user_profiles: [],
      user_addresses: [],
      user_invoice_profiles: [],
      venthub_returns: [],
    },
  },
}
