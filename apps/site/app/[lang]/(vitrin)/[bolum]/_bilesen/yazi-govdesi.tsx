'use client'

import React from 'react'
import { ArticleBody, type ArticleBlok } from '@/components/ds/content/ArticleBody'
import type { VhAdres } from '@/components/ds/content/satirIci'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { YaziBolumKarti } from '@/components/ds/content/YaziBolumKarti'
import { YaziKisaCevap } from '@/components/ds/content/YaziKisaCevap'
import { YaziKunye } from '@/components/ds/content/YaziKunye'
import { YaziYanListe } from '@/components/ds/content/YaziYanListe'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { Panel } from '@/components/ds/surface/Panel'
import { BM_SAYFA_KABI_SINIFI, bmMetinKur } from './bilgi-merkezi-ortak'
import { YaziKisaca, YaziOneCikanTablo, YaziSayfaSonu, yaziOneCikanTablo, type YaziSayfaSonuProps } from './yazi-blok-parcalari'
import { yaziGirisiniBol, yaziBolumOzeti, yaziOkunanAnahtari, yaziOkunanlariOku } from './yazi-ortak'
import { YaziSirada, type YaziSiradaProps } from './yazi-sirada'

/**
 * Bilgi Merkezi yazı sayfası iskeleti (TSR-169 parça 2, şartname BM-7, BM-9, BM-12, BM-13, BM-63…BM-80, BM-85, BM-86, BM-93…BM-95, BM-106…BM-124, BM-149, BM-191, BM-192; prototip `templates/yazi/Yazi.dc.html`, "D birleşik" görünüş).
 * SAF SUNUM: yazı okuma, `yaziGovdesiCoz` çıktısının bloklara bölünmesi, adres, `vh:` çözücü, okuma süresi, üst veri ve JSON-LD çağıranın (ÜRÜN). Bu dosya hesaplamaz: künye değerleri props'tur.
 *
 * İstemci dosyasıdır (yan liste takibi, panel, okundu kaydı, sesli okuma): sözlük modülü içe alınmaz (INV-YENI-SITE-SOZLUK-3); her metin `metin` nesnesiyle gelir (`YAZI_ISKELET_ANAHTARLARI`).
 * Parça 3 (gövde blokları): Kısaca, öne çıkan tablo (ilk tablolu bölümün ilk tablosu), SSS, kaynaklar, not ve "Sırada ne var?" veri proplarıyla doldurulur
 * (`yazi-blok-parcalari.tsx`, `yazi-sirada.tsx`); `kisacaYuva`, `tabloYuva`, `sonYuva` ek içerik içindir. Sayfa sırası: başlık, kısa cevap, giriş devamı, Kısaca, tablo, bölüm kartları | SSS, kaynaklar, not, NextSteps.
 *
 * BİLİNÇLİ FARKLAR:
 * - Girişin 3. ve sonraki cümleleri düşmez: kısa cevap kutusunda ilk iki cümle, kalanı kutudan sonra ayrı paragraf (OPS hükmü 11; prototipte kayıptı, BM-95).
 * - Bölümün tam metni panel kapalıyken de sunucu HTML'indedir: kartın `hidden` kabında (OPS hükmü 12); panel açılınca aynı bloklar panelde ikinci kez çizilir.
 * - Çizilmeyenler: cevap kutuları (`kutular`), seçim paneli (`kz.pSecim`), fan yasası kaydırıcısı (`kz.pYasa`) ve prototipte `kz.pSeriler` ile çizilen "yazıda geçen seriler" bloğu
 *   VERİ YOKTUR gerekçesiyle çizilmez: prototipte bu bloklar yazı kaydının `kesif` ve `kutular` alanlarına bağlı koşullu çizilir (Yazi.dc.html:18, :19, :26, :32), site yazı kayıtlarında
 *   (`KatalogYazi`, `icerik_yazi.govde`) bu alanlar bulunmaz; alan kayıtlara gelince bloklar çizilir. Bu satır bir tasarım ya da OPS hükmü değildir.
 *   Yazının ilgili serileri ayrıdır ve ÇİZİLİR: `aileler` karşılığı `rehberAileBaglari` ile `yaziSerileri` üzerinden panelde "İlgili ürünler" çipleri ve "Sırada ne var?" satırları olur.
 *   Diğer çizilmeyenler (veri yok ya da OPS hükmü; her biri ayrı gerekçeyle): adım şeridi,şema yer tutucusu, bölüm sonu eylemi, kapak (hükmü 17), ilgili yazılar (hükmü 14).
 * - Telefonda yan liste, sayaç ve dolu "Teklif iste" yoktur (hükmü 21); yol bilgisi konum şeridindedir. Kaydırma takibinde bölüm kartları yalnız ilk çizimde bulunur (prototipin 800 ms yeniden arama döngüsü yok: kartlar sunucuda gelir).
 * - Yazı metni yalnız TR: `lang="tr"` sabit; EN sayfada üstte dil notu.
 */

export interface YaziBolumu {
  /** Sayfa içi bağ (`yaziGovdesiCoz` kimliği: 'b0', 'b1'…). */
  id: string
  ad: string
  bloklar: ArticleBlok[]
  /** Kart özeti; verilmezse bölümün ilk paragrafının ilk cümlesinden türetilir (BM-110). */
  ozet?: string
}

export interface YaziGovdesiProps {
  dil: 'TR' | 'EN'
  /** Verilmezse kabuğun ölçü bağlamı (OlcuBaglam) kullanılır. */
  mobil?: boolean
  anasayfaHref: string
  /** Bilgi Merkezi liste adresi (konum şeridi ve geri bağı). */
  kokHref: string
  /** Yazı kodu (okundu kaydı anahtarı). */
  kod: string
  /** h1: yazı başlığı olduğu gibi (`baslik_tr`). */
  ad: string
  /** Başlık üstü etiket (konu adı); boşsa çizilmez. */
  konuAd?: string
  /** Sözlük anahtarı → yazı (`YAZI_ISKELET_ANAHTARLARI`); eksik anahtar `⟦anahtar⟧` çizilir. */
  metin: Readonly<Record<string, string>>
  /** SectionRail sözcükleri (`YAZI_SERIT_ANAHTARLARI`). */
  serit: Record<string, string>
  /** Giriş paragrafları (`giris` parçasının `p` blokları, işaretlemeli). */
  giris: readonly string[]
  bolumler: readonly YaziBolumu[]
  /** Künye (BM-80): her biri verilirse çizilir; değerler tek kaynaktan (`okuma_dk` vb.), burada hesaplanmaz. */
  kisaSn?: number
  tamamiDk?: number
  kaynakSayisi?: number
  /** "Teklif iste" adresi (yalnız masaüstü yan listede). */
  teklifHref?: string
  /** `vh:` bağlantı adresleri (çözücü Ürün'ün); bulunamayan bağlantı düz yazı kalır. */
  vhAdres?: VhAdres
  satirBaglari?: Record<string, string>
  /** Panelde bölüm sonunda "İlgili ürünler" çipleri. */
  ilgili?: ReadonlyArray<{ ad: string; href?: string }>
  /** Telefon konum şeridine eklenen bölümler ("Sık sorulan sorular", "Kaynaklar"; id'leri sayfada bulunmalı). */
  ekBolumler?: ReadonlyArray<{ id: string; ad: string }>
  /** "Kısaca" maddeleri (`yaziGovdesiCoz` `kisaca` bloğunun `li` öğeleri); yoksa kutu çizilmez (BM-97). */
  kisaca?: ReadonlyArray<{ x: string }>
  /** SSS (`sss` parçasının `sorular`ı), kaynaklar (`kaynaklar` parçasının blokları), not (`not` parçasının blokları): OPS hükmü 16, gövdedeki Markdown tek kaynak. */
  sss?: YaziSayfaSonuProps['sss']
  kaynaklar?: YaziSayfaSonuProps['kaynaklar']
  not?: YaziSayfaSonuProps['not']
  /** Sayfa sonu bandı verisi (`ss.*` metinleri yazı olarak); verilmezse çizilmez. */
  sirada?: YaziSiradaProps
  /** Parça 2 yuvaları (ek içerik için; veri propları yerine kullanılabilir). */
  kisacaYuva?: React.ReactNode
  tabloYuva?: React.ReactNode
  sonYuva?: React.ReactNode
}

const OKUNAN_OLAYI = 'vh-yazi-okunan'
const VURGU_SURESI = 2200
const KAYDIRMA_PAYI = 160
const CIZGI_ORANI = 0.4
const AYNI_SATIR_TOLERANSI = 8

function bolumNo(i: number): string {
  return String(i + 1).padStart(2, '0')
}

export function YaziGovdesi({
  dil, mobil: mobilProp, anasayfaHref, kokHref, kod, ad, konuAd, metin, serit, giris, bolumler,
  kisaSn, tamamiDk, kaynakSayisi, teklifHref, vhAdres, satirBaglari, ilgili = [], ekBolumler = [],
  kisaca, sss, kaynaklar, not, sirada, kisacaYuva, tabloYuva, sonYuva,
}: YaziGovdesiProps) {
  const baglamMobil = React.useContext(OlcuBaglam)
  const mobil = mobilProp ?? baglamMobil
  const A = React.useMemo(() => bmMetinKur(metin), [metin])
  const [panel, setPanel] = React.useState<string | null>(null)
  const [hedef, setHedef] = React.useState<string | null>(null)
  const [gorunen, setGorunen] = React.useState<readonly string[]>([])
  const vurguZamani = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const idler = React.useMemo(() => bolumler.map((b) => b.id), [bolumler])
  const anahtar = yaziOkunanAnahtari(kod)
  const abone = React.useCallback((cb: () => void) => {
    window.addEventListener('storage', cb)
    window.addEventListener(OKUNAN_OLAYI, cb)
    return () => { window.removeEventListener('storage', cb); window.removeEventListener(OKUNAN_OLAYI, cb) }
  }, [])
  const kayit = React.useSyncExternalStore(
    abone,
    () => { try { return window.localStorage.getItem(anahtar) ?? '' } catch { return '' } },
    () => '',
  )
  const okunan = React.useMemo(() => yaziOkunanlariOku(kayit, idler), [kayit, idler])

  const yaz = (liste: string[] | null) => {
    try {
      if (liste === null) window.localStorage.removeItem(anahtar)
      else window.localStorage.setItem(anahtar, JSON.stringify(liste))
    } catch { /* depolama kapalı: işaret kalıcı olmaz */ }
    window.dispatchEvent(new Event(OKUNAN_OLAYI))
  }
  const ac = (id: string) => {
    setPanel(id)
    if (!okunan.includes(id)) yaz([...okunan, id])
  }

  /* İçindekiler takibi (BM-72): ekranın üst %40 çizgisindeki bölüm kartı; aynı satırdaki kartlar birlikte işaretlenir. */
  React.useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const kartlar = idler.map((id) => document.getElementById(id)).filter((x): x is HTMLElement => x !== null)
    if (!kartlar.length) return
    const io = new IntersectionObserver(() => {
      const cizgi = window.innerHeight * CIZGI_ORANI
      const ustler = kartlar.map((k) => [k, k.getBoundingClientRect().top] as const).filter(([, y]) => y <= cizgi)
      if (!ustler.length) return
      const enAlt = Math.max(...ustler.map(([, y]) => y))
      setGorunen(ustler.filter(([, y]) => Math.abs(y - enAlt) < AYNI_SATIR_TOLERANSI).map(([k]) => k.id))
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] })
    kartlar.forEach((k) => io.observe(k))
    return () => io.disconnect()
  }, [idler])
  React.useEffect(() => () => { if (vurguZamani.current) clearTimeout(vurguZamani.current) }, [])

  const kartaGit = (id: string) => {
    setHedef(id)
    const d = document.getElementById(id)
    if (d) window.scrollBy({ top: d.getBoundingClientRect().top - KAYDIRMA_PAYI, behavior: 'smooth' })
    if (vurguZamani.current) clearTimeout(vurguZamani.current)
    vurguZamani.current = setTimeout(() => setHedef(null), VURGU_SURESI)
  }

  const paneliIndeksi = panel ? bolumler.findIndex((b) => b.id === panel) : -1
  const panelBolumu = paneliIndeksi >= 0 ? bolumler[paneliIndeksi] : undefined
  const sonraki = paneliIndeksi >= 0 ? bolumler[paneliIndeksi + 1] : undefined
  const etkin = panel ?? hedef ?? gorunen[0] ?? null

  const g = React.useMemo(() => yaziGirisiniBol(giris), [giris])
  const oneCikan = React.useMemo(() => yaziOneCikanTablo(bolumler), [bolumler])
  const kisaVar = bolumler.length > 0 && g.cevap !== ''
  /* Kısa cevap kutusu çizilmiyorsa (bölümsüz yazı) girişin TAMAMI düz paragraf olarak çizilir; ilk iki cümle kaybolmaz (OPS hükmü 11). */
  const devam: readonly string[] = kisaVar ? g.kalan : giris.filter((x) => x.trim() !== '')
  const konum = [{ ad: A('tx.e_anasayfa'), href: anasayfaHref }, { ad: A('ds.rehberler'), href: kokHref }, { ad }]
  const railBolumleri = mobil ? [...bolumler.map((b) => ({ id: b.id, ad: b.ad })), ...ekBolumler.map((b) => ({ id: b.id, ad: b.ad }))] : []
  const kunye = [
    kisaSn !== undefined ? A('ds.yazi-kisa-sn', { n: kisaSn }) : null,
    tamamiDk !== undefined ? A('ds.yazi-tamami-dk', { n: tamamiDk }) : null,
    kaynakSayisi !== undefined ? A('ds.yazi-kaynak-n', { n: kaynakSayisi }) : null,
  ]
  const panelBloklari: ArticleBlok[] = panelBolumu ? [...panelBolumu.bloklar, ...(ilgili.length ? [{ t: 'bag' }] : [])] : []
  const govdeCiz = (bloklar: ArticleBlok[]) => (
    <ArticleBody bloklar={bloklar} metin={metin} vhAdres={vhAdres} satirBaglari={satirBaglari} ilgili={ilgili.map((i) => ({ ad: i.ad, href: i.href }))} ilgiliBaslik={A('ds.yazi-ilgili')} mobil={mobil} />
  )

  return (
    <OlcuBaglam.Provider value={mobil}>
      <main id="icerik" data-tur="yazi" className={BM_SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
        {/* BM (TSR-204, 1366): prototipte konum şeridi ile yazı arası 20 px (içerik kabı üst boşluğu); yeni `--bolum-ara` 56 kullanıyordu, h1 +36 px aşağıdaydı. Telefonda prototip 10 px (h1 y168; yeni 56 ile y214 idi). */}
        <div className="mx-auto flex w-full max-w-icerik flex-col" style={{ gap: mobil ? 'var(--bosluk-10)' : 'var(--bosluk-20)' }}>
          <div style={{ width: '100%', minWidth: 0, margin: '0 auto', marginTop: 'calc(-1 * var(--kapak-ust))' }}>
            <SectionRail
              mobil={mobil}
              metin={serit}
              konum={konum}
              sayfaAdi={ad}
              geri={{ ad: A('ds.rehberler'), href: kokHref }}
              bolumler={railBolumleri}
            />
          </div>
          <article data-vh-yazi="" data-screen-label="Yazı" data-mob={mobil ? '1' : '0'} lang="tr" style={{ boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ara, var(--bosluk-40))', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}>
            {dil === 'EN' ? <p lang="en" role="note" style={{ margin: '0 0 var(--bosluk-16)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{A('ds.yazi-yalniz-tr')}</p> : null}
            <div style={{ display: 'flex', gap: 'var(--bosluk-40)', alignItems: 'flex-start' }}>
              {!mobil && bolumler.length > 0 ? (
                <YaziYanListe
                  baslik={A('ds.yazi-icindekiler')}
                  ogeler={bolumler.map((b, i) => ({ id: b.id, no: bolumNo(i), ad: b.ad, okundu: okunan.includes(b.id) }))}
                  etkin={etkin}
                  onGit={kartaGit}
                  sayac={okunan.length ? A('ds.yazi-okundu-n', { n: okunan.length, t: bolumler.length }) : undefined}
                  sifirla={okunan.length ? { ad: A('ds.kesif-sifirla'), onClick: () => yaz(null) } : undefined}
                  okunduEtiket={A('ds.yazi-okundu')}
                  eylem={teklifHref ? { ad: A('t.teklif-iste'), href: teklifHref } : undefined}
                />
              ) : null}
              <div data-vh-yazi-pano="" style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-32)' }}>
                <header style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', maxWidth: 'var(--yazi-okuma)' }}>
                  {konuAd ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 'var(--weight-overline)', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{konuAd}</span> : null}
                  <PageTitle baslik={ad} mobil={mobil} />
                  <YaziKunye ciplar={kunye} />
                </header>
                {kisaVar ? (
                  <YaziKisaCevap
                    etiket={A('ds.yazi-hizli')}
                    cevap={g.cevap}
                    cevapAlt={g.cevapAlt || undefined}
                    okunacak={g.okunacak}
                    dinle={A('ds.kesif-dinle')}
                    durdur={A('ds.kesif-durdur')}
                    destekYok={A('ds.kesif-dinle-yok')}
                    dil="TR"
                    mobil={mobil}
                  />
                ) : null}
                {devam.length ? (
                  <div data-vh-giris-devam="" style={{ maxWidth: 'var(--yazi-okuma)' }}>
                    <ArticleBody bloklar={devam.map((x) => ({ t: 'p', x }))} vhAdres={vhAdres} mobil={mobil} />
                  </div>
                ) : null}
                {kisaca ? <YaziKisaca baslik={A('ds.yazi-kisaca')} maddeler={kisaca} mobil={mobil} /> : null}
                {kisacaYuva}
                {oneCikan ? <YaziOneCikanTablo bolumAd={oneCikan.bolumAd} blok={oneCikan.blok} satirBaglari={satirBaglari} vhAdres={vhAdres} metin={metin} mobil={mobil} /> : null}
                {tabloYuva}
                {bolumler.length ? (
                  <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
                    <SectionHeading baslik={A('ds.yazi-bolumler')} alt={A('ds.yazi-bolum-alt')} seviye={2} mobil={mobil} />
                    <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-yazi-bolum)', gridAutoFlow: 'dense', gap: 'var(--bosluk-12)', alignItems: 'stretch' }}>
                      {bolumler.map((b, i) => (
                        <YaziBolumKarti
                          key={b.id}
                          id={b.id}
                          no={bolumNo(i)}
                          ad={b.ad}
                          ozet={b.ozet ?? (yaziBolumOzeti(b.bloklar) || undefined)}
                          devam={A('ds.yazi-devami')}
                          onAc={() => ac(b.id)}
                          vurgu={hedef === b.id}
                          mobil={mobil}
                        >
                          {govdeCiz(b.bloklar)}
                        </YaziBolumKarti>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>
            </div>
            <YaziSayfaSonu sssBaslik={A('tx.e_sss')} sss={sss} kaynakBaslik={A('ds.yazi-kaynaklar')} kaynaklar={kaynaklar} notEtiketi={A('ds.yazi-not')} not={not} vhAdres={vhAdres} metin={metin} mobil={mobil} />
            {sirada ? <YaziSirada {...sirada} /> : null}
            {sonYuva}
          </article>
        </div>
      </main>
      <Panel
        acik={panelBolumu !== undefined}
        onKapat={() => setPanel(null)}
        baslik={panelBolumu ? bolumNo(paneliIndeksi) + ' · ' + panelBolumu.ad : ''}
        mobil={mobil}
        metin={metin}
        eylemler={{
          ana: sonraki ? { ad: A('ds.yazi-sonraki', { ad: sonraki.ad }), onClick: () => ac(sonraki.id) } : { ad: A('ds.yazi-kapat'), onClick: () => setPanel(null) },
          ikincil: sonraki ? { ad: A('ds.yazi-kapat'), onClick: () => setPanel(null) } : undefined,
        }}
      >
        {panelBolumu ? govdeCiz(panelBloklari) : null}
      </Panel>
    </OlcuBaglam.Provider>
  )
}
