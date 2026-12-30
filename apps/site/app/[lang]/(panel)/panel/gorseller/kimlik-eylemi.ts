'use server'

import { adresiOku } from '@/lib/panel/liste/adres'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { gorselKimlikleriOku } from '@/lib/panel/gorseller/okuma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Görseller "Süzgece uyan N satırın hepsini seç" kimlik eylemi (URN-435). İNCE KABUK: karar `lib/panel/gorseller/okuma.ts` (`gorselKimlikleriOku`) ve `sorgu.ts` (`gorselSuz`) içindedir.
 *  - ilk ifade `await panelKapisi()`; kiracı İMZADA YOKTUR, liste okumasıyla AYNI yoldan (`kiraciKimligiOku`, doğrulanmış belirteç) çözülür (kural 12);
 *  - `sorgu` istemciden gelen HAM metindir: `adresiOku` ile çözülür, süzgeç değerleri `gorselSuz` beyaz listesinden geçer;
 *  - dönüş SABİT şekil (`KimlikSonucu`); fırlatma yoktur, ham hata ve kiracı kimliği istemciye gitmez. Yalnız async işlev dışa açılır.
 */
export async function gorselKimlikleriniOku(sorgu: string): Promise<KimlikSonucu> {
  await panelKapisi()
  try {
    const supabase = await supabaseSunucuIstemcisi()
    const kiraci = await kiraciKimligiOku(supabase)
    return await gorselKimlikleriOku(supabase, kiraci, adresiOku(typeof sorgu === 'string' ? sorgu : ''))
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}
