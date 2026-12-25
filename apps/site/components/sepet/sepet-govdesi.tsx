'use client'

import { useContext, useEffect, useState, type CSSProperties } from 'react'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { formatPrice } from '@/components/ds/data/bicim'
import { QuantityStepper } from '@/components/ds/data/QuantityStepper'
import { PhotoStage } from '@/components/ds/photo/PhotoStage'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import type { QuotePanelUrun } from '@/components/ds/shell/QuotePanel'
import { Card } from '@/components/ds/surface/Card'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'
import { sepetMetni, seritMetni, type SepetMetni } from './metin'

/**
 * SEPET sayfasının gövdesi (URN-353, şartname SE-1..SE-22; prototip `templates/sepet/Sepet.dc.html`). Sepet = kabuğun teklif listesidir
 * (`KabukListeBaglam`, tek depo): burada yapılan adet ve kaldır işlemi paneli de günceller. Sunucu ve ilk istemci çizimi boş listedir; liste
 * tarayıcıda okununca dolar, o ana dek "Sepetiniz boş." DEĞİL yer tutucu çizilir (boş durum yanıp sönmez).
 *
 * KİP: `kip` sayfanın sunucuda okuduğu satış kipidir (`lib/kip/satis-kipi.ts`); burada okunmaz. Teklif kipinde (bugün) başlık "Teklif listesi",
 * ana düğme "Teklif iste", özet notu "teklifle çalışıyor". Satış kipinde "Sepet" ve "Siparişi tamamla →" (ödeme sayfasına BAĞLANTI: bu ekran
 * ödeme isteği, sipariş ya da tahsilat üretmez). Teklif bayraklı kalemler (`teklifSkulari`, SE-17/18) satış kipinde sepete değil ayrı "Teklif listesi"
 * bölümüne düşer; teklif kipinde bu ayrım yoktur (prototip VRP-33).
 *
 * FİYAT: birim fiyat kalemin `fiyat` alanındadır (kabuk listesi bugün fiyat taşımaz: her satır "Fiyat sorulur", ara toplam yalnız fiyatlı satırlardan).
 * Fiyatsız kalem sayısı n ≥ 1 iken toplamın hemen altında uyarı çizilir (TASARIM + OPS kararı 22 Aralık; SE-10). Sipariş engeli ödeme kuralıdır, burada değil.
 * Kupon sepette YOKTUR (SE-19: kupon ödeme adım 4'tedir).
 */
export interface SepetAdresleri {
  anasayfa: string
  /** Ürün grupları (`rotaAdresi('kok','urunler')`). */
  urunler: string
  /** Teklif iste sayfası; teklif kipinde ana düğmenin hedefi. */
  teklifIste: string
  /** Ödeme sayfası; yalnız satış kipinde kullanılır. Yoksa "Siparişi tamamla" pasif çizilir. */
  odeme: string | null
}

export interface SepetGovdesiProps {
  kip: 'teklif' | 'satis'
  dil: 'tr' | 'en'
  metin: SepetMetni
  adresler: SepetAdresleri
  /** Satış kipinde sepete değil teklif listesine düşen kalem kodları (SE-17/18). */
  teklifSkulari?: ReadonlySet<string>
}

// Sayfa kabı sınıfı `liste-bolumleri.tsx`'tekiyle aynıdır; o dosya sözlüğe ulaştığı için istemci dosyasında yinelenir (INV-YENI-SITE-SOZLUK-3).
const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-block md:px-page md:pb-bosluk-40'
const KAP_STILI: CSSProperties = { width: '100%', maxWidth: 'var(--icerik-max)', minWidth: 0, margin: '0 auto' }
const BOS_LISTE: readonly QuotePanelUrun[] = []
const AD_STILI: CSSProperties = { fontWeight: 600, lineHeight: 1.35, color: 'hsl(var(--text-strong))', overflowWrap: 'anywhere' }

function SatirKarti({
  urun,
  satir,
  mobil,
}: {
  urun: QuotePanelUrun
  satir: { tutar?: string; fiyatsiz: boolean; metin: SepetMetni; alt: string; adres?: string | undefined; ac: () => void; adetYaz: (adet: number) => void; sil: () => void; bolum: 'sepet' | 'teklif' }
  mobil: boolean
}) {
  const M = (anahtar: string) => sepetMetni(satir.metin, anahtar)
  return (
    <div
      role="listitem"
      {...(satir.bolum === 'sepet' ? { 'data-sepet-satir': '' } : { 'data-sepet-teklif-satir': '' })}
      style={{
        display: 'grid',
        gridTemplateColumns: satir.tutar === undefined ? 'var(--bosluk-56) minmax(0,1fr)' : 'var(--bosluk-56) minmax(0,1fr) auto',
        gap: 'var(--bosluk-12) var(--bosluk-16)',
        alignItems: 'center',
        padding: 'var(--bosluk-12) 0',
        borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))',
      }}
    >
      <PhotoStage src={urun.foto ?? null} alt={urun.ad} boy="satir" genislik="56px" yukseklik={48} mobil={mobil} bos />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}>
        {satir.adres === undefined ? (
          <button type="button" onClick={satir.ac} style={{ ...AD_STILI, appearance: 'none', background: 'none', border: 0, padding: 0, margin: 0, textAlign: 'start', cursor: 'pointer', font: 'inherit' }}>
            {urun.ad}
          </button>
        ) : (
          // Prototip Sepet.dc.html satır 18 ve 23: ürün adı bağlantıdır (fotoğraf bağlı değildir). Düz sol tık sayfa içi geçiştir (kabuk paneli kapanır, `onAc`);
          // değiştirici tuşlu ve orta tık tarayıcıya kalır (yeni sekmede açılır).
          <a
            href={satir.adres}
            onClick={(e) => {
              if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
              e.preventDefault()
              satir.ac()
            }}
            style={{ ...AD_STILI, textDecoration: 'none' }}
          >
            {urun.ad}
          </a>
        )}
        <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{satir.alt}</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-16)', paddingTop: 'var(--bosluk-4)' }}>
          <QuantityStepper
            deger={urun.adet}
            onDegisim={satir.adetYaz}
            etiket={M('tx.e_adetKN')}
            ad={urun.ad}
            metin={{ 't.adedi-azalt': M('t.adedi-azalt'), 't.adedi-artir': M('t.adedi-artir') }}
          />
          <Button tur="baglanti" onClick={satir.sil} aria-label={`${M('sp.kaldir')} · ${urun.ad}`}>
            {M('sp.kaldir')}
          </Button>
        </div>
      </div>
      {satir.tutar === undefined ? null : (
        <span
          data-sepet-tutar={satir.fiyatsiz ? 'fiyatsiz' : ''}
          style={{
            fontWeight: satir.fiyatsiz ? 400 : 700,
            color: satir.fiyatsiz ? 'hsl(var(--text-body))' : undefined,
            textAlign: 'end',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
          }}
        >
          {satir.tutar}
        </span>
      )}
    </div>
  )
}

export function SepetGovdesi({ kip, dil, metin, adresler, teklifSkulari }: SepetGovdesiProps) {
  const liste = useContext(KabukListeBaglam)
  const mobil = useContext(OlcuBaglam)
  // Liste tarayıcıda okunur: sunucu ve ilk çizim boştur. Boş durum, depo okunduktan SONRA (bir sonraki görev) çizilir.
  const [hazir, setHazir] = useState(false)
  useEffect(() => {
    const zamanlayici = setTimeout(() => setHazir(true), 0)
    return () => clearTimeout(zamanlayici)
  }, [])

  const M = (anahtar: string, degerler?: Readonly<Record<string, string | number>>) => sepetMetni(metin, anahtar, degerler)
  const teklifKipi = kip !== 'satis'
  const yerel = dil === 'en' ? 'en-US' : 'tr-TR'
  const para = (tutar: number) => formatPrice(Math.round(tutar * 100) / 100, yerel)

  const tum = liste?.urunler ?? BOS_LISTE
  // Teklif kipinde bütün kalemler listededir; satış kipinde teklif bayraklılar ayrı bölüme düşer (prototip VRP-33 Ö3).
  const teklifBayrakli = (u: QuotePanelUrun) => !teklifKipi && teklifSkulari?.has(u.sku) === true
  const sepetKalemleri = tum.filter((u) => !teklifBayrakli(u))
  const teklifKalemleri = tum.filter(teklifBayrakli)
  const adetToplami = sepetKalemleri.reduce((a, u) => a + (u.adet || 1), 0)
  const fiyatli = (u: QuotePanelUrun): u is QuotePanelUrun & { fiyat: number } => typeof u.fiyat === 'number'
  const araToplam = sepetKalemleri.filter(fiyatli).reduce((a, u) => a + u.fiyat * (u.adet || 1), 0)
  const fiyatsizSayi = sepetKalemleri.filter((u) => !fiyatli(u)).length

  const baslik = teklifKipi ? M('sp.baslik-teklif') : M('sp.baslik')
  const bos = tum.length === 0
  const konum = [{ ad: M('tx.e_anasayfa'), href: adresler.anasayfa }, { ad: baslik }]

  const satirIslemleri = (u: QuotePanelUrun) => ({
    adres: liste?.urunAdresi?.(u.sku),
    ac: () => liste?.onAc(u.sku),
    adetYaz: (adet: number) => liste?.onAdet(u.sku, adet),
    sil: () => liste?.onSil(u.sku),
  })

  return (
    <main id="icerik" data-tur="sepet" data-kip={teklifKipi ? 'teklif' : 'satis'} className={SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="flex flex-col" style={{ gap: 'var(--bosluk-24)', ...(mobil ? {} : { paddingBottom: 'var(--bosluk-44)' }) }}>
        {mobil ? null : (
          <div style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))' }}>
            <SectionRail mobil={mobil} metin={seritMetni(metin)} konum={konum} bolumler={[]} />
          </div>
        )}
        <div
          data-vh-sepet=""
          lang={dil}
          className="flex flex-col"
          style={{ ...KAP_STILI, gap: 'var(--bosluk-24)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}
        >
          <PageTitle mobil={mobil} baslik={baslik} alt={M('sp.alt', { n: sepetKalemleri.length, adet: adetToplami })} />

          {!hazir ? (
            <div aria-hidden="true" data-sepet-yukleniyor="" style={{ minHeight: 'var(--bosluk-56)' }} />
          ) : bos ? (
            <Card dolgu="var(--space-block)">
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-12)' }}>
                <span style={{ fontSize: 'var(--size-body)' }}>{M('sp.bos')}</span>
                <Button tur="cerceveli" href={adresler.urunler}>
                  {M('hs.gruplara')}
                </Button>
              </div>
            </Card>
          ) : null}

          {hazir && sepetKalemleri.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-24)', alignItems: 'flex-start' }}>
              <div style={{ flex: '999 1 560px', minWidth: 0 }}>
                <Card>
                  {/* Başlık sırası: "Sipariş özeti" h3'tür (SE-11, prototip); h1'den sonra h2 yoksa axe heading-order bozulur. Görünmeyen h2 listeyi adlandırır. */}
                  <h2 className="sr-only">{baslik}</h2>
                  <div role="list" aria-label={baslik} style={{ display: 'flex', flexDirection: 'column' }}>
                    {sepetKalemleri.map((u) => (
                      <SatirKarti
                        key={u.sku}
                        urun={u}
                        mobil={mobil}
                        satir={{
                          ...satirIslemleri(u),
                          metin,
                          bolum: 'sepet',
                          fiyatsiz: !fiyatli(u),
                          alt: (u.kod ?? u.sku) + (fiyatli(u) ? ` · ${para(u.fiyat)}` : ''),
                          tutar: fiyatli(u) ? para(u.fiyat * (u.adet || 1)) : M('sp.fiyat-sorulur'),
                        }}
                      />
                    ))}
                  </div>
                </Card>
              </div>
              <div style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
                <Card>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
                    <SectionHeading seviye={3} baslik={M('ck.ozet')} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-12)', fontSize: 'var(--size-body)' }}>
                      <span>{M('ck.ara')}</span>
                      <span data-sepet-ara="" style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {para(araToplam)}
                      </span>
                    </div>
                    {fiyatsizSayi > 0 ? (
                      <p data-sepet-fiyatsiz="" style={{ margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>
                        {M(fiyatsizSayi === 1 ? 'sp.fiyatsiz-1' : 'sp.fiyatsiz-n', { n: fiyatsizSayi })}
                      </p>
                    ) : null}
                    <p style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>
                      {teklifKipi ? M('ck.kip-teklif') : M('sp.kargo-not')}
                    </p>
                    {teklifKipi ? (
                      <Button tur="ana" tam href={adresler.teklifIste}>
                        {M('ss.teklif-iste')}
                      </Button>
                    ) : adresler.odeme === null ? (
                      <>
                        <Button tur="ana" tam disabled>
                          {M('sp.tamamla')}
                        </Button>
                        {/* A-18: arka ucu (ödeme sayfası adresi) olmayan öğe pasif çizilir ve yanında kalıcı "Henüz açık değil" durur. */}
                        <p data-sepet-henuz="" style={{ margin: 0, fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>
                          {M('odeme.henuz-acik-degil')}
                        </p>
                      </>
                    ) : (
                      <Button tur="ana" tam href={adresler.odeme}>
                        {M('sp.tamamla')}
                      </Button>
                    )}
                    <Button tur="baglanti" href={adresler.urunler}>
                      {M('ck.devam')}
                    </Button>
                  </div>
                </Card>
              </div>
            </div>
          ) : null}

          {hazir && teklifKalemleri.length > 0 ? (
            <Card>
              <div data-sepet-teklif="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
                <SectionHeading seviye={2} baslik={M('sp.baslik-teklif')} />
                <p style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('sp.teklif-not')}</p>
                <div role="list" aria-label={M('sp.baslik-teklif')} style={{ display: 'flex', flexDirection: 'column' }}>
                  {teklifKalemleri.map((u) => (
                    <SatirKarti
                      key={u.sku}
                      urun={u}
                      mobil={mobil}
                      satir={{ ...satirIslemleri(u), metin, bolum: 'teklif', fiyatsiz: true, alt: u.kod ?? u.sku }}
                    />
                  ))}
                </div>
                <div>
                  <Button tur="ana" href={adresler.teklifIste}>
                    {M('ss.teklif-iste')}
                  </Button>
                </div>
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </main>
  )
}
