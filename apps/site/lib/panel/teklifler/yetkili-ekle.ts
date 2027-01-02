import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { rpcHatasiniEsle } from '../yazma-ortak/hata-esle'

import { yetkiliAlanlari } from './cari-olustur'
import type { YetkiliOzeti } from './musteri-okuma'

/**
 * "Yeni teklif" ekranındaki mevcut cariye "+ yeni yetkili" yazma çekirdeği (STS-169 üçüncü tur; karar OPS 12-31). Yazma serviste DOĞRUDAN `cari_yetkili` ekleme ifadesidir
 * (bu tablo için ekleme işlevi yok): servis kalıbı, ilk parametre oturumlu istemci (kural 2). Yetki veritabanındadır: ekleme politikası kiracıyı ve `erp_yetki_k('cari','ekle')`'yi
 * denetler; `authenticated` için kolon izni YALNIZ `tenant_id, cari_id, ad, unvan, tel, eposta, birincil` kolonlarındadır, bu yüzden yalnız bunlar yazılır ve `birincil` HEP `false`'tur.
 * `tenant_id` istemciden GELMEZ: eylem onu doğrulanmış belirteçten çözer (cari okumasıyla aynı kaynak). `cari_id` kiracıda ve kullanıcının okuyabildiği cariler arasında doğrulanır
 * (okuma RLS'lidir; bulunamazsa `dogrulama`, ekleme hiç denenmez). Girdi doğrulaması cari formundaki yetkili kuralıyla AYNIDIR (`yetkiliAlanlari`; ad/tel/e-postadan biri zorunlu).
 * Hata eşlemesi cari formuyla aynı: 42501 `yetkisiz`, ağ `ag`, başka `kayit-yapilamadi`; ham ileti istemciye gitmez. Biçimsiz BAŞARI yanıtı "kaydedilemedi" demez (`ag`: doğrulanamadı).
 */
export type YetkiliHataKodu = 'yetkisiz' | 'dogrulama' | 'ag' | 'kayit-yapilamadi'
export type YetkiliSonucu = { readonly ok: true; readonly yetkili: YetkiliOzeti } | { readonly ok: false; readonly kod: YetkiliHataKodu }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const uuidMi = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

function hatayiEsle(hata: { code?: string | null; message?: string | null } | null): YetkiliHataKodu {
  if (hata?.code === '42501') return 'yetkisiz'
  if (hata?.code === '23514') return 'dogrulama'
  return rpcHatasiniEsle(hata).kod === 'ag' ? 'ag' : 'kayit-yapilamadi'
}

export async function yetkiliEkle(supabase: SupabaseClient<Database>, kiraciId: string | null, cariId: unknown, girdi: unknown): Promise<YetkiliSonucu> {
  if (!uuidMi(kiraciId)) return { ok: false, kod: 'yetkisiz' }
  if (!uuidMi(cariId)) return { ok: false, kod: 'dogrulama' }
  const y = yetkiliAlanlari(girdi)
  if (y.durum !== 'tamam') return { ok: false, kod: 'dogrulama' }
  try {
    // Seçili cari bu kiracıda ve kullanıcının okuyabildiği cariler arasında mı (RLS'li okuma)?
    const cari = await supabase.from('cari').select('id').eq('tenant_id', kiraciId).eq('id', cariId).eq('pasif', false).limit(1)
    if (cari.error) return { ok: false, kod: hatayiEsle(cari.error) }
    if ((cari.data ?? []).length === 0) return { ok: false, kod: 'dogrulama' }
    const yanit = await supabase
      .from('cari_yetkili')
      .insert({ tenant_id: kiraciId, cari_id: cariId, ...y.alan, birincil: false })
      .select('id, ad, unvan, birincil')
      .single()
    if (yanit.error) return { ok: false, kod: hatayiEsle(yanit.error) }
    const v = yanit.data
    const ad = typeof v.ad === 'string' ? v.ad.trim() : ''
    // Yazma kesinleşmiş olabilir: biçimsiz yanıt "kaydedilemedi" demez (ag).
    if (!uuidMi(v.id)) return { ok: false, kod: 'ag' }
    return { ok: true, yetkili: { id: v.id, ad: ad !== '' ? ad : (y.alan.tel ?? y.alan.eposta ?? ''), unvan: typeof v.unvan === 'string' ? v.unvan.trim() : '', birincil: v.birincil === true } }
  } catch {
    return { ok: false, kod: 'ag' }
  }
}
