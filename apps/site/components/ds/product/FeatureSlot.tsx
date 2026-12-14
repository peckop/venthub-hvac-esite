import React from 'react';
import { SectionHeading } from '../content/SectionHeading';

/* FeatureSlot — öne çıkan değer yuvası (Foto Dili Akış 5b · Alternatifler 8a · DESIGN-MENU denetim 10-23 madde 1).
 * Kutusuz: zemin, çerçeve, dolgu yok; değer doğrudan kapak zemininde. Büyük sayı + iki satır birim + isteğe bağlı ölçek şeridi ve model işareti.
 * Görsel varyant (blok 5 · ds-cevap 10-24d): `gorseller` verilince değer yerine görsel + numaralı işaret + açıklama. Değer ya da görsel yoksa çizilmez (K7). */

export interface FeatureSlotOlcek {
  min: number;
  max: number;
  /** Çizgi altı etiketler, eşit aralıklı. */
  etiketler?: string[];
}
export type FeatureSlotIsaret = { tur: 'nokta'; deger: number } | { tur: 'bolum'; bas: number; son: number };
export interface FeatureSlotGorsel {
  src: string;
  alt?: string;
  /** Halkanın konumu, görselin yüzdesi. */
  isaret?: { x: number; y: number };
  etiket: string;
  aciklama?: string;
}
export interface FeatureSlotProps {
  gorseller?: FeatureSlotGorsel[];
  /** Görsel varyantta başlık. */
  baslik?: string;
  /** Üretici atfı. */
  atif?: string;
  /** Görsel varyantta görseller alt alta. */
  mobil?: boolean;
  /** Biçimlenmiş sayı, kaynaktan: "27,4" · "900". */
  deger?: string | number | null;
  /** "dB(A)" · "mm" · "m/s". Görsel varyantta gerekmez. */
  birim?: string;
  etiket?: string;
  olcek?: FeatureSlotOlcek;
  isaret?: FeatureSlotIsaret;
  not?: string;
  /** Mobil (6a): sayı solda, çizgi sağda. */
  kompakt?: boolean;
  genislik?: string;
  style?: React.CSSProperties;
}

const yuzde = (v: number, o: FeatureSlotOlcek) => Math.max(0, Math.min(100, ((v - o.min) / (o.max - o.min)) * 100));

function IsaretNo({ no, ustunde }: { no: number; ustunde?: { x: number; y: number } }) {
  const konum: React.CSSProperties = ustunde
    ? { position: 'absolute', left: ustunde.x + '%', top: ustunde.y + '%', margin: 'calc(-1 * var(--bosluk-14)) 0 0 calc(-1 * var(--bosluk-14))', boxShadow: '0 0 0 var(--bosluk-2) hsl(var(--surface-card))', lineHeight: '28px', textAlign: 'center' }
    : { display: 'flex', alignItems: 'center', justifyContent: 'center' };
  return <span aria-hidden="true" style={{ width: 'var(--bosluk-28)', height: 'var(--bosluk-28)', borderRadius: '50%', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-overline)', fontWeight: 700, ...konum }}>{no}</span>;
}

function GorselYuva({ baslik, gorseller, atif, mobil, genislik, style }: { baslik?: string; gorseller: FeatureSlotGorsel[]; atif?: string; mobil: boolean; genislik?: string; style?: React.CSSProperties }) {
  const G = gorseller.filter((g) => g && g.src);
  if (!G.length) return null;
  return (
    <div style={{ boxSizing: 'border-box', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', width: genislik, maxWidth: '100%', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', ...style }}>
      <SectionHeading baslik={baslik} mobil={mobil} />
      <div style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'repeat(' + G.length + ', minmax(0,1fr))', gap: mobil ? '12px' : '24px' }}>
        {G.map((g, i) => (
          <figure key={i} style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
            <div style={{ position: 'relative', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--bosluk-12)', minHeight: mobil ? '180px' : '220px', boxSizing: 'border-box' }}>
              <span style={{ position: 'relative', display: 'inline-block', lineHeight: 0 }}>
                <img src={g.src} alt={g.alt || ''} style={{ display: 'block', maxWidth: '100%', maxHeight: mobil ? '170px' : '210px' }} />
                {g.isaret ? <IsaretNo no={i + 1} ustunde={g.isaret} /> : null}
              </span>
            </div>
            <figcaption style={{ display: 'grid', gridTemplateColumns: g.isaret ? 'var(--bosluk-28) minmax(0,1fr)' : 'minmax(0,1fr)', gap: 'var(--bosluk-10)' }}>
              {g.isaret ? <IsaretNo no={i + 1} /> : null /* numara yalnız görselde işaret varsa (Recep 11-01) */}
              <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}><b style={{ fontSize: 'var(--size-body-small)', fontWeight: 600 }}>{g.etiket}</b>{g.aciklama ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{g.aciklama}</span> : null}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      {atif ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>{atif}</span> : null}
    </div>
  );
}

export function FeatureSlot({ deger, birim, etiket, olcek, isaret, not, kompakt = false, genislik, gorseller, baslik, atif, mobil, style }: FeatureSlotProps) {
  if (gorseller) return <GorselYuva baslik={baslik} gorseller={gorseller} atif={atif} mobil={mobil ?? kompakt} genislik={genislik} style={style} />;
  if (deger === undefined || deger === null || String(deger).trim() === '') return null;
  const o = olcek && olcek.max > olcek.min ? olcek : null;
  const serit = (h: number, ust: number | string) => o ? (
    <div aria-hidden="true" style={{ position: 'relative', height: h + 'px', marginTop: ust }}>
      <span style={{ position: 'absolute', left: 0, right: 0, top: (h - 6) / 2 + 'px', height: 'var(--bosluk-6)', borderRadius: '3px', background: 'linear-gradient(90deg, hsl(var(--pq-ton-1)), hsl(var(--border-control)))' }}></span>
      {isaret && isaret.tur === 'bolum' ? <span data-isaret="bolum" style={{ position: 'absolute', left: yuzde(isaret.bas, o) + '%', width: (yuzde(isaret.son, o) - yuzde(isaret.bas, o)) + '%', top: (h - 10) / 2 + 'px', height: 'var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--primary-navy))' }}></span> : null}
      {isaret && isaret.tur === 'nokta' ? <span data-isaret="nokta" style={{ position: 'absolute', left: yuzde(isaret.deger, o) + '%', top: (h - 14) / 2 + 'px', width: 'var(--bosluk-14)', height: 'var(--bosluk-14)', marginLeft: '-7px', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--primary-navy))', boxShadow: '0 0 0 3px hsl(var(--surface-card))' }}></span> : null}
    </div>
  ) : null;
  const sayi = (px: number) => <span style={{ fontFamily: 'var(--font-baslik)', fontSize: px + 'px', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 0.9, color: 'hsl(var(--primary-navy))', flex: 'none' }}>{deger}</span>;
  const birimEl = (bpx: number, epx: number) => (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
      {birim ? <b style={{ fontSize: bpx + 'px', fontWeight: 700, lineHeight: 1.2, color: 'hsl(var(--text-strong))' }}>{birim}</b> : null}
      {etiket ? <span style={{ fontSize: epx + 'px', lineHeight: 1.3, color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>{etiket}</span> : null}
    </span>
  );
  const kap: React.CSSProperties = { boxSizing: 'border-box', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', width: genislik, maxWidth: '100%' };
  if (kompakt) {
    return (
      <div style={{ ...kap, display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', ...style }}>
        {sayi(40)}
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
          {birimEl(14, 12)}
          {serit(14, 0)}
        </span>
      </div>
    );
  }
  return (
    <div style={{ ...kap, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
        {sayi(56)}
        {birimEl(16, 14)}
      </div>
      {serit(22, '4px')}
      {o && o.etiketler && o.etiketler.length ? <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)', fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{o.etiketler.map((e, i) => <span key={i}>{e}</span>)}</div> : null}
      {not ? <span style={{ fontSize: 'var(--size-overline)', lineHeight: 1.45, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{not}</span> : null}
    </div>
  );
}
