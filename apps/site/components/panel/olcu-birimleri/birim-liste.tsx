'use client'

import { useRouter } from 'next/navigation'

import { type ListeSutunu, SunucuListe } from '@/components/panel/liste'
import { metinDoldur } from '@/components/panel/liste/metin'
import type { BirimMetni } from '@/lib/panel/olcu-birimleri/metin'
import { BIRIM_BOYUT, gorunenBirimAdi, SIRA_AD, SIRA_KOD, SIRA_PASIF, SIRA_TAM, VARSAYILAN_SIRA } from '@/lib/panel/olcu-birimleri/sorgu'
import type { BirimSatiri } from '@/lib/panel/olcu-birimleri/tipler'

/**
 * Panel › Ölçü birimleri tablosu (URN-389; prototip Ortak listeler › Ölçü birimleri). SALT OKUNUR: ekle, ad düzenle, tam sayı işareti, pasife al ve sil yoktur
 * (arka uç açılınca ayrı iş). Ortak liste kalıbının SUNUCU kipiyle çizilir: arama, sıralama ve sayfa (50) adrestedir (`lk-` parametreleri); sayfa satırlarını sunucu
 * bileşeni verir. Sütunlar: Kod, Ad (altında kullanım: "N kayıtta kullanılıyor" ya da "Kullanılmıyor"), Tam sayı ve Pasif (işaretliyse rozet). Pasif satır soluk çizilir.
 * Satırda tabloda görünenden başka ayrıntı olmadığı için hızlı bakış kapalıdır. Süzgeç yoktur (beş küçük sütun).
 */

export type BirimListeDurumu = 'tamam' | 'bos' | 'yetkisiz' | 'olculemedi'

export interface BirimListeProps {
  durum: BirimListeDurumu
  satirlar: readonly BirimSatiri[]
  toplam: number
  sayfa: number
  boyut?: number
  /** Sayfanın searchParams'ından üretilmiş `lk-` sorgusu. */
  sorgu: string
  dil: 'tr' | 'en'
  metin: BirimMetni
}

export function BirimListe(p: BirimListeProps) {
  const router = useRouter()
  const { metin, dil } = p
  const M = (k: string): string => metin[k] ?? ''
  const kullanimYazisi = (s: BirimSatiri): string => (s.kullanim > 0 ? metinDoldur(M('ol.kullanimda-n'), { n: s.kullanim }) : M('ol.kullanilmiyor'))

  const sutunlar: ListeSutunu<BirimSatiri>[] = [
    { id: SIRA_KOD, ad: M('ol.c-kod'), siralanir: true, metin: (s) => s.kod, hucre: (s) => s.kod },
    {
      id: SIRA_AD,
      ad: M('ol.c-ad'),
      esnek: true,
      siralanir: true,
      metin: (s) => `${gorunenBirimAdi(s, dil)} ${kullanimYazisi(s)}`,
      hucre: (s) => ({ ana: gorunenBirimAdi(s, dil), alt: kullanimYazisi(s) }),
    },
    {
      id: SIRA_TAM,
      ad: M('st.bi-tam'),
      siralanir: true,
      oncelik: 2,
      metin: (s) => (s.tamSayi ? M('st.bi-tam') : ''),
      hucre: (s) => (s.tamSayi ? { rozetler: [{ ad: M('st.bi-tam'), sinif: 'nesnel' }] } : null),
    },
    {
      id: SIRA_PASIF,
      ad: M('ol.pasif'),
      siralanir: true,
      oncelik: 3,
      metin: (s) => (s.pasif ? M('ol.pasif') : ''),
      hucre: (s) => (s.pasif ? { rozetler: [{ ad: M('ol.pasif'), sinif: 'soluk' }] } : null),
    },
  ]

  return (
    <SunucuListe<BirimSatiri>
      ad="olcu-birimleri"
      etiket={M('pn.k-birim')}
      sutunAnahtar="olcu-birimleri"
      sutunlar={sutunlar}
      kimlik={(s) => s.id}
      metin={metin}
      dil={dil}
      sayfaVerisi={{ satirlar: p.satirlar, toplam: p.toplam, sayfa: p.sayfa, boyut: p.boyut ?? BIRIM_BOYUT }}
      sorgu={p.sorgu}
      varsayilanSira={VARSAYILAN_SIRA}
      ilkYon="artan"
      aramaYerTutucu={M('t.ara-2')}
      bos={M('ol.bos')}
      temizleAd={M('pu.temizle')}
      satirDurumu={(s) => (s.pasif ? { soluk: true } : {})}
      kapat={{ bakis: 'Satırda tabloda görünenden başka ayrıntı yok.' }}
      yuklenme={p.durum === 'yetkisiz' ? 'yetkisiz' : p.durum === 'olculemedi' ? 'hata' : 'hazir'}
      onYenidenDene={() => router.refresh()}
    />
  )
}
