import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { LinkRow } from '@/components/ds/listing/LinkRow'
import { Card } from '@/components/ds/surface'
import type { Dil } from '@/lib/dil'
import type { HesapSiparisi } from '@/lib/hesap/siparis'

import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { sekmeHref } from './sekmeler'
import { siparisDurumAnahtari, siparisTarihi, siparisTutari } from './siparis-ortak'
import { siparisKargoMetni } from './siparisler'
import { TeklifSayisi } from './teklif-kalemleri'

/**
 * Hesabım Genel bakış gövdesi (TSR-199, HT-5, HT-6, HT-7). Alt metin ve üç sayı kartı (teklif listesindeki ürün, sipariş, kayıtlı
 * adres); kart ilgili sekmeye giden bağlantıdır. SUNUCU bileşenidir; teklif sayısı istemci ucudur (liste tarayıcıdadır).
 *
 * Sayısı okunamayan kartta (`null`) sayı yerine tire ve "şu an okunamadı, yeniden deneyin" ipucu yazılır: hata "0" gibi görünüp
 * müşteriyi yanıltmaz (kayıt yok ile okunamadı ayrı iletilerdir, HT-6). Sipariş sayısı sipariş servisinden gelir (ALT-392 PR3, K1);
 * okunamazsa `null`. "Son siparişiniz" bölümü (HT-7) en yeni siparişi tek satırda gösterir ("sipariş no", "tarih · durum · kargo", tutar, ›; satır
 * Siparişlerim sekmesine gider) ve sipariş yokken ya da okunamadığında HİÇ çizilmez (prototip A1/B1: yoksa bölüm yok; okunamadığı sayı kartında söylenir).
 */

export interface GenelBakisProps {
  metin: HesapMetni
  dil: Dil
  siparisSayisi: number | null
  /** En yeni sipariş; yoksa (ya da okunamadıysa) null ve bölüm çizilmez. */
  sonSiparis?: HesapSiparisi | null
  adresSayisi: number | null
}

const KART: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--bosluk-4)',
  padding: 'var(--space-card-loose)',
  boxSizing: 'border-box',
  minWidth: 0,
  minHeight: 'var(--hedef-min)',
  textDecoration: 'none',
  color: 'hsl(var(--primary-navy))',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--radius-kart)',
}

export function GenelBakis({ metin, dil, siparisSayisi, sonSiparis = null, adresSayisi }: GenelBakisProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const sayiKarti = (href: string, etiket: string, sayi: React.ReactNode, okunamadi = false) => (
    <a href={href} style={KART}>
      <strong style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h1-mobil)', fontWeight: 700, lineHeight: 1.1, color: 'hsl(var(--primary-navy))', fontVariantNumeric: 'tabular-nums' }}>{sayi}</strong>
      <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{etiket}</span>
      {okunamadi ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{m('hesap.sayi.okunamadi')}</span> : null}
    </a>
  )
  return (
    <>
      <p style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>{m('hs.merhaba-alt')}</p>
      <div data-hesap-ozet="" style={{ display: 'grid', gap: 'var(--bosluk-12)' }}>
        {sayiKarti(sekmeHref('teklif'), m('hs.ozet-teklif'), <TeklifSayisi yedek="–" />)}
        {sayiKarti(sekmeHref('siparisler'), m('hs.ozet-sip'), siparisSayisi ?? '–', siparisSayisi === null)}
        {sayiKarti(sekmeHref('adresler'), m('hs.ozet-adr'), adresSayisi ?? '–', adresSayisi === null)}
      </div>
      {sonSiparis === null ? null : (
        <section aria-labelledby="hesap-son-siparis" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-grid)' }}>
          <SectionHeading seviye={2} id="hesap-son-siparis" baslik={m('hf.son')} />
          <Card dolgu="var(--bosluk-8) var(--bosluk-16)">
            <LinkRow
              ad={`${m('hs.sipno')} ${sonSiparis.order_number}`}
              alt={sonSiparisAlti(sonSiparis, m, dil)}
              sag={siparisTutari(sonSiparis.total_amount, sonSiparis.currency, dil)}
              ok
              cizgi="yok"
              href={sekmeHref('siparisler')}
            />
          </Card>
        </section>
      )}
    </>
  )
}

/** "tarih · durum · Kargo: {firma} · takip no {no}" (prototip `sonSip.alt`; boş parça atılır, durum yalnız prototipin iki etiketinden biri). */
function sonSiparisAlti(s: HesapSiparisi, m: (anahtar: HesapAnahtari) => string, dil: Dil): string {
  const durum = siparisDurumAnahtari(s.status, s.payment_status)
  return [siparisTarihi(s.created_at, dil), durum === null ? '' : m(durum), siparisKargoMetni(s, m) ?? ''].filter((p) => p !== '').join(' · ')
}
