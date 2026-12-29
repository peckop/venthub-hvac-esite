'use client'

import React from 'react'
import { LinkRow } from '@/components/ds/listing/LinkRow'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Card } from '@/components/ds/surface/Card'
import { useTeklifKalemleri } from '@/components/hesap/teklif-kalemleri'
import { modelAdiBul, useSonGezilenler, type BaglamDil, type KatalogModeli } from './destek-baglam'
import { destekBelgeKipi, type DestekBelgeKipiMetni, type DestekSeriKatalogu } from './destek-belge-kipi'
import type { DestekBaglami } from './destek-istek'

/**
 * Destek formunun belge kipi kartı (URN-352; prototip `Destek.dc.html:32` ve `:103`): konu "Belge talebi" ve adreste `?model=` varken serinin kataloğu
 * "{ad} · belgeler" başlığı altında bağlantı olur, sitede olmayan türler tek cümlede sayılır. Modelin serisi tarayıcıdaki "son baktıklarınız"
 * kaydından değil katalogdan çözülür (`useKatalogModeli`: ad ve seri kodu, İşlevsel izne bağlı değil; kayıt yalnız yedek); seri çözülemezse kart ÇİZİLMEZ (katalog var/yok bilinmeden iddia edilmez). Gönderim ucu yok, veri gitmez.
 */
export interface DestekBelgeKutusuVerisi {
  kataloglar: readonly DestekSeriKatalogu[]
  metin: DestekBelgeKipiMetni
}

export function DestekBelgeKutusu({ konu, baglam, dil, veri, katalog = null }: { konu: string; baglam: DestekBaglami; dil: BaglamDil; veri: DestekBelgeKutusuVerisi; katalog?: KatalogModeli | null }) {
  const sonGezilenler = useSonGezilenler()
  const kalemler = useTeklifKalemleri()
  const model = baglam.model
  const seriKodu = model === null ? null : (katalog?.seriKodu ?? sonGezilenler.find((u) => u.sku === model)?.seriSlug ?? null)
  const kip = destekBelgeKipi({
    konu,
    model,
    modelAd: model === null ? null : (katalog?.ad ?? modelAdiBul(model, dil, sonGezilenler, kalemler)),
    seriKodu,
    kataloglar: veri.kataloglar,
    metin: veri.metin,
  })
  if (kip === null) return null
  return (
    <div data-destek="belge-kipi">
      <Card dolgu="var(--bosluk-16)">
        <div className="flex flex-col gap-bosluk-10">
          <SectionHeading seviye={3} baslik={kip.baslik} alt={kip.alt} />
          {kip.satirlar.map((s) => (
            <LinkRow
              key={s.href}
              ad={s.ad}
              alt={s.alt}
              href={s.href}
              onClick={() => {
                window.open(s.href, '_blank', 'noopener,noreferrer')
              }}
              ok
              cizgi="alt"
            />
          ))}
          {kip.yok === null ? null : (
            <span data-destek="belge-yok" style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>
              {kip.yok}
            </span>
          )}
        </div>
      </Card>
    </div>
  )
}
