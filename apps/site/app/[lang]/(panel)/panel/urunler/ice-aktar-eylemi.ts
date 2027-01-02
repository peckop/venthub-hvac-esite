'use server'

import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { iceAktarBaglaminiOku, type IceAktarBaglamOkuma } from '@/lib/panel/urunler/ice-aktar/baglam'
import { yazimGirdisiniDogrula } from '@/lib/panel/urunler/ice-aktar/yaz-dogrulama'
import { BUTCE_MS, type YazimSonucu } from '@/lib/panel/urunler/ice-aktar/yaz-tipleri'
import { parcayiYaz, yalnizGecersizRapor } from '@/lib/panel/urunler/ice-aktar/yaz'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Ürünler içe aktarma yazma eylemi (URN-409, Dilim B). İNCE KABUK: karar `lib/panel/urunler/ice-aktar/yaz.ts`'tedir (DI'lı, çerezsiz testli). Dışa açık her işlev bir uç noktadır
 * ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()` (oturum + yönetici; yetkisizse 404);
 *  - KİRACI KİMLİĞİ İMZADA YOKTUR: yalnız oturum belirtecindeki `app_metadata.tenant_id`'den okunur (kural 12);
 *  - girdi `yazimGirdisiniDogrula` ile süzülür: parça YAPISI bozuksa tümden `girdi` hatası; yapı sağlamsa geçersiz satır (bilinmeyen alan, uzun hücre) yazılmaz ve yalnız kendi
 *    `dogrulama` hata kaydını alır, kalanı yazılır. Ürünün kaynağı sunucuda okunur, istemci beyanı kullanılmaz;
 *  - süre bütçesi `BUTCE_MS`: dolunca kalan satırlar denenmez ve `yazilmadi` raporlanır (platform zaman aşımı yarıda kesmeden önce eylem kendi durur);
 *  - dönüş SABİT şekil (`YazimSonucu`): ham hata metni, SQL ve kiracı kimliği istemciye gitmez.
 * Uzun aktarım istemcide `YAZIM_PARCA_UST` satırlık parçalara bölünür; her parça kendi raporunu döner (çift tıklama koruması ekranın işi, sunucu tarafı satır başına idempotent:
 * var olan kod ikinci kez eklenmez, güncelleme damgayla çakışmayı yakalar).
 * Dosya `'use server'` olduğundan yalnız async işlev dışa açılır (tipler `yaz-tipleri.ts`'te).
 */
export async function iceAktarYaz(girdi: unknown): Promise<YazimSonucu> {
  await panelKapisi()
  const baslangic = Date.now()
  const parca = yazimGirdisiniDogrula(girdi)
  if (parca === null) return { ok: false, hata: 'girdi' }
  // Geçerli satır yoksa yazılacak bir şey de yok: istemci kurulmaz, rapor yalnız geçersiz satırların sebebini taşır.
  if (parca.satirlar.length === 0) return { ok: true, rapor: yalnizGecersizRapor(parca.gecersiz) }
  // Denetim izi: değişiklik kaydının yorumuna yöntem (csv) ve bu çağrıya (parçaya) özgü oturum UUID'si yazılır (DB tetikleyicisi başlıkları zaten okur).
  const supabase = await supabaseSunucuIstemcisi({ 'x-degisiklik-yontemi': 'csv', 'x-degisiklik-oturumu': crypto.randomUUID() })
  const kiraciId = await kiraciKimligiOku(supabase)
  if (kiraciId === null) return { ok: false, hata: 'yetkisiz' }
  return { ok: true, rapor: await parcayiYaz(supabase, kiraciId, parca, { durdur: () => Date.now() > baslangic + BUTCE_MS }) }
}

/**
 * İçe aktar kutusunun bağlamı (URN-408): düğmeye basılınca okunur (her liste görüntülemesinde değil; önizleme damgası kutu açıldığı anın damgasıdır). Yazma eylemiyle AYNI güvence:
 * ilk ifade `panelKapisi()`, kiracı yalnız oturum belirtecinden, dönüş sabit şekil (`IceAktarBaglamOkuma`; ham hata ve kiracı kimliği istemciye gitmez). Hata FIRLATMAZ.
 */
export async function iceAktarBaglamiOku(): Promise<IceAktarBaglamOkuma> {
  await panelKapisi()
  try {
    const supabase = await supabaseSunucuIstemcisi()
    return await iceAktarBaglaminiOku(supabase, await kiraciKimligiOku(supabase))
  } catch {
    return { durum: 'olculemedi' }
  }
}
