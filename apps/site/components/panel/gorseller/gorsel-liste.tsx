'use client'

import { useRouter } from 'next/navigation'

import type { DataTableHucre } from '@/components/ds/data/DataTable'
import { type ListeBakisi, type ListeEylemi, type ListeSutunu, SunucuListe, type SunucuSeciliDisaAktar } from '@/components/panel/liste'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { altMetniEksikMi, altMetniVarMi, tarihYaz } from '@/lib/panel/gorseller/bicim'
import { type GorselMetni, metinDoldur } from '@/lib/panel/gorseller/metin'
import { ALT_EKSIK, ALT_VAR, type GorselSayimlari, modelAdi, SIRA_MODEL, SIRA_SIRA, SIRA_TARIH, SUZGEC_ALT, SUZGEC_DURUM, SUZGEC_TUR, VARSAYILAN_SIRA } from '@/lib/panel/gorseller/sorgu'
import type { GorselSatiri } from '@/lib/panel/gorseller/tipler'

/**
 * Panel › Mağaza › Görseller liste kipi (URN-386). SALT OKUNUR: yazma yolu yoktur. Ortak liste kalıbının SUNUCU kipiyle çizilir: arama, süzgeçler, sıralama ve
 * sayfa adrestedir; sayfa satırlarını sunucu bileşeni verir (`gorselSayfasi`). Kayıtta OLMAYAN alanlar (kod GR, ad, boyut, etiket, yazı/sayfa kullanımı) için
 * sütun ÇİZİLMEZ. Yükleme, silme, değiştirme ve alt metin düzenleme çizilir ama devre dışıdır ("Henüz açık değil").
 * Görsel hücresi: adres çözülürse küçük resim, çözülemezse BOŞ kutu (adres uydurulmaz). "Kullanım" bugün model bağından türer: `model: <ad>` ve ürün kartı eylemi.
 */

export type GorselListeDurumu = 'tamam' | 'yetkisiz' | 'olculemedi'

export interface GorselListeProps {
  durum: GorselListeDurumu
  satirlar: readonly GorselSatiri[]
  toplam: number
  sayfa: number
  boyut: number
  /** Sayfanın searchParams'ından üretilmiş sorgu (`lk-` + `gorsel`). */
  sorgu: string
  sayimlar: GorselSayimlari
  dil: 'tr' | 'en'
  metin: GorselMetni
  /** "Süzgece uyan N satırın hepsini seç" (URN-435): sunucu eylemi (kimlik eylemi). Verilmezse (ölçüm yolu) düğme çıkmaz. */
  kimlikleriOku?: (sorgu: string) => Promise<KimlikSonucu>
  /** SEÇİLİ görsellerin iz yazan dışa aktarma eylemi (URN-435; dil kart adresi içindir). Verilmezse (ölçüm yolu) seçili dışa aktarma kayıtsız satırda çalışmaz. */
  seciliDisaAktar?: (kimlikler: readonly string[], dil: 'tr' | 'en') => ReturnType<SunucuSeciliDisaAktar<GorselSatiri>>
}

const DURUM_ANAHTARI = { yayinda: 'ic.d-yayinda', taslak: 'ic.d-taslak', arsiv: 'pu.d-arsiv' } as const

export function GorselListe(p: GorselListeProps) {
  const router = useRouter()
  const { metin, dil, kimlikleriOku } = p
  const M = (k: string): string => metin[k] ?? ''
  const yoksa = (v: string | null): DataTableHucre => v ?? { tanimsiz: true }
  const turAdi = (s: GorselSatiri): string => (s.fotoTuru === 'seri' ? M('pu.seri') : M('pu.model'))
  const durumAdi = (s: GorselSatiri): string => M(DURUM_ANAHTARI[s.durum])
  const altHucre = (alt: string | null): DataTableHucre => (altMetniVarMi(alt) ? (alt ?? '') : { rozetler: [{ ad: M('by.yok'), sinif: 'soluk' }] })
  const kullanimYaz = (s: GorselSatiri): string | null => {
    const ad = modelAdi(s, dil)
    return ad === null ? null : metinDoldur(M('gr.kullanim-model'), { ad })
  }
  const kartiAc = (s: GorselSatiri): void => {
    if (s.kartAdresi !== null) router.push(s.kartAdresi)
  }

  const sutunlar: ListeSutunu<GorselSatiri>[] = [
    {
      id: 'gorsel',
      ad: M('ic.b-gorsel'),
      esnek: true,
      siralanir: false,
      metin: (s) => s.dosyaAdi,
      // Önizleme: çözülen adres varsa küçük resim, yoksa boş kutu (uydurma görsel yok).
      hucre: (s) => (s.adres === null ? { ana: s.dosyaAdi, gorselKutu: true } : { ana: s.dosyaAdi, gorsel: s.adres }),
    },
    {
      id: SIRA_MODEL,
      ad: M('pu.model'),
      siralanir: true,
      oncelik: 2,
      metin: (s) => modelAdi(s, dil) ?? '',
      hucre: (s) => {
        const ad = modelAdi(s, dil)
        return ad === null ? { tanimsiz: true } : s.modelKodu === null ? { ana: ad } : { ana: ad, alt: s.modelKodu }
      },
    },
    { id: SUZGEC_TUR, ad: M('pu.tur'), siralanir: false, oncelik: 5, metin: turAdi, hucre: turAdi },
    { id: SIRA_SIRA, ad: M('gr.c-sira'), hiza: 'sag', siralanir: true, oncelik: 6, metin: (s) => String(s.sira), hucre: (s) => String(s.sira) },
    { id: 'alt-tr', ad: M('gk.alt-tr'), siralanir: false, oncelik: 3, metin: (s) => s.altTr ?? '', hucre: (s) => altHucre(s.altTr) },
    { id: 'alt-en', ad: M('gk.alt-en'), siralanir: false, oncelik: 4, metin: (s) => s.altEn ?? '', hucre: (s) => altHucre(s.altEn) },
    {
      id: SUZGEC_DURUM,
      ad: M('pu.durum'),
      siralanir: false,
      oncelik: 7,
      metin: durumAdi,
      hucre: (s): DataTableHucre => (s.durum === 'yayinda' ? durumAdi(s) : { rozetler: [{ ad: durumAdi(s), sinif: 'soluk' }] }),
    },
    {
      id: SIRA_TARIH,
      ad: M('gr.c-tarih'),
      siralanir: true,
      oncelik: 8,
      metin: (s) => tarihYaz(s.olusturma, dil) ?? '',
      hucre: (s) => yoksa(tarihYaz(s.olusturma, dil)),
    },
    {
      id: 'kullanim',
      ad: M('gk.kullanim'),
      siralanir: false,
      oncelik: 9,
      metin: (s) => kullanimYaz(s) ?? '',
      hucre: (s) => yoksa(kullanimYaz(s)),
    },
    // Yalnız süzgeç bloğu için: alt metin eksik / var (tabloda çizilmez).
    { id: SUZGEC_ALT, ad: M('gr.alt-metin'), yalnizSuzgec: true, siralanir: false, metin: (s) => (altMetniEksikMi(s.altTr, s.altEn) ? ALT_EKSIK : ALT_VAR), hucre: () => null },
  ]

  /** Yazma yolu olmayan eylemler: çizilir, devre dışıdır (tıklama bir şey yapmaz). */
  const kapaliEylemler = (): ListeEylemi[] => [
    { ad: M('ak.h-degistir'), disabled: true },
    { ad: M('ma.duzenle'), disabled: true },
    { ad: M('gk.sil'), disabled: true, tehlike: true },
  ]

  const bakis = (s: GorselSatiri): ListeBakisi => {
    const ad = modelAdi(s, dil)
    const YOK = M('by.yok')
    return {
      baslik: s.dosyaAdi,
      alt: ad ?? undefined,
      ozet: [
        [M('pu.model'), ad ?? YOK],
        [M('pu.tur'), turAdi(s)],
        [M('gr.c-sira'), String(s.sira)],
        [M('gk.alt-tr'), altMetniVarMi(s.altTr) ? (s.altTr ?? '') : YOK],
        [M('gk.alt-en'), altMetniVarMi(s.altEn) ? (s.altEn ?? '') : YOK],
        [M('pu.durum'), durumAdi(s)],
        [M('gr.c-tarih'), tarihYaz(s.olusturma, dil) ?? YOK],
      ],
      govde:
        s.adres === null ? (
          <p data-gorsel-onizleme-yok="">{M('gr.onizleme-yok')}</p>
        ) : (
          <img src={s.adres} alt={(dil === 'en' ? s.altEn : s.altTr) ?? ''} loading="lazy" style={{ display: 'block', maxWidth: '100%', maxHeight: '16rem', objectFit: 'contain' }} />
        ),
      eylemler: [
        ...(s.kartAdresi === null ? [] : [{ ad: M('gr.urun-karti'), ana: true, onClick: () => kartiAc(s) }]),
        ...kapaliEylemler(),
      ],
    }
  }

  const satirEylemleri = (s: GorselSatiri): ListeEylemi[] => [
    ...(s.kartAdresi === null ? [] : [{ ad: M('gr.urun-karti'), onClick: () => kartiAc(s) }]),
    ...kapaliEylemler(),
  ]

  const secenek = (deger: string, ad: string, n: number): { deger: string; ad: string; n: number } => ({ deger, ad, n })

  return (
    <SunucuListe<GorselSatiri>
      // Prototipte Görseller'de çoklu seçim yok (kaynak yok); OPS kararına kadar 'kal'.
      secimKurali="kal"
      ad="gorseller"
      etiket={M('pn.gorseller')}
      sutunAnahtar="gorseller"
      sutunlar={sutunlar}
      kimlik={(s) => s.id}
      metin={metin}
      dil={dil}
      sayfaVerisi={{ satirlar: p.satirlar, toplam: p.toplam, sayfa: p.sayfa, boyut: p.boyut }}
      seciliDisaAktar={p.seciliDisaAktar === undefined ? undefined : (kimlikler) => p.seciliDisaAktar?.(kimlikler, dil) ?? Promise.resolve({ ok: false, hata: 'okunamadi' } as const)}
      tumKimlikler={kimlikleriOku === undefined ? undefined : (istek) => kimlikleriOku(istek.sorgu)}
      sorgu={p.sorgu}
      varsayilanSira={VARSAYILAN_SIRA}
      ilkYon="artan"
      aramaYerTutucu={M('gr.ara')}
      bos={M('gr.bos')}
      bosSuzgec={M('gk.sonuc-yok')}
      temizleAd={M('pu.temizle')}
      suzgecSecenekleri={{
        [SUZGEC_TUR]: [secenek('model', M('pu.model'), p.sayimlar.tur.model ?? 0), secenek('seri', M('pu.seri'), p.sayimlar.tur.seri ?? 0)],
        [SUZGEC_ALT]: [secenek(ALT_EKSIK, M('gk.s-eksik'), p.sayimlar.altEksik), secenek(ALT_VAR, M('gr.s-var'), p.sayimlar.altVar)],
        [SUZGEC_DURUM]: [
          secenek('yayinda', M('ic.d-yayinda'), p.sayimlar.durum.yayinda ?? 0),
          secenek('taslak', M('ic.d-taslak'), p.sayimlar.durum.taslak ?? 0),
          secenek('arsiv', M('pu.d-arsiv'), p.sayimlar.durum.arsiv ?? 0),
        ],
      }}
      suzgecBasliklari={{ [SUZGEC_TUR]: M('pu.tur'), [SUZGEC_ALT]: M('gr.alt-metin'), [SUZGEC_DURUM]: M('pu.durum') }}
      satirDurumu={(s) => ({ soluk: s.durum !== 'yayinda' })}
      bakis={bakis}
      satirEylemleri={satirEylemleri}
      onSatir={kartiAc}
      yuklenme={p.durum === 'yetkisiz' ? 'yetkisiz' : p.durum === 'olculemedi' ? 'hata' : 'hazir'}
      onYenidenDene={() => router.refresh()}
    />
  )
}
