'use client'

import { Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import type { SummaryCardOzet } from '@/components/ds/form/SummaryCard'
import { Card } from '@/components/ds/surface/Card'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'
import type { TeklifFormuAnahtari } from '@/lib/teklif/form/anahtarlar'
import { BOS_FORM, eksikAlanlar, type EksikAlanKimligi, type FormDegerleri, type FormYolu } from '@/lib/teklif/form/form-durumu'
import { mekanIziOku } from '@/lib/katalog/sayfa/mekan-izi'
import { mekanBaslangici } from '@/lib/teklif/form/mekan-baslangici'
import { taslakOku, taslakSil, taslakYaz } from '@/lib/teklif/form/taslak-deposu'
import { SEKTORLER } from '@/lib/teklif/form/veri'
import { IhtiyacSorgusu, type IhtiyacSorgusuDegeri } from './ihtiyac-sorgusu'
import { IletisimBolumu } from './iletisim-bolumu'
import { ListeSorgusu } from './liste-sorgusu'
import type { BolumOrtak } from './ortak'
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
   * Gönderim yolu açık mı. KAPALI iken (sunucu ucu şartnamedeki alanları taşımadığı sürece, STS-45) form çizilir, doğrulanır ve
   * taslağı saklanır; geçerli bir gönder basışında hata metni gösterilir, talep GİTMEZ ve gitmiş gibi gösterilmez.
   */
  gonderimAcik: boolean
  /**
   * Gönderim SONUCUNDAKİ gerçek talep numarası: doluysa formun yerine "Talebiniz alındı" ekranı çizilir (STS-54, TT-1).
   * Gönderim kapalıyken (`gonderimAcik=false`) hiç verilmez, form çizilir. Numara burada üretilmez; gönderim bağlanınca
   * sunucudan dönen numara bu durumu doldurur.
   */
  ilkTalepNo?: string | null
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
export function TeklifFormu({ dil, metin, adresler, yolSimgeleri, sektorSimgeleri = {}, gonderimAcik, ilkTalepNo = null, oturumsuz = false, kip = 'teklif' }: TeklifFormuGirdisi) {
  const mobil = useContext(OlcuBaglam)
  const liste = useContext(KabukListeBaglam)
  const urunler = useMemo(() => liste?.urunler ?? [], [liste])

  const [f, setF] = useState<FormDegerleri>(BOS_FORM)
  const [hazir, setHazir] = useState(false)
  const [kvkk, setKvkk] = useState(false)
  const [izin, setIzin] = useState(false)
  const [hataAcik, setHataAcik] = useState(false)
  const [dosyalar, setDosyalar] = useState<string[]>([])
  const [taslakGeri, setTaslakGeri] = useState(false)
  const [silSor, setSilSor] = useState(false)
  const [gonderimHatasi, setGonderimHatasi] = useState<string | null>(null)
  const [sorgu, setSorgu] = useState<IhtiyacSorgusuDegeri | null>(null)
  // Gönderim sonucu: başarıda sunucunun döndüğü numara. Gönderim kapalıyken hiç dolmaz; bağlanınca yalnız bu durum yazılır.
  const [talepNo] = useState<string | null>(ilkTalepNo)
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
    if (hazir && talepNo !== null) taslakSil()
  }, [hazir, talepNo])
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

  const ilkEksigeKaydir = (kimlik: EksikAlanKimligi) => {
    const kap = document.querySelector<HTMLElement>(`[data-form-alan="${kimlik}"]`)
    if (kap === null) return
    kap.scrollIntoView({ behavior: 'smooth', block: 'center' })
    kap.querySelector<HTMLElement>('input,select,textarea,button')?.focus({ preventScroll: true })
  }

  const gonder = () => {
    setHataAcik(true)
    setGonderimHatasi(null)
    const ilk = eksikler[0]
    if (ilk !== undefined) {
      ilkEksigeKaydir(ilk.id)
      return
    }
    if (!gonderimAcik) setGonderimHatasi(metin['teklifIste.hata-kapali'] ?? '')
  }

  const bastanBasla = () => {
    taslakSil()
    setF(BOS_FORM)
    setKvkk(false)
    setIzin(false)
    setDosyalar([])
    setHataAcik(false)
    setGonderimHatasi(null)
    setTaslakGeri(false)
    setSilSor(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const taslakVar = hazir && JSON.stringify(f) !== JSON.stringify(BOS_FORM)

  if (talepNo !== null) {
    // Özet: A yolunda talepteki ürünler (başlık "Talebinizdeki ürünler"), B yolunda dolu ihtiyaç satırları; satır yoksa kart çizilmez.
    const taslakOzet = ozetKur(o, yol, urunler)
    const ozet: SummaryCardOzet | null =
      (taslakOzet.satirlar ?? []).length === 0
        ? null
        : { baslik: yol === 'b' ? taslakOzet.baslik : m('ds.teklif-alindi-urunler'), satirlar: taslakOzet.satirlar, toplam: taslakOzet.toplam }
    return (
      <div data-vh-teklif="" data-vh-talep-alindi="" data-mob={mobil ? '1' : '0'} lang={dil.toLowerCase()} style={{ boxSizing: 'border-box', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}>
        <section data-screen-label="Talebiniz alındı" style={{ padding: 'var(--bosluk-12) 0 var(--bosluk-24)' }}>
          <TalepAlindi
            dil={dil}
            mobil={mobil}
            metin={metin}
            talepNo={talepNo}
            eposta={f.eposta}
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
              />
            </Card>
            <Card dolgu="var(--space-block)">
              <ProjeBolumu o={o} yol={yol} dosyalar={dosyalar} dosyaSec={setDosyalar} metin={metin} simgeler={sektorSimgeleri} />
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
            eksikler={hataAcik ? eksikler : []}
            kalan={eksikler.length}
            gonder={gonder}
            gonderiliyor={false}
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
