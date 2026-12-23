'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { TermText } from '@/components/ds/content/TermText'
import { PageCover } from '@/components/ds/cover/PageCover'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir, type SectionRailBolum } from '@/components/ds/shell/SectionRail'
import { KabukSerit } from '@/components/kabuk/kabuk-serit'
import { modelleriAcVeGit } from './seri-olaylar'

/**
 * Seri sayfasının üst bölümü (TSR-183, SR-14, 15, 18..23, 28..30; prototip `Aile.dc.html` seri kipi, satır 21 ve 86). İstemci ucu yalnız ölçü
 * (telefon / masaüstü) ve kaydırmalar için: yapışkan konum + bölüm şeridi (`SectionRail`) ve kapak. Kapak prototipteki `PageCover` kompozisyonudur
 * (kutulu, fotoğraf sağda, çerçevesiz; `DS SeriesHeader` değil): başlıkta üst etiket ("marka · Lineo serisi · 4 ürün ›"), seri adı ve alt başlık
 * (iddia); gövdede editoryal metin (`TermText`), dört değer hücresi (üst çizgili), düğme satırı ("Fan performansı ↓", "Modeller ↓", "Katalog modu").
 *
 * Veri yoksa prototipteki öğe yerinde kalır: alt başlık ve metin "—" yer tutucusu; sayı ya da metin uydurulmaz. İstisna (SR-28, SR-30): eğri yoksa "Fan performansı ↓",
 * katalog sayfası yoksa "Katalog modu" düğmesi çizilmez (şalterden bağımsız; "Modeller ↓" her zaman durur).
 * Değeri olmayan sayı hücresi çizilmez (prototip de çizmez). Seri sayfasında teklif ya da sepet düğmesi yoktur.
 */

export interface SeriUstProps {
  dil: 'tr' | 'en'
  /** Seri adı (marka öneki çıkarılmış). */
  ad: string
  marka?: string
  /** Üst etiketteki aile bağlantısı ("Lineo serisi · 4 ürün", yalnız ailede birden çok seri varken); yoksa etikette yalnız marka durur. */
  ustAile?: { ad: string; href?: string }
  /** Alt başlık (iddia, prototipte `L.aile.iddia`); katalogda karşılığı yoksa `null` ve "—" yer tutucusu çizilir. */
  iddia: string | null
  /** Editoryal metin (aile açıklaması); yoksa `null` ve "—" yer tutucusu çizilir. */
  tanim: string | null
  kapakFoto?: string
  /** Kapak fotoğrafının alt metni (seri adı, dile göre). */
  kapakAlt: string
  degerler: Array<{ e: string; v: string | null }>
  /**
   * Düğme yazıları ve hedef bölüm kimlikleri. "Fan performansı ↓" yalnız seride eğri varken (`null` = düğme çizilmez), "Katalog modu" yalnız
   * serinin katalog sayfası varken (`null` = çizilmez); ikisi de geçiş günü şalterinden BAĞIMSIZDIR (SR-28, SR-30: prototipte veri yoksa öğe yok).
   */
  perfDugmesi: string | null
  perfHedefi: string
  modellerDugmesi: string
  modellerHedefi: string
  katalogDugmesi: string | null
  /** Boş değer işareti (yer tutucu). */
  bosDeger: string
  /**
   * Geçiş günü şalteri (URN-328, `bosBolumGizleAcik`; sunucu bileşeni okur ve geçirir, bu istemci ucu şalteri içe almaz): açıksa verisi olmayan alt başlık
   * ve metin yer tutucusu ("—") hiç çizilmez (DOM yok). Varsayılan kapalı: önizlemede bugünkü yer tutucu.
   */
  bosGizle?: boolean
  metin: Record<string, string>
}

const ETIKET_STILI: React.CSSProperties = {
  display: 'block',
  fontSize: 'var(--size-caption)',
  fontWeight: 'var(--weight-overline)',
  color: 'hsl(var(--primary-navy))',
  fontFamily: 'var(--font-sans)',
  letterSpacing: 0,
  marginBottom: 'var(--bosluk-14)',
}

const IDDIA_STILI: React.CSSProperties = {
  display: 'block',
  marginTop: 'var(--bosluk-14)',
  fontWeight: 'var(--weight-baslik)',
  fontSize: 'var(--size-h2)',
  lineHeight: 1.2,
  letterSpacing: '-0.01em',
  color: 'hsl(var(--text-strong))',
}

export function SeriUst({ dil, ad, marka, ustAile, iddia, tanim, kapakFoto, kapakAlt, degerler, perfDugmesi, perfHedefi, modellerDugmesi, modellerHedefi, katalogDugmesi, bosDeger, bosGizle = false, metin }: SeriUstProps) {
  const mobil = React.useContext(OlcuBaglam)
  const dilKodu = dil === 'tr' ? 'TR' : 'EN'
  const dolu = degerler.filter((d) => d.v != null && String(d.v).trim() !== '')
  // h1 içi: etiket · ad · alt başlık (prototip 11-07 kapak kararı, PageCover `baslikIcerik`).
  const baslikIcerik = (
    <>
      <span style={ETIKET_STILI}>
        {ustAile === undefined ? (
          marka ?? ''
        ) : (
          <>
            {marka === undefined ? '' : `${marka} · `}
            {ustAile.href === undefined ? (
              ustAile.ad
            ) : (
              <a href={ustAile.href} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', color: 'inherit', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
                {ustAile.ad}
              </a>
            )}
            {' ›'}
          </>
        )}
      </span>
      <span style={{ display: 'block', color: 'hsl(var(--primary-navy))', overflowWrap: 'anywhere' }}>{ad}</span>
      {iddia === null && bosGizle ? null : <span style={IDDIA_STILI}>{iddia ?? bosDeger}</span>}
    </>
  )
  return (
    <PageCover
      kutulu
      fotoCerceve={false}
      fotoBoy="seri"
      fotoTaraf="sag"
      baslikIcerik={baslikIcerik}
      {...(kapakFoto === undefined ? {} : { foto: { src: kapakFoto, alt: kapakAlt } })}
      mobil={mobil}
      metin={metin}
      dil={dilKodu}
    >
      {tanim === null && bosGizle ? null : (
        <p style={{ margin: 0, fontSize: 'var(--size-editorial)', lineHeight: 'var(--lh-editorial)', color: 'hsl(var(--text-strong))', maxWidth: '52ch', textWrap: 'pretty' }}>
          {tanim === null ? bosDeger : <TermText metin={tanim} dil={dilKodu} as="span" />}
        </p>
      )}
      {dolu.length === 0 ? null : (
        <div data-seri-sayilar="" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(var(--kolon-mini), 1fr))', gap: 'var(--bosluk-14)' }}>
          {dolu.map((d) => (
            <div key={d.e} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', borderTop: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))', paddingTop: 'var(--bosluk-8)', minWidth: 0 }}>
              <b style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 'var(--size-h2)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{d.v}</b>
              <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{d.e}</span>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-10)' }}>
        {perfDugmesi === null ? null : (
          <Button
            tur="cerceveli"
            href={`#${perfHedefi}`}
            onClick={(e) => {
              e.preventDefault()
              bolumeKaydir(perfHedefi)
            }}
          >
            {perfDugmesi}
          </Button>
        )}
        <Button tur="cerceveli" onClick={() => modelleriAcVeGit(() => bolumeKaydir(modellerHedefi))}>
          {modellerDugmesi}
        </Button>
        {/* Katalog modu (SR-30): tam ekran görüntüleyici katalog sayfa görsellerine bağlı; serinin katalog sayfası yoksa düğme hiç çizilmez (devre dışı da değil). */}
        {katalogDugmesi === null ? null : (
          <Button tur="cerceveli" disabled>
            {katalogDugmesi}
          </Button>
        )}
      </div>
    </PageCover>
  )
}

export interface SeriSeritProps {
  /** Seri adı (marka öneki çıkarılmış). */
  ad: string
  konum: Array<{ ad: string; href?: string }>
  geri: { ad: string; href?: string }
  bolumler: SectionRailBolum[]
  metin: Record<string, string>
}

/**
 * Seri sayfasının yapışkan şeridi (SR-14, SR-15; prototip `Aile.dc.html` `SiteShell serit`, bundle.js:46669, 52487). Şerit ağaçlı yerleşimin
 * (`KategoriAgacli`) DIŞINDADIR: kırıntı satırı sayfa kenarından (x=40) başlar, bölüm çipleri sayfa genişliğince uzanır (1366'da 421 px'ten 904 px);
 * önceden içerik sütununun içinde olduğu için kırıntı ağaç sütunundan sonra (x=116) başlıyor, çipler dar kalıp bir fazla "Diğer" düşüyordu.
 * Kapsayıcısı sayfanın kabıdır (`SayfaKabi`, sayfa kadar uzun): şerit kapak geçilince de yerinde kalır (TSR-182 tür sayfası kalıbı, `TurSerit`).
 * Üstteki boşluk `--kapak-ust` kabın dolgusundan geri alınır, alttaki sütun boşluğu `--kapak-ust` kadar kalır.
 */
export function SeriSerit({ ad, konum, geri, bolumler, metin }: SeriSeritProps) {
  const mobil = React.useContext(OlcuBaglam)
  return (
    <KabukSerit
      mobil={mobil}
      metin={metin}
      konum={konum}
      geri={geri}
      sayfaAdi={ad}
      bolumler={bolumler}
      /* Telefonda boşluk verilmez (tür sayfasıyla aynı sebep): uygulansa başlık 18 px yukarı çekilirdi, şerit zaten 84. */
      {...(mobil ? {} : { style: { marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--space-block))' } })}
    />
  )
}
