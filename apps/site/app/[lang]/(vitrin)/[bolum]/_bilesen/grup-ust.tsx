'use client'

import React from 'react'
import { PageCover } from '@/components/ds/cover/PageCover'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukSerit } from '@/components/kabuk/kabuk-serit'

/**
 * Ürün grubu sayfasının üst bölümü (TSR-150, GR-17, 25..28; prototip `UrunGrubu.dc.html` satır 18-19). İstemci ucu yalnız ölçü
 * (telefon / masaüstü) için: telefonda kapak (`PageCover`, temsil fotoğrafı ve "ÜRÜN GRUBU" etiketi), masaüstünde tek `h1` (`PageTitle`) ve
 * tanım paragrafı (kapak fotoğrafı masaüstünde yok). Tanım yoksa paragraf çizilmez. Konum şeridi (telefonda geri bağlantılı) `GrupSerit`tir (GR-17/18/24).
 * "Özel ihtiyaç" ve "Kullanıldığı yerler" çipleri çizilmez: prototipte hiçbir grupta çıkmıyor (`OZEL` yalnız `fanlar` anahtarlı, `yerVar:false`).
 */

export interface GrupUstProps {
  dil: 'tr' | 'en'
  ad: string
  /** "7 ürün türü · 686 model". */
  altSatir: string
  tanim: string | null
  kapakFoto?: string
  /** Telefon kapağı sözlük parçası (`ds.urun-grubu-ust` vb.). */
  metin: Record<string, string>
}

const TANIM_STILI: React.CSSProperties = { margin: 0, lineHeight: 1.6, color: 'hsl(var(--text-body))', textWrap: 'pretty' }

export interface GrupSeritProps {
  ad: string
  konum: { ad: string; href?: string }[]
  geri: { ad: string; href?: string }
  metin: Record<string, string>
}

/**
 * Ürün grubunun yapışkan konum şeridi (GR-17/18/24, kabul turu D3): prototipte kırıntı ağaç sütununun ÜSTÜNDE ve sayfa içeriği kadar geniştir (x=40) ve
 * ağaç başlığı h1 hizasındadır; önceden şerit içerik sütununun içindeydi (x=332) ve ağaç şeritle aynı hizada başlıyordu (h1'in 48 px yukarısında).
 * Şerit artık `KategoriAgacli`'nın kardeşidir (ürün türü sayfasındaki `TurSerit` kalıbı): kabuk zaten `--kapak-ust` üst boşluk verir, şerit en üstte (üst kenar
 * eksi), altındaki sayfa sütunu aralığı (`--space-block`) ile bu alt kenar birlikte `--kapak-ust` eder (başlık / ağaç konumu değişmez). Yapışkan şeridin
 * üst kutusu sayfa sütunudur (TSR-182).
 */
export function GrupSerit({ ad, konum, geri, metin }: GrupSeritProps) {
  const mobil = React.useContext(OlcuBaglam)
  return <KabukSerit mobil={mobil} metin={metin} konum={konum} geri={geri} sayfaAdi={ad} bolumler={[]} {...(mobil ? {} : { style: { marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--space-block))' } })} />
}

export function GrupUst({ dil, ad, altSatir, tanim, kapakFoto, metin }: GrupUstProps) {
  const mobil = React.useContext(OlcuBaglam)
  const dilKodu = dil === 'tr' ? 'TR' : 'EN'
  return (
    <>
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
