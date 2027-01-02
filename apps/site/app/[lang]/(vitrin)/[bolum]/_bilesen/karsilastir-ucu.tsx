'use client'

import { useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { ListeBaglam } from '@/components/ds/shell/KiyasBaglam'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { KabukKiyasBaglam } from '@/components/kabuk/kiyas-saglayici'
import { ListePaneliBaglam } from '@/components/kabuk/liste-saglayici'
import type { KarsilastirEgrisi, KarsilastirModeli, KarsilastirVerisi } from '@/lib/katalog/sayfa/karsilastir'
import { KARSILASTIR_ADAY_EN_COK, skulerAyikla } from '@/lib/katalog/sayfa/karsilastir-sku'
import { kiyasDeposu } from '@/lib/teklif/kiyas-deposu'
import { egriHazirla } from './karsilastir-egri'
import { BOS_IHTIYAC, type EgriDurumu } from './karsilastir-egri-bolumu'
import { KarsilastirGovdesi, type KarsilastirMetin } from './karsilastir-govdesi'
import { doldur } from './karsilastir-metin'
import type { SeriSiradaProps } from './seri-sirada'

/**
 * Karşılaştır sayfasının istemci ucu (URN-270, KS-5, KS-6, KS-18, KS-19, KS-20): seçili modelleri belirler, verisini `/api/karsilastir`dan alır
 * ve Tasarım'ın sunum gövdesine (`KarsilastirGovdesi`) verir. `useSearchParams` yalnız burada, sayfa kendi `Suspense`'ini sarar (kural 5).
 *
 * Model seçimi: adreste `?skuler=A,B` (tepsinin "Kıyasla" bağlantısı `?m=` yazar; ikisi de okunur) varsa o, yoksa tarayıcıdaki kıyas listesi
 * (`vh-kiyas`, `lib/teklif/kiyas-deposu.ts`). Kaldır, Temizle ve öneriden ekleme kıyas deposunu GÜNCELLER (depo = ekranda görünen liste,
 * prototip `bildir`) ve liste adresten gelmişse adresi de yeniden yazar. Depo sunucuda ve ilk istemci çiziminde okunmadığı için o zamana
 * kadar "yükleniyor" çizilir (boş durum yanıp sönmez). Fan eğrileri (URN-447) tablo geldikten sonra ayrı istenir; düşerse tablo etkilenmez ve kıyas listesine dokunulmaz.
 */

export interface KarsilastirUcMetin {
  govde: KarsilastirMetin
  yukleniyor: string
  hata: string
  tekrar: string
  /** `ss.seri-git` ("{seri} serisi →"). */
  seriGit: string
  /** `ss.kiyas-oneri` ("{ad} ile aynı seriden bir model seçin:"). */
  oneriBaslik: string
  /** `t.teklif-listesine-ekle`: tablodaki "Ekle" eylemi (KS-14). */
  ekle: string
  /** `tx.e_listedeKN`: model zaten listedeyken aynı eylemin etiketi. */
  listede: string
  /** Sayfa sonu "Sırada ne var" bandı (KS-17; prototip `VHKatalog.sonraki('karsilastir')`: listeye ekle + ürünler). */
  sirada: {
    baslik: string
    basaDon: string
    /** `ss.listeye-ekle` (1 model). */
    ekleTekil: string
    /** `ss.secilenleri-ekle` (2+ model). */
    ekleCogul: string
    /** `ss.alt-ekle`. */
    altEkle: string
    /** `ss.urunler` (sondaki ok çizimde atılır). */
    urunler: string
    /** `ss.alt-urunler`. */
    altUrunler: string
  }
}

export interface KarsilastirUcProps {
  dil: 'tr' | 'en'
  metin: KarsilastirUcMetin
  adres: string
  anasayfaHref: string
  urunlereGit: { etiket: string; href: string }
}

/** Panel kipi (URN-327): aynı uç kabuğun sağdan açılan kıyas panelinde çizilir (bkz. `KarsilastirPaneliUcu`). */
export interface KarsilastirKatmani {
  /** Kapat: Esc, perde ve ✕ `Panel`dedir; burada "Geri dön", "Seçimi temizle" ve teklif listesine geçiş kapatır. */
  onKapat: () => void
  mobil: boolean
}

type Sonuc = { anahtar: string; durum: 'ok'; veri: KarsilastirVerisi } | { anahtar: string; durum: 'hata' }
type DepoYaz = (yeni: readonly string[], bilgi: Record<string, { tr: string | null; en: string | null; foto?: string }>) => void

/**
 * Modellerin fan eğrileri: yalnız henüz okunmamış modeller istenir (model kaldırınca yeniden istek atılmaz). Sonuç SKU'ya göre saklanır; yanıtta dönmeyen model
 * eğrisiz sayılır, aynı istek yinelenmez.
 */
function useEgriler(skuler: readonly string[], dil: 'tr' | 'en'): { durum: EgriDurumu; tekrar: () => void } {
  const [okunan, setOkunan] = useState<ReadonlyMap<string, KarsilastirEgrisi['kademeler']>>(() => new Map())
  const [dusen, setDusen] = useState<string | null>(null)
  const eksik = skuler.filter((sku) => !okunan.has(sku)).join(',')
  const hata = eksik !== '' && dusen === eksik
  useEffect(() => {
    if (eksik === '' || hata) return
    const iptal = new AbortController()
    fetch(`/api/karsilastir?skuler=${encodeURIComponent(eksik)}&lang=${dil}&parca=egri`, { signal: iptal.signal })
      .then(async (yanit) => {
        if (!yanit.ok) throw new Error(`durum ${yanit.status}`)
        const govde = (await yanit.json()) as { durum: string; egriler?: KarsilastirEgrisi[] }
        const egriler = govde.egriler
        if (govde.durum !== 'ok' || egriler === undefined) throw new Error('beklenmeyen yanıt')
        setOkunan((o) => new Map([...o, ...eksik.split(',').map((sku) => [sku, egriler.find((e) => e.sku === sku)?.kademeler ?? []] as const)]))
      })
      .catch(() => {
        if (!iptal.signal.aborted) setDusen(eksik)
      })
    return () => iptal.abort()
  }, [eksik, hata, dil])
  return { durum: hata ? { durum: 'hata' } : eksik === '' ? { durum: 'ok', kademeler: okunan } : { durum: 'yukleniyor' }, tekrar: () => setDusen(null) }
}

export function KarsilastirDurumu({ dil, metin, yukleniyor, onTekrar, katman = false }: { dil: 'TR' | 'EN'; metin: KarsilastirUcMetin; yukleniyor: boolean; onTekrar?: () => void; katman?: boolean }) {
  const icerik = yukleniyor ? (
    <span role="status" style={{ fontSize: 'var(--size-body-small)' }}>
      {metin.yukleniyor}
    </span>
  ) : (
    <div className="flex flex-col" style={{ gap: 'var(--bosluk-12)', maxWidth: 560 }}>
      <VerdictBox hal="yetmez" etiket={metin.hata} dil={dil}>
        {onTekrar === undefined ? null : (
          <Button tur="cerceveli" onClick={onTekrar}>
            {metin.tekrar}
          </Button>
        )}
      </VerdictBox>
    </div>
  )
  // Panel kipinde başlık, alt yazı ve kapatma `Panel`in üst satırındadır: sayfa başlığı ve ikinci `<main>` çizilmez.
  if (katman) return <div data-tur="karsilastir" data-katman="">{icerik}</div>
  return (
    /* URN-336: yükleniyorken içerik (tablo, eğriler) henüz yok; yer tutucu en az ekran boyunda durur, altbilgi yukarı çıkıp sonra inmez (CLS 0,469). */
    <main id="icerik" data-tur="karsilastir" data-yukleniyor={yukleniyor ? '' : undefined} className={`w-full px-bosluk-16 pb-block md:px-page${yukleniyor ? ' min-h-screen' : ''}`} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="flex flex-col" style={{ width: '100%', maxWidth: 1200, margin: '0 auto', gap: 'var(--bosluk-20)' }}>
        <PageTitle baslik={metin.govde.baslik} alt={metin.govde.alt} />
        {icerik}
      </div>
    </main>
  )
}

/**
 * Sayfa ucu: seçim adreste (`?skuler=`/`?m=`) ya da kendi kıyas deposundadır. Veri okuma ve çizim `KarsilastirCekirdegi`nde, panel ucuyla ortaktır.
 */
export function KarsilastirUcu(props: KarsilastirUcProps) {
  const params = useSearchParams()
  const [depo] = useState(() => kiyasDeposu())
  const depoAnahtar = useSyncExternalStore(
    depo.abone,
    () => depo.al().map((k) => k.sku).join(','),
    () => null,
  )
  const adresListe = skulerAyikla(params.get('skuler') ?? params.get('m'), KARSILASTIR_ADAY_EN_COK)
  const adrestenGeldi = adresListe.length > 0
  const liste = adrestenGeldi ? adresListe : depoAnahtar === null ? null : skulerAyikla(depoAnahtar, KARSILASTIR_ADAY_EN_COK)
  /** Yeni listeyi kıyas deposuna yazar (depo = görünen liste). */
  const depoyaYaz: DepoYaz = (yeni, bilgi) => {
    depo.temizle()
    for (const sku of yeni) {
      const b = bilgi[sku]
      depo.cevir(sku, b === undefined ? undefined : { adlar: { tr: b.tr, en: b.en }, ...(b.foto === undefined ? {} : { foto: b.foto }) })
    }
  }
  return <KarsilastirCekirdegi {...props} liste={liste} adrestenGeldi={adrestenGeldi} depoyaYaz={depoyaYaz} kiyasDolu={depoAnahtar !== null && depoAnahtar !== ''} />
}

/**
 * Panel ucu (URN-327, KP-8, KP-13): kabuğun kıyas paneli bunu çizer. Seçim YALNIZ kabuğun kıyas listesinden gelir (sayfanın kendi `?m=`/`?skuler=`
 * parametresi okunmaz, adres değişmez); kaldırma ve temizleme tepsiyle AYNI depoya yazılır (`KabukKiyasBaglam`), böylece panel ve tepsi eşzamanlı güncellenir.
 * Sayfa ucundan farkı: `useSearchParams` yok (sayfa Suspense'i gerekmez), "Geri dön", "Seçimi temizle" ve teklif listesine geçiş paneli kapatır.
 */
export function KarsilastirPaneliUcu({ onKapat, mobil, ...props }: KarsilastirUcProps & KarsilastirKatmani) {
  const kiyas = useContext(KabukKiyasBaglam)
  const liste = (kiyas?.ogeler ?? []).map((o) => o.sku)
  const depoyaYaz: DepoYaz = (yeni, bilgi) => {
    if (kiyas === null) return
    kiyas.temizle()
    for (const sku of yeni) {
      const b = bilgi[sku]
      kiyas.cevir(sku, b === undefined ? undefined : { adlar: { tr: b.tr, en: b.en }, ...(b.foto === undefined ? {} : { foto: b.foto }) })
    }
  }
  return <KarsilastirCekirdegi {...props} liste={liste} adrestenGeldi={false} depoyaYaz={depoyaYaz} kiyasDolu={liste.length > 0} katman={{ onKapat, mobil }} />
}

interface CekirdekProps extends KarsilastirUcProps {
  /** Kıyaslanacak kodlar; `null`: depo henüz okunmadı (yükleniyor). */
  liste: string[] | null
  /** Liste adresten geldiyse değişiklik adrese de yazılır (yalnız sayfa ucu). */
  adrestenGeldi: boolean
  depoyaYaz: DepoYaz
  /**
   * Kullanıcının kıyas listesi (depo) dolu mu. Prototip `VHKatalog.sonraki('karsilastir')` (katalog.js:788) "ekle" eylemini yalnız `V.kiyas.al()` doluysa
   * üretir; adresten (`?skuler=`) gelen ve depoyu hiç doldurmamış ziyaretçide sayfa sonunda "Seçilenleri teklif listesine ekle" yoktur (URN-387 K2).
   */
  kiyasDolu: boolean
  katman?: KarsilastirKatmani
}

function KarsilastirCekirdegi({ dil, metin, adres, anasayfaHref, urunlereGit, liste, adrestenGeldi, depoyaYaz, kiyasDolu, katman }: CekirdekProps) {
  const router = useRouter()
  const kabukListe = useContext(ListeBaglam)
  const panel = useContext(ListePaneliBaglam)
  const dilB = dil === 'en' ? 'EN' : 'TR'
  const [sonuc, setSonuc] = useState<Sonuc | null>(null)
  const [deneme, setDeneme] = useState(0)
  const anahtar = liste === null ? null : liste.join(',')
  const kat = katman !== undefined
  // Debi ve basınç burada tutulur: model kaldırılınca gövde yeniden kurulur, yazılan ihtiyaç kaybolmaz.
  const [ihtiyac, setIhtiyac] = useState(BOS_IHTIYAC)
  const kiyaslanan = sonuc !== null && sonuc.anahtar === anahtar && sonuc.durum === 'ok' && sonuc.veri.modeller.length >= 2 ? sonuc.veri.modeller.map((m) => m.sku) : []
  const egriler = useEgriler(kiyaslanan, dil)

  useEffect(() => {
    if (anahtar === null || anahtar === '') return
    const iptal = new AbortController()
    fetch(`/api/karsilastir?skuler=${encodeURIComponent(anahtar)}&lang=${dil}`, { signal: iptal.signal })
      .then(async (yanit) => {
        if (!yanit.ok) throw new Error(`durum ${yanit.status}`)
        const govde = (await yanit.json()) as { durum: string; veri?: KarsilastirVerisi }
        if (govde.durum !== 'ok' || govde.veri === undefined) throw new Error('beklenmeyen yanıt')
        setSonuc({ anahtar, durum: 'ok', veri: govde.veri })
      })
      .catch(() => {
        if (!iptal.signal.aborted) setSonuc({ anahtar, durum: 'hata' })
      })
    return () => iptal.abort()
  }, [anahtar, dil, deneme])

  if (liste === null) return <KarsilastirDurumu dil={dilB} metin={metin} yukleniyor katman={kat} />
  const guncel = anahtar === '' ? null : sonuc !== null && sonuc.anahtar === anahtar ? sonuc : undefined
  if (guncel === undefined) return <KarsilastirDurumu dil={dilB} metin={metin} yukleniyor katman={kat} />
  if (guncel !== null && guncel.durum === 'hata') {
    return (
      <KarsilastirDurumu
        dil={dilB}
        metin={metin}
        katman={kat}
        yukleniyor={false}
        onTekrar={() => {
          setSonuc(null)
          setDeneme((d) => d + 1)
        }}
      />
    )
  }

  const veri: KarsilastirVerisi | null = guncel === null ? null : guncel.veri
  const modeller = veri?.modeller ?? []
  const n = modeller.length

  /** Yeni listeyi kıyas deposuna yazar (depo = görünen liste) ve liste adresten geldiyse adresi de günceller. */
  const yaz: DepoYaz = (yeni, bilgi) => {
    depoyaYaz(yeni, bilgi)
    if (adrestenGeldi) router.replace(yeni.length === 0 ? adres : `${adres}?skuler=${yeni.map(encodeURIComponent).join(',')}`, { scroll: false })
  }
  const bilgiler = Object.fromEntries(modeller.map((m) => [m.sku, { tr: m.adlar.tr, en: m.adlar.en, ...(m.foto === undefined ? {} : { foto: m.foto }) }]))
  const gorunen = modeller.map((m) => m.sku)

  const kademeler = egriler.durum.durum === 'ok' ? egriler.durum.kademeler : undefined

  /* Teklif listesi (KS-14, KS-17):kabuğun liste bağlamı yoksa ekleme eylemleri çizilmez (ölü düğme olmaz). */
  const listeyeEkle = kabukListe?.ekle
  const listede = (m: KarsilastirModeli): boolean => (kabukListe?.adet(m.sku) ?? 0) > 0
  const modeliEkle = (m: KarsilastirModeli): void => {
    listeyeEkle?.({ sku: m.sku, adlar: m.adlar, adresler: m.adresler, ...(m.foto === undefined ? {} : { foto: m.foto }) })
  }
  const sonraki: SeriSiradaProps = {
    baslik: metin.sirada.baslik,
    durum: '',
    basaDon: metin.sirada.basaDon,
    satirBaslik: '',
    satirlar: [],
    eylemler: [
      ...(listeyeEkle === undefined || n === 0 || !kiyasDolu
        ? []
        : [
            {
              ad: (n > 1 ? metin.sirada.ekleCogul : metin.sirada.ekleTekil).replace(/\s*[→↑]\s*$/, ''),
              alt: metin.sirada.altEkle,
              onClick: () => {
                for (const m of modeller) if (!listede(m)) modeliEkle(m)
                panel.ayarla(true)
                katman?.onKapat()
              },
            },
          ]),
      { ad: metin.sirada.urunler.replace(/\s*[→↑]\s*$/, ''), alt: metin.sirada.altUrunler, href: urunlereGit.href },
    ],
  }

  return (
    <KarsilastirGovdesi
      dil={dilB}
      modelSayisi={n}
      anasayfaHref={anasayfaHref}
      metin={metin.govde}
      sonraki={sonraki}
      {...(katman === undefined ? {} : { katman: true, mobil: katman.mobil })}
      onGeri={() => {
        if (katman !== undefined) katman.onKapat()
        else if (window.history.length > 1) router.back()
        else router.push(urunlereGit.href)
      }}
      urunlereGit={urunlereGit}
      onTemizle={() => {
        yaz([], {})
        katman?.onKapat()
      }}
      {...(n === 1 && veri?.seri !== undefined
        ? { seriyeDon: { etiket: `← ${doldur(metin.seriGit, { seri: veri.seri.ad }).replace(/\s*→\s*$/, '')}`, href: veri.seri.href } }
        : {})}
      {...(n === 1 && veri !== null && veri.oneri.length > 0
        ? {
            oneri: {
              // Prototip Karsilastir.dc.html:68 (ad0): öneri başlığı markalı ad ("Vortice CA 150 MD ile…"), iki dilde aynı; liste adı (`adlar`) marka kuralını taşır.
              baslik: doldur(metin.oneriBaslik, { ad: modeller[0]?.adlar[dil] ?? modeller[0]?.ad ?? '' }),
              secenekler: veri.oneri.map((o) => ({
                etiket: `+ ${o.ad}${o.ozet === '' ? '' : ` · ${o.ozet}`}`,
                onClick: () => yaz([...gorunen, o.sku], { ...bilgiler, [o.sku]: { tr: o.adlar.tr, en: o.adlar.en } }),
              })),
            },
          }
        : {})}
      {...(n >= 2 && veri !== null
        ? {
            tablo: {
              kolonlar: modeller.map((m) => {
                const href = m.href
                return {
                  sku: m.sku,
                  ad: m.ad,
                  kisa: m.ad.split(' · ')[0] ?? m.ad,
                  ...(m.marka === undefined ? {} : { marka: m.marka }),
                  ...(m.foto === undefined ? {} : { foto: m.foto }),
                  ...(href === undefined ? {} : { onAc: () => router.push(href) }),
                  egrisiz: kademeler !== undefined && egriHazirla(kademeler.get(m.sku) ?? []).length === 0,
                  ...(listeyeEkle === undefined
                    ? {}
                    : {
                        liste: {
                          ad: listede(m) ? metin.listede : metin.ekle,
                          listede: listede(m),
                          onClick: () => {
                            if (!listede(m)) return modeliEkle(m)
                            panel.ayarla(true)
                            katman?.onKapat()
                          },
                        },
                      }),
                  onKaldir: () => yaz(gorunen.filter((s) => s !== m.sku), bilgiler),
                }
              }),
              satirlar: veri.satirlar,
              ...(veri.olcu === undefined ? {} : { olcu: veri.olcu }),
            },
            farkYok: veri.farkYok,
            egri: { durum: egriler.durum, onTekrar: egriler.tekrar, ihtiyac, onIhtiyac: setIhtiyac },
          }
        : {})}
    />
  )
}
