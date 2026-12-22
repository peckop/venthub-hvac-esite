'use client';

import { Panel } from '../surface/Panel';

export interface UlasPaneliProps {
  mobil?: boolean;
  metin?: Record<string, string | null>;
  /** Sözlük okuyucu (çağıranın `M`'i). */
  M: (anahtar: string) => string;
  iletisim?: { tel?: string; whatsapp?: string; eposta?: string } | null;
  /** İletişim sayfasının adresi: WhatsApp numarası yokken satır bu adrese gider (numara uydurulmaz). */
  iletisimAdresi?: string;
  /** WhatsApp ve e-posta için hazır konu metni. */
  konu?: string;
  onKapat: () => void;
  onBeniArayin?: () => void;
  onTeklif: () => void;
  onDestek: () => void;
}

/**
 * "Bize ulaşın" paneli (Recep 10-27). `SiteShell` içinden aynen çıkarıldı; yeni sitenin kabuğu da bunu çizer. Kaynağı
 * olmayan kanal (numara, e-posta) çizilmez.
 */
export function UlasPaneli({ mobil = false, metin, M, iletisim, iletisimAdresi, konu = '', onKapat, onBeniArayin, onTeklif, onDestek }: UlasPaneliProps) {
  const ogeler: Array<{ ad: string; alt: string; ik: string; href?: string; dis?: boolean; f?: () => void } | null> = [
    /* 21 Aralık Recep kararı (OPS aktarımı): önizlemede prototipteki her öğe görünür; numara yoksa WhatsApp satırı İletişim sayfasına gider. */
    iletisim && iletisim.whatsapp
      ? { ad: 'WhatsApp', alt: M('ds.ulas-whatsapp'), ik: '💬', href: 'https://wa.me/' + iletisim.whatsapp + (konu ? '?text=' + encodeURIComponent(konu) : ''), dis: true }
      : { ad: 'WhatsApp', alt: M('ds.ulas-whatsapp'), ik: '💬', href: iletisimAdresi },
    iletisim && iletisim.tel && onBeniArayin ? { ad: M('ds.beni-arayin'), alt: M('ds.beni-arayin-alt'), ik: '☎', f: onBeniArayin } : null,
    iletisim && iletisim.eposta ? { ad: M('ds.ulas-eposta'), alt: iletisim.eposta, ik: '✉', href: 'mailto:' + iletisim.eposta + (konu ? '?subject=' + encodeURIComponent(konu) : '') } : null,
    { ad: M('ds.ulas-teklif'), alt: M('ds.ulas-teklif-alt'), ik: '≡', f: onTeklif },
    { ad: M('ds.ulas-destek'), alt: M('ds.ulas-destek-alt'), ik: '?', f: onDestek },
  ];
  return (
    <Panel acik mobil={mobil} genislik={440} onKapat={onKapat} metin={metin} baslik={M('ds.ulas-baslik')} alt={M('ds.ulas-alt')}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        {ogeler.map((x, i) => x && (
          <a key={i + ':' + x.ad} href={x.href || '#'} target={x.dis ? '_blank' : undefined} rel="noopener" onClick={x.f ? (e) => { e.preventDefault(); x.f!(); } : undefined} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--gorsel-60)', padding: 'var(--bosluk-8) var(--bosluk-12)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-subtle))', textDecoration: 'none', color: 'hsl(var(--text-strong))' }}>
            <span aria-hidden="true" style={{ flex: 'none', width: 'var(--bosluk-40)', height: 'var(--bosluk-40)', borderRadius: 'var(--bosluk-20)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--size-editorial)' }}>{x.ik}</span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><b style={{ fontSize: 'var(--size-body-small)' }}>{x.ad}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{x.alt}</span></span>
            <span aria-hidden="true" style={{ color: 'hsl(var(--primary-navy))' }}>›</span>
          </a>
        ))}
      </div>
    </Panel>
  );
}
