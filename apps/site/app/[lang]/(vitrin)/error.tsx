'use client'

import { HataGovdesi } from '@/components/durum/hata-govdesi'

/**
 * Vitrin sayfalarının hata sınırı (şartname ALT-370 DR-1, DR-14..17): vitrin düzeninin İÇİNDE olduğu için SiteShell (üst çubuk, alt
 * bilgi) hata sayfasında da durur. Düzenin kendi hatası bir üst sınıra (`app/[lang]/error.tsx`) düşer. `reset` segmenti yeniden çizer.
 */
export default function VitrinHatasi({ error, reset, retry }: { error: Error & { digest?: string }; reset: () => void; retry?: () => void }) {
  return <HataGovdesi digest={error.digest} reset={reset} {...(retry === undefined ? {} : { retry })} />
}
