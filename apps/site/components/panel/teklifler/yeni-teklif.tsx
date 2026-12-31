'use client'

import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { CommandRibbon } from '@/components/ds/erp/CommandRibbon'
import { Timeline } from '@/components/ds/erp/Timeline'
import { Button } from '@/components/ds/button/Button'
import { RowMenu, type RowMenuAction } from '@/components/ds/data/RowMenu'
import { Segmented } from '@/components/ds/form/Segmented'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import {
  bosBaslik,
  type EkranBasligi,
  type EkranKalemi,
  ekranHatalari,
  ekranHesabi,
  fiyatlariListedenYenile,
  fiyatYazisi,
  hataVar,
  kalemleriParaylaCevir,
  listeFiyatiBelgeParasinda,
  paraBicimle,
  taslakIstegi,
} from '@/lib/panel/teklifler/belge-taslagi'
import { belgeAdresi, belgePenceresiniAc, onizlemeBelgesi } from '@/lib/panel/teklifler/belge-onizleme'
import { tarihGoster } from '@/lib/panel/teklifler/belge-tarih'
import { type CariSonucu, cariGirdisiniDogrula } from '@/lib/panel/teklifler/cari-olustur'
import type { YetkiliSonucu } from '@/lib/panel/teklifler/yetkili-ekle'
import type { CariOzeti, KurTablosu, Okuma, YerOzeti, YetkiliOzeti } from '@/lib/panel/teklifler/musteri-okuma'
import { sorumluSecenekleri } from '@/lib/panel/teklifler/sorumlu-kurali'
import type { UrunOnerisi } from '@/lib/panel/teklifler/urun-arama'

import { type BagliListe, bagliListeyeCevir, YeniTeklifAlanlari } from './yeni-teklif-alanlar'
import { YeniCariFormu } from './yeni-teklif-cari'
import { YeniYetkiliFormu } from './yeni-teklif-yetkili'
import { YeniTeklifKalemleri } from './yeni-teklif-kalemler'
import { IstemciSonra, YeniTeklifAltSerit, YeniTeklifKutusu } from './yeni-teklif-kutu'
import { doldur, type Metinler, type YeniTeklifBelgeBagi, type YeniTeklifEylemleri, type YeniTeklifVerisi } from './yeni-teklif-tipler'

export type { YeniTeklifEylemleri, YeniTeklifVerisi } from './yeni-teklif-tipler'

/**
 * Panel › Teklifler › Yeni teklif BELGE EKRANI (STS-169 parça A; şartname STS-130 TB-1..TB-8, TB-14, EK-3, EK-14, EK-15; prototip `PanelTeklif.dc.html` tur=teklif, boş yeni belge).
 * Kabuk (ERP üst menü, kırıntı) sitenin panel düzenindedir; bu bileşen belge gövdesini kurar: komut satırı (Gönder, Kaydet, Kaydet ve yazdır, Önizle, Diğer işlemler) + aşama oku,
 * Genel alanlar, alt sekmeler, Kalemler, sağ Bilgi/Akış sütunu, alt durum şeridi; 375'te prototipin telefon düzeni (‹ başlık ⋮, rozet, aşama oku, sekmeler, müşteri kartı, alt çubuk).
 * Müşteri KAYITLI CARİDİR; Yetkili/Proje/Yer canlı veriyle bağlı seçicilerdir; Kaydet GERÇEK taslak yazar (`quote_manual_taslak_olustur`). Eylemler DI ile gelir; VERİLMEZSE (eylemsiz çizim)
 * okuma zincirleri çalışmaz ve Kaydet devre dışıdır, hiçbir çağrı yapılmaz. Hatada girdi KORUNUR; çift tıklama TEK çağrıdır. Bu dosya `i18n` içe almaz: metin prop olarak gelir.
 * STS-172: Önizle (kayıttan ÖNCE de: panel kabuğunun belge penceresine ekrandaki veri gider), Kaydet ve yazdır (kayıt başarısızsa pencere açılmaz) ve Fiyatları listeden yenile (yalnız okur) bağlıdır;
 * `belge` bağı verilmezse (ölçüm yolu) ilk ikisi pasiftir. "Hizmet / diğer kalem" ve ⋯ menüsünün kalanı pasiftir (kalem ürün kaydı ister: veri tarafı eksik).
 * Görünür ama işlevi olmayanlar (PR gövdesinde "veri tarafı eksik"): Gönder, yeni cari "+", teklif tarihi (işlev kendisi koyar),
 * Teslim ve ödeme · Koşullar · Diğer bilgiler · Not alanları (taslak işlevinde yok), Müşteri/Kâr özeti sayıları (okuma yolu yok), iskonto (yalnız 0).
 */

const ASAMA = ['taslak', 'gonderildi', 'kabul', 'siparise_dondu'] as const
const ALT_SEKMELER = ['kalemler', 'teslim', 'kosul', 'diger', 'not'] as const
type AltSekme = (typeof ALT_SEKMELER)[number]
const TELEFON_SEKMELERI = ['kalemler', 'teslimat', 'odeme', 'kosullar', 'akis'] as const
type TelefonSekme = (typeof TELEFON_SEKMELERI)[number]

type YazimDurumu = { readonly bekliyor: boolean; readonly ileti: string | null }
type Sonuc ={ readonly ok: true } | { readonly ok: false; readonly ileti: string }
const BOS_KUR: KurTablosu = { USD: null, EUR: null }
/** Prototip ölçümü: pencere 1280'in altında sağ sütun rayına çöker (1211 ve 945'te ray, 1366'da açık). */
const DAR_MASAUSTU_ESIGI = 1280
const abone = (f: () => void): (() => void) => {
  window.addEventListener('resize', f)
  return () => window.removeEventListener('resize', f)
}
const darMasaustuOku = (): boolean => window.innerWidth < DAR_MASAUSTU_ESIGI
const sunucuYok = (): boolean => false
const kaydir = (id: string): void => {
  document.getElementById(id)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
}

export function YeniTeklif({ metin, veri, eylemler, listeAdresi, belge, simgeler = {}, yerel = 'tr-TR' }: { metin: Metinler; veri: YeniTeklifVerisi; eylemler?: YeniTeklifEylemleri; listeAdresi: string; belge?: YeniTeklifBelgeBagi; simgeler?: Readonly<Record<string, string>>; yerel?: string }): ReactNode {
  const M = (a: string): string => metin[a] ?? ''
  const dar = useDarEkran()
  const { kullanici, bugun } = veri
  const kurlar = veri.kurlar.durum === 'tamam' ? veri.kurlar.veri : BOS_KUR
  const sorumlular = useMemo(
    () => sorumluSecenekleri(veri.adaylar.durum === 'tamam' ? veri.adaylar.adaylar : [], kullanici.yonetici, kullanici.id, kullanici.ad),
    [veri.adaylar, kullanici.yonetici, kullanici.id, kullanici.ad],
  )
  // Bu ekrandan açılan cariler okunmuş listeye eklenir (liste yeniden okunana kadar; sunucu yenilemesi gerekmez).
  const [eklenenCariler, setEklenenCariler] = useState<readonly CariOzeti[]>([])
  const cariOkuma = useMemo<Okuma<readonly CariOzeti[]>>(() => (veri.cariler.durum === 'tamam' ? { durum: 'tamam', veri: [...veri.cariler.veri, ...eklenenCariler] } : veri.cariler), [veri.cariler, eklenenCariler])
  const cariler = cariOkuma.durum === 'tamam' ? cariOkuma.veri : []

  const [baslik, setBaslik] = useState<EkranBasligi>(() => bosBaslik(bugun, kullanici.id ?? ''))
  const [kalemler, setKalemler] = useState<readonly EkranKalemi[]>([])
  const [yetkililer, setYetkililer] = useState<BagliListe<YetkiliOzeti>>({ durum: 'bekliyor' })
  const [yerler, setYerler] = useState<BagliListe<YerOzeti>>({ durum: 'bekliyor' })
  const [altSekme, setAltSekme] = useState<AltSekme>('kalemler')
  const [telSekme, setTelSekme] = useState<TelefonSekme>('kalemler')
  // Sağ bilgi sütunu: kullanıcı basmadıkça genişliğe göre (dar masaüstünde "Bilgi kutusu" rayına çöker, prototip gibi); basınca kalıcı seçim.
  const [kutuElle, setKutuElle] = useState<boolean | null>(null)
  const darMasaustu = useSyncExternalStore(abone, darMasaustuOku, sunucuYok)
  const kutuDar = kutuElle ?? darMasaustu
  const [musteriAcik, setMusteriAcik] = useState(false)
  const [yeniCariAcik, setYeniCariAcik] = useState(false)
  const [yeniYetkiliAcik, setYeniYetkiliAcik] = useState(false)
  const [menuKonum, setMenuKonum] = useState<{ x: number; y: number } | null>(null)
  const [cariYazim, setCariYazim] = useState<YazimDurumu>({ bekliyor: false, ileti: null })
  const [yetkiliYazim, setYetkiliYazim] = useState<YazimDurumu>({ bekliyor: false, ileti: null })
  const yazimKilit = useRef(false)
  // Yanıt geldiğinde seçimin o anki hâli (geç gelen yanıt kullanıcının yaptığı seçimi ezmez).
  const baslikRef = useRef(baslik)
  useEffect(() => {
    baslikRef.current = baslik
  }, [baslik])
  const kalemlerRef = useRef(kalemler)
  useEffect(() => {
    kalemlerRef.current = kalemler
  }, [kalemler])
  const yetkililerRef = useRef(yetkililer)
  useEffect(() => {
    yetkililerRef.current = yetkililer
  }, [yetkililer])
  const [degisti, setDegisti] = useState(false)
  const [denendi, setDenendi] = useState(false)
  const [bekliyor, setBekliyor] = useState(false)
  const [sonuc, setSonuc] = useState<Sonuc | null>(null)
  // "Fiyatları listeden yenile": tek çağrı (kilit), sonuç iletisi (uyarı: yenilenemeyen kalem ya da okuma hatası var).
  const [fiyatBekliyor, setFiyatBekliyor] = useState(false)
  const [fiyatIletisi, setFiyatIletisi] = useState<{ readonly ileti: string; readonly uyari: boolean } | null>(null)
  const fiyatKilit = useRef(false)
  const sayac = useRef(0)
  const yetkiliNo = useRef(0)
  const yerNo = useRef(0)
  const bekleyenKayit = useRef(false)

  const hatalar = useMemo(() => ekranHatalari(baslik, kalemler, bugun), [baslik, kalemler, bugun])
  const hesap = useMemo(() => ekranHesabi(kalemler), [kalemler])
  const cari = cariler.find((c) => c.id === baslik.cariId) ?? null
  const para = baslik.para

  const yerleriYukle = (projeId: string | null) => {
    if (eylemler === undefined) return
    const no = ++yerNo.current
    setYerler({ durum: 'yukleniyor' })
    void eylemler
      .yerleri(projeId)
      .catch(() => ({ durum: 'olculemedi' as const }))
      .then((o) => {
        if (no === yerNo.current) setYerler(bagliListeyeCevir(o))
      })
  }

  // Seçili carinin yetkililerini (yeniden) okur; `sec` okunan listeden seçilecek yetkili kimliğini verir (null: seçime dokunma). Eski yanıt yenisini ezmez (`yetkiliNo`).
  const yetkilileriOku = (cariId: string, sec: (liste: readonly YetkiliOzeti[]) => string | null) => {
    if (eylemler === undefined) return
    const no = ++yetkiliNo.current
    setYetkililer({ durum: 'yukleniyor' })
    void eylemler
      .yetkilileri(cariId)
      .catch(() => ({ durum: 'olculemedi' as const }))
      .then((o) => {
        if (no !== yetkiliNo.current) return
        setYetkililer(bagliListeyeCevir(o))
        if (o.durum !== 'tamam') return
        const secilecek = sec(o.veri)
        if (secilecek !== null) setBaslik((b) => (b.cariId === cariId ? { ...b, yetkiliId: secilecek } : b))
      })
  }

  const degis = <A extends keyof EkranBasligi>(alan: A, deger: EkranBasligi[A]) => {
    setBaslik((b) => ({ ...b, [alan]: deger }))
    setDegisti(true)
    setSonuc(null)
  }

  const cariSec = (id: string) => {
    setBaslik((b) => ({ ...b, cariId: id, yetkiliId: '', projeId: '', yerId: '' }))
    setDegisti(true)
    setSonuc(null)
    setYeniCariAcik(false)
    setYeniYetkiliAcik(false)
    yerleriYukle(null)
    // Birincil yetkili kendiliğinden seçilir (prototip müşteri kartı: birincil, yoksa ilk).
    yetkilileriOku(id, (liste) => (liste.find((y) => y.birincil) ?? liste[0])?.id ?? null)
  }

  const projeSec = (id: string) => {
    setBaslik((b) => ({ ...b, projeId: id, yerId: '' }))
    setDegisti(true)
    setSonuc(null)
    yerleriYukle(id === '' ? null : id)
  }

  const paraSec = (yeni: string) => {
    if (yeni === baslik.para) return
    setKalemler((onceki) => kalemleriParaylaCevir(onceki, baslik.para, yeni, kurlar))
    degis('para', yeni)
  }

  const urunEkle = (u: UrunOnerisi, adet: number) => {
    setKalemler((onceki) => {
      const mevcut = onceki.find((k) => k.urunId === u.id)
      if (mevcut !== undefined) return onceki.map((k) => (k.id === mevcut.id ? { ...k, miktar: String((Number(k.miktar) || 0) + adet) } : k))
      sayac.current += 1
      const fiyat = fiyatYazisi(listeFiyatiBelgeParasinda(u.fiyat, para, kurlar))
      return [...onceki, { id: `k${sayac.current}`, urunId: u.id, kod: u.kod, ad: u.ad, stok: u.stok, miktar: String(adet), fiyat, isk: '0', kdv: String(u.kdv), listeTL: u.fiyat }]
    })
    setDegisti(true)
    setSonuc(null)
  }
  const kalemDegis = (id: string, yama: Partial<Pick<EkranKalemi, 'miktar' | 'fiyat' | 'kdv' | 'isk'>>) => {
    setKalemler((onceki) => onceki.map((k) => (k.id === id ? { ...k, ...yama } : k)))
    setDegisti(true)
    setSonuc(null)
  }
  const kalemSil = (idler: readonly string[]) => {
    setKalemler((onceki) => onceki.filter((k) => !idler.includes(k.id)))
    setDegisti(true)
  }

  // Belge penceresine giden veri o anki ekrandan kurulur (kaydetten ÖNCE: kayıt başarılı olunca ekran sıfırlanır). Eksik/hatalı ekranda null: alan hataları gösterilir, pencere açılmaz.
  const belgeIstegi = () => {
    if (belge === undefined) return null
    const veriBelge = onizlemeBelgesi({ baslik, kalemler, bugun, cariUnvan: cari?.unvan ?? '', sorumluAd: sorumlular.find((s) => s.id === baslik.sorumluId)?.ad ?? '', satici: belge.satici })
    return veriBelge === null ? null : { ad: M('tk.onizle'), tur: 'teklif' as const, veri: veriBelge }
  }
  const onizle = () => {
    if (belge === undefined || bekleyenKayit.current || yazimKilit.current || fiyatKilit.current) return
    const istek = belgeIstegi()
    if (istek === null) {
      setDenendi(true)
      setSonuc({ ok: false, ileti: M('yen.hata-sayi') })
      return
    }
    belgePenceresiniAc({ ...istek, href: belgeAdresi(belge.adres, false) })
  }

  // `basarida`: kayıt BAŞARILI olduktan sonra, ekran sıfırlanmadan hemen önce çağrılır (Kaydet ve yazdır). Hatada çağrılmaz.
  const kaydet = async (basarida?: () => void) => {
    // Bekleyen cari/yetkili yazması varken taslak açılmaz: yazma bitince seçim (cari, yetkili) değişebilir, yanlış müşteriyle kayıt olmasın.
    if (bekleyenKayit.current || yazimKilit.current || fiyatKilit.current || eylemler?.taslakAc === undefined) return
    setDenendi(true)
    const istek = taslakIstegi(baslik, kalemler, bugun)
    if (istek === null || hataVar(hatalar)) {
      setSonuc({ ok: false, ileti: M('yen.hata-sayi') })
      return
    }
    bekleyenKayit.current = true
    setBekliyor(true)
    try {
      const s = await eylemler.taslakAc(istek)
      if (s.ok) {
        basarida?.()
        setFiyatIletisi(null)
        setSonuc({ ok: true })
        setBaslik(bosBaslik(bugun, kullanici.id ?? ''))
        setKalemler([])
        setYetkililer({ durum: 'bekliyor' })
        setYerler({ durum: 'bekliyor' })
        setDenendi(false)
        setDegisti(false)
      } else {
        setSonuc({ ok: false, ileti: s.kod === 'yetkisiz' ? M('yen.hata-yetkisiz') : s.kod === 'dogrulama' ? M('yen.hata-dogrulama') : s.kod === 'ag' ? M('yen.hata-ag') : M('yen.hata-kayit') })
      }
    } catch {
      setSonuc({ ok: false, ileti: M('yen.hata-ag') })
    } finally {
      bekleyenKayit.current = false
      setBekliyor(false)
    }
  }

  const kaydetYazdir = () => {
    if (belge === undefined || eylemler?.taslakAc === undefined) return
    const istek = belgeIstegi()
    if (istek === null) {
      setDenendi(true)
      setSonuc({ ok: false, ileti: M('yen.hata-sayi') })
      return
    }
    void kaydet(() => belgePenceresiniAc({ ...istek, href: belgeAdresi(belge.adres, true) }))
  }

  // "Fiyatları listeden yenile": ürünlerin GÜNCEL liste fiyatı sunucudan okunur (yazma yok), yanıt geldiğinde ekranın o anki kalemlerine ve belge parasına uygulanır (araya giren düzenleme ezilmez: eşleşme kalem kimliğiyledir).
  // Fiyatı bulunamayan kalemin mevcut fiyatı korunur ve uyarı yazılır. Çift tıklama TEK çağrıdır.
  const fiyatlariYenile = async () => {
    const oku = eylemler?.fiyatlariYenile
    if (oku === undefined || fiyatKilit.current || kalemler.length === 0) return
    fiyatKilit.current = true
    setFiyatBekliyor(true)
    setFiyatIletisi(null)
    try {
      const o = await oku([...new Set(kalemler.map((k) => k.urunId))])
      if (!o.ok) {
        setFiyatIletisi({ ileti: o.kod === 'yetkisiz' ? M('yen.fiyat-yenile-yetkisiz') : M('yen.fiyat-yenile-hata'), uyari: true })
        return
      }
      const parasi = baslikRef.current.para
      // Yanıt geldiği andaki kalemler (araya giren düzenleme/silme dahil) yenilenir; sayımlar aynı hesaptan gelir.
      const r = fiyatlariListedenYenile(kalemlerRef.current, o.fiyatlar, parasi, kurlar)
      setKalemler(r.kalemler)
      setDegisti(true)
      setSonuc(null)
      setFiyatIletisi(
        r.fiyatsiz > 0
          ? { ileti: `${doldur(M('yen.fiyat-yenilendi'), { n: r.yenilenen })} ${doldur(M('yen.fiyat-yenile-yok'), { n: r.fiyatsiz })}`, uyari: true }
          : { ileti: doldur(M('yen.fiyat-yenilendi'), { n: r.yenilenen }), uyari: false },
      )
    } catch {
      setFiyatIletisi({ ileti: M('yen.fiyat-yenile-hata'), uyari: true })
    } finally {
      fiyatKilit.current = false
      setFiyatBekliyor(false)
    }
  }
  const fiyatYenilemeKapali = eylemler?.fiyatlariYenile === undefined || kalemler.length === 0 || fiyatBekliyor || bekliyor

  const kalemHatasi = hatalar.kalemSayisi
  const eksikSayisi = (cari === null ? 1 : 0) + (kalemler.length === 0 ? 1 : 0)
  const gonderIpucu = baslik.cariId === '' ? M('tk.gonder-once-musteri') : kalemler.length === 0 ? M('tk.gonder-once-urun') : M('tk.ad-once-kaydet')
  const adimlar = ASAMA.map((a, i) => ({ id: a, ad: M(`bl.d-${a}`), durum: i === 0 ? ('sirada' as const) : ('bos' as const), ...(i === 0 ? { durumKod: a } : {}) }))

  const asamaOku = (
    <IstemciSonra>
      <Timeline kip="sik" baslik={M('tk.asama')} adimlar={adimlar} mobil={dar} />
    </IstemciSonra>
  )

  // Yeni cari / yeni yetkili yazması ÜST bileşendedir: kilit ve bekleme formdan bağımsızdır (form kapanıp açılsa da bekleyen çağrı TEKTİR), sunucu iletisi form kapalıyken de görünür.
  const yazimBekliyor = cariYazim.bekliyor || yetkiliYazim.bekliyor
  const kaydetKapali = eylemler?.taslakAc === undefined || bekliyor || yazimBekliyor || fiyatBekliyor || !degisti
  const belgeKapali = belge === undefined || bekliyor || yazimBekliyor || fiyatBekliyor
  const cariKaydet = (girdi: unknown) => {
    const eylem = eylemler?.cariOlustur
    if (eylem === undefined || yazimKilit.current || bekleyenKayit.current) return
    yazimKilit.current = true
    setCariYazim({ bekliyor: true, ileti: null })
    const baslangic = baslikRef.current.cariId
    const unvan = cariGirdisiniDogrula(girdi)?.p_cari.unvan ?? ''
    void eylem(girdi)
      .catch((): CariSonucu => ({ ok: false, kod: 'ag' }))
      .then((s) => {
        yazimKilit.current = false
        if (!s.ok) {
          setCariYazim({ bekliyor: false, ileti: s.kod === 'yetkisiz' ? M('yen.cari-yetkisiz-yaz') : s.kod === 'dogrulama' ? M('yen.cari-dogrulama') : s.kod === 'ag' ? M('yen.cari-ag') : M('yen.cari-kayit-hata') })
          return
        }
        // Cari okunmuş listeye girer; seçim bu arada DEĞİŞTİYSE seçimi ezmez (yalnız listeye eklenir). Yetkili ve yer zinciri `cariSec` ile gelir.
        setEklenenCariler((o) => [...o, { id: s.cariId, kod: s.kod, unvan, para: 'TRY', uyari: null }])
        setYeniCariAcik(false)
        setCariYazim({ bekliyor: false, ileti: null })
        if (baslikRef.current.cariId === baslangic) cariSec(s.cariId)
      })
  }
  const yetkiliKaydet = (girdi: unknown) => {
    const eylem = eylemler?.yetkiliEkle
    const hedef = baslikRef.current.cariId
    if (eylem === undefined || hedef === '' || yazimKilit.current || bekleyenKayit.current) return
    yazimKilit.current = true
    setYetkiliYazim({ bekliyor: true, ileti: null })
    const baslangicYetkili = baslikRef.current.yetkiliId
    void eylem(hedef, girdi)
      .catch((): YetkiliSonucu => ({ ok: false, kod: 'ag' }))
      .then((s) => {
        yazimKilit.current = false
        if (!s.ok) {
          setYetkiliYazim({ bekliyor: false, ileti: s.kod === 'yetkisiz' ? M('yen.yetkili-yetkisiz-yaz') : s.kod === 'dogrulama' ? M('yen.yetkili-sunucu-dogrulama') : s.kod === 'ag' ? M('yen.yetkili-ag') : M('yen.yetkili-kayit-hata') })
          // Ağ/biçimsiz yanıtta ekleme yazılmış olabilir ("listeyi kontrol edin"): liste hâlâ aynı cari için yeniden okunur, seçime dokunulmaz.
          if (s.kod === 'ag' && baslikRef.current.cariId === hedef) yetkilileriOku(hedef, () => null)
          return
        }
        const y = s.yetkili
        setYeniYetkiliAcik(false)
        setYetkiliYazim({ bekliyor: false, ileti: null })
        // Yetkili listesi yenilenir (yalnız hâlâ aynı cari seçiliyse); seçili yetkili bu arada değiştiyse seçimi ezmez.
        if (baslikRef.current.cariId !== hedef) return
        const secilebilir = baslikRef.current.yetkiliId === baslangicYetkili
        if (yetkililerRef.current.durum === 'tamam') {
          setYetkililer((o) => ({ durum: 'tamam', veri: o.durum === 'tamam' ? [...o.veri, y] : [y] }))
          if (secilebilir) {
            setBaslik((b) => (b.cariId === hedef ? { ...b, yetkiliId: y.id } : b))
            setDegisti(true)
          }
        } else {
          // Liste okunamamışken (ya da henüz okunmamışken) tek satırlık liste okuma hatasını gizlerdi: tümü yeniden okunur, yeni yetkili okunan listede varsa seçilir.
          yetkilileriOku(hedef, (liste) => (secilebilir && liste.some((k) => k.id === y.id) ? y.id : null))
          if (secilebilir) setDegisti(true)
        }
      })
  }
  const yazimIletisi = (
    <>
      {cariYazim.ileti === null ? null : (
        <p role="alert" data-yeni-cari-sonuc="" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--status-danger))' }}>
          {cariYazim.ileti}
        </p>
      )}
      {yetkiliYazim.ileti === null ? null : (
        <p role="alert" data-yeni-yetkili-sonuc="" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--status-danger))' }}>
          {yetkiliYazim.ileti}
        </p>
      )}
    </>
  )
  const cariFormu = yeniCariAcik ? <YeniCariFormu metin={metin} yazilabilir={eylemler?.cariOlustur !== undefined} bekliyor={yazimBekliyor} onGonder={cariKaydet} onKapat={() => setYeniCariAcik(false)} /> : null
  const yetkiliFormu = yeniYetkiliAcik && baslik.cariId !== '' ? <YeniYetkiliFormu metin={metin} yazilabilir={eylemler?.yetkiliEkle !== undefined} bekliyor={yazimBekliyor} onGonder={yetkiliKaydet} onKapat={() => setYeniYetkiliAcik(false)} /> : null

  const alanlarSade = (
    <YeniTeklifAlanlari
      metin={metin}
      baslik={baslik}
      bugun={bugun}
      yerel={yerel}
      cariler={cariOkuma}
      projeler={veri.projeler}
      yetkililer={yetkililer}
      yerler={yerler}
      kurlar={veri.kurlar}
      sorumlular={sorumlular}
      sorumluOkundu={veri.adaylar.durum === 'tamam' || !kullanici.yonetici}
      hatalar={hatalar.baslik}
      denendi={denendi}
      yazimBekliyor={yazimBekliyor}
      onYeniCari={() => {
        setCariYazim((o) => ({ ...o, ileti: null }))
        setYeniYetkiliAcik(false)
        setYeniCariAcik((x) => !x)
      }}
      onYeniYetkili={() => {
        setYetkiliYazim((o) => ({ ...o, ileti: null }))
        setYeniCariAcik(false)
        setYeniYetkiliAcik((x) => !x)
      }}
      onDegis={degis}
      onCari={cariSec}
      onProje={projeSec}
      onPara={paraSec}
    />
  )
  const alanlar = (
    <>
      {yazimIletisi}
      {cariFormu}
      {yetkiliFormu}
      {alanlarSade}
    </>
  )

  const kalemBolumu = (
    <YeniTeklifKalemleri
      metin={metin}
      para={para}
      yerel={yerel}
      dar={dar}
      kalemler={kalemler}
      hatalar={hatalar.kalemler}
      kalemSayisiHatasi={kalemHatasi}
      denendi={denendi}
      urunAra={eylemler?.urunAra}
      onEkle={urunEkle}
      onDegis={kalemDegis}
      onSil={kalemSil}
    />
  )

  const sonucSatiri =
    sonuc === null ? null : (
      <span role={sonuc.ok ? 'status' : 'alert'} data-yeni-sonuc="" style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: sonuc.ok ? 'hsl(var(--text-strong))' : 'hsl(var(--status-danger))' }}>
        {sonuc.ok ? M('yen.kaydedildi') : sonuc.ileti}
        {sonuc.ok ? (
          <>
            {' '}
            <a href={listeAdresi}>{M('yen.listeye-don')}</a>
          </>
        ) : null}
      </span>
    )

  const fiyatSatiri =
    fiyatIletisi === null ? null : (
      <span role={fiyatIletisi.uyari ? 'alert' : 'status'} data-yeni-fiyat-sonuc="" style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: fiyatIletisi.uyari ? 'hsl(var(--status-danger))' : 'hsl(var(--text-strong))' }}>
        {fiyatIletisi.ileti}
      </span>
    )

  const altDigerSekme = (
    <section id="adim-kosullar" data-adim="kosullar" data-m="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <p role="status" data-yeni-sekme-kapali="" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
        {M('yen.sekme-kapali')}
      </p>
    </section>
  )

  // Telefon "⋯" menüsü (prototip öğeleri ve grupları; yalnız BAĞLI olanlar etkindir: Kaydet ve yazdır, Tekliflere dön, Fiyatları listeden yenile, Önizle; kalanı pasif: bu ekranda işlevi yok, rapora bakın).
  const pasif = (ad: string, grup: string) => ({ ad: M(ad), grup, disabled: true })
  const telefonMenusu: RowMenuAction[] = [
    { ad: M('tk.kaydet-yazdir'), grup: M('ak.t-belge'), disabled: belgeKapali || kaydetKapali, onClick: kaydetYazdir },
    { ad: M('yen.listeye-don'), grup: M('ak.t-belge'), onClick: () => window.location.assign(listeAdresi) },
    pasif('tk.serbest-ekle', M('tk.kalemler')),
    pasif('yns.masraf-ekle', M('tk.kalemler')),
    pasif('tk.bolum-ekle', M('tk.kalemler')),
    pasif('tk.gorsel-gizle', M('tk.kalemler')),
    pasif('tk.metraj', M('tk.kalemler')),
    pasif('tk.kapsam', M('tk.kalemler')),
    pasif('tk.indirim', M('tk.kalemler')),
    pasif('tk.tarihS', M('tk.kalemler')),
    { ad: M('tk.fy-hepsi'), grup: M('tk.kalemler'), disabled: fiyatYenilemeKapali, onClick: () => void fiyatlariYenile() },
    pasif('bl.e-siparise', M('kk.g-olustur')),
    { ad: M('tk.onizle'), grup: M('kk.g-olustur'), disabled: belgeKapali, onClick: onizle },
  ]

  if (dar) {
    const musteriAd = cari === null ? M('tk.ad-musteri-yok') : cari.unvan
    const yetkili = yetkililer.durum === 'tamam' ? yetkililer.veri.find((y) => y.id === baslik.yetkiliId) : undefined
    const musteriAlt = [yetkili?.ad ?? '', tarihGoster(bugun), para].filter((x) => x !== '').join(' · ')
    return (
      <main id="icerik" data-gf-kabuk="" data-yeni-teklif="" data-yeni-telefon="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: '0 var(--bosluk-16) var(--bosluk-80, 80px)' }}>
        <header data-yeni-ust="" style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', margin: '0 calc(-1 * var(--bosluk-16))', padding: '0 var(--bosluk-8)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))' }}>
          <a href={listeAdresi} aria-label={M('pn.geri')} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 'var(--hedef-min)', minHeight: 'var(--hedef-min)', color: 'inherit', textDecoration: 'none', fontSize: 'var(--size-h2)' }}>
            ‹
          </a>
          <h1 style={{ margin: 0, flex: 1, fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.3 }}>{M('tk.yeni')}</h1>
          <details data-yeni-diger="" style={{ position: 'relative' }}>
            <summary aria-label={M('pn.diger-islemler')} style={{ listStyle: 'none', cursor: 'pointer', minWidth: 'var(--hedef-min)', minHeight: 'var(--hedef-min)', display: 'grid', placeItems: 'center', fontSize: 'var(--size-h2)' }}>
              ⋮
            </summary>
            <div style={{ position: 'absolute', right: 0, zIndex: 5, padding: 'var(--bosluk-8) var(--bosluk-12)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kucuk)', whiteSpace: 'nowrap' }}>
              <a href={listeAdresi}>{M('yen.listeye-don')}</a>
            </div>
          </details>
        </header>
        <p data-yeni-rozet="" style={{ margin: 'var(--bosluk-8) 0 0', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
          {cari === null ? M('tk.ad-musteri-yok') : M('bl.d-taslak')}
        </p>
        <div data-yeni-asama="" style={{ overflowX: 'auto' }}>
          {asamaOku}
        </div>
        <nav aria-label={M('tk.alt-sekme')}>
          <Segmented
            tur="sekme"
            etiket={M('tk.alt-sekme')}
            secili={telSekme}
            onSec={(id) => setTelSekme((TELEFON_SEKMELERI.find((x) => x === id) ?? 'kalemler') as TelefonSekme)}
            secenekler={[
              { id: 'kalemler', ad: M('tk.kalemler') },
              { id: 'teslimat', ad: M('ds.teklif-adim-teslimat') },
              { id: 'odeme', ad: M('ta.kt-odeme') },
              { id: 'kosullar', ad: M('tk.kosullar') },
              { id: 'akis', ad: M('ak.baslik') },
            ]}
          />
        </nav>
        <button type="button" data-yeni-musteri-karti="" onClick={() => setMusteriAcik(true)} style={{ all: 'unset', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-8) var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', cursor: 'pointer' }}>
          <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
            <small style={{ color: 'hsl(var(--text-body))' }}>{M('tk.ad-musteri')}</small>
            <b>{musteriAd}</b>
            <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{musteriAlt}</span>
          </span>
          <span style={{ color: 'hsl(var(--primary-navy))', fontWeight: 600 }}>{M('tk.degistir')} ›</span>
        </button>
        {musteriAcik ? (
          <div data-yeni-musteri-penceresi="" role="dialog" aria-modal="true" aria-label={M('tk.ad-musteri')} style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 67, maxHeight: '85vh', overflowY: 'auto', padding: 'var(--bosluk-16)', background: 'hsl(var(--surface-card))', borderRadius: '12px 12px 0 0', boxShadow: '0 -4px 16px hsl(var(--text-strong) / .2)' }}>
            <div className="vh-belge" data-gf="0" data-mus="1" data-ms="kalemler">
              {alanlar}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 'var(--bosluk-12)' }}>
              <Button tur="ana" disabled={yazimBekliyor} onClick={() => setMusteriAcik(false)}>
                {M('tk.tamam')}
              </Button>
            </div>
          </div>
        ) : null}
        {telSekme === 'kalemler' ? (
          <div className="vh-belge" data-gf="0" data-ms="kalemler" data-alt="kalemler" data-vh-panel-teklif="">
            {kalemBolumu}
          </div>
        ) : telSekme === 'akis' ? (
          <p role="status" data-yeni-akis-bos="" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
            {M('yen.akis-bos')}
          </p>
        ) : (
          altDigerSekme
        )}
        <p data-yeni-kayit-durumu="" style={{ margin: 0, textAlign: 'center', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
          {M('tk.yeni-durum')}
        </p>
        {sonucSatiri}
        {fiyatSatiri}
        {/* Alt gezinmenin ÜSTÜNDE durur (ürün kartı alt çubuğuyla aynı ölçü: gezinme yüksekliği + 32 alt boşluk), düğmeler gezinmenin altında kalmaz. */}
        <div data-yeni-alt-cubuk="" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 48, boxSizing: 'border-box', display: 'flex', alignItems: 'flex-start', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-6) var(--bosluk-16) calc(var(--alt-cubuk) + var(--bosluk-32) + env(safe-area-inset-bottom, 0px))', background: 'hsl(var(--surface-card))', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
          <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
            <small style={{ color: 'hsl(var(--text-body))' }}>{M('tk.genel')}</small>
            <b data-yeni-genel="">{paraBicimle(hesap.toplam.genel, para, yerel)}</b>
          </span>
          <button type="button" data-yeni-diger-menu="" aria-haspopup="menu" aria-expanded={menuKonum !== null} aria-label={M('pn.diger-islemler')} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenuKonum(menuKonum === null ? { x: Math.max(8, r.left - 120), y: r.bottom + 4 } : null) }} style={{ display: 'inline-grid', placeItems: 'center', minWidth: 'var(--hedef-min)', minHeight: 'var(--hedef-min)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-dugme)', background: 'transparent', color: 'hsl(var(--text-strong))', cursor: 'pointer' }}>
            ⋯
          </button>
          <RowMenu acik={menuKonum !== null} konum={menuKonum} onKapat={() => setMenuKonum(null)} etiket={M('pn.diger-islemler')} simgeli eylemler={telefonMenusu} />
          <Button tur="cerceveli" disabled title={gonderIpucu}>
            {M('tk.ad-gonder')}
          </Button>
          <Button tur="ana" disabled={kaydetKapali} onClick={() => void kaydet()}>
            {bekliyor ? M('yen.kaydediliyor') : M('yen.kaydet')}
          </Button>
        </div>
      </main>
    )
  }

  return (
    <main id="icerik" data-gf-kabuk="" data-yeni-teklif="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: '0 var(--bosluk-24) var(--bosluk-40)' }}>
      <h1 style={{ position: 'absolute', width: 1, height: 1, margin: 0, padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }}>{M('tk.yeni')}</h1>
      <IstemciSonra>
        <div data-yeni-komut="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-8) var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-page))' }}>
          <CommandRibbon
            kayitSatir
            cizgisiz
            etiket={M('tk.yeni')}
            digerAd={M('pn.diger-islemler')}
            gruplar={[
              {
                komutlar: [
                  { id: 'gonder', ad: M('tk.ad-gonder'), simge: simgeler['ui-ileri'], tur: 'ana', disabled: true, ipucu: gonderIpucu },
                  { id: 'kaydet', ad: M('yen.kaydet'), simge: simgeler.isler, disabled: kaydetKapali, ...(kaydetKapali ? {} : { onClick: () => void kaydet() }) },
                  { id: 'kaydet-yazdir', ad: M('tk.kaydet-yazdir'), simge: simgeler['ui-indir-pdf'], one: true, disabled: belgeKapali || kaydetKapali, ...(belgeKapali || kaydetKapali ? {} : { onClick: kaydetYazdir }) },
                  { id: 'onizle', ad: M('tk.onizle'), one: true, disabled: belgeKapali, ...(belgeKapali ? {} : { onClick: onizle }) },
                  { id: 'fiyat-yenile', ad: M('tk.fy-hepsi'), disabled: fiyatYenilemeKapali, ...(fiyatYenilemeKapali ? {} : { onClick: () => void fiyatlariYenile() }) },
                  { id: 'liste', ad: M('yen.listeye-don'), onClick: () => window.location.assign(listeAdresi) },
                ],
              },
            ]}
            sag={<Timeline kip="sik" baslik={M('tk.asama')} adimlar={adimlar} />}
          />
        </div>
      </IstemciSonra>
      <div data-yeni-govde="" style={{ display: 'grid', gridTemplateColumns: `minmax(0, 1fr) ${kutuDar ? 'var(--hedef-min)' : 'var(--panel-sag-sutun, 280px)'}`, gap: 'var(--bosluk-12)', alignItems: 'start' }}>
        <div data-vh-panel-teklif="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0 }}>
          <div data-gf="2" data-alt={altSekme} data-ms="" data-mus="" className="vh-belge">
            <div data-kayit-bas="" className="vh-belge-bas" />
            <div id="adim-musteri" data-m="" data-adim="musteri" data-ozellik-sutun="" data-teklif-kime="">
              <details open data-oz="genel">
                <summary style={{ display: 'none' }}>{M('tk.oz-genel')}</summary>
                {alanlar}
              </details>
            </div>
            <div data-m="" data-alt-sekmeler="" className="vh-belge-sekmeler">
              <Segmented
                tur="sekme"
                kutulu
                etiket={M('tk.alt-sekme')}
                secili={altSekme}
                onSec={(id) => setAltSekme(ALT_SEKMELER.find((x) => x === id) ?? 'kalemler')}
                secenekler={[
                  { id: 'kalemler', ad: M('tk.kalemler') },
                  { id: 'teslim', ad: M('tk.oz-teslim') },
                  { id: 'kosul', ad: M('tk.kosullar') },
                  { id: 'diger', ad: M('tk.diger') },
                  { id: 'not', ad: M('tk.not') },
                ]}
              />
            </div>
            {altSekme === 'kalemler' ? kalemBolumu : altDigerSekme}
          </div>
          <div data-yeni-alt="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
            {sonucSatiri}
            {fiyatSatiri}
          </div>
        </div>
        {kutuDar ? (
          // Daraltılmış hâl (prototip "Bilgi kutusu" rayı): dar şerit, dikey etiket ve eksik sayısı; basınca sütun açılır.
          <button
            type="button"
            data-yeni-kutu-dar=""
            onClick={() => setKutuElle(false)}
            aria-label={M('pn.kutu-ac')}
            title={M('pn.kutu-ac')}
            aria-expanded={false}
            style={{ alignSelf: 'stretch', width: 'var(--hedef-min)', minHeight: 'var(--sutun-orta)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-8) 0', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', fontFamily: 'inherit', cursor: 'pointer' }}
          >
            <span aria-hidden="true">‹</span>
            <span style={{ writingMode: 'vertical-rl', fontSize: 'var(--size-caption)', fontWeight: 600 }}>{M('tk.kutu')}</span>
            {eksikSayisi === 0 ? null : (
              <span data-uyari-sayisi="" style={{ minWidth: 'var(--bosluk-20)', height: 'var(--bosluk-20)', borderRadius: 'var(--bosluk-10)', background: 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-overline)', fontWeight: 700, lineHeight: 'var(--bosluk-20)', textAlign: 'center' }}>
                {eksikSayisi}
              </span>
            )}
          </button>
        ) : (
          <div data-yeni-kutu-sutun="" style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}>
            {/* Prototip (`PanelShell` bilgi sütunu): "›" daraltma düğmesi YALNIZ geniş ekranda (>= 1280) ve sütunun sol kenarında, kenar çizgisine oturan daire; dar ekranda sütun kendiliğinden ray olur. */}
            {darMasaustu ? null : (
              <button type="button" data-yeni-kutu-daralt="" onClick={() => setKutuElle(true)} aria-label={M('pn.kutu-daralt')} title={M('pn.kutu-daralt')} aria-expanded style={{ position: 'absolute', top: 0, left: 'calc(var(--hedef-min) / -2)', zIndex: 1, width: 'var(--hedef-min)', height: 'var(--kontrol-36)', padding: 0, border: 0, background: 'transparent', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-body)', cursor: 'pointer' }}>
                <span aria-hidden="true" style={{ display: 'inline-grid', placeItems: 'center', width: 'var(--bosluk-22)', height: 'var(--bosluk-22)', borderRadius: '50%', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-page))', lineHeight: 1 }}>
                  ›
                </span>
              </button>
            )}
            <YeniTeklifKutusu
              metin={metin}
              cari={cari}
              kalemSayisi={kalemler.length}
              maliyetYetkisi={kullanici.maliyetYetkisi}
              onCariGit={() => kaydir('adim-musteri')}
              onKalemGit={() => kaydir('adim-kalemler')}
            />
          </div>
        )}
      </div>
      <YeniTeklifAltSerit metin={metin} kdv={hesap.toplam.kdv} genel={hesap.toplam.genel} para={para} yerel={yerel} />
    </main>
  )
}
