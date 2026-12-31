import React from 'react'
import { ACIK_ARACLAR, type HesaplaAraci } from '@/lib/hesaplayici/araclar'
import { rotaAdresi } from '@/lib/rota'
import { HesaplaDurumSaglayici } from './hesapla-durum-kabi'
import { HesaplaGovdesi as GercekGovde, type HesaplaGovdesiProps } from './hesapla-govdesi'
import { gezintiKur } from './hesapla-link.fikstur'

/**
 * Test yardımcısı (TSR-331, HS3-9, HS3-10): üretimde araç sayfaları `hesapla/[arac]` yoludur ve araç değişince sayfa altağacı yeniden kurulur (segment anahtarı);
 * girilen değerler `hesapla/layout.tsx` içindeki durum kabında yaşar. Bu sarmalayıcı aynısını tek ağaçta kurar: araç sekmesi bağlantısına basınca
 * (`hesapla-link.fikstur.tsx`) araç değişir, gövde `key` ile yeniden kurulur, `HesaplaDurumSaglayici` girdileri taşır. Üretim koduna dokunmaz.
 */
export type GovdeProps = Omit<HesaplaGovdesiProps, 'arac' | 'sekmeler' | 'girisHref'> & { arac?: HesaplaAraci }

export function HesaplaGovdesi(p: GovdeProps) {
  const dil = p.dil === 'EN' ? 'en' : 'tr'
  const [arac, setArac] = React.useState<HesaplaAraci>(p.arac ?? 'fan')
  const adres = (a: HesaplaAraci): string => {
    const kayit = ACIK_ARACLAR.find((k) => k.kimlik === a)
    return (kayit && rotaAdresi('sabit', kayit.adresKimligi, dil)) ?? ''
  }
  React.useEffect(() => {
    gezintiKur((href) => {
      const k = ACIK_ARACLAR.find((a) => rotaAdresi('sabit', a.adresKimligi, dil) === href)
      if (k) setArac(k.kimlik)
    })
    return () => gezintiKur(null)
  }, [dil])
  const sekmeler: Record<HesaplaAraci, string> = { fan: adres('fan'), perde: adres('perde'), jet: adres('jet') }
  const { arac: baslangic, ...geri } = p
  void baslangic
  return (
    <HesaplaDurumSaglayici>
      <GercekGovde key={arac} {...geri} arac={arac} sekmeler={sekmeler} girisHref={rotaAdresi('sabit', 'hesapla', dil) ?? '/'} />
    </HesaplaDurumSaglayici>
  )
}
