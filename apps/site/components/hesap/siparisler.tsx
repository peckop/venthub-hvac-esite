import { Button, ExpandRow } from '@/components/ds/button'
import { VerdictBox } from '@/components/ds/surface'
import type { Dil } from '@/lib/dil'
import type { HesapSonucu } from '@/lib/hesap/ortak'
import { guvenliIzlemeAdresi, type HesapSiparisi, siparisAdresi } from '@/lib/hesap/siparis'

import { BosDurum } from './bos-durum'
import { type HesapAnahtari, type HesapMetni,hesapMetni } from './metin'
import { sadeEtiket } from './sekmeler'
import { siparisDurumAnahtari, siparisTarihi, siparisTutari } from './siparis-ortak'

/**
 * Hesabım "Siparişlerim" gövdesi (ALT-392 PR3, K1; prototip Hesap.dc `siparisler`, dökümde C5/D5). SUNUCU bileşenidir (ExpandRow açılıp kapanmayı kendisi taşır).
 *  - Satır başlığı: sipariş numarası rozeti ve "tarih · durum · toplam"; durum prototipin iki etiketinden biridir, eşlenemeyen durumda parça atılır.
 *  - Açık gövde: kalemler "ad · adet × birim", teslimat adresi "adres · ilçe · il", kargo "Kargo: {firma} · takip no {no}" ve "Kargoyu izle" bağlantısı;
 *    her biri YALNIZ veri varsa çizilir (prototip: kargo ya da adres yoksa satır yok). 375 px'te satır tek özet kalır, gövde çizilmez (`hesap.css`, prototip `data-olcu="mobil"`).
 *  - Okunamadı ≠ kayıt yok: okuma hatası bölüm içinde sözlük metni ve "tekrar dene" ile görünür; sipariş yoksa `BosDurum` ("Henüz siparişiniz yok").
 * Bu PR'da çizilmeyenler (rapor): "Tekrar sepete ekle" (sepet kaydı bu ekrana bağlı değil), "Bu sipariş için destek" (destek sayfası sipariş bağlamı almıyor) ve
 * "Faturayı indir" (`order_invoices` için müşteri okuma politikası yok, K2 migration ister). Yarım bağlanmış düğme çizilmez.
 */

export interface SiparislerProps {
  metin: HesapMetni
  dil: Dil
  siparisler: HesapSonucu<{ siparisler: HesapSiparisi[] }>
  /** Ürün gruplarının adresi (boş durum eylemi); yoksa null. */
  urunlerHref: string | null
  /** "Tekrar dene" bağlantısının adresi (bu sekmenin kendisi); yoksa bağlantı çizilmez. */
  yenileHref?: string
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

/** Kargo satırı (prototip `hf.kargo`): yalnız takip numarası varsa; firma yoksa boş. */
export function siparisKargoMetni(s: Pick<HesapSiparisi, 'tracking_number' | 'shipping_carrier'>, m: (anahtar: HesapAnahtari) => string): string | null {
  const no = s.tracking_number?.trim() ?? ''
  if (no === '') return null
  return m('hf.kargo')
    .replace('{f}', () => s.shipping_carrier?.trim() ?? '')
    .replace('{n}', () => no)
}

export function Siparisler({ metin, dil, siparisler, urunlerHref, yenileHref }: SiparislerProps) {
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
        const adres = siparisAdresi(s.shipping_address)
        const adresMetni = adres === null ? '' : [adres.adres, adres.ilce, adres.il].filter((p) => p !== '').join(' · ')
        const kargo = siparisKargoMetni(s, m)
        const izle = guvenliIzlemeAdresi(s.tracking_url)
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
            <div data-siparis-detay="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
              {s.kalemler.map((k) => (
                <span key={k.id}>{`${k.product_name.trim() !== '' ? k.product_name : (k.product_sku ?? '')} · ${k.quantity} \u00D7 ${siparisTutari(k.unit_price, s.currency, dil)}`}</span>
              ))}
              {adresMetni === '' ? null : <span>{adresMetni}</span>}
              {kargo === null ? null : <span>{kargo}</span>}
              {izle === null ? null : (
                <div style={{ paddingTop: 'var(--bosluk-4)' }}>
                  <Button tur="sade" href={izle} target="_blank" rel="noopener noreferrer">
                    {m('hf.kargo-izle')}
                  </Button>
                </div>
              )}
            </div>
          </ExpandRow>
        )
      })}
    </section>
  )
}
