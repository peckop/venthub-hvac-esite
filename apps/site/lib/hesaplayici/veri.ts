import KAYNAK_VERISI from './hesap-kaynak-2026-12-11.json'
import type { HesapVeri } from './hesap'
import { PERDE_GOVDE_M, PERDE_MOTOR_W } from './perde-govde'

/**
 * Üretici verisi (TSR-166, HS-124…HS-127): `hesap-kaynak-2026-12-11.json` Design kopyasından DEĞİŞTİRİLMEDEN taşındı (8 perde, 37 jet fan, aralık tablosu).
 * Derlemeyle gelir; okunamama yolu yoktur ama `perdeOner`/`jetOner` veri `null` ise "model verisi okunamadı" döner (HS-106).
 * Saf modül: `/lib/hesaplayici/hesap` ile birlikte istemci gövdesine alınabilir.
 */
export const HESAP_VERISI: HesapVeri = {
  ...KAYNAK_VERISI,
  /* TSR-334, TSR-338: gövde boyu ve motor gücü üretici tablosundan eklenir (perde-govde.ts); JSON değişmez */
  perde: { ...KAYNAK_VERISI.perde, model: KAYNAK_VERISI.perde.model.map((m) => ({ ...m, govdeM: PERDE_GOVDE_M[m.sku], motorW: PERDE_MOTOR_W[m.sku] })) },
}
