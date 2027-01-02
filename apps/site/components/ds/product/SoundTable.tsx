'use client'

import React from 'react';
import { KiyasBaglam } from '../shell/KiyasBaglam';
import { CompareButton } from '../button/CompareButton';
import { QuoteRequestButton } from '../button/QuoteRequestButton';
import { formatNumber } from '../data/bicim';
import { guvenliGorselCss } from '../listing/guvenliAdres';

/* SoundTable — seri sayfası "Ses karşılaştırması" (S5 data-ses-sade · 6c-1). Mekân uygunluğu iptal (Recep 10-24 · iş emri #4):
 * sınır çizgisi, "C sınıfı", uyan sayısı, onay işareti yok. Değer katalogdaki gibi (emiş, 3 m).
 * Üstte cevap cümlesi. Beyaz kart: ölçek 20–60 dB(A); satır ayrı yuvarlak kutu; satıra basınca hız etiketleri · Ürün sayfası · ⇄ · teklif/sepet.
 * Arşivdeki role="table" kaldırıldı (satır düğmesi ve açılan kutu tablo yapısında geçersizdi): satırlar liste öğesidir. */

export interface SoundTableModel {
  sku: string;
  ad: string;
  foto?: string;
  /** Katalog değeri: ses basıncı, emiş, 3 m. */
  hizlar: Array<{ ad: string; db: number }>;
  fiyat?: number | null;
}
export interface SoundTableProps {
  modeller: SoundTableModel[];
  olcek?: { min: number; max: number };
  kip?: 'teklif' | 'satis';
  listede?: Record<string, boolean>;
  karsilastirmada?: Record<string, boolean>;
  onEkle?: (sku: string) => void;
  onKarsilastir?: (sku: string) => void;
  /** Verilmezse "Ürün sayfası" düğmesi çizilmez. */
  onAc?: (sku: string) => void;
  /** Satır 48 px (masaüstü 34). */
  mobil?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Eksik anahtar ⟦anahtar⟧ çizilir. */
  metin?: Record<string, string | null>;
  /** Sayı biçimi (Intl yerel kodu). */
  yerel?: string;
  style?: React.CSSProperties;
}

export function SoundTable({ modeller = [], olcek = { min: 20, max: 60 }, kip = 'teklif', listede = {}, karsilastirmada: karsilastirmadaP, onEkle, onKarsilastir: onKarsilastirP, onAc, mobil = false, metin, yerel = 'tr-TR', style }: SoundTableProps) {
  const KB = React.useContext(KiyasBaglam); /* kıyas kabuktan (Ada 4) */
  const [acik, setAcik] = React.useState<string | null>(null);
  const kimlik = React.useId();
  const onKarsilastir = onKarsilastirP || (KB ? (sku: string) => { const m = modeller.find((x) => x.sku === sku); KB.cevir(sku, m ? { adlar: { tr: m.ad, en: m.ad }, foto: m.foto } : undefined); } : undefined);
  const karsilastirmada: Record<string, boolean> = karsilastirmadaP || (KB ? Object.fromEntries(KB.skular.map((x) => [x, true])) : {});
  const M = (k: string, v?: Record<string, string | number>) => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : ''); if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; };
  const nf = (v: number) => formatNumber(v, 1, yerel);
  const Mo = (modeller || []).map((m) => ({ ...m, hizlar: (m.hizlar || []).filter((h) => Number.isFinite(h.db)) })).filter((m) => m.hizlar.length);
  Mo.sort((a, b) => Math.min(...a.hizlar.map((h) => h.db)) - Math.min(...b.hizlar.map((h) => h.db)));
  const en1 = Mo[0];
  /* 11-23 Recep: hız kademesi verisi yoksa aralık tablosu hiç çizilmez. */
  if (!en1 || Mo.every((m) => m.hizlar.length < 2)) return null;
  const X = (v: number) => Math.max(0, Math.min(100, ((v - olcek.min) / (olcek.max - olcek.min)) * 100)) + '%';
  const enAz = Math.min(...en1.hizlar.map((h) => h.db));
  const tikler: number[] = [];
  for (let v = olcek.min; v <= olcek.max; v += 10) tikler.push(v);
  const izgara: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0,36%) minmax(0,1fr)', columnGap: 'var(--bosluk-8)', alignItems: 'center' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', maxWidth: '900px', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      <p style={{ margin: 0, fontSize: 'var(--size-editorial)', lineHeight: 1.45, fontWeight: 600, textWrap: 'pretty' }}>{M('ds.ses-en-sessiz', { ad: en1.ad, db: nf(enAz) ?? '' })}</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-14)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}>
        {/* SR-62: ölçek satırları ve model satırları kartın 12 px boşluğunu paylaşmaz, prototipteki gibi bitişik tek sütundur (rakam→etiket 21 px, 33 değil). */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div aria-hidden="true" style={{ ...izgara, padding: '0 var(--bosluk-18) var(--bosluk-4) var(--bosluk-10)' }}>
            <span></span>
            <div style={{ position: 'relative', height: 'var(--bosluk-18)' }}>
              {tikler.map((v, i) => <span key={v} style={{ position: 'absolute', left: X(v), bottom: 0, transform: i === tikler.length - 1 ? 'translateX(-100%)' /* URN-422 (23): "60 dB(A)" ölçek sağ kenarında biter, kart kenarına taşmaz */ : 'translateX(-50%)', fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{i === tikler.length - 1 ? v + '\u00a0dB(A)' : v}</span>)}
            </div>
          </div>
          {/* Ses ölçeği (Recep 10-27 · mobil dil 11b): dB'nin günlük karşılığı; ölçek dışında kalan çizilmez. */}
          <div aria-hidden="true" style={{ ...izgara, padding: '0 var(--bosluk-18) var(--bosluk-6) var(--bosluk-10)' }}>
            <span></span>
            <div style={{ position: 'relative', height: mobil ? 'calc(2 * var(--bosluk-18))' : 'var(--bosluk-18)' }}>
              {[30, 40, 50, 60].filter((v) => v > olcek.min && v <= olcek.max).map((v, i) => <span key={v} style={{ position: 'absolute', left: X(v), top: mobil && i % 2 ? 'var(--bosluk-18)' : 0 /* telefonda iki sıra */, transform: v >= olcek.max ? 'translateX(-100%)' : 'translateX(-50%)', fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--primary-navy))', whiteSpace: 'nowrap' }}>{M('ds.ses-gunluk-' + v)}</span>)}
            </div>
          </div>
          <ul style={{ display: 'flex', flexDirection: 'column', margin: 0, padding: 0, listStyle: 'none' }}>
            {Mo.map((m, ri) => {
              const anahtar = m.sku || String(ri);
              const kutuId = kimlik + 'kutu' + ri;
              const dbs = m.hizlar.map((h) => h.db), lo = Math.min(...dbs), hi = Math.max(...dbs), a = acik === anahtar;
              const fiyatVar = typeof m.fiyat === 'number' && m.fiyat > 0;
              const foto = guvenliGorselCss(m.foto);
              return (
                <li key={anahtar} style={{ display: 'flex', flexDirection: 'column', marginTop: 'var(--bosluk-4)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
                  <button data-etkin="genel" type="button" aria-expanded={a} aria-controls={a ? kutuId : undefined} onClick={() => setAcik(a ? null : anahtar)} style={{ ...izgara, position: 'relative', minHeight: mobil ? '48px' : '34px', padding: 'var(--bosluk-4) var(--bosluk-18) var(--bosluk-4) var(--bosluk-10)', border: 0, background: 'transparent', font: 'inherit', textAlign: 'left', cursor: 'pointer', color: 'inherit' }}>
                    <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>
                    <span style={{ minWidth: 0, fontSize: 'var(--size-caption)', fontWeight: 600, lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.ad}</span>
                    <span role="img" aria-label={m.hizlar.map((h) => h.ad + ' ' + nf(h.db) + ' dB(A)').join(', ')} style={{ position: 'relative', display: 'block', height: a ? '58px' : 'var(--simge-20)' }}>
                      {a ? m.hizlar.map((h, i) => <span key={'d' + i} style={{ position: 'absolute', left: X(h.db), top: '24px', transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', fontSize: 'var(--size-overline)', lineHeight: 1.2, whiteSpace: 'nowrap', pointerEvents: 'none' }}><b style={{ fontVariantNumeric: 'tabular-nums' }}>{nf(h.db)}</b><span style={{ color: 'hsl(var(--text-body))' }}>{h.ad}</span></span>) : null /* açılınca değer ve kademe adı kendi noktasının altında (Recep 11-01) */}
                      <span style={{ position: 'absolute', left: 0, right: 0, top: '9px', height: 'var(--bosluk-2)', borderRadius: 'var(--cizgi-ince)', background: 'hsl(var(--surface-subtle))' }}></span>
                      <span style={{ position: 'absolute', left: X(lo), width: 'calc(' + X(hi) + ' - ' + X(lo) + ')', top: 'var(--bosluk-8)', height: 'var(--bosluk-4)', borderRadius: 'var(--bosluk-2)', background: 'hsl(var(--border-control))' }}></span>
                      {m.hizlar.map((h, i) => <span key={i} title={h.ad + ' · ' + nf(h.db) + ' dB(A)'} style={{ position: 'absolute', left: X(h.db), top: 'var(--bosluk-4)', width: 'var(--bosluk-12)', height: 'var(--bosluk-12)', marginLeft: 'calc(-1 * var(--bosluk-6))', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--primary-navy))' }}></span>)}
                    </span>
                  </button>
                  {a ? (
                    <div id={kutuId} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', margin: '0 var(--bosluk-6) var(--bosluk-6)', padding: 'var(--bosluk-10) var(--bosluk-12)', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kucuk)', boxShadow: 'var(--shadow-ince)' }}>
                      {onAc ? <button data-etkin="genel" type="button" onClick={() => onAc(m.sku)} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14) 0 var(--bosluk-4)', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--surface-card))', font: 'inherit', fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}>{foto === 'none' ? null : <span aria-hidden="true" style={{ width: 'var(--kontrol-36)', height: 'var(--kontrol-36)', borderRadius: 'var(--radius-kart)', backgroundColor: 'hsl(var(--surface-card))', backgroundImage: foto, backgroundPosition: 'center', backgroundSize: '80%', backgroundRepeat: 'no-repeat' }}></span>}{M('t.urun-sayfasi')}</button> : null}
                      <span style={{ flex: '1 1 auto' }}></span>
                      <CompareButton secili={!!karsilastirmada[m.sku]} onClick={() => onKarsilastir?.(m.sku)} metin={metin} />
                      <QuoteRequestButton urunAd={m.ad} kip={kip} fiyatVar={fiyatVar} listede={!!listede[m.sku]} onClick={() => onEkle?.(m.sku)} metin={metin} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <span style={{ fontSize: 'var(--size-overline)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('ds.ses-deger-notu')}</span>
    </div>
  );
}
