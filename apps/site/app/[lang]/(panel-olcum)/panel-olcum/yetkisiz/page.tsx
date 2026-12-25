import { notFound } from 'next/navigation'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'

/**
 * Panel ölçüm yolu › Yetkisiz hâl metni örneği (TSR-257 ek): gerçek panelde bu metin, kapıdan geçip veriyi okuma yetkisi olmayan kullanıcıya
 * listede gösterilir (`talep.yetkisiz`, Müşteri talepleri). Ölçümde yetkisizlik oturumsuz görülemediği için metin tek başına, sözlükten çizilir.
 * Veri yok, ağ yok. Kapı ilk iş.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumYetkisiz({ params }: { params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const metin: Readonly<Record<string, string>> = sozluk(lang)
  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', padding: 'var(--bosluk-16)' }}>
      <p role="alert">{metin['talep.yetkisiz'] ?? 'talep.yetkisiz'}</p>
    </main>
  )
}
