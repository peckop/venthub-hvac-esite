import { cache } from 'react'
import { DILLER } from '@/lib/dil'
import { teklifModundakiSkular } from '@/lib/services/katalog'
import { katalogOnbellegi } from '@/lib/services/katalog/onbellek'
import { supabaseOkumaIstemcisi } from '@/lib/supabase/okuma'
import { etiket } from '@/lib/tazeleme/etiket'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'

/**
 * Sepetin satış kipinde teklif listesine ayırdığı kalemler (STS-103; şartname SE-17/18). Kaynak `katalog_model.teklif_modu` (Katalog yazar); değer burada
 * sabit yazılmaz. Okuma dil bağımsızdır ve `liste(urun)` etiketini taşır: `katalog_model` olayının `teklif_modu` değişimi o etiketi çeker (`lib/tazeleme/esleme.ts`),
 * yani bayrak değişince sepet sayfası bir sonraki istekte tazelenir. Cetvel: rendering-cache-standard.md §1.
 *
 * HATA: okuma fırlatırsa `null` döner ve önbelleğe YAZILMAZ (`katalogOnbellegi`). `null` "bilinmiyor" demektir; çağıran satışı AÇMAZ (sayfa teklif kipinde çizilir),
 * yani geçici bir hata kalemleri yanlışlıkla sepete düşürmez. Boş dizi hata değildir: hiçbir model teklif bayraklı değildir.
 */
export const teklifSkulariYukle = cache(async (): Promise<readonly string[] | null> => {
  try {
    return await katalogOnbellegi({
      ad: 'teklif-skulari',
      kiraciId: VITRIN_KIRACI_ID,
      diller: DILLER,
      girdiler: [],
      etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'urun')],
      oku: () => teklifModundakiSkular(supabaseOkumaIstemcisi()),
    })
  } catch {
    return null
  }
})
