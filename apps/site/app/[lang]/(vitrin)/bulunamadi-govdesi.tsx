'use client'

import { useParams } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { MetinUst } from './[bolum]/_bilesen/metin-ust'
import { BOLUMLER } from '@/lib/rota/kural'

/**
 * 404 sayfasının gövdesi (kabul ölçümü 21 Aralık, EK-1d: bilinmeyen grup/tür adresi Next'in İngilizce varsayılan 404'ünü veriyordu:
 * başlık yok, çıkış yok, html lang boş). `not-found` dosyası parametre almaz; dil adresten (`useParams`) okunur, iki dilin kısa
 * metin tablosu sunucuda sözlükten seçilip geçirilir (tam sözlük istemciye gitmez). Çıkış: Ana sayfa ve Ürünler.
 */
export type BulunamadiMetin = Record<'tr' | 'en', Record<string, string>>

export function BulunamadiGovdesi({ metin }: { metin: BulunamadiMetin }) {
  const { lang } = useParams<{ lang?: string }>()
  const dil = lang === 'en' ? 'en' : 'tr'
  const m = metin[dil]
  return (
    <div data-sayfa="bulunamadi" lang={dil}>
      <MetinUst
        baslik={m['sy.yok'] ?? ''}
        alt={m['sy.yok-alt']}
        konum={[{ ad: m['tx.e_anasayfa'] ?? '', href: `/${dil}` }, { ad: m['ds.konum-404'] ?? '' }]}
        metin={m}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
          <Button tur="ana" href={`/${dil}`}>{m['tx.e_anaDon']}</Button>
          <Button tur="cerceveli" href={`/${dil}/${BOLUMLER.urunler[dil]}`}>{m['ds.urunlere-don']}</Button>
        </div>
      </MetinUst>
    </div>
  )
}
