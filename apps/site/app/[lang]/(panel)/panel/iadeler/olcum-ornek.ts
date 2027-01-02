import { IADE_RPC } from '@/lib/panel/iadeler/okuma'

/**
 * İadeler ekranının ÖLÇÜM YOLU örnek yanıtı (STS-115). Bu dosya iade ekranı dizinindedir ÇÜNKÜ iade tutarı ve yönetici notu alanları yalnız bu dizinde ve
 * `lib/panel/iadeler/okuma.ts`'te geçebilir (INV-YENI-SITE-IC-NOT-SIZINTI-1; izin listesi genişletilmez). Ölçüm yolunun örnek veri dosyası yalnız bu sabiti içe alır (yön tek: oradan buraya).
 * Gerçek müşteri ya da sipariş yoktur: kimlikler uydurmadır ve o dosyadaki örnek siparişlerin (1, 2, 3 numaralı) kimlikleriyle aynıdır.
 */
const SIPARIS = (n: number): string => `00000000-0000-4000-8000-0000000005${String(n).padStart(2, '0')}`
const GUNCELLEME = '2026-12-20T09:00:00.123456+00:00'

type Hucre = string | number | null

const iade = (n: number, siparisNo: number, durum: string, ek: Record<string, Hucre> = {}): Record<string, Hucre> => ({
  id: `00000000-0000-4000-8000-0000000006${String(n).padStart(2, '0')}`,
  iade_no: `IA${String(n).padStart(5, '0')}`,
  order_id: SIPARIS(siparisNo),
  status: durum,
  reason: 'Örnek iade nedeni',
  description: null,
  requested_at: `2026-12-2${n}T09:00:00Z`,
  approved_at: null,
  processed_at: null,
  completed_at: null,
  refund_amount: null,
  admin_notes: null,
  updated_at: GUNCELLEME,
  toplam: 3,
  ...ek,
})

/** Ölçüm yolu `?bos=1` (STS-125): aynı okuma işlevinin BOŞ yanıtı (hata değil, gerçek "iade yok"). */
export const IADE_OLCUM_BOS_RPCLERI: Readonly<Record<string, unknown>> = { [IADE_RPC]: [] }

/** Okuma işlevi adı → örnek yanıt (`PanelOlcumVerisi.rpcler` biçimi). */
export const IADE_OLCUM_RPCLERI: Readonly<Record<string, unknown>> = {
  [IADE_RPC]: [iade(1, 1, 'requested'), iade(2, 2, 'approved', { approved_at: '2026-12-22T09:00:00Z' }), iade(3, 3, 'received', { iade_no: null, approved_at: '2026-12-22T09:00:00Z', refund_amount: 1250, admin_notes: 'Örnek not' })],
}
