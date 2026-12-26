import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { dosyaAdi } from '@/lib/panel/liste/disa-aktar'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import { PANEL_ROLLERI, type Rol } from '@/lib/yetki/roller'

import { type TeklifCsvMetni, teklifCsv } from './csv'
import { teklifleriOku } from './okuma'

export type { TeklifCsvMetni } from './csv'

/**
 * Teklif listesi dışa aktarımı (STS-141). KVKK: dosya müşteri adı (kişisel veri) taşır; her dışa aktarım `admin_audit_log`'a İZ bırakır ve İZ YAZILAMAZSA DOSYA VERİLMEZ.
 *  - Yalnız panel rolleri (`PANEL_ROLLERI`: firma sahibi ve yönetici, belirteçten); başka rolde ve oturumsuzda hiçbir sorgu atılmaz.
 *  - Sıra: liste okunur → İZ YAZILIR → ancak iz yazıldıysa dosya üretilip döner. Okuma başarısızsa iz de dosya da yoktur.
 *  - İz satırı: kim (`actor` = çağıranın doğrulanmış kimliği), ne zaman (`at` varsayılanı), kaç satır (`after.satir`). Müşteri adı ya da başka kişisel veri YAZILMAZ.
 *  - Yazma yolu: oturumlu istemciyle doğrudan INSERT (`admin_audit_log_insert_v2`: kiracı = belirteç kiracısı, canlı yönetici, actor = auth.uid()). Insert
 *    reddedilirse `iz-yazilamadi` döner (kapalı karar, dosya yok).
 * Kolonlar ve biçim `csv.ts`'dedir.
 */
export type DisaAktarHatasi = { kod: 'yetkisiz' } | { kod: 'okunamadi' } | { kod: 'iz-yazilamadi' }

export type DisaAktarSonucu = { ok: true; dosyaAdi: string; icerik: string; satir: number; kesildi: boolean } | { ok: false; hata: DisaAktarHatasi }

export interface DisaAktarIstegi {
  readonly oturumRolu: Rol | null
  readonly kiraciId: string | null
  readonly aktorId: string | null
  readonly metin: TeklifCsvMetni
  readonly dil: ListeDili
}

const hata = (kod: DisaAktarHatasi['kod']): DisaAktarSonucu => ({ ok: false, hata: { kod } })

export async function teklifDisaAktar(supabase: SupabaseClient<Database>, istek: DisaAktarIstegi): Promise<DisaAktarSonucu> {
  const { oturumRolu, kiraciId, aktorId } = istek
  if (oturumRolu === null || !PANEL_ROLLERI.includes(oturumRolu) || kiraciId === null || aktorId === null) return hata('yetkisiz')
  const okuma = await teklifleriOku(supabase, kiraciId)
  if (okuma.durum === 'yetkisiz') return hata('yetkisiz')
  if (okuma.durum !== 'tamam') return hata('okunamadi')
  const satir = okuma.teklifler.length
  try {
    const iz = await supabase.from('admin_audit_log').insert({
      actor: aktorId,
      tenant_id: kiraciId,
      table_name: 'venthub_quotes',
      row_pk: null,
      action: 'CUSTOM',
      after: { satir, kesildi: okuma.kesildi },
      comment: `Teklif listesi CSV disa aktarimi: ${satir} satir`,
    })
    if (iz.error) return hata('iz-yazilamadi')
  } catch {
    return hata('iz-yazilamadi')
  }
  return { ok: true, dosyaAdi: dosyaAdi('teklifler', 'csv'), icerik: teklifCsv(okuma.teklifler, istek.metin, istek.dil), satir, kesildi: okuma.kesildi }
}
