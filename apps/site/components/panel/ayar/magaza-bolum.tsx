import type { ReactNode } from 'react'

import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { SettingRow } from '@/components/ds/form/SettingRow'
import { Card } from '@/components/ds/surface/Card'

import type { MagazaMetni } from './magaza-metin'

/**
 * Mağaza ayar ekranlarının ortak parçaları (TSR-263; MA-2): bölüm (kimlikli, başlıklı kart) ve SALT OKUNUR alan satırı. Üç ekran (Ödeme ve kargo, Yasal ve arama
 * motoru, Site bilgileri) yalnız bunları ve `AyarKabugu`'nu kullanır. Alan satırı etiket + değerdir; input yoktur (IBAN ve alıcı adı da düz metindir, buradan değişmez).
 * Değer `null` ise "Tanımlı değil" yazar: yalnız KAYDI olmayan alan böyle görünür (okuma hatası ve yetkisiz alan değil, onlar ekran düzeyinde ayrı durumdur).
 * Durum renkle değil metinle anlatılır; sunucu bileşenidir (durum yok).
 */

/** Ayar sayfası içerik sınırı (TSR-288): prototipte kalıp kutusu `maxWidth: var(--ayar-sayfa)` (880 px, `tokens/panel.css`; mobilde jeton yok → sınırsız). Eski `--kolon-okunur` hiçbir yerde tanımlı değildi. */
export const EKRAN_STILI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-32)', minWidth: 0, maxWidth: 'var(--ayar-sayfa, none)' } as const
const BOLUM_STILI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', scrollMarginTop: 'var(--bosluk-96, 96px)' } as const

export interface MagazaBolumuProps {
  /** Bölüm kimliği (adrese bağlanabilir: `#odeme`). */
  kimlik: string
  /** Bölüm başlığı; yoksa (sayfa başlığı zaten bölümü adlandırıyorsa, MA-16) başlık çizilmez ve bölümün erişilebilir adı `ad` olur. */
  baslik?: string
  /** `baslik` yokken bölümün erişilebilir adı. */
  ad?: string
  /** `true`: başlık seviye 3 (bölüm içi alt başlık). */
  altBaslik?: boolean
  /** Kartın iç dolgusu; verilmezse `Card` varsayılanı. Prototip MagazaAyar.dc.html:84 Katalog kartı: `4 20` (bağlantı satırı kendi dikey boşluğunu taşır). */
  dolgu?: string
  children: ReactNode
}

export function MagazaBolumu({ kimlik, baslik, ad, altBaslik = false, dolgu, children }: MagazaBolumuProps): ReactNode {
  return (
    <section id={kimlik} aria-labelledby={baslik === undefined ? undefined : `${kimlik}-b`} aria-label={baslik === undefined ? ad : undefined} style={BOLUM_STILI}>
      {baslik === undefined ? null : <SectionHeading id={`${kimlik}-b`} baslik={baslik} seviye={altBaslik ? 3 : 2} />}
      <Card {...(dolgu === undefined ? {} : { dolgu })}>{children}</Card>
    </section>
  )
}

/** "Tanımlı değil": sözlükteki `dt.tanimsiz` küçük harflidir ("tanımlı değil" / "not set"); alan değeri olarak baş harfi büyütülür (t ve n harfleri dile göre farklı büyümez). */
export function tanimliDegil(metin: MagazaMetni): string {
  const s = metin['dt.tanimsiz'] ?? ''
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export interface MagazaAlaniProps {
  /** Ölçüm ve test seçicisi: değer öğesine `data-alan` olarak yazılır (kayıt anahtarı). */
  alan: string
  etiket: string
  /** Gösterilecek değer; `null` = kayıtta yok. */
  deger: ReactNode | null
  metin: MagazaMetni
  aciklama?: string
  ilk?: boolean
}

export function MagazaAlani({ alan, etiket, deger, metin, aciklama, ilk }: MagazaAlaniProps): ReactNode {
  return (
    <SettingRow ad={etiket} aciklama={aciklama} ilk={ilk}>
      {deger === null ? (
        <span data-alan={alan} data-tanimli-degil="">
          {tanimliDegil(metin)}
        </span>
      ) : (
        <span data-alan={alan} style={{ overflowWrap: 'anywhere' }}>
          {deger}
        </span>
      )}
    </SettingRow>
  )
}

/** Mantıksal alan: Açık / Kapalı (kayıt yoksa `null` → Tanımlı değil). Kapalı da bir kayıttır. */
export function acikKapali(deger: boolean | null, metin: MagazaMetni): string | null {
  return deger === null ? null : (metin[deger ? 't.acik' : 't.kapali'] ?? '')
}
