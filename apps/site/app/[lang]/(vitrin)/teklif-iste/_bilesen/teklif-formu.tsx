'use client'

import { Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import type { SummaryCardOzet } from '@/components/ds/form/SummaryCard'
import { Card } from '@/components/ds/surface/Card'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'
import type { TeklifFormuAnahtari } from '@/lib/teklif/form/anahtarlar'
import { ProjedenSilBaglam } from '@/lib/teklif/form/proje-sil-baglami'
import { BOS_FORM, eksikAlanlar, type EksikAlanKimligi, type FormDegerleri, type FormYolu } from '@/lib/teklif/form/form-durumu'
import { mekanIziOku } from '@/lib/katalog/sayfa/mekan-izi'
import { mekanBaslangici } from '@/lib/teklif/form/mekan-baslangici'
import { taslakOku, taslakSil, taslakYaz } from '@/lib/teklif/form/taslak-deposu'
import { SEKTORLER } from '@/lib/teklif/form/veri'
import { adetSiniriAsildi } from '@/lib/teklif/liste-deposu'
import { formdanTalepGirdisi, kalemleriAyir, talepGonder, type TalepIstemcisi } from '@/lib/teklif/misafir-talep'
import type { QuotePanelUrun } from '@/components/kabuk/liste-saglayici'
import { supabaseTarayiciIstemcisi } from '@/lib/supabase/tarayici'
import { IhtiyacSorgusu, type IhtiyacSorgusuDegeri } from './ihtiyac-sorgusu'
import { IletisimBolumu } from './iletisim-bolumu'
import { ListeSorgusu } from './liste-sorgusu'
import { doldur, type BolumOrtak } from './ortak'
import { ProjeBolumu } from './proje-bolumu'
import { TalepAlindi } from './talep-alindi'
import { UrunBolumu } from './urun-bolumu'
import { YanSutun, ozetKur } from './yan-sutun'

export interface TeklifFormuAdresleri {
  /** Ürünler kökü ("Göz at"); yoksa düğme çizilmez. */
  urunler: string | null
  /** Seçici/hesaplayıcı sayfası; yoksa "Seçiciyi aç" çizilmez. */
  secici: string | null
  /** KVKK aydınlatma metni; yoksa onay metni bağlantısız yazılır. */
  kvkk: string | null
  /** "Talebiniz alındı" ekranındaki "Ana sayfaya dön"; yoksa düğme çizilmez. Sayfa `rotaAdresi` / dil kökünden verir. */
  anasayfa?: string | null
  /** "Talebiniz alındı" ekranındaki hesap önerisinin adresi; yoksa öneri çizilmez. */
  hesapOlustur?: string | null
}

export interface TeklifFormuGirdisi {
  dil: 'TR' | 'EN'
  /** Sunucuda çözülmüş düz sözlük metni (`TEKLIF_FORMU_ANAHTARLARI`); istemci paketine sözlük sızmaz. */
  metin: Record<string, string>
  adresler: TeklifFormuAdresleri
  yolSimgeleri: { a: string | null; b: string | null }
  /** Sektör kodu → simge adresi (simge seti yoksa boş). */
  sektorSimgeleri?: Readonly<Record<string, string | null>>
  /**
   * Gönderim yolu açık mı (`TALEP_GONDERIMI_ACIK`). KAPALI iken form çizilir, doğrulanır ve taslağı saklanır; geçerli bir gönder
   * basışında hata metni gösterilir, HİÇ ağ çağrısı yapılmaz ve talep gitmiş gibi gösterilmez. Yalnız boolean `true` açar.
   * AÇIK iken gönderim `satis-talep-guest` ucuna gider (`lib/teklif/misafir-talep.ts`); kapı orada da ayrıca denetlenir.
   */
  gonderimAcik: boolean
  /**
   * Gönderim SONUCUNDAKİ gerçek talep numarası: doluysa formun yerine "Talebiniz alındı" ekranı çizilir (STS-54, TT-1).
   * Gönderim kapalıyken (`gonderimAcik=false`) hiç verilmez, form çizilir. Numara burada üretilmez; gönderim başarısında uçtan
   * dönen referans (kimliğin son 8 hanesi) bu durumu doldurur.
   */
  ilkTalepNo?: string | null
  /** Yalnız testte verilir: gönderimin kullanacağı istemci (sunucu bileşeninden işlev geçemez). Verilmezse tarayıcı istemcisi kurulur. */
  istemciUret?: () => TalepIstemcisi
  /** Oturum KAPALI mı: hesap önerisi yalnız oturumsuzken çizilir. Bilinmiyorsa verilmez (öneri çizilmez). */
  oturumsuz?: boolean
  /** Satış kipi (prototip `P.kip`): yalnız `satis` iken "Sipariş sıklığı" seçimi çizilir. Verilmezse teklif kipidir (DOM değişmez). */
  kip?: 'teklif' | 'satis'
}

const BOS_EKSIK: ReadonlySet<EksikAlanKimligi> = new Set()
const SEKTOR_KIMLIKLERI: readonly string[] = SEKTORLER.map((s) => s.id)

function sayfayaGit(adres: string): void {
  window.location.assign(adres)
}

/** Teklif iste sayfasının formu (STS-45; şartname TK-1..40). Tek sayfa: 01 Ürünler/İhtiyaç, 02 Proje, 03 İletişim, yan sütunda özet ve Gönder. */
export function TeklifFormu({ dil, metin, adresler, yolSimgeleri, sektorSimgeleri = {}, gonderimAcik, ilkTalepNo = null, istemciUret, oturumsuz = false, kip = 'teklif' }: TeklifFormuGirdisi) {
  const mobil = useContext(OlcuBaglam)
  const liste = useContext(KabukListeBaglam)
  const projedenSil = useContext(ProjedenSilBaglam)
  const urunler = useMemo(() => liste?.urunler ?? [], [liste])

  const [f, setF] = useState<FormDegerleri>(BOS_FORM)
  const [hazir, setHazir] = useState(false)
  const [kvkk, setKvkk] = useState(false)
  // Ticari ileti izni: yalnız bellekte (taslağa YAZILMAZ); onay beyanı her gönderimde yeniden verilir.
  const [izin, setIzin] = useState(false)
  // "Bu talebi az önce aldık" bilgisi (409): hata değil, "alındı" da değil; taslak ve liste yerinde kalır.
  const [bilgi, setBilgi] = useState<string | null>(null)
  // Gönderim BAŞLARKEN alınan e-posta kopyası: uçuş sırasında alan değişse de "alındı" ekranı gönderilen adresi yazar.
  const [epostaKopya, setEpostaKopya] = useState<string | undefined>(undefined)
  const [hataAcik, setHataAcik] = useState(false)
  const [dosyalar, setDosyalar] = useState<string[]>([])
  const [taslakGeri, setTaslakGeri] = useState(false)
  const [silSor, setSilSor] = useState(false)
  const [gonderimHatasi, setGonderimHatasi] = useState<string | null>(null)
  const [gonderiliyor, setGonderiliyor] = useState(false)
  // Alan sınırı hatasında açılması gereken katlı bölüm (kalem notları ya da proje ek bilgileri).
  const [acilacak, setAcilacak] = useState<'kalem-not' | 'proje-ek' | null>(null)
  // Bal tuzağı alanı: gerçek kullanıcı görmez ve doldurmaz; boş gider.
  const [bal, setBal] = useState('')
  // Art arda tıklamada ikinci istek uçuştayken kurulmasın: durum güncellemesi eşzamansız olduğundan kilit bir ref'tir.
  const kilit = useRef(false)
  const [sorgu, setSorgu] = useState<IhtiyacSorgusuDegeri | null>(null)
  // Gönderim sonucu: başarıda uçtan dönen numara (`referans`), aynı talebin yeniden gönderiminde (409) numarasız "alındı".
  // Gönderim kapalıyken hiç dolmaz. `ozetKopya`: liste temizlenince özet kaybolmasın diye başarı anındaki hâl saklanır.
  const [sonuc, setSonuc] = useState<{ referans: string | null } | null>(ilkTalepNo !== null ? { referans: ilkTalepNo } : null)
  const [ozetKopya, setOzetKopya] = useState<SummaryCardOzet | null | undefined>(undefined)
  const talepNo = sonuc?.referans ?? null
  // TT-30/37: alındı ekranına geçince odak sayfanın tek h1'ine gider (ekran okuyucu "Talebiniz alındı"yı okur); ek olarak görünmez canlı bölge duyurur.
  // Prototipte yok, şartnamede B kararı. İlk çizimde (ilkTalepNo ile doğrudan açılış) de aynı davranış geçerlidir.
  const alindiKap = useRef<HTMLDivElement | null>(null)
  const alindiGorundu = sonuc !== null
  useEffect(() => {
    if (!alindiGorundu) return
    const baslik = alindiKap.current?.querySelector<HTMLElement>('h1')
    if (baslik === null || baslik === undefined) return
    baslik.setAttribute('tabindex', '-1')
    baslik.focus({ preventScroll: true })
  }, [alindiGorundu])
  const sorguOku = useCallback((d: IhtiyacSorgusuDegeri) => setSorgu(d), [])

  // Taslak yalnız istemcide, ilk çizimden sonra okunur (hidrasyon uyuşmazlığı olmasın); sonra her değişiklikte yazılır.
  useEffect(() => {
    // Okuma ve durum yazımı mikro görevde: efekt gövdesinde eşzamanlı setState zincirleme çizim açar (react-hooks/set-state-in-effect).
    let iptal = false
    void Promise.resolve().then(() => {
      if (iptal) return
      const kayit = taslakOku(Date.now())
      // URN-351 (prototip TeklifFormu.dc.html 78): başlangıç durumu `vh-mekan` izinden; taslakta sektör varsa onun seçimi kalır. İz yalnız bu ilk okumada
      // uygulanır (sonra kullanıcının seçimi kalır) ve ilk çizimden SONRA okunur (sessionStorage sunucuda yok: hidrasyon uyuşmazlığı olmasın).
      const baslangic = mekanBaslangici(kayit ?? BOS_FORM, mekanIziOku(), SEKTOR_KIMLIKLERI)
      if (kayit !== null || baslangic !== BOS_FORM) setF(baslangic)
      if (kayit !== null) setTaslakGeri(true)
      setHazir(true)
    })
    return () => {
      iptal = true
    }
  }, [])
  useEffect(() => {
    if (hazir) taslakYaz(f, Date.now())
  }, [f, hazir])
  // Talep alındıysa taslak silinir (prototip: gönderimde taslak gider). Yukarıdaki yazımdan SONRA bildirilmelidir (aynı turda ikisi de koşar,
  // son söz silmedir) ve okuma bittikten sonra çalışır; yoksa e-posta bilgi satırı boş kalır.
  useEffect(() => {
    if (hazir && sonuc !== null) taslakSil()
  }, [hazir, sonuc])
  // TK-13: adresten gelen ihtiyaç (`?ihtD=&ihtP=`) taslaktan SONRA uygulanır (açık adres sorgusu eski taslağı ezer): teknik ihtiyaç yolu
  // seçili, debi ve basınç dolu. Durum yazımı mikro görevde (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (!hazir || sorgu === null) return
    let iptal = false
    void Promise.resolve().then(() => {
      if (iptal) return
      setF((onceki) => ({ ...onceki, yol: 'b', teknik: 'evet', debi: String(sorgu.debi), basinc: sorgu.basinc === null ? '' : String(sorgu.basinc) }))
    })
    return () => {
      iptal = true
    }
  }, [hazir, sorgu])

  const m = useCallback((anahtar: TeklifFormuAnahtari): string => metin[anahtar] ?? '', [metin])
  const ayarla = useCallback(<K extends keyof FormDegerleri>(anahtar: K, deger: FormDegerleri[K]) => setF((onceki) => ({ ...onceki, [anahtar]: deger })), [])

  const yol: FormYolu | null = urunler.length > 0 ? 'a' : f.yol
  const eksikler = useMemo(() => eksikAlanlar({ form: f, listeAdedi: urunler.length, kvkk }), [f, urunler.length, kvkk])
  const hataKumesi = useMemo(() => (hataAcik ? new Set(eksikler.map((e) => e.id)) : null), [hataAcik, eksikler])

  const o: BolumOrtak = { f, ayarla, m, hata: hataKumesi ?? (hataAcik ? BOS_EKSIK : null), dil, mobil }

  // Uç sınırları görünür kılınır (sessiz kırpma ve düşürme yok): 999 üstü adet, SKU biçimi uca uymayan kalem, uca gitmeyen dosya.
  const { uygun: gonderilecek, atilan: atilanSkular } = useMemo(() => kalemleriAyir(urunler), [urunler])
  const adetAsildi = useMemo(() => adetSiniriAsildi(urunler), [urunler])
  const skuNotu = atilanSkular.length > 0 ? doldur(metin['teklifIste.uyari-sku'] ?? '', { sku: atilanSkular.join(', ') }) : ''
  const notlar: string[] = [
    ...(adetAsildi ? [metin['teklifIste.hata-adet-fazla'] ?? ''] : []),
    ...(skuNotu !== '' ? [skuNotu] : []),
    ...(dosyalar.length > 0 ? [metin['teklifIste.dosya-yok'] ?? ''] : []),
  ]

  const ilkEksigeKaydir = (kimlik: EksikAlanKimligi) => {
    const kap = document.querySelector<HTMLElement>(`[data-form-alan="${kimlik}"]`)
    if (kap === null) return
    // STS-85: alan üstten hizalanır (prototip: ilk eksik alan başlığın altında durur, ortalanmaz); yapışkan başlığın altında kalmasın diye
    // kaydırma payı teklif-iste.css'te (`scroll-margin-top: var(--capa-pay)`).
    kap.scrollIntoView({ behavior: 'smooth', block: 'start' })
    kap.querySelector<HTMLElement>('input,select,textarea,button')?.focus({ preventScroll: true })
  }

  // Talep alındı ekranının özeti: A yolunda talepteki ürünler (başlık "Talebinizdeki ürünler"), B yolunda dolu ihtiyaç satırları; satır yoksa kart çizilmez.
  const alindiOzeti = (kalemler: readonly QuotePanelUrun[] = urunler): SummaryCardOzet | null => {
    const taslakOzet = ozetKur(o, yol, kalemler)
    return (taslakOzet.satirlar ?? []).length === 0 ? null : { baslik: yol === 'b' ? taslakOzet.baslik : m('ds.teklif-alindi-urunler'), satirlar: taslakOzet.satirlar, toplam: taslakOzet.toplam }
  }

  const gonder = async () => {
    if (kilit.current) return
    setHataAcik(true)
    setGonderimHatasi(null)
    setAcilacak(null)
    const ilk = eksikler[0]
    if (ilk !== undefined) {
      ilkEksigeKaydir(ilk.id)
      return
    }
    // KAPI (form ayağı): yalnız boolean `true` ağa çıkar; istemci kurulmaz, uç çağrılmaz. `talepGonder` kapıyı ayrıca denetler.
    if (gonderimAcik !== true || yol === null) {
      setGonderimHatasi(metin['teklifIste.hata-kapali'] ?? '')
      return
    }
    // Uç sınırları (sessiz kırpma ve düşürme yok): adedi 999'u aşan kalem varken talep gitmez; SKU biçimi uca uymayan kalem gönderilmez ve
    // yan sütundaki not bunu söyler. Hepsi uymuyorsa gönderilecek bir şey kalmaz.
    if (adetAsildi) {
      setGonderimHatasi(metin['teklifIste.hata-adet-fazla'] ?? '')
      return
    }
    if (yol === 'a' && urunler.length > 0 && gonderilecek.length === 0) {
      setGonderimHatasi(skuNotu)
      return
    }
    // Anlık kopyalar: uçuş sırasında alan değişse ya da listeye ürün eklense de gönderilenle gösterilen aynı kalır.
    const gonderilenSkular = gonderilecek.map((u) => u.sku)
    const gonderilenProje = liste?.aktifProje ?? ''
    const gonderilenIzin = izin
    const gonderilenEposta = f.eposta.trim()
    const gonderilenOzet = alindiOzeti(gonderilecek)
    kilit.current = true
    setGonderiliyor(true)
    setBilgi(null)
    try {
      const girdi = formdanTalepGirdisi({ form: f, yol, kalemler: gonderilecek.map((u) => ({ sku: u.sku, adet: u.adet })), kvkkOnay: kvkk, pazarlamaIzni: gonderilenIzin, dil: dil === 'EN' ? 'en' : 'tr', satis: kip === 'satis', website: bal })
      const cevap = await talepGonder((istemciUret ?? supabaseTarayiciIstemcisi)(), gonderimAcik, girdi)
      if (cevap.tur === 'zaten-alindi') {
        // "Alındı" DEĞİL: ilk isteğin yazımı bitmemiş olabilir. Taslak ve liste silinmez; kullanıcı bilgilendirilir.
        setBilgi(metin['teklifIste.hata-tekrar'] ?? '')
        return
      }
      if (cevap.tur === 'tamam') {
        setOzetKopya(gonderilenOzet)
        setEpostaKopya(gonderilenEposta)
        taslakSil()
        // Gönderilen ürünler listeden tek tek düşer (şartname TK-36); uçuş sırasında eklenenler ve gönderilmeyenler kalır. Özet yukarıda saklandı.
        // Silme GÖNDERİM BAŞINDAKİ projeye uygulanır: uçuş sırasında proje değişmiş olabilir.
        if (yol === 'a') {
          for (const sku of gonderilenSkular) {
            if (projedenSil) projedenSil(sku, gonderilenProje)
            else liste?.onSil(sku)
          }
        }
        setSonuc({ referans: cevap.referans })
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      // Alan sınırı hatası: hatalı alanın durduğu katlı bölüm açılır (kullanıcı neyi kısaltacağını görür); ürün kodu metne yazılır.
      if (cevap.sozlukAnahtari === 'teklifIste.hata-not-uzun') setAcilacak('kalem-not')
      else if (cevap.sozlukAnahtari === 'teklifIste.hata-proje-adi-uzun' || cevap.sozlukAnahtari === 'teklifIste.hata-proje-notu-uzun') setAcilacak('proje-ek')
      const hamMetin = metin[cevap.sozlukAnahtari] ?? metin['teklifIste.hata-genel'] ?? ''
      const ayrinti = cevap.tur === 'hata' ? cevap.ayrinti : undefined
      setGonderimHatasi(ayrinti === undefined ? hamMetin : doldur(hamMetin, { sku: ayrinti.sku }))
    } catch {
      // İstemci kurulamadı (ortam eksik) ya da beklenmeyen hata: ayrıntı (kişisel veri taşıyabilir) okunmaz ve yazılmaz.
      setGonderimHatasi(metin['teklifIste.hata-genel'] ?? '')
    } finally {
      kilit.current = false
      setGonderiliyor(false)
    }
  }

  const bastanBasla = () => {
    taslakSil()
    setF(BOS_FORM)
    setKvkk(false)
    setIzin(false)
    setBal('')
    setDosyalar([])
    setHataAcik(false)
    setGonderimHatasi(null)
    setAcilacak(null)
    setBilgi(null)
    setTaslakGeri(false)
    setSilSor(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const taslakVar = hazir && JSON.stringify(f) !== JSON.stringify(BOS_FORM)

  if (sonuc !== null) {
    const ozet = ozetKopya !== undefined ? ozetKopya : alindiOzeti()
    return (
      <div ref={alindiKap} data-vh-teklif="" data-vh-talep-alindi="" data-mob={mobil ? '1' : '0'} lang={dil.toLowerCase()} style={{ boxSizing: 'border-box', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}>
        <div role="status" aria-live="polite" className="sr-only">
          {m('tx.e_alindi')}
        </div>
        <section data-screen-label="Talebiniz alındı" style={{ padding: 'var(--bosluk-12) 0 var(--bosluk-24)' }}>
          <TalepAlindi
            dil={dil}
            mobil={mobil}
            metin={metin}
            talepNo={talepNo}
            eposta={epostaKopya ?? f.eposta}
            ozet={ozet}
            adresler={{ urunler: adresler.urunler, anasayfa: adresler.anasayfa ?? null, hesapOlustur: adresler.hesapOlustur ?? null }}
            oturumsuz={oturumsuz}
            git={sayfayaGit}
          />
        </section>
      </div>
    )
  }

  return (
    <div data-vh-teklif="" data-mob={mobil ? '1' : '0'} lang={dil.toLowerCase()} style={{ boxSizing: 'border-box', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}>
      <Suspense fallback={null}>
        <IhtiyacSorgusu onOku={sorguOku} />
      </Suspense>
      <Suspense fallback={null}>
        <ListeSorgusu />
      </Suspense>
      <section data-screen-label="Teklif formu" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', minWidth: 0 }}>
        {/* Bal tuzağı (tel adı `website`, DOM adı farklı): ekranda ve odak sırasında yoktur, ekran okuyucudan gizlidir. DOM adı tarayıcı ve parola
            yöneticisi otomatik doldurmasının tanımayacağı bir addır (gerçek kullanıcının alanı doldurması beklenmez); 1Password ve LastPass yok sayar. */}
        <div aria-hidden="true" data-tf-bal="" style={{ position: 'absolute', width: 1, height: 1, margin: -1, padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }}>
          <input type="text" name="vh-bal-q7" value={bal} onChange={(e) => setBal(e.target.value)} tabIndex={-1} autoComplete="off" data-1p-ignore="true" data-lpignore="true" />
        </div>
        <PageTitle mobil={mobil} baslik={m('tx.e_teklifTalebi')} alt={m('tx.e_formNot')} />
        <div data-tf-yerlesim="" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-24)', alignItems: 'flex-start' }}>
          <div style={{ flex: 'var(--teklif-ana)', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
            <Card dolgu="var(--space-block)">
              <UrunBolumu
                o={o}
                yol={yol}
                urunler={urunler}
                onAdet={(sku, adet) => liste?.onAdet(sku, adet)}
                onSil={(sku) => liste?.onSil(sku)}
                ekle={(u) => liste?.ekle(u)}
                yolSec={(y) => ayarla('yol', y)}
                adresler={{ urunler: adresler.urunler, secici: adresler.secici }}
                yolSimgeleri={yolSimgeleri}
                metin={metin}
                git={sayfayaGit}
                satis={kip === 'satis'}
                notAcZorla={acilacak === 'kalem-not'}
              />
            </Card>
            <Card dolgu="var(--space-block)">
              <ProjeBolumu o={o} yol={yol} dosyalar={dosyalar} dosyaSec={setDosyalar} metin={metin} simgeler={sektorSimgeleri} acZorla={acilacak === 'proje-ek'} />
            </Card>
            <Card dolgu="var(--space-block)">
              <IletisimBolumu o={o} metin={metin} />
            </Card>
          </div>
          <YanSutun
            o={o}
            yol={yol}
            urunler={urunler}
            kvkk={kvkk}
            kvkkDegis={setKvkk}
            izin={izin}
            izinDegis={setIzin}
            notlar={notlar}
            bilgi={bilgi}
            eksikler={hataAcik ? eksikler : []}
            kalan={eksikler.length}
            gonder={() => void gonder()}
            gonderiliyor={gonderiliyor}
            gonderiliyorMetni={metin['teklifIste.gonderiliyor'] ?? ''}
            gonderimHatasi={gonderimHatasi}
            kvkkAdresi={adresler.kvkk}
            taslakVar={taslakVar}
            taslakGeriYuklendi={taslakGeri}
            silSoruAcik={silSor}
            silSoruAc={setSilSor}
            bastanBasla={bastanBasla}
          />
        </div>
      </section>
    </div>
  )
}
