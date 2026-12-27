import type { ReactNode } from 'react'

import { SettingRow } from '@/components/ds/form/SettingRow'
import type { MagazaAyari } from '@/lib/panel/ayar/magaza-okuma'

import { AyarKabugu, type AyarKirintisi } from './ayar-kabugu'
import { EKRAN_STILI, MagazaAlani, MagazaBolumu } from './magaza-bolum'
import type { MagazaMetni } from './magaza-metin'

/**
 * Panel › Mağaza › Yasal ve arama motoru (TSR-263; MA-16): SALT OKUNUR. Site başlığı ve arama motoru açıklaması karakter sayısıyla; "Yasal metinler" üç satırdır ve her
 * satırdaki "Sitede gör ↗" bağlantısı müşterinin gördüğü sayfayı YENİ SEKMEDE açar (düzenleyici yok). Adresler çağıranda `rotaAdresi` ile üretilir (elle `/tr/` yazılmaz);
 * adresi üretilemeyen (rota anahtarı ya da o dilde sayfa yok) satır çizilmez.
 */

export interface YasalAdresleri {
  kvkk: string | null
  mesafeli: string | null
  iade: string | null
}

export interface MagazaYasalEkraniProps {
  baslik: string
  alt: string
  kirinti?: AyarKirintisi
  sayfa: string
  ayar: MagazaAyari
  adresler: YasalAdresleri
  metin: MagazaMetni
}

/** Karakter sayısı: kod noktası (veritabanı kısıtı da `char_length` sayar), UTF-16 birimi değil. */
const karakterSayisi = (d: string): number => Array.from(d).length

export function MagazaYasalEkrani({ baslik, alt, kirinti, sayfa, ayar, adresler, metin }: MagazaYasalEkraniProps): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const sayac = (d: string | null): string | undefined => (d === null ? undefined : M('ma.karakter').replace('{n}', String(karakterSayisi(d))))
  const metinler = [
    { alan: 'kvkk', ad: M('ma.kvkk'), adres: adresler.kvkk },
    { alan: 'mesafeli', ad: M('ma.mesafeli'), adres: adresler.mesafeli },
    { alan: 'iade', ad: M('ma.iade'), adres: adresler.iade },
  ].flatMap((m) => (m.adres === null ? [] : [{ ...m, adres: m.adres }]))
  return (
    <AyarKabugu baslik={baslik} alt={alt} kirinti={kirinti} sayfa={sayfa} metin={metin}>
      <div data-magaza-ekrani="yasal" style={EKRAN_STILI}>
        <MagazaBolumu kimlik="arama" ad={baslik}>
          <MagazaAlani ilk alan="site_basligi" etiket={M('ma.seo-baslik')} deger={ayar.siteBasligi} metin={metin} aciklama={sayac(ayar.siteBasligi)} />
          <MagazaAlani
            alan="arama_aciklamasi"
            etiket={M('ma.seo-aciklama')}
            deger={ayar.aramaAciklamasi}
            metin={metin}
            aciklama={[M('ma.seo-ac'), sayac(ayar.aramaAciklamasi)].filter((p): p is string => p !== undefined && p !== '').join(' · ')}
          />
        </MagazaBolumu>
        <MagazaBolumu kimlik="yasal" baslik={M('ma.metinler')} altBaslik>
          {metinler.map((m, sira) => (
            <SettingRow key={m.alan} ad={m.ad} ilk={sira === 0}>
              <a data-yasal-baglanti={m.alan} href={m.adres} target="_blank" rel="noopener noreferrer" aria-label={`${M('pk.sitede-gor')}: ${m.ad}`}>
                {M('pk.sitede-gor')}
                <span aria-hidden="true">{' ↗'}</span>
              </a>
            </SettingRow>
          ))}
        </MagazaBolumu>
      </div>
    </AyarKabugu>
  )
}
