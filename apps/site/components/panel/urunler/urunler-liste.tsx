'use client'

import { usePathname, useRouter } from 'next/navigation'
import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import type { DataTableHucre } from '@/components/ds/data/DataTable'
import type { FilterRailBlok } from '@/components/ds/listing/FilterRail'
import type { ListToolbarSuzgec } from '@/components/ds/listing/ListToolbar'
import { type ListeBakisi, type ListeEylemi, type ListeSutunu,SunucuListe } from '@/components/panel/liste'
import { metinDoldur } from '@/components/panel/liste/metin'
import { urunKartiAdresi } from '@/lib/panel/adres'
import { adresiOku, adresiYaz } from '@/lib/panel/liste/adres'
import { type KategoriAgaci, suzgecDegistir, type SuzgecAlani } from '@/lib/panel/urunler/agac'
import { fiyatYaz, kdvYaz, stokYaz } from '@/lib/panel/urunler/bicim'
import { barkodYaz, gorselAdresiYaz, kritikStokYaz, turAdiYaz, yeniAlanVarMi } from '@/lib/panel/urunler/hucre'
import { URUN_FOTOSUZ, URUN_SERI_OKUNAMADI, URUN_SIRA_AD, URUN_SUZGEC_DURUM, URUN_SUZGEC_SERI } from '@/lib/panel/urunler/esleme'
import { siteKipiMi } from '@/lib/panel/urunler/seri-esleme'
import type { SeriSecenegi, UrunSatiri } from '@/lib/panel/urunler/tipler'

import type { UrunMetni } from './metin'
import { SeviyeSecici } from './seviye-secici'
import { aracSuzgeciOlarak, suzgecBloklari } from './suzgec-bloklari'

/**
 * Panel › Ürünler listesi (TSR-259, D1a okuma; şartname UL-1..UL-92). Ortak panel liste kalıbının SUNUCU kipiyle çizilir
 * (`components/panel/liste`): arama, süzgeç, sıralama ve sayfa adrestedir (`lk-` parametreleri), veri sayfa başına RPC'den gelir.
 * HİÇBİR yazma yolu yoktur: arka ucu olmayan her öğe prototipteki yerinde devre dışı ve "Henüz açık değil" (`pu.henuz-acik-degil`) çizilir.
 * Verisi olmayan alanda uydurma değer yoktur: Tür, Birim, Barkod, Kritik stok, Teslim süresi ve Maliyet sütunları RPC'de olmadığı için
 * soluk "Henüz açık değil" (Maliyet: "—") hücresidir ve kart görünümünde hiç yazılmaz (`kartGizle`). Küçük resim kutusu (UL-10) görsel
 * adresi RPC'den gelene dek boş çizilir. "Mağazanın" ve "Üst gizli/Gizli" rozetleri (UL-30, UL-31) veri gelene dek ÇİZİLMEZ.
 */

export type UrunListeDurumu = 'tamam' | 'bos' | 'yetkisiz' | 'olculemedi'

export interface UrunlerListeProps {
  durum: UrunListeDurumu
  satirlar: readonly UrunSatiri[]
  toplam: number
  sayfa: number
  boyut: number
  /** Sayfanın searchParams'ından üretilmiş sorgu: `lk-` parametreleri + `seviye` ve `gelis` (seviye geçişi ve adres yazımı bunları korur). */
  sorgu: string
  seriler: readonly SeriSecenegi[]
  /** `olculemedi`: seri okuması hata verdi; Seri süzgeç düğmesi kaybolmaz, "Henüz açık değil" seçeneğiyle kalır. */
  seriDurumu: 'tamam' | 'olculemedi'
  dil: 'tr' | 'en'
  metin: UrunMetni
  /**
   * Süzgeç ağacı (ALT-442 A3, `katalog_panel_kategori_agaci`). `null` ya da verilmedi: Grup, Tür, Marka ve Stok blokları bugünkü "Henüz açık değil" gövdesinde kalır.
   * Sayfa bu prop'u #3807 sonrası (`SUZGEC_RPC_HAZIR`) bağlar.
   */
  agac?: KategoriAgaci | null
  /**
   * Alt durum şeridi özeti ("N model · G gizli · süzgeçte B", `pu.ozet-model`): N süzgeçsiz toplam model, G gizli (taslak ve arşiv) model sayısıdır.
   * `katalog_panel_model_liste` bu iki sayıyı bugün DÖNDÜRMEZ (`toplam` süzgeçlidir); sayfa RPC'den alana dek verilmez ve şerit `{n} kayıt` yazar. Uydurma sayı yazılmaz.
   */
  ozet?: { toplam: number; gizli: number }
}

/** Prototip sütun genişlikleri (1366 ölçümü): Seri 280, Model ~275; token toplamı (arbitrary değer yok). Tür ve Durum kalanı paylaşır. */
const SERI_GENISLIK = 'calc(var(--kolon-dar) + var(--bosluk-40))'
const MODEL_GENISLIK = 'calc(var(--kolon-kart) - var(--bosluk-24))'

const DURUM_ADI: Readonly<Record<UrunSatiri['durum'], string>> = { yayinda: 'pu.d-gorunur', taslak: 'pu.d-gizli', arsiv: 'pu.d-arsiv' }

type Rozet = { ad: string; sinif?: 'nesnel' | 'hukum' | 'soluk' | 'tehlike' }

const adiYaz = (k: UrunSatiri, dil: 'tr' | 'en'): string => (dil === 'en' ? (k.adEn ?? k.adTr) : k.adTr)

/** Boş katalog başlangıç kartları (UL-88, UR-15): başlık, açıklama ve düğme anahtarları (çakışan prototip anahtarları mevcut adlara bağlıdır). */
const BASLANGIC_KARTLARI = [
  { kart: 'urun-yeni', baslik: 'bk.k-urun-yeni', alt: 'bk.k-urun-yeni-m', dugme: 'tk.hizli' },
  { kart: 'aktar-stok', baslik: 'bk.k-aktar-stok', alt: 'bk.k-aktar-stok-m', dugme: 'pu.ice' },
  { kart: 'fiyatlar', baslik: 'bk.k-fiyatlar', alt: 'bk.k-fiyatlar-m', dugme: 'bk.k-fiyatlar-d' },
] as const

export function UrunlerListe(p: UrunlerListeProps) {
  const router = useRouter()
  const yol = usePathname()
  const { metin, dil } = p
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const siteKipi = siteKipiMi(p.sorgu)
  const agac = p.agac ?? null
  // A2 alanları (RPC #3807 sonrası) satırda varsa kartta/CSV'de verisiz sütun gizlenmez.
  const yeniAlan = yeniAlanVarMi(p.satirlar)

  /** Grup, Tür, Marka, Stok seçimi: adresi `suzgecDegistir` ile (bağlı sıfırlama) yazar; sayfa 1'e döner, `lk-` dışı parametreler kalır. */
  const suzgecSec = (alan: SuzgecAlani, deger: string | null): void => {
    const durum = adresiOku(p.sorgu)
    const yeni = suzgecDegistir(durum.suzgec, alan, deger, agac, dil)
    const qs = adresiYaz(p.sorgu, { ...durum, grup: null, ozet: null, suzgec: yeni, sayfa: 1 })
    router.replace(qs === '' ? yol : `${yol}?${qs}`, { scroll: false })
  }

  /** Rozetler (UL-26..UL-29): Yalnız teklif, Fotoğrafsız, Gizli/Arşiv. Yayındaki modelde durum rozeti yoktur. */
  const rozetler = (k: UrunSatiri): Rozet[] => [
    ...(k.teklifModu ? [{ ad: M('t.yalniz-teklif'), sinif: 'hukum' as const }] : []),
    ...(k.gorselSayisi === 0 ? [{ ad: M('pu.fotosuz'), sinif: 'soluk' as const }] : []),
    ...(k.durum === 'yayinda' ? [] : [{ ad: M(DURUM_ADI[k.durum]), sinif: 'soluk' as const }]),
  ]
  const durumSutunuVar = p.satirlar.some((k) => rozetler(k).length > 0)

  const verisiz: DataTableHucre = { rozetler: [{ ad: HAD, sinif: 'soluk' }] }
  // Değer yok (stok satırı yok, fiyat yok, KDV yok): düz "–" yazısı DataTable'da K7 gereği boş çizilir; `tanimsiz` "—" ve erişilebilir ad çizer.
  const yoksa = (v: string | null): DataTableHucre => v ?? { tanimsiz: true }
  /** A2 alan hücresi: `undefined` = alan RPC'de yok ("Henüz açık değil"), `null` = alan var, değer yok ("—"). */
  const alanHucresi = (v: string | null | undefined): DataTableHucre => (v === undefined ? verisiz : yoksa(v))

  const sutunlar: ListeSutunu<UrunSatiri>[] = [
    {
      id: URUN_SIRA_AD,
      ad: M('pu.model'),
      genislik: MODEL_GENISLIK,
      siralanir: true,
      metin: (k) => adiYaz(k, dil),
      // UL-10: küçük resim prototipteki yerinde; RPC `gorsel_url` (tam https) dönerse resim, dönmezse (bugünkü imza ya da modelin görseli yok) boş kutu.
      hucre: (k) => {
        const gorsel = gorselAdresiYaz(k)
        return gorsel === null ? { ana: adiYaz(k, dil), alt: k.modelKodu ?? k.sku, gorselKutu: true } : { ana: adiYaz(k, dil), alt: k.modelKodu ?? k.sku, gorsel }
      },
    },
    { id: 'seri', ad: M('pu.seri'), genislik: SERI_GENISLIK, siralanir: false, metin: (k) => k.aileAdTr ?? '', hucre: (k) => k.aileAdTr },
    // UL-12: alan RPC yanıtında yoksa "Henüz açık değil"; alan var ama boşsa "—".
    { id: 'tur', ad: M('pu.tur'), siralanir: false, kartGizle: !yeniAlan, metin: (k) => turAdiYaz(k, dil) ?? '', hucre: (k) => alanHucresi(turAdiYaz(k, dil)) },
    ...(durumSutunuVar
      ? [
          {
            id: URUN_SUZGEC_DURUM,
            ad: M('pu.durum'),
            siralanir: false,
            // Prototip kartında Tür satırı vardır, Durum yoktur (satırın solukluğu durumu zaten taşır); tablo etkilenmez.
            kartGizle: true,
            metin: (k: UrunSatiri) => rozetler(k).map((r) => r.ad).join(', '),
            hucre: (k: UrunSatiri): DataTableHucre => ({ rozetler: rozetler(k) }),
          },
        ]
      : []),
    { id: 'marka', ad: M('pu.c-marka'), siralanir: false, varsayilanGizli: true, oncelik: 9, metin: (k) => k.markaAd ?? '', hucre: (k) => k.markaAd },
    {
      id: 'fiyat',
      ad: M('pu.c-fiyat-kd'),
      hiza: 'sag',
      genislik: 'var(--sutun-tutar-en)',
      siralanir: false,
      oncelik: 7,
      metin: (k) => fiyatYaz(k.fiyat, dil) ?? '',
      hucre: (k) => yoksa(fiyatYaz(k.fiyat, dil)),
    },
    {
      id: 'stok',
      ad: M('pu.c-stok'),
      hiza: 'sag',
      siralanir: false,
      varsayilanGizli: true,
      oncelik: 9,
      metin: (k) => stokYaz(k.stokAdedi, dil) ?? '',
      hucre: (k) => yoksa(stokYaz(k.stokAdedi, dil)),
    },
    { id: 'birim', ad: M('tu.c-birim'), siralanir: false, varsayilanGizli: true, kartGizle: true, oncelik: 9, metin: () => '', hucre: () => verisiz },
    { id: 'barkod', ad: M('lc.barkod'), siralanir: false, varsayilanGizli: true, kartGizle: !yeniAlan, oncelik: 9, metin: (k) => barkodYaz(k) ?? '', hucre: (k) => alanHucresi(barkodYaz(k)) },
    { id: 'kritik', ad: M('st.c-kritik'), hiza: 'sag', siralanir: false, varsayilanGizli: true, kartGizle: !yeniAlan, oncelik: 9, metin: (k) => kritikStokYaz(k, dil) ?? '', hucre: (k) => alanHucresi(kritikStokYaz(k, dil)) },
    {
      id: 'kdv',
      ad: M('lc.kdv'),
      hiza: 'sag',
      siralanir: false,
      varsayilanGizli: true,
      oncelik: 9,
      metin: (k) => kdvYaz(k.kdvOrani, dil) ?? '',
      hucre: (k) => yoksa(kdvYaz(k.kdvOrani, dil)),
    },
    { id: 'teslim', ad: M('lc.teslim-gun'), hiza: 'sag', siralanir: false, varsayilanGizli: true, kartGizle: true, oncelik: 9, metin: () => '', hucre: () => verisiz },
    // UL-18: prototipte yalnız maliyet yetkisinde çıkan sütun seçeneği; yeni sitede ne maliyet verisi ne yetki kaynağı var (RPC'de yok).
    // Sütun seçeneği prototipteki yerinde (varsayılan gizli), hücre "—"; hiçbir koşulda değer uydurulmaz.
    { id: 'maliyet', ad: M('tt.maliyet'), hiza: 'sag', siralanir: false, varsayilanGizli: true, kartGizle: true, oncelik: 9, metin: () => '', hucre: () => ({ tanimsiz: true }) },
    // Dışa aktarmada satırın kimliği (SKU) olsun diye: varsayılan gizli, tabloda sütun panelinden açılır.
    { id: 'sku', ad: M('st.c-urun-kod'), siralanir: false, varsayilanGizli: true, oncelik: 9, kartGizle: true, metin: (k) => k.sku, hucre: (k) => k.sku },
  ]

  const bakis = (k: UrunSatiri): ListeBakisi => {
    const fiyat = fiyatYaz(k.fiyat, dil)
    const stok = stokYaz(k.stokAdedi, dil)
    return {
      baslik: adiYaz(k, dil),
      alt: [k.modelKodu ?? k.sku, k.aileAdTr].filter((x): x is string => x !== null && x !== '').join(' · '),
      // Boş özet satırı yerinde "Henüz açık değil" yazılır (H D-9): RecordPeek'in "–" gizlemesi uygulanmaz.
      ozet: [
        [M('pu.tur'), turAdiYaz(k, dil) ?? HAD],
        [M('pu.marka'), k.markaAd ?? HAD],
        [M('pk.fiyat'), fiyat ?? HAD],
        [M('pk.stok'), stok ?? HAD],
        [M('pu.sitede'), M(DURUM_ADI[k.durum])],
      ],
      // UL-73: "Aç" ürün kartına gider (TSR-260); "Teklife" prototipteki yerinde devre dışı (teklif ekleme yok).
      eylemler: [
        { ad: `${M('pu.teklife')} · ${HAD}`, disabled: true },
        { ad: M('pn.ac'), onClick: () => router.push(urunKartiAdresi(dil, k.sku)) },
      ],
    }
  }

  const satirEylemleri = (k: UrunSatiri): ListeEylemi[] => [
    { ad: M('pn.ac'), onClick: () => router.push(urunKartiAdresi(dil, k.sku)) },
    { ad: `${M('pu.teklife')} · ${HAD}`, disabled: true },
    // Site kipinde etiket "Gizle/Göster" (prototip :114), Katalog kipinde "Sitede gizle/göster"; ikisi de arka uç yokken devre dışı.
    { ad: `${M(siteKipi ? (k.durum === 'yayinda' ? 'pu.gizle' : 'pu.goster') : k.durum === 'yayinda' ? 'pu.sitede-gizle' : 'pu.sitede-goster')} · ${HAD}`, disabled: true },
  ]

  /** Sol sütunda başlığı olan ama verisi/arka ucu olmayan bloklar (UL-39..41, UL-47, UL-60, UL-61): öğe gerçekten devre dışı. */
  const yokBlok = (baslik: string): FilterRailBlok => ({ baslik, ogeler: [{ ad: HAD, disabled: true }] })
  // Sol sütunda yalnız ortak liste blokları durur (prototip UR-18: bu ekranda sütun-değer süzgeci yoktur, `suzgec: []`); yedi süzgeç ÜST ÇUBUKTADIR.
  const ekBloklar: FilterRailBlok[] = [
    yokBlok(M('lt.gorunum-kaydet')),
    yokBlok(M('lk.acilis')),
    yokBlok(M('t.grupla')),
    yokBlok(M('liste.ozet-tablo')),
    yokBlok(M('ds.belge-indir')),
  ]

  /**
   * Araç çubuğundaki yedi süzgeç, prototip sırasıyla: Grup, Tür, Seri, Marka, Durum, Fiyat aralığı, Stok (UR-5). Grup, Tür, Marka ve Stok ağaçtan
   * (`suzgecBloklari`): ağaç yoksa o düğme yine yerindedir ve menüsü "Henüz açık değil"dir. Fiyat aralığı için RPC parametresi yoktur: düğme yerinde, seçilemez.
   * Seri ve Durum kalıbın ürettiği süzgeçlerdir (adres `lk-s-seri`, `lk-s-durum`).
   */
  const blokDizisi = suzgecBloklari({ agac, suzgec: adresiOku(p.sorgu).suzgec, dil, M, onSec: suzgecSec })
  const aracSuzgecDuzeni = (uretilen: ReadonlyMap<string, ListToolbarSuzgec>): ListToolbarSuzgec[] => {
    const [grup, tur, marka, stok] = blokDizisi
    const cevir = (b: FilterRailBlok | undefined): ListToolbarSuzgec[] => (b === undefined ? [] : [aracSuzgeciOlarak(b, HAD)])
    const seri = uretilen.get(URUN_SUZGEC_SERI)
    const durum = uretilen.get(URUN_SUZGEC_DURUM)
    return [...cevir(grup), ...cevir(tur), ...(seri === undefined ? [] : [seri]), ...cevir(marka), ...(durum === undefined ? [] : [durum]), aracSuzgeciOlarak({ baslik: M('pu.f-fiyat') }, HAD), ...cevir(stok)]
  }

  // Alt durum şeridi (prototip `pu.ozet-model`): sayılar RPC'den gelirse; gelmezse kalıbın varsayılanı `{n} kayıt` (uydurma sayı yok).
  const durumMetni = p.ozet === undefined ? undefined : metinDoldur(M('pu.ozet-model'), { n: p.ozet.toplam, g: p.ozet.gizli, b: p.toplam })

  const suzgecSecenekleri = {
    [URUN_SUZGEC_DURUM]: [
      { deger: 'yayinda', ad: M('pu.d-gorunur') },
      { deger: 'taslak', ad: M('pu.d-gizli') },
      { deger: URUN_FOTOSUZ, ad: M('pu.fotosuz') },
      { deger: 'arsiv', ad: M('pu.d-arsiv') },
    ],
    // Seri okuması başarısızsa düğme kaybolmaz: "Hepsi"nden AYRI değerli, seçilemeyen bir "Henüz açık değil" satırı. Seri sayısı gerçekten sıfırsa süzgeç hiç çıkmaz.
    [URUN_SUZGEC_SERI]:
      p.seriDurumu === 'olculemedi' ? [{ deger: URUN_SERI_OKUNAMADI, ad: HAD }] : p.seriler.map((s) => ({ deger: s.deger, ad: s.ad })),
  }

  // Seviye seçici (UR-4, URN-380): Seri artık gerçek; geçiş adreste (`seviyeGecisi`), ayrı rota yok. Arama ve süzgeçlerle AYNI satırda durur (`aracOnu`).
  const seviye: ReactNode = <SeviyeSecici secili="model" sorgu={p.sorgu} metin={metin} />

  /** Boş katalog (UL-88): tablo ve sol sütun yerine başlık + üç başlangıç kartı; seviye seçici, arama ve sayfalama yerinde kalır. */
  const baslangic: ReactNode = (
    <section data-baslangic="" aria-label={M('bk.urun-baslik')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <h2 style={{ margin: 0 }}>{M('bk.urun-baslik')}</h2>
        <span>{M('bk.alt')}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(var(--kolon-mini), 1fr))', gap: 'var(--bosluk-12)' }}>
        {BASLANGIC_KARTLARI.map(({ kart, baslik, alt, dugme }) => (
          <div key={kart} data-baslangic-kart={kart} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-16)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}>
            <b>{M(baslik)}</b>
            <span>{M(alt)}</span>
            <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
              {M(dugme)}
            </Button>
            <span>{HAD}</span>
          </div>
        ))}
      </div>
    </section>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <SunucuListe<UrunSatiri>
        ad="urunler"
        etiket={M('pn.urunler')}
        sutunAnahtar="urunler-model"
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
        tabloYerine={p.durum === 'bos' && !siteKipi ? baslangic : undefined}
        suzgecYeri="arac"
        suzgecSecenekleri={suzgecSecenekleri}
        suzgecBasliklari={{ [URUN_SUZGEC_DURUM]: M('pu.durum'), [URUN_SUZGEC_SERI]: M('pu.seri') }}
        aracSuzgecDuzeni={aracSuzgecDuzeni}
        aracOnu={seviye}
        durumMetni={durumMetni}
        ekBloklar={ekBloklar}
        satirDurumu={(k) => ({ soluk: k.durum !== 'yayinda' })}
        bakis={bakis}
        satirEylemleri={satirEylemleri}
        // UR-10, UL-72: çift tık, Enter ve Model hücresindeki ad bağlantısı ürün kartını açar; tek tık hızlı bakıştır.
        onSatir={(k) => router.push(urunKartiAdresi(dil, k.sku))}
        yuklenme={p.durum === 'yetkisiz' ? 'yetkisiz' : p.durum === 'olculemedi' ? 'hata' : 'hazir'}
        onYenidenDene={() => router.refresh()}
      />
    </div>
  )
}
