'use client'

import { type ReactNode, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ds/button/Button'
import { DataTable, type DataTableSatir, type DataTableSutun, YanKap } from '@/components/ds/data/DataTable'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { RecordPeek } from '@/components/ds/erp/RecordPeek'
import { DepoKapsamiBaglam } from '@/components/ds/listing/DepoKapsami'
import { FilterRail, type FilterRailBlok } from '@/components/ds/listing/FilterRail'
import { ListToolbar, type ListToolbarSuzgec } from '@/components/ds/listing/ListToolbar'
import { PanoOzet } from '@/components/ds/data/PanoOzet'
import { Pagination } from '@/components/ds/listing/Pagination'
import { DurumCubuguBaglam, type DurumCubuguDeger } from '@/components/ds/shell/KiyasBaglam'
import { seciliKayitlar, seciminUstuneEkle, seciminYeniDurumda, type SecimDurumu, topluSonrasiSecim, type TopluSonuc } from '@/lib/panel/liste/secim'
import { type GorunumKipi,gorunumOku, gorunumYaz, tarayiciDeposu } from '@/lib/panel/liste/tercih'
import { type KimlikSonucu, type ListeDurumu, SAYFA_BOYUTU, type Sira } from '@/lib/panel/liste/tipler'

import { useDarEkran } from './dar-ekran'
import { ListeDurumYuvasiBaglam } from './durum-yuvasi'
import { GorunumAnahtari } from './gorunum-anahtari'
import { listeyiIndir } from './indir'
import { metinDoldur } from './metin'
import type { ListeBakisi, ListeOrtak, SunucuSeciliDisaAktar } from './tipler'

/**
 * Liste kalıbının çekirdeği (TSR-258): iki kipin (istemci, sunucu) ortak GÖRÜNÜŞ ve ETKİLEŞİMİ. Veriyi çekmez ve süzmez:
 * çağıran sayfa verisini, toplamı, süzgeç bloklarını ve durumu verir; çekirdek araç çubuğunu, tabloyu/kartı, seçimi, toplu çubuğu,
 * hızlı bakışı, sayfalamayı ve hata hâllerini çizer. DS bileşenleri çağrılır (DataTable, ListToolbar, FilterRail, RecordPeek, Pagination).
 * Seçim kuralı (URN-435, OPS kararı): sayfa, sıralama, arama ve süzgeç değişince seçim KALIR (gizli satırlar da seçili sayılır, çubuk onları da sayar);
 * yalnız × ("Seçimi kaldır") ve başarılı toplu iş temizler (`topluSonrasiSecim`, LK-19).
 */

export interface ListeCekirdegiProps<T> extends ListeOrtak<T> {
  /** Görünen (sayfa) satırlar. */
  satirlar: readonly T[]
  /** Süzgeç ve aramadan sonra TÜM sayfalardaki satır sayısı. */
  toplam: number
  sayfa: number
  durum: ListeDurumu
  /** Tam yeni durum; çağıran adrese/depoya yazar (sunucu kipinde gezinir). */
  onDurum: (yeni: ListeDurumu) => void
  suzgecBloklari: FilterRailBlok[]
  /** Araç çubuğundaki süzgeç düğmeleri (`suzgecYeri = 'arac'`); sol blok yerine çizilir. */
  aracSuzgecleri?: ListToolbarSuzgec[]
  /** Gruplama/özet/indir blokları (yalnız istemci kipi). */
  ekBloklar?: FilterRailBlok[]
  /** İstemci kipi: süzülmüş ve sıralı bütün kayıtlar (süzülmüş tümünü seç). */
  tumKayitlar?: readonly T[]
  gruplu?: { gruplar: ReadonlyArray<{ deger: string; kimlik?: string; kayitlar: readonly T[]; toplamlar: Record<string, string> }> }
  /**
   * Sunucu kipi (URN-435): süzgece uyan BÜTÜN satırların kimliğini yükler ("Süzgece uyan N satırın hepsini seç"). Yalnız kimlik gelir (satır verisi yok); kiracı ve yetki sunucuda çözülür.
   * Verilmezse ve `tumKayitlar` da yoksa düğme çıkmaz. Hata, yetkisizlik ve boş sonuç ekranda kısa metinle bildirilir; seçim değişmez.
   */
  tumKimlikleriYukle?: () => Promise<KimlikSonucu>
  /**
   * Sunucu kipi SEÇİLİ dışa aktarma yuvası (URN-435, ALT-476 kalıbı): verilirse seçili Excel/CSV düğmeleri seçili KİMLİKLERİ sunucuya gönderir (başka sayfadaki ve süzgeç dışındaki seçili
   * satırlar dahil); dosya YALNIZ `ok: true` + `iz: 'yazildi'` dönüşünden, listenin mevcut sütunlarıyla üretilir. Verilmezse kaydı elde olmayan seçili satırda dışa aktarma çalışmaz (fail-closed).
   */
  seciliDisaAktar?: SunucuSeciliDisaAktar<T>
  /** Özet tablo açıkken tablonun yerine çizilir. */
  ozetGovdesi?: ReactNode
  /** true: sayfalama yok (gruplu liste, özet). */
  tumu?: boolean
  /** Seçili arama alanı kimliği (`aramaAlanlari` verilmişse); boş = bütün alanlar. İstemci listesi tutar. */
  aramaAlan?: string
  onAramaAlan?: (id: string) => void
}

const gorunumAbone = (): (() => void) => () => undefined
/** Kabuk çubuğu yokken tabloya verilen bağlamın `yaz` yuvası (kimliği sabit: DataTable etkisi döngüye girmesin). */
const bosYaz = (): void => undefined

const varsayilanBakis = <T,>(k: T, sutunlar: ListeOrtak<T>['sutunlar']): ListeBakisi => {
  const [ilk, ...oteki] = sutunlar.filter((s) => s.eylem !== true)
  return {
    baslik: ilk === undefined ? '' : ilk.metin(k),
    ozet: oteki.map((s): [string, string] => [s.ad, s.metin(k)]).filter(([, d]) => d !== ''),
  }
}

export function ListeCekirdegi<T>(p: ListeCekirdegiProps<T>) {
  const { metin, durum, onDurum, kapat = {}, sutunlar, kimlik, satirlar } = p
  const M = (k: string): string => metin[k] ?? ''
  const dar = useDarEkran()
  // Depo kapsamı (kullanıcı+kiracı, TSR-299): `ListeSayfasi` verir; yoksa `null` (eski anahtarlar, sıra kaydı yok).
  const kapsam = useContext(DepoKapsamiBaglam)
  const durumYuvasi = useContext(ListeDurumYuvasiBaglam)
  const durumYazisi = p.durumMetni ?? metinDoldur(M('ms.p-kayit-n'), { n: p.toplam })
  // Telefonda kayıt sayısı: `durumYeri = 'baslik'` ve kabuk varsa alt yazının altında (ALT-476), yoksa araç çubuğunda.
  const durumBasligi = dar && p.altDurum !== false && p.telefonSayi !== 'yok' && p.durumYeri === 'baslik' && durumYuvasi !== null
  useEffect(() => {
    if (!durumBasligi || durumYuvasi === null) return undefined
    durumYuvasi.yaz(durumYazisi)
    return () => durumYuvasi.yaz('')
  }, [durumBasligi, durumYuvasi, durumYazisi])
  // TSR-304d `durumKabukta`: kabuk (PanelShell) durum çubuğunu verirse şerit onda çizilir (main dışında, ekran alt kenarında); verilmezse liste kendi şeridini çizer.
  const kabukDurum = useContext(DurumCubuguBaglam)
  const durumKabuktaYazilir = p.durumKabukta === true && kabukDurum !== null && !dar && p.altDurum !== false
  useEffect(() => {
    if (!durumKabuktaYazilir || kabukDurum === null) return undefined
    kabukDurum.yaz(durumYazisi)
    return () => kabukDurum.yaz('')
  }, [durumKabuktaYazilir, kabukDurum, durumYazisi])
  const ozelSeritYok = dar || p.altDurum === false || durumKabuktaYazilir
  // TSR-315 (prototip PanelShell `ozet · ek`): "Sığmayan sütun gizlendi" notu tablonun altında değil durum çubuğunda özetin devamıdır. Çubuk kabuğunsa (durumKabukta) tablo notu kabuğun `ek` yuvasına kendisi yazar;
  // çubuk listenin kendi şeridiyse not burada tutulur ve şeritte özetin ardından yazılır, kabukta ikinci bir çubuk açılmaz. Şerit çizildiği sürece (kabuk olsun olmasın) not şeritte;
  // yalnız şerit yoksa (dar pencere, altDurum=false, kabuk çubuğu) eski yol: kabuk varsa kabuğa, yoksa tablo altına.
  const [gizlenenNot, setGizlenenNot] = useState('')
  const seritNotu = !ozelSeritYok
  const tabloDurumBaglami = useMemo<DurumCubuguDeger | null>(() => (seritNotu ? { yaz: kabukDurum?.yaz ?? bosYaz, ek: setGizlenenNot } : kabukDurum), [seritNotu, kabukDurum])
  const sakliGorunum = useSyncExternalStore(gorunumAbone, () => gorunumOku(tarayiciDeposu('local'), p.ad, kapsam), () => 'tablo' as GorunumKipi)
  const [gorunumSecim, setGorunumSecim] = useState<GorunumKipi | undefined>(undefined)
  /** Seçili ek görünüm (Pano, Takvim…); null: tablo/kart gövdesi. */
  const [ekGorunum, setEkGorunum] = useState<string | null>(null)
  const gorunum = kapat.gorunum === undefined ? (gorunumSecim ?? sakliGorunum) : 'tablo'
  const [secili, setSecili] = useState<string[]>([])
  const [seciliHarita, setSeciliHarita] = useState<ReadonlyMap<string, T>>(new Map())
  const [bakilan, setBakilan] = useState<string | null>(null)
  const [bildirim, setBildirim] = useState<string | null>(null)
  /** Arama kutusu kendi yerel değerini tutar; temizlemede yeniden kurulsun diye anahtar artar. */
  const [temizSayac, setTemizSayac] = useState(0)

  // Seçim kuralı (URN-435, `secimKurali`): `'dusur'` listede arama, süzgeç ve sayfa (sıralamadan gelmeyen) değişimi seçimi düşürür; `'kal'` listede hiçbiri düşürmez. İkisinde de ×
  // ve başarılı toplu iş temizler. Karar saf işlevdedir (`seciminYeniDurumda`); burada yalnız durum değişimi görülünce çağrılır (render-içi türetilmiş durum).
  const secimDurumu: SecimDurumu = { arama: durum.arama, suzgec: durum.suzgec, sayfa: durum.sayfa, sira: durum.sira }
  const secimDurumAnahtari = JSON.stringify(secimDurumu)
  const [oncekiSecimDurumu, setOncekiSecimDurumu] = useState<{ anahtar: string; durum: SecimDurumu }>({ anahtar: secimDurumAnahtari, durum: secimDurumu })
  if (oncekiSecimDurumu.anahtar !== secimDurumAnahtari) {
    setOncekiSecimDurumu({ anahtar: secimDurumAnahtari, durum: secimDurumu })
    const kalan = seciminYeniDurumda(p.secimKurali, oncekiSecimDurumu.durum, secimDurumu, secili)
    if (kalan !== secili) {
      setSecili([])
      setSeciliHarita(new Map())
    }
  }
  // "Hepsini seç" yanıtı sorgu değiştikten sonra gelirse eski sorgunun kimlikleri eklenmesin diye en son sorgu anahtarı burada tutulur.
  const sorguAnahtari = JSON.stringify([durum.arama, durum.suzgec])
  const sonSorguRef = useRef(sorguAnahtari)
  useEffect(() => {
    sonSorguRef.current = sorguAnahtari
  }, [sorguAnahtari])
  const tumuYukleniyorRef = useRef(false)
  const indiriyorRef = useRef(false)

  if (p.yuklenme === 'yukleniyor') return <LoadingSkeleton etiket={M('liste.yukleniyor')} />
  if (p.yuklenme === 'yetkisiz') return <p role="alert">{M('liste.yetkisiz')}</p>
  if (p.yuklenme === 'hata') {
    return (
      <div role="alert" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
        <p style={{ margin: 0 }}>{M('liste.okunamadi')}</p>
        {p.onYenidenDene === undefined ? null : (
          <Button tur="cerceveli" onClick={p.onYenidenDene}>
            {M('tx.tekrar')}
          </Button>
        )}
      </div>
    )
  }

  const gorunurSutunlar = sutunlar.filter((s) => s.yalnizSuzgec !== true)
  const secimAcik = kapat.secim === undefined
  const disaAktarAcik = kapat.disaAktar === undefined
  const bakisAcik = kapat.bakis === undefined
  const kayitBul = (id: string): T | undefined => satirlar.find((k) => kimlik(k) === id) ?? p.tumKayitlar?.find((k) => kimlik(k) === id)
  const siraEtkin: Sira | null = durum.sira ?? p.varsayilanSira ?? null

  const degistir = (sonraki: ListeDurumu): void => onDurum(sonraki)

  const suzgecleriTemizle = (): void => {
    degistir({ ...durum, arama: '', suzgec: {}, sayfa: 1 })
    setTemizSayac((n) => n + 1)
  }

  const seciliSecimi = (ids: string[]): void => {
    setSecili(ids)
    // İstemci kipinde süzülmüş bütün kayıtlar da haritaya girer ("hepsini seç" sonrası toplu iş ve dışa aktarma sayfadaki 50 satırla sınırlı kalmasın).
    setSeciliHarita(seciliKayitlar(ids, p.tumKayitlar === undefined ? satirlar : [...satirlar, ...p.tumKayitlar], kimlik, seciliHarita))
  }

  const seciliKayitDizisi = (ids: readonly string[]): T[] => ids.map((id) => seciliHarita.get(id)).filter((k): k is T => k !== undefined)

  /**
   * Fail-closed (URN-435): sunucu kipinde "hepsini seç" yalnız KİMLİK getirir; kaydı elde olmayan seçili satır varsa toplu iş ve dışa aktarma ÇALIŞMAZ
   * (sessizce eksik kayıtla işlem yapılmaz) ve ekran bunu söyler.
   */
  const kayitlarEksik = (ids: readonly string[]): boolean => {
    if (seciliKayitDizisi(ids).length === ids.length) return false
    setBildirim(M('liste.toplu-eksik') || M('tk.h-hedef'))
    return true
  }

  /** "Süzgece uyan N satırın hepsini seç" (sunucu kipi): yalnız kimlikler gelir ve mevcut seçimin ÜSTÜNE eklenir. */
  const tumKimlikleriSec = async (yukle: () => Promise<KimlikSonucu>): Promise<void> => {
    if (tumuYukleniyorRef.current) return
    tumuYukleniyorRef.current = true
    setBildirim(null)
    const baslangic = sorguAnahtari
    const okunamadi = M('liste.tumu-okunamadi') || M('liste.okunamadi')
    try {
      const sonuc = await yukle()
      // Yanıt beklenirken arama ya da süzgeç değiştiyse bu kimlikler artık o sorgunun değildir: eklenmez.
      if (sonSorguRef.current !== baslangic) return
      if (!sonuc.ok) {
        setBildirim(sonuc.hata === 'yetkisiz' ? M('liste.yetkisiz') : sonuc.hata === 'cok-istek' ? M('liste.cok-istek') || okunamadi : okunamadi)
      } else if (sonuc.kimlikler.length === 0) {
        setBildirim(okunamadi)
      } else {
        setSecili((onceki) => seciminUstuneEkle(onceki, sonuc.kimlikler))
        setBildirim(sonuc.kesildi === true ? metinDoldur(M('liste.tumu-kesildi'), { n: sonuc.kimlikler.length }) : null)
      }
    } catch {
      setBildirim(okunamadi)
    } finally {
      tumuYukleniyorRef.current = false
    }
  }

  /**
   * Seçili Excel/CSV: yuva varsa dosya SUNUCUDA izi yazılarak okunan kayıtlardan üretilir (fail-closed: `ok: true` + `iz: 'yazildi'` yoksa dosya yok); yuva yoksa elde olan kayıtlarla,
   * kaydı eksik seçili satır varsa hiç üretilmez. Çift tıklama ikinci istek açmaz.
   */
  const seciliIndir = async (bicim: 'csv' | 'xlsx', ids: string[]): Promise<void> => {
    const yuva = p.seciliDisaAktar
    if (yuva === undefined) {
      if (!kayitlarEksik(ids)) listeyiIndir(bicim, p.ad, sutunlar, seciliKayitDizisi(ids), p.dil)
      return
    }
    if (indiriyorRef.current) return
    indiriyorRef.current = true
    setBildirim(null)
    const yapilamadi = M('liste.indir-yapilamadi') || M('liste.okunamadi')
    try {
      const sonuc = await yuva(ids)
      if (typeof sonuc === 'object' && sonuc !== null && sonuc.ok === true && sonuc.iz === 'yazildi' && Array.isArray(sonuc.kayitlar)) {
        listeyiIndir(bicim, p.ad, sutunlar, sonuc.kayitlar, p.dil)
        // Seçilenden az satır döndüyse (silinmiş ya da kiracıda olmayan kimlik) dosya yine verilir ama eksik sayı kullanıcıya görünür söylenir.
        if (sonuc.kayitlar.length < ids.length) setBildirim(metinDoldur(M('liste.indir-eksik'), { n: ids.length - sonuc.kayitlar.length }))
      } else if (typeof sonuc === 'object' && sonuc !== null && sonuc.ok === false && sonuc.hata === 'yetkisiz') {
        setBildirim(M('liste.yetkisiz'))
      } else if (typeof sonuc === 'object' && sonuc !== null && sonuc.ok === false && sonuc.hata === 'iz-yazilamadi') {
        setBildirim(M('liste.indir-iz-yazilamadi') || yapilamadi)
      } else if (typeof sonuc === 'object' && sonuc !== null && sonuc.ok === false && sonuc.hata === 'cok-secim') {
        setBildirim(M('liste.indir-cok-secim') || yapilamadi)
      } else if (typeof sonuc === 'object' && sonuc !== null && sonuc.ok === false && sonuc.hata === 'cok-istek') {
        setBildirim(M('liste.cok-istek') || yapilamadi)
      } else {
        setBildirim(yapilamadi)
      }
    } catch {
      setBildirim(yapilamadi)
    } finally {
      indiriyorRef.current = false
    }
  }

  const topluCalistir = async (e: { onClick: (k: T[]) => void | TopluSonuc | Promise<void | TopluSonuc>; tehlike?: boolean }, ids: string[]): Promise<void> => {
    if (kayitlarEksik(ids)) return
    try {
      const sonuc = await e.onClick(seciliKayitDizisi(ids))
      const sonuclu = sonuc === undefined ? undefined : sonuc
      const kalan = e.tehlike === true && sonuclu === undefined ? [] : topluSonrasiSecim(ids, sonuclu)
      seciliSecimi(kalan)
      const hata = sonuclu === undefined ? 0 : sonuclu.hatali.length
      setBildirim(hata === 0 ? null : metinDoldur(M('liste.toplu-kismen'), { ok: sonuclu?.basarili.length ?? 0, hata }))
    } catch {
      setBildirim(M('tk.h-hedef'))
    }
  }

  const toplu = [
    ...(disaAktarAcik
      ? [
          { ad: M('dt.disa-aktar'), onClick: (ids: string[]) => void seciliIndir('csv', ids) },
          { ad: M('liste.excel-secili'), onClick: (ids: string[]) => void seciliIndir('xlsx', ids) },
        ]
      : []),
    ...(p.topluEylemler ?? [])
      .filter((e) => e.tehlike !== true)
      .map((e) => ({ ad: e.ad, disabled: e.disabled, onay: e.onay, onClick: (ids: string[]) => void topluCalistir(e, ids) })),
    ...(p.topluEylemler ?? [])
      .filter((e) => e.tehlike === true)
      .map((e) => ({ ad: e.ad, disabled: e.disabled, onay: e.onay, tehlike: true, onClick: (ids: string[]) => void topluCalistir(e, ids) })),
  ]

  const gruplarMap = new Map<string, string>()
  const gruplar =
    p.gruplu === undefined
      ? undefined
      : p.gruplu.gruplar.map((g, i) => {
          const id = g.kimlik ?? `g${i}`
          for (const k of g.kayitlar) gruplarMap.set(kimlik(k), id)
          const sagSutun: Record<string, ReactNode> = g.toplamlar
          return { id, ad: g.deger === '' ? M('liste.bos-deger') : g.deger, sagSutun }
        })

  const tabloSatirlari: DataTableSatir[] = satirlar.map((k) => {
    const hucreler: DataTableSatir['hucreler'] = {}
    for (const s of gorunurSutunlar) hucreler[s.id] = s.hucre(k, () => { if (bakisAcik) setBakilan(kimlik(k)) })
    const d = p.satirDurumu?.(k)
    const id = kimlik(k)
    return { id, hucreler, soluk: d?.soluk, vurgu: d?.vurgu, grup: gruplarMap.get(id), panoKart: p.panoKart?.(k) }
  })

  const tabloSutunlari: DataTableSutun[] = gorunurSutunlar.map((s) => ({
    id: s.id,
    ad: s.ad,
    hiza: s.hiza,
    siralanir: s.siralamaKapali === true ? false : (s.siralanir ?? s.eylem !== true),
    siralamaKapali: s.siralamaKapali,
    genislik: s.genislik,
    taban: s.taban,
    esnek: s.esnek,
    oran: s.oran,
    oncelik: s.oncelik,
    varsayilanGizli: s.varsayilanGizli,
    kartGizle: s.kartGizle,
  }))

  const sirala = (id: string): void => {
    const yeni: Sira = siraEtkin !== null && siraEtkin.id === id ? { id, yon: siraEtkin.yon === 'artan' ? 'azalan' : 'artan' } : { id, yon: p.ilkYon ?? 'artan' }
    degistir({ ...durum, sira: yeni, sayfa: 1 })
  }

  const acik = bakilan === null ? undefined : kayitBul(bakilan)
  const bakisVerisi: ListeBakisi | null = acik === undefined || !bakisAcik ? null : (p.bakis?.(acik) ?? varsayilanBakis(acik, gorunurSutunlar))

  const kayitIsle = (f: ((k: T) => void) | undefined): ((id: string) => void) | undefined => (f === undefined ? undefined : (id: string): void => { const k = kayitBul(id); if (k !== undefined) f(k) })
  // onAc verilmediyse (diğer panel listeleri) davranış eskisiyle birebir aynıdır. Verilirse: çift tık/Enter/numara bağlantısı açar; Kart ve Pano görünümünde tek tık da açar (prototip).
  const tekTikAcar = p.onAc !== undefined && (gorunum === 'kart' || ekGorunum === 'pano')
  const onBak = tekTikAcar ? kayitIsle(p.onAc) : bakisAcik ? (id: string): void => setBakilan(id) : kayitIsle(p.onSatir)
  const onSatir = kayitIsle(p.onAc ?? p.onSatir)

  const gorunumSec = (kip: GorunumKipi): void => {
    setGorunumSecim(kip)
    gorunumYaz(tarayiciDeposu('local'), p.ad, kip, kapsam)
  }

  const gorunumAnahtari =
    kapat.gorunum === undefined && !dar && p.ozetGovdesi === undefined ? (
      <GorunumAnahtari
        deger={ekGorunum ?? (gorunum === 'kart' ? 'kart' : 'tablo')}
        onDegisim={(kip) => {
          setEkGorunum(null)
          gorunumSec(kip)
        }}
        metin={metin}
        ekGorunumler={p.ekGorunumler}
        onEkGorunum={setEkGorunum}
        simgeler={p.gorunumSimgeleri}
      />
    ) : null
  // Telefonda (prototip: `GA = mobil ? []`, `indirX = mobil ? null`, görünümler masaüstünde) ray YALNIZ süzgeç bloklarıdır ve listenin üstüne iner (DataTable `solPanel`, CSS tek sütun);
  // Görünüm, Grupla, İndir ve ekranın ek blokları telefonda çizilmez. Çizecek blok yoksa DataTable sütunu hiç kurmaz (boş ray ızgarada yer tutmaz).
  const tamRay = ((varsayilan: FilterRailBlok[]): FilterRailBlok[] => p.suzgecBlokDuzeni?.(varsayilan, { sonucBos: p.toplam === 0 }) ?? varsayilan)([...p.suzgecBloklari, ...(p.ekBloklar ?? [])])
  const rayBloklari = dar ? p.suzgecBloklari : tamRay
  // TSR-307 telefon: hap şeridi (gorunum bloğu) ve durum bandı (durum bloğu) masaüstü rayıyla AYNI blok çıktısından okunur; ★ kayıtlı görünümleri ListToolbar kendisi ekler (yinelenmez).
  const hapBlogu = dar && p.telefonHaplar === true ? tamRay.find((b) => b.id === 'gorunum') : undefined
  const hapGorunumler = hapBlogu?.ogeler?.filter((o) => !String(o.id ?? '').startsWith('k:')).map((o) => ({ id: o.id ?? o.ad, ad: o.ad, n: typeof o.n === 'number' ? o.n : Number(o.n) || 0, secili: o.secili === true, onSec: o.onClick ?? (() => undefined) }))
  const bantDurum = dar && p.telefonDurumBandi === true ? tamRay.find((b) => b.id === 'durum') : undefined
  const telBandi =
    bantDurum !== undefined || (dar && p.telefonDurumBandi === true && (p.telefonOzet?.length ?? 0) > 0) ? (
      <div className="vh-tel-ust">
        {bantDurum === undefined ? null : <FilterRail yatay bloklar={[{ ...bantDurum, ogeler: (bantDurum.ogeler ?? []).filter((o, i) => i === 0 || (Number(o.n) || 0) > 0).map((o, i) => (i === 0 && p.telefonDurumTumu !== undefined ? { ...o, ad: p.telefonDurumTumu } : o)) }]} etiket={bantDurum.baslik} />}
        {(p.telefonOzet?.length ?? 0) > 0 ? <PanoOzet ozet={p.telefonOzet} /> : null}
      </div>
    ) : undefined
  const sayfaBoyutu = SAYFA_BOYUTU
  const kimlikYukle = p.tumKimlikleriYukle
  const tumunuSec =
    !secimAcik
      ? undefined
      : p.tumKayitlar !== undefined
        ? { n: p.toplam, onClick: () => seciliSecimi(seciminUstuneEkle(secili, (p.tumKayitlar ?? []).map(kimlik))) }
        : kimlikYukle === undefined
          ? undefined
          : { n: p.toplam, onClick: () => void tumKimlikleriSec(kimlikYukle) }
  // TSR-304b: `panelYerlesimi="rail-yanda"` (prototip Kullanıcılar): araç satırı DataTable'ın tablo sütununa, tablonun hemen üstüne ve süzgeç rayıyla aynı ızgara satırına girer (araç → tablo aralığı 0).
  // Telefonda ve tablo dışı gövdelerde (tabloYerine, govdeYerine, ozetGovdesi) 'ust-arac' kalır.
  const ekSol = dar ? undefined : p.ekGorunumSolPanel // TSR-304c yuva 7: ek görünümün (Pano, Takvim) solundaki süzgeç sütunu
  const yanda = p.panelYerlesimi === 'rail-yanda' && !dar && p.tabloYerine === undefined && !(ekGorunum !== null && p.govdeYerine !== undefined) && p.ozetGovdesi === undefined
  // TSR-307 (Kullanıcılar 375, ölçüm +20): telefonda arama, görünüm, süzgeç, sütun, sayı ve temizle yoksa araç satırı içi boş kalır; yine de kökün 20'lik aralığını alır. Çizilmez.
  const aracBos =
    dar &&
    kapat.arama !== undefined &&
    kapat.gorunum !== undefined &&
    (p.aracSuzgecleri === undefined || p.aracSuzgecleri.length === 0) &&
    p.aracOnu === undefined &&
    (p.ozetGovdesi !== undefined || p.sutunKartta === true) &&
    p.temizleAd === undefined &&
    (p.altDurum === false || p.telefonSayi === 'yok' || durumBasligi)
  const aracSatiri = (
      <div data-liste-ust-satir="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 'var(--bosluk-8) var(--bosluk-16)', marginBottom: yanda ? undefined : p.aracAraligi === 'dar' ? 'calc(-1 * var(--bosluk-4))' : p.aracAraligi === 'siki' && !dar ? 'calc(-1 * var(--bosluk-12))' : undefined /* telefonda siki yok: prototip 375 araç → kart/bant 20 (TSR-307 ölçüm 29 Aralık) */ /* TSR-304: araç satırı → tablo 16 (Talepler), varsayılan 20; TSR-307 siki: 8 (Teklifler) */ }}>
        {p.aracOnu === undefined ? null : <div style={{ flex: 'none' }}>{p.aracOnu}</div>}
        <div style={{ flex: '1 1 0', minWidth: 'min(100%, var(--kolon-genis))' }}>
          <ListToolbar
            key={temizSayac}
            kip="panel"
            sayi={p.toplam}
            gorunumYanda={hapGorunumler === undefined}
            gorunumler={hapGorunumler}
            suzgecler={p.aracSuzgecleri}
            sutunDugme={p.ozetGovdesi === undefined && p.sutunKartta !== true && !(p.sutunYalnizTabloda === true && (ekGorunum !== null || gorunum === 'kart'))}
            aracSonu={gorunumAnahtari}
            sag={dar ? undefined : p.aracSag}
            sagOnce={p.aracSagYeri === 'gorunumden-sonra'}
            telefonSarar={p.telefonAraSarar === true}
            sutunSagda={p.sutunSagda === true}
            sutunTelefonda={false}
            telefonAraGenis={p.telefonAraGenis === true}
            gorunumKaydet={p.gorunumKaydet !== false}
            sayiMetin={dar && p.altDurum !== false && p.telefonSayi !== 'yok' && !durumBasligi ? durumYazisi : undefined}
            aramaKutu={
              kapat.arama !== undefined
                ? undefined
                : {
                    deger: durum.arama,
                    onDeger: (v) => degistir({ ...durum, arama: v, sayfa: 1 }),
                    yerTutucu: p.aramaYerTutucu ?? M('t.ara-2'),
                    etiket: p.aramaYerTutucu ?? M('t.ara-2'),
                    ...(p.aramaAlanlari !== undefined && p.aramaAlanMetni !== undefined && p.onAramaAlan !== undefined
                      ? { alanlar: [...p.aramaAlanlari], alan: p.aramaAlan ?? '', onAlan: p.onAramaAlan }
                      : null),
                  }
            }
            metin={metin}
          />
        </div>
        {p.temizleAd !== undefined && (durum.arama !== '' || Object.keys(durum.suzgec).length > 0) ? (
          <Button tur="baglanti" onClick={suzgecleriTemizle}>
            {p.temizleAd}
          </Button>
        ) : null}
      </div>
  )

  return (
    // Dikey aralık 20 (prototip ölçümü, TSR-263): araç çubuğu → tablo ve tablo → sayfalama.
    <div style={{ display: 'flex', flexDirection: 'column', flex: '1 0 auto', gap: 'var(--bosluk-20)' }}>
      {p.ust}
      {bildirim === null ? null : <p role="alert">{bildirim}</p>}
      {/* Üst satır (prototip): [aracOnu: Seri · Model] [arama + süzgeçler + Sütunlar] [Süzgeçleri temizle] [Tablo · Kart], hepsi TEK satır; sığmazsa alta sarar.
          Kayıt sayısı araç çubuğunda değil alttaki yapışkan durum şeridindedir (`sayiMetin` verilmez). */}
      {yanda || aracBos ? null : aracSatiri}
      {p.tabloYerine !== undefined ? (
        p.tabloYerine
      ) : ekGorunum !== null && p.govdeYerine !== undefined ? (
        ekSol === undefined ? p.govdeYerine(ekGorunum) : <YanKap sol={ekSol} rayKirp>{p.govdeYerine(ekGorunum)}</YanKap>
      ) : p.ozetGovdesi !== undefined ? (
        <div style={{ display: 'flex', gap: 'var(--bosluk-12)', alignItems: 'flex-start' }}>
          <FilterRail bloklar={rayBloklari} etiket={M('lk.suzgec')} />
          <div style={{ flex: '1 1 0', minWidth: 0 }}>{p.ozetGovdesi}</div>
        </div>
      ) : (
        <DurumCubuguBaglam.Provider value={tabloDurumBaglami}>
        <DataTable
          etiket={p.etiket}
          gizlenenNotu={p.gizlenenNotu !== false}
          sutunAnahtar={p.sutunAnahtar ?? `vh-liste-sutun-${p.ad}`} /* ham anahtar: kapsam ekini DataTable tek yerde ekler ve kapsamsız eski kaydı siler (çift @kapsam olmasın) */
          sutunDisarda={!((dar && p.sutunTelefonda === true) || p.sutunKartta === true)} /* TSR-304d: telefonda (sutunTelefonda) düğme araç satırında değil DataTable'ın kendi şeridinde: ray sonrası, sıralama satırının hemen üstü (prototip Kullanıcılar 375) */
          kip={gorunum === 'kart' ? 'kart' : 'tablo'}
          mobil={dar}
          sutunlar={tabloSutunlari}
          satirlar={tabloSatirlari}
          grupla={gruplar === undefined ? undefined : { gruplar }}
          secili={secimAcik ? secili : undefined}
          onSecili={secimAcik ? seciliSecimi : undefined}
          toplu={secimAcik ? toplu : undefined}
          tumunuSec={tumunuSec}
          siralama={siraEtkin ?? undefined}
          onSirala={sirala}
          onKapaliSirala={p.onKapaliSirala}
          onBak={onBak}
          onSatir={onSatir}
          ilkHucreMenusu={p.numaraMenusu === true && (p.satirEylemleri !== undefined || p.numaraEylemleri !== undefined) && kapat.menu === undefined}
          ilkHucreEylemler={
            p.numaraEylemleri === undefined
              ? undefined
              : (id) => {
                  const k = kayitBul(id)
                  return k === undefined ? [] : (p.numaraEylemleri?.(k) ?? []).map(({ bakisAc, ...e }) => (bakisAc === true && bakisAcik ? { ...e, onClick: () => setBakilan(id) } : e))
                }
          }
          bakilan={bakilan}
          eylemler={
            p.satirEylemleri === undefined || kapat.menu !== undefined
              ? undefined
              : (id) => {
                  const k = kayitBul(id)
                  // `bakisAc` eylemi çekirdeğin çekmecesini açar (durum burada); DataTable'a yalnız ad ve onClick gider.
                  return k === undefined ? [] : (p.satirEylemleri?.(k) ?? []).map(({ bakisAc, ...e }) => (bakisAc === true && bakisAcik ? { ...e, onClick: () => setBakilan(id) } : e))
                }
          }
          bos={p.bosSecimli?.({ suzgec: durum.suzgec, arama: durum.arama }) ?? (Object.keys(durum.suzgec).length > 0 || durum.arama !== '' ? (p.bosSuzgec ?? p.bos) : p.bos)}
          aramaVurgu={durum.arama === '' || p.aramaVurgusu === false ? undefined : durum.arama}
          bosEylem={
            p.bosTemizle !== false && (Object.keys(durum.suzgec).length > 0 || durum.arama !== '')
              ? { ad: M('bl.suzgec-temizle'), onClick: suzgecleriTemizle, tur: 'cerceveli' }
              : p.bosEylem
          }
          icerikGore={p.tabloKalip !== undefined}
          toplam={p.tabloKalip?.toplam !== undefined && satirlar.length > 0 ? p.tabloKalip.toplam : undefined}
          solPanel={telBandi ?? <FilterRail bloklar={rayBloklari} etiket={M('lk.suzgec')} />}
          ust={yanda ? aracSatiri : undefined}
          sagPanel={dar ? undefined : p.sagPanel}
          doldur={!dar && p.sagPanel !== undefined /* DataTable sağ paneli yalnız doldur kabında çizer (vh-tablo-alan) */}
          sayfaBoyutu={sayfaBoyutu}
          metin={metin}
          dil={p.dil === 'en' ? 'EN' : 'TR'}
        />
        </DurumCubuguBaglam.Provider>
      )}
      {p.tumu === true || p.toplam <= sayfaBoyutu ? null : (
        <div style={{ marginBottom: ozelSeritYok ? undefined : 'var(--bosluk-20)' /* prototip: sayfalama ile alt şerit arası 40 (araya giren akış aralığı 20 + bu 20) */ }}>
          <Pagination toplam={p.toplam} boyut={sayfaBoyutu} sayfa={p.sayfa} onSayfa={(s) => degistir({ ...durum, sayfa: s })} kisa={dar} metin={metin} />
        </div>
      )}
      {/* Alt yapışkan durum şeridi (prototip, ölçüm 26 Aralık: tam genişlik, 32 yüksek, yan boşluk 24, kart zemini, üst ince çizgi, sayfa kaysa da altta): kayıt sayısı özeti.
          Telefonda şerit yoktur; sayı araç çubuğunda (`sayiMetin`). Yan boşluk eksi değerle sayfa boşluğunu aşar (`ListeSayfasi` yan boşluğu 24). */}
      {ozelSeritYok ? null : (
        <div
          data-liste-durum=""
          data-gorunum={p.durumGorunumu === 'yazi' ? 'yazi' : undefined}
          style={{
            // `yazi` (TSR-304, prototip Talepler): aynı satır ve aynı x, ama çizgi yok ve zemin sayfa zemini (yalnız yazı görünür). Yapışma `serit` ile aynıdır: prototip PanelShell durum çubuğu (`data-panel-durum-cubugu`) her desende sticky, bottom 0, zIndex 20, min 32 (ölçüm: görünüm altına yapışık, sayfa uzasa da); sayfa zemini kayan satırları örter.
            position: 'sticky',
            bottom: 0,
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: p.durumSagda === true ? 'flex-end' : undefined,
            minHeight: 'var(--kontrol-32, 32px)',
            // `yazi` (Talepler, TSR-304d ölçümü): akış aralığı (20) + şerit (32) − 40 = +12 px sayfa boyu farkı doğuyordu; prototipte şerit akışa yükseklik katmaz: alt kenar 12 px daha eksi.
            // TSR-307 (Teklifler Kart/Pano ölçümü: ızgara 562 ↔ 550): prototipte şerit main'in dışında ve ızgara altı → şerit aralığı 8 (kapta akış aralığı 20 değil); `siki` araç aralığıyla birlikte şerit üstü −12.
            margin: `${p.aracAraligi === 'siki' ? 'calc(-1 * var(--bosluk-12))' : 'auto'} calc(-1 * var(--bosluk-24)) calc(-1 * var(--kabuk-alt-bosluk, var(--bosluk-40))${p.durumGorunumu === 'yazi' || p.durumYerTutmaz === true ? ' - var(--bosluk-12)' : ''})` /* kısa içerikte şerit pencere dibine oturur (prototip: main dışında); ana alanın alt boşluğunu örter */,
            padding: '0 var(--bosluk-24)',
            background: p.durumGorunumu === 'yazi' ? 'hsl(var(--surface-page))' : 'hsl(var(--surface-card))',
            borderTop: p.durumGorunumu === 'yazi' ? 0 : 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
            fontSize: 'var(--size-body-small)',
            color: 'hsl(var(--text-body))',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {seritNotu && gizlenenNot !== '' ? (
            // Şerit flex olduğundan özet, ayraç ve not ayrı flex öğesi olunca ayraçtaki boşluklar düşerdi ("1 ·Sığmayan"): üçü TEK blok metin akışında (prototip `ozet · ek`, ayraç iki yanı eşit boşluk);
            // taşarsa `…` yalnız notun sonunda belirir (satır sonu notun sonudur).
            <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {durumYazisi}
              {' · '}
              <span data-liste-durum-ek="" title={gizlenenNot}>
                {gizlenenNot}
              </span>
            </span>
          ) : (
            durumYazisi
          )}
        </div>
      )}
      {bakisAcik ? (
        <RecordPeek
          acik={bakisVerisi !== null}
          mobil={dar}
          onKapat={() => setBakilan(null)}
          baslik={bakisVerisi?.baslik}
          alt={bakisVerisi?.alt}
          uyari={bakisVerisi?.uyari}
          rozet={bakisVerisi?.rozet}
          eylemler={bakisVerisi?.eylemler}
          onAc={bakisVerisi?.onAc}
          altEylemler={bakisVerisi?.altEylemler}
          metin={metin}
          ozet={bakisVerisi?.ozet ?? []}
        >
          {bakisVerisi?.govde ?? null}
        </RecordPeek>
      ) : null}
    </div>
  )
}
