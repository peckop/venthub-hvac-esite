'use client'

import React from 'react'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { GuideCard } from '@/components/ds/home/GuideCard'
import { SearchBox, type SearchBoxSonuc } from '@/components/ds/navigation/SearchBox'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { Chip } from '@/components/ds/surface/Chip'
import { ChipRow } from '@/components/ds/surface/ChipRow'
import { VerdictBox } from '@/components/ds/surface/VerdictBox'
import { BM_SAYFA_KABI_SINIFI, bmMetinKur } from './bilgi-merkezi-ortak'

/**
 * Bilgi Merkezi liste sayfası gövdesi (TSR-169, şartname BM-6, BM-11, BM-15…BM-34, BM-38…BM-48, BM-61, BM-194; prototip `templates/bilgi-merkezi/BilgiMerkezi.dc.html`).
 * SAF SUNUM: yazı okuma, sıra (güncelleme tarihi, OPS hükmü 6), okuma süresi (`icerik_yazi.okuma_dk`, hükmü 2), adres (rota tablosu), üst veri ve rota bağlama çağıranın (ÜRÜN).
 *
 * İstemci dosyasıdır (arama ve konu çipi durumu): sözlük modülü içe alınmaz (INV-YENI-SITE-SOZLUK-3); her metin `metin` nesnesiyle gelir (anahtarlar `BM_LISTE_ANAHTARLARI`).
 * Yazı sırası çağıranın verdiği sıradır; konu çipleri yazıların ilk görünme sırasıyladır. Okuma süresi ve tarih hesaplanmaz: props ile gelir. Tarih okura görünmez (BM-56).
 *
 * BİLİNÇLİ FARKLAR:
 * - Öneri satırının alt satırı yalnız konu adıdır; prototipteki `r.raf + ' · ' + r.tur` ("… · undefined") kopyalanmadı (BM-22).
 * - Arama alanı başlık + kart özeti + konu adıdır; prototipin `tur`/`ilgili` alanları yok, "undefined" sözcüğü aranamaz (BM-23).
 * - Sonuçsuz sorguda SearchBox'ın ürün aramasına yazılmış "sonuç yok" paneli kapalıdır (`veriYok`); sayfadaki VerdictBox tek bildirimdir (BM-40).
 * Prototiple aynı (OPS hükmü 9, 10): h1 `mobil` almaz (telefonda da masaüstü boyu), SearchBox `mobil=false` sabit (tam ekran arama açılmaz).
 * EN kökü: yazı yoksa boş liste durumu çizilir (hükmü 1); sayfa açılır, noindex çağıranın.
 */

export interface BilgiMerkeziYazi {
  /** Yazı kodu (anahtar ve test kancası). */
  kimlik: string
  ad: string
  /** Kart özeti (`kart_ozeti_*`); boşsa kartta özet çizilmez. */
  ozet?: string
  /** Konu kodu (çip anahtarı, ör. `verimlilik`). */
  konu: string
  /** Konu görünen adı (`ds.raf-*`). */
  konuAd: string
  /** Okuma süresi, dakika (`okuma_dk`); verilmezse okuma satırı çizilmez. */
  okumaDk?: number
  /** Kart fotoğrafı; yoksa kart fotoğrafsız çizilir (kutu hiç yok). */
  gorsel?: string | null
  /** Rota tablosundan adres (`rotaAdresi('rehber', kod, dil)`). */
  href: string
}

export interface BilgiMerkeziGovdesiProps {
  dil: 'TR' | 'EN'
  /** Verilmezse kabuğun ölçü bağlamı (OlcuBaglam) kullanılır. */
  mobil?: boolean
  anasayfaHref: string
  /** Sözlük anahtarı → yazı (`BM_LISTE_ANAHTARLARI`); eksik anahtar `⟦anahtar⟧` çizilir. */
  metin: Readonly<Record<string, string>>
  /** SectionRail sözcükleri (`BM_SERIT_ANAHTARLARI`). */
  serit: Record<string, string>
  yazilar: readonly BilgiMerkeziYazi[]
}

const KAP_STILI: React.CSSProperties = { width: '100%', minWidth: 0, margin: '0 auto' }
const IZGARA_STILI: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'var(--izgara-rehber)', gap: 'var(--bosluk-16)', alignItems: 'stretch' }
const ONERI_SINIRI = 6

export function BilgiMerkeziGovdesi({ dil, mobil: mobilProp, anasayfaHref, metin, serit, yazilar }: BilgiMerkeziGovdesiProps) {
  const baglamMobil = React.useContext(OlcuBaglam)
  const mobil = mobilProp ?? baglamMobil
  const A = React.useMemo(() => bmMetinKur(metin), [metin])
  const [q, setQ] = React.useState('')
  const [acik, setAcik] = React.useState(false)
  const [konu, setKonu] = React.useState<string | null>(null)
  const yer = dil === 'EN' ? 'en-GB' : 'tr-TR'

  /* Konu çipleri: yazıların ilk görünme sırasıyla, tekil (BM-27, BM-30). */
  const konular = React.useMemo(() => {
    const goruldu = new Map<string, string>()
    for (const y of yazilar) if (y.konuAd !== '' && !goruldu.has(y.konu)) goruldu.set(y.konu, y.konuAd)
    return [...goruldu].map(([kod, ad]) => ({ kod, ad }))
  }, [yazilar])
  const seciliKonu = konu !== null && konular.some((k) => k.kod === konu) ? konu : null
  const sorgu = q.trim().toLocaleLowerCase(yer)
  const uyar = (y: BilgiMerkeziYazi): boolean => !sorgu || (y.ad + ' ' + (y.ozet ?? '') + ' ' + y.konuAd).toLocaleLowerCase(yer).includes(sorgu)
  const gorunen = yazilar.filter((y) => (seciliKonu === null || y.konu === seciliKonu) && uyar(y))
  const oneriler: SearchBoxSonuc[] = sorgu
    ? yazilar.filter(uyar).slice(0, ONERI_SINIRI).map((y) => ({ ad: y.ad, alt: y.konuAd, href: y.href }))
    : []

  // OPS 24 Aralık: ekranda prototipte ne yazıyorsa o (prototip `alt: A('tx.e_destekKisa')`, EN: "Product documents and datasheets."); `ds.bm-liste-alt` yalnız meta açıklamadadır.
  const altYazi = A('tx.e_destekKisa')
  const araYerTutucu = metin['ds.bm-ara'] ?? A('tx.e_destekAraPhN')
  const konum = [{ ad: A('tx.e_anasayfa'), href: anasayfaHref }, { ad: A('ds.rehberler') }]
  const seciliAd = seciliKonu !== null ? konular.find((k) => k.kod === seciliKonu)?.ad : undefined
  /* Durumlar (kural 14): yazı hiç yok (EN kökü dahil) ve süzgeçte sıfır. Yazıya özgü boş metin (`ds.bm-bos`) sözlüğe girene kadar mevcut eşleşme-yok çifti. */
  const hic = yazilar.length === 0
  const sifir = !hic && gorunen.length === 0
  const bosEtiket = hic && metin['ds.bm-bos'] !== undefined ? null : A('tx.e_esleYok')
  const bosGovde = hic && metin['ds.bm-bos'] !== undefined ? A('ds.bm-bos') : A('ds.arama-yok-yazim')

  return (
    <OlcuBaglam.Provider value={mobil}>
      <main id="icerik" data-tur="bilgi-merkezi" className={BM_SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
        <div className="mx-auto flex w-full max-w-icerik flex-col" style={{ gap: 'var(--sayfa-ara)' }}>
          <div style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))', marginBottom: 'calc(var(--kapak-ust) - var(--sayfa-ara))' }}>
            <SectionRail mobil={mobil} metin={serit} konum={konum} bolumler={[]} />
          </div>
          <div data-vh-bilgi="" data-mob={mobil ? '1' : '0'} data-screen-label="Bilgi Merkezi" lang={dil.toLowerCase()} className="flex flex-col" style={{ gap: 'var(--sayfa-ara)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}>
            <section style={{ ...KAP_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
              <PageTitle baslik={A('ds.rehberler')} alt={altYazi} />
              <SearchBox
                mobil={false}
                deger={q}
                onDeger={(v) => { setQ(v); setAcik(true) }}
                acik={acik}
                onAcik={setAcik}
                yerTutucu={araYerTutucu}
                gruplar={oneriler.length ? [{ seviye: 'urun-grubu', ad: A('ds.rehberler'), sonuclar: oneriler, sinir: ONERI_SINIRI }] : []}
                veriYok
                dil={dil}
                metin={metin}
              />
              <ChipRow etiket={A('ds.bm-konular')} {...(mobil ? {} : { style: { margin: 0, padding: 'var(--bosluk-4) 0' } /* URN-422 (26): masaüstünde yan negatif kenar yok; 18 px görünmez taşma */ })}>
                <Chip secili={seciliKonu === null} onClick={() => setKonu(null)}>{A('t.tumu')}</Chip>
                {konular.map((k) => (
                  <Chip key={k.kod} secili={seciliKonu === k.kod} onClick={() => setKonu(seciliKonu === k.kod ? null : k.kod)}>{k.ad}</Chip>
                ))}
              </ChipRow>
            </section>
            {gorunen.length > 0 ? (
              <section aria-label={seciliAd ?? A('ds.bm-tum-yazilar')} style={{ ...KAP_STILI, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
                <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{A('ds.bm-yazi-sayi', { n: gorunen.length })}</span>
                <div style={IZGARA_STILI}>
                  {gorunen.map((y) => (
                    <GuideCard
                      key={y.kimlik}
                      bicim="one"
                      tur={y.konuAd}
                      ad={y.ad}
                      ozet={y.ozet || undefined}
                      gorsel={y.gorsel}
                      okuma={y.okumaDk !== undefined ? A('ds.yazi-okuma', { n: y.okumaDk }) : undefined}
                      href={y.href}
                      dil={dil}
                    />
                  ))}
                </div>
              </section>
            ) : null}
            {hic || sifir ? (
              <div style={KAP_STILI}>
                <VerdictBox hal="bilgi" etiket={bosEtiket} dil={dil}>{bosGovde}</VerdictBox>
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </OlcuBaglam.Provider>
  )
}
