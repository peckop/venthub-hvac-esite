'use server'

import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { type DisaAktarSonucu, teklifDisaAktar } from '@/lib/panel/teklifler/disa-aktar'
import { cagiranBilgisi } from '@/lib/panel/teklifler/kimlik'
import { csvMetniDilden } from '@/lib/panel/teklifler/metin'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel › Satış › Teklifler sunucu eylemi (STS-141): YALNIZ CSV. İNCE KABUK: kararlar `lib/panel/teklifler/disa-aktar.ts`'tedir (DI'lı, çerezsiz testli).
 * Dışa açık her işlev bir uç noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (INV-YENI-SITE-PANEL-KAPI-1);
 *  - rol, kiracı ve kendi kimliğimiz YALNIZ doğrulanmış belirteçten gelir (`cagiranBilgisi`); düğmenin gizli olması yetki değildir;
 *  - kiracı ve kimlik imzada YOKTUR (istemci veremez); dil istemciden gelir ama doğrulanır; süzgeç (hızlı görünüm, tarih, kaynak, durum, arama) istemciden gelir ve
 *    `teklifDisaAktar`ta doğrulanır (geçersizse ret); arama metni yalnız bu çağrının gövdesindedir, sunucuda uygulanır, izde ve adreste YOKTUR;
 *  - dönüş SABİT şekildir: ham hata metni ve SQL istemciye gitmez, yalnız kod.
 * Okuma dışında hiçbir yazma eylemi yoktur (Gönder, Kabul, Siparişe, Revize, Kayıp, İptal, Sil bu dilimde kapalıdır). Dosya `'use server'` olduğundan yalnız async işlev dışa açılır.
 */
export async function teklifCsvIndir(dil: string, suzgec?: unknown, secili?: unknown): Promise<DisaAktarSonucu> {
  await panelKapisi()
  const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
  const supabase = await supabaseSunucuIstemcisi()
  const kim = await cagiranBilgisi(supabase)
  // `secili` (toplu Dışa aktar: seçili kimlikler) de HAM değerdir: dizi, kimlik biçimi, sayı sınırı ve kiracı süzgeci `teklifDisaAktar`ta uygulanır.
  // `suzgec` istemciden gelen HAM değerdir (ekranda süzülen küme; arama metni dahil): burada yorumlanmaz, `teklifDisaAktar` kapalı kümelere karşı doğrular, geçersizse reddeder.
  return teklifDisaAktar(supabase, { oturumRolu: kim.oturumRolu, kiraciId: kim.kiraciId, aktorId: kim.benimId, metin: csvMetniDilden(gercekDil), dil: gercekDil, suzgec, secili })
}
