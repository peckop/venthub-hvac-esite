import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { DepoKapsamiSaglayici } from '@/components/ds/listing/DepoKapsamiSaglayici'
import { PanelGezinmeKabugu } from '@/components/panel/panel-gezinme-kabugu'
import { kabukMetniDilden, modulMetniDilden } from '@/components/kabuk/dilden-metin'
import { panelSimgeleri } from '@/components/kabuk/panel-simge'
import { dilMi, dilParams } from '@/lib/dil'
import { panelKullanicisi } from '@/lib/panel/kullanici'
import { panelDepoKapsami } from '@/lib/panel/liste/depo-kapsami-sunucu'
import { panelModulleri } from '@/lib/panel/menu'
import { panelYardimiGetir } from '@/lib/panel/yardim/eylem'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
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
  // Avatar ve hesap menüsü (Firma bilgileri, Siteyi gör, Çıkış) kullanıcı harfi verilince çizilir; oturum çözülemezse çizilmez.
  const supabase = await supabaseSunucuIstemcisi()
  const kullanici = await panelKullanicisi(supabase)
  // Liste tercihleri tarayıcı deposu kapsamı (ALT-478): doğrulanmış oturumdaki kullanıcı + kiracı kimliği; eksikse null (kayıt kimliği listesi yazılmaz).
  const depoKapsami = await panelDepoKapsami(supabase)
  return (
    <PanelGezinmeKabugu
      metin={kabukMetniDilden(lang)}
      modul={{
        moduller: panelModulleri(lang),
        metin: modulMetniDilden(lang),
        kullaniciHarf: kullanici?.harf,
        kullaniciAd: kullanici?.ad,
        siteHref: `/${lang}`,
        simgeler: panelSimgeleri(),
        // Sunucu eylemi: yardım sözlüğü yalnız sunucuda okunur; istemci kabuk onu içe almaz, prop olarak alır (TSR-279).
        yardimGetir: panelYardimiGetir,
      }}
    >
      <DepoKapsamiSaglayici kapsam={depoKapsami}>{children}</DepoKapsamiSaglayici>
    </PanelGezinmeKabugu>
  )
}
