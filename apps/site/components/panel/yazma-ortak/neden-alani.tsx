'use client'

import { TextField } from '@/components/ds/form/TextField'
import { NEDEN_EN_FAZLA, nedenUzunluk } from '@/lib/panel/yazma-ortak/neden'

/**
 * İşlem nedeni alanı (kontrollü, çok satırlı). Metinler ekranın çözdüğü sözlükten gelir (anahtarlar `sy.` önekiyle site-ek'te; ekran öneki atıp verir):
 * `neden`, `neden-yardim`, `neden-sayac` (`{n}` yazılan, `{m}` üst sınır), `neden-zorunlu`, `neden-gecersiz`. Bu bileşende sabit metin yoktur.
 */
export interface NedenAlaniProps {
  deger: string
  degistir: (yeni: string) => void
  zorunlu: boolean
  hata: 'zorunlu' | 'gecersiz' | null
  metin: Record<string, string>
  id?: string
}

export function NedenAlani({ deger, degistir, zorunlu, hata, metin, id = 'yazma-neden' }: NedenAlaniProps) {
  const sayac = (metin['neden-sayac'] ?? '').replace('{n}', String(nedenUzunluk(deger))).replace('{m}', String(NEDEN_EN_FAZLA))
  const aciklama = [metin['neden-yardim'], sayac].filter((p) => p !== undefined && p !== '').join(' ')
  return (
    <TextField
      id={id}
      etiket={metin['neden']}
      cokSatir
      satir={3}
      zorunlu={zorunlu}
      deger={deger}
      onDeger={degistir}
      aciklama={aciklama === '' ? undefined : aciklama}
      hata={hata === null ? false : (metin[`neden-${hata}`] ?? true)}
    />
  )
}
