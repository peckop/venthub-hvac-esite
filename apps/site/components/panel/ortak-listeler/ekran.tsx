import type { ReactNode } from 'react'

import type { Bolum } from '@/lib/panel/ortak-listeler/bolum'
import type { KartModeli } from '@/lib/panel/ortak-listeler/kartlar'
import type { OrtakMetni } from '@/lib/panel/ortak-listeler/metin'
import type { YedekGorunumu } from '@/lib/panel/ortak-listeler/yedek'

import { BolumeIn } from './bolume-in'
import { OrtakKart } from './kart'
import { YedekKarti } from './yedek-karti'

/**
 * Ortak listeler ekranı (URN-413 B; şartname OL-5..OL-8, OL-22): kural paragrafı (tam genişlik), beş kart ve ayar yedeği kartı. Izgara prototipteki gibi
 * `repeat(auto-fit, minmax(min(100%, 520px), 1fr))`, aralık `var(--bosluk-16)`; telefonda tek sütuna kendiliğinden iner (ayrı medya sorgusu ve prop yok).
 * Sunucu bileşeni: tek istemci parçaları yedek kartı (dar ekran bilgisi) ve bölüme inme (kaydırma)dır. Yazma yolu yoktur.
 */
export const IZGARA_SUTUNLARI = 'repeat(auto-fit, minmax(min(100%, 520px), 1fr))'

/**
 * Ayar kalıbı kabı (prototip `PanelShell kalip="ayar"`, ayar menüsü yokken dal: `data-kalip="ayar"`, dikey flex, aralık `--bosluk-24`, en çok `--ayar-sayfa`).
 * `--ayar-sayfa` 880 px'tir ve yalnız `[data-olcu="panel"]` kapsamında tanımlıdır (`tokens/panel.css`); telefonda (`data-olcu="mobil"`) tanımsızdır, kap tam genişlik olur.
 * Kap olmadan ızgara pencere genişliğine yayılıp iki sütuna bölünüyordu (1366 ve 1604 px'te prototip 880 px tek sütun).
 */
export const AYAR_KALIBI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', maxWidth: 'var(--ayar-sayfa)' } as const

export function OrtakEkran({ kartlar, metin, yedekMetni, yedek, bolum }: { kartlar: readonly KartModeli[]; metin: OrtakMetni; yedekMetni: OrtakMetni; yedek: YedekGorunumu; bolum: Bolum | null }): ReactNode {
  return (
    <div data-kalip="ayar" style={AYAR_KALIBI}>
      <div data-vh-ortak-liste="" style={{ display: 'grid', gridTemplateColumns: IZGARA_SUTUNLARI, gap: 'var(--bosluk-16)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}>
        <p data-ol-kural="" style={{ gridColumn: '1 / -1', margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>
          {metin['ol.kural']}
        </p>
        {kartlar.map((k) => (
          <OrtakKart key={k.tur} kart={k} metin={metin} />
        ))}
        {yedek.cizilir ? <YedekKarti metin={yedekMetni} yetkiMetni={yedek.yetkiMetni} /> : null}
        <BolumeIn bolum={bolum} />
      </div>
    </div>
  )
}
