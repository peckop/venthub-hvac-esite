'use client'

import { ProductQuickAdd } from '@/components/ds/erp/ProductQuickAdd'

import { KapaliKume } from './kapali-alan'
import type { UrunKartiMetni } from './kart-metin'

/**
 * Ürün ekleme kutusu (şablon `ProductQuickAdd` + "Ürün ekle" düğmesi: İlişkili ürün ekle, Bileşen ekle). Yazma yolu olmadığından kapalıdır (kapalı `fieldset`: kutu ve düğme yazılamaz, odaklanmaz);
 * görünüm şablondaki gibi: etiket üstte, kutu "Kod ya da ad yazın", sağında "Ürün ekle". Alana BASILINCA "Henüz açık değil" görünür. İstemci bileşenidir: düğme işlevi sunucudan geçemez.
 */
export function UrunAramaKutusu({ ad, metin }: { ad: string; metin: UrunKartiMetni }) {
  return (
    <div data-urun-ekle="" style={{ maxWidth: 'var(--ayar-kontrol-genis, 480px)' }}>
      <KapaliKume metin={metin}>
        <ProductQuickAdd etiket={ad} yerTutucu={metin['pk.il-ipucu'] ?? ''} pencere={{ ad: metin['tk.sa-urun'] ?? '', onClick: () => undefined }} />
      </KapaliKume>
    </div>
  )
}
