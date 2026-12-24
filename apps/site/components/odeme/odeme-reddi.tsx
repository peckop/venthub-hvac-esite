'use client'

import { useContext, type CSSProperties } from 'react'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { Card } from '@/components/ds/surface/Card'
import { odemeMetni, seritMetni, type OdemeMetni } from './metin'

/**
 * ÖDEME REDDİ (URN-353, şartname OD-33 ve OB-0..OB-9; prototip `Odeme.dc.html` :18 ve `OdemeBasarisiz.dc.html`). Ödeme kuruluşu işlemi
 * onaylamadığında gösterilen, SİPARİŞ OLUŞMADI mesajı: başlık (role="alert"), açıklama, "Sepetiniz korunuyor", "Yeniden dene" (aynı yöntemle),
 * "Başka yöntem seç" ve destek bağlantısı. Sipariş numarası, tutar, kart ya da kuruluş yanıtı BU ekranda YOKTUR: sabit metindir.
 *
 * İki kullanım, TEK kart (`OdemeReddiKarti`):
 *  - ödeme sayfasının içinde (OD-33): eylemler `onClick` (aynı sayfada 3. adıma döner; `OdemeGovdesi` kullanır).
 *  - doğrudan adresle açılan ekran (OB; `OdemeBasarisizGovdesi`): eylemler `href` (ödeme sayfasına). KARAR (OPS, 22 Aralık; 24 Aralık teyit): ret ekranı
 *    `odeme/sonuc` altındadır (`/tr/odeme/sonuc`, `/en/checkout/result`, `durum=basarisiz`); üçüncü bir OB adresi AÇILMAZ. Rota tohumu
 *    (`adres.json`) ve sayfa ALTYAPI'nındır; bu dosya yalnız bileşendir.
 *
 * KODLANMAYAN (OPS kararı): OB sade varyantı (`hal='sade'`, "Tekrar dene", `ck.r-alt-sade`) ve öneri notu (`ck.r-oneri*`, tuval başlığı).
 */
export type RedEylemi = { href: string } | { onClick: () => void }

export interface OdemeReddiKartiProps {
  metin: OdemeMetni
  yeniden: RedEylemi
  baska: RedEylemi
  /** Destek sayfası; "Destek" bağlantısının hedefi. */
  destek: string
}

function Eylem({ eylem, tur, children }: { eylem: RedEylemi; tur: 'ana' | 'cerceveli'; children: string }) {
  return 'href' in eylem ? (
    <Button tur={tur} href={eylem.href}>
      {children}
    </Button>
  ) : (
    <Button tur={tur} onClick={eylem.onClick}>
      {children}
    </Button>
  )
}

export function OdemeReddiKarti({ metin, yeniden, baska, destek }: OdemeReddiKartiProps) {
  const M = (anahtar: string) => odemeMetni(metin, anahtar)
  return (
    <Card dolgu="var(--space-block)">
      <div
        data-odeme-red=""
        role="alert"
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-12)', maxWidth: 'var(--okuma-max)' }}
      >
        <SectionHeading baslik={M('ck.r-baslik')} />
        <p style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.55, color: 'hsl(var(--text-body))', overflowWrap: 'anywhere' }}>{M('ck.r-alt')}</p>
        <p data-odeme-red-korunur="" style={{ margin: 0, fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.5, overflowWrap: 'anywhere' }}>
          {M('ck.r-korunur')}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-12)', paddingTop: 'var(--bosluk-8)' }}>
          <Eylem eylem={yeniden} tur="ana">
            {M('ck.r-yeniden')}
          </Eylem>
          <Eylem eylem={baska} tur="cerceveli">
            {M('ck.r-baska')}
          </Eylem>
        </div>
        <p
          data-odeme-red-destek=""
          style={{
            margin: 0,
            paddingTop: 'var(--bosluk-8)',
            borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))',
            alignSelf: 'stretch',
            fontSize: 'var(--size-body-small)',
            lineHeight: 1.5,
            color: 'hsl(var(--text-body))',
            overflowWrap: 'anywhere',
          }}
        >
          {M('ck.r-destek-a')}{' '}
          <Button tur="baglanti" href={destek}>
            {M('ck.r-destek')}
          </Button>
        </p>
      </div>
    </Card>
  )
}

export interface OdemeBasarisizGovdesiProps {
  dil: 'tr' | 'en'
  metin: OdemeMetni
  adresler: {
    anasayfa: string
    /** Ödeme sayfası: "Yeniden dene" ve "Başka yöntem seç" oraya gider. */
    odeme: string
    destek: string
  }
}

const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-block md:px-page md:pb-bosluk-40'
const KAP_STILI: CSSProperties = { width: '100%', maxWidth: 'var(--icerik-max)', minWidth: 0, margin: '0 auto' }

/** Doğrudan adresle açılan ÖDEME BAŞARISIZ ekranı (OB-0..OB-8): başlık "Ödeme" + dört adım cümlesi + ret kartı. */
export function OdemeBasarisizGovdesi({ dil, metin, adresler }: OdemeBasarisizGovdesiProps) {
  const mobil = useContext(OlcuBaglam)
  const M = (anahtar: string) => odemeMetni(metin, anahtar)
  const konum = [{ ad: M('tx.e_anasayfa'), href: adresler.anasayfa }, { ad: M('ck.baslik') }]
  return (
    <main id="icerik" data-tur="odeme-basarisiz" className={SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="flex flex-col" style={{ gap: 'var(--bosluk-24)', ...(mobil ? {} : { paddingBottom: 'var(--bosluk-44)' }) }}>
        {mobil ? null : (
          <div style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))' }}>
            <SectionRail mobil={mobil} metin={seritMetni(metin)} konum={konum} bolumler={[]} />
          </div>
        )}
        <div
          data-vh-odeme-basarisiz=""
          lang={dil}
          className="flex flex-col"
          style={{ ...KAP_STILI, gap: 'var(--bosluk-24)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}
        >
          <PageTitle mobil={mobil} baslik={M('ck.baslik')} alt={M('ck.alt')} />
          <OdemeReddiKarti metin={metin} yeniden={{ href: adresler.odeme }} baska={{ href: adresler.odeme }} destek={adresler.destek} />
        </div>
      </div>
    </main>
  )
}
