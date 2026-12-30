'use client'

import { useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button } from '@/components/ds/button/Button'
import { WelcomeGuide, type WelcomeGuideKisaYol, type WelcomeGuideSecenek } from '@/components/ds/home/WelcomeGuide'
import { ListePaneliBaglam } from '@/components/kabuk/liste-saglayici'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir } from '@/components/ds/shell/SectionRail'
import type { Dil } from '@/lib/dil'
import type { MahalSayfaVerisi } from '@/lib/katalog/sayfa/anasayfa-mahal'
import type { UrunSeridiVerisi } from '@/lib/katalog/sayfa/anasayfa-yukle'
import { gecerliMahal, mahalAbone, mahalAdresi, mahalOku, mahalSec } from '@/lib/katalog/sayfa/mahal-secimi'
import { mekanIziYaz } from '@/lib/katalog/sayfa/mekan-izi'
import { SON_GEZ_ON_ISARET_BETIGI, SON_GEZ_YER_OZELLIGI } from '@/lib/katalog/sayfa/son-gez-on-isaret'
import { SON_GEZILENLER, sonGezilenKarti, sonGezilenleriCoz } from '@/lib/katalog/sayfa/son-gezilen'
import { tekrarAbone, tekrarOku, tekrarSunucu } from '@/lib/katalog/sayfa/tekrar-gelen'
import { aramaKutusunaOdaklan } from './kisa-yol-eylemi'
import type { KisaYolVerisi } from './kisa-yollar'
import { UrunSeridi } from './urun-seridi'

/**
 * Ana sayfa kapağı ve mahal şeritleri (URN-212 D3; prototip `AnaSayfa.dc.html` satır 33, 38, 53, 113-116, 175-181, 215-225). İSTEMCİ ucu: seçim
 * tarayıcıdadır (`?mekan=` adresi ve `localStorage['vh-mahal']`, bkz. `mahal-secimi.ts`), sayfa statik kalır (`searchParams` okunmaz).
 *
 * `useSyncExternalStore`: sunucu çizimi ve hidrasyonun ilk geçişi GENEL'dir (sunucu anlığı boş dize); tarayıcıda gerçek seçim okunur ve gerekirse hemen
 * yeniden çizilir. "Nasıl teklif alınır" ve marka ızgarası SUNUCUDA hazırlanıp `ReactNode` olarak gelir (RSC; burada yalnız yer değiştirir). Genel'in ürün
 * şeritleri düz veri olarak gelir: tekrar gelen ziyaretçide (URN-262; `tekrar-gelen.ts`) şerit sırası ve "Tüm ürün ağacı →" bağlantısı burada kurulur ve
 * kapağın üstüne "Son baktıklarınız" şeridi gelir (`son-gezilen.ts`, tarayıcı kaydı). Sunucu çıktısı her zaman ilk gelen hâlidir.
 *
 *  - Genel (varsayılan, bugünkü düzen): kapak, Nasıl teklif alınır, Markalar, ürün şeritleri. Kapak "Havalandırmada doğru model, tek seferde teklif.".
 *  - Mahal seçilince: kapak (mahalin başlığı ve alt yazısı), mahalin bölüm şeritleri (parça sırası, başlıkta "Tümü →" mahal sayfasına), "… için tüm
 *    çözümler →" düğmesi, Markalar, Nasıl teklif alınır; Genel'in ürün şeritleri gizlenir. "Tümü →" ve "… için tüm çözümler →" HER ZAMAN çizilir (AN-74, OPS kararı): adres rota tablosundan, tabloda yoksa bölüm köküne düşer (`kokAdresi`); "#" yazılmaz.
 *  - Mahal verisi yoksa (`veri` null) ya da bilinmeyen `?mekan=` kodu: Genel; boş kutu çizilmez (sekme yok, şerit yok).
 *
 * Sekmeler ve çipler gerçek bağlantıdır (`?mekan=<kod>`; ctrl/cmd tık tarayıcıya kalır); tıklama sayfayı yeniden yüklemez. Çipler: bina seçiliyken o binanın
 * mekânları, Genel'de sabit "sık aranan" liste. Bina sekmesi mekân seçilince korunur (prototip `mBina`). Kapaktaki bölüm kısayolları sayfadaki şeride kaydırır.
 */
export interface MahalSeciciMetni {
  /** Sekme grubunun erişilebilir adı ("Mekân"). */
  etiket: string
  /** İlk sekme ("Genel"). */
  genel: string
  /** Bina seçiliyken çip satırının etiketi ("Mekânlar:"). */
  mekanlar: string
  /** Genel'de çip satırının etiketi ("Sık aranan:"). */
  sik: string
  /** Kapaktaki bölüm kısayollarının etiketi ("Bu sayfadaki bölümler:"). */
  atla: string
  /** Mahal şeritlerinin altındaki düğme; `{ad}` mahal adıdır. */
  tumCozum: string
  /** Mahal şeridi başlığındaki "Tümü →". */
  tumu: string
  /** "Tümü →" bağlantı adı; `{hedef}` şeridin adıdır. */
  tumuAriaSablonu: string
  /** Genel kapak başlığı (h1). */
  baslik: string
  /** Genel kapak alt yazısı; sayılar yoksa `undefined` (çizilmez). */
  alt: string | undefined
  /** Genel kapak ürün fotoğrafı (prototip sahne verisinin ilk görseli). */
  gorsel?: string
  /** Genel kapak görselinin doğal ölçüsü (piksel); mahal görseli için yazılmaz. */
  gorselOlcu?: { g: number; y: number }
  /** Son şeridin devam bağlantısı ("Tüm ürün ağacı →"); yalnız ilk gelen ziyaretçide çizilir. */
  agac: string
  /** "Son baktıklarınız" şeridinin başlığı, açıklaması ve "Temizle" düğmesi. */
  sonBaktiklariniz: string
  sonAlt: string
  temizle: string
}

export interface MahalSeciciProps {
  /** Mahal verisi; mahal tabloları boşsa `null` (yalnız Genel, sekme çizilmez). */
  veri: MahalSayfaVerisi | null
  metin: MahalSeciciMetni
  /** `ProductCard` sözcükleri ve ok etiketleri (şerit bileşeniyle aynı). */
  kartMetni: Record<string, string>
  oklar: { onceki: string; sonraki: string }
  yerel: string
  /** Kartların ve son bakılan kayıtların dili (kayıt iki dilli ad ve adres taşır). */
  dil: Dil
  /** Kapağın altındaki kare karolar; yalnız telefonda çizilir (prototip: masaüstünde hepsi üst menüde vardır). */
  kisaYollar?: KisaYolVerisi[]
  /** Genel'in ürün şeritleri (düz veri; sırayı ve devam bağlantısını ziyaretçi durumuna göre bu uç kurar). */
  genel: readonly UrunSeridiVerisi[]
  /** Şerit adaylarının sonuncusu kartlı şerit verdi mi (yoksa "Tüm ürün ağacı →" hiç çıkmaz; prototip `gi === grSec.length - 1`). */
  sonSeritKartli: boolean
  /** "Tüm ürün ağacı →" hedefi (Ürünler kökü). */
  agacHref: string
  /** Seri kodu -> kök kategori kodu (tekrar gelende son bakılan ürünün grubu şeridi başa alınır). */
  seriGrubu: Readonly<Record<string, string>>
  /** "Nasıl teklif alınır" bölümü (sunucuda hazırlanmış; boşsa `null`). */
  nasil: ReactNode
  /** Markalar bölümü (sunucuda hazırlanmış; boşsa `null`). */
  markalar: ReactNode
}

/** Sunucu ve hidrasyonun ilk geçişinde seçim yoktur: Genel. */
const SUNUCU_ANLIGI = (): string => ''

/** Kapaktaki kısayol: şeridin GÖVDESİNE (`data-serit`, başlığın altı) kaydırır ve gövdeyi kısa süre vurgular (prototip AN-32; hareketi azalt açıksa vurgu yok). */
function satiraIn(id: string): void {
  const bolum = document.getElementById(id)
  if (bolum === null) return
  // TSR-324b: kimlik başlığın ~41 px altındaki kart ızgarasındadır; hareket BÖLÜMÜN (section, başlık satırı) üstüne gider, vurgu yine ızgarada.
  bolumeKaydir(bolum.closest('section') ?? bolum)
  const azalt = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  if (!azalt && typeof bolum.animate === 'function') bolum.animate([{ background: 'hsl(var(--p2-tint))' }, { background: 'transparent' }], { duration: 1400, easing: 'ease-out' })
}

/** Sunucu ve hidrasyonun ilk geçişinde "son baktıklarınız" kaydı yoktur (kayıt tarayıcıdadır). */
const SUNUCU_KAYDI = (): string | null => null

/** Hidrasyon bayrağı (URN-336): sunucu çıktısı ve hidrasyonun ilk geçişi `false`, tarayıcı anlığı `true`. İstemci gezintisinde ilk çizimden `true`. */
const HIDRASYON_ABONE = (): (() => void) => () => {}
const HIDRE_OLDU = (): boolean => true
const HIDRE_OLMADI = (): boolean => false

export function MahalSecici({ veri, metin, kartMetni, oklar, yerel, dil, kisaYollar, genel, sonSeritKartli, agacHref, seriGrubu, nasil, markalar }: MahalSeciciProps) {
  const mobil = useContext(OlcuBaglam)
  const listePaneli = useContext(ListePaneliBaglam)
  const anlik = useSyncExternalStore(mahalAbone, mahalOku, SUNUCU_ANLIGI)
  // İlk gelen ↔ tekrar gelen: açılışta bir kez (sunucu çıktısı ilk gelen; hidrasyon sonrası tarayıcı kaydı okunur, `tekrar-gelen.ts`).
  const tekrar = useSyncExternalStore(tekrarAbone, tekrarOku, tekrarSunucu)
  const sonHam = useSyncExternalStore(SON_GEZILENLER.abone, SON_GEZILENLER.oku, SUNUCU_KAYDI)
  const sonKayitlar = useMemo(() => sonGezilenleriCoz(sonHam), [sonHam])
  const sonKartlar = useMemo(() => sonKayitlar.map((kayit) => sonGezilenKarti(kayit, dil)), [sonKayitlar, dil])
  /** Mekân seçilmeden önce açık olan bina (tıklamayla kurulur; adresten gelen mekânda bilinmez ve Genel sayılır). */
  const [sonBina, setSonBina] = useState('')
  const kodlar = useMemo(() => new Set(veri === null ? [] : Object.keys(veri.mahaller)), [veri])

  const secili = gecerliMahal(anlik, kodlar)
  const icerik = veri !== null && secili !== '' ? veri.mahaller[secili] : undefined
  const sonBinaIcerigi = veri !== null && sonBina !== '' ? veri.mahaller[sonBina] : undefined
  const binaKod = icerik === undefined ? '' : icerik.tip === 'bina' ? icerik.kod : sonBinaIcerigi?.tip === 'bina' ? sonBina : ''

  // Seçim tıklamayla olur: sekme/çip `?mekan=` süzgecine çevrilir, mekân izi oturuma yazılır (prototip `KT.mekanKoy`; Genel izi siler).
  const sec = (kod: string, bina: string, ad: string) => {
    setSonBina(bina)
    mekanIziYaz(kod, ad, dil)
    mahalSec(kod)
  }

  // Bina sekmesi ve mekân çipi bağlantısı mahal SAYFASIDIR (prototip `href: m.adres[dkM]`; ctrl/cmd tık oraya gider), tıklama sayfayı yenilemez.
  // Genel'in mahal sayfası yoktur: bağlantısı `?` (aynı sayfa, süzgeçsiz; prototipte bağlantısız düğme, işlevi aynı).
  const mahaller: WelcomeGuideSecenek[] | undefined =
    veri === null
      ? undefined
      : [
          { id: 'genel', ad: metin.genel, href: mahalAdresi(''), secili: binaKod === '', onClick: () => sec('', '', '') },
          ...veri.sekmeler.map((s) => ({ id: s.kod, ad: s.ad, href: s.href, secili: binaKod === s.kod, onClick: () => sec(s.kod, s.kod, s.ad) })),
        ]
  const cipler = veri === null ? [] : binaKod === '' ? veri.sikMekanlar : (veri.mahaller[binaKod]?.mekanlar ?? [])
  const mekanlar =
    veri === null || cipler.length === 0
      ? undefined
      : {
          etiket: binaKod === '' ? metin.sik : metin.mekanlar,
          liste: cipler.map((m) => ({ id: m.kod, ad: m.ad, href: m.href, secili: secili === m.kod, onClick: () => sec(m.kod, binaKod, m.ad) })),
        }
  const atla =
    icerik === undefined || icerik.seritler.length === 0
      ? undefined
      : { etiket: metin.atla, liste: icerik.seritler.map((s) => ({ ad: s.ad, onClick: () => satiraIn(s.id) })) }

  // Telefon karoları (AN-36/77): Teklif listem paneli açar, Model koduyla ara üst arama kutusuna odaklanır; kutu yoksa bağlantı sayfaya gider.
  const karolar: WelcomeGuideKisaYol[] | undefined = kisaYollar?.map(({ eylem, ...karo }) => {
    if (eylem === 'liste') return { ...karo, onClick: () => listePaneli.ayarla(true) }
    if (eylem === 'arama') return { ...karo, onClick: () => { if (!aramaKutusunaOdaklan() && karo.href !== undefined) window.location.assign(karo.href) } }
    return karo
  })

  const baslik = icerik === undefined ? metin.baslik : icerik.baslik
  const alt = icerik === undefined ? metin.alt : icerik.alt === '' ? undefined : icerik.alt
  const gorsel = icerik === undefined ? metin.gorsel : icerik.gorsel

  const kapak = (
    <div data-as="kim" className="min-w-0">
      <WelcomeGuide
        baslik={baslik}
        alt={alt}
        gorsel={gorsel}
        {...(icerik === undefined && metin.gorselOlcu !== undefined ? { gorselOlcu: metin.gorselOlcu } : {})}
        mahalEtiket={metin.etiket}
        mahaller={mahaller}
        mekanlar={mekanlar}
        atlaBicim="liste"
        atla={atla}
        mobil={mobil}
        sabitYol={mobil && (kisaYollar?.length ?? 0) > 0}
        kisaYollar={mobil ? karolar : undefined}
      />
    </div>
  )

  // "Son baktıklarınız" (prototip `order:-3`): kapağın ÜSTÜNDE, her kipte; "Temizle" kaydı boşaltır ve şerit kalkar (düzen kararı donuk kalır).
  const sonSeridiCiz = (): ReactNode => {
    if (sonKartlar.length === 0) return null
    return (
      <UrunSeridi
        id="as-son"
        ilk={false}
        kisisel
        baslik={metin.sonBaktiklariniz}
        alt={metin.sonAlt}
        temizle={{ ad: metin.temizle, onClick: () => SON_GEZILENLER.temizle() }}
        kartlar={sonKartlar}
        metin={kartMetni}
        oklar={oklar}
        yerel={yerel}
      />
    )
  }
  const sonSerit = sonSeridiCiz()
  // Açılış sıçraması (URN-336): şerit tarayıcı kaydından geldiği için sunucuda yoktur. Geçmişi olan ziyaretçide boyamadan önce çalışan betik
  // `<html data-vh-son>` yazar ve `globals.css` yer tutucuya şerit yüksekliğini verir; kayıt yoksa yer tutucu `display: none` kalır (yer ayrılmaz).
  // Yer tutucu ve betik yalnız sunucu çıktısında ve hidrasyonun ilk geçişinde vardır (istemci gezintisinde betik çizilmez); şerit gelince kalkar.
  const hidreOldu = useSyncExternalStore(HIDRASYON_ABONE, HIDRE_OLDU, HIDRE_OLMADI)
  const sonYer = hidreOldu ? null : (
    <>
      <script dangerouslySetInnerHTML={{ __html: SON_GEZ_ON_ISARET_BETIGI }} />
      <div {...{ [SON_GEZ_YER_OZELLIGI]: '' }} aria-hidden="true" />
    </>
  )

  // Genel'in ürün şeritleri. Tekrar gelende son bakılan ürünün grubu başa alınır (prototip `sonG`; en çok 3 şerit, kalanlar sırasıyla). Şerit
  // sayfada hazır olanlardandır: son bakılan grup hazır üç şeritte değilse sıra değişmez (statik sayfada o grubun şeridi yoktur).
  const sonSeri = tekrar ? sonKayitlar[0]?.seriSlug : undefined
  const sonGrup = sonSeri !== undefined && Object.hasOwn(seriGrubu, sonSeri) ? seriGrubu[sonSeri] : undefined
  const siraliGenel = sonGrup === undefined ? genel : [...genel.filter((serit) => serit.kod === sonGrup), ...genel.filter((serit) => serit.kod !== sonGrup)]
  // "Tüm ürün ağacı →" yalnız İLK GELENDE ve yalnız SON adayın şeridinde (prototip `!TEKRAR && gi === grSec.length - 1`); son aday kartsızsa hiç çıkmaz.
  const agacBagi = !tekrar && sonSeritKartli ? { ad: metin.agac, href: agacHref } : undefined
  const genelSeritleriCiz = (): ReactNode => {
    return siraliGenel.map((serit, i) => (
      <UrunSeridi
        key={serit.id}
        id={serit.id}
        ilk={i === 0}
        baslik={serit.ad}
        tumu={{ metin: metin.tumu, href: serit.href, aria: metin.tumuAriaSablonu.split('{hedef}').join(serit.ad) }}
        devam={i === siraliGenel.length - 1 ? agacBagi : undefined}
        kartlar={serit.kartlar}
        metin={kartMetni}
        oklar={oklar}
        yerel={yerel}
      />
    ))
  }
  const genelSeritleri = genelSeritleriCiz()

  if (veri === null || icerik === undefined) {
    return (
      <>
        {sonYer}
        {sonSerit}
        {kapak}
        {nasil}
        {markalar}
        {genelSeritleri}
      </>
    )
  }

  const seritler = icerik.seritler.flatMap((serit, i) => {
    const kartlar = serit.skular.flatMap((sku) => {
      const kart = veri.kartlar[sku]
      return kart === undefined ? [] : [kart]
    })
    return kartlar.length === 0
      ? []
      : [
          <UrunSeridi
            key={serit.id}
            id={serit.id}
            ilk={i === 0}
            baslik={serit.ad}
            tumu={{ metin: metin.tumu, href: icerik.href, aria: metin.tumuAriaSablonu.split('{hedef}').join(serit.ad) }}
            kartlar={kartlar}
            metin={kartMetni}
            oklar={oklar}
            yerel={yerel}
          />,
        ]
  })

  const tumCozumMetni = metin.tumCozum.split('{ad}').join(icerik.ad)

  return (
    <>
      {sonYer}
      {sonSerit}
      {kapak}
      {seritler}
      {seritler.length === 0 ? null : (
        <div data-as="grup" className="flex min-w-0">
          <Button tur="cerceveli" href={icerik.href}>
            {tumCozumMetni}
          </Button>
        </div>
      )}
      {markalar}
      {nasil}
    </>
  )
}
