import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { dosyaAdi } from '@/lib/panel/liste/disa-aktar'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import { ROL_YAZAN } from '@/lib/panel/uyeler/rol-yazma'
import type { Rol } from '@/lib/yetki/roller'

import { type GunlukCsvMetni, gunlukCsv } from './gunluk-csv'
import { gunluguOku } from './gunluk-okuma'
import { rolVerisiniOku } from './roller-okuma'

/**
 * İşlem günlüğü CSV dışa aktarımı (STS-138). Kalıp `disa-aktar.ts` (STS-126): KVKK izi YAZILMADAN dosya VERİLMEZ.
 *  - Yalnız firma sahibi (`super_admin`, belirteçten) ve kiracı + kendi kimliği belliyse; yoksa HİÇBİR sorgu atılmaz.
 *  - Sıra: günlük okunur (ekranla AYNI okuma: kiracı süzgeçli, son 30 gün, en çok 200) → İZ YAZILIR → ancak iz yazıldıysa dosya üretilir.
 *    Günlük okunamadıysa iz de dosya da yoktur. İz yazılamadıysa dosya yoktur.
 *  - Sessiz RLS reddi ekrandaki gibi ayrılır: günlük BOŞSA rol verisi de okunur; rol verisi yetkisizse `yetkisiz`, okunamadıysa `okunamadi`, ancak rol verisi
 *    sağlamken boş günlük gerçekten boştur (`bos`: dosya da iz de yok, yazılacak satır olmadığı için kişisel veri çıkışı da yoktur).
 *  - İz satırı: kim (`actor`), ne zaman (`at` varsayılanı), kaç satır, biçim ve kesilme (`after = { satir, bicim: 'gunluk-csv', kesildi }`); `comment` ASCII sabit metindir.
 *    Ad, e-posta, kimlik listesi ya da dosya içeriği İZE YAZILMAZ. Yazma yolu `disa-aktar.ts` ile aynıdır (oturumlu istemci, `admin_audit_log_insert_v2`).
 * Dosya içeriği ve kişisel veri sınırı: `gunluk-csv.ts`.
 */
export type GunlukDisaAktarHatasi = { kod: 'yetkisiz' } | { kod: 'okunamadi' } | { kod: 'bos' } | { kod: 'iz-yazilamadi' }

export type GunlukDisaAktarSonucu = { ok: true; dosyaAdi: string; icerik: string; satir: number; kesildi: boolean } | { ok: false; hata: GunlukDisaAktarHatasi }

export interface GunlukDisaAktarIstegi {
  readonly oturumRolu: Rol | null
  readonly kiraciId: string | null
  readonly aktorId: string | null
  readonly metin: GunlukCsvMetni
  readonly dil: ListeDili
  /** Test için saat; üretimde verilmez. */
  readonly simdi?: Date
}

/** İz açıklaması: ASCII ve SABİT (sayı ya da ad içermez; sayı `after.satir`'dadır). */
export const GUNLUK_IZ_ACIKLAMASI = 'Islem gunlugu CSV disa aktarimi'

const hata = (kod: GunlukDisaAktarHatasi['kod']): GunlukDisaAktarSonucu => ({ ok: false, hata: { kod } })

export async function gunlukDisaAktar(supabase: SupabaseClient<Database>, istek: GunlukDisaAktarIstegi): Promise<GunlukDisaAktarSonucu> {
  const { oturumRolu, kiraciId, aktorId } = istek
  if (oturumRolu !== ROL_YAZAN || kiraciId === null || aktorId === null) return hata('yetkisiz')
  const okuma = await gunluguOku(supabase, kiraciId, istek.simdi)
  if (okuma.durum === 'yetkisiz') return hata('yetkisiz')
  if (okuma.durum !== 'tamam') return hata('okunamadi')
  if (okuma.kayitlar.length === 0) {
    const rol = await rolVerisiniOku(supabase, kiraciId)
    if (rol.durum === 'yetkisiz') return hata('yetkisiz')
    return hata(rol.durum === 'tamam' ? 'bos' : 'okunamadi')
  }
  const satir = okuma.kayitlar.length
  try {
    const iz = await supabase.from('admin_audit_log').insert({
      actor: aktorId,
      tenant_id: kiraciId,
      table_name: 'admin_audit_log',
      row_pk: null,
      action: 'CUSTOM',
      after: { satir, bicim: 'gunluk-csv', kesildi: okuma.kesildi },
      comment: GUNLUK_IZ_ACIKLAMASI,
    })
    if (iz.error) return hata('iz-yazilamadi')
  } catch {
    return hata('iz-yazilamadi')
  }
  return { ok: true, dosyaAdi: dosyaAdi('islem-gunlugu', 'csv'), icerik: gunlukCsv(okuma.kayitlar, istek.metin, istek.dil), satir, kesildi: okuma.kesildi }
}
