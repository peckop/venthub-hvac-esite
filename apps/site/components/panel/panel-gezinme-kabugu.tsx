'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { type ReactNode, Suspense } from 'react'
import type { KabukMetni } from '@/components/kabuk/metin'
import type { PanelModul } from '@/components/kabuk/panel-modul'
import { PanelShell } from '@/components/kabuk/panel-shell'
import { seciliKimlik } from '@/lib/panel/secili'

/**
 * Panel düzeninin kabuğu: `PanelShell` modül yuvasına, bulunulan adresin menü kimliğini (`secili`) ekler. Rota düzeni
 * (sunucu) adresi bilmez; modül listesi sunucuda hesaplanıp verilir, seçili satır burada `usePathname` ve `useSearchParams`tan çıkar.
 * Böylece menüde bulunulan sayfa işaretli, bulunulan modül açık olur (TSR-257). Aynı yolu paylaşan satırlar (Ürünler, Seriler, Sitede ürünler)
 * sorguya bakılarak ayrılır (TSR-264). `useSearchParams` kullanan uç bileşen Suspense ile sarılır (kural 5); bekleme sırasında kabuk sorgusuz
 * (yola göre) seçimle çizilir. Çocuklar sunucu bileşenleridir, olduğu gibi geçer.
 */
interface KabukProps {
  modul: PanelModul
  metin: KabukMetni
  children: ReactNode
}

function Cerceve({ modul, metin, children, adres, sorgu }: KabukProps & { adres: string | null; sorgu: string }) {
  return (
    <PanelShell metin={metin} modul={{ ...modul, secili: seciliKimlik(adres, modul.moduller, sorgu) }}>
      {children}
    </PanelShell>
  )
}

function SorgulukKabuk(props: KabukProps) {
  const adres = usePathname()
  const sorgu = useSearchParams()
  return <Cerceve {...props} adres={adres} sorgu={sorgu?.toString() ?? ''} />
}

function SorgusuzKabuk(props: KabukProps) {
  return <Cerceve {...props} adres={usePathname()} sorgu="" />
}

export function PanelGezinmeKabugu(props: KabukProps) {
  return (
    <Suspense fallback={<SorgusuzKabuk {...props} />}>
      <SorgulukKabuk {...props} />
    </Suspense>
  )
}
