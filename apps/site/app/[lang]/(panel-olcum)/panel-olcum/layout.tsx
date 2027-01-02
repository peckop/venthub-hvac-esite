import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { PanelGezinmeKabugu } from '@/components/panel/panel-gezinme-kabugu'
import { kabukMetniDilden, modulMetniDilden } from '@/components/kabuk/dilden-metin'
import { panelSimgeleri } from '@/components/kabuk/panel-simge'
import { dilMi, dilParams } from '@/lib/dil'
import { PANEL_OLCUM_KOKU } from '@/lib/panel/adres'
import { panelModulleri } from '@/lib/panel/menu'

/**
 * Panel ÖLÇÜM yolu düzeni (TSR-257 ek): Tasarım kabuğu, modül menüsünü, kırıntıyı ve plan iskeletini oturumsuz, yerelde ve örnek veriyle ölçsün.
 * Üretim yetki kapısından (`lib/yetki`, `panelKapisi`) BAĞIMSIZDIR: onu içe almaz ve çağırmaz (`rota.test.ts` kaynakta kilitler). Yerine üç kilitli
 * ölçüm kapısı (`lib/panel-olcum/ortam.ts`) ilk işte koşar; kapalıysa 404. `process.env.NODE_ENV === 'production'` koşulu satır içindedir ki
 * derleyici üretimde kapıdan sonrasını ölü dal sayıp atabilsin; kapı dinamik içe alınır. Menü bağlantıları `/panel-olcum` altına gider.
 */
export const dynamic = 'force-dynamic'

export default async function PanelOlcumDuzeni({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { panelOlcumKapisi } = await import('@/lib/panel-olcum/ortam')
  await panelOlcumKapisi()
  // Yardım eylemi de kapıdan sonra dinamik içe alınır (üretim paketine koşulla girer).
  const { panelOlcumYardimiGetir } = await import('@/lib/panel-olcum/yardim-eylem')
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  return (
    <PanelGezinmeKabugu
      metin={kabukMetniDilden(lang)}
      modul={{
        moduller: panelModulleri(lang, PANEL_OLCUM_KOKU),
        metin: modulMetniDilden(lang),
        simgeler: panelSimgeleri(),
        // Sunucu eylemi (kabuk içe almaz, prop alır; sözlük istemci kapanışına girmez): oturumsuz, ölçüm kilitleri arkasında.
        yardimGetir: panelOlcumYardimiGetir,
        // Ölçüm yolunda oturum yok: avatar ve hesap menüsü örnek kimlikle çizilir (sahte kişisel veri yok).
        kullaniciHarf: 'ÖK',
        kullaniciAd: 'ornek.kullanici@venthub.test',
        siteHref: `/${lang}`,
      }}
    >
      {children}
    </PanelGezinmeKabugu>
  )
}
