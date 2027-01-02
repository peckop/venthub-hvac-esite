'use client'

import { useRouter } from 'next/navigation'
import { type ReactNode, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ds/button/Button'
import { PanoOzet, type PanoOzetOge } from '@/components/ds/data/PanoOzet'
import { DepoKapsamiBaglam } from '@/components/ds/listing/DepoKapsami'
import { FilterRail, type FilterRailBlok } from '@/components/ds/listing/FilterRail'
import { ListToolbar } from '@/components/ds/listing/ListToolbar'
import { Chip } from '@/components/ds/surface/Chip'
import { IstemciListe } from '@/components/panel/liste'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import { motor } from '@/lib/panel/liste/motor'
import { BOS_DURUM, type ListeDurumu } from '@/lib/panel/liste/tipler'
import { sayfaAdresi } from '@/lib/panel/adres'
import { ACIK_DURUMLAR, durumAnahtari, LISTE_DURUMLARI } from '@/lib/panel/teklifler/durum'
import { acikSayisi, CEVAP_GUN, durumPayi, HIZLI_KAPALI, hizliCoz, type HizliKimlik, hizliSayilari, hizliUyar, kazanmaOrani, ortalamaKar, panoSutunlari, paraToplami, siteKaynagiMi, tarihUyar as tarihUyarKaydi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import { doldur, doldurSayili } from '@/lib/panel/teklifler/doldur'
import { karOrani, type TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import type { TarihAraligi } from '@/lib/panel/teklifler/suzgec'
import type { AdayOkumasi, SorumluSonucu } from '@/lib/panel/teklifler/sorumlu-yazma'

import { type GorunumKipi, gorunumDeposuKur, TeklifAracSag } from './arac-sag'
import { useBaslikOzetiYuvasi } from './baslik-ozeti'
import { type CsvEylemi, csvIndir } from './csv-indir'
import { useEkranSuzgeciYuvasi } from './ekran-suzgeci'
import { useIcGenislik } from './ic-genislik'
import { OnizlemePaneli } from './onizleme-paneli'
import { SorumluPaneli } from './sorumlu-paneli'
import { teklifPanoKarti } from './pano-kart'
import { onizlemeAcikMi, onizlemeTercihiAbone, onizlemeTercihiEtkin, onizlemeTercihiOku, onizlemeTercihiYaz } from './onizleme-tercihi'
import { aramaAlanlari, aramaAlanMetni, aramaMetni, gecikmeYazisi, karYazisi, yuzdeYazisi, numaraEylemleri, panoyaKopyala, satirEylemleri, teklifBakisi, teklifSutunlari } from './tablo'
import { TeklifPanosu } from './teklif-panosu'

/**
 * Teklifler listesi (STS-141): SALT OKUNUR. Ortak panel liste kalıbının İSTEMCİ kipiyle (`IstemciListe`) çizilir: arama, durum süzgeci, sıralama, sayfalama, satır önizleme,
 * numara menüsü, Tablo · Kart · Pano · Takvim TEK seçici (ek görünümler), durum şeridi (özet yazısı). Teklifler'e özgü parçalar: sayaç kartları, çip satırı, durum payı çubuğu ve sol rayın
 * (prototip FilterRail: Görünümler · Durumlar · Kâr aralığı* · Sorumlu · Tarih) blokları. *Kâr yalnız maliyet yetkisinde. Durum adreste durur (`?hz=`, `?tarih=`, `?kaynak=site`; yazım
 * `history.replaceState`, geri tuşu ve kayıtlı görünüm açılışı `popstate` ile okunur); kâr aralığı ve sorumlu süzgeci yalnız bellektedir (adrese yazılmaz).
 *
 * Yazan HİÇBİR işlem yoktur: Gönder, Kabul, Siparişe, Revize, Kayıp, İptal, Sil ve Yeni teklif prototipteki yerinde, KAPALI çizilir ("Henüz açık değil"); Takvim görünümü de.
 * KVKK: arama metni adrese yazılmaz (müşteri adı URL'e sızmaz) ve kayıtlı görünüme girmez; kalıbın tarayıcıda dosya üreten dışa aktarma menüsü KAPALIDIR (denetim izini atlatırdı):
 * CSV sunucu eylemiyle gelir (önce iz, iz yoksa dosya yok); başlıkta düğmesi yoktur (prototipte yok).
 * Kâr/maliyet: DEĞER yalnız `maliyetYetkisi` olan rolün istemci prop'una girer (sunucuda `yetkiyeGoreSuz`); yetkisizde Kâr sütunu, ortalama kâr özeti ve kâr aralığı bloğu hiç çizilmez.
 *
 * Kalıp yuvaları (TSR-304c, prototip teklifler-mantik.js): başlık özeti (`ozetBaslik`; bu bileşen özeti `BaslikOzetiYuvasi`na yazar, sayfa başlığı oradan çizer), araç satırı sağı
 * (`aracSag`: Grupla · Önizleme), sağ önizleme paneli (`sagPanel`; liste iç genişliği >= 1008 ve tercih açıkken, satır seçimi `onSatir` ile, o durumda hızlı bakış çekmecesi kapalı)
 * ve ek görünüm sol paneli (`ekGorunumSolPanel`: Pano'da aynı Görünümler · Durumlar · Tarih rayı).
 */
export type { TarihAraligi }

/**
 * ÖLÇÜM yolunun ayarı (yalnız `(panel-olcum)` sayfası verir; üretim sayfası vermez): prototip ölçümünde görünen ama gerçek veride karşılığı olmayan iki değer.
 * `benim` (isteğe bağlı): sol raydaki "Benim" sayısını sabitler; verilmezse kayıtlardan sayılır. Prototipte de sayı kayıtlardan çıkar (`teklifler-mantik.js` 47, `BEN_L.includes(b.sorumlu)`),
 * bu yüzden ölçüm sayfası da vermez (STS-159 F5: sabit 12 yerine sorumlusu Mehmet Demir olan 6 kayıt). Ayar varken "Onay bekliyor" sayacı "0 / Bekleyen yok" gösterir (gerçek veride "—" ve "Henüz açık değil":
 * iç onay kaydı yok, durum alanında onay_bekliyor yok); sol raydaki "Onay bekliyor" yan sayısı da ayar varken "0", gerçek veride boştur. Hepsi basılamaz kalır.
 */
export interface OlcumAyari {
  readonly benim?: number
}

export interface TeklifListesiProps {
  teklifler: readonly TeklifKaydi[]
  /** İşletme günü (`YYYY-MM-DD`), sunucudan: sunucu ve istemci aynı değeri görür. */
  bugun: string
  dil: 'tr' | 'en'
  metin: Readonly<Record<string, string>>
  kesildi: boolean
  sinir: number
  ilk: { hizli: HizliKimlik; tarih: TarihAraligi; site: boolean }
  /** Sayfanın `searchParams`'ından üretilmiş `lk-` sorgusu. */
  sorgu?: string
  /** Kâr/maliyet değerini görebilen rol (SUNUCUDA belirlenir; varsayılan kapalı). Kapalıyken kayıtlarda kâr değeri zaten yoktur. */
  maliyetYetkisi?: boolean
  /** Sorumlu okuması düştü (STS-154): "Benim" sayısı "–" ve kapalıdır ("0" yalanı yok); liste ve öteki ray öğeleri çalışır. */
  sorumluOkunamadi?: boolean
  /** Toplu "Dışa aktar" (STS-162): sunucu eylemi (önce denetim izi). Verilmezse (ölçüm yolu) düğme basılınca "Henüz açık değil" yazar ve hiçbir çağrı yapılmaz. */
  csvEylemi?: CsvEylemi
  /** Ölçüm yolunun ayarı; üretimde verilmez. */
  olcum?: OlcumAyari
  /**
   * "Sorumlu değiştir" toplu işlemi (STS-154; prototip 166). `degistirebilir`: teklif alanında 'degistir' yetkisi (SUNUCUDA sorulur; yetkisiz kullanıcıda toplu işlem prototipteki gibi HİÇ çizilmez).
   * Verilmezse (ölçüm yolu, yazma eylemi yok) öğe kapalı çizilir. Yetki yalnız görünürlüktür: asıl kapı `quote_sorumlu_ata` içindedir.
   */
  sorumluEylemi?: {
    readonly degistirebilir: boolean
    readonly adaylariGetir: () => Promise<AdayOkumasi>
    readonly ata: (teklifler: readonly string[], kullanici: string) => Promise<SorumluSonucu>
  }
  /** Tablo · Kart · Pano · Takvim görünüm anahtarı simge adresleri (kabuk varlığı; sunucu tarafı verir, istemci SVG içe almaz). Verilmezse simgesiz. */
  gorunumSimgeleri?: { tablo: string; kart: string; pano: string; takvim: string }
}

type KarAraligi = '' | '18' | '20'

/** Kapalı panel için sabit boş dizi (her çizimde yeni dizi panel etkisini yeniden koşturmasın). */
const SORUMLU_BOS: readonly string[] = []

const KAPAT_GEREKCESI = 'Teklif listesi müşteri adı taşır; dışa aktarma yalnız sunucu eyleminden gelir (önce denetim izi yazılır), kalıbın tarayıcı menüsü izi atlatırdı.'
const KAPAT_OZET = 'Özet tablosu bu dilimde istenmedi; gruplama araç satırındaki Grupla düğmesinden açılır.'
const KAPAT_BAKIS = 'Sağ önizleme paneli açıkken satır önizlemesi panelde yerleşik gösterilir; çekmece aynı kaydı ikinci kez açmasın.'

/** Sayaç kartları (prototip `KART0.teklif`): işi bekleyen en çok dört hızlı görünüm. */
const SAYACLAR = ['onay', 'cevapsiz', 'dolacak', 'siparise'] as const satisfies readonly HizliKimlik[]

/** Hızlı görünümlerin sırası (prototip 128). */
const HIZLI_SIRA = ['acik', 'benim', 'suresi', 'onay', 'siparise', 'dolacak', 'cevapsiz', 'kazanilan', 'kaybedilen', 'musterisiz'] as const satisfies readonly HizliKimlik[]

function adresYaz(ek: Readonly<Record<string, string>>): void {
  try {
    const p = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(ek)) {
      if (v === '') p.delete(k)
      else p.set(k, v)
    }
    const qs = p.toString()
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs === '' ? '' : `?${qs}`}${window.location.hash}`)
  } catch {
    // Adres yazılamıyorsa durum yalnız bellekte kalır.
  }
}

/** Adresteki Teklifler parametreleri (geri tuşu ve kayıtlı görünüm açılışı). `grup`: kalıbın gruplama parametresi (`lk-g`) dolu mu. */
function adrestenOku(): { hizli: HizliKimlik; tarih: TarihAraligi; site: boolean; grup: boolean } {
  const p = new URLSearchParams(window.location.search)
  const t = p.get('tarih')
  return { hizli: hizliCoz(p.get('hz') ?? undefined), tarih: t === '7' || t === '30' ? t : '', site: p.get('kaynak') === 'site', grup: (p.get('lk-g') ?? '') !== '' }
}

/** İlk gruplama: sayfa sorgusunda `lk-g` yoksa varsayılan açık (durum); varsa kullanıcının seçimi (boş değer = gruplama yok). */
function ilkGrup(sorgu: string | undefined): boolean {
  const g = (sorgu ?? '').split('&').find((p) => p.startsWith('lk-g='))
  return g === undefined ? true : g.length > 'lk-g='.length
}

/** Liste kalıbı adresi yalnız `popstate`'te yeniden okur (kayıtlı görünüm açılışıyla aynı yol): adres yazıldıktan sonra kalıba "adres değişti" haberi. */
function adresDegistiBildir(): void {
  try {
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }))
  } catch {
    // Olay gönderilemiyorsa liste yeni adresi bir sonraki gezinmede okur.
  }
}

/** Kayıtlı görünüm deposu (DS `ListToolbar.gorunumKayit`): aynı depoyu araç çubuğundaki "Görünümü kaydet" yazar; değişince `vh-gorunum` olayı gelir. */
const kayitliAbone = (f: () => void): (() => void) => {
  window.addEventListener('vh-gorunum', f)
  return () => window.removeEventListener('vh-gorunum', f)
}

/** Gruplama varsayılan olarak duruma göredir (prototip `vh-tk-grup` varsayılan açık); sorguda `lk-g` varsa kullanıcının seçimi geçerlidir. */
function grupluSorguYap(sorgu: string | undefined): string | undefined {
  return (sorgu ?? '').split('&').some((p) => p.startsWith('lk-g=')) ? sorgu : ['lk-g=durum', ...(sorgu === undefined || sorgu === '' ? [] : [sorgu])].join('&')
}

export function TeklifListesi({ teklifler, bugun, dil, metin, kesildi, sinir, ilk, sorgu, maliyetYetkisi = false, sorumluOkunamadi = false, csvEylemi, olcum, sorumluEylemi, gorunumSimgeleri }: TeklifListesiProps) {
  const M = (a: string): string => metin[a] ?? ''
  const yonlendirici = useRouter()
  // Sorumlu paneli: açıldığı andaki seçim (kimlikler); null = kapalı. Seçim kalıpta kalır, panel kendi kopyasını taşır.
  const [sorumluPanel, setSorumluPanel] = useState<readonly string[] | null>(null)
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  const [hizli, setHizli] = useState<HizliKimlik>(ilk.hizli)
  const [tarih, setTarih] = useState<TarihAraligi>(ilk.tarih)
  const [site, setSite] = useState(ilk.site)
  const [kar, setKar] = useState<KarAraligi>('')
  const [sorumlu, setSorumlu] = useState('')
  const [grup, setGrup] = useState(() => ilkGrup(sorgu))
  const [durumKodu, setDurumKodu] = useState('')
  // Arama metni ve kalıp süzgeçleri YALNIZ bellekte (adrese ve depoya yazılmaz): çip satırı, özet ve alt toplam ekranda süzülen kümeyi bunlarla hesaplar.
  const [arama, setArama] = useState('')
  const [listeSuzgec, setListeSuzgec] = useState<Readonly<Record<string, string>>>({})
  // Arama kutusunu ve kalıp süzgeçlerini dışarıdan temizlemek için liste yeniden kurulur (kalıp bu durumu dışarı açmaz): yeni sorgu o anki adrestir.
  const [listeAnahtari, setListeAnahtari] = useState(0)
  const [listeSorgusu, setListeSorgusu] = useState(sorgu)
  const [secilen, setSecilen] = useState<string | null>(null)
  const [kopyaIletisi, setKopyaIletisi] = useState('')
  const baglam = { M, dil, bugun, maliyetYetkisi } as const
  // Numara menüsü: numarayı ya da liste sayfasının adresini panoya yazar (veri yazmaz). Pano yoksa/izin yoksa kısa ileti verir (sessizce kapalı davranmaz).
  // Teklif başına ayrı sayfa olmadığından "bağlantı" mevcut güvenli adres üreticisiyle üretilen Teklifler liste adresidir; kişisel veri taşımaz.
  const kopyala = (tur: 'no' | 'bag', t: TeklifKaydi): void => {
    const metinKopya = tur === 'no' ? (t.no ?? '') : `${window.location.origin}${sayfaAdresi(dil, 'teklifler')}`
    void panoyaKopyala(metinKopya).then((ok) => setKopyaIletisi(ok ? M('nm.kopyalandi') : M('tkl.kopya-yok')))
  }
  const acikDegil = M('pu.henuz-acik-degil')

  useEffect(() => {
    const f = (): void => {
      const a = adrestenOku()
      setHizli(a.hizli)
      setTarih(a.tarih)
      setSite(a.site)
      setGrup(a.grup)
    }
    window.addEventListener('popstate', f)
    return () => window.removeEventListener('popstate', f)
  }, [])

  const hamKayitli = useSyncExternalStore(kayitliAbone, () => ListToolbar.gorunumKayit.ham(null), () => '[]')
  const kayitli = ListToolbar.gorunumKayit.coz(hamKayitli)

  // Sayfa başlığındaki (testte açılan) CSV düğmesi tıklanırken bu durumu okur: dosya ekranda süzülen kümeyi taşır. Arama metni yalnız bellekte kalır (adrese yazılmaz).
  const yuva = useEkranSuzgeciYuvasi()
  useEffect(() => {
    yuva?.yazGorunum({ hizli, tarih, site })
  }, [yuva, hizli, tarih, site])
  const [aramaAlan, setAramaAlan] = useState('')
  // Yalnız ekranda uygulanan süzgeç (sunucu bilmez): sorumlu, kâr aralığı (maliyet yetkisinde) ve alan seçiliyken yazılan arama. Biri varken CSV düğmesi kapanır, dosya ekrandaki kümeden farklı olmasın.
  const yalnizEkranda = sorumlu !== '' || (maliyetYetkisi && kar !== '') || (aramaAlan !== '' && arama.trim() !== '')
  useEffect(() => {
    yuva?.yazEkranSuzgeci(yalnizEkranda)
  }, [yuva, yalnizEkranda])
  // Liste durumu (arama metni bellekte, adrese/depoya yazılmaz): CSV yuvasına, çiplere ve alt toplama. Durum KODU (taslak, kabul...) kişisel veri değildir.
  const listeIzle = useCallback(
    (d: Pick<ListeDurumu, 'arama' | 'suzgec'> & { aramaAlan?: string }): void => {
      yuva?.yazListe({ suzgec: d.suzgec, q: d.arama })
      setAramaAlan(d.aramaAlan ?? '')
      setDurumKodu(d.suzgec['durum'] ?? '')
      setArama(d.arama)
      setListeSuzgec(d.suzgec)
    },
    [yuva],
  )

  // Sağ önizleme paneli kararı (prototip `ONZ`, `yerOk`): liste kabının iç genişliği yeterli, tercih açık ve görünüm tablo. Tercih yerel depoda, kiracı kapsamlı anahtarla (yalnız '1' / '0').
  const [kok, setKok] = useState<HTMLDivElement | null>(null)
  const genislik = useIcGenislik(kok)
  const kapsam = useContext(DepoKapsamiBaglam)
  const tercih = useSyncExternalStore(onizlemeTercihiAbone, () => onizlemeTercihiOku(kapsam), () => null)
  const [gorunumDeposu] = useState(gorunumDeposuKur)
  const gorunumKipi = useSyncExternalStore(gorunumDeposu.abone, gorunumDeposu.oku, (): GorunumKipi => 'tablo')
  const dar = useDarEkran()
  const onizlemeBasili = onizlemeTercihiEtkin(genislik, tercih)
  // Sağ panel Tablo ve Kart görünümünde (prototip: Kart'ta da Önizleme paneli açık); Pano ve Takvim'de yok (TSR-307 K4).
  const panelAktif = (gorunumKipi === 'tablo' || gorunumKipi === 'kart') && onizlemeAcikMi(genislik, tercih)

  const tarihUyar = (t: TeklifKaydi): boolean => tarihUyarKaydi(t, tarih, bugun)
  const karUyar = (t: TeklifKaydi): boolean => !maliyetYetkisi || kar === '' || (karOrani(t) !== null && (karOrani(t) ?? 0) >= Number(kar))
  const sorumluUyar = (t: TeklifKaydi): boolean => sorumlu === '' || t.sorumlu?.ad === sorumlu
  const sorumluTaban = teklifler.filter((t) => (!site || siteKaynagiMi(t.kaynak)) && tarihUyar(t) && karUyar(t))
  // Hızlı görünüm sayıları seçili süzgeçlere (tarih, kaynak, kâr, sorumlu) uyar; sayı = o görünüme basınca çıkacak satır (prototip `taban`).
  const taban = sorumluTaban.filter(sorumluUyar)
  const sayilar = hizliSayilari(taban, bugun)
  const liste = taban.filter((t) => hizliUyar(hizli, t, bugun))
  const suzgecVar = hizli !== '' || tarih !== '' || site || (maliyetYetkisi && kar !== '') || sorumlu !== ''
  const secilenKayit = secilen === null ? undefined : liste.find((t) => t.id === secilen)

  const sutunlar = teklifSutunlari(baglam)
  // Ekranda süzülen küme (prototip `L`): hızlı görünüm + durum + arama + kalıp süzgeçleri; başlık özeti ve alt toplam bunu sayar. Kalıbın kendi motoruyla, ekranla AYNI sonuç.
  const gorunenler = motor({
    kayitlar: liste,
    sutunlar,
    kimlik: (t) => t.id,
    durum: { ...BOS_DURUM, arama, suzgec: listeSuzgec },
    dil,
    tumu: true,
    aramaMetni: (t) => aramaMetni(t, M),
  }).suzulen
  // Durumlar bloğunun sayıları (prototip `sDur = suz(Lq, 'durum')`, teklifler-mantik.js 55/148): hızlı görünümden ÖNCE ve durum süzgeci DIŞINDA alınır, arama dahil;
  // "Açık" ya da bir durum seçiliyken de bütün durumların sayısı görünür. Kalıp kendi sayılarını hızlı görünüm uygulanmış kayıtlardan çıkarır, bu yüzden ray bloğu bunlarla ezilir.
  const durumTabani = motor({
    kayitlar: taban,
    sutunlar,
    kimlik: (t) => t.id,
    durum: { ...BOS_DURUM, arama },
    dil,
    tumu: true,
    aramaMetni: (t) => aramaMetni(t, M),
  }).suzulen
  const durumSayisi = (kod: string): number => durumTabani.filter((t) => t.durum === kod).length

  const hizliSec = (k: HizliKimlik): void => {
    const yeni = hizli === k ? '' : k
    setHizli(yeni)
    adresYaz({ hz: yeni })
  }
  const tarihSec = (t: TarihAraligi): void => {
    setTarih(t)
    adresYaz({ tarih: t })
  }
  const siteKaldir = (): void => {
    setSite(false)
    adresYaz({ kaynak: '' })
  }
  // Grupla düğmesi (prototip `vh-tk-grup`): gruplama kalıpta adres parametresidir (`lk-g`); adres yazılır ve kalıba haber verilir (kayıtlı görünüm açılışıyla aynı yol).
  const grupDegistir = (): void => {
    const yeni = !grup
    setGrup(yeni)
    adresYaz({ 'lk-g': yeni ? 'durum' : '', 'lk-p': '' })
    adresDegistiBildir()
  }
  // Pano'daki Durumlar bloğu tablodaki durum süzgeciyle AYNI süzgeçtir: adres yazılır (`lk-s-durum`) ve kalıba haber verilir. Adreste `lk-g` yoksa varsayılan gruplama korunur.
  const durumSec = (kod: string): void => {
    const gVar = new URLSearchParams(window.location.search).has('lk-g')
    adresYaz({ 'lk-s-durum': kod, 'lk-p': '', ...(grup && !gVar ? { 'lk-g': 'durum' } : {}) })
    adresDegistiBildir()
  }
  /** Listeyi o anki adresle yeniden kurar: kalıbın içindeki arama metni ve süzgeçler sıfırlanır (arama adreste durmadığından yalnız böyle temizlenir). */
  const listeyiYenile = (): void => {
    // Gruplama kapalıysa adreste `lk-g` yoktur (boş değer silinir); yeniden kurulan liste varsayılanı (açık) uygulamasın diye boş `lk-g=` eklenir.
    const q = window.location.search.replace(/^\?/, '')
    const grupBos = !grup && !q.split('&').some((p) => p.startsWith('lk-g=')) ? 'lk-g=' : ''
    setListeSorgusu([q, grupBos].filter((p) => p !== '').join('&'))
    setListeAnahtari((n) => n + 1)
    setArama('')
  }
  const aramaKaldir = (): void => listeyiYenile()
  const temizle = (): void => {
    setHizli('')
    setTarih('')
    setSite(false)
    setKar('')
    setSorumlu('')
    adresYaz({ hz: '', tarih: '', kaynak: '', 'lk-s-durum': '', 'lk-p': '' })
    listeyiYenile()
  }
  const karSec = (k: KarAraligi): void => setKar(k)
  const sorumluSec = (ad: string): void => setSorumlu(ad)
  const onizlemeDegistir = (): void => onizlemeTercihiYaz(kapsam, !onizlemeBasili)

  // Başlık özeti (prototip `PANO.ozet` → PanelShell `baslik-ek`): açık · kazanma · [ortalama kâr marjı] · süresi dolacak · cevapsız; öğeler hızlı görünümü açar/kapar.
  const ozetSayilari = hizliSayilari(gorunenler, bugun)
  const kazanma = kazanmaOrani(gorunenler)
  const ortKar = maliyetYetkisi ? ortalamaKar(gorunenler) : null
  const acikToplam = paraToplami(gorunenler.filter((t) => ACIK_DURUMLAR.includes(t.durum)))
  const acikToplamYazisi = acikToplam === null ? '' : tutarYazisi(acikToplam.toplam, acikToplam.para, yerel)
  const ozetOgeleri = (): PanoOzetOge[] => [
    { ad: M('tk.hz-acik'), deger: `${acikSayisi(gorunenler)}${acikToplamYazisi === '' ? '' : ` · ${acikToplamYazisi}`}`, onClick: () => hizliSec('acik'), secili: hizli === 'acik' },
    { ad: M('so.s-kazanma'), deger: kazanma === null ? '—' : yuzdeYazisi(kazanma, dil), ipucu: M('so.kisi-alt') },
    ...(ortKar === null ? [] : [{ ad: M('tk.pano-o-kar'), deger: karYazisi(ortKar, dil), ipucu: M('tk.k-oran') }]),
    { ad: M('tk.hz-dolacak'), deger: String(ozetSayilari.dolacak), uyari: ozetSayilari.dolacak > 0, onClick: () => hizliSec('dolacak'), secili: hizli === 'dolacak' },
    { ad: M('tk.hz-cevapsiz'), deger: String(ozetSayilari.cevapsiz), uyari: ozetSayilari.cevapsiz > 0, onClick: () => hizliSec('cevapsiz'), secili: hizli === 'cevapsiz', ipucu: doldur(M('tk.pano-cevapsiz-ipucu'), { n: CEVAP_GUN }) },
  ]
  const ozetYuvasi = useBaslikOzetiYuvasi()
  // Her çizimde en güncel öğeler yazılır (öğelerin tıklama işleyicileri o anki hızlı görünüme bağlıdır; bayat işleyici kalmasın). Yazım dış depoya yapılır, bu bileşeni yeniden çizmez.
  useEffect(() => {
    ozetYuvasi?.yaz(ozetOgeleri())
  })
  // Liste kalkınca (okuma hatası, sayfa değişimi) başlıkta eski özet kalmasın.
  useEffect(() => () => ozetYuvasi?.yaz([]), [ozetYuvasi])

  const tamToplam = (kimlik: HizliKimlik): string | null => {
    const t = paraToplami(taban.filter((x) => hizliUyar(kimlik, x, bugun)))
    return t === null ? null : tutarYazisi(t.toplam, t.para, yerel)
  }
  const hizliAd = (id: Exclude<HizliKimlik, ''>): string => M(`tk.hz-${id}`)

  // "Benim" açıkken (?hz=benim) sorumlu okuması düşmüşse boş liste "0 kayıt" yanılgısı verir: okunamadı metni gösterilir (STS-154).
  const benimOkunamadi = hizli === 'benim' && sorumluOkunamadi && liste.length === 0
  const bosMetin = benimOkunamadi ? M('tkl.sorumlu-okunamadi') : teklifler.length === 0 ? M('tkl.bos') : M('tk.liste-bos-suzgec')

  // Durum payı çubuğu (prototip html 18, `PANO.pay`, 112): görünen listenin (hızlı görünüm + durum + ARAMA uygulanmış `L`) açık durumlarının tutar payı.
  // Pay yalnız tutarı bilinen tekliflerden hesaplanır; tutarı olmayanlar çubuğa 0 gibi katılmaz ve çubuğun altında ayrıca yazılmaz (prototip `anaT` ek satır çizmez).
  const payDurumlari = panoSutunlari(gorunenler).acik
  const pay = durumPayi(gorunenler, payDurumlari).map((p) => ({ id: p.durum, oran: p.oran, ipucu: `${M(durumAnahtari(p.durum))} ${tutarYazisi(p.toplam, p.para, yerel)}` }))

  // Alt toplam satırı (prototip `toplam`, 182): "N tekliften M tanesi gösteriliyor" numara sütununda, tutar sütununda süzülen kümenin toplamı. Para birimleri karışıksa toplanmaz (yazıyla söylenir);
  // bir tutar eksikse toplam yazılmaz (uydurma toplam yok). Grup başlıklarındaki toplam kalıbın `toplamlayici` kuralıdır.
  const paralar = new Set(gorunenler.map((t) => t.para ?? ''))
  const gorunenToplam = paraToplami(gorunenler)
  const toplamSatiri: Record<string, string | number | null> = {
    no: doldurSayili(M, 'tk.tt-gosterilen', 'tkl.gosterilen-tek', teklifler.length, { m: gorunenler.length }),
    ...(gorunenler.length === 0 ? {} : paralar.size > 1 ? { tutar: doldur(M('dt.toplam-para'), { n: paralar.size }) } : gorunenToplam === null ? {} : { tutar: tutarYazisi(gorunenToplam.toplam, gorunenToplam.para, yerel) }),
  }

  // Çip satırı (prototip `cipler`, 131): arama, durum, kaynak, tarih, sorumlu; her çip kendi süzgecini kaldırır. Cari ve proje süzgeci bu ekranda yoktur (veri yok). Temizle yalnız çip varken çizilir.
  const durumCipi = LISTE_DURUMLARI.find((d) => d === durumKodu)
  const cipSayisi = (arama.trim() === '' ? 0 : 1) + (durumCipi === undefined ? 0 : 1) + (site ? 1 : 0) + (tarih === '' ? 0 : 1) + (sorumlu === '' ? 0 : 1)

  /**
   * Sol ray (prototip teklifler-mantik.js 150-156): Görünümler (hızlı görünümler + ★ kayıtlı), Durumlar (renk noktalı, "Bütün durumlar"), Kâr aralığı (yalnız maliyet yetkisi),
   * Sorumlu (kayıtlarda sorumlu varsa), Tarih (7 · 30 · Tümü haplar). Kalıbın öteki blokları (Grupla, İndir) rayda ÇİZİLMEZ: prototip rayında yoktur, Grupla araç satırındadır.
   * Arka ucu olmayan hızlı görünüm kapalı düğmedir ("Henüz açık değil").
   */
  const gorunumler: FilterRailBlok = {
    id: 'gorunum',
    baslik: M('tk.tt-gorunumler'),
    ogeler: [
      { id: 'tum', ad: M('tk.hz-tumu'), n: taban.length, secili: hizli === '', onClick: () => hizliSec('') },
      ...HIZLI_SIRA.filter((id) => id !== 'musterisiz' || sayilar.musterisiz > 0 || hizli === 'musterisiz').map((id) =>
        // Kapalı görünümün (Onay bekliyor) yan sayısı gerçek veride boştur; yalnız ölçüm örneğinde prototipin "0"ı yazılır (sayaç kartıyla aynı kural).
        // "Benim" (STS-154, prototip 128: Açık teklif'ten hemen sonra) gerçek sorumlu verisiyle çalışır: sayı = sorumlusu oturumdaki kullanıcı olan teklifler; ölçüm yolunda prototipin sayısı yazılır.
        HIZLI_KAPALI.includes(id)
          ? { id, ad: hizliAd(id), disabled: true, ipucu: acikDegil, n: olcum === undefined ? '–' : 0 }
          : id === 'benim' && sorumluOkunamadi && olcum === undefined
            ? { id, ad: hizliAd(id), n: '–', disabled: true }
            : { id, ad: hizliAd(id), n: id === 'benim' && olcum?.benim !== undefined ? olcum.benim : sayilar[id], secili: hizli === id, onClick: () => hizliSec(id) },
      ),
      ...kayitli.map((g) => ({
        id: `k:${g.id}`,
        ad: `★ ${g.ad}`,
        secili: ListToolbar.gorunumKayit.sorgu() === g.q,
        onClick: () => ListToolbar.gorunumKayit.ac(g),
        sil: { etiket: `${M('lt.gorunum-sil')}: ${g.ad}`, onClick: () => ListToolbar.gorunumKayit.sil(g.id) },
      })),
    ],
  }
  const tarihBlogu: FilterRailBlok = {
    id: 'tarih',
    baslik: M('tk.tt-tarih'),
    haplar: [
      { id: '7', ad: M('tk.tt-t7'), secili: tarih === '7', onClick: () => tarihSec('7') },
      { id: '30', ad: M('tk.tt-t30'), secili: tarih === '30', onClick: () => tarihSec('30') },
      { id: 'tum', ad: M('tk.tt-ttum'), secili: tarih === '', onClick: () => tarihSec('') },
    ],
  }
  const karBlogu: FilterRailBlok[] = maliyetYetkisi
    ? [
        {
          id: 'kar',
          baslik: M('tk.tt-kar-aralik'),
          haplar: ([['', 'tk.tt-ttum'], ['18', 'tk.tt-kar18'], ['20', 'tk.tt-kar20']] as const).map(([v, k]) => ({ id: v === '' ? 'tum' : v, ad: M(k), secili: kar === v, onClick: () => karSec(v) })),
        },
      ]
    : []
  // Sorumlu bloğu şablondaki yerinde HER ZAMAN çizilir; kayıtlarda sorumlu yokken (atama yok ya da okunamadı) "Tümü" ve kapalı "–" öğesi olur, değer uydurulmaz.
  // Sayılar kendi süzgeci hariç, öteki süzgeçlere uyar.
  const sorumlular = [...new Set(teklifler.flatMap((t) => (t.sorumlu === null ? [] : [t.sorumlu.ad])))].sort((a, b) => a.localeCompare(b, yerel))
  const sorumluBlogu: FilterRailBlok[] =
    sorumlular.length === 0
      ? [
          {
            id: 'sorumlu',
            baslik: M('pj.t-sorumlu'),
            ogeler: [
              { id: 'tumu', ad: M('tk.tt-tumu'), n: sorumluTaban.length, secili: true },
              { id: 'yok', ad: '–', n: '–', disabled: true, ipucu: acikDegil },
            ],
          },
        ]
      : [
          {
            id: 'sorumlu',
            baslik: M('pj.t-sorumlu'),
            ogeler: [
              { id: 'tumu', ad: M('tk.tt-tumu'), n: sorumluTaban.length, secili: sorumlu === '', onClick: () => sorumluSec('') },
              ...sorumlular.map((ad) => ({
                id: ad,
                ad,
                kisi: { ad, ben: teklifler.some((t) => t.sorumlu?.ad === ad && t.sorumlu.ben) },
                n: sorumluTaban.filter((t) => t.sorumlu?.ad === ad).length,
                secili: sorumlu === ad,
                onClick: () => sorumluSec(sorumlu === ad ? '' : ad),
              })),
            ],
          },
        ]

  /**
   * Ek görünüm (Pano) sol rayı (prototip 182: "Tablo, Kart ve Pano aynı süzgeç sütunu"; kalıp yuvası `ekGorunumSolPanel`): tablodakiyle AYNI bloklar ve aynı süzgeç durumu.
   * Durumlar sayıları tablodakiyle AYNI kaynaktandır (`durumSayisi`: hızlı görünümden önce, arama dahil); basınca tablodaki durum süzgeci de değişir (`durumSec`).
   */
  const panoDurumBlogu: FilterRailBlok = {
    id: 'durum',
    baslik: M('tk.tt-durumlar'),
    ogeler: [
      { id: 'hepsi', ad: M('pj.tum-durumlar'), n: durumTabani.length, secili: durumKodu === '', onClick: () => durumSec('') },
      ...LISTE_DURUMLARI.map((kod) => ({ id: kod, ad: M(durumAnahtari(kod)), nokta: kod, n: durumSayisi(kod), secili: durumKodu === kod, onClick: () => durumSec(durumKodu === kod ? '' : kod) })),
    ],
  }

  const rayDuzeni = (varsayilan: FilterRailBlok[]): FilterRailBlok[] => {
    const durum = varsayilan.find((b) => b.id === 'durum')
    // Kalıp durum bloğu "Hepsi" + LISTE_DURUMLARI sırasıyla gelir; sayı uyuşursa her duruma renk noktası verilir (prototip `nokta: d`).
    // Telefonda süzgeç sütunu yoktur (`suzgecSutunlari=[]`), kalıp durum bloğu da gelmez; telefon durum bandı (prototip RAILT) aynı sayıların kaynağı `panoDurumBlogu`ndan beslenir.
    const durumBlogu: FilterRailBlok[] =
      durum === undefined || durum.ogeler === undefined
        ? dar
          ? [panoDurumBlogu]
          : []
        : [
            {
              ...durum,
              ogeler: durum.ogeler.map((o, i) => {
                if (i === 0) return { ...o, ad: M('pj.tum-durumlar'), n: durumTabani.length }
                const kod = durum.ogeler?.length === LISTE_DURUMLARI.length + 1 ? LISTE_DURUMLARI[i - 1] : undefined
                return kod === undefined ? o : { ...o, nokta: kod, n: durumSayisi(kod) }
              }),
            },
          ]
    return [gorunumler, ...durumBlogu, ...karBlogu, ...sorumluBlogu, tarihBlogu]
  }

  // Boş liste başlangıç kartları (prototip baslangic.js `teklif`: Yeni teklif · Talepten · Fırsattan). Kart düğmesi var olan sayfaya gider (Yeni teklif belge ekranı dahil, STS-177); sayfası olmayan (fırsat) kapalıdır.
  const baslangicKartlari = [
    { kart: 'teklif-yeni', baslik: 'bk.k-teklif-yeni', alt: 'bk.k-teklif-yeni-m', dugme: 'bk.k-teklif-yeni-d', tur: 'ana', adres: `${sayfaAdresi(dil, 'teklifler')}/yeni` },
    { kart: 'talepten', baslik: 'bk.k-talepten', alt: 'bk.k-talepten-m', dugme: 'bk.k-talepten-d', tur: 'cerceveli', adres: sayfaAdresi(dil, 'talepler') },
    { kart: 'firsattan', baslik: 'bk.k-firsattan', alt: 'bk.k-firsattan-m', dugme: 'bk.k-firsattan-d', tur: 'cerceveli', adres: null },
  ] as const
  const baslangic: ReactNode = (
    <section data-baslangic="" aria-label={M('bk.teklif-baslik')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <h2 style={{ margin: 0, fontSize: 'var(--kayit-bolum-boy)', fontWeight: 700, lineHeight: 'inherit', color: 'hsl(var(--text-strong))' }}>{M('bk.teklif-baslik')}</h2>
        <span style={{ color: 'hsl(var(--text-body))' }}>{M('bk.alt')}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(var(--kolon-dar), 1fr))', gap: 'var(--bosluk-12)' }}>
        {baslangicKartlari.map(({ kart, baslik, alt, dugme, tur, adres }) => (
          <div key={kart} data-baslangic-kart={kart} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', height: '100%', boxSizing: 'border-box', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-16)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))' }}>
            <b style={{ fontSize: 'var(--size-body)' }}>{M(baslik)}</b>
            <span style={{ flex: '1 1 auto', fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))' }}>{M(alt)}</span>
            {adres === null ? (
              <Button tur={tur} disabled title={acikDegil}>
                {M(dugme)}
              </Button>
            ) : (
              <Button tur={tur} href={adres}>
                {M(dugme)}
              </Button>
            )}
          </div>
        ))}
      </div>
    </section>
  )

  return (
    <div ref={setKok} data-teklif-listesi="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' /* TSR-307 K1: prototip Teklifler: sayaç ve araç satırı arası 8 */ }}>
      {kesildi ? <p role="status">{doldur(M('tkl.kesildi'), { n: sinir })}</p> : null}
      {kopyaIletisi === '' ? null : (
        <p role="status" aria-live="polite" data-kopya-iletisi="" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
          {kopyaIletisi}
        </p>
      )}

      {sorumluEylemi === undefined || !sorumluEylemi.degistirebilir ? null : (
        <SorumluPaneli
          acik={sorumluPanel !== null}
          teklifler={sorumluPanel ?? SORUMLU_BOS}
          mobil={dar}
          M={M}
          adaylariGetir={sorumluEylemi.adaylariGetir}
          ata={sorumluEylemi.ata}
          onKapat={() => setSorumluPanel(null)}
          onBitti={(atanan, ad) => {
            setSorumluPanel(null)
            setKopyaIletisi(doldurSayili(M, 'tkl.sorumlu-yapildi', 'tkl.sorumlu-yapildi-tek', atanan, { a: ad }))
            yonlendirici.refresh()
          }}
        />
      )}

      {cipSayisi > 0 ? (
        <div data-liste-cipler="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {arama.trim() === '' ? null : (
            <Chip secili onClick={aramaKaldir} aria-label={`${M('tkl.cip-kaldir')}: ${M('t.ara-2')}`}>
              {`${M('t.ara-2')}: ${arama} ×`}
            </Chip>
          )}
          {durumCipi === undefined ? null : (
            <Chip secili onClick={() => durumSec('')} aria-label={`${M('tkl.cip-kaldir')}: ${M('pj.durum')}`}>
              {`${M('pj.durum')}: ${M(durumAnahtari(durumCipi))} ×`}
            </Chip>
          )}
          {site ? (
            <Chip secili onClick={siteKaldir} aria-label={`${M('tkl.cip-kaldir')}: ${M('tkl.kaynak')} ${M('tkl.kaynak-site')}`}>
              {`${M('tkl.kaynak')}: ${M('tkl.kaynak-site')} ×`}
            </Chip>
          ) : null}
          {sorumlu === '' ? null : (
            <Chip secili onClick={() => sorumluSec('')} aria-label={`${M('tkl.cip-kaldir')}: ${M('pj.t-sorumlu')}`}>
              {`${M('pj.t-sorumlu')}: ${sorumlu} ×`}
            </Chip>
          )}
          {tarih === '' ? null : (
            <Chip secili onClick={() => tarihSec('')} aria-label={`${M('tkl.cip-kaldir')}: ${M('tk.tt-tarih')}`}>
              {`${doldur(M('tk.tt-c-tarih'), { n: tarih })} ×`}
            </Chip>
          )}
          <Button tur="baglanti" onClick={temizle}>
            {M('pu.temizle')}
          </Button>
        </div>
      ) : null}

      {pay.length > 0 ? (
        // Telefonda pay şeridi ile sayaç kartları arası 20 (prototip 375: pay y 182,8 → sayaç 210,8); kök boşluk 8 + 12. Masaüstü 8 kalır.
        <div data-pay-kap="" style={dar ? { marginBottom: 'var(--bosluk-12)' } : undefined}>
          <PanoOzet pay={pay} payAd={M('tk.pano-pay')} />
        </div>
      ) : null}

      {taban.length > 0 ? (
        // Telefonda sayaç kartları ile hap şeridi arası 20 (prototip 375; kök 8 + 12). Masaüstü 8 kalır.
        <div data-liste-sayac="" role="group" aria-label={M('tkl.sayac-grup')} style={{ marginBottom: dar ? 'var(--bosluk-12)' : undefined, display: 'grid', gridTemplateColumns: dar ? 'repeat(auto-fit, minmax(100%, 1fr))' /* telefonda tek sütun (prototip 375) */ : 'repeat(auto-fit, minmax(min(100%, var(--kolon-mini)), 1fr))', gap: 'var(--bosluk-12)' }}>
          {SAYACLAR.map((id) => {
            const kapali = HIZLI_KAPALI.includes(id)
            // Ölçüm yolu: kapalı sayaç prototipteki gibi "0 / Bekleyen yok" gösterir (basılamaz kalır); gerçek veride "—" ve "Henüz açık değil".
            const sayiGoster = !kapali || olcum !== undefined
            const toplam = kapali ? null : tamToplam(id)
            // Prototip 139: sayı 0 ise "Bekleyen yok"; tutarlar tek para biriminde toplanıyorsa "{t} toplam"; öteki durumda alt satır boş.
            const alt = !sayiGoster ? acikDegil : sayilar[id] === 0 ? M('tk.say-yok') : toplam === null ? '' : doldur(M('tk.say-toplam'), { t: toplam })
            return (
              <button
                key={id}
                type="button"
                data-sayac={id}
                aria-pressed={kapali ? undefined : hizli === id}
                disabled={kapali}
                title={kapali && !sayiGoster ? acikDegil : undefined}
                onClick={kapali ? undefined : () => hizliSec(id)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 'var(--bosluk-2)',
                  minHeight: 'var(--hedef-min)',
                  padding: 'var(--bosluk-12) var(--bosluk-16)',
                  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
                  borderRadius: 'var(--radius-kart)',
                  background: 'hsl(var(--surface-card))',
                  font: 'inherit',
                  color: kapali ? 'hsl(var(--text-muted))' : 'inherit',
                  textAlign: 'left',
                  cursor: kapali ? 'default' : 'pointer',
                  boxShadow: hizli === id ? 'inset 0 0 0 1px hsl(var(--primary-navy))' : undefined,
                }}
              >
                <b style={{ fontSize: 'var(--size-h2)', fontVariantNumeric: 'tabular-nums' }}>{sayiGoster ? sayilar[id] : '—'}</b>
                <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600 }}>{hizliAd(id)}</span>
                <span style={{ fontSize: 'var(--size-caption)' }}>{alt}</span>
              </button>
            )
          })}
        </div>
      ) : null}

      <IstemciListe<TeklifKaydi>
        // Prototip teklifler-mantik `yaz`: arama, süzgeç ve sayfa değişince `secili: []`, sıralama düşürmez (satır no ölçülemedi).
        secimKurali="dusur"
        key={listeAnahtari}
        ad="teklifler"
        // Prototip Teklifler (TSR-307): araç satırı → tablo 8, Grupla · Önizleme görünüm anahtarından hemen sonra, Sütunlar yalnız Tablo'da, telefonda arama kabı tam genişlik.
        aracAraligi="siki"
        aracSagYeri="gorunumden-sonra"
        sutunYalnizTabloda
        // Telefon (prototip 375, TSR-307): araç satırının ÜSTÜNDE hızlı görünüm hap şeridi; kartların üstünde durum sekmeleri + özet (yalnız "Açık teklif" ve "Ort. kâr"). Arama kabı sarmaz (prototipte sarmıyor).
        telefonHaplar
        telefonDurumBandi
        telefonDurumTumu={M('tk.tt-tumu')}
        telefonOzet={ozetOgeleri().filter((o, i) => i === 0 || o.ad === M('tk.pano-o-kar'))}
        etiket={M('pn.teklifler')}
        sutunAnahtar="vh-teklifler"
        sutunlar={sutunlar}
        kayitlar={liste}
        kimlik={(t) => t.id}
        metin={metin}
        dil={dil}
        sorgu={grupluSorguYap(listeSorgusu)}
        varsayilanSira={{ id: 'tarih', yon: 'azalan' }}
        ilkYon="azalan"
        // Telefonda ray yok (prototip 375: aside çizilmez, belge +626 px uzuyordu); Durum süzgeci araç satırındaki "Durum ▾" açılırında kalır (`aracSuzgecAyarlari`). Masaüstünde ray süzgeci.
        suzgecSutunlari={dar ? [] : ['durum']}
        aramaMetni={(t) => aramaMetni(t, M)}
        aramaYerTutucu={M('tkl.ara')}
        // Araç satırındaki "Durum ▾" açılırı (prototip `suzgecler: [durumSec]`): sol rayın Durumlar bloğuyla AYNI süzgeç durumu; ilk seçenek "Bütün durumlar", sayısız.
        aracSuzgecAyarlari={[{ sutun: 'durum', baslik: M('pj.durum'), hepsi: () => M('pj.tum-durumlar'), oge: (ad) => ad }]}
        aramaAdreste={false}
        // "Nerede aransın" (prototip ALAN, f-96): alan menüsü ve çip kalıptan; alan metni burada. Alan seçilmeden arama eskisi gibi tüm alanlarda yürür.
        aramaAlanlari={aramaAlanlari(M)}
        aramaAlanMetni={(t, alan) => aramaAlanMetni(t, alan, M)}
        // Liste hiç kayıt içermiyorsa (süzgeçle boşalan liste DEĞİL) tablo ve ray yerine üç başlangıç kartı (prototip VHBaslangic, VRP-12 D30).
        tabloYerine={teklifler.length === 0 && !kesildi ? baslangic : undefined}
        durumIzle={listeIzle}
        bos={M('tkl.bos')}
        bosSuzgec={M('tk.liste-bos-suzgec')}
        bosSecimli={() => (benimOkunamadi ? M('tkl.sorumlu-okunamadi') : teklifler.length > 0 ? M('tk.liste-bos-suzgec') : undefined)}
        bosEylem={suzgecVar ? { ad: M('bl.suzgec-temizle'), onClick: temizle, tur: 'cerceveli' } : undefined}
        // Satıra basınca sağ panel seçimi (panel açıkken); panel kapalıyken hızlı bakış çekmecesi açılır.
        satirEylemleri={(t) => satirEylemleri(t, M, kopyala)}
        numaraEylemleri={(t) => numaraEylemleri(t, M, kopyala)}
        onSatir={panelAktif ? (t) => setSecilen(t.id) : undefined}
        // Çift tık / Enter / numara bağlantısı (Kart ve Pano görünümünde tek tık) ELLE AÇILMIŞ TASLAĞI belge ekranında açar (STS-178; prototip teklifler-kalip.js 115-116). Taslak olmayan satırın açılacak sayfası henüz yok:
        // onun davranışı eskisi gibi kalır (sağ panel açıkken seçim, yoksa hiçbir şey).
        onAc={(t) => {
          if (t.kaynak === 'manual' && t.durum === 'taslak') yonlendirici.push(`${sayfaAdresi(dil, 'teklifler')}/yeni?id=${encodeURIComponent(t.id)}`)
          else if (panelAktif) setSecilen(t.id)
        }}
        numaraMenusu
        satirDurumu={(t) => ({ soluk: t.durum === 'kayip' || t.durum === 'suresi_doldu' || t.durum === 'iptal', vurgu: gecikmeYazisi(t, baglam) === null ? undefined : 'gecikti' })}
        // Toplu işler (prototip 166: Dışa aktar · PDF / Yazdır · Sorumlu değiştir · Sil). STS-162: "Dışa aktar" yalnız SEÇİLİ kayıtları CSV indirir (sunucu eylemi, önce denetim izi).
        // Sorumlu değiştir canlıdır (STS-154): yetkisiz kullanıcıda prototipteki gibi HİÇ çizilmez; yazma eylemi verilmeyen yolda (ölçüm) kapalı çizilir.
        // Henüz bağlı olmayanlar (PDF, Sil) sessiz kalmaz: basınca "Henüz açık değil" yazar.
        topluEylemler={[
          { ad: M('dt.disa-aktar'), onClick: async (secili) => setKopyaIletisi(await csvIndir({ eylem: csvEylemi, dil, yuva, M, secili: secili.map((k) => k.id) })) },
          { ad: M('tk.toplu-pdf'), onClick: () => setKopyaIletisi(acikDegil) },
          ...(sorumluEylemi === undefined
            ? [{ ad: M('tk.sorumlu-degistir'), onClick: () => undefined, disabled: true }]
            : sorumluEylemi.degistirebilir
              ? [{ ad: M('tk.sorumlu-degistir'), onClick: (secilenler: TeklifKaydi[]) => setSorumluPanel(secilenler.map((t) => t.id)) }]
              : []),
          { ad: M('tk.sil'), onClick: () => setKopyaIletisi(acikDegil), tehlike: true },
        ]}
        kapat={panelAktif ? { disaAktar: KAPAT_GEREKCESI, ozet: KAPAT_OZET, bakis: KAPAT_BAKIS } : { disaAktar: KAPAT_GEREKCESI, ozet: KAPAT_OZET }}
        // Alt toplam satırı kalıp tablo düzeniyle (içeriğe göre sütun, toplam satırı) birlikte gelir.
        tabloKalip={{ toplam: toplamSatiri }}
        aracSag={<TeklifAracSag M={M} depo={gorunumDeposu} grup={grup} onGrup={grupDegistir} onizleme={onizlemeBasili} onOnizleme={onizlemeDegistir} />}
        sagPanel={panelAktif ? <OnizlemePaneli kayit={secilenKayit} baglam={baglam} metin={metin} /> : undefined}
        ekGorunumSolPanel={<FilterRail bloklar={[gorunumler, panoDurumBlogu, ...karBlogu, ...sorumluBlogu, tarihBlogu]} etiket={M('lk.suzgec')} />}
        bakis={(t) => teklifBakisi(t, baglam)}
        // Kart görünümü ve telefon kartı (kalıp yuvası `panoKart`, TSR-307): Pano kartıyla AYNI eşleme (cari başlıklı kart); verilince kalıbın eski genel kartı (Kâr/Sorumlu gizleme) kullanılmaz.
        panoKart={(t) => teklifPanoKarti(t, baglam)}
        suzgecBlokDuzeni={rayDuzeni}
        // Özet yazısı durum şeridindedir (prototip `sayi-metin`: PanelShell durum çubuğu); telefonda sayfa başlığının altında (prototip PanelShell `durum`).
        durumMetni={doldurSayili(M, 'tk.ozet', 'tkl.ozet-tek', teklifler.length, { a: acikSayisi(teklifler), b: gorunenler.length })}
        durumYeri="baslik"
        // Telefonda başlık altında özet yazısı yok (prototip 375: başlık 342,8×40 tek satır; +29 pano-pay, +17 sayaç kayması); masaüstü durum çubuğu etkilenmez.
        telefonSayi="yok"
        // Liste · Pano · Takvim, Tablo · Kart ile AYNI seçicide (prototip tek görünüm anahtarı). Takvim canlı veriyle kurulmadı: yerinde durur, seçilemez.
        // Kapalı Takvim: ad kısa kalır (anahtar genişlemez), "Henüz açık değil" başlık ipucundadır. Simge adresi kabuk varlığıdır (bu şeritte değil, rapora bakın).
        gorunumSimgeleri={gorunumSimgeleri === undefined ? undefined : { tablo: gorunumSimgeleri.tablo, kart: gorunumSimgeleri.kart }}
        ekGorunumler={[
          { id: 'pano', ad: M('tk.gor-pano'), ...(gorunumSimgeleri === undefined || gorunumSimgeleri.pano === '' ? {} : { simge: gorunumSimgeleri.pano }) },
          { id: 'takvim', ad: M('tkl.gor-takvim'), kapali: true, ipucu: acikDegil, ...(gorunumSimgeleri === undefined || gorunumSimgeleri.takvim === '' ? {} : { simge: gorunumSimgeleri.takvim }) },
        ]}
        govdeYerine={(kip) => (kip === 'pano' ? <TeklifPanosu {...baglam} metin={metin} teklifler={gorunenler} bos={bosMetin} /> : null)}
      />
    </div>
  )
}
