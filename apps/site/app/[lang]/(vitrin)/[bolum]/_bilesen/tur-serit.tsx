'use client'

import React from 'react'
import { PageCover } from '@/components/ds/cover/PageCover'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukSerit } from '@/components/kabuk/kabuk-serit'

/**
 * Ürün türü sayfasının yapışkan şeridi (TR-15…20; prototip `UrunTuru.dc.html` satır 86 `rail`). İstemci ucu yalnız ölçü (telefon / masaüstü) için:
 * masaüstünde konum satırı (Anasayfa › Ürünler › grup › tür; son öğe bulunulan sayfa, bağlantısız), telefonda "‹ Geri · üst grup" ve iki sekme
 * (Ürünler, Modeller). Telefon sekmeleri telefon dalındaki Seriler bölümünü gösterir: masaüstü dalında da `k-seriler` var, ama gizli; aynı
 * kimlik iki yerde olmasın diye telefonda `tur-seriler-bolum` kullanılır.
 */

export interface TurSeritProps {
  ad: string
  konum: { ad: string; href?: string }[]
  geri: { ad: string; href?: string }
  urunlerAdi: string
  modellerAdi: string
  metin: Record<string, string>
}

export function TurSerit({ ad, konum, geri, urunlerAdi, modellerAdi, metin }: TurSeritProps) {
  const mobil = React.useContext(OlcuBaglam)
  return (
    <KabukSerit
      mobil={mobil}
      metin={metin}
      konum={konum}
      geri={geri}
      sayfaAdi={ad}
      bolumler={mobil ? [{ id: 'tur-seriler-bolum', ad: urunlerAdi }, { id: 'k-modeller', ad: modellerAdi }] : []}
      /* Şerit kapağın kardeşidir (kapsayıcısı içerik sütunu): yapışkan öğenin üst kutusu sütun boyunca uzanır, kaydırınca yerinde kalır (TSR-182).
         Kabuk zaten --kapak-ust üst boşluk veriyor; şerit en üstte, aralık sütun boşluğu + bu alt kenar. */
      /* Telefonda boşluk verilmez: tür sayfası 375'te zaten prototiple aynı (şerit 84, başlık 423,6); SectionRail'in telefon dalı artık sayfa boşluğunu uyguladığı için burada vermek başlığı 18 px yukarı çekerdi. */
      {...(mobil ? {} : { style: { marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--space-block))' } })}
    />
  )
}

export interface TurKapakProps {
  ad: string
  /** Masaüstü başlık altı: "203 model · 19 ürün". */
  altSatir: string
  /** Telefon kapağı alt satırı: "19 ürün · 203 model". */
  seriAlt: string
  /** Telefon kapağı özet hücreleri (değeri olmayan çağıranca atılmıştır). */
  ozet: Array<{ ad: string; v: string }>
  kapakFoto: string | null
  dil: 'TR' | 'EN'
  /** Kapak sözcükleri (`ds.urun-turu-ust`, `ds.n-fotograf`, `ds.tam-ekran-ac`): etiket "ÜRÜN TÜRÜ" bunlardan çıkar (TR-109). */
  metin: Record<string, string>
}

/**
 * Ürün türü sayfasının başlığı: telefonda kapak (`PageCover`, etiketli), masaüstünde `PageTitle`. Yalnız biri çizilir, böylece sayfada tek `h1` olur
 * (kabul turu A: iki dal da DOM'daydı ve biri `display:none` iki `h1` veriyordu). Ölçüt kabuğun ölçü bağlamıdır (`GrupUst` ile aynı kalıp).
 */
export function TurKapak({ ad, altSatir, seriAlt, ozet, kapakFoto, dil, metin }: TurKapakProps) {
  const mobil = React.useContext(OlcuBaglam)
  return mobil ? (
    <PageCover seviye="urun-turu" baslik={ad} altSatir={seriAlt} ozet={ozet} fotoBoy="kapak" fotoTaraf="sag" foto={{ src: kapakFoto, alt: ad }} mobil metin={metin} dil={dil} />
  ) : (
    <PageTitle baslik={ad} alt={altSatir} /> /* URN-410: 4 px üst dolgu başlıkta değil, ağaç ile içeriği birlikte taşıyan satırda (tur-govdesi); prototipte ağaç da başlıkla aynı y'de (228,8), yalnız başlık kayınca ağaç 4 px yukarıda kalıyordu */
  )
}
