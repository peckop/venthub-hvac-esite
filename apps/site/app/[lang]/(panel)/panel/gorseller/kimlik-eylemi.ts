'use server'

import { dilMi, VARSAYILAN_DIL } from '@/lib/dil'
import { adresiOku } from '@/lib/panel/liste/adres'
import { COK_ISTEK, pahaliEylemSiniri } from '@/lib/panel/liste/pahali-eylem-siniri'
import { seciliDisaAktar, type SeciliDisaAktarSonucu } from '@/lib/panel/liste/secili-disa-aktar'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { gorselKimlikleriOku, seciliGorselleriOku } from '@/lib/panel/gorseller/okuma'
import type { GorselSatiri } from '@/lib/panel/gorseller/tipler'
import { cagiranBilgisi } from '@/lib/panel/teklifler/kimlik'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Görseller "Süzgece uyan N satırın hepsini seç" kimlik eylemi (URN-435). İNCE KABUK: karar `lib/panel/gorseller/okuma.ts` (`gorselKimlikleriOku`) ve `sorgu.ts` (`gorselSuz`) içindedir.
 *  - ilk ifade `await panelKapisi()`; kiracı İMZADA YOKTUR, liste okumasıyla AYNI yoldan (`kiraciKimligiOku`, doğrulanmış belirteç) çözülür (kural 12);
 *  - `sorgu` istemciden gelen HAM metindir: `adresiOku` ile çözülür, süzgeç değerleri `gorselSuz` beyaz listesinden geçer;
 *  - dönüş SABİT şekil (`KimlikSonucu`); fırlatma yoktur, ham hata ve kiracı kimliği istemciye gitmez. Yalnız async işlev dışa açılır.
 *  - PAHALI EYLEM SINIRI (URN-437): kimlik (`cagiranBilgisi`, belirteç) sonrası, ilk okumadan ÖNCE kullanıcı anahtarlı sınır ve tek eşzamanlı eylem kilidi; ret = `cok-istek` (okuma ve iz yok).
 */
export async function gorselKimlikleriniOku(sorgu: string): Promise<KimlikSonucu> {
  await panelKapisi()
  try {
    const supabase = await supabaseSunucuIstemcisi()
    const kim = await cagiranBilgisi(supabase)
    const sonuc = await pahaliEylemSiniri.calistir({ kiraciId: kim.kiraciId, aktorId: kim.benimId }, 'kimlik', async () => {
      const kiraci = await kiraciKimligiOku(supabase)
      return gorselKimlikleriOku(supabase, kiraci, adresiOku(typeof sorgu === 'string' ? sorgu : ''))
    })
    return sonuc.durum === 'tamam' ? sonuc.deger : COK_ISTEK
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}

/**
 * SEÇİLİ görsellerin dışa aktarması (URN-435; ALT-476 iz yazan yuva kalıbı). Kapı ilk ifade; rol, kiracı ve kendi kimliğimiz YALNIZ doğrulanmış belirteçten gelir;
 * seçili kimlikler HAM değerdir ve biçim ve üst sınıra karşı doğrulanır (ret = ne okuma ne iz). İz yazılamazsa kayıt (dosya) yoktur. Dönüş SABİT şekil; fırlatma yoktur.
 */
export async function gorselSecilileriDisaAktar(kimlikler: unknown, dil: string): Promise<SeciliDisaAktarSonucu<GorselSatiri>> {
  await panelKapisi()
  try {
    const gercekDil = dilMi(dil) ? dil : VARSAYILAN_DIL
    const supabase = await supabaseSunucuIstemcisi()
    const kim = await cagiranBilgisi(supabase)
    const sonuc = await pahaliEylemSiniri.calistir({ kiraciId: kim.kiraciId, aktorId: kim.benimId }, 'disa-aktar', () =>
      seciliDisaAktar(supabase, {
        oturumRolu: kim.oturumRolu,
        kiraciId: kim.kiraciId,
        aktorId: kim.benimId,
        secili: kimlikler,
        tablo: 'katalog_model_gorsel',
        liste: 'Gorseller',
        oku: (s, kiraci, ids) => seciliGorselleriOku(s, kiraci, ids, gercekDil),
      }),
    )
    return sonuc.durum === 'tamam' ? sonuc.deger : COK_ISTEK
  } catch {
    return { ok: false, hata: 'okunamadi' }
  }
}
