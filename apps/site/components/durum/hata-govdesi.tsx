'use client'

import { useContext } from 'react'

import { Button } from '@/components/ds/button/Button'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'

import { useDurumMetni } from './durum-metni'
import { HATA_KODU_YER_TUTUCU } from './yedek-metin'

/**
 * Hata sayfasının gövdesi (şartname ALT-370 DR-14..DR-17; prototip Durum.dc.html `hata` hâli): konum satırı, VerdictBox `yetmez`
 * (role=alert), "Yeniden dene" (Next `reset`), "Sorunu bildir" (destek sayfası), "Hata kodu" satırı. `h1` YOK (DR-18).
 *
 * Ekrana yalnız Next'in verdiği `digest` basılır (sunucuda üretilen kısa özet, sunucu günlüğündeki kaydın anahtarı); `error.message`
 * ve yığın ASLA basılmaz (üretimde Next zaten gizler, geliştirmede sızmasın diye de okunmaz). `digest` yoksa prototipin yer tutucusu
 * yazılır (GB-3: kodun kaynağı karar bekliyor). Hata Sentry'ye gönderilmez: yeni sitede Sentry kurulu değil.
 */
export function HataGovdesi({ digest, reset, retry }: { digest?: string; reset: () => void; retry?: () => void }) {
  const m = useDurumMetni()
  const mobil = useContext(OlcuBaglam)
  return (
    <main id="icerik" data-tur="hata" className="w-full px-bosluk-16 pb-block md:px-page" style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div data-sayfa="hata" lang={m.dil} className="mx-auto flex w-full max-w-icerik flex-col gap-bosluk-20">
        <SectionRail mobil={mobil} metin={m.serit} konum={[{ ad: m.anasayfa, href: m.anasayfaAdresi }, { ad: m.konumHata }]} bolumler={[]} />
        <section data-screen-label="durum-hata" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', maxWidth: 'var(--sayfa-dar)' }}>
          <VerdictBox hal="yetmez" etiket={m.hataBaslik} dil={m.dil === 'en' ? 'EN' : 'TR'}>
            {m.hataGovde}
          </VerdictBox>
          <div style={{ display: 'flex', gap: 'var(--bosluk-10)', flexWrap: 'wrap' }}>
            {/* Next 16: `retry` içeriği yeniden getirip çizer; `reset` yeniden getirmeden temizler ve sunucu bileşeni hatasında hata geri döner (Next belgesi error.md). `retry` varsa o kullanılır. */}
            <Button tur="cerceveli" onClick={() => (retry ?? reset)()}>
              {m.tekrar}
            </Button>
            {m.destekAdresi === null ? null : (
              <Button tur="cerceveli" href={m.destekAdresi}>
                {m.bildir}
              </Button>
            )}
          </div>
          <span data-hata-kodu="" style={{ fontSize: 'var(--size-overline)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-body))' }}>
            {m.hataKodu} {digest !== undefined && digest !== '' ? digest : HATA_KODU_YER_TUTUCU}
          </span>
        </section>
      </div>
    </main>
  )
}
