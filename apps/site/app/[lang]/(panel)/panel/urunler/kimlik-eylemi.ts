'use server'

import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { adresiOku } from '@/lib/panel/liste/adres'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { urunSorgusu } from '@/lib/panel/urunler/esleme'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { urunKimlikleriOku } from '@/lib/panel/urunler/okuma'
import { seriSorgusu } from '@/lib/panel/urunler/seri-esleme'
import { seriKimlikleriOku } from '@/lib/panel/urunler/seri-okuma'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Ürünler ve Seriler "Süzgece uyan N satırın hepsini seç" kimlik eylemleri (URN-435). İNCE KABUK: karar `lib/panel/urunler/okuma.ts` ve `seri-okuma.ts`'tedir (DI'lı, testli).
 * Dışa açık her işlev bir uç noktadır ve HERHANGİ BİR İSTEMCİ ÇAĞIRABİLİR; bu yüzden:
 *  - ilk ifade `await panelKapisi()`;
 *  - KİRACI KİMLİĞİ İMZADA YOKTUR: liste okumasıyla AYNI yoldan (`kiraciKimligiOku`: doğrulanmış belirteç `app_metadata.tenant_id`) çözülür (kural 12);
 *  - `sorgu` istemciden gelen HAM metindir: sayfadaki gibi `adresiOku` + `urunSorgusu`/`seriSorgusu` beyaz listesinden geçer, bilinmeyen parametre sonucu etkilemez;
 *  - dönüş SABİT şekil (`KimlikSonucu`): yalnız kimlik, ham hata ve kiracı kimliği istemciye gitmez; fırlatma yoktur.
 * Dosya `'use server'` olduğundan yalnız async işlev dışa açılır.
 */

/** Ürünler (model) listesinin süzgecine uyan bütün model kimlikleri. */
export async function urunKimlikleriniOku(sorgu: string): Promise<KimlikSonucu> {
  await panelKapisi()
  try {
    const supabase = await supabaseSunucuIstemcisi()
    const kiraci = await kiraciKimligiOku(supabase)
    return await urunKimlikleriOku(supabase, kiraci, urunSorgusu(adresiOku(typeof sorgu === 'string' ? sorgu : '')))
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}

/** Seri seviyesi listesinin süzgecine uyan bütün seri kimlikleri; sıra için dil doğrulanır. */
export async function seriKimlikleriniOku(sorgu: string, dil: string): Promise<KimlikSonucu> {
  await panelKapisi()
  try {
    const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
    const supabase = await supabaseSunucuIstemcisi()
    const kiraci = await kiraciKimligiOku(supabase)
    return await seriKimlikleriOku(supabase, kiraci, seriSorgusu(adresiOku(typeof sorgu === 'string' ? sorgu : ''), gercekDil === 'en' ? 'en' : 'tr'))
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}
