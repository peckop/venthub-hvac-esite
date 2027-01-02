import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'

import type { KatalogIcerigiMetni } from './metin'

/**
 * Panel › Katalog içeriği ekranlarının ortak parçaları (Ana sayfa ve Bilgi Merkezi; URN-379; şartname KI-1). SUNUCU bileşenleri; DS parçaları düz veri alır (işlev prop'u yok).
 * Ekranlar SALT OKUNUR: görünürlük, sıra ve duyuru kayıtları için canlıda tablo yoktur (şartname C bölümü). Bu yüzden kayıt çubuğunda durum satırı YOKTUR
 * ("Kayıtlı" ya da "Kaydedilmemiş" yazılmaz: kaydedilmiş bir ayar yok), Kaydet ve Vazgeç devre dışıdır ve nedeni ("Henüz açık değil") başlıktadır.
 */

export function SayfaKabi({ children }: { children: ReactNode }) {
  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', padding: 'var(--bosluk-16)' }}>
      {children}
    </main>
  )
}

/** Sayfa başlığı (h1), alt metin, devre dışı Kaydet ve Vazgeç (KI-1). */
export function SayfaBasligi({ baslik, alt, metin }: { baslik: string; alt: string; metin: KatalogIcerigiMetni }) {
  const HAD = metin['pu.henuz-acik-degil']
  return (
    <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
      <div>
        <h1 style={{ margin: 0 }}>{baslik}</h1>
        <p style={{ margin: 0 }}>{alt}</p>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
        <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
          {metin['ma.kaydet']}
        </Button>
        <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
          {metin['tm.vazgec']}
        </Button>
      </div>
    </header>
  )
}

/** Bölüm: başlık (h2), isteğe bağlı alt metin ve içerik. */
export function Bolum({ kimlik, baslik, alt, children }: { kimlik: string; baslik: string; alt?: string; children: ReactNode }) {
  return (
    <section id={kimlik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
      <SectionHeading baslik={baslik} alt={alt === '' ? undefined : alt} />
      {children}
    </section>
  )
}
