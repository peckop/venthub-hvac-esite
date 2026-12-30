'use client'

import { useRouter } from 'next/navigation'

import type { DataTableHucre } from '@/components/ds/data/DataTable'
import type { FilterRailBlok } from '@/components/ds/listing/FilterRail'
import { type ListeBakisi, type ListeEylemi, type ListeSutunu, SunucuListe } from '@/components/panel/liste'
import { fiyatMetinleri } from '@/lib/panel/fiyatlar/birlestir'
import type { FiyatDurumu, FiyatSatiri } from '@/lib/panel/fiyatlar/tipler'
import { urunKartiAdresi } from '@/lib/panel/adres'
import { URUN_SIRA_AD, URUN_SUZGEC_DURUM, URUN_SUZGEC_SERI, URUN_SERI_OKUNAMADI } from '@/lib/panel/urunler/esleme'
import type { SeriSecenegi } from '@/lib/panel/urunler/tipler'

import type { FiyatMetni } from './metin'

/**
 * Panel › Fiyatlar model tablosu (URN-376; şartname FY-4..FY-7, FY-12, D-1). Ürünler'in ortak liste kalıbı SUNUCU kipidir (`SunucuListe`):
 * arama, süzgeç, sıralama ve sayfa adrestedir (`lk-`), model satırları `katalog_panel_model_liste` RPC'sinden sayfa başına gelir.
 * HESAP YOK: Fiyat hücresi kayıttaki net / kdv_orani / brut'ü olduğu gibi yazar; para birimi simgesi kaydın kendisinden gelir.
 * "Sitede" (D-1, OPS kararı 24 Aralık): teklif modu açık modelde "Yalnız teklif"; kapalıda kaydın `brut` tutarı (KDV dahil) — kaydında brut yoksa "—".
 * Üç durum ayrı yazılır: fiyat kaydı yok → "Fiyatsız"; fiyatlar okunamadı → "Liste okunamadı."; yetkisiz → "Bu listeyi görme yetkiniz yok."
 * Yazma yok: Fiyatı düzenle, Kampanya, alış/maliyet/marj ve süzgeçlerden fiyat verisine dayananlar devre dışı ve "Henüz açık değil" der.
 */

export type FiyatListeDurumu = 'tamam' | 'bos' | 'yetkisiz' | 'olculemedi'

export interface FiyatListeProps {
  /** Model satırlarının (RPC) durumu. */
  durum: FiyatListeDurumu
  /** Fiyat kayıtlarının durumu: satırlar hazır ama fiyatlar okunamadıysa hücreler "Fiyatsız" değil "okunamadı" yazar. */
  fiyatDurumu: FiyatDurumu
  satirlar: readonly FiyatSatiri[]
  toplam: number
  sayfa: number
  boyut: number
  sorgu: string
  seriler: readonly SeriSecenegi[]
  seriDurumu: 'tamam' | 'olculemedi'
  dil: 'tr' | 'en'
  metin: FiyatMetni
}

const DURUM_ADI: Readonly<Record<FiyatSatiri['durum'], string>> = { yayinda: 'pu.d-gorunur', taslak: 'pu.d-gizli', arsiv: 'pu.d-arsiv' }

const adiYaz = (k: FiyatSatiri, dil: 'tr' | 'en'): string => (dil === 'en' ? (k.adEn ?? k.adTr) : k.adTr)

export function FiyatListe(p: FiyatListeProps) {
  const router = useRouter()
  const { metin, dil } = p
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const durumMetni = (): string => (p.fiyatDurumu === 'yetkisiz' ? M('liste.yetkisiz') : M('liste.okunamadi'))

  /** Fiyat sütunu: net tutarlar (kayıtların hepsi, kendi para biriminde); altında liste · KDV · KDV dahil tutar. */
  const fiyatYazilari = (k: FiyatSatiri): { ana: string; alt: string } | null => {
    if (k.fiyatlar.length === 0) return null
    const parcalar = k.fiyatlar.map((f) => ({ f, y: fiyatMetinleri(f, dil) }))
    return {
      ana: parcalar.map(({ y }) => y.net).join(' · '),
      alt: parcalar.map(({ f, y }) => [f.listeKodu, y.kdv, y.brut === null ? '' : `${y.brut} ${M('pf.kdv-dahil')}`].filter((x): x is string => x !== null && x !== '').join(' · ')).join(' | '),
    }
  }

  const fiyatHucresi = (k: FiyatSatiri): DataTableHucre => {
    if (p.fiyatDurumu !== 'tamam') return { iki: true, ana: durumMetni() }
    const y = fiyatYazilari(k)
    return y === null ? { iki: true, ana: M('pf.r-yok') } : { iki: true, ana: y.ana, alt: y.alt }
  }

  /** Sitede sütunu (D-1): teklif modu açıkken fiyat yerine "Yalnız teklif". Satırda fiyat kaydı yoksa tanımsız. */
  const sitedeHucresi = (k: FiyatSatiri): DataTableHucre => {
    if (k.teklifModu) return { iki: true, ana: M('t.yalniz-teklif') }
    if (p.fiyatDurumu !== 'tamam' || k.fiyatlar.length === 0) return { tanimsiz: true }
    const brutlar = k.fiyatlar.map((f) => fiyatMetinleri(f, dil).brut).filter((b): b is string => b !== null)
    return brutlar.length === 0 ? { iki: true, ana: '—', ipucu: HAD } : { iki: true, ana: brutlar.join(' · '), alt: M('pf.kdv-dahil') }
  }

  /** Alış, maliyet, marj: veritabanında kolon YOK (şartname E); sütun yerinde, değer "—", ipucu "Henüz açık değil". Hiçbir koşulda değer üretilmez. */
  const kolonYok: DataTableHucre = { iki: true, ana: '—', ipucu: HAD }

  const sutunlar: ListeSutunu<FiyatSatiri>[] = [
    {
      id: URUN_SIRA_AD,
      ad: M('pu.model'),
      esnek: true,
      siralanir: true,
      metin: (k) => adiYaz(k, dil),
      hucre: (k) => ({ ana: adiYaz(k, dil), alt: [k.modelKodu ?? k.sku, k.markaAd, k.durum === 'yayinda' ? null : M(DURUM_ADI[k.durum])].filter((x): x is string => x !== null && x !== '').join(' · ') }),
    },
    { id: 'fiyat', ad: M('pf.fiyat'), hiza: 'sag', siralanir: false, metin: (k) => fiyatYazilari(k)?.ana ?? '', hucre: fiyatHucresi },
    { id: 'sitede', ad: M('pf.sitede'), hiza: 'sag', siralanir: false, metin: (k) => (k.teklifModu ? M('t.yalniz-teklif') : ''), hucre: sitedeHucresi },
    { id: 'alis', ad: M('tk.kb-alis'), hiza: 'sag', siralanir: false, varsayilanGizli: true, kartGizle: true, oncelik: 9, metin: () => '', hucre: () => kolonYok },
    { id: 'maliyet', ad: M('tt.maliyet'), hiza: 'sag', siralanir: false, varsayilanGizli: true, kartGizle: true, oncelik: 9, metin: () => '', hucre: () => kolonYok },
    { id: 'marj', ad: M('pk.o-marj'), hiza: 'sag', siralanir: false, varsayilanGizli: true, kartGizle: true, oncelik: 9, metin: () => '', hucre: () => kolonYok },
  ]

  const bakis = (k: FiyatSatiri): ListeBakisi => {
    const fiyatSatirlari: Array<[string, string]> =
      p.fiyatDurumu !== 'tamam'
        ? [[M('pf.fiyat'), durumMetni()]]
        : k.fiyatlar.length === 0
          ? [[M('pf.fiyat'), M('pf.r-yok')]]
          : k.fiyatlar.map((f): [string, string] => {
              const y = fiyatMetinleri(f, dil)
              return [[f.listeKodu, f.paraBirimi].filter((x): x is string => x !== null).join(' · '), [y.net, y.kdv, y.brut === null ? '' : `${y.brut} ${M('pf.kdv-dahil')}`].filter((x) => x !== '').join(' · ')]
            })
    return {
      baslik: adiYaz(k, dil),
      alt: [k.modelKodu ?? k.sku, k.aileAdTr].filter((x): x is string => x !== null && x !== '').join(' · '),
      ozet: [...fiyatSatirlari, [M('pf.sitede'), k.teklifModu ? M('t.yalniz-teklif') : M(DURUM_ADI[k.durum])]],
      eylemler: [
        { ad: `${M('pf.duzenle')} · ${HAD}`, disabled: true },
        { ad: M('pn.ac'), onClick: () => router.push(urunKartiAdresi(dil, k.sku)) },
      ],
    }
  }

  const satirEylemleri = (k: FiyatSatiri): ListeEylemi[] => [
    { ad: M('pn.ac'), onClick: () => router.push(urunKartiAdresi(dil, k.sku)) },
    { ad: `${M('pf.duzenle')} · ${HAD}`, disabled: true },
    { ad: `${M('pf.kampanya')} · ${HAD}`, disabled: true },
  ]

  /** Fiyat verisine ya da yazma yoluna dayanan süzgeç ve eylem blokları: çizilir, öğesi devre dışı (arka ucu yok). */
  const yokBlok = (baslik: string): FilterRailBlok => ({ baslik, ogeler: [{ ad: HAD, disabled: true }] })
  const ekBloklar: FilterRailBlok[] = [
    yokBlok(M('pf.guncel')),
    yokBlok(M('pf.para')),
    yokBlok(M('pu.durum')),
    yokBlok(M('lt.gorunum-kaydet')),
    yokBlok(M('lk.acilis')),
    yokBlok(M('pu.grup')),
    yokBlok(M('pu.tur')),
    yokBlok(M('pu.marka')),
  ]

  const suzgecSecenekleri = {
    [URUN_SUZGEC_DURUM]: [
      { deger: 'yayinda', ad: M('pu.d-gorunur') },
      { deger: 'taslak', ad: M('pu.d-gizli') },
      { deger: 'arsiv', ad: M('pu.d-arsiv') },
    ],
    [URUN_SUZGEC_SERI]: p.seriDurumu === 'olculemedi' ? [{ deger: URUN_SERI_OKUNAMADI, ad: HAD }] : p.seriler.map((s) => ({ deger: s.deger, ad: s.ad })),
  }

  return (
    <SunucuListe<FiyatSatiri>
      // Prototip panel-fiyatlar (satış paneli) `yaz`: süzgeç ve sayfa değişince `secili: []`, sıralama düşürmez (satır no ölçülemedi).
      secimKurali="dusur"
      ad="fiyatlar"
      etiket={M('pn.fiyatlar')}
      sutunAnahtar="fiyatlar-model"
      sutunlar={sutunlar}
      kimlik={(k) => k.id}
      metin={metin}
      dil={dil}
      sayfaVerisi={{ satirlar: p.satirlar, toplam: p.toplam, sayfa: p.sayfa, boyut: p.boyut }}
      sorgu={p.sorgu}
      secilemezDegerler={[URUN_SERI_OKUNAMADI]}
      varsayilanSira={{ id: URUN_SIRA_AD, yon: 'artan' }}
      ilkYon="artan"
      aramaYerTutucu={M('pu.ara-model')}
      bos={M('pu.bos')}
      bosSuzgec={M('pu.bos')}
      temizleAd={M('pu.temizle')}
      tabloYerine={p.durum === 'bos' ? <p>{M('pf.g-bos')}</p> : undefined}
      kapat={{ disaAktar: 'Sunucu kipinde dosya yalnız iz yazan dışa aktarma yuvasından verilir (ALT-476); bu ekranda yuva yok' }}
      suzgecYeri="arac"
      suzgecSecenekleri={suzgecSecenekleri}
      suzgecBasliklari={{ [URUN_SUZGEC_DURUM]: M('pf.gorunurluk'), [URUN_SUZGEC_SERI]: M('pu.seri') }}
      ekBloklar={ekBloklar}
      topluEylemler={[
        { ad: `${M('pf.duzenle')} · ${HAD}`, disabled: true, onClick: () => undefined },
        { ad: `${M('pf.kampanya')} · ${HAD}`, disabled: true, onClick: () => undefined },
      ]}
      satirDurumu={(k) => ({ soluk: k.durum !== 'yayinda' || (p.fiyatDurumu === 'tamam' && k.fiyatlar.length === 0) })}
      bakis={bakis}
      satirEylemleri={satirEylemleri}
      yuklenme={p.durum === 'yetkisiz' ? 'yetkisiz' : p.durum === 'olculemedi' ? 'hata' : 'hazir'}
      onYenidenDene={() => router.refresh()}
    />
  )
}
