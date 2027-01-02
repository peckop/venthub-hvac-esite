import { act } from '@testing-library/react'
import React from 'react'
import type { FormAraci } from '@/lib/hesaplayici/araclar'
import { rotaAdresi } from '@/lib/rota'
import { HesaplaDurumSaglayici } from './hesapla-durum-kabi'
import { HesaplaGovdesi as GercekGovde, type HesaplaGovdesiProps } from './hesapla-govdesi'

/**
 * Test yardımcısı (TSR-331, HS3-9, HS3-10): üretimde araç sayfaları `hesapla/[arac]` yoludur ve araç değişince sayfa altağacı yeniden kurulur (segment anahtarı);
 * girilen değerler `hesapla/layout.tsx` içindeki durum kabında yaşar. Bu sarmalayıcı aynısını tek ağaçta kurar: `aracGec` ile araç değişir, gövde `key` ile
 * yeniden kurulur, `HesaplaDurumSaglayici` girdileri taşır. Sayfada araçlar arası geçiş şeridi yoktur (TSR-332); geçiş yalnız testte elle verilir.
 */
export type GovdeProps = Omit<HesaplaGovdesiProps, 'arac' | 'girisHref'> & { arac?: FormAraci }

let gec: ((arac: FormAraci) => void) | null = null

/** Çizili gövdenin aracını değiştirir (başka araç sayfasına gidilmiş gibi). */
export function aracGec(arac: FormAraci): void {
  if (gec === null) throw new Error('çizili Hesapla gövdesi yok')
  const f = gec
  act(() => f(arac))
}

export function HesaplaGovdesi(p: GovdeProps) {
  const { arac: baslangic = 'fan', ...geri } = p
  const [arac, setArac] = React.useState<FormAraci>(baslangic)
  React.useEffect(() => {
    gec = setArac
    return () => {
      gec = null
    }
  }, [])
  return (
    <HesaplaDurumSaglayici>
      <GercekGovde key={arac} {...geri} arac={arac} girisHref={rotaAdresi('sabit', 'hesapla', p.dil === 'EN' ? 'en' : 'tr') ?? '/'} />
    </HesaplaDurumSaglayici>
  )
}
