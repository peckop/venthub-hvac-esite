'use client'

import { HataGovdesi } from '@/components/durum/hata-govdesi'

/**
 * Dil düzeninin altındaki beklenmeyen hata sınırı (şartname ALT-370 DR-14..17): vitrin düzeninin (kabuk) kendisi ya da panel çöktüğünde
 * burası çizilir; kabuk yoktur. Vitrin sayfaları için kabuğu koruyan sınır `(vitrin)/error.tsx`tir. `reset` aynı segmenti yeniden çizer.
 * Metin kök düzenin sağladığı bağlamdan gelir (`DurumMetniSaglayici`); `error.message` ve yığın ekrana basılmaz, yalnız `digest`.
 */
export default function DilHatasi({ error, reset, retry }: { error: Error & { digest?: string }; reset: () => void; retry?: () => void }) {
  return <HataGovdesi digest={error.digest} reset={reset} {...(retry === undefined ? {} : { retry })} />
}
