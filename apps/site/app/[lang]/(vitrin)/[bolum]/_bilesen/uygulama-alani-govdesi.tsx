'use client'

import React from 'react'
import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { PageCover } from '@/components/ds/cover/PageCover'
import { SpaceStory } from '@/components/ds/home/SpaceStory'
import { ApplicationSection, type ApplicationSectionProps } from '@/components/ds/listing/ApplicationSection'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukSerit } from '@/components/kabuk/kabuk-serit'
import { UA_SAYFA_KABI_SINIFI, uaMetinKur } from './uygulama-alanlari-ortak'

/**
 * Uygulama alanı sayfası gövdesi: BİNA TÜRÜ (5 sayfa) ve MEKÂN (10 sayfa) (TSR-168, şartname UA-60…UA-119; prototip `templates/uygulama-alani/UygulamaAlani.dc.html`).
 * SAF SUNUM: mahal/bölüm/seri okuma, adres (`rotaAdresi`), mekân izi (UA-65), üst veri ve rota bağlama çağıranın (ÜRÜN). Bu dosya yalnız düzen ve DS bileşeni çağrısıdır.
 *
 * İstemci dosyasıdır (ölçü bağlamı okunur): sözlük modülü içe alınmaz (INV-YENI-SITE-SOZLUK-3); metin `metin` nesnesiyle (`UA_ALAN_ANAHTARLARI`) gelir.
 *
 * Düzen (prototip D:16-27):
 *  - BİNA: hikâye yoksa `PageCover` (yalnız Konut), varsa `SpaceStory`; ardından "{ad}: havalandırılan mekânlar" bölümü (mekân kartları + "Teklif iste").
 *    Bina sayfasında ürün, seri kartı ve fiyat yoktur (UA-97).
 *  - MEKÂN: hikâye varsa `SpaceStory`, YOKSA HİÇBİRİ (prototipte kapak koşulu `!MH` mekânda hep yanlıştı); ardından ürün bölümleri (`ApplicationSection`).
 *    Hikâyesi olmayan altı mekânın (Yaşam ve çalışma alanı, Laboratuvar, Proses alanı, Kaplama hattı, Patlayıcı ortam, Otopark) sebebi VERİDİR: J'de `hikaye` alanı yok
 *    (UA-83); kod koşulu yanlış değil. `hikaye` prop'u verilirse gövde çizer (veri gelince ek iş yok).
 *
 * h1 (OPS kararı): görünüş prototiple aynıdır; her sayfanın İLK görünen başlığının etiketi h1 olur. Kapak varsa kapak (PageCover zaten h1), yoksa hikâye
 * başlığı, o da yoksa (mekân) ilk ürün bölümünün başlığı. Yeni görünür başlık uydurulmaz: hikâyesiz ve bölümsüz mekânda h1 çıkmaz (UA-133, raporda).
 *
 * Bina bölümü (UA-85/89/90, kabul turu A, OPS kararı: prototip esas): bölüm `width:100%` almaz; `margin:0 auto` ile sütun akışında içeriğe daralır ve ortalanır
 * (prototip Konut 584 px, Ofis 713 px) ve yan boşluk her ölçüde 40 px'tir (prototipte `--oluk` tanımsız; telefonda kartlar 263 px, x=56).
 *
 * BİLİNÇLİ FARK (OPS kararı): (2) Mekânda telefonda "‹ Uygulama alanları" geri bağlantısı kök adrese gider (prototipte `href:'#'`); konumun "Uygulama alanları" öğesi bağlantılıdır (prototipte düz metin).
 * (3) Mekân kartında odak halkası (focus-visible) vardır (prototipte yoktu, kural 8).
 */

export interface UygulamaAlaniHikayesi {
  /** Üst satır ("Ofis", "Fabrika"). */
  ust?: string
  baslik: string
  metin?: string
  /** Görsel adresi; yoksa kesik çizgili "Mekân fotoğrafı" kutusu. */
  gorsel?: string | null
  /** true ve görsel varsa tam sayfa kip; görsel yoksa normal kipe düşer. */
  tam?: boolean
}

export interface UygulamaAlaniMekanKarti {
  /** Mekân kodu (anahtar). */
  kimlik: string
  ad: string
  /** Mekânın kısa cümlesi (J `baslik`); yoksa alt satır çizilmez. */
  alt?: string
  /** Rota tablosundan adres (Sığınak için çağıranın seçtiği adres, UA-96). */
  href: string
}

export interface UygulamaAlaniBolumu {
  /** Bağlantıyla kaydırma hedefi (`alan-bölüm`, UA-99). */
  id: string
  baslik: string
  turler?: string[]
  seriler: ApplicationSectionProps['seriler']
}

export interface UygulamaAlaniGovdesiProps {
  dil: 'TR' | 'EN'
  tur: 'bina' | 'mekan'
  /** Bina ya da mekân adı (kapak h1, hikâye görsel alt yazısı, bölüm başlığı, konum). */
  ad: string
  /** Verilmezse kabuğun ölçü bağlamı (OlcuBaglam) kullanılır. */
  mobil?: boolean
  anasayfaHref: string
  /** `rotaAdresi('kok','uygulama-alanlari', dil)`: konum öğesi ve telefon geri bağlantısı. */
  kokHref: string
  /** Sözlük anahtarı → yazı (`UA_ALAN_ANAHTARLARI`); eksik anahtar `⟦anahtar⟧` çizilir. */
  metin: Readonly<Record<string, string>>
  /** SectionRail sözcükleri (`UA_SERIT_ANAHTARLARI`). */
  serit: Record<string, string>
  /** Hikâye verisi; yoksa bina kapak çizer, mekân hiçbir şey çizmez. */
  hikaye?: UygulamaAlaniHikayesi | null
  /** Yalnız bina: mekân kartları (J `mekanlar` sırası). Boşsa bölüm çizilmez. */
  mekanKartlari?: readonly UygulamaAlaniMekanKarti[]
  /** Yalnız bina: "Teklif iste" adresi (`rotaAdresi('sabit','teklif-iste')`, parametresiz). Verilmezse düğme çizilmez. */
  teklifHref?: string
  /** Yalnız mekân: ürün bölümleri, parça sırasıyla; serisi olmayan bölüm çizilmez (K7). */
  bolumler?: readonly UygulamaAlaniBolumu[]
}

const KAP_STILI: React.CSSProperties = { width: '100%', minWidth: 0, margin: '0 auto' }
const KART_IZGARASI: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,260px),1fr))', gap: 'var(--bosluk-14)' }
/** Mekân kartı (UA-90): kenar ve renk sınıfla, hover ve odak halkası değişkenlerle. DS'te karşılığı yok (tek kullanım, Design K27). */
const MEKAN_KARTI_SINIFI = 'flex items-center justify-between gap-bosluk-14 rounded-kart border border-border-hairline bg-surface-card py-bosluk-18 px-bosluk-20 text-text-strong no-underline hover:border-border-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-navy'

export function UygulamaAlaniGovdesi({ dil, tur, ad, mobil: mobilProp, anasayfaHref, kokHref, metin, serit, hikaye, mekanKartlari, teklifHref, bolumler }: UygulamaAlaniGovdesiProps) {
  const baglamMobil = React.useContext(OlcuBaglam)
  const mobil = mobilProp ?? baglamMobil
  const A = React.useMemo(() => uaMetinKur(metin), [metin])
  const bina = tur === 'bina'
  const kartlar = bina ? (mekanKartlari ?? []) : []
  const sirali = bina ? [] : (bolumler ?? []).filter((b) => b.seriler.length > 0)
  const konum = [{ ad: A('tx.e_anasayfa'), href: anasayfaHref }, { ad: A('ds.uygulama-alanlari'), href: kokHref }, { ad }]
  const geri = !bina && mobil ? { ad: A('ds.uygulama-alanlari'), href: kokHref } : undefined
  const kapak = bina && !hikaye
  const ilkBolumH1 = !bina && !hikaye
  const dilKodu = dil.toLowerCase()
  return (
    <main id="icerik" data-tur="uygulama-alani" className={UA_SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="mx-auto flex w-full max-w-icerik flex-col" style={{ gap: 'var(--bosluk-20)' }}>
        {/* 375'te +9 px üst boşluk (kabul turu A): KabukSerit telefonda geriyi başlığa bırakır, bölümü yoksa hiçbir şey çizmez; sarmalayıcı yine
            sütun boşluğunu tüketiyordu. Telefonda şerit çizilmez ama üst sayfa kaydı (geri) için KabukSerit yerinde kalır, sarmalayıcı yok. */}
        {mobil ? (
          <KabukSerit mobil={mobil} metin={serit} konum={konum} geri={geri} bolumler={[]} />
        ) : (
          <div style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))' }}>
            <KabukSerit mobil={mobil} metin={serit} konum={konum} geri={geri} bolumler={[]} />
          </div>
        )}
        <div data-vh-uygulama-alani="" data-mob={mobil ? '1' : '0'} lang={dilKodu} className="flex flex-col" style={{ gap: 'var(--sayfa-ara)', color: 'hsl(var(--text-strong))', paddingBottom: 'var(--bosluk-40)' }}>
          {kapak ? (
            <div style={KAP_STILI}>
              <PageCover seviye="uygulama-alani" baslik={ad} mobil={mobil} dil={dil} metin={metin} />
            </div>
          ) : null}
          {hikaye ? (
            <SpaceStory h1 tam={!!hikaye.tam} ust={hikaye.ust} baslik={hikaye.baslik} metin={hikaye.metin} gorsel={hikaye.gorsel} gorselAlt={ad} yerTutucu={A('ds.mekan-foto')} mobil={mobil} />
          ) : null}
          {bina && kartlar.length > 0 ? (
            <section data-screen-label="Bina türü · mekânlar" style={{ maxWidth: 1060, margin: '0 auto', boxSizing: 'border-box', padding: 'var(--bosluk-32) var(--bosluk-40) var(--bosluk-64)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-20)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--bosluk-12) var(--bosluk-24)' }}>
                <SectionHeading baslik={A('ds.bina-mekanlar', { ad })} mobil={mobil} />
                {teklifHref ? <Button tur="ana" href={teklifHref}>{A('t.teklif-iste')}</Button> : null}
              </div>
              <div style={KART_IZGARASI}>
                {kartlar.map((k) => (
                  <a key={k.kimlik} href={k.href} className={MEKAN_KARTI_SINIFI} style={{ minHeight: 'var(--hedef-min)' }}>
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}>
                      <b style={{ fontSize: 'var(--size-body)', fontFamily: 'var(--font-baslik)' }}>{k.ad}</b>
                      {k.alt ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>{k.alt}</span> : null}
                    </span>
                    <span aria-hidden="true" style={{ fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>→</span>
                  </a>
                ))}
              </div>
            </section>
          ) : null}
          {/* URN-406 madde 7a: bölüm kabı bina türünde (bölüm listesi boş) de çizilir. Prototip `UygulamaAlani.dc.html` `masa` / `mob` blokları `bolumler: []` iken bile
              boş kabı çizer ve sayfa sütun boşluğunu (`--sayfa-ara`) + üst 8 px'i tüketir (kabul ölçümü: tek alan sayfası 1366 -65, 375 -27). Kap boştur, erişilebilirlik ağacına bir şey eklemez. */}
          <div data-ua-bolumler="" style={{ ...KAP_STILI, marginTop: mobil ? 0 : 'var(--bosluk-8)', display: 'flex', flexDirection: 'column', gap: mobil ? 'var(--bosluk-28)' : 'var(--sayfa-ara)' }}>
            {sirali.map((b, i) => (
              <ApplicationSection key={b.id} id={b.id} h1={ilkBolumH1 && i === 0} baslik={b.baslik} turler={b.turler} seriler={b.seriler} mobil={mobil} metin={metin} dil={dil} />
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}
