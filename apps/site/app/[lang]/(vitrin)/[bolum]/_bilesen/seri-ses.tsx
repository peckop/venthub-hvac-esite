'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { SoundTable } from '@/components/ds/product/SoundTable'
import { ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { SeriModeli, SeriSesModeli } from '@/lib/katalog/sayfa/seri-sayfasi'

/**
 * Seri sayfasının "Ses" bölümü gövdesi (TSR-150, SR-60..64): DS `SoundTable` (en sessiz cümlesi, 20-60 dB(A) ölçeği, 3 hız değeri, model
 * satırı açılır). İstemci ucu: açık satır DS'nin kendi durumudur; teklif düğmesi kabuğun liste bağlamına yazar, kıyas DS'nin kendi kabuk
 * bağlamındandır. Çağıran yalnız tablo çizilecekse (en az bir modelde ≥2 hız değeri) bu bileşeni kullanır; DS de aksi hâlde kendini çizmez.
 *
 * Ölçüm mesafesi (URN-341): her mesafe grubu AYRI tablodur (kendi ölçeği, "en sessizi" cümlesi, sırası ve mesafe notu); 2 m ve 3 m değerleri aynı
 * kıyasa girmez. Gruplama ve not metni sunucuda kurulur (`seriSesGruplari`, `seriSesMetni(dil, mesafe)`): bu uç yalnız çizer.
 */

export interface SeriSesGrubuProps {
  /** Grubun ortak ölçüm mesafesi (m); `null` = bilinmiyor. Yalnız anahtar ve veri özniteliği içindir: mesafe metni `metin` notundadır. */
  mesafe: number | null
  modeller: readonly SeriSesModeli[]
  /** Bu grubun `SoundTable` sözcükleri (değer notu grubun mesafesine göredir). */
  metin: Record<string, string>
}

export interface SeriSesProps {
  dil: 'tr' | 'en'
  gruplar: readonly SeriSesGrubuProps[]
  /** Teklif listesine ekleme için iki dilin adı ve adresi (sku ile aranır). */
  modeller: readonly SeriModeli[]
}

export function SeriSes({ dil, gruplar, modeller }: SeriSesProps) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  const liste = React.useContext(ListeBaglam)
  const ekle = liste?.ekle
  const onEkle = (sku: string) => {
    if (ekle === undefined) return
    const m = modeller.find((x) => x.sku === sku)
    if (m === undefined) return
    ekle({ sku, adlar: m.adlar, adresler: m.adresler, ...(m.gorseller[0] === undefined ? {} : { foto: m.gorseller[0] }) })
  }
  const onAc = (sku: string) => {
    const href = gruplar.flatMap((g) => g.modeller).find((x) => x.sku === sku)?.href
    if (href !== undefined) router.push(href)
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)' }}>
      {gruplar.map((g) => (
        <SoundTable
          key={g.mesafe ?? 'mesafe-yok'}
          modeller={g.modeller.map((m) => ({ sku: m.sku, ad: m.ad, hizlar: m.hizlar.map((h) => ({ ad: h.ad, db: h.db })), ...(m.foto === undefined ? {} : { foto: m.foto }) }))}
          listede={Object.fromEntries(g.modeller.map((m) => [m.sku, (liste?.adet(m.sku) ?? 0) > 0]))}
          {...(ekle === undefined ? {} : { onEkle })}
          onAc={onAc}
          mobil={mobil}
          metin={g.metin}
          yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
        />
      ))}
    </div>
  )
}
