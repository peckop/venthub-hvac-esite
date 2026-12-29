import type { GarantiSatiri } from '@/components/hesap/garanti-tablosu'
import type { ServisAdresi } from '@/components/hesap/iade-servis'
import type { IadeSiparisi } from '@/components/hesap/iade-servis-ortak'
import type { SiparisGorunumu } from '@/components/hesap/siparisler'
import type { HesapIade } from '@/lib/hesap/iade'

/**
 * `/hesap-olcum` ölçüm yolunun ÖRNEK verisi (STS-58). Yalnız ölçüm yolunda ve yalnız `panelOlcumKapisi` geçilince okunur; üretim sayfaları bu dosyayı içe almaz.
 * Gerçek kişi, adres ya da firma YOKTUR; adlar ve adresler uydurmadır (`.test` alan adı). Veri okuması, ağ ve yazma yok.
 * NOT: prototipte (`HesapIadeServis.dc`) garanti satırı statik bir tablo değil, `VHBelge.cihazlar(cari)` ile kesilmiş irsaliyelerden türetilir; bu yüzden aşağıdaki
 * cihazlar prototipin yapısında (ad · SKU, seri, sevk, bitiş) uydurma örneklerdir ve bitişleri bugüne göre sabit uzaklıktadır (vurgu ve "Doldu" görünsün diye).
 */

const GUN_MS = 86_400_000

/** `bugun` (YYYY-MM-DD) + `gun` takvim günü (YYYY-MM-DD). */
export function gunEkle(bugun: string, gun: number): string {
  return new Date(Date.parse(`${bugun}T00:00:00Z`) + gun * GUN_MS).toISOString().slice(0, 10)
}

/** Üç örnek cihaz: 30 gün kala (kırmızı vurgu), 121 gün kala, 28 gün önce dolmuş. */
export function garantiOrnekleri(bugun: string): GarantiSatiri[] {
  return [
    { id: 'g-1', ad: 'Örnek Kanal Fanı', sku: 'ORN-FN-200', seri: 'ORN-0001', sevk: `${gunEkle(bugun, -335)}T09:00:00Z`, bitis: gunEkle(bugun, 30) },
    { id: 'g-2', ad: 'Örnek Menfez', sku: 'ORN-MN-5', seri: null, sevk: `${gunEkle(bugun, -244)}T09:00:00Z`, bitis: gunEkle(bugun, 121) },
    { id: 'g-3', ad: 'Örnek Hava Perdesi', sku: 'ORN-HP-90', seri: 'ORN-0003', sevk: `${gunEkle(bugun, -393)}T09:00:00Z`, bitis: gunEkle(bugun, -28) },
  ]
}

/** Siparişlerim örneği: tek sipariş (kargo, adres, iki kalem); `faturaUrl` yalnız `fatura` doğruysa dolu (https örnek adres). */
export function siparisOrnekleri(fatura: boolean): SiparisGorunumu[] {
  return [
    {
      id: 'o-1',
      order_number: 'ORN-1001',
      status: 'confirmed',
      payment_status: 'paid',
      total_amount: 3300,
      currency: 'TRY',
      tracking_number: '123456',
      tracking_url: 'https://kargo.example.test/izle/123456',
      kargo_firmasi: 'Örnek Kargo',
      adres: { adres: 'Örnek Mah. Deneme Sk. No 1', ilce: 'Kadıköy', il: 'İstanbul' },
      created_at: '2026-12-20T10:00:00Z',
      kalemler: [
        { id: 'k-1', order_id: 'o-1', product_name: 'Örnek Kanal Fanı', product_sku: 'ORN-FN-200', quantity: 2, unit_price: 1200 },
        { id: 'k-2', order_id: 'o-1', product_name: 'Örnek Menfez', product_sku: 'ORN-MN-5', quantity: 5, unit_price: 180 },
      ],
      ...(fatura ? { faturaUrl: 'https://fatura.example.test/e-arsiv/ORN-1001.pdf' } : {}),
    },
  ]
}

export const IADE_ORNEK_SIPARISLERI: IadeSiparisi[] = [
  { id: 'o-1', no: 'ORN-1001', tarih: '2026-12-01T10:00:00Z', kalemler: [{ id: 'k-1', ad: 'Örnek Kanal Fanı', adet: 3 }, { id: 'k-2', ad: 'Örnek Menfez', adet: 1 }] },
  { id: 'o-2', no: 'ORN-1002', tarih: '2026-12-05T10:00:00Z', kalemler: [{ id: 'k-3', ad: 'Örnek Hava Perdesi', adet: 5 }] },
]

const iade = (nn: string, status: string, reason: string): HesapIade => ({
  id: `00000000-0000-4000-8000-0000000000${nn}`,
  order_id: 'o-1',
  reason,
  description: `Ürün: Örnek Kanal Fanı × ${Number(nn) - 10}`,
  status,
  created_at: '2026-12-20T09:00:00Z',
})

export const IADE_ORNEKLERI: HesapIade[] = [iade('11', 'requested', 'hasarli'), iade('12', 'approved', 'arizali'), iade('13', 'refunded', 'hasarli'), iade('14', 'rejected', 'diger')]

export const SERVIS_ORNEK_ADRESLERI: ServisAdresi[] = [{ id: 'a-1', label: 'Ev', district: 'Kadıköy', city: 'İstanbul' }]
