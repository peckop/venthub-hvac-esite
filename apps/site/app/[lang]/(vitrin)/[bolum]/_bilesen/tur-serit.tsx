'use client'

import React from 'react'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'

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
    <SectionRail
      mobil={mobil}
      metin={metin}
      konum={konum}
      geri={geri}
      sayfaAdi={ad}
      bolumler={mobil ? [{ id: 'tur-seriler-bolum', ad: urunlerAdi }, { id: 'k-modeller', ad: modellerAdi }] : []}
      /* Şerit kapağın kardeşidir (kapsayıcısı içerik sütunu): yapışkan öğenin üst kutusu sütun boyunca uzanır, kaydırınca yerinde kalır (TSR-182).
         Kabuk zaten --kapak-ust üst boşluk veriyor; şerit en üstte, aralık sütun boşluğu + bu alt kenar. */
      style={{ marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--space-block))' }}
    />
  )
}
