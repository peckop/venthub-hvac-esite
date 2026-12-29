import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import '../../(vitrin)/hesap/hesap.css'

/**
 * Hesabım ÖLÇÜM yolu düzeni (STS-58): Hesabım ekranlarını (garanti sekmesi, siparişler, iade ve servis) oturumsuz, yerelde ve ÖRNEK veriyle ölçsün.
 * Üretim hesap sayfasına (`(vitrin)/hesap/page.tsx`), oturum ve yetki kapısına DOKUNMAZ ve onları içe almaz (`rota.test.tsx` kaynakta kilitler). Panel ölçüm yolunun
 * AYNI üç kilitli kapısı (`lib/panel-olcum/ortam.ts`, `panelOlcumKapisi`) ilk işte koşar; kapalıysa 404. `process.env.NODE_ENV === 'production'` koşulu satır
 * içindedir ki derleyici üretimde kapıdan sonrasını ölü dal sayıp atabilsin; kapı dinamik içe alınır. Veri okuması, ağ ve yazma yok.
 */
export const dynamic = 'force-dynamic'

export default async function HesapOlcumDuzeni({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  return (
    <main id="icerik" style={{ width: '100%', maxWidth: 'var(--icerik-max)', margin: '0 auto', padding: 'var(--space-page)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 'var(--space-block)' }}>
      {children}
    </main>
  )
}
