'use client'

import React from 'react'
import { PageCover } from '@/components/ds/cover/PageCover'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'

/**
 * Ürün grubu sayfasının üst bölümü (TSR-150, GR-17, 25..28; prototip `UrunGrubu.dc.html` satır 18-19). İstemci ucu yalnız ölçü
 * (telefon / masaüstü) için: telefonda geri bağlantılı şerit ve kapak (`PageCover`, temsil fotoğrafı ve "ÜRÜN GRUBU" etiketi), masaüstünde
 * konum satırı, tek `h1` (`PageTitle`) ve tanım paragrafı (kapak fotoğrafı masaüstünde yok). Tanım yoksa paragraf çizilmez.
 * "Özel ihtiyaç" ve "Kullanıldığı yerler" çipleri çizilmez: prototipte hiçbir grupta çıkmıyor (`OZEL` yalnız `fanlar` anahtarlı, `yerVar:false`).
 */

export interface GrupUstProps {
  dil: 'tr' | 'en'
  ad: string
  /** "7 ürün türü · 686 model". */
  altSatir: string
  tanim: string | null
  kapakFoto?: string
  konum: { ad: string; href?: string }[]
  geri: { ad: string; href?: string }
  metin: Record<string, string>
}

const TANIM_STILI: React.CSSProperties = { margin: 0, lineHeight: 1.6, color: 'hsl(var(--text-body))', textWrap: 'pretty' }

export function GrupUst({ dil, ad, altSatir, tanim, kapakFoto, konum, geri, metin }: GrupUstProps) {
  const mobil = React.useContext(OlcuBaglam)
  const dilKodu = dil === 'tr' ? 'TR' : 'EN'
  return (
    <>
      {/* TSR-182: şerit başlığın kardeşi (kapsayıcısı sayfa sütunu): yapışkan şeridin üst kutusu sütun boyunca uzanır, kaydırınca yerinde kalır. 12-21 kabul: kabuk zaten --kapak-ust üst boşluk
          veriyor; şerit kabuktaki gibi en üstte (üst kenar eksi), altındaki aralık sütun boşluğuyla (--sayfa-ara) birlikte --kapak-ust eder (kırıntı +17, H1 +13). */}
      <SectionRail mobil={mobil} metin={metin} konum={konum} geri={geri} sayfaAdi={ad} bolumler={[]} style={{ marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--sayfa-ara))' }} />
      {mobil ? (
        <PageCover seviye="urun-grubu" baslik={ad} altSatir={altSatir} {...(kapakFoto === undefined ? {} : { foto: { src: kapakFoto, alt: ad } })} fotoBoy="kapak" fotoTaraf="sag" mobil metin={metin} dil={dilKodu}>
          {tanim === null ? null : <p style={{ ...TANIM_STILI, fontSize: 'var(--size-body-small)', lineHeight: 1.55 }}>{tanim}</p>}
        </PageCover>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
          <PageTitle baslik={ad} alt={altSatir} />
          {tanim === null ? null : <p style={{ ...TANIM_STILI, maxWidth: 760, fontSize: 'var(--size-body)' }}>{tanim}</p>}
        </div>
      )}
    </>
  )
}
