'use client'

import { usePathname } from 'next/navigation'
import { useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { BottomTabBar, type AltSekme } from '../ds/navigation/BottomTabBar'
import { MobileTree } from '../ds/navigation/MobileTree'
import { DuyuruSeridi } from '../ds/shell/DuyuruSeridi'
import { FullMenu } from '../ds/shell/FullMenu'
import { QuotePanel } from '../ds/shell/QuotePanel'
import { ShellBand } from '../ds/shell/ShellBand'
import { UlasPaneli } from '../ds/shell/UlasPaneli'
import { BantArama } from './bant-arama'
import { BaslikGizliBaglam } from './baslik-gizleme'
import {
  ALT_SUTUNLAR,
  IKINCI_SAG,
  IKINCI_SIRA,
  NASIL_ADIM_ANAHTARLARI,
  TAM_MENU_ONCE,
  TAM_MENU_SONRA,
  YASAL,
  bantAdresi,
  bantBaglantilari,
  bantMetni,
  type BantAyari,
  type BantKimligi,
} from './bant-menu'
import { SON_GEZILENLER } from '@/lib/katalog/sayfa/son-gezilen'
import { cerezBandiniAc } from './cerez-olayi'
import { useGeriOku } from './geri-oku'
import { KabukListeBaglam, ListePaneliBaglam } from './liste-saglayici'
import { useMobil } from './mobil-mi'
import { useOturumGorunumu } from './oturum-gorunumu-kancasi'
import { useSatinAlKaydi } from './satin-al-kaydi'
import { urunAgaci, yoldakiDugum } from './urun-agaci'

/** İkinci kat simgeleri (prototip `venthub-ui-*` dosyaları). Adres `ikonKok`tan ya da `bant.simgeler`den gelir. */
const IKINCI_SAG_SIMGESI: Partial<Record<BantKimligi, string>> = {
  'bilgi-merkezi': 'venthub-ui-yardim-22.svg',
  hesapla: 'venthub-ui-hesapla-22.svg',
  belgeler: 'venthub-ui-indir-22.svg',
}

const aboneYok = () => () => {}

/** Telefon alt çubuğunda "Ürünler" sekmesi: ürün ağacı ve marka sayfaları (prototip Markalar sayfasında Ürünler vurgulu; TSR-149). */
function urunSekmesiMi(yol: string | null, kokler: ReadonlyArray<string | undefined>): boolean {
  if (!yol) return false
  // Arama, Karşılaştır ve Uygulama alanları da ürün bulmanın parçası: prototipte bu sayfalarda Ürünler sekmesi vurgulu
  // (arama: kabul ölçümü 21 Aralık, AR-36; karşılaştır ve uygulama alanları: kabul turu D, K-3).
  return kokler.some((kok) => !!kok && (yol === kok || yol.startsWith(`${kok}/`)))
}

/** Telefon alt çubuğunda "Bize ulaşın" sekmesi: yalnız iletişim sayfası (BL-5). Destek sayfasında prototipte hiçbir sekme seçili değildir (kabul turu D, DS-4). */
function destekSayfasiMi(yol: string | null, adresler: ReadonlyArray<string | undefined>): boolean {
  if (!yol) return false
  return adresler.some((kok) => !!kok && (yol === kok || yol.startsWith(`${kok}/`)))
}

/** Kapatılmış duyuru metni (oturum deposu); depo yoksa ya da kapalıysa null. */
function kapaliDuyuruOku(): string | null {
  try {
    return window.sessionStorage.getItem('vh-duyuru-kapali')
  } catch {
    return null
  }
}

/** Alt sekme → bant kimliği. `urunler` menü açar; `iletisim` ve `liste` panel açar. */
const SEKME_ADRESI: Partial<Record<AltSekme, BantKimligi>> = {
  anasayfa: 'anasayfa',
  hesap: 'hesap',
}

/**
 * Vitrin bandının etkileşimli ucu (sunucu kabuğundan `bant` verisiyle beslenir): DS `ShellBand` (üst), telefonda DS
 * `BottomTabBar`, ☰ ile DS `FullMenu`, "Ürünler" sekmesiyle DS `MobileTree` alt tabakası. Elle bant çizilmez. Ürün grupları
 * `bant.urunGruplari` ile gelir.
 *
 * İlk çizim ekran genişliğine CSS ile uyar (TSR-106): başlığın telefon ve masaüstü varyantı ile alt sekme çubuğu sunucu
 * çıktısında hazırdır, görünürlüğü `md` kırılımı seçer (`useMobil` ile aynı sınır). JS ölçümü yerleşimi belirlemez;
 * `useMobil` yalnız tıklamayla kurulan `FullMenu` ve alt tabaka içindir (tek örnek).
 */
export function SiteUstBant({ bant }: { bant: BantAyari }) {
  const mobil = useMobil()
  const geri = useGeriOku(bant)
  const { gizli, goster } = useContext(BaslikGizliBaglam)
  // Teklif listesi (KabukListesiSaglayici). Yoksa sayaç `bant.sayac`, panel boş hâlde.
  const liste = useContext(KabukListeBaglam)
  const sayac = liste ? liste.urunler.reduce((toplam, u) => toplam + u.adet, 0) : (bant.sayac ?? 0)

  // Hesap simgesi: oturum çerezi tarayıcıda okunur (sunucu çıktısı insan simgesi, vitrin statik kalır); yalnız görünüm ipucudur, yetki vermez.
  const oturum = useOturumGorunumu(bant.oturumAnahtari)
  const [menuKurulu, setMenuKurulu] = useState(false)
  const [menuAcik, setMenuAcik] = useState(false)
  const [agacAcik, setAgacAcik] = useState(false)
  const sayfaYolu = usePathname()
  // Sayfa satın alma çubuğunu kabuğa kaydettiyse (ürün sayfası) alt sekme çubuğu çizilmez, sayaç başlıkta durur (DS SiteShell `satinAl`).
  const satinAlVar = useSatinAlKaydi().var
  // "Bize ulaşın" ve "Teklif listeniz" panelleri (prototip). FullMenu kartı `vh-ulas-ac` olayını yayar.
  const [ulas, setUlas] = useState(false)
  const [ulasKonu, setUlasKonu] = useState('')
  const { acik: listeAcik, ayarla: setListeAcik } = useContext(ListePaneliBaglam)
  useEffect(() => {
    const ac = (ev: Event) => {
      const d = (ev as CustomEvent<{ konu?: string } | null>).detail
      setMenuAcik(false)
      setUlasKonu((d && d.konu) || '')
      setUlas(true)
    }
    window.addEventListener('vh-ulas-ac', ac)
    return () => window.removeEventListener('vh-ulas-ac', ac)
  }, [])
  const listeAc = () => {
    setMenuAcik(false)
    setListeAcik(true)
  }
  const m = (anahtar: string) => bantMetni(bant, anahtar)
  const git = (kimlik: BantKimligi) => () => {
    const adres = bantAdresi(bant, kimlik)
    if (adres) window.location.assign(adres)
  }
  const menuAc = () => {
    setMenuKurulu(true)
    // Önce kapalı halde bağlanır, sonraki karede açılır: açılış geçişi ilk basışta da çalışır.
    requestAnimationFrame(() => setMenuAcik(true))
  }

  // Kapatılan duyuru oturum boyunca gizli kalır (DS SiteShell ile aynı anahtar); metin değişirse yeniden çıkar. Depo
  // sunucuda okunamaz: ilk çizimde şerit vardır, kapatılmışsa bağlandıktan sonra kalkar.
  const depodakiKapali = useSyncExternalStore(aboneYok, kapaliDuyuruOku, () => null)
  const [buSayfadaKapali, setKapaliDuyuru] = useState<string | null>(null)
  const kapaliDuyuru = buSayfadaKapali ?? depodakiKapali
  const duyuru = bant.duyuru?.metin && bant.duyuru.metin !== kapaliDuyuru ? bant.duyuru.metin : null
  const duyuruKapat = () => {
    if (!duyuru) return
    setKapaliDuyuru(duyuru)
    try {
      window.sessionStorage.setItem('vh-duyuru-kapali', duyuru)
    } catch {
      /* depo kapalı: yalnız bu sayfada gizlenir */
    }
  }
  const duyuruSeridi = (dar: boolean) =>
    duyuru ? <DuyuruSeridi metin={duyuru} bag={bant.duyuru?.bag} mobil={dar} bolgeAdi={m('ds.duyuru')} kapatAdi={m('t.duyuruyu-kapat')} onKapat={duyuruKapat} /> : null

  const tel = bant.iletisim?.tel
  const whatsapp = bant.iletisim?.whatsapp
  const simge = (ad: string) => (bant.ikonKok ? `${bant.ikonKok}ui/${ad}` : bant.simgeler?.[ad])
  const ikinciSag = [
    ...bantBaglantilari(bant, IKINCI_SAG).map((b) => {
      const dosya = IKINCI_SAG_SIMGESI[b.kimlik]
      return { ad: b.ad, href: b.href, ikon: dosya ? simge(dosya) : undefined }
    }),
    // Recep kararı (21 Aralık, OPS aktarımı): önizlemede prototipteki öğeler görünür olur; Ara ve WhatsApp numara yoksa da prototipteki yerinde ve
    // görünüşünde çizilir (görünmezse yapılmadı sanılıyor). Numara yoksa İletişim sayfasına gider; yer tutucu numara uydurulmaz.
    {
      ad: m('ds.telefonla-ara'),
      ikon: simge('ui-telefon.svg'),
      href: tel ? `tel:${tel.replace(/\s/g, '')}` : bantAdresi(bant, 'iletisim'),
    },
    whatsapp
      ? { ad: 'WhatsApp', ikon: simge('venthub-ui-iletisim-22.svg'), href: `https://wa.me/${whatsapp}`, dis: true }
      : { ad: 'WhatsApp', ikon: simge('venthub-ui-iletisim-22.svg'), href: bantAdresi(bant, 'iletisim') },
  ]

  const urunlerAdresi = bantAdresi(bant, 'urunler')
  const gruplar = bant.urunGruplari ?? []
  const aramaAdresi = bantAdresi(bant, 'arama')
  // Prototipte geniş arama kutusu telefonda yalnız ana sayfadadır.
  const genisArama = !!aramaAdresi && sayfaYolu === bantAdresi(bant, 'anasayfa')

  // Bağlantıya basınca tabaka bir sonraki turda kapanır: aynı olayda sökülen bağlantıya tarayıcı gitmez.
  const agac = urunlerAdresi
    ? urunAgaci(gruplar, { ad: m('tx.e_urunler'), href: urunlerAdresi }, () => setTimeout(() => setAgacAcik(false)))
    : null

  const dilKucuk = bant.dil === 'EN' ? 'en' : 'tr'
  const sonBakilanlar = () =>
    SON_GEZILENLER.al()
      .slice(0, 3)
      .map((k) => {
        const href = (dilKucuk === 'en' ? (k.adresler.en ?? k.adresler.tr) : (k.adresler.tr ?? k.adresler.en)) ?? undefined
        return { sku: k.sku, ad: (dilKucuk === 'en' ? k.adlar.en : k.adlar.tr) ?? k.sku, ...(k.gorsel === undefined ? {} : { foto: k.gorsel }), ...(href === undefined ? {} : { href }) }
      })
  // KB-18: sayfa bir grubun (ya da altındaki türün) adresiyse o grup seçili açılır.
  const bulunulanGrup = sayfaYolu ? gruplar.find((g) => g.href === sayfaYolu || g.turler.some((t) => t.href === sayfaYolu))?.id : undefined

  /** "Ürünler" panelinin sağ sütunu (prototip sırası); hedefi olmayan yol çizilmez. */
  const yol = (ad: string, alt: string, href: string | undefined) => (href ? [{ ad: m(ad), alt: m(alt), href }] : [])
  const kisaYollar = [
    ...(aramaAdresi
      ? [
          {
            ad: m('ds.kisa-kodla-ara'),
            alt: m('ds.mega-kod-alt'),
            onClick: () => document.querySelector<HTMLInputElement>('[data-kabuk-arama="masaustu"] input')?.focus(),
          },
        ]
      : []),
    ...yol('ds.kisa-uygun-urun', 'ds.mega-hesap-alt', bantAdresi(bant, 'hesapla')),
    ...yol('ds.kisa-alanlar', 'ds.mega-alan-alt', bantAdresi(bant, 'uygulama-alanlari')),
  ]

  /** İki başlık varyantının ortak ayarı. */
  const ortak = {
    rol: 'header' as const,
    metin: bant.metin,
    logoSrc: bant.logoAcik,
    // Logo dosyası henüz depoda yok: yerinde marka adı (ana sayfa bağlantısı).
    logoMetni: 'VentHub',
    logoHref: bantAdresi(bant, 'anasayfa'),
    kip: bant.kip ?? ('teklif' as const),
    sayac,
    onMenu: menuAc,
    girisYapildi: oturum !== null,
    kullanici: oturum,
  }

  return (
    <>
      {/* DS SiteShell ile aynı: duyuru ve başlık tek yapışkan blok, yukarı kayarak birlikte gizlenir. */}
      <div
        data-kabuk-baslik=""
        // Klavye odağı gizli başlığa girerse başlık geri gelir (odak ekran dışında kalmaz).
        onFocus={goster}
        className="sticky top-0 z-40"
        style={{ transform: gizli ? 'translateY(-100%)' : 'none', transition: 'transform var(--hareket-normal) var(--hareket-egri)' }}
      >
      {duyuru ? <div className="md:hidden">{duyuruSeridi(true)}</div> : null}
      {duyuru ? <div className="hidden md:block">{duyuruSeridi(false)}</div> : null}
      {/* Telefon: 48px tek kat. */}
      <ShellBand {...ortak} mobil geri={geri} genisOrta={genisArama} sayacMobil={satinAlVar} onSayacClick={listeAc} className="md:hidden">
        {aramaAdresi ? <BantArama adres={aramaAdresi} metin={bant.metin} dil={bant.dil} gruplar={gruplar} mobil genisKutu={genisArama} /> : null}
      </ShellBand>
      {/* Masaüstü: iki kat. */}
      <ShellBand
        {...ortak}
        className="hidden md:block"
        ikiKat
        // Arama adresi yoksa kutu çizilmez (ölü denetim olmasın).
        arama={aramaAdresi ? <BantArama adres={aramaAdresi} metin={bant.metin} dil={bant.dil} gruplar={gruplar} /> : false}
        // Grup verisi yokken MegaMenu "Ürünler" düz bağlantısı çizer; adres de yoksa ikinci kat hiç çizilmez.
        urunMenu={
          gruplar.length > 0 || urunlerAdresi
            ? {
                gruplar,
                kisaYollar,
                // KB-16: "Son baktıklarınız" (prototip: ilk 3, açılınca okunur); "Temizle" depoyu boşaltır. KB-18: açılışta bulunulan grup seçili.
                sonBakilan: sonBakilanlar,
                sonTemizle: () => SON_GEZILENLER.temizle(),
                ...(bulunulanGrup === undefined ? {} : { bulunulanGrup }),
                tumu: urunlerAdresi ? { ad: m('tx.e_agac'), href: urunlerAdresi } : undefined,
                yerel: bant.dil === 'EN' ? 'en-GB' : 'tr-TR',
              }
            : undefined
        }
        ikinciSira={bantBaglantilari(bant, IKINCI_SIRA)}
        ikinciSag={ikinciSag}
        onSayacClick={listeAc}
        onHesap={git('hesap')}
        onIndir={git('belgeler')}
      />
      </div>
      {menuKurulu ? (
        <FullMenu
          acik={menuAcik}
          onKapat={() => setMenuAcik(false)}
          mobil={mobil}
          dil={bant.dil}
          // Sayfa adresleri dile göre değiştiği için dil değiştirme sayfanın EŞLENİK adresine gider (`/tr/hesapla` -> `/en/calculate`, rota tablosu);
          // tabloda olmayan ya da o dilde sayfası çizilmeyen adreste dilin ana sayfasına (eski davranış). Tablo (3000 adres) tıklanınca yüklenir, pakete girmez.
          onDil={(dil) => {
            if (dil === bant.dil) return
            const hedefDil = dil === 'EN' ? 'en' : 'tr'
            const anasayfa = `/${hedefDil}`
            const gec = (adres: string) => window.location.assign(adres)
            if (!sayfaYolu) return gec(anasayfa)
            import('@/lib/rota').then(
              ({ esDilAdresi }) => gec(esDilAdresi(sayfaYolu, hedefDil) ?? anasayfa),
              () => gec(anasayfa),
            )
          }}
          logo={bant.logoKoyu}
          metin={bant.metin}
          iletisim={bant.iletisim}
          onTeklif={listeAc}
          // Grup fotoğrafı prototip kuralı: fotoğrafı olan ilk tür (katalog.js grup()).
          gruplar={gruplar.map((g) => ({ id: g.id, ad: g.ad, href: g.href, foto: g.turler.find((t) => t.foto)?.foto }))}
          baglantilar={[
            // KB-38: "Ürünler" kök satırı eklenmez (prototip); ürün kökü alt tabakanın sol sütunundadır, ağaç yokken de satır çıkmaz.
            ...bantBaglantilari(bant, TAM_MENU_ONCE),
            // KB-37: Teklif listesi İndirme Merkezi'nden sonra.
            { ad: m('js.Teklif listesi'), alt: m('js.Seçtiğiniz modeller tek listede'), onClick: listeAc },
            ...bantBaglantilari(bant, TAM_MENU_SONRA),
          ]}
          altBaglantilar={
            mobil
              ? [
                  {
                    b: m('t.yardim'),
                    l: bantBaglantilari(
                      bant,
                      // KB-48: Yardım'dan "Nasıl teklif alınır" kalktı (prototip kararı 5B); alt bilgi sütununda kalır.
                      ALT_SUTUNLAR.filter((s) => s.baslik === 'f.destek').flatMap((s) => s.baglantilar.filter((b) => b.kimlik !== 'nasil-teklif')),
                    ),
                  },
                  {
                    b: m('ds.yasal'),
                    l: [
                      ...bantBaglantilari(bant, YASAL),
                      ...(bant.cerezTercihi ? [{ ad: m('f.cerezTercih'), onClick: cerezBandiniAc }] : []),
                    ],
                  },
                ]
              : undefined
          }
        />
      ) : null}
      {mobil && agac ? (
        <MobileTree
          panel
          acik={agacAcik}
          onKapat={() => setAgacAcik(false)}
          dugumler={agac}
          bulunulan={sayfaYolu ? yoldakiDugum(agac, sayfaYolu) : undefined}
          metin={bant.metin}
        />
      ) : null}
      {/* Shift+Tab gizli çubuğa girerse çubuk geri gelir (odak ekran dışında kalmaz). */}
      <div className={satinAlVar ? 'hidden' : 'md:hidden'} onFocus={goster}>
        <BottomTabBar
          metin={bant.metin}
          isaretSrc={bant.logoIsaret}
          kip={bant.kip ?? 'teklif'}
          sayac={sayac}
          gizli={gizli}
          {...(oturum === null ? {} : { hesapHarf: oturum.harf })}
          // Ana sayfa ve ürün ağacı işaretlenir; başka sayfada hiçbir sekme (`yardim` çubukta çizilmez).
          secili={sayfaYolu === bantAdresi(bant, 'anasayfa') ? 'anasayfa' : urunSekmesiMi(sayfaYolu, [urunlerAdresi, bantAdresi(bant, 'markalar'), aramaAdresi, bantAdresi(bant, 'karsilastir'), bantAdresi(bant, 'uygulama-alanlari')]) ? 'urunler' : destekSayfasiMi(sayfaYolu, [bantAdresi(bant, 'iletisim')]) ? 'iletisim' : 'yardim'}
          // Hidrasyondan önce de sekmeler gerçek adrese gider; sonrasında `onSec` devralır.
          hrefs={{
            anasayfa: bantAdresi(bant, 'anasayfa'),
            urunler: urunlerAdresi,
            iletisim: bantAdresi(bant, 'iletisim'),
            hesap: bantAdresi(bant, 'hesap'),
          }}
          onSec={(sekme) => {
            if (sekme === 'urunler') return agac ? setAgacAcik(true) : menuAc()
            if (sekme === 'iletisim') return setUlas(true)
            if (sekme === 'liste') return listeAc()
            const kimlik = SEKME_ADRESI[sekme]
            if (kimlik) git(kimlik)()
          }}
        />
      </div>
      {ulas ? (
        <UlasPaneli
          mobil={mobil}
          metin={bant.metin}
          M={m}
          iletisim={bant.iletisim}
          iletisimAdresi={bantAdresi(bant, 'iletisim')}
          konu={ulasKonu}
          onKapat={() => setUlas(false)}
          onTeklif={() => {
            setUlas(false)
            listeAc()
          }}
          onDestek={() => {
            setUlas(false)
            git('soru')()
          }}
        />
      ) : null}
      {/* Liste deposu bağlı değilse panel prototipin boş hâliyle açılır. */}
      {listeAcik ? (
        <QuotePanel
          acik
          mobil={mobil}
          kip={bant.kip ?? 'teklif'}
          yerel={bant.dil === 'EN' ? 'en-GB' : 'tr-TR'}
          metin={bant.metin}
          onKapat={() => setListeAcik(false)}
          urunler={liste?.urunler ?? []}
          onAdet={liste?.onAdet}
          onSil={liste?.onSil}
          onGeriKoy={liste?.onGeriKoy}
          onTemizle={liste?.onTemizle}
          saklananlar={liste?.saklananlar}
          projeler={liste?.projeler}
          aktifProje={liste?.aktifProje}
          onProjeSec={liste?.onProjeSec}
          onProjeEkle={liste?.onProjeEkle}
          onSakla={liste?.onSakla}
          onSaklaGeri={liste?.onSaklaGeri}
          onSaklaSil={liste?.onSaklaSil}
          onPaylas={liste?.onPaylas}
          // URN-353 TL-22 (prototip bundle.js:52585-52612): önce panel kapanır, sonra ürün sayfasına gidilir.
          onAc={
            liste?.onAc
              ? (sku) => {
                  setListeAcik(false)
                  liste.onAc?.(sku)
                }
              : undefined
          }
          // Satış kipinde talep panelde tamamlanmaz (DS SiteShell ile aynı).
          onGonder={bant.kip === 'satis' ? undefined : liste?.onGonder}
          onTamamla={
            liste?.onTamamla
              ? () => {
                  setListeAcik(false)
                  liste.onTamamla?.()
                }
              : undefined
          }
          gonderimUyari={liste?.gonderimKapali ? bant.metin['teklifIste.hata-kapali'] : undefined}
          nasil={{
            baslik: bant.metin['t.nasil-calisir'] ?? '',
            /* Satış kipinde panel bu bloğu çizmez (DS); adımlar teklif kipinindir. */
            adimlar: NASIL_ADIM_ANAHTARLARI.map((anahtar) => bant.metin[anahtar] ?? ''),
            /* "1 iş günü" cümlesi prototipteki gibi (kaynaksız; veri-Recep, STS-51 PR gövdesinde not). */
            ...(bant.metin['ds.duyuru-teklif'] ? { not: bant.metin['ds.duyuru-teklif'] } : {}),
          }}
          iller={liste?.iller}
          // Depo vermezse aydınlatma metni yeni sekmede açılır (form kaybolmaz); adres de yoksa (TL-43) bağlantı işlevsiz kalır, boş sekme açılmaz.
          onKvkk={liste?.onKvkk ?? (bant.adresler?.kvkk ? () => window.open(bant.adresler?.kvkk, '_blank', 'noopener') : undefined)}
          bilgi={liste?.bilgi}
        />
      ) : null}
    </>
  )
}
