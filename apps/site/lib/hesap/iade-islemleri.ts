/**
 * İade talebi eyleminin DI'lı çekirdeği (ALT-409 ekran PR'ı, TSR-255 IM-4, IM-5). Sunucu eylemi (`app/[lang]/(vitrin)/hesap/eylemler.ts`) yalnız
 * istemciyi kurar ve buraya devreder; bu modül Next'e ve çerezlere bağlı değildir (DB'siz test edilir, kural 2: ilk parametre `supabase`).
 *
 * İLKELER (`form-islemleri.ts` ile aynı):
 *  - Girdi AĞDAN gelir: `unknown` alınır ve katı zod nesnesiyle doğrulanır. Fazladan alan (status, refund_amount, admin_notes, user_id,
 *    tenant_id, ürün adı...) `gecersiz_girdi`dir: istemci durumu ve sahibi YAZAMAZ (kural 11, 12). Ürün adı istemciden alınmaz; servis kalemden okur.
 *  - Neden altı sabit koddan biridir (`IADE_NEDEN_KODLARI`); sipariş ve kalem kimliği UUID'dir; miktar tam sayı ≥ 1'dir. Kalem adedini aşan miktar,
 *    başkasının siparişi ve siparişe ait olmayan kalem servis katmanında reddedilir (`iadeTalebiOlustur`).
 *  - Sonuç serileştirilebilir ve satır VERİSİ taşımaz: yalnız yeni kaydın kimliği ve gösterim numarası döner; istemci listeyi yeniden okur.
 *    Hatalar servisin sonuç birleşimiyle aynen döner (ham mesaj sızmaz, `ortak.ts`).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '@db/database.types'
import { iadeTalebiOlustur, type IadeSiniri } from './iade'
import { IADE_ACIKLAMA_UST_SINIRI, IADE_NEDEN_KODLARI, iadeTalepNo } from './iade-ortak'
import { hata, type HesapHatasi } from './ortak'

/** Eylem sonucu: tamam (kimlik ve gösterim numarası) ya da hata birleşimi. */
export type IadeEylemSonucu = { tur: 'tamam'; id: string; no: string } | { tur: 'acik_talep_var'; no: string } | IadeSiniri | HesapHatasi

/** Ekranın eyleme verdiği girdi (`unknown` alınır; bu tür yalnız istemci kodunun yazım kolaylığıdır). */
export interface IadeEylemGirdisi {
  order_id: string
  kalem_id: string
  miktar: number
  reason: (typeof IADE_NEDEN_KODLARI)[number]
  description?: string
}

const GIRDI = z.strictObject({
  order_id: z.uuid(),
  kalem_id: z.uuid(),
  miktar: z.number().int().min(1),
  reason: z.enum(IADE_NEDEN_KODLARI),
  description: z.string().trim().max(IADE_ACIKLAMA_UST_SINIRI).optional(),
})

export async function iadeTalebiIslemi(supabase: SupabaseClient<Database>, girdi: unknown): Promise<IadeEylemSonucu> {
  const okunan = GIRDI.safeParse(girdi)
  if (!okunan.success) return hata('gecersiz_girdi')
  const { order_id, kalem_id, miktar, reason, description } = okunan.data
  const sonuc = await iadeTalebiOlustur(supabase, { order_id, kalem_id, miktar, reason, description: description ?? null })
  if (sonuc.tur === 'hata' || sonuc.tur === 'acik_talep_var' || sonuc.tur === 'sinir') return sonuc
  return { tur: 'tamam', id: sonuc.iade.id, no: iadeTalepNo(sonuc.iade.id, sonuc.iade.created_at) }
}
