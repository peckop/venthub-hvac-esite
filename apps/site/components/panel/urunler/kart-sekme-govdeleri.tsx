import Link from 'next/link'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { OrderRow } from '@/components/ds/data/OrderRow'
import { RecordSummary } from '@/components/ds/erp/RecordSummary'
import { FileField } from '@/components/ds/form/FileField'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, urunKartiAdresiTaban } from '@/lib/panel/adres'
import { ILISKI_TURLERI, type IliskiTuru } from '@/lib/panel/urun-iliskileri/tipler'
import { fiyatYaz } from '@/lib/panel/urunler/bicim'
import type { KartBelgeOkuma } from '@/lib/panel/urunler/kart-belge'
import type { KartGorselOkuma } from '@/lib/panel/urunler/kart-gorsel'
import type { KartIliskiOkuma, KartIliskisi } from '@/lib/panel/urunler/kart-iliski'
import type { UrunKarti } from '@/lib/panel/urunler/kart-tipleri'
import type { YeniSeriSecenekleri } from '@/lib/panel/urunler/yeni-seri-tipleri'

import type { UrunKartiMetni } from './kart-metin'
import { HenuzDugmesi } from './henuz-dugmesi'
import { KapaliKume } from './kapali-alan'
import { kutu, TIRE, UrunAramaKutusu } from './kart-sekmeleri'

/**
 * Ürün kartı FORMSUZ sekme gövdeleri ve sekme altı kutu (URN-404; UK-11, UK-14..UK-17, UK-23, UK-24; VB-5, VB-10, VB-11, VB-20, EV-3..EV-9, EV-13, EV-14).
 * Sunucu bileşenleri: durum yok. Veri ya da yazma yolu olmayan her öğe şablondaki yerinde çizilir ve "Henüz açık değil" yazar (D-4, D-7: gizlenmez);
 * hiçbirinde yazma çağrısı yoktur, düğmeler devre dışıdır. Okuması olan tek veri İlişkilerdir (`katalog_model_iliski`, EV-8; yalnız okuma) ve fotoğraflardır (`katalog_model_gorsel`).
 */

interface Ortak {
  metin: UrunKartiMetni
  dil: Dil
  /** Kart bağlantılarının adres tabanı (URN-419): üretimde `panel`, ölçüm yolunda `panel-olcum`. */
  kartTaban?: string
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

/** Bölüm içi not (şablon: `margin:0; font-size: body-small; color: text-body`): "İlişkili ürün yok.", "Tedarikçi yok. ...", "Henüz açık değil". */
const notStili = { margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' } as const

/** Metin bağlantısı görünümlü "Aç" (DS `Button tur="baglanti"` ile aynı görünüm): panel içi gezinme için `next/link` kalır. */
const baglantiStili = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 'var(--hedef-min)',
  minWidth: 'var(--hedef-min)',
  fontSize: 'var(--size-caption)',
  fontWeight: 600,
  color: 'hsl(var(--primary-navy))',
  textDecoration: 'underline',
  textUnderlineOffset: '3px',
} as const

/** Bölümler arası boşluk: şablon `--kayit-bolum-ara` (Görseller ile Belgeler arası 20, B-15 ile B-22). */
const bolumlerKutusu = { display: 'flex', flexDirection: 'column', gap: 'var(--kayit-bolum-ara, var(--bosluk-20))', minWidth: 0 } as const

/** PDF boyu MB: vitrin model sayfasındaki katalog satırıyla aynı yazım (ondalık ayracı dile göre). */
const boyuYaz = (boy: number, dil: Dil): string => `${String(boy).replace('.', dil === 'en' ? '.' : ',')} MB`

/**
 * URN-423 C: Belgeler kabı. Okunan belge (vitrinin model sayfasıyla aynı dizin ve eşleştirme, `lib/panel/urunler/kart-belge.ts`) şablon satırıyla çizilir (PanelUrun.dc.html:37:
 * ad kalın, altında boy; tür; Kaldır). Ad, tür, sayfa, dil ve boy dizindeki alanlardan gelir, yoksa o parça çizilmez. Yazma yolu yok: Kaldır basınca "Henüz açık değil" der.
 * Okunamadı ≠ yetkisiz ≠ belge yok (HL-3, HL-4): hata yerinde yazılır. Belge yoksa şablondaki gibi boş kap yer tutar (12 px aralık), erişilebilirlik ağacında yok.
 */
function belgeAlaniniKur(belge: KartBelgeOkuma, metin: UrunKartiMetni, dil: Dil) {
  if (belge.durum === 'yetkisiz' || belge.durum === 'olculemedi') {
    return (
      <p role="alert" data-belge-hata={belge.durum} style={{ margin: 0 }}>
        {M(metin, belge.durum === 'yetkisiz' ? 'pk.yetkisiz' : 'pk.belge-okunamadi')}
      </p>
    )
  }
  if (belge.durum === 'bos') return <div data-belge-bos="" aria-hidden="true" />
  const k = belge.katalog
  const ayrinti = [
    M(metin, 'js.Kataloglar'),
    k.sayfa === null ? null : `${String(k.sayfa)} ${M(metin, 'ds.belge-sayfa')}`,
    k.pdfDil === 'en' && dil !== 'en' ? M(metin, 'ds.belge-dil-en') : null,
    k.boy === null ? null : boyuYaz(k.boy, dil),
  ].filter((p): p is string => p !== null && p !== '')
  return (
    <ul data-belge-liste="" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
      <li data-belge-satiri={k.kimlik} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)', padding: 'var(--bosluk-4) 0', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
        <span style={{ flex: '1 1 200px', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <a href={k.pdf} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600, fontSize: 'var(--size-body-small)', overflowWrap: 'anywhere', color: 'hsl(var(--primary-navy))' }}>
            {k.ad}
          </a>
          <span data-belge-ayrinti="" style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
            {ayrinti.join(' · ')}
          </span>
        </span>
        <HenuzDugmesi tur="sil" yazi={M(metin, 'pu.henuz-acik-degil')} etiket={M(metin, 'kt.kaldir')}>
          {M(metin, 'kt.kaldir')}
        </HenuzDugmesi>
      </li>
    </ul>
  )
}

/**
 * UK-11 (VB-10, VB-11, EV-3, EV-4): Görseller ve belgeler. Kendi ürününde şablon sırası (PanelUrun.dc.html:32-33, 36-37; B-1..B-38): Görseller bölümü (başlık + alt yazı, kart: Fotoğraf ekle dosya alanı +
 * sıralı satırlar: sıra no, 64×48 küçük resim, ilk satırda "Ana fotoğraf", ↑ ↓ Kaldır), Belgeler bölümü (başlık + alt yazı, kart: Belge ekle dosya alanı + belge satırları). Fotoğraf ekleme, sıralama, kaldırma ve
 * belge yazma yolu yok: dosya alanları KAPALI, düğmeler basınca "Henüz açık değil" der (↑ ilk satırda, ↓ son satırda şablondaki gibi devre dışı). Belgeler vitrinle aynı dizinden okunur (`belgeAlaniniKur`).
 * Görsel okunamadıysa liste çizilmez (yanlış "fotoğraf yok" denmez).
 */
export function GorselSekmesi({ metin, dil, gorsel = { durum: 'bos' }, belge = { durum: 'bos' }, ad = '', merkezi = false }: Ortak & { gorsel?: KartGorselOkuma; belge?: KartBelgeOkuma; ad?: string; merkezi?: boolean }) {
  const gorseller = gorsel.durum === 'tamam' ? gorsel.gorseller : []
  const belgeAlani = belgeAlaniniKur(belge, metin, dil)
  // URN-423: okunamadı ≠ yetkisiz ≠ görsel yok (HL-3, HL-4): hata yerinde yazılır, boş liste "fotoğraf yok" gibi görünmez.
  const hata =
    gorsel.durum === 'yetkisiz' || gorsel.durum === 'olculemedi' ? (
      <p role="alert" data-gorsel-hata={gorsel.durum} style={{ margin: 0 }}>
        {M(metin, gorsel.durum === 'yetkisiz' ? 'pk.yetkisiz' : 'pk.gorsel-okunamadi')}
      </p>
    ) : null
  const izgara =
    gorseller.length === 0 ? null : (
      <ul data-gorsel-izgara="" style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(var(--kolon-mini), 1fr))', gap: 'var(--bosluk-8)' }}>
        {gorseller.map((g, i) => (
          <li key={`${i}-${g.adres}`} style={{ aspectRatio: '1', display: 'grid', placeItems: 'center', overflow: 'hidden', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))' }}>
            <img src={g.adres} alt={g.altTr ?? g.altEn ?? ad} width={120} height={120} style={{ width: '100%', height: 'auto', objectFit: 'contain' }} />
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
              {/* Tasarım ölçümü (düzeltilmiş): "1 fotoğraf · 0 belge" satırı prototipte 1604, 1366 ve 375'te VAR. */}
              {gorsel.durum !== 'tamam' ? null : (
                <p data-gorsel-ozet="" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{M(metin, 'pk.gorsel-ozet').replace('{g}', String(gorseller.length)).replace('{b}', belge.durum === 'tamam' ? '1' : '0')}</p>
              )}
              {hata}
              {izgara}
              {/* Prototip: ızgaranın altında boş bir kardeş 12 px aralık katar (Tasarım ölçümü, Görseller bölümü 242,9 ↔ 231,0). */}
              <div aria-hidden="true" />
            </div>
          </Card>
        </section>
      </div>
    )
  }
  const HAD = M(metin, 'pu.henuz-acik-degil')
  return (
    <div style={bolumlerKutusu} data-sekme-yok="">
      <section style={bolumKutusu} aria-label={M(metin, 'pk.gorseller')} data-bolum="gorsel">
        <SectionHeading baslik={M(metin, 'pk.gorseller')} alt={M(metin, 'pk.gorsel-alt')} />
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
            <KapaliKume metin={metin}>
              <FileField baslik={M(metin, 'pk.gorsel-ekle')} dugme={M(metin, 'pk.gorsel-dugme')} aciklama={M(metin, 'pu.ek-foto-ac')} />
            </KapaliKume>
            {hata !== null ? (
              hata
            ) : gorseller.length === 0 ? (
              // Şablon: boş `<ol>` her zaman çizilir ve kart akışına 12 px aralık katar (Belgeler başlığı yeni üründe bu kadar aşağıdadır); boş liste yalnız yer tutar, ekran okuyucudan gizli.
              <ol data-gorsel-bos="" aria-hidden="true" style={{ listStyle: 'none', margin: 0, padding: 0 }} />
            ) : (
              <ol data-gorsel-liste="" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
                {gorseller.map((g, i) => (
                  <OrderRow key={`${i}-${g.adres}`} no={i + 1}>
                    <span style={{ flex: 'none', display: 'grid', placeItems: 'center', width: 'var(--bosluk-64)', height: 'var(--bosluk-48)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))', overflow: 'hidden' }}>
                      <img src={g.adres} alt={g.altTr ?? g.altEn ?? ad} width={64} height={48} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                    </span>
                    <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{i === 0 ? M(metin, 'pk.ana-foto') : ''}</span>
                    <HenuzDugmesi tur="sade" yazi={HAD} disabled={i === 0} etiket={M(metin, 'kt.yukari')}>
                      ↑
                    </HenuzDugmesi>
                    <HenuzDugmesi tur="sade" yazi={HAD} disabled={i === gorseller.length - 1} etiket={M(metin, 'kt.asagi')}>
                      ↓
                    </HenuzDugmesi>
                    <HenuzDugmesi tur="sil" yazi={HAD} etiket={M(metin, 'kt.kaldir')}>
                      {M(metin, 'kt.kaldir')}
                    </HenuzDugmesi>
                  </OrderRow>
                ))}
              </ol>
            )}
          </div>
        </Card>
      </section>
      <section style={bolumKutusu} aria-label={M(metin, 'pk.belgeler')} data-bolum="belge">
        <SectionHeading baslik={M(metin, 'pk.belgeler')} alt={M(metin, 'pk.belge-alt')} />
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
            <KapaliKume metin={metin}>
              <FileField baslik={M(metin, 'pk.belge-ekle')} dugme={M(metin, 'pk.belge-dugme')} aciklama={M(metin, 'pk.belge-not')} />
            </KapaliKume>
            {belgeAlani}
          </div>
        </Card>
      </section>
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
        <p data-henuz-acik="" style={notStili}>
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

/**
 * İlişkiler satırı (şablon PanelUrun.dc.html:49, I-6..I-13): sarılan akış (aralık 8 × 16), üst ve alt iç boşluk 8, alt çizgi; ad kalın ve kodu altında (tek kolon, `--kolon-dar` tabanlı esnek),
 * tür seçicisi `--alan-tutar` genişliğinde, "Aç" ve "Kaldır" metin bağlantısı görünümünde. Tür değiştirme ve kaldırma için yazma yolu yok: seçici KAPALI ama seçili tür görünür (okunan değer),
 * "Kaldır" şablondaki gibi etkin görünür ve basınca "Henüz açık değil" bildirimi çıkar.
 */
function IliskiSatirlari({ satirlar, metin, dil, kaldir, kartTaban = PANEL_KOKU }: Ortak & { satirlar: readonly KartIliskisi[]; kaldir: boolean }) {
  const turler = ILISKI_TURLERI.map((t) => ({ deger: t, ad: M(metin, TUR_ANAHTARI[t]) }))
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column' }}>
      {satirlar.map((r) => {
        const ad = iliskiAdi(r, dil)
        return (
          <li key={`${r.kod}:${r.tur}`} data-iliski={r.kod} data-tur={r.tur} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-16)', paddingBlock: 'var(--bosluk-8)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
            <span style={{ flex: '1 1 var(--kolon-dar)', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <b style={{ fontSize: 'var(--size-body-small)', overflowWrap: 'anywhere' }}>{ad}</b>
              <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{r.kod}</span>
            </span>
            <div style={{ flex: 'none', width: 'var(--alan-tutar)' }}>
              <KapaliKume metin={metin}>
                <SelectField etiket={M(metin, 'pk.il-tur')} secenekler={turler} secili={r.tur} />
              </KapaliKume>
            </div>
            <Link href={urunKartiAdresiTaban(kartTaban, dil, r.kod)} aria-label={`${M(metin, 'pn.ac')}: ${ad}`} style={baglantiStili}>
              {M(metin, 'pn.ac')}
            </Link>
            {kaldir ? (
              <HenuzDugmesi tur="baglanti" yazi={M(metin, 'pu.henuz-acik-degil')} etiket={`${M(metin, 'kk.kaldir')}: ${ad}`}>
                {M(metin, 'kk.kaldir')}
              </HenuzDugmesi>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * "Birlikte kullanılan ürünler" satırı (şablon `ekIlgili`, G-56..G-61): tek bağlantı, dört hücre `minmax(0,2fr) auto auto auto`: ad (lacivert; adı yoksa kod), tür, stok (sağa), fiyat (sağa, 600).
 * İlişki okuması yalnız ad ve kodu getirir; ilgili ürünün stok ve liste fiyatı için okuma yolu yok: iki hücre şablonun kendi yedeğiyle "–" yazar (değer uydurulmaz).
 */
function IlgiliSatirlari({ satirlar, metin, dil, kartTaban = PANEL_KOKU }: Ortak & { satirlar: readonly KartIliskisi[] }) {
  const hucre = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {satirlar.map((r) => (
        <Link
          key={`${r.kod}:${r.tur}`}
          href={urunKartiAdresiTaban(kartTaban, dil, r.kod)}
          data-ilgili-satir={r.kod}
          data-tur={r.tur}
          style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) auto auto auto', gap: 'var(--bosluk-8)', alignItems: 'center', minHeight: 'var(--hedef-min)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))', textDecoration: 'none', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}
        >
          <span style={{ ...hucre, color: 'hsl(var(--primary-navy))' }}>{iliskiAdi(r, dil)}</span>
          <span style={{ color: 'hsl(var(--text-body))' }}>{M(metin, TUR_ANAHTARI[r.tur])}</span>
          <span style={{ ...hucre, textAlign: 'right' }}>{TIRE}</span>
          <span style={{ ...hucre, textAlign: 'right', fontWeight: 600 }}>{TIRE}</span>
        </Link>
      ))}
    </div>
  )
}

/** Okuma durumuna göre ortak gövde: kayıt yok ≠ okunamadı ≠ yetkisiz (HL-3, HL-4). `ilgili`: Birlikte kullanılan ürünler satırları (Uyumsuz hariç), aksi hâlde İlişkiler sekmesi satırları. */
function IliskiGovdesi({ iliski, metin, dil, kaldir, ilgili = false, kartTaban = PANEL_KOKU }: Ortak & { iliski: KartIliskiOkuma; kaldir: boolean; ilgili?: boolean }) {
  if (iliski.durum === 'yetkisiz') return <p role="alert" style={{ margin: 0 }}>{M(metin, 'pk.yetkisiz')}</p>
  if (iliski.durum === 'olculemedi') return <p role="alert" style={{ margin: 0 }}>{M(metin, 'pk.il-okunamadi')}</p>
  const satirlar = iliski.durum === 'tamam' ? iliski.satirlar.filter((r) => !ilgili || r.tur !== 'uyumsuz') : []
  if (satirlar.length === 0) return <p style={notStili}>{M(metin, 'pk.il-bos')}</p>
  return ilgili ? <IlgiliSatirlari satirlar={satirlar} metin={metin} dil={dil} kartTaban={kartTaban} /> : <IliskiSatirlari satirlar={satirlar} metin={metin} dil={dil} kaldir={kaldir} kartTaban={kartTaban} />
}

/** UK-15 (EV-8): İlişkiler. Okuma `katalog_model_iliski`den (yalnız okuma); ekleme kutusu (ProductQuickAdd karşılığı) ve kaldırma yazma yolu olmadığından kapalı, yerinde. */
export function IliskiSekmesi({ iliski, metin, dil, kartTaban }: Ortak & { iliski: KartIliskiOkuma }) {
  return (
    <section style={bolumKutusu} aria-label={M(metin, 'pk.s-iliski')}>
      <SectionHeading baslik={M(metin, 'pk.s-iliski')} alt={M(metin, 'pk.il-alt')} />
      <UrunAramaKutusu ad={M(metin, 'pk.il-ekle')} metin={metin} />
      <IliskiGovdesi iliski={iliski} metin={metin} dil={dil} kaldir kartTaban={kartTaban} />
    </section>
  )
}

/** UK-16 (VB-20, EV-8): Ürün ağacı; tablo ve yazma yolu yok. Bileşen ekleme kutusu kapalı, yerinde; toplam da aynı kaynaktan olduğundan "Henüz açık değil". */
export function AgacSekmesi({ metin, yeni = false }: Ortak & { yeni?: boolean }) {
  return (
    <div data-sekme-yok="">
      <section style={bolumKutusu} aria-label={M(metin, 'pk.s-agac')}>
        <SectionHeading baslik={M(metin, 'pk.s-agac')} alt={M(metin, 'pk.agac-alt')} />
        <UrunAramaKutusu ad={M(metin, 'pk.ag-ekle')} metin={metin} />
        {/* F7 (OPS): YENİ üründe bileşen olamaz (kayıt yok), prototipin boş metni doğrudur; kayıtlı üründe okuma yolu gelene dek (URN-423) "Henüz açık değil". */}
        {yeni ? (
          <p data-agac-bos="" style={notStili}>
            {M(metin, 'pk.agac-bos')}
          </p>
        ) : (
          <p data-henuz-acik="" style={notStili}>
            {M(metin, 'pu.henuz-acik-degil')}
          </p>
        )}
      </section>
    </div>
  )
}

/**
 * UK-17 (H-1..H-3, HY-1..HY-3): Geçmiş. Şablon (PanelUrun.dc.html:48): başlık, alt yazı (`pk.gc-alt`), kayıt yoksa tek not (`pk.gc-bos`), kayıt varsa her kayıt altında alan farkları; çerçeveli kart YOK.
 * Ürün kartı değişiklik günlüğü için okuma yolu yok (`katalog_model` değişiklikleri hiçbir tabloya yazılmıyor): "Bu ürün kartında henüz kayıtlı değişiklik yok" demek yanlış beyan olurdu,
 * not şablondaki yerinde "Henüz açık değil" yazar.
 */
export function GecmisSekmesi({ metin, yeni = false }: Pick<Ortak, 'metin'> & { yeni?: boolean }) {
  return (
    <section style={bolumKutusu} aria-label={M(metin, 'se.gecmis')} data-sekme-yok="" data-urun-gecmis="">
      <SectionHeading baslik={M(metin, 'se.gecmis')} alt={M(metin, 'pk.gc-alt')} />
      {/* F7 (OPS): YENİ üründe henüz kayıtlı değişiklik olamaz, prototipin boş metni doğrudur; kayıtlı üründe okuma yolu gelene dek (URN-423) "Henüz açık değil". */}
      <p role="status" style={notStili}>
        {yeni ? M(metin, 'pk.gc-bos') : M(metin, 'pu.henuz-acik-degil')}
      </p>
    </section>
  )
}

/**
 * UK-23: sayfanın altındaki bölümler. Şablonda (`PanelUrun.dc.html:53`) altı bölümün her biri YALNIZ verisi varken çizilir (`ekUbVar`, `ekSatisVar`, `ekDepoVar`, `ekIlgiliVar`, `ekShVar`, `ekAlisVar`)
 * ve hiçbir sekmenin içinde değildir. Burada yalnız "Birlikte kullanılan ürünler" okunur (İlişkilerden, Uyumsuz hariç) ve yalnız gösterecek satırı varken ya da okuma hatası varken çizilir
 * (hata sessiz geçilmez); kayıt yok ≠ okunamadı ≠ yetkisiz. Son teklifler ve siparişler, Son 12 ay satış, Depolara göre stok, Son stok hareketleri ve Alış fiyatı geçmişi için okuma yolu yok (teklif, stok
 * hareketi, fiyat okuması gelmedi): bu beşi ÇİZİLMEZ, "Henüz açık değil" kutusu da konmaz. Sunucuda rol bilgisi gelince yetki ayrımı eklenir.
 */
export function AltKutular({ iliski, metin, dil, kartTaban }: Ortak & { iliski: KartIliskiOkuma }) {
  const gosterilecek = iliski.durum === 'tamam' ? iliski.satirlar.filter((r) => r.tur !== 'uyumsuz').length > 0 : iliski.durum === 'yetkisiz' || iliski.durum === 'olculemedi'
  if (!gosterilecek) return null
  return (
    <div data-alt-kutular="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      {/* Şablon `data-ek` kabı: bölüm içi boşluk 12, üst ve alt 16. Başlık kartın içindeki kutu başlığıdır: şablondaki kartın DIŞINDA x=24 ve 20/600 durumu prototip kusurudur (liste K-6), taşınmaz. */}
      <section data-alt-kutu="ilgili" style={{ ...kutu, gap: 'var(--bosluk-12)', paddingBlock: 'var(--bosluk-16)' }} aria-label={M(metin, 'ur.ek-ilgili')}>
        <SectionHeading baslik={M(metin, 'ur.ek-ilgili')} />
        <Card>
          <IliskiGovdesi iliski={iliski} metin={metin} dil={dil} kaldir={false} ilgili kartTaban={kartTaban} />
        </Card>
      </section>
    </div>
  )
}

/**
 * Genel sekmesi "+ Yeni seri" bloğu (X1, şablon `yeniSeri`, PanelUrun.dc.html:23) ve `yeniMarka` ile "+ Yeni marka" alanları (X2): Yeni seri adı*, Tür*, Marka, [Yeni marka adı*, katalog notu, talep düğmesi],
 * Seri tanıtımı, Seri kapak fotoğrafı. Zemin `surface-subtle`, köşe kart, iç boşluk 16, alan aralığı 16. Seri ve marka yazma yolu yok (UK-7, VB-5): bütün alanlar KAPALI çizilir, basınca "Henüz açık değil";
 * talep düğmesi şablonda da devre dışıdır. Marka seçeneklerinin okuması yok: listede yalnız "+ Yeni marka" durur.
 */
/**
 * URN-409: Yeni seri adı, Tür ve Marka ARTIK yazılır (`katalog_seri_ekle`); `bag` verilmezse (önizleme) eski kapalı görünüm kalır. Marka etiketi `markaZorunlu` ise zorunlu (yıldızlı),
 * değilse "isteğe bağlı" yazar (OPS-988: tek değişken `MARKA_ZORUNLU`). "+ Yeni marka" adı ve Seri tanıtımı da yazılır (Katalog 20261229170000); yalnız kapak fotoğrafı (yükleme yok)
 * ve "Kataloğa eklenmesini iste" düğmesi KAPALIDIR ("Henüz açık değil").
 */
export interface YeniSeriBagi {
  dil: Dil
  ad: string
  tur: string
  marka: string
  yeniMarkaAd: string
  aciklama: string
  onAd: (v: string) => void
  onTur: (v: string) => void
  onMarka: (v: string) => void
  onYeniMarkaAd: (v: string) => void
  onAciklama: (v: string) => void
  secenekler: YeniSeriSecenekleri | undefined
  /** Çözülmüş hata metinleri (`false` = hata yok). */
  hata: { ad: string | false; tur: string | false; marka: string | false; markaAd: string | false; aciklama: string | false }
  markaZorunlu: boolean
  kilit: boolean
}

/** "Kataloğa eklenmesini iste" satırı: not + devre dışı düğme (talep yolu yok, şablonda da devre dışı). */
function TalepSatiri({ metin, HAD }: { metin: UrunKartiMetni; HAD: string }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)' }}>
      <span style={{ flex: '1 1 var(--kolon-kutu)', minWidth: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M(metin, 'pk.talep-not')}</span>
      <Button tur="sade" disabled aria-disabled="true" title={HAD}>
        {M(metin, 'pk.talep')}
      </Button>
    </div>
  )
}

/** Önizleme (bağlantısız) görünümü: marka adı kutusu kapalı kümenin içindedir. */
function MarkaAdiKutusu({ metin, HAD }: { metin: UrunKartiMetni; HAD: string }) {
  return (
    <>
      <TextField etiket={M(metin, 'pk.marka-ad')} zorunlu />
      <TalepSatiri metin={metin} HAD={HAD} />
    </>
  )
}

export function YeniSeriBlogu({ metin, yeniMarka = false, onYeniMarka, bag }: { metin: UrunKartiMetni; yeniMarka?: boolean; onYeniMarka?: (acik: boolean) => void; bag?: YeniSeriBagi }) {
  const HAD = M(metin, 'pu.henuz-acik-degil')
  const istege = M(metin, 'pu.istege')
  const kume = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' } as const
  const turler = bag?.secenekler?.turler
  const markalar = bag?.secenekler?.markalar
  const listeOkunamadi = bag !== undefined && (turler?.durum !== 'tamam' || markalar?.durum !== 'tamam')
  const turSecenekleri = turler?.durum === 'tamam' ? turler.turler.map((t) => ({ deger: t.deger, ad: bag?.dil === 'en' ? (t.adEn ?? t.ad) : t.ad })) : []
  const markaSecenekleri = [...(markalar?.durum === 'tamam' ? markalar.markalar.map((m) => ({ deger: m.deger, ad: m.ad })) : []), { deger: '+', ad: M(metin, 'pk.yeni-marka') }]
  return (
    <div data-yeni-seri-blok="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', padding: 'var(--bosluk-16)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-subtle))' }}>
      {listeOkunamadi ? (
        <p role="alert" data-not="seri-liste-okunamadi" style={{ margin: 0 }}>
          {M(metin, 'pk.seri-liste-okunamadi')}
        </p>
      ) : null}
      {bag === undefined ? (
        <KapaliKume metin={metin}>
          <div style={kume}>
            <TextField etiket={M(metin, 'pu.ek-seri-ad')} zorunlu />
            <SelectField baslik={M(metin, 'pu.tur')} etiket={M(metin, 'pu.tur')} zorunlu secenekler={[]} yerTutucu={M(metin, 'pu.ek-tur-sec')} />
          </div>
        </KapaliKume>
      ) : (
        <div style={kume}>
          <div data-alan="seri_ad" data-yazilabilir="true" style={{ minWidth: 0 }}>
            <TextField etiket={M(metin, 'pu.ek-seri-ad')} zorunlu deger={bag.ad} onDeger={bag.onAd} disabled={bag.kilit} hata={bag.hata.ad} />
          </div>
          <div data-alan="tur" data-yazilabilir="true" style={{ minWidth: 0 }}>
            <SelectField
              baslik={M(metin, 'pu.tur')}
              etiket={M(metin, 'pu.tur')}
              zorunlu
              secenekler={turSecenekleri}
              secili={bag.tur === '' ? null : bag.tur}
              onSec={bag.onTur}
              disabled={bag.kilit || turSecenekleri.length === 0}
              yerTutucu={M(metin, 'pu.ek-tur-sec')}
              hata={bag.hata.tur}
            />
          </div>
        </div>
      )}
      {/* Şablon (urun-mantik.js:108): Marka seçicisinin son seçeneği `deger: '+'` "+ Yeni marka"dır; seçilince `yeniMarka` açılır. Marka listesinin okuması yok, seçici tek seçeneklidir.
          Seçici kapalı kümenin DIŞINDADIR (yalnız görünüm durumunu değiştirir, kayıt değeri yazmaz); `onYeniMarka` verilmezse (önizleme) kapalıdır. */}
      <div data-alan="marka" data-yazilabilir={bag === undefined ? 'false' : 'true'} style={{ minWidth: 0 }}>
        <SelectField
          baslik={M(metin, 'pu.marka')}
          etiket={M(metin, 'pu.marka')}
          zorunlu={bag?.markaZorunlu === true}
          ek={bag?.markaZorunlu === true ? undefined : istege}
          secenekler={bag === undefined ? [{ deger: '+', ad: M(metin, 'pk.yeni-marka') }] : markaSecenekleri}
          secili={yeniMarka ? '+' : bag === undefined || bag.marka === '' ? null : bag.marka}
          onSec={(v) => {
            onYeniMarka?.(v === '+')
            if (bag !== undefined) bag.onMarka(v === '+' ? '' : v)
          }}
          disabled={onYeniMarka === undefined || bag?.kilit === true}
          yerTutucu={M(metin, 'pk.marka-sec')}
          hata={bag?.hata.marka ?? false}
        />
      </div>
      {bag === undefined ? (
        <KapaliKume metin={metin}>
          <div style={kume}>
            {yeniMarka ? <MarkaAdiKutusu metin={metin} HAD={HAD} /> : null}
            <TextField etiket={M(metin, 'pk.seri-ac')} ek={istege} cokSatir aciklama={M(metin, 'pk.seri-ac-not')} />
            <FileField baslik={M(metin, 'pk.kapak')} ek={istege} dugme={M(metin, 'pu.ek-foto-dugme')} />
          </div>
        </KapaliKume>
      ) : (
        <div style={kume}>
          {yeniMarka ? (
            <>
              <div data-alan="marka_ad" data-yazilabilir="true" style={{ minWidth: 0 }}>
                <TextField etiket={M(metin, 'pk.marka-ad')} zorunlu deger={bag.yeniMarkaAd} onDeger={bag.onYeniMarkaAd} disabled={bag.kilit} hata={bag.hata.markaAd} />
              </div>
              <TalepSatiri metin={metin} HAD={HAD} />
            </>
          ) : null}
          <div data-alan="seri_aciklama" data-yazilabilir="true" style={{ minWidth: 0 }}>
            <TextField etiket={M(metin, 'pk.seri-ac')} ek={istege} cokSatir aciklama={M(metin, 'pk.seri-ac-not')} deger={bag.aciklama} onDeger={bag.onAciklama} disabled={bag.kilit} hata={bag.hata.aciklama} />
          </div>
          {/* Kapak fotoğrafı: dosya yükleme yolu yok (medya adresi üretimi ayrı karar), KAPALI kalır. */}
          <KapaliKume metin={metin}>
            <FileField baslik={M(metin, 'pk.kapak')} ek={istege} dugme={M(metin, 'pu.ek-foto-dugme')} />
          </KapaliKume>
        </div>
      )}
    </div>
  )
}
