import type { ReactNode } from 'react'

import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Card } from '@/components/ds/surface/Card'
import { fiyatYaz } from '@/lib/panel/urunler/bicim'
import { alanYazilabilirMi, type UrunKarti, type UrunKaynagi } from '@/lib/panel/urunler/kart-tipleri'
import type { KartGorselOkuma } from '@/lib/panel/urunler/kart-gorsel'
import { kdvDahilFiyat } from '@/lib/panel/urunler/kart-yardim'

import { KartFoto } from './kart-foto'
import { KapaliAlan } from './kapali-alan'
import type { UrunKartiMetni } from './kart-metin'
import type { OlcumEk } from './olcum-ek'
import { OzetKutular } from './ozet-kutular'

/**
 * Ürün kartı sekme gövdeleri (TSR-260 PR1, UK-3, UK-6, UK-7, UK-10, UK-12, HL-5, HL-6; URN-404 yeniden kuruluş). Salt okunur satırlar ve ortak yapı taşları burada.
 * Her satırda `data-yazilabilir`: o kaynakta yazılabilecek alan. Boş değer "–" yazar; teknik değerde boş satır hiç çizilmez (K7).
 * Sunucu bileşenleri: durum yok, DS bileşenleri istemci uçlarıdır.
 */

type Dil = 'tr' | 'en'
export const TIRE = '–'

interface Ortak {
  metin: UrunKartiMetni
  dil: Dil
}

/** Bölüm içi aralık: şablon ölçümü (1366): bölüm başlığından sonraki not ve not ile liste arası 16'dır. */
export const kutu = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' } as const

export function Satir({ ad, alan, kaynak, children }: { ad: string; alan: string; kaynak: UrunKaynagi; children: ReactNode }) {
  return (
    <div data-alan={alan} data-yazilabilir={alanYazilabilirMi(kaynak, alan) ? 'true' : 'false'} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 'var(--bosluk-4) var(--bosluk-16)' }}>
      <dt style={{ flex: '0 0 var(--bosluk-96)', color: 'hsl(var(--text-body))', fontSize: 'var(--size-body-small)', fontWeight: 400 }}>{ad}</dt>
      <dd style={{ flex: '1 1 var(--kolon-mini, 160px)', margin: 0, minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600, fontSize: 'var(--size-body-small)' }}>{children}</dd>
    </div>
  )
}

export const dl = { margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' } as const

/** Alan ızgarası: etiket yanda, sütun sayısı genişliğe göre (şablon `repeat(auto-fit, minmax(min(100%, 240px), 1fr))`); dar ekranda tek sütun, sayfa yatay taşmaz. */
export const alanIzgarasi = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--kolon-dar)), 1fr))', gap: 'var(--bosluk-12) var(--bosluk-16)', minWidth: 0 } as const

export { KapaliAlan }

/** Ürün ekleme kutusu (ProductQuickAdd karşılığı): arama kutusu görünümünde, kapalı ve "Henüz açık değil" yazar (İlişkili ürün ekle, Bileşen ekle). */
export function UrunAramaKutusu({ ad, metin }: { ad: string; metin: UrunKartiMetni }) {
  return (
    <div data-urun-ekle="" style={{ maxWidth: 'var(--ayar-kontrol-genis, 480px)' }}>
      <KapaliAlan ad={ad} metin={metin} />
    </div>
  )
}

/**
 * Özet fotoğrafı (UK-3; şablon `data-urun-foto`): görsel okunduysa 4:3 ana görsel + küçük görsel şeridi, yoksa çizilmez. Fotoğraf yoksa eksik notu `OzetStok`ta yazar.
 */
export function OzetFoto({ kart, metin, dil, gorsel = { durum: 'bos' } }: Ortak & { kart: UrunKarti; gorsel?: KartGorselOkuma }) {
  const gorseller = gorsel.durum === 'tamam' ? gorsel.gorseller : []
  const ad = (dil === 'en' ? (kart.adEn ?? kart.adTr) : kart.adTr) ?? kart.sku
  return gorseller.length > 0 ? <KartFoto gorseller={gorseller} ad={ad} dil={dil} metin={metin} /> : null
}

/**
 * Stok ve fiyat özet kartları (şablon `data-urun-sayi`; UK-3): veri kaynağı olmayan kutu prototipteki yerinde "Henüz açık değil" yazar. Stok kutuları (Stok, Yolda,
 * Ayrılmış) hareketten hesaplanır (D-12, K19); `stok_adedi` kartta gösterilmez. Satış fiyatının altında "KDV hariç · dahil <tutar>" (liste fiyatı KDV hariçtir).
 * Fotoğraf yoksa eksik notu yazar (UK-3); görsel okunamadıysa (`olculemedi`, `yetkisiz`) ve karttaki sayaç görsel olduğunu söylüyorsa "fotoğraf yok" DENMEZ (yanlış beyan olurdu).
 */
export function OzetStok({ kart, metin, dil, gorsel = { durum: 'bos' }, olcumEk }: Ortak & { kart: UrunKarti; gorsel?: KartGorselOkuma; olcumEk?: OlcumEk }) {
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  const adet = metin['pk.b-adet'] ?? ''
  // Ölçüm ek verisi (yalnız ölçüm rotası): prototipteki stok değerleri. Yoksa kutu "Henüz açık değil" der (gerçek stok okuma yolu yok).
  const stokDegeri = (n: number | null | undefined): string | null => (olcumEk === undefined ? null : n === null || n === undefined ? TIRE : `${n} ${adet}`)
  const satis = fiyatYaz(kart.fiyat, dil)
  const dahil = fiyatYaz(kdvDahilFiyat(kart.fiyat, kart.kdvOrani), dil)
  const gorseller = gorsel.durum === 'tamam' ? gorsel.gorseller : []
  const fotoYok = kart.gorselSayisi === 0 && gorseller.length === 0
  const ogeler: readonly { ad: string; deger: string | null; alt?: string }[] = [
    { ad: metin['pk.ob-stok'] ?? '', deger: stokDegeri(olcumEk?.stok.stok) },
    { ad: metin['pk.ob-yolda'] ?? '', deger: stokDegeri(olcumEk?.stok.yolda) },
    { ad: metin['pk.ob-ayrilmis'] ?? '', deger: stokDegeri(olcumEk?.stok.ayrilmis) },
    { ad: metin['pk.ob-son-alis'] ?? '', deger: stokDegeri(olcumEk?.stok.sonAlis) },
    // Şablon son durumu (ölçüm 1366): Satış fiyatı / ₺ tutar / "KDV hariç · dahil ₺ tutar" (üç satır, tüm kutular 78 px).
    {
      ad: metin['pk.ob-satis'] ?? '',
      deger: satis,
      alt: satis !== null && dahil !== null ? `${metin['pk.ob-kdv-haric'] ?? ''} · ${metin['pk.ob-kdv-dahil'] ?? ''} ${dahil}` : undefined,
    },
  ]
  // Şablon `data-urun-sayi`: küçük kutular tek satırda (flex-wrap yalnız sığmazsa). Veri kaynağı olmayan kutuda değer çizgidir; "Henüz açık değil" ekran okuyucuya ve ipucuna yazılır
  // (görünür metin kutuyu şablondan büyütürdü, ölçü şablonla aynı kalır).
  return <OzetKutular ogeler={ogeler} adAlani={metin['pk.s-genel'] ?? ''} henuzAcikDegil={HAD} tire={TIRE} fotoYokNotu={fotoYok ? (metin['pk.ob-foto-yok'] ?? '') : null} />
}

/** Fotoğraf ve stok kartları yan yana (kendi başına çizilen özet; kabuk ikisini `data-urun-ozet` düzeninde ayrı yerleştirir). */
export function OzetBandi({ kart, metin, dil, gorsel = { durum: 'bos' } }: Ortak & { kart: UrunKarti; gorsel?: KartGorselOkuma }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 'var(--bosluk-16)', minWidth: 0 }}>
      <OzetFoto kart={kart} metin={metin} dil={dil} gorsel={gorsel} />
      <div style={{ flex: '3 1 var(--kolon-genis)', minWidth: 0 }}>
        <OzetStok kart={kart} metin={metin} dil={dil} gorsel={gorsel} />
      </div>
    </div>
  )
}

/** Arka ucu olmayan sekme (Geçmiş): gizlenmez, prototipteki yerinde "Henüz açık değil" (D-4, D-7). */
export function YokSekmesi({ baslik, metin }: { baslik: string; metin: UrunKartiMetni }) {
  return (
    <section style={kutu} aria-label={baslik} data-sekme-yok="">
      <SectionHeading baslik={baslik} />
      <Card>
        <p role="status" style={{ margin: 0 }}>
          {metin['pu.henuz-acik-degil']}
        </p>
      </Card>
    </section>
  )
}
