'use client'

import { useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button } from '@/components/ds/button/Button'
import { WelcomeGuide, type WelcomeGuideKisaYol, type WelcomeGuideSecenek } from '@/components/ds/home/WelcomeGuide'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir } from '@/components/ds/shell/SectionRail'
import type { MahalSayfaVerisi } from '@/lib/katalog/sayfa/anasayfa-mahal'
import { gecerliMahal, mahalAbone, mahalAdresi, mahalOku, mahalSec } from '@/lib/katalog/sayfa/mahal-secimi'
import { UrunSeridi } from './urun-seridi'

/**
 * Ana sayfa kapağı ve mahal şeritleri (URN-212 D3; prototip `AnaSayfa.dc.html` satır 33, 38, 53, 113-116, 175-181, 215-225). İSTEMCİ ucu: seçim
 * tarayıcıdadır (`?mekan=` adresi ve `localStorage['vh-mahal']`, bkz. `mahal-secimi.ts`), sayfa statik kalır (`searchParams` okunmaz).
 *
 * `useSyncExternalStore`: sunucu çizimi ve hidrasyonun ilk geçişi GENEL'dir (sunucu anlığı boş dize); tarayıcıda gerçek seçim okunur ve gerekirse hemen
 * yeniden çizilir. Ürün şeritleri, "Nasıl teklif alınır" ve marka ızgarası SUNUCUDA hazırlanıp `ReactNode` olarak gelir (RSC; burada yalnız yer değiştirir).
 *
 *  - Genel (varsayılan, bugünkü düzen): kapak, Nasıl teklif alınır, Markalar, ürün şeritleri. Kapak "Havalandırmada doğru model, tek seferde teklif.".
 *  - Mahal seçilince: kapak (mahalin başlığı ve alt yazısı), mahalin bölüm şeritleri (parça sırası, başlıkta "Tümü →" mahal sayfasına), "… için tüm
 *    çözümler →" düğmesi, Markalar, Nasıl teklif alınır; Genel'in ürün şeritleri gizlenir. Mahal adresi rota tablosunda yoksa bağlantı ve düğme çizilmez.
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
}

export interface MahalSeciciProps {
  /** Mahal verisi; mahal tabloları boşsa `null` (yalnız Genel, sekme çizilmez). */
  veri: MahalSayfaVerisi | null
  metin: MahalSeciciMetni
  /** `ProductCard` sözcükleri ve ok etiketleri (şerit bileşeniyle aynı). */
  kartMetni: Record<string, string>
  oklar: { onceki: string; sonraki: string }
  yerel: string
  /** Kapağın altındaki kare karolar; yalnız telefonda çizilir (prototip: masaüstünde hepsi üst menüde vardır). */
  kisaYollar?: WelcomeGuideKisaYol[]
  /** Genel'in ürün şeritleri (sunucuda hazırlanmış). */
  genel: ReactNode
  /** "Nasıl teklif alınır" bölümü (sunucuda hazırlanmış; boşsa `null`). */
  nasil: ReactNode
  /** Markalar bölümü (sunucuda hazırlanmış; boşsa `null`). */
  markalar: ReactNode
}

/** Sunucu ve hidrasyonun ilk geçişinde seçim yoktur: Genel. */
const SUNUCU_ANLIGI = (): string => ''

/** Kapaktaki kısayol: şeridin bölümüne kaydırır ve bölümü kısa süre vurgular (hareketi azalt açıksa vurgu yok). */
function satiraIn(id: string): void {
  const iz = document.getElementById(id)
  const bolum = iz?.closest('section') ?? iz
  if (bolum === null || bolum === undefined) return
  bolumeKaydir(bolum)
  const azalt = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  if (!azalt && typeof bolum.animate === 'function') bolum.animate([{ background: 'hsl(var(--p2-tint))' }, { background: 'transparent' }], { duration: 1400, easing: 'ease-out' })
}

export function MahalSecici({ veri, metin, kartMetni, oklar, yerel, kisaYollar, genel, nasil, markalar }: MahalSeciciProps) {
  const mobil = useContext(OlcuBaglam)
  const anlik = useSyncExternalStore(mahalAbone, mahalOku, SUNUCU_ANLIGI)
  /** Mekân seçilmeden önce açık olan bina (tıklamayla kurulur; adresten gelen mekânda bilinmez ve Genel sayılır). */
  const [sonBina, setSonBina] = useState('')
  const kodlar = useMemo(() => new Set(veri === null ? [] : Object.keys(veri.mahaller)), [veri])

  const secili = gecerliMahal(anlik, kodlar)
  const icerik = veri !== null && secili !== '' ? veri.mahaller[secili] : undefined
  const sonBinaIcerigi = veri !== null && sonBina !== '' ? veri.mahaller[sonBina] : undefined
  const binaKod = icerik === undefined ? '' : icerik.tip === 'bina' ? icerik.kod : sonBinaIcerigi?.tip === 'bina' ? sonBina : ''

  const sec = (kod: string, bina: string) => {
    setSonBina(bina)
    mahalSec(kod)
  }

  const mahaller: WelcomeGuideSecenek[] | undefined =
    veri === null
      ? undefined
      : [
          { id: 'genel', ad: metin.genel, href: mahalAdresi(''), secili: binaKod === '', onClick: () => sec('', '') },
          ...veri.sekmeler.map((s) => ({ id: s.kod, ad: s.ad, href: mahalAdresi(s.kod), secili: binaKod === s.kod, onClick: () => sec(s.kod, s.kod) })),
        ]
  const cipler = veri === null ? [] : binaKod === '' ? veri.sikMekanlar : (veri.mahaller[binaKod]?.mekanlar ?? [])
  const mekanlar =
    veri === null || cipler.length === 0
      ? undefined
      : {
          etiket: binaKod === '' ? metin.sik : metin.mekanlar,
          liste: cipler.map((m) => ({ id: m.kod, ad: m.ad, href: mahalAdresi(m.kod), secili: secili === m.kod, onClick: () => sec(m.kod, binaKod) })),
        }
  const atla =
    icerik === undefined || icerik.seritler.length === 0
      ? undefined
      : { etiket: metin.atla, liste: icerik.seritler.map((s) => ({ ad: s.ad, onClick: () => satiraIn(s.id) })) }

  const baslik = icerik === undefined ? metin.baslik : icerik.baslik
  const alt = icerik === undefined ? metin.alt : icerik.alt === '' ? undefined : icerik.alt
  const gorsel = icerik === undefined ? metin.gorsel : icerik.gorsel

  const kapak = (
    <div data-as="kim" className="min-w-0">
      <WelcomeGuide
        baslik={baslik}
        alt={alt}
        gorsel={gorsel}
        mahalEtiket={metin.etiket}
        mahaller={mahaller}
        mekanlar={mekanlar}
        atlaBicim="liste"
        atla={atla}
        mobil={mobil}
        sabitYol={mobil && (kisaYollar?.length ?? 0) > 0}
        kisaYollar={mobil ? kisaYollar : undefined}
      />
    </div>
  )

  if (veri === null || icerik === undefined) {
    return (
      <>
        {kapak}
        {nasil}
        {markalar}
        {genel}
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
            tumu={icerik.href === undefined ? undefined : { metin: metin.tumu, href: icerik.href, aria: metin.tumuAriaSablonu.split('{hedef}').join(serit.ad) }}
            kartlar={kartlar}
            metin={kartMetni}
            oklar={oklar}
            yerel={yerel}
          />,
        ]
  })

  const tumCozumMetni = metin.tumCozum.split('{ad}').join(icerik.ad)
  const tumCozumHedefi = seritler.length === 0 ? undefined : icerik.href

  return (
    <>
      {kapak}
      {seritler}
      {tumCozumHedefi === undefined ? null : (
        <div data-as="grup" className="flex min-w-0">
          <Button tur="cerceveli" href={tumCozumHedefi}>
            {tumCozumMetni}
          </Button>
        </div>
      )}
      {markalar}
      {nasil}
    </>
  )
}
