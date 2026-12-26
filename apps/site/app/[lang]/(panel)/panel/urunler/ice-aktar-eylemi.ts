'use server'

import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { yazimGirdisiniDogrula } from '@/lib/panel/urunler/ice-aktar/yaz-dogrulama'
import type { YazimSonucu } from '@/lib/panel/urunler/ice-aktar/yaz-tipleri'
import { satirlariYaz } from '@/lib/panel/urunler/ice-aktar/yaz'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Ürünler içe aktarma yazma eylemi (URN-409, Dilim B). İNCE KABUK: karar `lib/panel/urunler/ice-aktar/yaz.ts`'tedir (DI'lı, çerezsiz testli). Dışa açık her işlev bir uç noktadır
 * ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (oturum + yönetici; yetkisizse 404);
 *  - KİRACI KİMLİĞİ İMZADA YOKTUR: yalnız oturum belirtecindeki `app_metadata.tenant_id`'den okunur (kural 12);
 *  - girdi `yazimGirdisiniDogrula` ile süzülür (parça sınırı, bilinmeyen alan reddi); ürünün kaynağı sunucuda okunur, istemci beyanı kullanılmaz;
 *  - dönüş SABİT şekil (`YazimSonucu`): ham hata metni, SQL ve kiracı kimliği istemciye gitmez.
 * Uzun aktarım istemcide `YAZIM_PARCA_UST` satırlık parçalara bölünür; her parça kendi raporunu döner (çift tıklama koruması ekranın işi, sunucu tarafı satır başına idempotent:
 * var olan kod ikinci kez eklenmez, güncelleme damgayla çakışmayı yakalar).
 * Dosya `'use server'` olduğundan yalnız async işlev dışa açılır (tipler `yaz-tipleri.ts`'te).
 */
export async function iceAktarYaz(girdi: unknown): Promise<YazimSonucu> {
  await panelKapisi()
  const satirlar = yazimGirdisiniDogrula(girdi)
  if (satirlar === null) return { ok: false, hata: 'girdi' }
  const supabase = await supabaseSunucuIstemcisi()
  const kiraciId = await kiraciKimligiOku(supabase)
  if (kiraciId === null) return { ok: false, hata: 'yetkisiz' }
  return { ok: true, rapor: await satirlariYaz(supabase, kiraciId, satirlar) }
}
