import type { ReactNode } from 'react'

import { SettingRow } from '@/components/ds/form/SettingRow'
import { LinkRow } from '@/components/ds/listing/LinkRow'
import type { MagazaAyari } from '@/lib/panel/ayar/magaza-okuma'

import { AyarKabugu, type AyarKirintisi } from './ayar-kabugu'
import { EKRAN_STILI, MagazaAlani, MagazaBolumu } from './magaza-bolum'
import type { MagazaMetni } from './magaza-metin'

/**
 * Panel › Mağaza › Site bilgileri (TSR-263; MA-14, MA-15): SALT OKUNUR. "Sitedeki tanıtım" kartı: kısa tanıtım ve "Site görünümü" satırı. Site görünümü ekranı henüz yok:
 * satır PASİF çizilir (bağlantı değil, "Henüz açık değil"), gizlenmez. "Katalog ve içerik" Ürünler listesine (`katalogAdresi`, panel adresi) gerçek bağlantıdır.
 */

export interface MagazaSiteBilgileriEkraniProps {
  baslik: string
  alt: string
  kirinti?: AyarKirintisi
  sayfa: string
  ayar: MagazaAyari
  /** Panel › Ürünler adresi (`sayfaAdresi(dil, 'urunler')`). */
  katalogAdresi: string
  metin: MagazaMetni
}

export function MagazaSiteBilgileriEkrani({ baslik, alt, kirinti, sayfa, ayar, katalogAdresi, metin }: MagazaSiteBilgileriEkraniProps): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  return (
    <AyarKabugu baslik={baslik} alt={alt} kirinti={kirinti} sayfa={sayfa} metin={metin}>
      <div data-magaza-ekrani="site-bilgileri" style={EKRAN_STILI}>
        <MagazaBolumu kimlik="tanitim" baslik={M('pn.site-tanitim')}>
          <MagazaAlani ilk alan="kisa_tanitim" etiket={M('ma.tanitim')} deger={ayar.kisaTanitim} metin={metin} aciklama={M('ma.tanitim-ac')} />
          <SettingRow ad={M('pn.site-gorunum')} aciklama={M('ma.gorunum-ac')}>
            <span data-pasif="gorunum">{M('pu.henuz-acik-degil')}</span>
          </SettingRow>
        </MagazaBolumu>
        <MagazaBolumu kimlik="katalog" baslik={M('ma.katalog')}>
          <LinkRow ad={M('kt.baslik')} alt={M('kt.kisa')} href={katalogAdresi} ok cizgi="yok" />
        </MagazaBolumu>
      </div>
    </AyarKabugu>
  )
}
