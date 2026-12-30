import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { dosyaAdi } from '@/lib/panel/liste/disa-aktar'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import { PANEL_ROLLERI, type Rol } from '@/lib/yetki/roller'

import { type TeklifCsvMetni, teklifCsv } from './csv'
import { bugunGunu, gorunenTeklifler } from './gorunum'
import { teklifleriOku } from './okuma'
import { suzgecCoz, suzgecIzi, suzgecUygula } from './suzgec'

export type { TeklifCsvMetni } from './csv'

/**
 * Teklif listesi dışa aktarımı (STS-141). KVKK: dosya müşteri adı (kişisel veri) taşır; her dışa aktarım `admin_audit_log`'a İZ bırakır ve İZ YAZILAMAZSA DOSYA VERİLMEZ.
 *  - Yalnız panel rolleri (`PANEL_ROLLERI`: firma sahibi ve yönetici, belirteçten); başka rolde ve oturumsuzda hiçbir sorgu atılmaz.
 *  - Sıra: liste okunur → İZ YAZILIR → ancak iz yazıldıysa dosya üretilip döner. Okuma başarısızsa iz de dosya da yoktur.
 *  - İz satırı: kim (`actor` = çağıranın doğrulanmış kimliği), ne zaman (`at` varsayılanı), kaç satır (`after.satir`, SÜZGEÇTEN SONRA = dosyadaki satır), ekran süzgeci varsa
 *    `after.suzgec` (yalnız kapalı kümeden kodlar; arama metni YAZILMAZ, yalnız `arama: true`). Müşteri adı ya da başka kişisel veri YAZILMAZ.
 *  - Süzgeç: dosya ekranda süzülen kümeyi taşır (`suzgec.ts`); geçersiz süzgeç reddedilir. `kesildi`: liste sayfa sınırında kesildiyse süzgeç yalnız okunan en yeni teklifler içindedir.
 *  - Yazma yolu: oturumlu istemciyle doğrudan INSERT (`admin_audit_log_insert_v2`: kiracı = belirteç kiracısı, canlı yönetici, actor = auth.uid()). Insert
 *    reddedilirse `iz-yazilamadi` döner (kapalı karar, dosya yok).
 * Kolonlar ve biçim `csv.ts`'dedir.
 */
export type DisaAktarHatasi = { kod: 'yetkisiz' } | { kod: 'okunamadi' } | { kod: 'iz-yazilamadi' } | { kod: 'gecersiz-suzgec' }

export type DisaAktarSonucu = { ok: true; dosyaAdi: string; icerik: string; satir: number; kesildi: boolean } | { ok: false; hata: DisaAktarHatasi }

export interface DisaAktarIstegi {
  readonly oturumRolu: Rol | null
  readonly kiraciId: string | null
  readonly aktorId: string | null
  readonly metin: TeklifCsvMetni
  readonly dil: ListeDili
  /**
   * Ekrandaki süzgeç, istemciden gelen HAM değer (`suzgec.ts`: kapalı kümelere karşı doğrulanır). `undefined`/`null` = süzgeç yok (tüm liste). Geçersizse İSTEK REDDEDİLİR
   * (`gecersiz-suzgec`): ne sorgu ne iz atılır, süzgeçsiz tüm liste verilmez. Arama metni (`q`) yalnız burada, sunucuda uygulanır; iz satırına yazılmaz.
   */
  readonly suzgec?: unknown
  /** "Bugün" (tarih süzgeci için); verilmezse şimdiki zaman. Testler sabit verir. */
  readonly simdi?: Date
}

const hata = (kod: DisaAktarHatasi['kod']): DisaAktarSonucu => ({ ok: false, hata: { kod } })

export async function teklifDisaAktar(supabase: SupabaseClient<Database>, istek: DisaAktarIstegi): Promise<DisaAktarSonucu> {
  const { oturumRolu, kiraciId, aktorId } = istek
  if (oturumRolu === null || !PANEL_ROLLERI.includes(oturumRolu) || kiraciId === null || aktorId === null) return hata('yetkisiz')
  // Süzgeç yetki kararından SONRA, ilk sorgudan ÖNCE doğrulanır: geçersiz süzgeç = ret (süzgeçsiz tüm liste DEĞİL), ne sorgu ne iz.
  const suzgec = suzgecCoz(istek.suzgec)
  if (suzgec === null) return hata('gecersiz-suzgec')
  // `aktorId` yalnız "Benim" süzgecinde verilir (ekrandaki küme ile dosyadaki küme aynı olsun); CSV sorumlu sütunu taşımaz, öteki süzgeçlerde ek sorgu atılmaz.
  const okuma = await teklifleriOku(supabase, kiraciId, false, suzgec.hizli === 'benim' ? aktorId : null)
  if (okuma.durum === 'yetkisiz') return hata('yetkisiz')
  if (okuma.durum !== 'tamam') return hata('okunamadi')
  // "Benim" süzgecinde sorumlu okuması düştüyse dosya boş ya da eksik çıkardı ("0 satır" yalanı): iz yazılmadan okunamadi döner.
  if (suzgec.hizli === 'benim' && okuma.sorumluOkunamadi === true) return hata('okunamadi')
  // Dışa aktarılan küme süzgeçle daralır; iz satırındaki sayı DOSYADAKİ (süzülmüş) satır sayısıdır. İze yalnız kapalı kümeden kodlar yazılır (arama metni, müşteri adı yok).
  // Ekranla AYNI görünen durum (STS-156): gönderilmiş ve geçerliliği geçmiş teklif CSV'de de "Süresi doldu"; süzgeç, arama ve durum sütunu türetilmiş durumdan okur.
  const bugun = bugunGunu(istek.simdi ?? new Date())
  const teklifler = suzgecUygula(gorunenTeklifler(okuma.teklifler, bugun), suzgec, bugun, istek.metin.durumAdi)
  const satir = teklifler.length
  const suzgecIz = suzgecIzi(suzgec)
  try {
    const iz = await supabase.from('admin_audit_log').insert({
      actor: aktorId,
      tenant_id: kiraciId,
      table_name: 'venthub_quotes',
      row_pk: null,
      action: 'CUSTOM',
      after: { satir, kesildi: okuma.kesildi, ...(suzgecIz === null ? {} : { suzgec: suzgecIz }) },
      comment: `Teklif listesi CSV disa aktarimi: ${satir} satir`,
    })
    if (iz.error) return hata('iz-yazilamadi')
  } catch {
    return hata('iz-yazilamadi')
  }
  return { ok: true, dosyaAdi: dosyaAdi('teklifler', 'csv'), icerik: teklifCsv(teklifler, istek.metin, istek.dil), satir, kesildi: okuma.kesildi }
}
