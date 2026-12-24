'use client'

import { useSyncExternalStore } from 'react'

import { DurumMetniSaglayici } from '@/components/durum/durum-metni'
import { HataGovdesi } from '@/components/durum/hata-govdesi'
import { YEDEK_METIN } from '@/components/durum/yedek-metin'

/**
 * Kök düzenin kendisi çöktüğünde (şartname ALT-370 DR-14..17): kök düzen yerine geçer, bu yüzden kendi `html` ve `body`sini çizer.
 * Düzen (ve sözlük bağlamı) yok: metin `components/durum/yedek-metin.ts` tablosundan gelir; dil adresten okunur (ilk çizim `tr`,
 * bağlanınca adres `/en` ile başlıyorsa `en`; sunucu ve istemci ilk çizimde aynıdır). Destek adresi rota tablosundan gelir, tabloyu
 * istemciye yüklememek için burada yoktur: "Sorunu bildir" bu katmanda çizilmez, "Yeniden dene" ve hata kodu çizilir.
 * `globals.css` burada İÇE ALINMAZ: `'use client'` dosyası CSS içe alırsa INV-YENI-SITE-SOZLUK-3 kapanış taraması çözümsüz yol sayar
 * (CSS içe alan dosya istemci olmamalı; emsal `AcilisEkrani.tsx`) ve hata dosyası istemci olmak zorundadır. Kök düzen çöktüğünde token
 * CSS'i yoktur: sayfa sade tarayıcı stiliyle çizilir (kalan boşluk, rapora yazıldı).
 */
const abonelikYok = () => () => {}
function adresDili(): 'tr' | 'en' {
  const yol = window.location.pathname
  return yol === '/en' || yol.startsWith('/en/') ? 'en' : 'tr'
}

export default function KokHatasi({ error, reset, retry }: { error: Error & { digest?: string }; reset: () => void; retry?: () => void }) {
  // Dil adresten okunur (dış kaynak okuması: effect içinde setState değil; sunucu anlık görüntüsü her zaman 'tr').
  const dil = useSyncExternalStore(abonelikYok, adresDili, () => 'tr' as const)
  return (
    <html lang={dil}>
      <body>
        <DurumMetniSaglayici metin={YEDEK_METIN[dil]}>
          <HataGovdesi digest={error.digest} reset={reset} {...(retry === undefined ? {} : { retry })} />
        </DurumMetniSaglayici>
      </body>
    </html>
  )
}
