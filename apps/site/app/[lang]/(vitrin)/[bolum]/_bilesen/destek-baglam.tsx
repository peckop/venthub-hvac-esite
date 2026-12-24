'use client'

import React from 'react'
import { useTeklifKalemleri } from '@/components/hesap/teklif-kalemleri'
import { SON_GEZILENLER, sonGezilenleriCoz, type SonGezilenUrun } from '@/lib/katalog/sayfa/son-gezilen'
import type { ListeKalemi } from '@/lib/teklif/liste-deposu'
import type { DestekBaglami } from './destek-istek'

/**
 * Destek formunun "Soruya eklenecek" kutusu (URN-352 A14; prototip `Destek.dc.html` `bag`/`bagVar`/`bagB`, satır 32 ve 83-85, 108).
 * Satırlar prototipteki sırada: sipariş (`?siparis=`), model (`?model=`, ad · kod), hat özeti, teklif listesi (kalem sayısı). Satır yoksa
 * kutu ÇİZİLMEZ (prototip `bagVar`: boş kutu yok). Kaldırma düğmesi prototipte yoktur, burada da yok.
 *
 * Veri kaynakları (hepsi tarayıcıda; sunucuya hiçbir şey gitmez, gönderim ucu yok):
 *  - sipariş ve model kodu: adres (`destekBaglaminiOku`, doğrulanmış kimlik);
 *  - model adı: kod önce "son baktıklarınız" kaydından (`vh-son-gez`), yoksa teklif listesi satırından çözülür; o dilde ad yoksa başka dilin adı
 *    ÖDÜNÇ ALINMAZ (kural 7), yalnız kod yazılır (ad uydurulmaz);
 *  - teklif listesi: `vh-liste` (kalem sayısı).
 * "Hattınız" satırı (prototip `hesapOzet`): sitede o özeti tutan bir kaynak YOK (kabuk ya da hesap tarafı sağlamıyor); uydurulmaz, çizilmez.
 */
export interface DestekBaglamMetni {
  /** `tx.e_soruyaEklenecekN` */
  baslik: string
  /** `ds.destek-siparis` ("Sipariş: ") */
  siparis: string
  /** `ds.destek-model` ("Model: ") */
  model: string
  /** `t.teklif-listesi-2` ("Teklif listesi: ") */
  liste: string
  /** `t.kalem` (" kalem") */
  kalem: string
}

export type BaglamDil = 'tr' | 'en'

/** Kodun o dildeki adı: önce son bakılanlar, sonra teklif listesi; o dilde ad yoksa `null` (başka dilin adı ödünç alınmaz). */
export function modelAdiBul(sku: string, dil: BaglamDil, sonGezilenler: readonly SonGezilenUrun[], kalemler: readonly ListeKalemi[] | null): string | null {
  const gezilen = sonGezilenler.find((u) => u.sku === sku)
  const a = gezilen === undefined ? null : dil === 'en' ? gezilen.adlar.en : gezilen.adlar.tr
  if (a !== null) return a
  const kalem = kalemler?.find((k) => k.sku === sku)
  const b = kalem === undefined ? null : dil === 'en' ? kalem.ad_en : kalem.ad_tr
  return b !== null && b !== '' ? b : null
}

/** Kutunun satırları (prototip `bag`, `filter(Boolean)`): sipariş, model, teklif listesi sırasıyla; boş satır yok. */
export function baglamSatirlari(
  baglam: DestekBaglami,
  dil: BaglamDil,
  metin: DestekBaglamMetni,
  sonGezilenler: readonly SonGezilenUrun[],
  kalemler: readonly ListeKalemi[] | null,
): string[] {
  const satirlar: string[] = []
  if (baglam.siparis !== null) satirlar.push(metin.siparis + baglam.siparis)
  if (baglam.model !== null) {
    const ad = modelAdiBul(baglam.model, dil, sonGezilenler, kalemler)
    satirlar.push(metin.model + (ad === null ? baglam.model : `${ad} \u00B7 ${baglam.model}`))
  }
  if (kalemler !== null && kalemler.length > 0) satirlar.push(metin.liste + String(kalemler.length) + metin.kalem)
  return satirlar
}

const SUNUCU_ANLIGI = ''

/** "Son baktıklarınız" kaydı (tarayıcıda): sunucu ve ilk istemci çizimi boştur (hidrasyon); depo bağlandıktan sonra okunur, değişince çağıran yenilenir. */
export function useSonGezilenler(): SonGezilenUrun[] {
  const ham = React.useSyncExternalStore(SON_GEZILENLER.abone, SON_GEZILENLER.oku, () => SUNUCU_ANLIGI)
  return React.useMemo(() => sonGezilenleriCoz(ham), [ham])
}

export function DestekBaglamKutusu({ baglam, dil, metin }: { baglam: DestekBaglami; dil: BaglamDil; metin: DestekBaglamMetni }) {
  const kimlik = React.useId()
  const sonGezilenler = useSonGezilenler()
  const kalemler = useTeklifKalemleri()
  const satirlar = baglamSatirlari(baglam, dil, metin, sonGezilenler, kalemler)
  if (satirlar.length === 0) return null
  return (
    <div
      role="group"
      aria-labelledby={kimlik}
      data-destek="baglam"
      className="flex flex-col"
      style={{
        gap: 'var(--bosluk-6)',
        padding: 'var(--bosluk-12) var(--bosluk-14)',
        background: 'hsl(var(--surface-subtle))',
        border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
        borderLeft: 'var(--cizgi-kalin) solid hsl(var(--brand-cyan))',
        borderRadius: 'var(--radius-kart)',
      }}
    >
      <span id={kimlik} style={{ fontSize: 'var(--size-caption)', fontWeight: 600, letterSpacing: '0.08em', color: 'hsl(var(--brand-cyan-ink))' }}>
        {metin.baslik}
      </span>
      {satirlar.map((s) => (
        <span key={s} data-destek="baglam-satir" style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, fontVariantNumeric: 'tabular-nums' }}>
          {s}
        </span>
      ))}
    </div>
  )
}
