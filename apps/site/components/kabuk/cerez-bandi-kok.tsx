import { CerezBandi, type CerezBandiProps } from './cerez-bandi'
import { CEREZ_ON_GIZLE_BETIGI, CEREZ_ON_GIZLE_STILI } from './cerez-kayit'

/**
 * Çerez bandının SUNUCU sarmalayıcısı (ALT-375). Bant statik sayfanın HTML'inde gelir (sunucuda çerez/depo okunmaz, tazeleme ve
 * önbellek davranışı değişmez); şeridi daha önce görüp kapatmış ziyaretçide (`vh-cerez-serit` bayrağı, ALT-488) şerit ilk boyamadan önce,
 * şeridin hemen önündeki küçük betik ve stille gizlenir (yanıp sönme yok). JavaScript kapalıyken şerit görünür kalır.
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
