import { Card } from '@/components/ds/surface/Card'
import { metinDoldur } from '@/components/panel/liste/metin'
import { type IliskiMetni, TUR_AD_ANAHTARI, TUR_ETKI_ANAHTARI } from '@/lib/panel/urun-iliskileri/metin'
import { ILISKI_TURLERI } from '@/lib/panel/urun-iliskileri/tipler'
import type { IliskiSayimlari } from '@/lib/panel/urun-iliskileri/sorgu'

/**
 * Panel › Ürün ilişkileri tür kartları (URN-383; UI-2, UI-6, IM-5). SALT OKUNUR, etkileşimsiz: beş kart, her birinde tür adı, sağda sayı ve altında etki metni.
 * `sayimlar` null ise (okuma okunamadı ya da yetkisiz) sayı yerine "Henüz açık değil" yazılır; bilinmeyen sayı 0 diye çizilmez. Tablo okunduysa ve kayıt yoksa
 * sayımlar gerçek 0'dır (beş tür de "0 ilişki"). Izgara prototiptekidir (URN-413 ÜI-3: `auto-fill`, `min(100%,220px)`; telefonda 220 px sabit taşmaz).
 * Görünen başlık YOK: `pi.turler` yalnız bölümün aria-label'ıdır (prototip PanelUrunIliski :15; URN-413 OPS düzeltmesi).
 * Telefonda tablonun altına inme sırası `IliskiYerlesimi`'ndedir (burası yalnız kartları çizer). Sunucu bileşeni: etkileşim yok.
 */
export function TurKartlari({ sayimlar, metin }: { sayimlar: IliskiSayimlari | null; metin: IliskiMetni }) {
  const M = (k: string): string => metin[k] ?? ''
  return (
    <section aria-label={M('pi.turler')} data-iliski-turler="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))', gap: 'var(--bosluk-12)' }}>
        {ILISKI_TURLERI.map((tur) => (
          <Card key={tur} data-iliski-tur={tur} style={{ gap: 'var(--bosluk-6)' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
              <strong style={{ fontSize: 'var(--size-body)' }}>{M(TUR_AD_ANAHTARI[tur])}</strong>
              <span data-iliski-sayi="" style={{ fontSize: 'var(--size-body-small)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-body))' }}>{sayimlar === null ? M('pu.henuz-acik-degil') : metinDoldur(M('pi.n'), { n: sayimlar.tur[tur] })}</span>
            </div>
            <p style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{M(TUR_ETKI_ANAHTARI[tur])}</p>
          </Card>
        ))}
      </div>
    </section>
  )
}
