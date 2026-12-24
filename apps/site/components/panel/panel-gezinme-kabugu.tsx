'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import type { KabukMetni } from '@/components/kabuk/metin'
import type { PanelModul } from '@/components/kabuk/panel-modul'
import { PanelShell } from '@/components/kabuk/panel-shell'
import { seciliKimlik } from '@/lib/panel/secili'

/**
 * Panel düzeninin kabuğu: `PanelShell` modül yuvasına, bulunulan adresin menü kimliğini (`secili`) ekler. Rota düzeni
 * (sunucu) adresi bilmez; modül listesi sunucuda hesaplanıp verilir, seçili satır burada `usePathname`dan çıkar. Böylece
 * menüde bulunulan sayfa işaretli, bulunulan modül açık olur (TSR-257). Çocuklar sunucu bileşenleridir, olduğu gibi geçer.
 */
export function PanelGezinmeKabugu({ modul, metin, children }: { modul: PanelModul; metin: KabukMetni; children: ReactNode }) {
  const adres = usePathname() ?? ''
  return (
    <PanelShell metin={metin} modul={{ ...modul, secili: seciliKimlik(adres, modul.moduller) }}>
      {children}
    </PanelShell>
  )
}
