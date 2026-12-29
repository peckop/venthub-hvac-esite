import { Button, ExpandRow } from '@/components/ds/button'
import { VerdictBox } from '@/components/ds/surface'
import type { Dil } from '@/lib/dil'
import type { HesapSonucu } from '@/lib/hesap/ortak'
import { guvenliIzlemeAdresi, type HesapSiparisi } from '@/lib/hesap/siparis'

import { BosDurum } from './bos-durum'
import { type HesapAnahtari, type HesapMetni,hesapMetni } from './metin'
import { sadeEtiket } from './sekmeler'
import { siparisDestekAdresi, siparisDurumAnahtari, siparisTarihi, siparisTutari, tekrarEkleOgeleri } from './siparis-ortak'
import { TekrarEkle } from './tekrar-ekle'

/**
 * Hesabım "Siparişlerim" gövdesi (ALT-392 PR3, K1; prototip Hesap.dc `siparisler`, dökümde C5/D5). SUNUCU bileşenidir (ExpandRow açılıp kapanmayı kendisi taşır).
 *  - Satır başlığı: sipariş numarası rozeti ve "tarih · durum · toplam"; durum prototipin iki etiketinden biridir, eşlenemeyen durumda parça atılır.
 *  - Açık gövde: kalemler "ad · adet × birim", teslimat adresi "adres · ilçe · il", kargo "Kargo: {firma} · takip no {no}" ve "Kargoyu izle" bağlantısı;
 *    her biri YALNIZ veri varsa çizilir (prototip: kargo ya da adres yoksa satır yok). 375 px'te satır tek özet kalır, gövde çizilmez (`hesap.css`, prototip `data-olcu="mobil"`).
 *  - Okunamadı ≠ kayıt yok: okuma hatası bölüm içinde sözlük metni ve "tekrar dene" ile görünür; sipariş yoksa `BosDurum` ("Henüz siparişiniz yok").
 * "Tekrar sepete ekle" (ALT-400): kodlu kalemler teklif listesine adetle eklenir (`tekrar-ekle.tsx`, istemci ucu); kodlu kalem yoksa düğme çizilmez. Düğme açık gövdededir
 * (prototip: gövdenin içinde); 375 px'te gövde gizli olduğundan telefonda satır açılamaz (prototipteki aynı sınır, D5).
 * "Faturayı indir" (HT-16, STS-58; prototip `faturaVar: !!s.faturaUrl`, yoksa çizilmez): fatura dosyası okuması yok (`order_invoices` için müşteri okuma politikası yok,
 * K2 migration ister), bu yüzden sayfa `faturaUrl` VERMEZ ve düğme bugün çizilmez. Alan dolarsa (yalnız güvenli https adresi) Tekrar ile Kargoyu izle arasında gerçek bağlantı çizilir.
 */

/** Sipariş + isteğe bağlı fatura bağlantısı (veri okuması yok; sayfa vermez, boş kalır). */
export type SiparisGorunumu = HesapSiparisi & { faturaUrl?: string | null }

export interface SiparislerProps {
  metin: HesapMetni
  dil: Dil
  siparisler: HesapSonucu<{ siparisler: SiparisGorunumu[]; toplam: number | null }>
  /** Ürün gruplarının adresi (boş durum eylemi); yoksa null. */
  urunlerHref: string | null
  /** "Tekrar dene" bağlantısının adresi (bu sekmenin kendisi); yoksa bağlantı çizilmez. */
  yenileHref?: string
  /** Destek sayfasının adresi ("Bu sipariş için destek" bağlantısı, prototip `hs.sip-destek`); yoksa bağlantı çizilmez. */
  destekHref?: string | null
}

const ROZET: React.CSSProperties = {
  display: 'inline-block',
  padding: '0 var(--bosluk-8)',
  marginRight: 'var(--bosluk-8)',
  fontSize: 'var(--size-caption)',
  fontWeight: 400,
  fontVariantNumeric: 'tabular-nums',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--radius-kucuk)',
  color: 'hsl(var(--text-body))',
  verticalAlign: 'middle',
  overflowWrap: 'anywhere',
}

/** "tarih · durum · toplam" (prototip: boş parça atılır). Durum etiketi yalnız prototipin iki adıdır; ham DB değeri yazılmaz. */
export function siparisBaslikMetni(s: Pick<HesapSiparisi, 'created_at' | 'status' | 'payment_status' | 'total_amount' | 'currency'>, m: (anahtar: HesapAnahtari) => string, dil: Dil): string {
  const durum = siparisDurumAnahtari(s.status, s.payment_status)
  return [siparisTarihi(s.created_at, dil), durum === null ? '' : m(durum), siparisTutari(s.total_amount, s.currency, dil)].filter((p) => p !== '').join(' · ')
}

/**
 * Kargo satırı (prototip `hf.kargo`: "Kargo: {firma} · takip no {no}"). Yalnız takip numarası varsa çizilir. Firma yoksa (boş ya da boşluk) boş değerli
 * "Kargo:" etiketi ÇİZİLMEZ: aynı sözlük metninin takip numarası parçası ("takip no {no}") yazılır; sözlük metni ayrılamazsa satır çizilmez.
 * Prototip firma boşken `f=''` ile yazıyordu ("Kargo:  · takip no ..."); bilinçli sapma (OPS hükmü).
 */
export function siparisKargoMetni(s: Pick<HesapSiparisi, 'tracking_number' | 'kargo_firmasi'>, m: (anahtar: HesapAnahtari) => string): string | null {
  const no = s.tracking_number?.trim() ?? ''
  if (no === '') return null
  const sablon = m('hf.kargo')
  const firma = s.kargo_firmasi?.trim() ?? ''
  if (firma !== '') return sablon.replace('{f}', () => firma).replace('{n}', () => no)
  const parca = sablon.split(' · ').find((p) => p.includes('{n}'))
  return parca === undefined ? null : parca.replace('{n}', () => no)
}

export function Siparisler({ metin, dil, siparisler, urunlerHref, yenileHref, destekHref }: SiparislerProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)

  if (siparisler.tur === 'hata') {
    // Okunamadı: "kayıt yok" DEĞİL. Başlığı sayfanın h1'i çizer; burada yalnız ileti ve yeniden deneme.
    return (
      <section aria-label={sadeEtiket(m('hs.siparislerim'))} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
        <VerdictBox hal="yetmez" etiket={null}>
          {hesapMetni(metin, siparisler.sozlukAnahtari)}
        </VerdictBox>
        {yenileHref === undefined ? null : (
          <div>
            <Button tur="baglanti" href={yenileHref}>
              {m('ck.r-tekrar')}
            </Button>
          </div>
        )}
      </section>
    )
  }

  if (siparisler.siparisler.length === 0) {
    return <BosDurum baslik={m('hs.sip-bos')} aciklama={m('hs.sip-bos-ac')} eylemAdi={m('hs.gruplara')} eylemHref={urunlerHref} />
  }

  return (
    <section
      aria-label={sadeEtiket(m('hs.siparislerim'))}
      style={{
        padding: '0 var(--bosluk-16)',
        background: 'hsl(var(--surface-card))',
        border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
        borderRadius: 'var(--radius-kart)',
      }}
    >
      {siparisler.siparisler.map((s, i) => {
        const adres = s.adres
        const adresMetni = adres === null ? '' : [adres.adres, adres.ilce, adres.il].filter((p) => p !== '').join(' · ')
        const kargo = siparisKargoMetni(s, m)
        const izle = guvenliIzlemeAdresi(s.tracking_url)
        const fatura = guvenliIzlemeAdresi(s.faturaUrl ?? null)
        const destek = siparisDestekAdresi(destekHref, s.order_number, s.kalemler[0]?.product_sku ?? null)
        const tekrarOgeleri = tekrarEkleOgeleri(s.kalemler, dil)
        return (
          <ExpandRow
            key={s.id}
            data-siparis-satir=""
            sonSatir={i === siparisler.siparisler.length - 1 ? 'yok' : false}
            baslik={
              <>
                <span style={ROZET}>{s.order_number}</span>
                {siparisBaslikMetni(s, m, dil)}
              </>
            }
          >
            {/* Gövde başlık sütununa hizalıdır (prototip: numaralı ExpandRow, x52); rozet bizde başlıkta tek satır olduğundan hizayı burada kurarız (46 + DS 6 = 52). */}
            <div data-siparis-detay="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', paddingLeft: 'calc(var(--bosluk-48) - var(--bosluk-2))', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
              {s.kalemler.map((k) => (
                <span key={k.id}>{`${k.product_name.trim() !== '' ? k.product_name : (k.product_sku ?? '')} · ${k.quantity} \u00D7 ${siparisTutari(k.unit_price, s.currency, dil)}`}</span>
              ))}
              {adresMetni === '' ? null : <span>{adresMetni}</span>}
              {kargo === null ? null : <span>{kargo}</span>}
              {fatura === null && izle === null && destek === null && tekrarOgeleri.length === 0 ? null : (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)', paddingTop: 'var(--bosluk-4)' }}>
                  <TekrarEkle metin={metin} ogeler={tekrarOgeleri} />
                  {fatura === null ? null : (
                    <Button tur="sade" href={fatura} target="_blank" rel="noopener noreferrer">
                      {m('hf.fatura-indir')}
                    </Button>
                  )}
                  {izle === null ? null : (
                    <Button tur="sade" href={izle} target="_blank" rel="noopener noreferrer">
                      {m('hf.kargo-izle')}
                    </Button>
                  )}
                  {destek === null ? null : (
                    <Button tur="sade" href={destek}>
                      {m('hs.sip-destek')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </ExpandRow>
        )
      })}
    </section>
  )
}
