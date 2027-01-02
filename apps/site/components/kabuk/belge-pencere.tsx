'use client'

import { useEffect, useState } from 'react'
import { guvenliAdres } from '../ds/listing/guvenliAdres'
import { Panel } from '../ds/surface/Panel'

/** Belge penceresinin açılış olayı (prototip `vh-belge-ac`): İndirme Merkezi'ndeki "İncele" kartı `{ href, ad }` ayrıntısıyla yollar. */
export const BELGE_AC_OLAYI = 'vh-belge-ac'

export interface BelgeAcAyrintisi {
  href: string
  ad: string
}

/** Yalnız http, https ya da kök-göreli adres açılır; `javascript:`, `data:`, `mailto:`, `//host` ve boş değer pencere açmaz. */
function belgeAdresiGecerli(href: unknown): href is string {
  return typeof href === 'string' && guvenliAdres(href) !== undefined && /^(https?:\/\/|\/(?![\\/]))/i.test(href)
}

/**
 * Belge penceresi ("İncele", BL-27, BL-34..36). Prototip: DS `SiteShell` belge paneli (`ds/shell/SiteShell.tsx` 252-257, 396):
 * `vh-belge-ac` olayıyla açılır, `Panel` altta (prototipte `mobil` sabit doğru, masaüstünde de), başlık belge adı, 62vh yüksekliğinde
 * çerçevesiz `iframe`, tek eylem "İndir" (aynı sekmede açılır). Kapatma ✕, Esc ve perdeye basma (Panel); kapanınca odak karta döner.
 * Geçersiz ya da boş ayrıntılı olay yok sayılır. PDF yüklenemezse prototipte olduğu gibi çerçeve boş kalır (BL-37, hata metni yeni karar).
 * `metin`: `bant.metin` (kabuk sözlüğü; `ds.belge-indir`, `t.kapat`).
 */
export function BelgePenceresi({ metin }: { metin: Record<string, string> }) {
  const [belge, setBelge] = useState<BelgeAcAyrintisi | null>(null)
  useEffect(() => {
    const ac = (e: Event) => {
      const ayrinti = (e as CustomEvent<Partial<BelgeAcAyrintisi> | null>).detail
      if (!ayrinti || !belgeAdresiGecerli(ayrinti.href)) return
      setBelge({ href: ayrinti.href, ad: typeof ayrinti.ad === 'string' ? ayrinti.ad : '' })
    }
    window.addEventListener(BELGE_AC_OLAYI, ac)
    return () => window.removeEventListener(BELGE_AC_OLAYI, ac)
  }, [])
  if (belge === null) return null
  return (
    <Panel
      acik
      mobil
      sorma
      onKapat={() => setBelge(null)}
      metin={metin}
      baslik={belge.ad}
      eylemler={{ ana: { ad: metin['ds.belge-indir'] ?? '', href: belge.href, tur: 'cerceveli' } }}
    >
      <iframe
        title={belge.ad}
        src={belge.href}
        style={{ width: '100%', height: '62vh', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))' }}
      />
    </Panel>
  )
}
