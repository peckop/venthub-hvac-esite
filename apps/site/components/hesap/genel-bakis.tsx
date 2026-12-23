import { hesapMetni, type HesapAnahtari, type HesapMetni } from './metin'
import { sekmeHref } from './sekmeler'
import { TeklifSayisi } from './teklif-kalemleri'

/**
 * Hesabım Genel bakış gövdesi (TSR-199, HT-5, HT-6, HT-7). Alt metin ve üç sayı kartı (teklif listesindeki ürün, sipariş, kayıtlı
 * adres); kart ilgili sekmeye giden bağlantıdır. SUNUCU bileşenidir; teklif sayısı istemci ucudur (liste tarayıcıdadır).
 *
 * Sayısı okunamayan kartta (`null`) sayı yerine tire ve "şu an okunamadı, yeniden deneyin" ipucu yazılır: hata "0" gibi görünüp
 * müşteriyi yanıltmaz (kayıt yok ile okunamadı ayrı iletilerdir, HT-6). Sipariş verisi yokken (sipariş
 * servisi yok, satış kipi kapalı-hazır) sayı 0'dır: o zaman okunacak bir kayıt yoktur, okuma hatası da doğamaz. "Son siparişiniz" bölümü (HT-7) sipariş yokken çizilmez (şartname: yalnız sipariş
 * varsa); sipariş okuması gelince bu bileşene eklenir.
 */

export interface GenelBakisProps {
  metin: HesapMetni
  siparisSayisi: number | null
  adresSayisi: number | null
}

const KART: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--bosluk-4)',
  padding: 'var(--bosluk-16)',
  boxSizing: 'border-box',
  minWidth: 0,
  minHeight: 'var(--hedef-min)',
  textDecoration: 'none',
  color: 'hsl(var(--primary-navy))',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--radius-kart)',
}

export function GenelBakis({ metin, siparisSayisi, adresSayisi }: GenelBakisProps) {
  const m = (anahtar: HesapAnahtari) => hesapMetni(metin, anahtar)
  const sayiKarti = (href: string, etiket: string, sayi: React.ReactNode, okunamadi = false) => (
    <a href={href} style={KART}>
      <strong style={{ fontSize: 'var(--size-h2)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{sayi}</strong>
      <span style={{ fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>{etiket}</span>
      {okunamadi ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{m('hesap.sayi.okunamadi')}</span> : null}
    </a>
  )
  return (
    <>
      <p style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))' }}>{m('hs.merhaba-alt')}</p>
      <div data-hesap-ozet="" style={{ display: 'grid', gap: 'var(--space-grid)' }}>
        {sayiKarti(sekmeHref('teklif'), m('hs.ozet-teklif'), <TeklifSayisi yedek="–" />)}
        {sayiKarti(sekmeHref('siparisler'), m('hs.ozet-sip'), siparisSayisi ?? '–', siparisSayisi === null)}
        {sayiKarti(sekmeHref('adresler'), m('hs.ozet-adr'), adresSayisi ?? '–', adresSayisi === null)}
      </div>
    </>
  )
}
