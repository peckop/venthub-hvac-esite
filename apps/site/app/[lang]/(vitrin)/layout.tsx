import type { ReactNode } from 'react'
import { CerezBandi, SiteShell } from '@/components/kabuk'
import { vitrinAyariParametreden } from '@/components/kabuk/dilden-metin'
import { dilMi, VARSAYILAN_DIL, dilParams } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota/cozucu'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
// Kıyas paneli (URN-447) her vitrin sayfasında kabuktan açılır; istemci dosyası CSS içe alamaz (INV-YENI-SITE-SOZLUK-3 çözücüsü), bu yüzden stil buradan gelir.
import './[bolum]/_bilesen/karsilastir.css'

/**
 * Vitrin rota grubu: SiteShell altında (plan §2.4). Kabuğun içi Dalga 0 parça F'dir; bu dosya yalnız bağlar.
 * Dil `params`'tan gelir ve doğrulanır (geçersizse 404); kabuğa tam sözlük değil yalnız kabuk ve bant anahtarları verilir.
 */
export default async function VitrinDuzeni({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ lang: string }>
}) {
  const { metin, bant, cerez } = await vitrinAyariParametreden(params)
  /* Dil yukarıda doğrulandı (geçersizse 404); buradaki daraltma yalnız tip içindir. */
  const { lang, mobil } = await dilParams(params)
  const dil = dilMi(lang) ? lang : VARSAYILAN_DIL
  return (
    <TeklifKabugu
      dil={dil}
      adresler={{
        karsilastir: rotaAdresi('sabit', 'karsilastir', dil) ?? `/${dil}`,
        teklifIste: rotaAdresi('sabit', 'teklif-iste', dil) ?? `/${dil}`,
      }}
    >
      <SiteShell metin={metin} bant={bant} ilkMobil={mobil} ekler={<CerezBandi {...cerez} />}>
        {children}
      </SiteShell>
    </TeklifKabugu>
  )
}
