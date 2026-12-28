import React from 'react'
import { adBagla } from './olcu'

/**
 * AdMetni: ürün, model, seri ve aile adı için tek çizim parçası (URN-422). Metni dengeler (`text-wrap: balance`) ve model
 * kodu sonunu bağlar (`adBagla`): son satırda "LL", "ES", "MD", "HCS", "IoT" tek başına kalmaz. Kart adı, model listesi,
 * "Son baktıklarınız", seri ve aile kartları, karşılaştırma başlığı bunu kullanır; her yerde ayrı kural yazılmaz.
 * Sunucu ve istemci bileşeninde çalışır (durum ve efekt yok).
 */
export interface AdMetniProps extends Omit<React.HTMLAttributes<HTMLElement>, 'children'> {
  ad: string | null | undefined
  /** Sarmal etiket (varsayılan span). */
  as?: 'span' | 'b' | 'div' | 'strong' | 'h3' | 'h4'
}
export function AdMetni({ ad, as: Etiket = 'span', style, ...rest }: AdMetniProps) {
  if (!ad) return null
  return (
    <Etiket {...rest} style={{ textWrap: 'balance', ...style }}>
      {adBagla(ad)}
    </Etiket>
  )
}
