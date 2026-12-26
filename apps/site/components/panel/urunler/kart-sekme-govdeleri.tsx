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
import type { KartGorselOkuma } from '@/lib/panel/urunler/kart-gorsel'
import type { KartIliskiOkuma, KartIliskisi } from '@/lib/panel/urunler/kart-iliski'
import type { UrunKarti } from '@/lib/panel/urunler/kart-tipleri'

import type { UrunKartiMetni } from './kart-metin'
import { HenuzDugmesi } from './henuz-dugmesi'
import { kutu, TIRE, UrunAramaKutusu } from './kart-sekmeleri'

/**
 * Ürün kartı FORMSUZ sekme gövdeleri ve sekme altı kutu (URN-404; UK-11, UK-14..UK-17, UK-23, UK-24; VB-5, VB-10, VB-11, VB-20, EV-3..EV-9, EV-13, EV-14).
 * Sunucu bileşenleri: durum yok. Veri ya da yazma yolu olmayan her öğe şablondaki yerinde çizilir ve "Henüz açık değil" yazar (D-4, D-7: gizlenmez);
 * hiçbirinde yazma çağrısı yoktur, düğmeler devre dışıdır. Okuması olan tek veri İlişkilerdir (`katalog_model_iliski`, EV-8; yalnız okuma) ve fotoğraflardır (`katalog_model_gorsel`).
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

/** Sekme bölümü: başlık ile içerik arası 14 (şablon `gap:var(--bosluk-14)`). */
const bolumKutusu = { ...kutu, gap: 'var(--bosluk-14)' } as const

const M = (metin: UrunKartiMetni, k: string): string => metin[k] ?? ''

/** Devre dışı düğme: arka ucu olmayan eylem yerinde durur (D-4, D-7). */
function PasifDugme({ ad, metin }: { ad: string; metin: UrunKartiMetni }) {
  return (
    <Button tur="cerceveli" disabled aria-disabled="true" title={M(metin, 'pu.henuz-acik-degil')}>
      {ad}
    </Button>
  )
}

/** Bölüm: h2 başlık (16/700, kayıt gövdesi jetonları) + isteğe bağlı alt yazı + kart. */
function Bolum({ baslik, alt, children }: { baslik: string; alt?: string; children: ReactNode }) {
  return (
    <section style={kutu} aria-label={baslik}>
      <SectionHeading baslik={baslik} />
      {alt === undefined ? null : <p style={{ margin: 0, fontSize: 'var(--size-caption)' }}>{alt}</p>}
      <Card>
        <div style={kutu}>{children}</div>
      </Card>
    </section>
  )
}

/**
 * UK-11 (VB-10, VB-11, EV-3, EV-4): Görseller ve belgeler. Okunan fotoğraflar küçük resim ızgarası olarak gösterilir (şablon `gorselSalt`); fotoğraf ekleme ve belge yazma yolu yok:
 * düğmeler yerinde pasif. Görsel okunamadıysa ızgara çizilmez (yanlış "fotoğraf yok" denmez).
 */
export function GorselSekmesi({ metin, gorsel = { durum: 'bos' }, ad = '', merkezi = false }: Ortak & { gorsel?: KartGorselOkuma; ad?: string; merkezi?: boolean }) {
  const gorseller = gorsel.durum === 'tamam' ? gorsel.gorseller : []
  const izgara =
    gorseller.length === 0 ? null : (
      <ul data-gorsel-izgara="" style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(var(--kolon-mini), 1fr))', gap: 'var(--bosluk-8)' }}>
        {gorseller.map((g, i) => (
          <li key={`${i}-${g.adres}`} style={{ aspectRatio: '1', display: 'grid', placeItems: 'center', overflow: 'hidden', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))' }}>
            <img src={g.adres} alt={g.altTr ?? g.altEn ?? ad} width={120} height={120} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </li>
        ))}
      </ul>
    )
  // Merkezi KATALOG ürünü (şablon `data-pk-salt="gorsel"`): başlık + "VentHub kataloğundan gelir; firmada değiştirilmez." + "{g} fotoğraf · {b} belge" özeti + küçük resimler; ekleme düğmesi yok.
  // Belge için okuma yolu yok: sayı 0 yazılır (okunan belge yok); fotoğraf okunamadıysa özet çizilmez (yanlış sayı denmez).
  if (merkezi) {
    return (
      <div style={kutu} data-sekme-yok="">
        <section style={bolumKutusu} aria-label={M(metin, 'pk.gorseller')} data-pk-salt="gorsel">
          <SectionHeading baslik={M(metin, 'pk.gorseller')} alt={M(metin, 'pk.merkezi-salt')} />
          <Card>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
              {gorsel.durum !== 'tamam' ? null : (
                <p data-gorsel-ozet="" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
                  {M(metin, 'pk.gorsel-ozet').replace('{g}', String(gorseller.length)).replace('{b}', '0')}
                </p>
              )}
              {izgara}
            </div>
          </Card>
        </section>
      </div>
    )
  }
  return (
    <div style={kutu} data-sekme-yok="">
      <Bolum baslik={M(metin, 'pk.gorseller')} alt={M(metin, 'pk.gorsel-alt')}>
        {izgara}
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
      <section style={bolumKutusu} aria-label={M(metin, 'pk.s-tedarik')}>
        <SectionHeading baslik={M(metin, 'pk.s-tedarik')} alt={M(metin, 'pk.tedarik-alt')} />
        <RecordSummary
          etiket={M(metin, 'pk.s-tedarik')}
          ogeler={[
            { ad: M(metin, 'pk.o-satis'), deger: (kart === null ? null : fiyatYaz(kart.fiyat, dil)) ?? TIRE },
            { ad: M(metin, 'pk.o-alis'), deger: TIRE },
            { ad: M(metin, 'pk.o-marj'), deger: TIRE },
          ]}
        />
        {/* Tedarik okuma yolu yok: alış ve kâr "–" (şablondaki gibi); "Henüz açık değil" yalnız Tedarikçi ekle'ye BASINCA bildirim olur. */}
        <p data-henuz-acik="" style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>
          {M(metin, 'pk.tedarik-bos')}
        </p>
        <div>
          <HenuzDugmesi yazi={HAD}>{M(metin, 'pk.td-ekle')}</HenuzDugmesi>
        </div>
      </section>
    </div>
  )
}

const iliskiAdi = (r: KartIliskisi, dil: Dil): string => (dil === 'en' ? (r.adEn ?? r.adTr) : r.adTr) ?? r.kod

function IliskiSatirlari({ satirlar, metin, dil, kaldir }: Ortak & { satirlar: readonly KartIliskisi[]; kaldir: boolean }) {
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      {satirlar.map((r) => (
        <li key={`${r.kod}:${r.tur}`} data-iliski={r.kod} data-tur={r.tur} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-16)', paddingBlock: 'var(--bosluk-8)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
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

/** UK-15 (EV-8): İlişkiler. Okuma `katalog_model_iliski`den (yalnız okuma); ekleme kutusu (ProductQuickAdd karşılığı) ve kaldırma yazma yolu olmadığından kapalı, yerinde. */
export function IliskiSekmesi({ iliski, metin, dil }: Ortak & { iliski: KartIliskiOkuma }) {
  return (
    <section style={bolumKutusu} aria-label={M(metin, 'pk.s-iliski')}>
      <SectionHeading baslik={M(metin, 'pk.s-iliski')} alt={M(metin, 'pk.il-alt')} />
      <UrunAramaKutusu ad={M(metin, 'pk.il-ekle')} metin={metin} />
      <IliskiGovdesi iliski={iliski} metin={metin} dil={dil} kaldir />
    </section>
  )
}

/** UK-16 (VB-20, EV-8): Ürün ağacı; tablo ve yazma yolu yok. Bileşen ekleme kutusu kapalı, yerinde; toplam da aynı kaynaktan olduğundan "Henüz açık değil". */
export function AgacSekmesi({ metin }: Ortak) {
  return (
    <div data-sekme-yok="">
      <section style={bolumKutusu} aria-label={M(metin, 'pk.s-agac')}>
        <SectionHeading baslik={M(metin, 'pk.s-agac')} alt={M(metin, 'pk.agac-alt')} />
        <UrunAramaKutusu ad={M(metin, 'pk.ag-ekle')} metin={metin} />
        <p data-henuz-acik="" style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>
          {M(metin, 'pu.henuz-acik-degil')}
        </p>
      </section>
    </div>
  )
}

/**
 * UK-23: sayfanın altındaki bölümler. Şablonda (`PanelUrun.dc.html:53`) altı bölümün her biri YALNIZ verisi varken çizilir (`ekUbVar`, `ekSatisVar`, `ekDepoVar`, `ekIlgiliVar`, `ekShVar`, `ekAlisVar`)
 * ve hiçbir sekmenin içinde değildir. Burada yalnız "Birlikte kullanılan ürünler" okunur (İlişkilerden, Uyumsuz hariç) ve yalnız gösterecek satırı varken ya da okuma hatası varken çizilir
 * (hata sessiz geçilmez); kayıt yok ≠ okunamadı ≠ yetkisiz. Son teklifler ve siparişler, Son 12 ay satış, Depolara göre stok, Son stok hareketleri ve Alış fiyatı geçmişi için okuma yolu yok (teklif, stok
 * hareketi, fiyat okuması gelmedi): bu beşi ÇİZİLMEZ, "Henüz açık değil" kutusu da konmaz. Sunucuda rol bilgisi gelince yetki ayrımı eklenir.
 */
export function AltKutular({ iliski, metin, dil }: Ortak & { iliski: KartIliskiOkuma }) {
  const gosterilecek = iliski.durum === 'tamam' ? iliski.satirlar.filter((r) => r.tur !== 'uyumsuz').length > 0 : iliski.durum === 'yetkisiz' || iliski.durum === 'olculemedi'
  if (!gosterilecek) return null
  return (
    <div data-alt-kutular="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <section data-alt-kutu="ilgili" style={kutu} aria-label={M(metin, 'ur.ek-ilgili')}>
        <SectionHeading baslik={M(metin, 'ur.ek-ilgili')} />
        <Card>
          <IliskiGovdesi iliski={iliski} metin={metin} dil={dil} kaldir={false} haric="uyumsuz" />
        </Card>
      </section>
    </div>
  )
}
