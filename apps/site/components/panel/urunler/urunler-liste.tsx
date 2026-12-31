'use client'

import { usePathname, useRouter } from 'next/navigation'
import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import type { DataTableHucre } from '@/components/ds/data/DataTable'
import type { FilterRailBlok } from '@/components/ds/listing/FilterRail'
import type { ListToolbarSuzgec } from '@/components/ds/listing/ListToolbar'
import { type ListeBakisi, type ListeEylemi, type ListeSutunu,SunucuListe, type SunucuSeciliDisaAktar } from '@/components/panel/liste'
import { modelListeAdlari } from '@/lib/katalog/sayfa/marka-on-eki'
import { KURULU_SAYFALAR, PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { adresiOku, adresiYaz } from '@/lib/panel/liste/adres'
import { type KategoriAgaci, suzgecDegistir, type SuzgecAlani } from '@/lib/panel/urunler/agac'
import { fiyatYaz, kdvYaz, stokYaz } from '@/lib/panel/urunler/bicim'
import { barkodYaz, gorselAdresiYaz, kritikStokYaz, teslimYaz, turAdiYaz, yeniAlanVarMi } from '@/lib/panel/urunler/hucre'
import { URUN_FOTOSUZ, URUN_SERI_OKUNAMADI, URUN_SIRA_AD, URUN_SUZGEC_DURUM, URUN_SUZGEC_SERI } from '@/lib/panel/urunler/esleme'
import { siteKipiMi } from '@/lib/panel/urunler/seri-esleme'
import type { SeriSecenegi, UrunSatiri } from '@/lib/panel/urunler/tipler'
import type { TurAdi } from '@/lib/panel/urunler/tur-okuma'

import type { UrunMetni } from './metin'
import { useHenuzBildirimi } from './henuz-dugmesi'
import { IceAktarDugmesi } from './ice-aktar-saglayici'
import { SeviyeAnahtari } from './seviye-anahtari'
import { aracSuzgeci, suzgecBloklari } from './suzgec-bloklari'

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
  /** Seri · Model hapının adresleri (araç çubuğunda arama ve süzgeçlerle aynı satır); adres tabanı çağıranındır. */
  seviyeAdresleri: Readonly<Record<'seri' | 'model', string>>
  /**
   * Sayfadaki serilerin tür adları (`turAdlariOku`): seri kimliği → ad. Verilmezse (okunamadı ya da RPC henüz tür vermiyor) Tür hücresi "Henüz açık değil" kalır;
   * verilip seri sözlükte yoksa türü yoktur ("—"). RPC satırında tür alanı varsa o kazanır.
   */
  turAdlari?: Readonly<Record<string, TurAdi>>
  /**
   * Sayfadaki serilerin kodları (`turAdlariOku`): seri kimliği → `katalog_aile.kod`. Satır adı vitrindeki `modelListeAdlari` ile (marka ön eki aile koduna bağlıdır:
   * "SEAT 15 · 1400 d/dk"); verilmezse ad ham gelir. Sıralama sunucuda ham ada göredir (RPC `m.ad_tr`), markalı ada göre sıra URN-409 migration'ıyla gelir.
   */
  aileKodlari?: Readonly<Record<string, string>>
  /** Alt yapışkan şeridin yazısı ("N model · N gizli · süzgeçte N"); sayılar okunamadıysa verilmez, şerit `{n} kayıt` yazar. */
  durumMetni?: string
  /** "Süzgece uyan N satırın hepsini seç" (URN-435): sunucu eylemi (kimlik eylemi; kiracı sunucuda çözülür). Verilmezse (ölçüm yolu) düğme çıkmaz. */
  kimlikleriOku?: (sorgu: string) => Promise<KimlikSonucu>
  /** SEÇİLİ modellerin iz yazan dışa aktarma eylemi (URN-435; dil sütun metinleri için gider). Verilmezse (ölçüm yolu) seçili dışa aktarma kayıtsız satırda çalışmaz. */
  seciliDisaAktar?: (kimlikler: readonly string[], dil: 'tr' | 'en') => ReturnType<SunucuSeciliDisaAktar<UrunSatiri>>
  /**
   * Boş katalog başlangıç kartlarının hedefleri (URN-407; prototip baslangic.js: kart düğmesi var olan sayfaya gider). `yeniAdres`: kurulu ürün kartının yeni ürün kabuğu;
   * `fiyatlarAdresi`: kurulu Fiyatlar sayfası. `null` ya da verilmedi: o kartın düğmesi devre dışı "Henüz açık değil" kalır. "İçe aktar" kartı arka uç gelene dek hep devre dışıdır.
   */
  baslangicHedefleri?: { yeniAdres: string | null; fiyatlarAdresi: string | null }
  /**
   * Ürün kartı bağlantılarının adres tabanı (`PANEL_KOKU` ya da ölçüm yolunda `PANEL_OLCUM_KOKU`); verilmezse üretim paneli. Ölçüm yolunda satır ve "Aç ↗" gerçek panele gitmez
   * (oturum ve veritabanı yok: "Bir sorun oluştu"), ölçüm kartına gider.
   */
  kartTaban?: string
  /** Tablo · Kart anahtarının simge adresleri (sunucu sayfa `panelSimgeleri()`'nden verir; istemci SVG içe almaz). */
  gorunumSimgeleri?: { tablo: string; kart: string }
}

const DURUM_ADI: Readonly<Record<UrunSatiri['durum'], string>> = { yayinda: 'pu.d-gorunur', taslak: 'pu.d-gizli', arsiv: 'pu.d-arsiv' }

type Rozet = { ad: string; sinif?: 'nesnel' | 'hukum' | 'soluk' | 'tehlike' }

/** Satır adı: vitrindeki `modelListeAdlari` (marka ön eki aile koduna bağlı, URN-245); aile kodu bilinmiyorsa ham ad. */
const adiYaz = (k: UrunSatiri, dil: 'tr' | 'en', kodlar?: Readonly<Record<string, string>>): string => {
  const ham = dil === 'en' ? (k.adEn ?? k.adTr) : k.adTr
  const kod = k.aileId === null ? undefined : kodlar?.[k.aileId]
  if (kod === undefined) return ham
  const adlar = modelListeAdlari({ ad_tr: k.adTr, ad_en: k.adEn }, k.markaAd ?? undefined, kod)
  return (dil === 'en' ? (adlar.en ?? adlar.tr) : adlar.tr) ?? ham
}

/** Boş katalog başlangıç kartları (UL-88, UR-15): başlık, açıklama ve düğme anahtarları (çakışan prototip anahtarları mevcut adlara bağlıdır). */
const BASLANGIC_KARTLARI = [
  { kart: 'urun-yeni', baslik: 'bk.k-urun-yeni', alt: 'bk.k-urun-yeni-m', dugme: 'tk.hizli', tur: 'ana', hedef: 'yeniAdres' },
  { kart: 'aktar-stok', baslik: 'bk.k-aktar-stok', alt: 'bk.k-aktar-stok-m', dugme: 'pu.ice', tur: 'cerceveli', hedef: null },
  { kart: 'fiyatlar', baslik: 'bk.k-fiyatlar', alt: 'bk.k-fiyatlar-m', dugme: 'bk.k-fiyatlar-d', tur: 'cerceveli', hedef: 'fiyatlarAdresi' },
] as const

export function UrunlerListe(p: UrunlerListeProps) {
  const router = useRouter()
  const kimlikleriOku = p.kimlikleriOku
  const seciliDisaAktar = p.seciliDisaAktar
  const kartTaban = p.kartTaban ?? PANEL_KOKU
  const kartAdresi = (sku: string): string => tabanAdresi(kartTaban, p.dil, KURULU_SAYFALAR.urunler ?? 'urunler', encodeURIComponent(sku))
  const yol = usePathname()
  const { metin, dil } = p
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const henuzBildir = useHenuzBildirimi(HAD)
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
  /** Tür adı: RPC satırında alan varsa o kazanır; yoksa sayfadaki serinin türü (`turAdlari`); o da okunamadıysa `undefined` ("Henüz açık değil"). */
  const turuYaz = (k: UrunSatiri): string | null | undefined => {
    const rpc = turAdiYaz(k, dil)
    // Alt türü olmayan kategori (Duman Egzoz, Korozyona Dayanıklı, Jet, Ex-Proof, Nem Alma: 317 model) RPC'de `tur_*` null döner, adı `grup_*`ta gelir; prototipte aynı kategori türdür.
    // RPC boşsa serinin kategorisi (`turAdlari`, kademeden bağımsız) yedektir.
    if (rpc !== undefined && rpc !== null) return rpc
    if (p.turAdlari === undefined) return rpc
    const ad = k.aileId !== null && Object.hasOwn(p.turAdlari, k.aileId) ? p.turAdlari[k.aileId] : undefined
    return ad === undefined ? null : dil === 'en' ? (ad.en ?? ad.tr) : ad.tr
  }
  const turVar = yeniAlan || p.turAdlari !== undefined

  const sutunlar: ListeSutunu<UrunSatiri>[] = [
    {
      id: URUN_SIRA_AD,
      ad: M('pu.model'),
      siralanir: true,
      metin: (k) => adiYaz(k, dil, p.aileKodlari),
      // UL-10: küçük resim prototipteki yerinde; RPC `gorsel_url` (tam https) dönerse resim, dönmezse (bugünkü imza ya da modelin görseli yok) boş kutu.
      hucre: (k) => {
        const gorsel = gorselAdresiYaz(k)
        // Prototip: fotoğrafsız satırda yuva HİÇ çizilmez; fotoğraf var ama adresi okunamadıysa (örnek veri ya da eski imza) yer tutucu kutu kalır.
        if (gorsel !== null) return { ana: adiYaz(k, dil, p.aileKodlari), alt: k.modelKodu ?? k.sku, gorsel }
        return k.gorselSayisi === 0 ? { ana: adiYaz(k, dil, p.aileKodlari), alt: k.modelKodu ?? k.sku } : { ana: adiYaz(k, dil, p.aileKodlari), alt: k.modelKodu ?? k.sku, gorselKutu: true }
      },
    },
    // Sütun genişlikleri prototipteki gibi jetonla verilir (içeriğe göre tablo: `tabloKalip`); Model sütunu esnek DEĞİL, artan genişliği öbür sütunlarla paylaşır.
    { id: 'seri', ad: M('pu.seri'), siralanir: false, siralamaKapali: true, genislik: 'var(--sutun-orta)', metin: (k) => k.aileAdTr ?? '', hucre: (k) => k.aileAdTr },
    // UL-12: tür adı gerçek ad; alan hiç okunamıyorsa "Henüz açık değil", alan var ama boşsa "—".
    { id: 'tur', ad: M('pu.tur'), siralanir: false, genislik: 'var(--sutun-orta)', kartGizle: !turVar, metin: (k) => turuYaz(k) ?? '', hucre: (k) => alanHucresi(turuYaz(k)) },
    // Durum sütunu DOSYADA her zaman vardır (URN-435): seçili satırlar başka sayfalardan gelir, sayfadaki rozet varlığına bağlı kalamaz. Sayfada rozet yoksa ekranda çizilmez (`yalnizSuzgec`), dışa aktarmada yazılır.
    {
      id: URUN_SUZGEC_DURUM,
      ad: M('pu.durum'),
      yalnizSuzgec: !durumSutunuVar,
      siralanir: false,
      genislik: 'var(--sutun-rozet)',
      metin: (k) => rozetler(k).map((r) => r.ad).join(', '),
      hucre: (k): DataTableHucre => ({ rozetler: rozetler(k) }),
    },
    { id: 'marka', ad: M('pu.c-marka'), siralanir: false, genislik: 'var(--sutun-orta)', varsayilanGizli: true, oncelik: 9, metin: (k) => k.markaAd ?? '', hucre: (k) => k.markaAd },
    {
      id: 'fiyat',
      ad: M('pu.c-fiyat-kd'),
      hiza: 'sag',
      siralanir: false,
      genislik: 'var(--sutun-tutar-en)',
      oncelik: 7,
      metin: (k) => fiyatYaz(k.fiyat, dil) ?? '',
      hucre: (k) => fiyatYaz(k.fiyat, dil) ?? '',
    },
    {
      id: 'stok',
      ad: M('pu.c-stok'),
      hiza: 'sag',
      siralanir: false,
      genislik: 'var(--sutun-kisa)',
      varsayilanGizli: true,
      oncelik: 9,
      metin: (k) => stokYaz(k.stokAdedi, dil) ?? '',
      hucre: (k) => stokYaz(k.stokAdedi, dil) ?? '',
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
    { id: 'teslim', ad: M('lc.teslim-gun'), hiza: 'sag', siralanir: false, varsayilanGizli: true, kartGizle: !yeniAlan, oncelik: 9, metin: (k) => teslimYaz(k) ?? '', hucre: (k) => alanHucresi(teslimYaz(k)) },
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
      baslik: adiYaz(k, dil, p.aileKodlari),
      alt: [k.modelKodu ?? k.sku, k.aileAdTr].filter((x): x is string => x !== null && x !== '').join(' · '),
      // Boş özet satırı yerinde "Henüz açık değil" yazılır (H D-9): RecordPeek'in "–" gizlemesi uygulanmaz.
      ozet: [
        [M('pu.tur'), turuYaz(k) ?? HAD],
        [M('pu.marka'), k.markaAd ?? HAD],
        [M('pk.fiyat'), fiyat ?? HAD],
        [M('pk.stok'), stok ?? HAD],
        [M('pu.sitede'), M(DURUM_ADI[k.durum])],
      ],
      // UL-73: "Aç" ürün kartına gider (TSR-260); "Teklife" prototipteki yerinde devre dışı (teklif ekleme yok).
      eylemler: [{ ad: `${M('pu.teklife')} · ${M('pn.yakinda')}`, disabled: true }],
      onAc: () => router.push(kartAdresi(k.sku)),
    }
  }

  const satirEylemleri = (k: UrunSatiri): ListeEylemi[] => [
    { ad: M('pn.ac'), onClick: () => router.push(kartAdresi(k.sku)) },
    { ad: `${M('pu.teklife')} · ${M('pn.yakinda')}`, disabled: true },
    // Site kipinde etiket "Gizle/Göster" (prototip :114), Katalog kipinde "Sitede gizle/göster"; ikisi de arka uç yokken devre dışı.
    { ad: `${M(siteKipi ? (k.durum === 'yayinda' ? 'pu.gizle' : 'pu.goster') : k.durum === 'yayinda' ? 'pu.sitede-gizle' : 'pu.sitede-goster')} · ${HAD}`, disabled: true },
  ]

  /** Sol sütunda başlığı olan ama verisi/arka ucu olmayan bloklar (UL-39..41, UL-47, UL-60, UL-61): öğe gerçekten devre dışı. */
  const yokBlok = (baslik: string): FilterRailBlok => ({ baslik, ogeler: [{ ad: HAD, disabled: true }] })
  // Sol sütun (prototip): Görünüm (Liste / Özet tablo), Gruplama, İndir. Sunucu kipinde gruplama, özet ve indirme yoktur: Liste seçili, öbürleri devre dışı "Henüz açık değil".
  // Grup, Tür, Marka, Fiyat aralığı ve Stok süzgeçleri araç çubuğundadır (aşağıda).
  // Ray blokları (TSR-263, prototip PanelUrunler ölçümü 26 Aralık): YALNIZ Görünüm, Grupla, İndir; "Görünüm olarak kaydet" ve "Açılış görünümü" blokları rayda yoktur
  // (kayıt düğmesi araç çubuğundadır). Grupla seçenekleri prototipteki gibi sıralanır; sunucu kipinde Gruplama yok seçili, öbürleri devre dışı "Henüz açık değil".
  const ekBloklar: FilterRailBlok[] = [
    {
      id: '__gorunum',
      baslik: M('t.gorunum'),
      ogeler: [
        { ad: M('t.liste'), secili: true },
        { ad: M('liste.ozet-tablo'), disabled: true, ipucu: HAD },
      ],
    },
    {
      id: '__grupla',
      baslik: M('t.grupla'),
      ogeler: [
        { ad: M('t.gruplama-yok'), secili: true },
        ...(['pu.seri', 'pu.tur', 'pu.marka'] as const).map((anahtar) => ({ ad: M(anahtar), disabled: true, ipucu: HAD })),
      ],
    },
    { id: '__indir', baslik: M('ds.belge-indir'), ogeler: [{ ad: M('liste.excel'), disabled: true, ipucu: HAD }] },
  ]

  // Araç çubuğu süzgeçleri (prototip, yedi): Grup, Tür, Seri, Marka, Durum, Fiyat aralığı, Stok. Grup, Tür, Marka ve Stok ağaç verilince seçenekli, verilmeyince
  // "Henüz açık değil" (`suzgec-bloklari.ts`); Fiyat aralığı verisi olmadığından hep "Henüz açık değil". Seri ve Durum seçeneklerini `SunucuListe` üretir.
  const [grupBlogu, turBlogu, markaBlogu, stokBlogu] = suzgecBloklari({ agac, suzgec: adresiOku(p.sorgu).suzgec, dil, M, onSec: suzgecSec })
  const aracSuzgecDuzeni = (uretilen: ReadonlyMap<string, ListToolbarSuzgec>): ListToolbarSuzgec[] => {
    const yok = (baslik: string): ListToolbarSuzgec => aracSuzgeci(yokBlok(baslik))
    const blok = (b: FilterRailBlok | undefined, baslik: string): ListToolbarSuzgec => (b === undefined ? yok(baslik) : aracSuzgeci(b))
    return [
      blok(grupBlogu, M('pu.grup')),
      blok(turBlogu, M('pu.tur')),
      uretilen.get(URUN_SUZGEC_SERI) ?? yok(M('pu.seri')),
      blok(markaBlogu, M('pu.marka')),
      uretilen.get(URUN_SUZGEC_DURUM) ?? yok(M('pu.durum')),
      yok(M('pu.f-fiyat')),
      blok(stokBlogu, M('pu.f-stok')),
    ]
  }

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

  /** Boş katalog (UL-88): tablo ve sol sütun yerine başlık + üç başlangıç kartı; arama ve sayfalama yerinde kalır (Seri · Model hap süzgeci sayfa gövdesindedir, `govde.tsx`). */
  const baslangic: ReactNode = (
    <section data-baslangic="" aria-label={M('bk.urun-baslik')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <h2 style={{ margin: 0, fontSize: 'var(--kayit-bolum-boy)', fontWeight: 700, lineHeight: 'inherit', color: 'hsl(var(--text-strong))' }}>{M('bk.urun-baslik')}</h2>
        <span style={{ color: 'hsl(var(--text-body))' }}>{M('bk.alt')}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(var(--kolon-dar), 1fr))', gap: 'var(--bosluk-12)' }}>
        {BASLANGIC_KARTLARI.map(({ kart, baslik, alt, dugme, tur, hedef }) => {
          const adres = hedef === null ? null : (p.baslangicHedefleri?.[hedef] ?? null)
          return (
            <div key={kart} data-baslangic-kart={kart} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', height: '100%', boxSizing: 'border-box', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-16)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))' }}>
              <b style={{ fontSize: 'var(--size-body)' }}>{M(baslik)}</b>
              <span style={{ flex: '1 1 auto', fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))' }}>{M(alt)}</span>
              {adres === null ? (
                // "Başlangıç" İçe aktar kartı (URN-408): sağlayıcı varsa aynı kutuyu açar; yoksa ya da bağlam okunamadıysa "Henüz açık değil".
                <IceAktarDugmesi tur={tur} yazi={HAD}>
                  {M(dugme)}
                </IceAktarDugmesi>
              ) : (
                <Button tur={tur} href={adres}>
                  {M(dugme)}
                </Button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: '1 0 auto', gap: 'var(--bosluk-12)' }}>
      <SunucuListe<UrunSatiri>
        // Prototip urunler-mantik `yaz`: arama, süzgeç, sayfa ve seviye değişince `secili: []`, sıralama düşürmez (satır no ölçülemedi).
        secimKurali="dusur"
        ad="urunler"
        etiket={M('pn.urunler')}
        sutunAnahtar="urunler-model"
        sutunlar={sutunlar}
        kimlik={(k) => k.id}
        metin={metin}
        dil={dil}
        sayfaVerisi={{ satirlar: p.satirlar, toplam: p.toplam, sayfa: p.sayfa, boyut: p.boyut }}
        sorgu={p.sorgu}
        seciliDisaAktar={seciliDisaAktar === undefined ? undefined : (kimlikler) => seciliDisaAktar(kimlikler, dil)}
        tumKimlikler={kimlikleriOku === undefined ? undefined : (istek) => kimlikleriOku(istek.sorgu)}
        secilemezDegerler={[URUN_SERI_OKUNAMADI]}
        varsayilanSira={{ id: URUN_SIRA_AD, yon: 'artan' }}
        ilkYon="artan"
        aramaYerTutucu={M('pu.ara-model')}
        onKapaliSirala={henuzBildir}
        bos={M('pu.bos')}
        bosSuzgec={M('pu.bos')}
        temizleAd={M('pu.temizle')}
        tabloYerine={p.durum === 'bos' && !siteKipi ? baslangic : undefined}
        gorunumSimgeleri={p.gorunumSimgeleri}
        suzgecYeri="arac"
        suzgecSecenekleri={suzgecSecenekleri}
        suzgecBasliklari={{ [URUN_SUZGEC_DURUM]: M('pu.durum'), [URUN_SUZGEC_SERI]: M('pu.seri') }}
        aracSuzgecDuzeni={aracSuzgecDuzeni}
        aracOnu={<SeviyeAnahtari seviye="model" adresler={p.seviyeAdresleri} metin={metin} />}
        tabloKalip={{}}
        sutunYalnizTabloda
        durumMetni={p.durumMetni}
        ekBloklar={ekBloklar}
        satirDurumu={(k) => ({ soluk: k.durum !== 'yayinda' })}
        bakis={bakis}
        satirEylemleri={satirEylemleri}
        // UR-10, UL-72: çift tık ve Enter ürün kartını açar; tek tık hızlı bakıştır.
        onSatir={(k) => router.push(kartAdresi(k.sku))}
        yuklenme={p.durum === 'yetkisiz' ? 'yetkisiz' : p.durum === 'olculemedi' ? 'hata' : 'hazir'}
        onYenidenDene={() => router.refresh()}
      />
    </div>
  )
}
