'use client';

import React from 'react';
import { AyarKalipCtx } from '../shell/ayarKalip';
import { BOS_SATIR, useAlanDuyurusu } from './alanHata';

/* SettingRow — ayar satırı (11-05 · Recep "her modülün ayarını seninle mi konuşacağız"): bütün ayar sayfaları bu satırla kurulur.
 * Kalıp ayarlar-tek-yer.html (Esas): ad + açıklama solda, denetim sağda; satırlar ince çizgiyle ayrılır. Ürüne özgü bir şey bilmez. */
/** Pencereye global olarak bağlanan ayar durumu ve sözlük yardımcıları (VHModul · VHKatalog); yoksa satır durum çizmez. */
interface AyarDurumu { farkli?: boolean; varsayilan?: string; kim?: string; t?: string; etki?: string }
interface VHPencere {
  VHModul?: { ayarDurum?: (htmlFor: string) => AyarDurumu | null };
  VHKatalog?: { sozlukAnlik?: () => Record<string, string> };
}
/** Satırın hata yazısının kimliği: içteki alan bunu aria-describedby'ına ekler (STS-27). */
export const AyarHataCtx = React.createContext<string | undefined>(undefined);
export interface SettingRowProps {
  ad: string;
  aciklama?: string;
  /** Denetimin id'si (TextField id) — ad <label> olur. */
  htmlFor?: string;
  /** Denetim geniş (çok satır metin, liste): satırın altında tam genişlikte. */
  genis?: boolean;
  /** Hata yazısı (11-15): satırın altında tam genişlikte. Denetime yalnız çerçeve (hata: true) verilir. */
  hata?: string;
  /** Grubun ilk satırı: üst çizgi yok. */
  ilk?: boolean;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}
export function SettingRow({ ad, aciklama, htmlFor, genis = false, ilk = false, hata, children, style }: SettingRowProps) {
  const Ad: React.ElementType = htmlFor ? 'label' : 'span';
  const otoHata = React.useId(), hataId = hata ? 'vh-ay-' + otoHata.replace(/[^a-zA-Z0-9_-]/g, '') + '-hata' : undefined;
  const duyuru = useAlanDuyurusu();
  const VP = (typeof window !== 'undefined' ? window : {}) as unknown as VHPencere;
  /* f-117 karar 52/53: ayar durumu tek yerden (VHModul.ayarDurum): varsayılandan farklı rozeti · son değiştiren kim/ne zaman · etkilediği yer. Metinler sözlükten (VHKatalog.metin). */
  const D = typeof window !== 'undefined' && htmlFor && VP.VHModul?.ayarDurum ? VP.VHModul.ayarDurum(htmlFor) : null, T = (k: string, o?: Record<string, string>) => { const M0: Record<string, string> = VP.VHKatalog?.sozlukAnlik ? VP.VHKatalog.sozlukAnlik() : {}; let x = M0[k] || k; Object.entries(o || {}).forEach(([a, b]) => { x = x.replace('{' + a + '}', b); }); return x; };
  const durumEl = D && (D.farkli || D.kim || D.etki) ? <span data-ayar-durum="" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-4) var(--bosluk-8)', alignItems: 'center', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{D.farkli ? <span data-ayar-farkli="" title={T('ay.vars', { v: D.varsayilan || '—' })} style={{ padding: '0 var(--bosluk-6)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--p2-tint))', color: 'hsl(var(--text-strong))', fontWeight: 600 }}>{T('ay.farkli')}</span> : null}{D.kim || D.t ? <span>{T('ay.son', { k: D.kim || '—', t: String(D.t || '').slice(0, 16).replace('T', ' ') })}</span> : null}{D.etki ? <span>{T(D.etki)}</span> : null}</span> : null;
  if (React.useContext(AyarKalipCtx)) return ( /* f-5 d-62: ayarlar kalıbının ayar satırı (pt-ayar-satir); kim / ne zaman sütunu verisi yok */
    <div data-ayar-satiri="" className={'pt-ayar-satir' + (genis ? ' genis' : '')} style={style}>
      <div className="pt-ayar-bilgi"><div className="pt-ayar-ad-satir"><Ad htmlFor={htmlFor}>{ad}</Ad></div>{aciklama ? <div className="pt-ayar-aciklama">{aciklama}</div> : null}{durumEl}</div>
      <div className="pt-ayar-kontrol"><AyarHataCtx.Provider value={hataId}>{children}</AyarHataCtx.Provider></div>
      <p id={hataId} aria-live={duyuru} data-ayar-hata={hata ? '' : undefined} className={hata ? 'pt-ayar-hata' : undefined} style={hata ? undefined : BOS_SATIR}>{hata || null}</p>
    </div>
  );
  return (
    <div data-ayar-satiri="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 'var(--bosluk-8) var(--bosluk-24)', padding: 'var(--bosluk-16) 0', borderTop: ilk ? 0 : 'var(--cizgi-ince) solid hsl(var(--border-row))', fontFamily: 'var(--font-sans)', ...style }}>
      <div style={{ flex: genis ? '1 1 100%' : '1 1 260px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <Ad htmlFor={htmlFor} style={{ fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{ad}</Ad>
        {aciklama ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{aciklama}</span> : null}{durumEl}
      </div>
      <div style={{ flex: genis ? '1 1 100%' : '0 1 var(--ayar-kontrol)', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}><AyarHataCtx.Provider value={hataId}>{children}</AyarHataCtx.Provider></div>
      <p id={hataId} aria-live={duyuru} data-ayar-hata={hata ? '' : undefined} style={hata ? { flex: '1 1 100%', margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.45, color: 'hsl(var(--status-danger))', textWrap: 'pretty' } : BOS_SATIR}>{hata || null}</p>{/* 11-15 tur 11: hata satırın tam genişliğinde (denetim sütununda 5 satıra kırılıyordu) */}
    </div>
  );
}
