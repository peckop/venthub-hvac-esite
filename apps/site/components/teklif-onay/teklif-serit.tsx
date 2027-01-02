'use client'

import React from 'react'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukSerit } from '@/components/kabuk/kabuk-serit'
import { teklifOnayMetni, type TeklifOnayMetni } from './metin'

/**
 * Teklif onay sayfasının konum şeridi (TO3-3): sitenin ortak şeridi (`KabukSerit`); prototipte `serit = { konum: [Anasayfa, Teklifiniz] }`.
 * Masaüstünde "Anasayfa › Teklifiniz" (son öğe bulunulan sayfa, bağlantısız), telefonda "‹ Anasayfa". İstemci ucudur: ölçü (telefon / masaüstü)
 * kabuğun bağlamından (`OlcuBaglam`) okunur. Bu dosya `@/i18n`'i içe almaz: metin `metin` prop'undan gelir (INV-YENI-SITE-SOZLUK-3).
 */
export function TeklifSerit({ metin, anasayfaAdresi }: { metin: TeklifOnayMetni; anasayfaAdresi: string }) {
  const mobil = React.useContext(OlcuBaglam)
  const M = (anahtar: string) => teklifOnayMetni(metin, anahtar)
  const anasayfa = M('tx.e_anasayfa')
  const baslik = M('mo.baslik')
  return (
    <KabukSerit
      mobil={mobil}
      metin={{
        'tx.e_konumN': M('tx.e_konumN'),
        'ds.konum-gizli-seviyeler': M('ds.konum-gizli-seviyeler'),
        'ds.bolumler': M('ds.bolumler'),
        'ds.diger-n': M('ds.diger-n'),
      }}
      konum={[{ ad: anasayfa, href: anasayfaAdresi }, { ad: baslik }]}
      geri={{ ad: anasayfa, href: anasayfaAdresi }}
      sayfaAdi={baslik}
      bolumler={[]}
      {...(mobil ? {} : { style: { marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--bosluk-24))' } })}
    />
  )
}
