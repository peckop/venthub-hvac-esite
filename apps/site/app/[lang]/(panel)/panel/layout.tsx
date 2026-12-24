import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { PanelGezinmeKabugu } from '@/components/panel/panel-gezinme-kabugu'
import { kabukMetniDilden, modulMetniDilden } from '@/components/kabuk/dilden-metin'
import { dilMi, dilParams } from '@/lib/dil'
import { panelModulleri } from '@/lib/panel/menu'
import { panelKapisi } from '@/lib/yetki'

/**
 * Panel rota grubu (ERP): her istekte sunucuda oturum ve rol kapısından geçer (plan §2.10). Kapı geçmezse
 * `panelKapisi` 404 verir; kabuğa hiçbir şey ulaşmaz. Kapıdan sonra dil `params`'tan alınıp doğrulanır (geçersizse 404);
 * kabuğa tam sözlük değil yalnız kabuk ve modül menüsü anahtarları verilir. Modül menüsü (58 planlanan sayfa dahil) sunucuda
 * kurulur (`lib/panel/menu.ts`); komut paleti (`tekKutu`) Dalga 2'dir, `PanelModul` henüz taşımaz, yuva boş.
 */
export const dynamic = 'force-dynamic'

export default async function PanelDuzeni({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ lang: string }>
}) {
  await panelKapisi()
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  return (
    <PanelGezinmeKabugu
      metin={kabukMetniDilden(lang)}
      modul={{ moduller: panelModulleri(lang), metin: modulMetniDilden(lang) }}
    >
      {children}
    </PanelGezinmeKabugu>
  )
}
