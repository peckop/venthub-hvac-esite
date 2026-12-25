import { Button } from '@/components/ds/button/Button'
import { TextField } from '@/components/ds/form/TextField'
import type { BirimMetni } from '@/lib/panel/olcu-birimleri/metin'

/**
 * Panel › Ölçü birimleri "yeni kod + görünen ad ekle" alanı (URN-389; prototip Ortak listeler: kod alanı, ad alanı, Ekle). Birim yazan arka uç henüz açık olmadığı için
 * iki alan ve düğme DEVRE DIŞIDIR ("Henüz açık değil" ipucu); hiçbir değer yazılmaz ve hiçbir çağrı yapılmaz. Sunucu bileşeni: etkileşim yok.
 */
export function YeniBirim({ metin }: { metin: BirimMetni }) {
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  return (
    <section aria-label={M('st.bi-yeni')} data-birim-yeni="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-8)' }}>
      <span style={{ flex: '1 1 var(--alan-sayi)', minWidth: 0 }}>
        <TextField etiket={M('st.bi-yeni')} deger="" yerTutucu={M('st.bi-yeni-yer')} aciklama={HAD} disabled />
      </span>
      <span style={{ flex: '1 1 var(--alan-sayi)', minWidth: 0 }}>
        <TextField etiket={M('ol.yeni-ad')} deger="" yerTutucu={M('ol.yer-ad-birim')} disabled />
      </span>
      <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
        {M('st.bi-ekle')}
      </Button>
    </section>
  )
}
