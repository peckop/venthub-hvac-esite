'use client'

import { usePathname, useRouter } from 'next/navigation'

import type { DataTableHucre } from '@/components/ds/data/DataTable'
import { type ListeBakisi, type ListeEylemi, type ListeSutunu, SunucuListe, type SunucuSeciliDisaAktar } from '@/components/panel/liste'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { URUN_SIRA_AD, URUN_SUZGEC_DURUM } from '@/lib/panel/urunler/esleme'
import { seriModelleriSorgusu, siteKipiMi } from '@/lib/panel/urunler/seri-esleme'
import type { SeriSatiri } from '@/lib/panel/urunler/seri-tipler'

import type { UrunMetni } from './metin'
import { SeviyeAnahtari } from './seviye-anahtari'

/**
 * Panel › Ürünler › Seri seviyesi (URN-380; şartname UR-1, UR-4, UR-8, UR-10, UR-14). SALT OKUNUR: yazma yolu yoktur.
 * Ortak liste kalıbının SUNUCU kipiyle çizilir: arama, Durum süzgeci, sıralama (yalnız Ad) ve sayfa adrestedir; veri sayfa başına `katalog_aile`'den gelir.
 * Verisi olmayan alan ÇİZİLMEZ ve "Henüz açık değil" hücresi de konmaz: öne çıkan, gizli/üst gizli, fotoğrafsız, fiyat aralığı, toplam stok, Marka/Tür süzgeci
 * ve "Sitede gizle / Öne çıkar" menü satırları bu işte yoktur (seri düzeyinde kaynak ya da arka uç yok; ayrıntı PR notunda).
 * Seri adı UZUN addır (`ad_tr` / `ad_en`). Durum rozeti durumun kendisidir ("Taslak", "Arşiv"); yayındaki seride rozet yoktur ve "Gizli" hiçbir yerde yazılmaz.
 * Satır açma (UR-10): çift tık, Enter ya da satır menüsü "Modelleri" → modellere iniş (`router.push`, geri tuşu seri listesine döner).
 */

export type SeriListeDurumu = 'tamam' | 'bos' | 'yetkisiz' | 'olculemedi'

export interface SeriListeProps {
  durum: SeriListeDurumu
  satirlar: readonly SeriSatiri[]
  toplam: number
  sayfa: number
  boyut: number
  /** Sayfanın searchParams'ından üretilmiş sorgu (`seviye=seri` dahil): adres yazımı `seviye`yi korur. */
  sorgu: string
  dil: 'tr' | 'en'
  metin: UrunMetni
  /** Seri · Model hapının adresleri (araç çubuğunda arama ve süzgeçlerle aynı satır); adres tabanı çağıranındır. */
  seviyeAdresleri: Readonly<Record<'seri' | 'model', string>>
  /** "Süzgece uyan N satırın hepsini seç" (URN-435): sunucu eylemi (kimlik eylemi). Verilmezse (ölçüm yolu) düğme çıkmaz. */
  kimlikleriOku?: (sorgu: string, dil: string) => Promise<KimlikSonucu>
  /** SEÇİLİ serilerin iz yazan dışa aktarma eylemi (URN-435). Verilmezse (ölçüm yolu) seçili dışa aktarma kayıtsız satırda çalışmaz. */
  seciliDisaAktar?: SunucuSeciliDisaAktar<SeriSatiri>
}

const adiYaz = (k: SeriSatiri, dil: 'tr' | 'en'): string => (dil === 'en' ? (k.adEn ?? k.adTr) : k.adTr)
const turYaz = (k: SeriSatiri, dil: 'tr' | 'en'): string | null => (dil === 'en' ? (k.turAdEn ?? k.turAdTr) : k.turAdTr)

/** Durum süzgeci seçenekleri (Seri'de geçerli tek süzgeç). */
const DURUM_SECENEKLERI = [
  { deger: 'yayinda', anahtar: 'ic.d-yayinda' },
  { deger: 'taslak', anahtar: 'ic.d-taslak' },
  { deger: 'arsiv', anahtar: 'pu.d-arsiv' },
] as const

export function SeriListe(p: SeriListeProps) {
  const router = useRouter()
  const yol = usePathname()
  const { metin, dil, kimlikleriOku } = p
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')

  /** Durum rozeti: yalnız yayında olmayan seride (UR-9; Taslak/Arşiv durumun kendisidir). */
  const rozetAdi = (k: SeriSatiri): string | null => (k.durum === 'taslak' ? M('ic.d-taslak') : k.durum === 'arsiv' ? M('pu.d-arsiv') : null)
  const durumSutunuVar = p.satirlar.some((k) => rozetAdi(k) !== null)
  const yoksa = (v: string | null): DataTableHucre => v ?? { tanimsiz: true }
  const modelleriAc = (k: SeriSatiri): void => router.push(`${yol}?${seriModelleriSorgusu(k.id, siteKipiMi(p.sorgu))}`)

  const sutunlar: ListeSutunu<SeriSatiri>[] = [
    {
      id: URUN_SIRA_AD,
      ad: M('pu.seri'),
      esnek: true,
      siralanir: true,
      metin: (k) => adiYaz(k, dil),
      // Prototip UR-8 (Seri kipi): ana = seri adı, alt = marka (marka yoksa alt satır yok; uydurma kod yazılmaz).
      hucre: (k) => (k.markaAd === null ? { ana: adiYaz(k, dil) } : { ana: adiYaz(k, dil), alt: k.markaAd }),
    },
    // UR-8: Marka sütunu varsayılan GİZLİ; "Sütunlar" panelinden eklenir.
    { id: 'marka', ad: M('pu.c-marka'), siralanir: false, varsayilanGizli: true, oncelik: 9, metin: (k) => k.markaAd ?? '', hucre: (k) => yoksa(k.markaAd) },
    { id: 'tur', ad: M('pu.tur'), siralanir: false, oncelik: 5, metin: (k) => turYaz(k, dil) ?? '', hucre: (k) => yoksa(turYaz(k, dil)) },
    { id: 'model-sayisi', ad: M('pu.model-n'), hiza: 'sag', siralanir: false, oncelik: 3, metin: (k) => String(k.modelSayisi), hucre: (k) => String(k.modelSayisi) },
    ...(durumSutunuVar
      ? [
          {
            id: URUN_SUZGEC_DURUM,
            ad: M('pu.durum'),
            siralanir: false,
            oncelik: 4,
            metin: (k: SeriSatiri) => rozetAdi(k) ?? '',
            hucre: (k: SeriSatiri): DataTableHucre => {
              const ad = rozetAdi(k)
              return { rozetler: ad === null ? [] : [{ ad, sinif: 'soluk' }] }
            },
          },
        ]
      : []),
  ]

  const bakis = (k: SeriSatiri): ListeBakisi => ({
    baslik: adiYaz(k, dil),
    alt: k.markaAd ?? undefined,
    // Boş özet satırı yerinde "Henüz açık değil" yazılır (H D-9): RecordPeek'in "–" gizlemesi uygulanmaz.
    ozet: [
      [M('pu.tur'), turYaz(k, dil) ?? HAD],
      [M('pu.model-n'), String(k.modelSayisi)],
    ],
    eylemler: [{ ad: M('pu.modelleri'), ana: true, onClick: () => modelleriAc(k) }],
  })

  const satirEylemleri = (k: SeriSatiri): ListeEylemi[] => [{ ad: M('pu.modelleri'), onClick: () => modelleriAc(k) }]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <SunucuListe<SeriSatiri>
        // Prototip urunler-mantik `yaz`: arama, süzgeç, sayfa ve seviye değişince `secili: []`, sıralama düşürmez (satır no ölçülemedi).
        secimKurali="dusur"
        ad="seriler"
        etiket={M('pn.seriler')}
        sutunAnahtar="urunler-seri"
        sutunlar={sutunlar}
        kimlik={(k) => k.id}
        metin={metin}
        dil={dil}
        sayfaVerisi={{ satirlar: p.satirlar, toplam: p.toplam, sayfa: p.sayfa, boyut: p.boyut }}
        sorgu={p.sorgu}
        seciliDisaAktar={p.seciliDisaAktar}
        tumKimlikler={kimlikleriOku === undefined ? undefined : (istek) => kimlikleriOku(istek.sorgu, dil)}
        varsayilanSira={{ id: URUN_SIRA_AD, yon: 'artan' }}
        ilkYon="artan"
        aramaYerTutucu={M('pu.ara-seri')}
        // `pu.seri-yok` sözlükte (site-ek.ts); sözlük boş dönerse yedek `pu.bos`.
        bos={M('pu.seri-yok') !== '' ? M('pu.seri-yok') : M('pu.bos')}
        bosSuzgec={M('pu.bos')}
        temizleAd={M('pu.temizle')}
        suzgecYeri="arac"
        suzgecSecenekleri={{ [URUN_SUZGEC_DURUM]: DURUM_SECENEKLERI.map((s) => ({ deger: s.deger, ad: M(s.anahtar) })) }}
        suzgecBasliklari={{ [URUN_SUZGEC_DURUM]: M('pu.durum') }}
        aracOnu={<SeviyeAnahtari seviye="seri" adresler={p.seviyeAdresleri} metin={metin} />}
        satirDurumu={(k) => ({ soluk: k.durum !== 'yayinda' })}
        bakis={bakis}
        satirEylemleri={satirEylemleri}
        onSatir={modelleriAc}
        yuklenme={p.durum === 'yetkisiz' ? 'yetkisiz' : p.durum === 'olculemedi' ? 'hata' : 'hazir'}
        onYenidenDene={() => router.refresh()}
      />
    </div>
  )
}
