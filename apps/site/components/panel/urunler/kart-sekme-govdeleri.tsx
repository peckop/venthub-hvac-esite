import Link from 'next/link'
import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { RecordSummary } from '@/components/ds/erp/RecordSummary'
import { Card } from '@/components/ds/surface/Card'
import type { Dil } from '@/lib/dil'
import { urunKartiAdresi } from '@/lib/panel/adres'
import type { IliskiTuru } from '@/lib/panel/urun-iliskileri/tipler'
import { fiyatYaz } from '@/lib/panel/urunler/bicim'
import type { KartIliskiOkuma, KartIliskisi } from '@/lib/panel/urunler/kart-iliski'
import type { UrunKarti } from '@/lib/panel/urunler/kart-tipleri'

import type { UrunKartiMetni } from './kart-metin'
import { kutu } from './kart-sekmeleri'

/**
 * Ürün kartı FORMSUZ sekme gövdeleri ve sekme altı kutular (URN-404; UK-11, UK-14..UK-17, UK-23, UK-24; VB-5, VB-10, VB-11, VB-20, EV-3..EV-9, EV-13, EV-14).
 * Sunucu bileşenleri: durum yok. Veri ya da yazma yolu olmayan her öğe prototipteki yerinde çizilir ve "Henüz açık değil" yazar (D-4, D-7: gizlenmez);
 * hiçbirinde yazma çağrısı yoktur, düğmeler devre dışıdır. Okuması olan tek veri İlişkilerdir (`katalog_model_iliski`, EV-8; yalnız okuma).
 */

interface Ortak {
  metin: UrunKartiMetni
  dil: Dil
}

const TUR_ANAHTARI: Readonly<Record<IliskiTuru, string>> = {
  aksesuar: 'pk.il-aksesuar',
  zorunlu: 'pk.il-zorunlu',
  alternatif: 'pk.il-alternatif',
  yedek: 'pk.il-yedek',
  uyumsuz: 'pk.il-uyumsuz',
}

const M = (metin: UrunKartiMetni, k: string): string => metin[k] ?? ''

/** Devre dışı düğme: arka ucu olmayan eylem yerinde durur (D-4, D-7). */
function PasifDugme({ ad, metin }: { ad: string; metin: UrunKartiMetni }) {
  return (
    <Button tur="cerceveli" disabled aria-disabled="true" title={M(metin, 'pu.henuz-acik-degil')}>
      {ad}
    </Button>
  )
}

function Bolum({ baslik, alt, children }: { baslik: string; alt?: string; children: ReactNode }) {
  return (
    <section style={kutu} aria-label={baslik}>
      <SectionHeading baslik={baslik} seviye={3} />
      {alt === undefined ? null : <p style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>{alt}</p>}
      <Card>
        <div style={kutu}>{children}</div>
      </Card>
    </section>
  )
}

/** UK-24: ürün ekleme tek mekanizması (arama kutusu, "+ Yeni ürün", "Ürün seç"); arka ucu yok, hepsi yerinde pasif. */
function UrunEkleKutusu({ ad, metin }: { ad: string; metin: UrunKartiMetni }) {
  return (
    <div data-urun-ekle="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
      <PasifDugme ad={ad} metin={metin} />
      <PasifDugme ad={M(metin, 'pp.ac')} metin={metin} />
      <PasifDugme ad={M(metin, 'tk.yeni-urun')} metin={metin} />
      <span style={{ fontSize: 'var(--size-body-small)' }}>{M(metin, 'pu.henuz-acik-degil')}</span>
    </div>
  )
}

/** UK-11 (VB-10, VB-11, EV-3, EV-4): Görseller ve belgeler; görsel ve belge yazma/okuma yolu yok. */
export function GorselSekmesi({ metin }: Ortak) {
  return (
    <div style={kutu} data-sekme-yok="">
      <Bolum baslik={M(metin, 'pk.gorseller')} alt={M(metin, 'pk.gorsel-alt')}>
        <div>
          <PasifDugme ad={M(metin, 'pk.gorsel-ekle')} metin={metin} />
        </div>
        <p data-henuz-acik="" style={{ margin: 0 }}>
          {M(metin, 'pu.henuz-acik-degil')}
        </p>
      </Bolum>
      <Bolum baslik={M(metin, 'pk.belgeler')} alt={M(metin, 'pk.belge-alt')}>
        <div>
          <PasifDugme ad={M(metin, 'pk.belge-ekle')} metin={metin} />
        </div>
        <p data-henuz-acik="" style={{ margin: 0 }}>
          {M(metin, 'pu.henuz-acik-degil')}
        </p>
      </Bolum>
    </div>
  )
}

/** UK-14 (UM-10, VB-20, EV-8): Tedarik. Özet kutusunda satış fiyatı okunur, alış fiyatı ve marj ile tedarik listesi için kaynak yok. */
export function TedarikSekmesi({ kart, metin, dil }: Ortak & { kart: UrunKarti | null }) {
  const HAD = M(metin, 'pu.henuz-acik-degil')
  return (
    <div style={kutu} data-sekme-yok="">
      <RecordSummary
        etiket={M(metin, 'pk.s-tedarik')}
        ogeler={[
          { ad: M(metin, 'pk.o-satis'), deger: (kart === null ? null : fiyatYaz(kart.fiyat, dil)) ?? HAD },
          { ad: M(metin, 'pk.o-alis'), deger: HAD },
          { ad: M(metin, 'pk.o-marj'), deger: HAD },
        ]}
      />
      <Bolum baslik={M(metin, 'pk.s-tedarik')} alt={M(metin, 'pk.tedarik-alt')}>
        <div>
          <PasifDugme ad={M(metin, 'pk.td-ekle')} metin={metin} />
        </div>
        <p data-henuz-acik="" style={{ margin: 0 }}>
          {HAD}
        </p>
      </Bolum>
    </div>
  )
}

const iliskiAdi = (r: KartIliskisi, dil: Dil): string => (dil === 'en' ? (r.adEn ?? r.adTr) : r.adTr) ?? r.kod

function IliskiSatirlari({ satirlar, metin, dil, kaldir }: Ortak & { satirlar: readonly KartIliskisi[]; kaldir: boolean }) {
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      {satirlar.map((r) => (
        <li key={`${r.kod}:${r.tur}`} data-iliski={r.kod} data-tur={r.tur} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-16)' }}>
          <span style={{ flex: '1 1 var(--kolon-mini, 160px)', minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600 }}>{iliskiAdi(r, dil)}</span>
          <span style={{ fontSize: 'var(--size-body-small)' }}>{r.kod}</span>
          <span style={{ fontSize: 'var(--size-body-small)' }}>{M(metin, TUR_ANAHTARI[r.tur])}</span>
          <Link href={urunKartiAdresi(dil, r.kod)} aria-label={`${M(metin, 'pn.ac')}: ${iliskiAdi(r, dil)}`}>
            {M(metin, 'pn.ac')}
          </Link>
          {kaldir ? <PasifDugme ad={M(metin, 'kk.kaldir')} metin={metin} /> : null}
        </li>
      ))}
    </ul>
  )
}

/** Okuma durumuna göre ortak gövde: kayıt yok ≠ okunamadı ≠ yetkisiz (HL-3, HL-4). */
function IliskiGovdesi({ iliski, metin, dil, kaldir, haric }: Ortak & { iliski: KartIliskiOkuma; kaldir: boolean; haric?: IliskiTuru }) {
  if (iliski.durum === 'yetkisiz') return <p role="alert" style={{ margin: 0 }}>{M(metin, 'pk.yetkisiz')}</p>
  if (iliski.durum === 'olculemedi') return <p role="alert" style={{ margin: 0 }}>{M(metin, 'pk.il-okunamadi')}</p>
  const satirlar = iliski.durum === 'tamam' ? iliski.satirlar.filter((r) => r.tur !== haric) : []
  if (satirlar.length === 0) return <p style={{ margin: 0 }}>{M(metin, 'pk.il-bos')}</p>
  return <IliskiSatirlari satirlar={satirlar} metin={metin} dil={dil} kaldir={kaldir} />
}

/** UK-15 (EV-8): İlişkiler. Okuma `katalog_model_iliski`den (yalnız okuma); ekleme ve kaldırma yazma yolu olmadığından pasif, yerinde. */
export function IliskiSekmesi({ iliski, metin, dil }: Ortak & { iliski: KartIliskiOkuma }) {
  return (
    <Bolum baslik={M(metin, 'pk.s-iliski')} alt={M(metin, 'pk.il-alt')}>
      <IliskiGovdesi iliski={iliski} metin={metin} dil={dil} kaldir />
      <UrunEkleKutusu ad={M(metin, 'pk.il-ekle')} metin={metin} />
    </Bolum>
  )
}

/** UK-16 (VB-20, EV-8): Ürün ağacı; tablo ve yazma yolu yok. Bileşen toplamı da aynı kaynaktan olduğundan "Henüz açık değil". */
export function AgacSekmesi({ metin }: Ortak) {
  return (
    <div data-sekme-yok="">
      <Bolum baslik={M(metin, 'pk.s-agac')} alt={M(metin, 'pk.agac-alt')}>
        <p data-henuz-acik="" style={{ margin: 0 }}>
          {M(metin, 'pu.henuz-acik-degil')}
        </p>
        <UrunEkleKutusu ad={M(metin, 'pk.ag-ekle')} metin={metin} />
      </Bolum>
    </div>
  )
}

/**
 * UK-23: sekme gövdesinin altındaki altı kutu (yalnız kayıtlı üründe, her sekmede, bu sırayla). Kaynağı olmayan kutu gizlenmez, yerinde çizilir ve
 * "Henüz açık değil" yazar (OPS 24 Aralık, D-4/D-7). "Birlikte kullanılan ürünler" İlişkilerden gerçek okunur (Uyumsuz hariç); stok ve fiyat sütunları
 * stok hareketi ve fiyat okuması gelene dek yazılmaz. Yetki ve paket anahtarı ayrımı (Moderatör vb.) sunucuda rol bilgisi gelince eklenir.
 */
export function AltKutular({ iliski, metin, dil }: Ortak & { iliski: KartIliskiOkuma }) {
  const HAD = M(metin, 'pu.henuz-acik-degil')
  const bos = (id: string, ad: string): ReactNode => (
    <section key={id} data-alt-kutu={id} style={kutu} aria-label={ad}>
      <SectionHeading baslik={ad} seviye={3} />
      <Card>
        <p data-henuz-acik="" style={{ margin: 0 }}>
          {HAD}
        </p>
      </Card>
    </section>
  )
  return (
    <div data-alt-kutular="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      {bos('ub', M(metin, 'ur.ek-ub'))}
      {bos('satis', M(metin, 'ur.ek-satis'))}
      {bos('depo', M(metin, 'ur.ek-depo'))}
      <section data-alt-kutu="ilgili" style={kutu} aria-label={M(metin, 'ur.ek-ilgili')}>
        <SectionHeading baslik={M(metin, 'ur.ek-ilgili')} seviye={3} />
        <Card>
          <IliskiGovdesi iliski={iliski} metin={metin} dil={dil} kaldir={false} haric="uyumsuz" />
        </Card>
      </section>
      {bos('hareket', M(metin, 'ur.ek-sh'))}
      {bos('alis', M(metin, 'ur.ek-alis'))}
    </div>
  )
}
