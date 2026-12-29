import { CerezBandi, type CerezBandiProps } from './cerez-bandi'
import { CEREZ_ON_GIZLE_BETIGI, CEREZ_ON_GIZLE_STILI } from './cerez-kayit'

/**
 * Çerez bandının SUNUCU sarmalayıcısı (ALT-375). Bant statik sayfanın HTML'inde gelir (sunucuda çerez/depo okunmaz, tazeleme ve
 * önbellek davranışı değişmez); tercihini daha önce yapmış ziyaretçide bant ilk boyamadan önce, bandın hemen önündeki küçük
 * betik ve stille gizlenir (yanıp sönme yok). JavaScript kapalıyken bant görünür kalır.
 *
 * Betik sarmalayıcı öğeye öznitelik yazar; bu yüzden yalnız bu öğede `suppressHydrationWarning` vardır (sunucu HTML'i betikten
 * sonra "fazla öznitelik" taşır, React'in beklediği ağaçta değil). `display: contents` sarmalayıcıyı yerleşimden çıkarır.
 */
export function CerezBandiKok(props: CerezBandiProps) {
  return (
    <div data-cerez-kok="" suppressHydrationWarning style={{ display: 'contents' }}>
      <style dangerouslySetInnerHTML={{ __html: CEREZ_ON_GIZLE_STILI }} />
      <script dangerouslySetInnerHTML={{ __html: CEREZ_ON_GIZLE_BETIGI }} />
      <CerezBandi {...props} />
    </div>
  )
}
