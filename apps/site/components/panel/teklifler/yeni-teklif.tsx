'use client'

import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { CommandRibbon } from '@/components/ds/erp/CommandRibbon'
import { Timeline } from '@/components/ds/erp/Timeline'
import { Button } from '@/components/ds/button/Button'
import { RowMenu, type RowMenuAction } from '@/components/ds/data/RowMenu'
import { Segmented } from '@/components/ds/form/Segmented'
import { TextField } from '@/components/ds/form/TextField'
import { Panel } from '@/components/ds/surface/Panel'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import {
  acilanTaslaktanEkran,
  bosBaslik,
  type EkranBasligi,
  type EkranKalemi,
  ekranHatalari,
  ekranHesabi,
  fiyatYazisi,
  hataVar,
  kalemleriParaylaCevir,
  listeFiyatiBelgeParasinda,
  paraBicimle,
  taslakGuncelleGirdisi,
  taslakIstegi,
  teslimTarihiCoz,
} from '@/lib/panel/teklifler/belge-taslagi'
import { tarihGoster } from '@/lib/panel/teklifler/belge-tarih'
import { type CariSonucu, cariGirdisiniDogrula } from '@/lib/panel/teklifler/cari-olustur'
import type { YetkiliSonucu } from '@/lib/panel/teklifler/yetkili-ekle'
import type { CariOzeti, KurTablosu, Okuma, YerOzeti, YetkiliOzeti } from '@/lib/panel/teklifler/musteri-okuma'
import { sorumluSecenekleri } from '@/lib/panel/teklifler/sorumlu-kurali'
import type { TaslakGuncelleHataKodu } from '@/lib/panel/teklifler/taslak-guncelle'
import type { AcilanTaslak } from '@/lib/panel/teklifler/taslak-oku'
import type { UrunOnerisi } from '@/lib/panel/teklifler/urun-arama'

import { type BagliListe, bagliListeyeCevir, YeniTeklifAlanlari } from './yeni-teklif-alanlar'
import { YeniCariFormu } from './yeni-teklif-cari'
import { YeniYetkiliFormu } from './yeni-teklif-yetkili'
import { YeniTeklifKalemleri } from './yeni-teklif-kalemler'
import { IstemciSonra, YeniTeklifAltSerit, YeniTeklifKutusu } from './yeni-teklif-kutu'
import { doldur, type Metinler, type YeniTeklifEylemleri, type YeniTeklifVerisi } from './yeni-teklif-tipler'

export type { YeniTeklifEylemleri, YeniTeklifVerisi } from './yeni-teklif-tipler'

/**
 * Panel › Teklifler › Yeni teklif BELGE EKRANI (STS-169 parça A; şartname STS-130 TB-1..TB-8, TB-14, EK-3, EK-14, EK-15; prototip `PanelTeklif.dc.html` tur=teklif, boş yeni belge).
 * Kabuk (ERP üst menü, kırıntı) sitenin panel düzenindedir; bu bileşen belge gövdesini kurar: komut satırı (Gönder, Kaydet, Kaydet ve yazdır, Önizle, Diğer işlemler) + aşama oku,
 * Genel alanlar, alt sekmeler, Kalemler, sağ Bilgi/Akış sütunu, alt durum şeridi; 375'te prototipin telefon düzeni (‹ başlık ⋮, rozet, aşama oku, sekmeler, müşteri kartı, alt çubuk).
 * Müşteri KAYITLI CARİDİR; Yetkili/Proje/Yer canlı veriyle bağlı seçicilerdir; Kaydet GERÇEK taslak yazar (`quote_manual_taslak_olustur`). Eylemler DI ile gelir; VERİLMEZSE (eylemsiz çizim)
 * okuma zincirleri çalışmaz ve Kaydet devre dışıdır, hiçbir çağrı yapılmaz. Hatada girdi KORUNUR; çift tıklama TEK çağrıdır. Bu dosya `i18n` içe almaz: metin prop olarak gelir.
 * KAYIT SONRASI (STS-177): ilk Kaydet'ten sonra form BOŞALMAZ, kaydedilen teklif açık kalır; sürüm (`updated_at` METİN) ilk kayıttan hemen sonra TEK kez `taslakSurumu` ile okunur, sonraki her sürüm yalnız
 * `taslakGuncelle` yanıtından gelir. İkinci ve sonraki Kaydet aynı taslağı günceller (cari ve sorumlu gönderilmez; kayıttan sonra değiştirilmiş görünürse açıkça reddedilir). Sürüm okunamazsa Kaydet kapalı kalır (kör yazma yok).
 * Bayat kayıtta (`surum-eski`) hiçbir şey yazılmamıştır, girdi silinmez. Sayfa adresi değişmez (id adresine geçiş bu dilimde yok).
 * Görünür ama işlevi olmayanlar (PR gövdesinde "veri tarafı eksik"): Gönder / Kaydet ve yazdır / Önizle (kayıttan önce), yeni cari "+", teklif tarihi (işlev kendisi koyar),
 * Teslim ve ödeme · Koşullar · Diğer bilgiler · Not alanları (taslak işlevinde yok), Müşteri/Kâr özeti sayıları (okuma yolu yok), iskonto (yalnız 0).
 * STS-174 (ilk dilim, migrationsız): belge teslim tarihi (Genel, sağ sütun), Resimleri gizle/göster, "Bölüm başlığı" (kalem `group_label`) ve "Teslim tarihi ver" (toplu kalem teslim tarihi) komutları
 * "Diğer işlemler" menüsünde; kalem teslim tarihi tabloda düzenlenir. Hepsi ilk kayıtta ve güncellemede gider, açılan taslaktan dolar. Teslim/Koşullar/Diğer/Not sekmelerinin kendi alanları henüz yok.
 */

const ASAMA = ['taslak', 'gonderildi', 'kabul', 'siparise_dondu'] as const
const ALT_SEKMELER = ['kalemler', 'teslim', 'kosul', 'diger', 'not'] as const
type AltSekme = (typeof ALT_SEKMELER)[number]
type TelefonSekme = 'kalemler' | 'teslimat' | 'odeme' | 'kosullar' | 'akis'

type YazimDurumu = { readonly bekliyor: boolean; readonly ileti: string | null }
type Sonuc = { readonly ok: true; readonly kip: 'kaydedildi' | 'guncellendi' } | { readonly ok: false; readonly ileti: string }
/** Ekranda açık taslak (STS-177): kimlik ve sürüm (METİN). `surum === null` sürümün okunamadığını söyler: kör yazma olmasın diye güncelleme kapalıdır. `cariId`/`sorumluId` kayıt anındaki değerdir (kayıttan sonra değişmez). */
type AcikTaslak = { readonly id: string; readonly surum: string | null; readonly cariId: string; readonly sorumluId: string }
const KISA_AD_EN_COK = 28
const kisaAd = (ad: string): string => {
  const harfler = [...ad]
  return harfler.length > KISA_AD_EN_COK ? `${harfler.slice(0, KISA_AD_EN_COK - 1).join('').trimEnd()}…` : ad
}
/** `agSonrasi`: önceki güncelleme yanıtı kayboldu; bu yüzden sürüm çakışması büyük olasılıkla kendi yazımızın sonucudur (ileti başkasını suçlamaz). */
const guncelleHatasi = (kod: TaslakGuncelleHataKodu, M: (a: string) => string, agSonrasi: boolean): string => {
  switch (kod) {
    case 'yetkisiz':
      return M('yen.guncelle-hata-yetkisiz')
    case 'dogrulama':
      return M('yen.hata-dogrulama')
    case 'bulunamadi':
      return M('yen.hata-bulunamadi')
    case 'kilitli':
      return M('yen.hata-kilitli')
    case 'surum-eski':
      return M(agSonrasi ? 'yen.hata-surum-eski-ag-sonrasi' : 'yen.hata-surum-eski')
    case 'iskonto':
      return M('yen.iskonto-yok')
    case 'ag':
      return M('yen.guncelle-hata-ag')
    case 'kayit-yapilamadi':
      return M('yen.hata-kayit')
  }
}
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

export function YeniTeklif({ metin, veri, eylemler, listeAdresi, cariAdresi, simgeler = {}, yerel = 'tr-TR', acilis }: { metin: Metinler; veri: YeniTeklifVerisi; eylemler?: YeniTeklifEylemleri; /** Kimlikle yeniden açılan kayıtlı taslak (STS-178); verilmezse boş yeni teklif. */ acilis?: AcilanTaslak; listeAdresi: string; cariAdresi?: string; simgeler?: Readonly<Record<string, string>>; yerel?: string }): ReactNode {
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

  const ilkEkran = useMemo(() => (acilis === undefined ? null : acilanTaslaktanEkran(acilis)), [acilis])
  const [baslik, setBaslik] = useState<EkranBasligi>(() => ilkEkran?.baslik ?? bosBaslik(bugun, kullanici.id ?? ''))
  const [kalemler, setKalemler] = useState<readonly EkranKalemi[]>(() => ilkEkran?.kalemler ?? [])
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
  const yetkililerRef = useRef(yetkililer)
  useEffect(() => {
    yetkililerRef.current = yetkililer
  }, [yetkililer])
  // Kalem bölümü ve toplu teslim tarihi (STS-174): "Bölüm başlığı" kutusu ve "Teslim tarihi ver" paneli (prototip `bolumAlan`, `tsPanel`).
  const [bolumAcik, setBolumAcik] = useState(false)
  const [yeniBolum, setYeniBolum] = useState('')
  const [tarihPaneli, setTarihPaneli] = useState<{ readonly tarih: string; readonly kapsam: 'bos' | 'hepsi' } | null>(null)
  const [tarihBilgisi, setTarihBilgisi] = useState<string | null>(null)
  const [degisti, setDegisti] = useState(false)
  const [denendi, setDenendi] = useState(false)
  const [bekliyor, setBekliyor] = useState(false)
  const [sonuc, setSonuc] = useState<Sonuc | null>(null)
  const [acik, setAcik] = useState<AcikTaslak | null>(() => (acilis === undefined ? null : { id: acilis.id, surum: acilis.surum, cariId: acilis.cariId, sorumluId: acilis.sorumluId }))
  // Kayıt yanıtı geldiğinde kullanıcı bu arada düzenlediyse "değişti" işareti silinmez (yalnız gönderilen hâl kaydedilmiştir).
  const kalemlerRef = useRef(kalemler)
  useEffect(() => {
    kalemlerRef.current = kalemler
  }, [kalemler])
  const sayac = useRef(acilis === undefined ? 0 : acilis.kalemler.length)
  // Güncelleme yanıtı kaybolduysa (ağ) sonraki sürüm çakışması büyük olasılıkla kendi yazımızın sonucudur: ileti ona göre seçilir.
  const agKoptu = useRef(false)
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

  // Kimlikle açılan taslakta bağlı listeler (yetkili, yer) açılışta BİR kez okunur; kayıtlı yetkili okunan listedeyse korunur (yoksa seçime dokunulmaz, otomatik seçim yapılmaz).
  const acilisYuklendi = useRef(false)
  useEffect(() => {
    if (acilis === undefined || acilisYuklendi.current) return
    acilisYuklendi.current = true
    yetkilileriOku(acilis.cariId, (liste) => (liste.some((y) => y.id === acilis.yetkiliId) ? acilis.yetkiliId : null))
    yerleriYukle(acilis.projeId)
  })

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
      // Yeni kalem "Bölüm başlığı" kutusundaki bölüme girer (prototip: sonraki satırların bölümü); var olan kaleme adet eklenince bölümü değişmez.
      return [...onceki, { id: `k${sayac.current}`, urunId: u.id, kod: u.kod, ad: u.ad, stok: u.stok, miktar: String(adet), fiyat, isk: '0', kdv: String(u.kdv), listeTL: u.fiyat, teslim: '', teslimYaz: null, bolum: yeniBolum.trim() }]
    })
    setDegisti(true)
    setSonuc(null)
  }
  const resimleriGizleDegis = () => degis('resimleriGizle', baslik.resimleriGizle !== true)
  const bolumAc = () => {
    setTelSekme('kalemler')
    setAltSekme('kalemler')
    setBolumAcik(true)
  }
  const tarihPaneliAc = () => {
    setTelSekme('kalemler')
    setAltSekme('kalemler')
    setTarihBilgisi(null)
    setTarihPaneli({ tarih: '', kapsam: 'bos' })
  }
  // Toplu teslim tarihi (prototip `tsPanel`): "Tarihi boş satırlar" ya da "Bütün satırlar"; yazılan satır sayısı bildirilir, kayıtla gider.
  const tarihUygula = () => {
    if (tarihPaneli === null) return
    const iso = teslimTarihiCoz(tarihPaneli.tarih)
    if (iso === '' || iso === 'gecersiz') return
    const hedef = kalemler.filter((k) => tarihPaneli.kapsam === 'hepsi' || k.teslim === '').map((k) => k.id)
    setKalemler((onceki) => onceki.map((k) => (hedef.includes(k.id) ? { ...k, teslim: iso, teslimYaz: null } : k)))
    setDegisti(true)
    setSonuc(null)
    setTarihBilgisi(doldur(M('tk.ts-oldu'), { n: hedef.length }))
    setTarihPaneli(null)
  }
  const kalemDegis = (id: string, yama: Partial<Pick<EkranKalemi, 'miktar' | 'fiyat' | 'kdv' | 'isk' | 'teslim' | 'teslimYaz'>>) => {
    setKalemler((onceki) => onceki.map((k) => (k.id === id ? { ...k, ...yama } : k)))
    setDegisti(true)
    setSonuc(null)
  }
  const kalemSil = (idler: readonly string[]) => {
    setKalemler((onceki) => onceki.filter((k) => !idler.includes(k.id)))
    setDegisti(true)
    setSonuc(null)
  }

  const kaydet = async () => {
    // Bekleyen cari/yetkili yazması varken taslak açılmaz: yazma bitince seçim (cari, yetkili) değişebilir, yanlış müşteriyle kayıt olmasın.
    if (bekleyenKayit.current || yazimKilit.current || eylemler?.taslakAc === undefined) return
    const mevcut = acik
    // Açık taslakta sürüm yoksa ya da güncelleme eylemi verilmemişse yazılmaz (kör yazma yok).
    if (mevcut !== null && (mevcut.surum === null || eylemler.taslakGuncelle === undefined)) return
    setDenendi(true)
    setTarihBilgisi(null)
    // Kayıttan sonra cari ve sorumlu değişmez (güncelleme girdisine GİTMEZ): sessiz fark olmasın diye açıkça reddedilir.
    if (mevcut !== null && (mevcut.cariId !== baslik.cariId || mevcut.sorumluId !== baslik.sorumluId)) {
      setSonuc({ ok: false, ileti: M('yen.hata-kayitli-degismez') })
      return
    }
    const istekBaslik = baslik
    const istekKalemler = kalemler
    const girdi = mevcut === null || mevcut.surum === null ? taslakIstegi(istekBaslik, istekKalemler, bugun) : taslakGuncelleGirdisi(mevcut.id, mevcut.surum, istekBaslik, istekKalemler, bugun)
    if (girdi === null || hataVar(hatalar)) {
      setSonuc({ ok: false, ileti: M('yen.hata-sayi') })
      return
    }
    // Gönderilen hâl hâlâ ekrandaki hâlse "değişti" söner; yanıt beklenirken düzenleme yapıldıysa açık kalır.
    const gonderilenTemiz = (): boolean => baslikRef.current === istekBaslik && kalemlerRef.current === istekKalemler
    bekleyenKayit.current = true
    setBekliyor(true)
    try {
      if (mevcut === null || eylemler.taslakGuncelle === undefined) {
        const s = await eylemler.taslakAc(girdi)
        if (!s.ok) {
          setSonuc({ ok: false, ileti: s.kod === 'yetkisiz' ? M('yen.hata-yetkisiz') : s.kod === 'dogrulama' ? M('yen.hata-dogrulama') : s.kod === 'ag' ? M('yen.hata-ag') : M('yen.hata-kayit') })
          return
        }
        // Sürümün TEK ayrı okuması: kullanıcının az önce yazdığı içerik. Sonraki her sürüm yalnız güncelleme yanıtından gelir. Okunamazsa kayıt vardır ama ikinci Kaydet kapalı kalır.
        let surum: string | null = null
        try {
          const o = await eylemler.taslakSurumu?.(s.id)
          if (o?.ok === true) surum = o.surum
        } catch {
          surum = null
        }
        setAcik({ id: s.id, surum, cariId: istekBaslik.cariId, sorumluId: istekBaslik.sorumluId })
        // Adres kaydedilen teklifin kimliğine geçer (prototip `teklif-mantik.js` 232/238: `?id=` replaceState); sayfa yenilenirse ya da adres paylaşılırsa aynı taslak açılır.
        try {
          const adres = new URL(window.location.href)
          adres.searchParams.set('id', s.id)
          window.history.replaceState(window.history.state, '', `${adres.pathname}${adres.search}${adres.hash}`)
        } catch {
          // Adres yazılamazsa kayıt yine geçerlidir; yalnız yenileyince taslak geri açılmaz.
        }
        setSonuc({ ok: true, kip: 'kaydedildi' })
        setDenendi(false)
        if (gonderilenTemiz()) setDegisti(false)
        return
      }
      const s = await eylemler.taslakGuncelle(girdi)
      if (s.ok) {
        agKoptu.current = false
        setAcik((o) => (o === null ? o : { ...o, surum: s.surum }))
        setSonuc({ ok: true, kip: 'guncellendi' })
        setDenendi(false)
        if (gonderilenTemiz()) setDegisti(false)
      } else {
        setSonuc({ ok: false, ileti: guncelleHatasi(s.kod, M, agKoptu.current) })
        agKoptu.current = s.kod === 'ag'
      }
    } catch {
      setSonuc({ ok: false, ileti: M(mevcut === null ? 'yen.hata-ag' : 'yen.guncelle-hata-ag') })
      if (mevcut !== null) agKoptu.current = true
    } finally {
      bekleyenKayit.current = false
      setBekliyor(false)
    }
  }

  // Prototip: satır varsa sekme adı sayı taşır ("Kalemler (2)").
  const kalemSekmeAdi = kalemler.length === 0 ? M('tk.kalemler') : `${M('tk.kalemler')} (${kalemler.length})`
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
  // Yetkili seçimi henüz gelmemişken güncelleme boş yetkili gönderirdi (veritabanı birincil yetkiliyi çözer, ekranla ayrışır): liste gelene kadar kapalı.
  const guncellenemez = acik !== null && (acik.surum === null || eylemler?.taslakGuncelle === undefined || (baslik.yetkiliId === '' && yetkililer.durum !== 'tamam'))
  const kaydetKapali = eylemler?.taslakAc === undefined || bekliyor || yazimBekliyor || !degisti || guncellenemez
  // Belge başlığı (yalnız içerik; yerleşim aynı): kayıtsız "Yeni teklif", kayıtlı "Taslak · <kısa cari adı>" (cari okunamadıysa "Taslak teklif").
  const acikCari = acik === null ? null : (cariler.find((c) => c.id === acik.cariId) ?? null)
  const belgeBasligi = acik === null ? M('tk.yeni') : acikCari === null ? M('yen.baslik-taslak-adsiz') : doldur(M('yen.baslik-taslak'), { cari: kisaAd(acikCari.unvan) })
  const kayitDurumu = acik === null ? undefined : degisti ? M('yen.durum-degisti') : M('yen.durum-kaydedildi')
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
      musteriAdi={cari === null ? null : cari.unvan}
      kalemler={kalemler}
      hatalar={hatalar.kalemler}
      kalemSayisiHatasi={kalemHatasi}
      denendi={denendi}
      urunAra={eylemler?.urunAra}
      onEkle={urunEkle}
      onDegis={kalemDegis}
      onSil={kalemSil}
      bolum={{ acik: bolumAcik || yeniBolum !== '', deger: yeniBolum, onDeger: setYeniBolum }}
    />
  )

  const sonucYazisi =
    sonuc === null ? null : (
      <span role={sonuc.ok ? 'status' : 'alert'} data-yeni-sonuc="" style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: sonuc.ok ? 'hsl(var(--text-strong))' : 'hsl(var(--status-danger))' }}>
        {sonuc.ok ? M(sonuc.kip === 'guncellendi' ? 'yen.guncellendi' : 'yen.kaydedildi') : sonuc.ileti}
        {sonuc.ok ? (
          <>
            {' '}
            <a href={listeAdresi}>{M('yen.listeye-don')}</a>
          </>
        ) : null}
      </span>
    )
  // Sürüm okunamadıysa kayıt vardır ama ikinci Kaydet kapalıdır; bu ileti düzenlemeyle kaybolmaz (kapalılık da kalkmaz).
  const surumHatasi =
    acik !== null && acik.surum === null ? (
      <span role="alert" data-yeni-surum-hatasi="" style={{ display: 'block', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--status-danger))' }}>
        {M('yen.surum-okunamadi')}
      </span>
    ) : null
  const tarihYazisi =
    tarihBilgisi === null ? null : (
      <span role="status" data-yeni-tarih-bilgisi="" style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>
        {tarihBilgisi}
      </span>
    )
  const sonucSatiri =
    sonucYazisi === null && surumHatasi === null && tarihYazisi === null ? null : (
      <>
        {sonucYazisi}
        {surumHatasi}
        {tarihYazisi}
      </>
    )

  // Teslim · Koşullar · Diğer · Not: bu dilimde yalnız belge teslim tarihi (Genel alanlar) ve kalem teslim/bölüm alanları yazılır; bu sekmelerin alanları henüz yok.
  // Kayıttan sonra "teklif açıldıktan sonra doldurulur" demek yanıltıcı olurdu (teklif zaten açık): açık taslakta durum olduğu gibi söylenir.
  const altDigerSekme = (
    <section id="adim-kosullar" data-adim="kosullar" data-m="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <p role="status" data-yeni-sekme-kapali="" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
        {M(acik === null ? 'yen.sekme-kapali' : 'yen.sekme-kapali-acik')}
      </p>
    </section>
  )
  const tarihGecerli = tarihPaneli !== null && teslimTarihiCoz(tarihPaneli.tarih) !== '' && teslimTarihiCoz(tarihPaneli.tarih) !== 'gecersiz'
  const tarihPaneliJsx = (
    <Panel
      acik={tarihPaneli !== null}
      mobil={dar}
      baslik={M('tk.tarihS')}
      metin={metin}
      onKapat={() => setTarihPaneli(null)}
      eylemler={{ ana: { ad: M('tk.ind-uygula'), disabled: !tarihGecerli, onClick: tarihUygula }, ikincil: { ad: M('t.vazgec'), onClick: () => setTarihPaneli(null) } }}
    >
      {tarihPaneli === null ? null : (
        <div data-yeni-tarih-paneli="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}>
          <TextField etiket={M('tk.ts-tarih')} deger={tarihPaneli.tarih} onDeger={(v) => setTarihPaneli((o) => (o === null ? o : { ...o, tarih: v }))} yerTutucu="GG.AA.YYYY" hata={tarihPaneli.tarih.trim() !== '' && teslimTarihiCoz(tarihPaneli.tarih) === 'gecersiz' ? M('yen.teslim-hata') : false} />
          <Segmented
            tur="kip"
            etiket={M('tk.ind-kapsam')}
            secili={tarihPaneli.kapsam}
            secenekler={[
              { id: 'bos', ad: M('tk.ts-bos') },
              { id: 'hepsi', ad: M('tk.ts-hepsi') },
            ]}
            onSec={(id) => setTarihPaneli((o) => (o === null ? o : { ...o, kapsam: id === 'hepsi' ? 'hepsi' : 'bos' }))}
          />
        </div>
      )}
    </Panel>
  )

  // Telefon "⋯" menüsü (prototip öğeleri ve grupları; yalnız BAĞLI olan etkindir: "Tekliflere dön"; kalanı pasif, kayıttan önce ya da bu ekranda işlevi yok).
  const pasif = (ad: string, grup: string) => ({ ad: M(ad), grup, disabled: true })
  const telefonMenusu: RowMenuAction[] = [
    pasif('tk.kaydet-yazdir', M('ak.t-belge')),
    { ad: M('yen.listeye-don'), grup: M('ak.t-belge'), onClick: () => window.location.assign(listeAdresi) },
    pasif('tk.serbest-ekle', M('tk.kalemler')),
    pasif('yns.masraf-ekle', M('tk.kalemler')),
    { ad: M('tk.bolum-ekle'), grup: M('tk.kalemler'), onClick: bolumAc },
    { ad: M(baslik.resimleriGizle === true ? 'tk.gorsel-goster' : 'tk.gorsel-gizle'), grup: M('tk.kalemler'), onClick: resimleriGizleDegis },
    pasif('tk.metraj', M('tk.kalemler')),
    pasif('tk.kapsam', M('tk.kalemler')),
    pasif('tk.indirim', M('tk.kalemler')),
    { ad: M('tk.tarihS'), grup: M('tk.kalemler'), disabled: kalemler.length === 0, onClick: tarihPaneliAc },
    pasif('tk.fy-hepsi', M('tk.kalemler')),
    pasif('bl.e-siparise', M('kk.g-olustur')),
    pasif('tk.onizle', M('kk.g-olustur')),
  ]

  if (dar) {
    const musteriAd = cari === null ? M('tk.ad-musteri-yok') : cari.unvan
    const yetkili = yetkililer.durum === 'tamam' ? yetkililer.veri.find((y) => y.id === baslik.yetkiliId) : undefined
    const musteriAlt = [yetkili?.ad ?? '', tarihGoster(bugun), para].filter((x) => x !== '').join(' · ')
    // "⋮" (kapak) ve "⋯" (alt çubuk) aynı "Diğer işlemler" menüsünü açar; menü basılan düğmeye göre konumlanır.
    const menuAc = (e: { readonly currentTarget: HTMLElement }) => {
      const r = e.currentTarget.getBoundingClientRect()
      setMenuKonum(menuKonum === null ? { x: Math.max(8, r.left - 120), y: r.bottom + 4 } : null)
    }
    const telefonSekmeleri: readonly { readonly id: TelefonSekme; readonly ad: string }[] = [
      { id: 'kalemler', ad: M('tk.kalemler') },
      { id: 'teslimat', ad: M('ds.teklif-adim-teslimat') },
      { id: 'odeme', ad: M('ta.kt-odeme') },
      { id: 'kosullar', ad: M('tk.kosullar') },
      { id: 'akis', ad: M('ak.baslik') },
    ]
    return (
      // Telefon düzeni prototipin 375 şablonundan öğe öğe kurulur (`PanelTeklif.dc.html?tur=teklif&m`): kapak (‹ başlık ⋮), özet + aşama oku, TEK kart (sekmeler, müşteri kartı, kalemler, "Tüm alanlar"),
      // kartın altında akışta Bilgi akordeonları, alt çubuk. Ölçüler `styles/tokens/belge.css` sınıflarından (`vh-tel-*`) ve prototip değerlerindendir.
      <main id="icerik" data-gf-kabuk="" data-yeni-teklif="" data-yeni-telefon="" style={{ outline: 'none', minWidth: 0, boxSizing: 'border-box', width: '100%', padding: '0 var(--bosluk-16) var(--bosluk-40)' }}>
        <div style={{ paddingTop: 'var(--kapak-ust)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)' }}>
          <div>
            <div data-yeni-ust="" className="vh-tel-ust" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', height: 'var(--hedef-dokunma, 44px)', minHeight: 0, marginTop: 'calc(var(--bosluk-10) * -1)' }}>
              <a href={listeAdresi} aria-label={M('pn.geri')} className="vh-tel-geri" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'inherit', textDecoration: 'none' }}>
                ‹
              </a>
              <h1 className="vh-tel-no" style={{ margin: 0, flex: '0 1 auto' }}>
                {belgeBasligi}
              </h1>
              <button type="button" data-yeni-diger="" className="vh-tel-geri vh-tel-uc" aria-haspopup="menu" aria-expanded={menuKonum !== null} aria-label={M('pn.diger-islemler')} onClick={menuAc} style={{ marginLeft: 'auto' }}>
                ⋮
              </button>
            </div>
          </div>
          <div data-yeni-asama-blok="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
            <p data-yeni-rozet="" style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.55, color: 'hsl(var(--text-body))' }}>
              {musteriAd}
            </p>
            <div data-yeni-asama="" style={{ display: 'flex', justifyContent: 'flex-end', padding: 'var(--bosluk-12) 0 0' }}>
              {asamaOku}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', alignItems: 'start', gap: 'var(--bosluk-20) var(--bosluk-24)' }}>
            <div className="vh-belge" data-gf="0" data-ms="kalemler" data-alt={telSekme === 'kalemler' ? 'kalemler' : ''} style={{ minWidth: 0, gap: 'calc(var(--bosluk-14) / 2)' /* prototip telefon kartı: bölümler arası 7 (belge.css:126; token 7 yok: 14/2); `[data-vh-panel-teklif]` kartta olsa panel.css:182 8'e zorlar */ }}>
              <nav role="tablist" aria-label={M('tk.alt-sekme')} style={{ display: 'flex', gap: 'var(--bosluk-4)', padding: 'var(--bosluk-4) 0 var(--bosluk-8)', overflowX: 'auto' }}>
                {telefonSekmeleri.map((s) => (
                  <button key={s.id} type="button" role="tab" aria-selected={telSekme === s.id} onClick={() => setTelSekme(s.id)} style={{ flex: 'none', minHeight: 'var(--hedef-dokunma, 44px)', padding: '0 var(--bosluk-10)', border: 0, borderRadius: 'var(--bosluk-6)', background: telSekme === s.id ? 'hsl(var(--p2-tint))' : 'transparent', color: telSekme === s.id ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))', fontFamily: 'inherit', fontSize: 'var(--size-body)', fontWeight: telSekme === s.id ? 700 : 500, cursor: 'pointer' }}>
                    {s.ad}
                  </button>
                ))}
              </nav>
              <button type="button" data-yeni-musteri-karti="" onClick={() => setMusteriAcik(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', boxSizing: 'border-box', width: '100%', marginBottom: 'var(--bosluk-12)', padding: 'var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-row))' /* prototip [data-ms-mus-kart]: --border-row (F21) */, borderRadius: 'calc(var(--bosluk-10) / 2)' /* prototip 5: token yok, 10/2 (F21) */, background: 'hsl(var(--surface-subtle))', color: 'hsl(var(--text-strong))', fontFamily: 'inherit', fontSize: 'var(--size-body)', textAlign: 'left', cursor: 'pointer' }}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', flex: 1, minWidth: 0 }}>
                  <small style={{ fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-muted))' }}>{M('tk.ad-musteri')}</small>
                  <b style={{ fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--text-muted))' }}>{musteriAd}</b>
                  <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-muted))' }}>{musteriAlt}</span>
                </span>
                <span style={{ flex: 'none', fontWeight: 700, color: 'hsl(var(--primary-navy))' }}>{M('tk.degistir')} ›</span>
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
                <div data-vh-panel-teklif="" style={{ display: 'contents' }}>
                  {kalemBolumu}
                </div>
              ) : telSekme === 'akis' ? (
                <p role="status" data-yeni-akis-bos="" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
                  {M('yen.akis-bos')}
                </p>
              ) : (
                altDigerSekme
              )}
              <div data-yeni-tum-alanlar="" style={{ display: 'flex', justifyContent: 'center', padding: 'var(--bosluk-8) 0 var(--bosluk-16)' }}>
                <button type="button" onClick={() => setMusteriAcik(true)} style={{ minHeight: 'var(--hedef-dokunma, 44px)', padding: '0 var(--bosluk-12)', border: 0, background: 'transparent', color: 'hsl(var(--primary-navy))', fontFamily: 'inherit', fontSize: 'var(--size-body)', fontWeight: 700, cursor: 'pointer' }}>
                  {M('tk.tum-alanlar')}
                </button>
              </div>
            </div>
            <YeniTeklifKutusu metin={metin} sekmeli={false} cari={cari} kalemSayisi={kalemler.length} maliyetYetkisi={kullanici.maliyetYetkisi} onCariGit={() => setMusteriAcik(true)} onKalemGit={() => setTelSekme('kalemler')} onCariKarti={cariAdresi === undefined ? undefined : () => window.location.assign(cariAdresi)} />
          </div>
        </div>
        {sonucSatiri}
        {/* Alt çubuğun altında kalmasın diye prototipin iki boşluk bloğu (düğme yüksekliği + 32 ve + 20). */}
        <div aria-hidden="true" style={{ flex: '0 0 auto', height: 'calc(var(--hedef-min) + var(--bosluk-32))' }} />
        <div aria-hidden="true" style={{ flex: '0 0 auto', height: 'calc(var(--hedef-min) + var(--bosluk-20))' }} />
        {/* Alt gezinmenin ÜSTÜNDE durur (ürün kartı alt çubuğuyla aynı ölçü: gezinme yüksekliği + 32 alt boşluk), düğmeler gezinmenin altında kalmaz. */}
        <div data-yeni-alt-cubuk="" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 48, boxSizing: 'border-box', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)', padding: 'var(--bosluk-6) var(--bosluk-16) calc(var(--alt-cubuk) + var(--bosluk-32) + env(safe-area-inset-bottom, 0px))', background: 'hsl(var(--surface-card))', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
          <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.2, whiteSpace: 'nowrap' }}>
            <small style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('tk.genel')}</small>
            <b data-yeni-genel="" style={{ fontSize: 'var(--size-body)', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>
              {paraBicimle(hesap.toplam.genel, para, yerel)}
            </b>
          </span>
          <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexWrap: 'nowrap', justifyContent: 'flex-end', alignItems: 'center', gap: 'var(--bosluk-8)', marginLeft: 'auto' }}>
            <button type="button" data-yeni-diger-menu="" aria-haspopup="menu" aria-expanded={menuKonum !== null} aria-label={M('pn.diger-islemler')} onClick={menuAc} style={{ display: 'inline-grid', placeItems: 'center', minWidth: 'var(--hedef-min)', minHeight: 'var(--hedef-min)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-dugme)', background: 'transparent', color: 'hsl(var(--text-strong))', fontFamily: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 500, cursor: 'pointer' }}>
              ⋯
            </button>
            {/* Prototip görünümü: Gönder dolgulu-pasif (gri), Kaydet çerçeveli. */}
            <Button tur="ana" disabled title={gonderIpucu}>
              {M('tk.ad-gonder')}
            </Button>
            <Button tur={kaydetKapali ? 'cerceveli' : 'ana'} disabled={kaydetKapali} onClick={() => void kaydet()}>
              {bekliyor ? M('yen.kaydediliyor') : M('yen.kaydet')}
            </Button>
          </span>
          <RowMenu acik={menuKonum !== null} konum={menuKonum} onKapat={() => setMenuKonum(null)} etiket={M('pn.diger-islemler')} simgeli eylemler={telefonMenusu} />
        </div>
        {tarihPaneliJsx}
      </main>
    )
  }

  return (
    // Prototip ölçümü (1366): sayfa yan boşluğu 10 (`--space-page`), komut kutusu 4/8 dolgulu, ana bloklar arası 12; ana alan kabuğun kalan yüksekliğini doldurur (alt şerit dipte).
    <main id="icerik" data-gf-kabuk="" data-yeni-teklif="" style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-12) var(--bosluk-10) 0' }}>
      <h1 style={{ position: 'absolute', width: 1, height: 1, margin: 0, padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }}>{belgeBasligi}</h1>
      <IstemciSonra>
        <div data-yeni-komut="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-4) var(--bosluk-8)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-page))' }}>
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
                  { id: 'kaydet-yazdir', ad: M('tk.kaydet-yazdir'), simge: simgeler['ui-indir-pdf'], one: true, disabled: true, ipucu: M('yen.once-kaydet') },
                  { id: 'onizle', ad: M('tk.onizle'), one: true, disabled: true, ipucu: M('yen.once-kaydet') },
                  // Prototip "Diğer işlemler" menüsünün Kalemler grubu (yalnız bağlı olanlar): bölüm başlığı, resimleri gizle/göster, toplu teslim tarihi.
                  { id: 'bolum', ad: M('tk.bolum-ekle'), onClick: bolumAc },
                  { id: 'gorsel-gizle', ad: M(baslik.resimleriGizle === true ? 'tk.gorsel-goster' : 'tk.gorsel-gizle'), onClick: resimleriGizleDegis },
                  { id: 'tarih-ver', ad: M('tk.tarihS'), disabled: kalemler.length === 0, onClick: tarihPaneliAc },
                  { id: 'liste', ad: M('yen.listeye-don'), onClick: () => window.location.assign(listeAdresi) },
                ],
              },
            ]}
            sag={
              // Prototip: komut satırı ile aşama oku arası 10 px (DS şeridi 4 verir: 6 px kendi sarmalayıcımızdan).
              <span style={{ display: 'inline-flex', paddingLeft: 'var(--bosluk-6)' }}>
                <Timeline kip="sik" baslik={M('tk.asama')} adimlar={adimlar} />
              </span>
            }
          />
        </div>
      </IstemciSonra>
      <div data-yeni-govde="" style={{ display: 'grid', flex: '1 1 auto', gridTemplateColumns: `minmax(0, 1fr) ${kutuDar ? 'var(--hedef-min)' : 'var(--panel-sag-sutun, 280px)'}`, gap: 'var(--bosluk-12)', alignItems: 'start' }}>
        <div data-vh-panel-teklif="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0 }}>
          <div data-gf="2" data-alt={altSekme} data-ms="" data-mus="" className="vh-belge" style={{ gap: 'var(--bosluk-16)' }}>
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
                  { id: 'kalemler', ad: kalemSekmeAdi },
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
          <div data-yeni-kutu-sutun="" style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignSelf: 'stretch', gap: 'var(--bosluk-8)', minWidth: 0 }}>
            {/* Prototip 1366 ölçümü: sağ sütunda daraltma düğmesi ÇİZİLMEZ. Yalnız dar pencerede (< 1280) kullanıcı rayı elle açtıysa geri daraltma yolu kalır. */}
            {darMasaustu && kutuElle === false ? (
              <button type="button" data-yeni-kutu-daralt="" onClick={() => setKutuElle(true)} aria-label={M('pn.kutu-daralt')} title={M('pn.kutu-daralt')} aria-expanded style={{ position: 'absolute', top: 0, left: 'calc(var(--hedef-min) / -2)', zIndex: 1, width: 'var(--hedef-min)', height: 'var(--kontrol-36)', padding: 0, border: 0, background: 'transparent', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-body)', cursor: 'pointer' }}>
                <span aria-hidden="true" style={{ display: 'inline-grid', placeItems: 'center', width: 'var(--bosluk-22)', height: 'var(--bosluk-22)', borderRadius: '50%', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-page))', lineHeight: 1 }}>
                  ›
                </span>
              </button>
            ) : null}
            <YeniTeklifKutusu
              metin={metin}
              cari={cari}
              kalemSayisi={kalemler.length}
              maliyetYetkisi={kullanici.maliyetYetkisi}
              {...(kayitDurumu === undefined ? {} : { durumYazisi: kayitDurumu })}
              onCariGit={() => kaydir('adim-musteri')}
              onKalemGit={() => kaydir('adim-kalemler')}
              onCariKarti={cariAdresi === undefined ? undefined : () => window.location.assign(cariAdresi)}
            />
          </div>
        )}
      </div>
      <YeniTeklifAltSerit metin={metin} kdv={hesap.toplam.kdv} genel={hesap.toplam.genel} para={para} yerel={yerel} />
      {tarihPaneliJsx}
    </main>
  )
}
