/**
 * Hesabım iletişim izni eylemlerinin DI'lı çekirdeği (ALT-399): sunucu eyleminin (`app/[lang]/(vitrin)/hesap/eylemler.ts`) mantığı. Next'e ve çerezlere bağlı
 * değildir, DB'siz test edilir (kural 2: ilk parametre `supabase`). Adres ve fatura eylemlerinin (`form-islemleri.ts`) kalıbıdır.
 *
 * İLKELER:
 *  - Girdi AĞDAN gelir: `unknown` alınır ve zod ile KATI nesne olarak doğrulanır. İstemci yalnız `tur` (ve vermede `dil`) yollayabilir: kullanıcı kimliği, zaman, kaynak,
 *    metin sürümü ve metin özeti istemciden KABUL EDİLMEZ (fazladan alan = `gecersiz_girdi`). Kimlik DB'de `auth.uid()`, zaman `clock_timestamp()`, kaynak bu modülde sabit `hesap`,
 *    sürüm ve özet sunucuda sözlükten hesaplanır (`izin-metin.ts`): BU EYLEM YOLUNDA tarayıcı hangi metni gördüğünü iddia edemez (RPC doğrudan çağrılırsa kullanıcı
 *    kendi kaydına sahte sürüm/özet yazabilir; DB onaylı listeyi tutmaz: açık kalem, bkz. migration başlığı).
 *  - Hesabım yalnız `HESAP_IZIN_TURLERI` türlerini yönetir (en az yetki): tür tektir (`sepet_hatirlatma`); kaynak bu eylemde hep `hesap`: ödeme adımı aynı rızayı `odeme` kaynağıyla kendi eylemiyle yazar (ekrana bağlanmadı).
 *  - Sonuç serileştirilebilir ve veri taşımaz (`{ tur: 'tamam' }`): ekran durumu sunucudan yeniden okur. Hatalar servisin sonuç birleşimiyle aynen döner (ham mesaj sızmaz).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from '@db/database.types'
import { DILLER, type Dil } from '@/lib/dil'
import type { FormSonucu } from './form-islemleri'
import { rizaGeriAl, rizaVer, type RizaTuru } from './izin'
import type { RizaMetinKaniti } from './izin-metin'
import { hata } from './ortak'

/** Hesabım ekranının yönettiği türler (DB listesinin alt kümesi). */
export const HESAP_IZIN_TURLERI = ['sepet_hatirlatma'] as const

const VER_GIRDISI = z.strictObject({ tur: z.enum(HESAP_IZIN_TURLERI), dil: z.enum(DILLER) })
const GERI_GIRDISI = z.strictObject({ tur: z.enum(HESAP_IZIN_TURLERI) })

/** Türün gösterilen metninin kanıtını verir; metin yoksa `null` (rıza KAYDEDİLMEZ). Gerçek çözücü `izin-metin.ts`'tedir (sunucu). */
export type RizaKanitCozucu = (tur: RizaTuru, dil: Dil) => RizaMetinKaniti | null

export async function izinVerIslemi(supabase: SupabaseClient<Database>, girdi: unknown, kanitCozucu: RizaKanitCozucu): Promise<FormSonucu> {
  const okunan = VER_GIRDISI.safeParse(girdi)
  if (!okunan.success) return hata('gecersiz_girdi')
  const kanit = kanitCozucu(okunan.data.tur, okunan.data.dil)
  // Gösterilen metin kanıtlanamıyorsa rıza kaydı tutulmaz (boş metin özetiyle "rıza" yazılmaz).
  if (kanit === null) return hata('veri_hatasi')
  const sonuc = await rizaVer(supabase, { tur: okunan.data.tur, kaynak: 'hesap', metinSurumu: kanit.metinSurumu, metinOzeti: kanit.metinOzeti })
  return sonuc.tur === 'tamam' ? { tur: 'tamam' } : sonuc
}

export async function izinGeriAlIslemi(supabase: SupabaseClient<Database>, girdi: unknown): Promise<FormSonucu> {
  const okunan = GERI_GIRDISI.safeParse(girdi)
  if (!okunan.success) return hata('gecersiz_girdi')
  const sonuc = await rizaGeriAl(supabase, okunan.data.tur)
  return sonuc.tur === 'tamam' ? { tur: 'tamam' } : sonuc
}
