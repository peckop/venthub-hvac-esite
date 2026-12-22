'use client'

import { FieldLabel } from '@/components/ds/form/FieldLabel'
import { Segmented } from '@/components/ds/form/Segmented'
import { Chip } from '@/components/ds/surface/Chip'
import type { EksikAlanKimligi, FormDegerleri } from '@/lib/teklif/form/form-durumu'
import type { TeklifFormuAnahtari } from '@/lib/teklif/form/anahtarlar'

/** Bölümlerin ortak girdisi: form değerleri, güncelleme, sözlük okuma, eksik alan kümesi (gönder sonrası). */
export interface BolumOrtak {
  f: FormDegerleri
  ayarla: <K extends keyof FormDegerleri>(anahtar: K, deger: FormDegerleri[K]) => void
  /** Sözlük metni (sunucuda çözülmüş düz metin). */
  m: (anahtar: TeklifFormuAnahtari) => string
  /** Gönder basıldıktan sonra eksik alan kimlikleri; henüz basılmadıysa null (hata çerçevesi çizilmez). */
  hata: ReadonlySet<EksikAlanKimligi> | null
  dil: 'TR' | 'EN'
  mobil: boolean
}

/** `{n}` gibi yer tutucuları doldurur (sözlük değerleri düz metindir). */
export function doldur(sablon: string, degerler: Record<string, string | number>): string {
  return sablon.replace(/\{(\w+)\}/g, (parca, ad: string) => (Object.prototype.hasOwnProperty.call(degerler, ad) ? String(degerler[ad]) : parca))
}

/** Tek seçimli sekme alanı (2-4 seçenek). Aynı seçeneğe yeniden basınca seçim kalkar (prototip 10-27). */
export function SecimAlani<T extends string>({
  baslik,
  ek,
  zorunlu = false,
  hata = false,
  secenekler,
  deger,
  onDeger,
}: {
  baslik: string
  ek?: string
  zorunlu?: boolean
  hata?: boolean
  secenekler: ReadonlyArray<readonly [T, string]>
  deger: T | null
  onDeger: (yeni: T | null) => void
}) {
  return (
    <Segmented
      tur="secim"
      baslik={baslik}
      ek={ek}
      zorunlu={zorunlu}
      hata={hata}
      secenekler={secenekler.map(([id, ad]) => ({ id, ad }))}
      secili={deger ?? undefined}
      onSec={(id) => onDeger(id === deger ? null : (id as T))}
    />
  )
}

/** Çoklu seçim için Chip satırı (rol: tek seçim radiogroup; kanal: çoklu grup). */
export function ChipSatiri<T extends string>({
  etiket,
  ek,
  rol,
  hata = false,
  secenekler,
  secili,
  onSec,
  alan,
}: {
  etiket: string
  ek?: string
  rol: 'radiogroup' | 'group'
  hata?: boolean
  secenekler: ReadonlyArray<readonly [T, string]>
  secili: readonly T[]
  onSec: (id: T) => void
  alan?: string
}) {
  return (
    <div data-form-alan={alan} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <FieldLabel ek={ek}>{etiket}</FieldLabel>
      <div role={rol} aria-label={etiket} data-hata={hata ? '1' : '0'} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', borderRadius: 'var(--radius-dugme)' }}>
        {secenekler.map(([id, ad]) => (
          <Chip
            key={id}
            secili={secili.includes(id)}
            onClick={() => onSec(id)}
            {...(rol === 'radiogroup' ? { role: 'radio', 'aria-checked': secili.includes(id), 'aria-pressed': undefined } : {})}
          >
            {ad}
          </Chip>
        ))}
      </div>
    </div>
  )
}
