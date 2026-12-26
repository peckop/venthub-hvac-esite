'use client'

import { type CSSProperties, type ReactNode, useState } from 'react'

import type { KartIliskiOkuma } from '@/lib/panel/urunler/kart-iliski'
import { eksikBilgiler } from '@/lib/panel/urunler/kart-yardim'
import type { KartSekmesi, UrunKarti } from '@/lib/panel/urunler/kart-tipleri'

import type { UrunKartiMetni } from './kart-metin'
import type { OlcumEk } from './olcum-ek'

/**
 * Ürün kartı bilgi kutusu (URN-404; UK-22): kayıtlı üründe Eksik bilgiler, Tekliflerde ve Bağlantılar. Görünüm şablonun `InfoBox` kartlarıdır (`components/ds/erp/InfoBox.tsx`,
 * `[data-gorsel='2']` kart kipi): ayrı küçük kart, `--bilgi-kart-*` jetonları, başlık düğmesiyle katlanır (▾ / ▸), satır "ad … değer", basılır satır "değer →". İlk çizim sunucuda da aynıdır
 * (InfoBox `document` okuduğu için burada aynı işaretleme yazıldı; hidrasyon farkı olmaz). Yalnız okunabilen veri çizilir:
 *  - Eksik bilgiler: görsel, teknik değer ve satış fiyatı ölçülür (`eksikBilgiler`); her satırda "Düzelt →" ilgili sekmeye götürür. Tedarik ve GTİP için kaynak yok
 *    (EV-7, EV-8): satır yerinde durur ve "Henüz açık değil" yazar, "n eksik" sayısına girmez.
 *  - Tekliflerde: teklif tabloları dilim dışında (EV-14): üç sayı "Henüz açık değil".
 *  - Bağlantılar: İlişki sayısı okunur (`katalog_model_iliski`), Ürün ağacı ve Tedarik "Henüz açık değil"; her biri ilgili sekmeye bağlıdır.
 */

interface Props {
  kart: UrunKarti
  metin: UrunKartiMetni
  onSekme: (s: KartSekmesi) => void
  /** İlişki okuması: sayı yalnız başarılı okumada yazılır; kayıt yok (0) ≠ okunamadı ≠ yetkisiz (özellik AÇIKTIR, "Henüz açık değil" yazılmaz). */
  iliski: KartIliskiOkuma
  /** Türün liste sütunlarındaki ilk üç alan anahtarı (UK-22 teknik ölçütü); tür çözülemediyse `null`. */
  teknikIlkUc: readonly string[] | null
  /** Ölçüm ek verisi (yalnız ölçüm rotası, prototip değerleri); yoksa veri yolu olmayan satırlar "Henüz açık değil" der. */
  olcumEk?: OlcumEk
}

/** İlişki sayısı hücresi: durum başına kendi metni. */
function iliskiDegeri(iliski: KartIliskiOkuma, M: (k: string) => string): { metin: string; durum: KartIliskiOkuma['durum'] } {
  if (iliski.durum === 'tamam') return { metin: String(iliski.satirlar.length), durum: 'tamam' }
  if (iliski.durum === 'bos') return { metin: '0', durum: 'bos' }
  return { metin: M(iliski.durum === 'yetkisiz' ? 'pk.yetkisiz' : 'pk.il-okunamadi'), durum: iliski.durum }
}

const uyariRengi = 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))'

const satirStili: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 'var(--bosluk-12)',
  minHeight: 'var(--kontrol-32, 32px)',
  padding: 'var(--bosluk-2) 0',
  borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))',
  fontFamily: 'inherit',
  fontSize: 'inherit',
  lineHeight: 1.35,
  margin: 0,
  listStyle: 'none',
}

interface SatirProps {
  ad: string
  deger: string
  onClick?: () => void
  durum?: string
  id?: string
  /** Eksik bilgi satırı kimliği (`data-eksik`). */
  eksik?: string
  /** Ölçülemeyen eksik satırı (`data-olculemedi`): kaynak yok, "n eksik" sayısına girmez. */
  olculemedi?: boolean
  /** "Düzelt →" gibi uyarı rengindeki eylem değeri (şablon: Eksik bilgiler satırları başlıkla aynı uyarı rengi). */
  uyari?: boolean
}

/** Kart satırı: `ad … değer`; `onClick` verilirse tüm satır düğmedir, değerin sonuna "→" gelir (basma alanı `--hedef-dokunma` görünmez katman). */
function Satir({ ad, deger, onClick, durum, id, eksik, olculemedi, uyari }: SatirProps) {
  const veri = { 'data-bag': id, 'data-durum': durum, 'data-eksik': eksik, 'data-olculemedi': olculemedi === true ? '' : undefined }
  const ic = (
    <>
      <span style={{ minWidth: 0, color: 'hsl(var(--text-body))', textAlign: 'left', overflowWrap: 'anywhere' }}>{ad}</span>
      <span style={{ flex: 'none', fontWeight: 600, color: onClick === undefined ? 'hsl(var(--text-strong))' : uyari === true ? uyariRengi : 'hsl(var(--primary-navy))', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
        {deger}
        {onClick === undefined ? '' : ' \u2192'}
      </span>
    </>
  )
  if (onClick === undefined) {
    return (
      <li {...veri} style={{ ...satirStili, minHeight: 'calc(var(--kontrol-36) + var(--cizgi-ince))' }}>
        {ic}
      </li>
    )
  }
  return (
    <li {...veri} style={{ margin: 0, listStyle: 'none' }}>
      <button type="button" onClick={onClick} style={{ ...satirStili, position: 'relative', width: '100%', border: 0, borderBottom: satirStili.borderBottom, background: 'transparent', cursor: 'pointer' }}>
        <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }} />
        {ic}
      </button>
    </li>
  )
}

interface KutuProps {
  kimlik: string
  baslik: string
  /** Başlığın sağında kısa özet ("2 eksik"). */
  sag?: string
  sagOznitelik?: Record<string, string | number>
  uyari?: boolean
  children: ReactNode
}

/** Katlanır bilgi kartı (InfoBox kart kipi): başlık düğmesi ▾ / ▸; kapalıyken başlıkta özet kalır. */
function Kutu({ kimlik, baslik, sag, sagOznitelik, uyari = false, children }: KutuProps) {
  const [kapali, setKapali] = useState(false)
  return (
    <section
      data-bilgi-kart={kimlik}
      data-kutu={kimlik}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--bilgi-kart-aralik, 0)',
        flex: '0 0 auto',
        width: '100%',
        boxSizing: 'border-box',
        padding: 'var(--bilgi-kart-dolgu, var(--bosluk-10) var(--bosluk-12))',
        background: 'var(--bilgi-kart-zemin, hsl(var(--surface-card)))',
        border: 'var(--bilgi-kart-kenar, var(--cizgi-ince) solid hsl(var(--border-hairline)))',
        borderRadius: 'var(--bilgi-kart-kose, var(--bosluk-8))',
      }}
    >
      <h3 data-bilgi-baslik="" style={{ margin: kapali ? 0 : '0 0 var(--bosluk-6)', fontSize: 'var(--bilgi-baslik-boy, var(--size-body-small))', fontWeight: 700, textTransform: 'var(--bilgi-baslik-harf, none)', letterSpacing: 'var(--bilgi-baslik-aralik, normal)' }}>
        <button
          type="button"
          aria-expanded={!kapali}
          onClick={() => setKapali((k) => !k)}
          style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', width: '100%', minHeight: 'var(--kontrol-28, 28px)', padding: 0, border: 0, background: 'transparent', font: 'inherit', textAlign: 'left', color: uyari ? uyariRengi : 'hsl(var(--text-strong))', cursor: 'pointer' }}
        >
          <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'var(--hedef-min)', transform: 'translateY(-50%)' }} />
          <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-6)', minWidth: 0 }}>
            <span aria-hidden="true" style={{ flex: 'none', width: 'var(--bosluk-10)', color: 'hsl(var(--text-body))', fontWeight: 400 }}>
              {kapali ? '\u25B8' : '\u25BE'}
            </span>
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{baslik}</span>
          </span>
          {sag === undefined ? null : (
            <span {...sagOznitelik} style={{ flex: '0 1 auto', minWidth: 0, fontWeight: 600, color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>
              {sag}
            </span>
          )}
        </button>
      </h3>
      {kapali ? null : children}
    </section>
  )
}

/** Satır aralığı şablon ölçümüdür (1366: düğme satırı 32 yüksek, adım 36; sayı satırı 37 yüksek, adım 41; başlıktan sonra 10). */
const liste: CSSProperties = { margin: 0, padding: 'var(--bosluk-4) 0 0', listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }

export function SagKutu({ kart, metin, onSekme, iliski, teknikIlkUc, olcumEk }: Props) {
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const eksik = eksikBilgiler(kart, teknikIlkUc)
  const sayi = iliskiDegeri(iliski, M)
  const ekEksik = olcumEk?.eksik ?? []
  const toplamEksik = eksik.length + ekEksik.length
  const sayiYaz = (n: number | undefined): string => (n === undefined ? HAD : String(n))
  return (
    // Şablon: kayıt kartının SAĞ sütunu (PanelShell `kutu`; masaüstünde `--panel-sag-sutun` genişliğinde, dar ekranda içeriğin altına iner).
    <aside aria-label={M('tk.kutu')} data-sag-kutu="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>
      <Kutu
        kimlik="eksik"
        baslik={M('ca.k-eksik')}
        sag={toplamEksik === 0 ? undefined : M('tk.kk-eksik').replace('{n}', String(toplamEksik))}
        sagOznitelik={toplamEksik === 0 ? undefined : { 'data-eksik-sayisi': toplamEksik }}
        uyari={toplamEksik > 0}
      >
        <ul style={liste}>
          {eksik.map((e) => (
            <Satir key={e.id} eksik={e.id} uyari ad={M(`pk.e-${e.id}`)} deger={M('kk.duzelt')} onClick={() => onSekme(e.sekme)} />
          ))}
          {(['tedarik', 'gtip'] as const).map((id) => {
            const ek = ekEksik.find((x) => x.id === id)
            return ek === undefined ? (
              <Satir key={id} eksik={id} olculemedi ad={M(`pk.e-${id}`)} deger={HAD} />
            ) : (
              <Satir key={id} eksik={id} uyari ad={M(`pk.e-${id}`)} deger={M('kk.duzelt')} onClick={() => onSekme(ek.sekme)} />
            )
          })}
        </ul>
      </Kutu>
      <Kutu kimlik="teklif" baslik={M('pk.k-teklif')}>
        <ul style={liste}>
          {(
            [
              ['tk.km-acik', olcumEk?.teklif.acik],
              ['tk.hz-kazanilan', olcumEk?.teklif.kazanilan],
              ['pk.k-teklif-top', olcumEk?.teklif.toplam],
            ] as const
          ).map(([k, n]) => (
            <Satir key={k} ad={M(k)} deger={sayiYaz(n)} />
          ))}
        </ul>
      </Kutu>
      <Kutu kimlik="bag" baslik={M('pk.k-bag')}>
        <ul style={liste}>
          <Satir id="iliski" ad={M('pk.s-iliski')} deger={sayi.metin} durum={sayi.durum} onClick={() => onSekme('iliski')} />
          <Satir id="agac" ad={M('pk.s-agac')} deger={sayiYaz(olcumEk?.baglanti.agac)} onClick={() => onSekme('agac')} />
          <Satir id="tedarik" ad={M('pk.s-tedarik')} deger={sayiYaz(olcumEk?.baglanti.tedarik)} onClick={() => onSekme('tedarik')} />
        </ul>
      </Kutu>
    </aside>
  )
}
