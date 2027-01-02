import type { Config } from 'tailwindcss'

/**
 * Yeni sitenin Tailwind teması (ALT-261 Dalga 0, parça A). Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.6.
 *
 * Bu dosya yeni değer ÜRETMEZ: her değer `styles/tokens/*.css` içindeki bir CSS değişkenine bağlanır (kural 8: renk HEX
 * değil custom property, arbitrary değer yasak). Bağlantıyı ölçen test: styles/tokens/tokens.test.ts (her `var(--x)` token
 * CSS'inde tanımlı olmalı; ölçek tokenları eksiksiz listelenmeli).
 *
 * Kapsam: renk, boşluk, köşe, gölge, çizgi kalınlığı, yazı ailesi ve boyu TOKEN'LA SINIRLI (varsayılan Tailwind ölçeği
 * kapalı: `bg-red-500`, `p-4`, `rounded-lg` üretmez). Ağırlık, satır yüksekliği, harf aralığı, süre, eğri ve en geniş
 * ölçüler varsayılana EKLENİR. Panel/pano/tablo/belge/kalıp/sahne token'ları bileşen CSS'inin `var()` okumasıdır, yardımcı
 * sınıfa çevrilmez; ilk tüketicisi geldiğinde buraya eklenir.
 *
 * Renk iki biçimdedir: kanal (`H S% L%`: `hsl(var(--x) / <alpha-value>)` ile opaklık değiştiricisi çalışır) ve tam renk
 * (`--durum-*`: oklch ya da hsl; `var(--x)` doğrudan, opaklık değiştiricisi yok).
 */

/** Kanal biçiminde (`H S% L%`) tanımlı renk token'ları. */
const KANAL_RENKLERI = [
  'primary-navy',
  'brand-cyan',
  'brand-cyan-ink',
  'action-terracotta',
  'action-terracotta-deep',
  'action-terracotta-ink',
  'accent-air-green',
  'field-required',
  'status-danger',
  'warn-amber',
  'pq-ton-1',
  'pq-ton-2',
  'pq-ton-3',
  'pq-ton-4',
  'pq-soluk',
  'surface-page',
  'surface-card',
  'surface-subtle',
  'surface-inset',
  'p2-tint',
  'surface-deep',
  'surface-dark-inset',
  'border-control',
  'border-input',
  'border-hairline',
  'border-row',
  'text-strong',
  'text-body',
  'text-muted',
  'text-on-dark',
  'text-on-dark-muted',
] as const

/** Tam renk olarak tanımlı durum token'ları (zemin + üstündeki yazı çifti, durum-renk.css). */
const DURUM_RENKLERI = [
  'talep',
  'taslak',
  'onay',
  'gonderildi',
  'kabul',
  'siparis',
  'ret',
  'iptal',
  'suresi',
  'yerine',
] as const

/** `--bosluk-N` ölçeği (olcu.css). */
const BOSLUK_OLCEGI = [
  2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 34, 36, 40, 44, 48, 52, 56, 64, 72, 80, 96,
] as const

/** Rol token'ları (`--space-*`, `--hedef-min`): anahtar = token adı, `space-` öneki atılmış. */
const ROL_BOSLUKLARI = {
  tight: 'var(--space-tight)',
  inline: 'var(--space-inline)',
  grid: 'var(--space-grid)',
  stack: 'var(--space-stack)',
  card: 'var(--space-card)',
  'card-loose': 'var(--space-card-loose)',
  block: 'var(--space-block)',
  page: 'var(--space-page)',
  'page-mobile': 'var(--space-page-mobile)',
  'form-aralik': 'var(--form-aralik)',
  hedef: 'var(--hedef-min)',
} as const

const renkler: Record<string, string> = {}
for (const ad of KANAL_RENKLERI) renkler[ad] = `hsl(var(--${ad}) / <alpha-value>)`
for (const ad of DURUM_RENKLERI) {
  renkler[`durum-${ad}`] = `var(--durum-${ad})`
  renkler[`durum-${ad}-yazi`] = `var(--durum-${ad}-yazi)`
}

const bosluk: Record<string, string> = { '0': '0px', px: '1px', ...ROL_BOSLUKLARI }
for (const n of BOSLUK_OLCEGI) bosluk[`bosluk-${n}`] = `var(--bosluk-${n})`

const yapilandirma = {
  content: {
    relative: true,
    files: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  },
  theme: {
    colors: { transparent: 'transparent', current: 'currentColor', ...renkler },
    spacing: bosluk,
    borderRadius: {
      none: '0px',
      dugme: 'var(--radius-dugme)',
      kart: 'var(--radius-kart)',
      'kart-buyuk': 'var(--radius-kart-buyuk)',
      kucuk: 'var(--radius-kucuk)',
      'kart-panel': 'var(--radius-kart-panel)',
      panel: 'var(--radius-panel)',
    },
    boxShadow: {
      none: 'none',
      ince: 'var(--shadow-ince)',
      'kart-hover': 'var(--shadow-kart-hover)',
      overlay: 'var(--shadow-overlay)',
      acilir: 'var(--golge-acilir)',
      yuzen: 'var(--golge-yuzen)',
    },
    borderWidth: {
      DEFAULT: 'var(--cizgi-ince)',
      '0': '0px',
      ince: 'var(--cizgi-ince)',
      orta: 'var(--cizgi-orta)',
      kalin: 'var(--cizgi-kalin)',
      vurgu: 'var(--cizgi-vurgu)',
    },
    fontFamily: {
      sans: ['var(--font-sans)'],
      baslik: ['var(--font-baslik)'],
      wordmark: ['var(--font-wordmark)'],
      serif: ['var(--font-serif)'],
      mono: ['var(--font-mono)'],
    },
    fontSize: {
      rozet: 'var(--size-rozet)',
      sekme: 'var(--size-sekme)',
      overline: ['var(--size-overline)', { lineHeight: 'var(--lh-overline)' }],
      caption: 'var(--size-caption)',
      'body-small': 'var(--size-body-small)',
      body: 'var(--size-body)',
      editorial: ['var(--size-editorial)', { lineHeight: 'var(--lh-editorial)' }],
      h4: 'var(--size-h4)',
      h3: 'var(--size-h3)',
      h2: 'var(--size-h2)',
      'h2-mobil': 'var(--size-h2-mobil)',
      h1: 'var(--size-h1)',
      'h1-mobil': 'var(--size-h1-mobil)',
      'dugme-buyuk': 'var(--size-dugme-buyuk)',
      'panel-baslik': 'var(--size-panel-baslik)',
      fiyat: 'var(--size-fiyat)',
      'simge-yazi': 'var(--size-simge-yazi)',
      'simge-yazi-buyuk': 'var(--size-simge-yazi-buyuk)',
    },
    extend: {
      /* Prototip ekran eşiği (VHKatalog.ekran, styles/tokens/olcu.css --kirilim-masaustu): tablet 768–1179, masaüstü ≥ 1180. Media sorgusunda
       * değişken kullanılamaz; değer token ile aynıdır. */
      screens: { masaustu: '1180px' },
      /* Vitrin alt bilgi masaüstü ızgarası (prototip bundle.js 52238): marka sütunu + dört bağlantı sütunu. `styles/tokens` üretilmiştir
       * (elle düzenlenmez, Y15), bu yüzden değer burada yazılıdır. */
      gridTemplateColumns: { 'alt-bant': 'minmax(220px, 1.4fr) repeat(4, minmax(0, 1fr))' },
      fontWeight: {
        govde: 'var(--weight-govde)',
        baslik: 'var(--weight-baslik)',
        h1: 'var(--weight-h1)',
        overline: 'var(--weight-overline)',
        wordmark: 'var(--wordmark-weight)',
      },
      lineHeight: {
        editorial: 'var(--lh-editorial)',
        overline: 'var(--lh-overline)',
      },
      letterSpacing: {
        overline: 'var(--track-overline)',
        wordmark: 'var(--wordmark-tracking)',
      },
      transitionDuration: {
        hizli: 'var(--hareket-hizli)',
        normal: 'var(--hareket-normal)',
        acilis: 'var(--hareket-acilis)',
        gecis: 'var(--hareket-gecis)',
      },
      transitionTimingFunction: {
        hareket: 'var(--hareket-egri)',
        gecis: 'var(--hareket-gecis-egri)',
      },
      maxWidth: {
        icerik: 'var(--icerik-max)',
        okuma: 'var(--okuma-max)',
        form: 'var(--form-sutun)',
      },
    },
  },
} satisfies Config

export default yapilandirma
