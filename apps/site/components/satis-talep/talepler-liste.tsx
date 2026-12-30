'use client'

import { type CSSProperties, type ReactNode, useState } from 'react'
import type { FilterRailBlok } from '@/components/ds/listing/FilterRail'
import { IstemciListe, type ListeBakisi, type ListeSutunu } from '@/components/panel/liste'
import { grupAdaylari } from '@/lib/panel/liste/grup-ozet'
import { panelTarih } from '@/lib/panel/tarih'
import { TalepBaslangicKartlari } from './talep-baslangic'
import {
  DURUM_ANAHTARLARI,
  KANAL_ANAHTARLARI,
  KAYNAK_ANAHTARLARI,
  PROJE_DURUMU_ANAHTARLARI,
  RED_ANAHTARLARI,
  ROL_ANAHTARLARI,
  SES_ANAHTARLARI,
  TUR_ANAHTARLARI,
  ZAMAN_ANAHTARLARI,
  firmaVeyaProje,
  type TalepKaydi,
} from '@/lib/satis-talep/liste'
import type { TalepMetni } from './metin'

/**
 * Talepler listesi (STS-47, TSR-258): SALT OKUNUR. Ortak panel liste kalıbının İSTEMCİ kipiyle çizilir (`components/panel/liste`);
 * süzgeç, arama, sıralama, sayfalama ve satır çekmecesi istemcidedir, veri sunucudan dar kayıt olarak gelir. Hiçbir düğme veri yazmaz:
 * arkasında işlem olmayan düğmeler (Teklife çevir, Reddet) devre dışıdır ve nedeni başlıkta yazar.
 * STS-125 (prototip PanelTalepler.dc.html): satır onay kutusu ve "⋯" menüsü ("Talebi aç") çizilir, araç satırında Bölüm ▾ ve Tür ▾ açılırları vardır. Onay kutusu yalnız
 * ekran içi seçimdir: seçili satırlarla yapılabilecek işlem (dışa aktarma, toplu eylem) SUNULMAZ.
 * KVKK: dışa aktarma (CSV/Excel), gruplama, özet tablo ve Kart görünümü bu listede KAPALIDIR (kalıbın `kapat` seçeneği, gerekçeleri aşağıda);
 * kişisel veri dosyaya, log'a ya da depoya yazılmaz. Tarayıcıda yalnız durum süzgecinin KODU saklanır.
 * Arama metni hiçbir kalıcı kayda girmez (ALT-476, TSR-299): DS araç çubuğunun "Görünümü kaydet" düğmesi yalnız süzgeç ve sütun düzenini adla saklar,
 * adresteki arama parametresini (`lk-q`) kayda yazmaz. Kalıp ayrıca süzülmüş KİMLİK listesini (kişisel veri değil) kullanıcı+kiracı kapsamı varken
 * oturum deposuna yazar (LK-13 sıra kaydı).
 */

/**
 * Yan süzgeçteki durum bloğu (prototip PanelTalepler.dc.html `DUR`, gor28 = SABİT dizi): "Hepsi n" ve prototipin altı durumu SIRAYLA, verisi olmayan durum "0" sayılı çizilir.
 * `cevaplandi` ve `servise_dondu` bu tabloda (`satis_talep`) hiç oluşmaz (sayı hep 0, süzgeç boş döner). `kapandi` prototipte YOKTUR ama tabloda vardır: yalnız verideki bir
 * satır kapanmışsa en sonda eklenir (`blokDurumlari`), böylece o satırlar süzülebilir ve veri yokken blok prototiple aynı 7 satırdır.
 */
const BLOK_DURUMLARI = ['alindi', 'teklif_hazirlaniyor', 'teklif_gonderildi', 'cevaplandi', 'servise_dondu', 'reddedildi'] as const
const KAPANDI = 'kapandi'
const DURUM_ETIKETLERI: Readonly<Record<string, string>> = { ...DURUM_ANAHTARLARI, cevaplandi: 'tl.d-cevaplandi', servise_dondu: 'tl.d-servise_dondu' }

/** Bölüm süzgecinin tek değeri: bu tablo (`satis_talep`) Satış bölümünün kuyruğudur. */
const BOLUM_SATIS = 'satis'

const KAPAT_GEREKCESI = 'Talepler ziyaretçi kişisel verisi taşır; bugünkü liste salt okunur ve yalnız tablodur (STS-47), şartname bu özelliği istemiyor.'

const tarihMs = (iso: string): number => {
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? 0 : ms
}

const durumSinifi = (durum: string): 'hukum' | 'soluk' | 'nesnel' => (durum === 'alindi' ? 'hukum' : durum === 'reddedildi' ? 'soluk' : 'nesnel')

/** Aranabilir metin: talep no, ad, e-posta, firma, proje adı, ürün adları ve SKU'lar (eski `aramaMetni` ile aynı küme). */
const aramaMetni = (k: TalepKaydi): string =>
  [k.no, k.ad, k.eposta, k.firma, k.projeAdi, ...k.urunler.flatMap((u) => [u.ad, u.sku])].filter((p): p is string => p !== null && p !== '').join(' ')

export interface TaleplerListeProps {
  kayitlar: readonly TalepKaydi[]
  dil: 'tr' | 'en'
  metin: TalepMetni
  /** Sınırın ötesinde daha eski kayıt var: `sinir` satır gösteriliyor ve bunu söyleyen satır çizilir. */
  kesildi?: boolean
  sinir?: number
  /** Sayfanın searchParams'ından üretilmiş `lk-` sorgusu (LK-5). */
  sorgu?: string
}

/**
 * Prototipin durum tercihi anahtarı (PanelTalepler.dc.html gor28: `vh-talep-durum`). Yalnız durum KODU saklanır (kişisel veri değil); tarayıcı deposu zaten tarayıcıya/kullanıcıya özgüdür.
 * Kiracı kimliği anahtara EKLENMEZ: `kiraci.ts` kuralı kimliğin istemciye taşınmamasını ister.
 */
const DURUM_TERCIHI = { sutun: 'durum', anahtar: 'vh-talep-durum' } as const

/** Teklife çevrilebilir talep: bekleyen (`alindi`) teklif talebi (prototip `islem`). Reddet ve Teklife çevir yalnız bunlarda çizilir. */
const cevrilebilir = (k: TalepKaydi): boolean => k.durum === 'alindi' && k.tur !== 'destek'

/**
 * Çekmecenin altındaki sabit eylem çubuğu (prototip PanelTalepler.dc.html `dPanel.eylemler`): ana = Teklife çevir, ikincil = Reddet; kapatma çekmecenin ✕'idir
 * ("Vazgeç" yalnız yeni talep formunda vardır). Arkasında işlem yok ama düğmeler prototip görünüşündedir (OPS kararı 12-27: açık görünümlü kapalı denetim): ETKİN çizilir,
 * basılınca gövdede "Henüz açık değil" yazılır (`bastir`) ve hiçbir şey yazılmaz.
 */
const altEylemleri = (M: (a: string) => string, bastir: () => void): NonNullable<ListeBakisi['altEylemler']> => ({
  ana: { ad: M('tl.cevir'), onClick: bastir },
  ikincil: { ad: M('tl.reddet'), onClick: bastir },
})

/**
 * Açılış görünümü (OPS kararı #3933; STS-128'in "Yeni" varsayılanı geri alındı): durum süzgeci sol sütunda ("Hepsi n" ilk, sonra durumlar), açılış "Hepsi" (süzgeç yok).
 * Öncelik: adres > kayıtlı son seçim > "Hepsi". Son seçimi saklamayı ortak liste kalıbı (`suzgecTercihi`) yapar: yalnız durum kodu localStorage'a yazılır, anahtar
 * `vh-talep-durum`'dur ve kiracı kimliği İÇERMEZ (bu sayfa `depoKapsami={null}` verir; kalıp kapsam varken anahtara kullanıcı+kiracı kapsamı ekler, burada kapsam yok);
 * "Hepsi" seçilince kayıt silinir (varsayılan zaten Hepsi). Kayıtlı tercih hidrasyondan sonra okunur (sunucu çizimi "Hepsi" ile açılır).
 */
export function TaleplerListe(p: TaleplerListeProps) {
  return <TaleplerTablosu {...p} />
}

function TaleplerTablosu({ kayitlar, dil, metin, kesildi = false, sinir = 0, sorgu }: TaleplerListeProps) {
  const M = (anahtar: string): string => metin[anahtar] ?? ''
  const etiket = (harita: Readonly<Record<string, string>>, kod: string): string => {
    // Bilinmeyen kod (ya da "constructor" gibi prototip adı) ham değer olarak görünür; boş çizilmez.
    return Object.hasOwn(harita, kod) ? M(harita[kod]!) : kod
  }

  const doldur = (sablon: string, n: number): string => sablon.split('{n}').join(String(n))
  /** Çekmecedeki Teklife çevir / Reddet'e basılan talebin kimliği: o talebin gövdesinde "Henüz açık değil" yazılır. */
  const [basilan, setBasilan] = useState<string | null>(null)
  const blokDurumlari: readonly string[] = kayitlar.some((k) => k.durum === KAPANDI) ?[...BLOK_DURUMLARI, KAPANDI] : BLOK_DURUMLARI

  const sutunlar: ListeSutunu<TalepKaydi>[] = [
    {
      id: 'kim',
      ad: M('tl.c-kim'),
      esnek: true,
      siralanir: true,
      genislik: 'var(--tablo-ilk)',
      metin: (k) => k.ad,
      // Talep eden ad bağlantıdır (prototip: teal, ad 600, altı çizgisiz): basınca satırın hızlı bakışını (çekmece) açar; alt satırda "TL no · firma". Kalıbın `baglanti` hücresi;
      // `altDugmede`: alt satır AYNI düğmenin içindedir (prototip: iki satır tek düğme); `vurgu: 'duz'`: ad 600 + alt satır 400, altı çizgisiz (kalıp seçenekleri, TSR-304d).
      hucre: (k, ac) => {
        const alt = firmaVeyaProje(k)
        return { baglanti: { ad: k.ad, alt: alt === null ? k.no : `${k.no} · ${alt}`, onClick: ac, altDugmede: true, vurgu: 'duz' } }
      },
    },
    {
      id: 'kaynak',
      ad: M('tl.c-kaynak'),
      genislik: 'var(--sutun-orta)',
      siralanir: true,
      metin: (k) => etiket(KAYNAK_ANAHTARLARI, k.kaynak),
      suzgecDeger: (k) => k.kaynak,
      // Prototipte Kaynak ve Tür seçenekleri VERİDEN gelir (liste-kalip.js `suzgec`: satır hücre yazılarından); sabit tam liste ("0" sayılı) çizilmez.
      suzgec: { baslik: M('tl.c-kaynak'), etiket: (kod) => etiket(KAYNAK_ANAHTARLARI, kod) },
      hucre: (k) => etiket(KAYNAK_ANAHTARLARI, k.kaynak),
    },
    {
      id: 'urun',
      ad: M('tl.c-urun'),
      hiza: 'sag',
      genislik: 'var(--sutun-kisa)',
      siralanir: true,
      metin: (k) => String(k.urunler.length),
      siraAnahtar: (k) => k.urunler.length,
      hucre: (k) => k.urunler.length,
    },
    {
      id: 'durum',
      ad: M('tl.c-durum'),
      genislik: 'var(--sutun-rozet)',
      siralanir: true,
      metin: (k) => etiket(DURUM_ANAHTARLARI, k.durum),
      suzgecDeger: (k) => k.durum,
      // Blok başlığı prototipte "Görünümler" (tk.tt-gorunumler): durum süzgeci kayıtlı görünüm gibi sol sütunun başında durur.
      suzgec: { baslik: M('tk.tt-gorunumler'), etiket: (kod) => etiket(DURUM_ETIKETLERI, kod), degerler: blokDurumlari },
      hucre: (k) => ({ rozetler: [{ ad: etiket(DURUM_ANAHTARLARI, k.durum), sinif: durumSinifi(k.durum) }] }),
    },
    {
      id: 'tarih',
      ad: M('tl.c-tarih'),
      genislik: 'var(--sutun-orta)',
      siralanir: true,
      metin: (k) => panelTarih(k.olusturma),
      siraAnahtar: (k) => tarihMs(k.olusturma),
      hucre: (k) => panelTarih(k.olusturma),
    },
    {
      // Bölüm (prototip :91 `(t.bolum || 'satis')`): `satis_talep` Satış'ın tablosudur ve bölüm kolonu yoktur; her talep Satış bölümündedir. Servis ve Müşteri hizmetleri
      // seçenekleri prototipte yalnız sayısı sıfırdan büyükse çizilir; bu tabloda onlar hiç olmadığı için çizilmez (sayı uydurulmaz).
      id: 'bolum',
      ad: M('tl.o-bolum'),
      yalnizSuzgec: true,
      metin: () => BOLUM_SATIS,
      suzgecDeger: () => BOLUM_SATIS,
      suzgec: { baslik: M('tl.o-bolum'), etiket: () => M('pn.g-satis'), degerler: [BOLUM_SATIS] },
      hucre: () => M('pn.g-satis'),
    },
    {
      id: 'tur',
      ad: M('tl.o-tur'),
      yalnizSuzgec: true,
      metin: (k) => etiket(TUR_ANAHTARLARI, k.tur),
      suzgecDeger: (k) => k.tur,
      suzgec: { baslik: M('tl.o-tur'), etiket: (kod) => etiket(TUR_ANAHTARLARI, kod) },
      hucre: (k) => etiket(TUR_ANAHTARLARI, k.tur),
    },
  ]

  /**
   * Yan süzgeçte, kalıbın durum/kaynak/tür bloklarından sonra prototipin Görünüm (Liste · Özet tablo), Grupla ve İndir blokları (Kullanıcılar ekranındaki `rayDuzeni` yolu).
   * Arka ucu olmayan her öğe devre dışı düğmedir ve ipucu "Henüz açık değil" der: Özet tablo ve gruplama KVKK gerekçesiyle kapalıdır (`kapat`), Excel indirmesi için iz yazan
   * bir sunucu eylemi YOKTUR ve kalıbın tarayıcıda dosya üreten dışa aktarması kapalıdır; iz yazılmadan dosya üretilmez. Grupla adayları kalıbın kuralıyla seçilir.
   */
  const rayDuzeni = (varsayilan: FilterRailBlok[], { sonucBos }: { sonucBos: boolean }): FilterRailBlok[] => {
    const henuz = M('pu.henuz-acik-degil')
    const kapali = (ad: string) => ({ ad, disabled: true, ipucu: henuz })
    const adaylar = grupAdaylari(kayitlar, sutunlar, ['kaynak'])
    const indir: FilterRailBlok[] = kayitlar.length === 0 ? [] : [{ id: '__indir', baslik: M('ds.belge-indir'), ogeler: [kapali(M('liste.excel'))] }]
    // Süzgeç/arama sonucu boşken (prototip) ray yalnız süzgeç blokları + İndir taşır: Görünüm ve Grupla çizilmez.
    if (sonucBos) return [...varsayilan, ...indir]
    return [
      ...varsayilan,
      { id: '__gorunum', baslik: M('t.gorunum'), ogeler: [{ ad: M('t.liste'), secili: true }, kapali(M('liste.ozet-tablo'))] },
      { id: '__grupla', baslik: M('t.grupla'), ogeler: [{ ad: M('t.gruplama-yok'), secili: true }, ...adaylar.map((id) => kapali(sutunlar.find((s) => s.id === id)?.ad ?? id))] },
      ...indir,
    ]
  }

  return (
    <IstemciListe<TalepKaydi>
      // Prototip ortak liste-kalip.js (Talepler): seçim arama, süzgeç, sayfa değişince kalır (satır no ölçülemedi).
      secimKurali="kal"
      ad="talepler"
      aracAraligi="dar"
      durumKabukta
      durumGorunumu="yazi"
      sutunSagda
      // Prototip (PanelTalepler.dc.html `L` + liste-kalip.js `uy`): yalnız Durum sayıları sabittir; Kaynak ve Tür sayıları Durum süzgecini izler,
      // durum seçimi kayıt bırakmazsa o bloklarda yalnız "Hepsi" kalır ve blok çizilmez (İndir kalır).
      sayilarSabit={['durum']}
      bosTemizle={false}
      telefonSayi="yok"
      etiket={M('pn.talepler')}
      sutunAnahtar="vh-talepler"
      sutunlar={sutunlar}
      kayitlar={kayitlar}
      kimlik={(k) => k.id}
      metin={metin}
      dil={dil}
      sorgu={sorgu}
      varsayilanSira={{ id: 'tarih', yon: 'azalan' }}
      ilkYon="azalan"
      suzgecSutunlari={['durum', 'kaynak', 'tur']}
      aracSuzgecAyarlari={[
        // Durum sol sütundadır (OPS #3933; prototip gor28: Hepsi n, sonra durumlar); araç satırında yalnız Bölüm ve Tür açılırı kalır.
        { sutun: 'bolum', baslik: M('tl.o-bolum'), hepsi: (n) => doldur(M('tkp.hepsi'), n), oge: (ad, n) => `${ad} ${n}` },
        // Prototip :93 "toplam sayı yalnız ilk satırda": Tür'ün "Hepsi" seçeneğinde sayı yok.
        { sutun: 'tur', baslik: M('tl.o-tur'), hepsi: () => M('pf.g-hepsi'), oge: (ad, n) => `${ad} ${n}`, tohum: [...new Set(kayitlar.map((k) => k.tur))] },
      ]}
      satirEylemleri={() => [{ ad: M('tl.e-ac'), bakisAc: true }]}
      suzgecTercihi={DURUM_TERCIHI}
      aramaMetni={aramaMetni}
      aramaAdreste={false}
      aramaVurgusu={false}
      // Boş metin (prototip PanelTalepler.dc.html:91 `bos: st.durum === 'alindi' ? 'tl.bos-yeni' : 'tl.bos'`; prototipte `st.durum` hiç değişmediği için hep "Yeni" der, bu prototip kusuru: kod iki metin öngörür, OPS kararı 27 Aralık).
      // Süzgeç yokken ya da durum "Yeni" iken tl.bos-yeni, başka durum süzülürken tl.bos; arama ya da başka süzgeç (Kaynak, Tür, Bölüm) varsa "Süzgece uyan kayıt yok." (bosSuzgec).
      bos={M('tl.bos-yeni')}
      bosSuzgec={M('talep.suzgec-bos')}
      bosSecimli={({ suzgec, arama }) => {
        if (arama !== '' || Object.keys(suzgec).some((k) => k !== 'durum')) return undefined
        return suzgec.durum === undefined || suzgec.durum === 'alindi' ? M('tl.bos-yeni') : M('tl.bos')
      }}
      satirDurumu={(k) => ({ soluk: k.durum === 'reddedildi' })}
      kapat={{ disaAktar: KAPAT_GEREKCESI, gruplama: KAPAT_GEREKCESI, ozet: KAPAT_GEREKCESI, gorunum: KAPAT_GEREKCESI }}
      ust={kesildi ? <p role="status">{M('talep.kesildi').split('{n}').join(String(sinir))}</p> : undefined}
      suzgecBlokDuzeni={rayDuzeni}
      tabloYerine={kayitlar.length === 0 ? <TalepBaslangicKartlari metin={metin} /> : undefined}
      bakis={(k): ListeBakisi => ({
        baslik: M('tl.baslik-talep').split('{no}').join(k.no),
        // Alan satırları DS'in `ozet` listesiyle (dl, çizgisiz, 600 yazı) DEĞİL, prototipin hairline satırlarıyla `Ayrinti` içinde çizilir (PanelTalepler.dc.html çekmece).
        govde: <Ayrinti kayit={k} M={M} ozet={ozetSatirlari(k, M, etiket)} henuzAcikGoster={basilan === k.id} />,
        altEylemler: cevrilebilir(k) ? altEylemleri(M, () => setBasilan(k.id)) : undefined,
      })}
    />
  )
}

/** Verisi olmayan alanın yazısı (prototip PanelTalepler.dc.html `ozet`: `|| '–'`): satır çizilir, değer "—" olur. */
const VERISIZ = '—'

/**
 * Çekmece alanları (prototip `ozet`, 13 sabit satır: Bölüm · Tür · Kaynak · Tarih · Kişi · İletişim · Proje · Proje durumu · Kanal · Zaman · Kampanya izni · Uygulama · İhtiyaç;
 * Not ve Ret nedeni yalnız doluysa). Verisi olmayan satır çizilir ve "—" der (satır sayısı talepten talebe oynamaz). Bölüm: `satis_talep` Satış'ın tablosudur.
 */
function ozetSatirlari(k: TalepKaydi, M: (a: string) => string, etiket: (h: Readonly<Record<string, string>>, kod: string) => string): Array<[string, ReactNode]> {
  const birles = (...parcalar: Array<string | null>): string => parcalar.filter((p): p is string => p !== null && p !== '').join(' · ')
  const doluya = (v: string): string => (v === '' ? VERISIZ : v)
  const teknik = k.teknik === null ? '' : birles(k.teknik.debi === null ? null : `${k.teknik.debi} m³/h`, k.teknik.basinc === null ? null : `${k.teknik.basinc} Pa`, k.teknik.ses === null ? null : etiket(SES_ANAHTARLARI, k.teknik.ses))
  const satirlar: Array<[string, ReactNode]> = [
    [M('tl.o-bolum'), M('pn.g-satis')],
    [M('tl.o-tur'), etiket(TUR_ANAHTARLARI, k.tur)],
    [M('tl.o-kaynak'), etiket(KAYNAK_ANAHTARLARI, k.kaynak)],
    [M('tl.o-tarih'), panelTarih(k.olusturma)],
    [M('tl.o-kisi'), doluya(birles(k.ad, k.firma, k.rol === null ? null : etiket(ROL_ANAHTARLARI, k.rol)))],
    [M('tl.o-iletisim'), doluya(birles(k.eposta, k.telefon))],
    [M('tl.o-proje'), doluya(birles(k.firma, k.projeAdi, k.il))],
    [M('tl.o-prj-durum'), doluya(k.projeDurumu === null ? '' : etiket(PROJE_DURUMU_ANAHTARLARI, k.projeDurumu))],
    [M('tl.o-kanal'), doluya(k.kanallar.map((c) => etiket(KANAL_ANAHTARLARI, c)).join(', '))],
    [M('tl.o-zaman'), doluya(k.zaman === null ? '' : etiket(ZAMAN_ANAHTARLARI, k.zaman))],
    [M('tl.o-izin'), k.izin ? M('tl.izin-var') : M('tl.izin-yok')],
    [M('tl.o-uygulama'), doluya(k.ihtiyac ?? '')],
    [M('tl.o-ihtiyac'), doluya(teknik)],
  ]
  if (k.not !== null && k.not !== '') satirlar.push([M('tl.o-not'), k.not])
  if (k.redNedeni !== null) satirlar.push([M('tl.o-red'), etiket(RED_ANAHTARLARI, k.redNedeni)])
  return satirlar
}

/** Prototip çekmecesi (PanelTalepler.dc.html): alan/ürün satırı hairline üst çizgili, 13 px/400; etiket sütunu 132 px (kolon-mini 120 + bosluk-12). */
const SATIR_CIZGISI = 'var(--cizgi-ince) solid hsl(var(--border-row))'
const SATIR: CSSProperties = { padding: 'var(--bosluk-6) 0', borderTop: SATIR_CIZGISI, fontSize: 'var(--size-body-small)', fontWeight: 400, color: 'hsl(var(--text-strong))' }
const SATIR_LISTESI: CSSProperties = { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }
const ARA_BASLIK: CSSProperties = { margin: 0, fontSize: 'var(--size-h3)', fontWeight: 600, lineHeight: 1.3 }
const GOVDE_SOLUK: CSSProperties = { margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }

/**
 * Çekmece gövdesi (prototip sırası): alan satırları (13 sabit satır, hairline), istenen ürünler ve Cari bölümü. Cari eşleme (e-posta/telefon ya da aday cari) bu dilimde yok:
 * bölüm başlığı çizilir, altında "Henüz açık değil" yazar (veri uydurulmaz). İşlem düğmeleri gövdede DEĞİL, kalıbın `altEylemler` yuvasındadır (sabit alt çubuk, `altEylemleri`);
 * onlara basılınca nedeni ("Henüz açık değil") ürünlerin altında bir satır olarak yazılır (`henuzAcikGoster`).
 */
function Ayrinti({ kayit, M, ozet, henuzAcikGoster }: { kayit: TalepKaydi; M: (a: string) => string; ozet: Array<[string, ReactNode]>; henuzAcikGoster: boolean }) {
  const satirlar = ozet
  const hedef = M('pu.henuz-acik-degil')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      {satirlar.length === 0 ? null : (
        <dl style={SATIR_LISTESI} data-talep-alanlar="">
          {satirlar.map(([ad, deger]) => (
            <div key={ad} style={{ ...SATIR, display: 'grid', gridTemplateColumns: 'calc(var(--kolon-mini) + var(--bosluk-12)) minmax(0, 1fr)' }}>
              <dt style={{ color: 'hsl(var(--text-body))' }}>{ad}</dt>
              <dd style={{ margin: 0, minWidth: 0, overflowWrap: 'anywhere' }}>{deger}</dd>
            </div>
          ))}
        </dl>
      )}
      <section aria-label={M('tl.urunler')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
        <h3 style={ARA_BASLIK}>{M('tl.urunler')}</h3>
        {kayit.urunler.length === 0 ? (
          <p style={GOVDE_SOLUK}>{M('tl.urun-yok')}</p>
        ) : (
          <ul style={SATIR_LISTESI}>
            {kayit.urunler.map((u, i) => (
              <li key={`${u.sku}:${i}`} style={{ ...SATIR, display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
                <span>{u.sku === '' || u.sku === u.ad ? u.ad : `${u.ad} · ${u.sku}`}</span>
                <span>×{u.adet}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section data-talep-cari="" aria-label={M('tl.cari')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
        <h3 style={ARA_BASLIK}>{M('tl.cari')}</h3>
        <p style={GOVDE_SOLUK}>{hedef}</p>
      </section>
      {henuzAcikGoster && cevrilebilir(kayit) ? (
        <p data-talep-islem-not="" role="status" style={{ ...GOVDE_SOLUK, fontWeight: 600 }}>
          {hedef}
        </p>
      ) : null}
    </div>
  )
}
