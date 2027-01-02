'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { ProductCard } from '@/components/ds/listing/ProductCard'
import type { Dil } from '@/lib/dil'
import { SON_GEZILENLER, sonGezilenKarti, sonGezilenleriCoz } from '@/lib/katalog/sayfa/son-gezilen'
import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'

/**
 * Hesabım Genel bakış "Son baktıklarınız" (TSR-199 HB-13; prototip `Hesap.dc.html` satır 44, 173, 201). Her hesapta (bayi dahil), Genel
 * bakışın SONUNDA: tarayıcıdaki `vh-son-gez` kaydından en çok dört ÜRÜN kartı. Prototipte bu bölümün tek türü üründür.
 * Kayıt tarayıcıdadır: sunucu çizimi ve hidrasyonun ilk geçişi boştur. Kayıt boşsa bölüm HİÇ çizilmez (prototip `sonVar`).
 * Kart metni (`kartMetni`) sunucuda çözülüp prop olarak gelir (INV-YENI-SITE-SOZLUK-3).
 */

export interface SonBaktiklarinizProps {
  metin: HesapMetni
  /** `ProductCard` sözcükleri (sunucuda `kartMetniDilden`). */
  kartMetni: Record<string, string>
  dil: Dil
}

/** Prototip: en çok dört kart (`SG.slice(0, 4)`). */
export const SON_BAKTIKLARINIZ_EN_COK = 4

const SUNUCU_KAYDI = (): string | null => null

export function SonBaktiklariniz({ metin, kartMetni, dil }: SonBaktiklarinizProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const ham = useSyncExternalStore(SON_GEZILENLER.abone, SON_GEZILENLER.oku, SUNUCU_KAYDI)
  const kartlar = useMemo(() => sonGezilenleriCoz(ham).slice(0, SON_BAKTIKLARINIZ_EN_COK).map((kayit) => sonGezilenKarti(kayit, dil)), [ham, dil])
  if (kartlar.length === 0) return null
  return (
    <section aria-label={m('hs.son')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <SectionHeading baslik={m('hs.son')} />
      <div data-hesap-son="" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 13.75rem), 1fr))', gap: 'var(--bosluk-12)' }}>
        {kartlar.map((kart) => (
          <ProductCard key={kart.urun.sku} urun={kart.urun} metin={kartMetni} yerel={dil === 'en' ? 'en-US' : 'tr-TR'} href={kart.href ?? ''} style={{ width: '100%' }} />
        ))}
      </div>
    </section>
  )
}
