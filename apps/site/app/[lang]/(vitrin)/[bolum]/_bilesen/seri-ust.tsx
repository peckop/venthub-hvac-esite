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
 * Veri yoksa prototipteki öğe yerinde kalır: alt başlık ve metin "—" yer tutucusu, "Katalog modu" devre dışı düğme; sayı ya da metin uydurulmaz.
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
  konum: Array<{ ad: string; href?: string }>
  geri: { ad: string; href?: string }
  bolumler: SectionRailBolum[]
  /** Düğme yazıları ve hedef bölüm kimlikleri. */
  perfDugmesi: string
  perfHedefi: string
  modellerDugmesi: string
  modellerHedefi: string
  katalogDugmesi: string
  /** Boş değer işareti (yer tutucu). */
  bosDeger: string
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

export function SeriUst({ dil, ad, marka, ustAile, iddia, tanim, kapakFoto, kapakAlt, degerler, konum, geri, bolumler, perfDugmesi, perfHedefi, modellerDugmesi, modellerHedefi, katalogDugmesi, bosDeger, metin }: SeriUstProps) {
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
      <span style={IDDIA_STILI}>{iddia ?? bosDeger}</span>
    </>
  )
  return (
    <>
      {/* SR-15 (prototip bundle.js:46669, 52487): yapışkan şerit kapağın değil sayfa sütununun kardeşi; kapsayıcısı sayfa kadar uzun olduğu için
          kapak geçilince de yerinde kalır ve bölüm çipleri sonraki bölümlerde görünür (TSR-182 grup/tür sayfalarındaki kalıp). Şerit ile kapak arası
          marjla + sütun boşluğuyla --kapak-ust eder. */}
      <KabukSerit
        mobil={mobil}
        metin={metin}
        konum={konum}
        geri={geri}
        sayfaAdi={ad}
        bolumler={bolumler}
        style={{ marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--sayfa-ara))' }}
      />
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
        <p style={{ margin: 0, fontSize: 'var(--size-editorial)', lineHeight: 'var(--lh-editorial)', color: 'hsl(var(--text-strong))', maxWidth: '52ch', textWrap: 'pretty' }}>
          {tanim === null ? bosDeger : <TermText metin={tanim} dil={dilKodu} as="span" />}
        </p>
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
          <Button tur="cerceveli" onClick={() => modelleriAcVeGit(() => bolumeKaydir(modellerHedefi))}>
            {modellerDugmesi}
          </Button>
          {/* Katalog modu (SR-30): tam ekran görüntüleyici katalog sayfa görsellerine bağlı; veri gelene kadar devre dışı düğme. */}
          <Button tur="cerceveli" disabled>
            {katalogDugmesi}
          </Button>
        </div>
      </PageCover>
    </>
  )
}
