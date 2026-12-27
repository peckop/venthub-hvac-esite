import React from 'react';

/* PageTitle — kapaksız sayfaların başlığı (Sayfa başlığı · 10-27): teklif formu, ürün seçici, arama, destek, iletişim, hesap, metin, durum…
 * h1 --size-h1 / mobil --size-h1-mobil, --weight-h1, --font-baslik; altında tek paragraf açıklama (--size-body, en çok 68ch); isteğe bağlı eylem (children) sağda/altta.
 * Kutu çizmez (kapak değil). Kart içinde (hesap) kart="true": h2 boyu. Ürün/kategori sayfaları PageCover kullanır. */
/**
 * PageTitle — kapaksız sayfaların başlığı (Sayfa başlığı): h1 + tek paragraf açıklama + isteğe bağlı eylem. Kutu çizmez.
 * Ürün, kategori, seri, marka sayfaları PageCover kullanır; diğer bütün sayfalar bunu.
 */
export interface PageTitleProps {
  baslik: React.ReactNode;
  /** Başlık altı açıklama (tek paragraf). */
  alt?: React.ReactNode;
  mobil?: boolean;
  /** Kart içinde (giriş kartı): h2 boyunda. */
  kart?: boolean;
  /** Başlık seviyesi: sayfada h1 zaten varsa (ör. Hesapla kartları) 2 verilir; boy `kart` ile ayrıdır. Varsayılan 1. */
  seviye?: 1 | 2;
  /** Yalnız görsel başlık: etiket h1 yerine `div aria-hidden`. Aynı sayfada başka bir kolda (telefon/masaüstü) gerçek h1 çizildiğinde kaynakta tek h1 kalır. */
  gorsel?: boolean;
  /** Kırıntı boyu (panel yeni görünüm, kayıt adı sayfa kartında yazılıyken). */
  kucuk?: boolean;
  /** Başlık satır yüksekliği (birimsiz çarpan). Verilmezse `--sayfa-baslik-satir`. Panel kayıt kabuğu (prototip `main[data-gf-kabuk] [data-panel-sayfa-ust] h1`, tokens/panel.css 107) kırıntı ve başlığı 1,2 satırla çizer. */
  satir?: number;
  /** Sağda eylem (düğme). */
  children?: React.ReactNode;
  style?: React.CSSProperties;
}
export function PageTitle({ baslik, alt, mobil = false, kart = false, kucuk = false, seviye = 1, gorsel = false, satir, children, style }: PageTitleProps) {
  const Baslik = gorsel ? 'div' : seviye === 2 ? 'h2' : 'h1';
  const boy = kucuk ? 'var(--size-h2)' : kart ? (mobil ? 'var(--size-h2-mobil)' : 'var(--size-h2)') : (mobil ? 'var(--size-h1-mobil)' : 'var(--size-h1)');
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--bosluk-12) var(--bosluk-24)', minWidth: 0, fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      <div style={{ flex: '1 1 420px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
        <Baslik {...(gorsel ? { 'aria-hidden': true } : {})} style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: kart || kucuk || mobil ? boy : 'var(--sayfa-baslik-boy, ' + boy + ')', fontWeight: 'var(--sayfa-baslik-agirlik, var(--weight-h1))', letterSpacing: 'var(--sayfa-baslik-aralik, -0.025em)', lineHeight: satir ?? 'var(--sayfa-baslik-satir, 1.1)', textWrap: 'balance' }}>{baslik}</Baslik>
        {alt ? <p style={{ margin: 0, maxWidth: '68ch', fontSize: 'var(--size-body)', lineHeight: 1.55, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{alt}</p> : null}
      </div>
      {children ? <div style={{ flex: 'none', display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>{children}</div> : null}
    </div>
  );
}
