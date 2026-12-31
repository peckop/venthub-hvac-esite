'use server'

import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { adresiOku } from '@/lib/panel/liste/adres'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { iliskiKimlikleriOku } from '@/lib/panel/urun-iliskileri/okuma'
import { TUR_AD_ANAHTARI } from '@/lib/panel/urun-iliskileri/metin'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { iliskiMetniDilden } from './metin-dilden'

/**
 * Ürün ilişkileri "Süzgece uyan N satırın hepsini seç" kimlik eylemi (URN-435). İNCE KABUK: karar `lib/panel/urun-iliskileri/okuma.ts` (`iliskiKimlikleriOku`) ve `sorgu.ts`'tedir.
 *  - ilk ifade `await panelKapisi()`; kiracı İMZADA YOKTUR, liste okumasıyla AYNI yoldan (`kiraciKimligiOku`, doğrulanmış belirteç) çözülür (kural 12);
 *  - `sorgu` istemciden gelen HAM metindir: `adresiOku` ile çözülür, süzgeç değerleri `iliskiSuz` beyaz listesinden geçer; `dil` doğrulanır (arama metni tür adını dile göre içerir);
 *  - dönüş SABİT şekil (`KimlikSonucu`); fırlatma yoktur, ham hata ve kiracı kimliği istemciye gitmez. Yalnız async işlev dışa açılır.
 */
export async function iliskiKimlikleriniOku(sorgu: string, dil: string): Promise<KimlikSonucu> {
  await panelKapisi()
  try {
    const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
    const metin = iliskiMetniDilden(gercekDil)
    const supabase = await supabaseSunucuIstemcisi()
    const kiraci = await kiraciKimligiOku(supabase)
    return await iliskiKimlikleriOku(supabase, kiraci, adresiOku(typeof sorgu === 'string' ? sorgu : ''), (t) => metin[TUR_AD_ANAHTARI[t]] ?? '')
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}
