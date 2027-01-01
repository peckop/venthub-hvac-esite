'use client'
import React from 'react';

export interface InfoRow {
  ad: string;
  deger?: string;
  /** Dikkat: kiremit. */
  uyari?: boolean;
  /** Tamam: yeşil ✓ (değer yoksa yalnız ✓). */
  ok?: boolean;
  /** Satır düğme olur: tek tıkla düzelt / git. */
  onClick?: () => void;
}
export interface InfoCard {
  id?: string;
  baslik: string;
  /** Başlığın sağında kısa sayı ("2 eksik"). */
  sag?: string;
  uyari?: boolean;
  metin?: string;
  satirlar?: InfoRow[];
  eylem?: { ad: string; onClick: () => void };
  /** Oran çubuğu (0–100), ör. kâr marjı. uyari: eşik altında kiremit. */
  cubuk?: { oran: number; yazi?: string; uyari?: boolean; etiket?: string };
}
export interface InfoBoxProps {
  kartlar: InfoCard[];
  etiket?: string;
  /** 'serit': tek satır durum şeridi (G+F kurucu, belge başında). Varsayılan: dar kutu. */
  kip?: 'serit';
  /** 12-01 d-16 OPS-504: kutular başlıktan katlanır (panel yeni görünümde varsayılan açık); kapalıyken başlıkta kısa özet (sag ya da ilk satır). Seçim kişi + ekran türü başına hatırlanır. Dize verilirse ekran anahtarı; false kapatır. */
  katlanir?: boolean | string;
  /** 12-02 d-33: katlanırken, kullanıcının kayıtlı seçimi yoksa başta kapalı açılacak kutu kimlikleri. Verilmezse hepsi açık (bugünkü davranış). */
  kapaliBasla?: string[];
  style?: React.CSSProperties;
}

/* InfoBox · Bilgi kutusu — belge ve kayıt kalıbının sağ dar kutusu (D düzeni · Recep 11-06 "D olsun").
 * İçerik kimin baktığına ve aşamaya göre çağırandan gelir; kutu yalnız çizer. Kartlar alt alta, ince çizgiyle ayrılır.
 * Satır: ad · değer; uyari = kiremit, ok = yeşil ✓; onClick verilirse satır düğme olur (tek tıkla düzelt / git).
 * Masaüstünde yapışık (sayfa kayınca yerinde kalır); dar ekranda belge altına iner (çağıranın ızgarası). */
/* 12-01 d-16 OPS-504 (Recep, bütün ekranlar): kutu başlığına basınca tek satıra katlanır; kapalıyken başlıkta kısa özet (kart.sag ya da ilk satır "ad · değer"). Seçim kişi başına, ekran türü başına hatırlanır (önizlemede tarayıcı deposu 'vh-kutu-kapali:<ekran>:<kişi>'; canlıda kullanıcı ayarı). Kaldırma ve sürükleme yok. */
const kutuAnahtar = (ekran: string | undefined) => { let kisi = ''; try { const MD = (window as Window & { VHModul?: { kullanici?: { liste?: () => Array<{ ben?: boolean; ad?: string; eposta?: string } | null> } } }).VHModul, u = MD && MD.kullanici && MD.kullanici.liste ? MD.kullanici.liste().find((x) => x && x.ben) : null; kisi = u ? u.ad || u.eposta || '' : ''; } catch {} let e0 = ekran; if (!e0) { try { const q = new URLSearchParams(location.search); e0 = location.pathname.split('/').pop() + (q.get('tur') ? ':' + q.get('tur') : ''); } catch { e0 = ''; } } return 'vh-kutu-kapali:' + e0 + ':' + kisi; };
function useKapali(acik: boolean, ekran: string, ilk?: string[]): [string[], (id: string) => void] {
  const an = React.useMemo(() => (acik ? kutuAnahtar(ekran) : ''), [acik, ekran]);
  const [K, setK] = React.useState<string[]>(() => { if (!an) return []; try { const v = localStorage.getItem(an); if (v == null && Array.isArray(ilk)) return ilk.slice() /* 12-02 d-33: kayıtlı seçim yoksa başlangıçta kapalı kutular (isteğe bağlı) */; return JSON.parse(v || '[]') || []; } catch { return []; } });
  const degis = (id: string) => setK((o) => { const n = o.includes(id) ? o.filter((x) => x !== id) : o.concat([id]); try { localStorage.setItem(an, JSON.stringify(n)); } catch {} return n; });
  return [K, degis];
}
export function InfoBox({ kartlar = [], etiket, kip, katlanir, kapaliBasla, style }: InfoBoxProps) {
  /* kip 'serit' (11-28 G+F kurucu): tek satır durum şeridi — kart adı · sayı · satırlar yan yana; düğme satırı alana götürür. Sığmazsa alt satıra sarar. */
  /* 11-29 G1 (Recep v4-41 · görsel 01/05): panelin yeni görünümünde sağ sütun şerit değil, satırlı kartlar (Sıradaki adım · Müşteri özeti · Kâr) */
  if (kip === 'serit' && typeof document !== 'undefined' && document.documentElement.dataset.gorsel === '2') kip = undefined;
  const katOn = kip !== 'serit' && (katlanir != null ? !!katlanir : typeof document !== 'undefined' && document.documentElement.dataset.gorsel === '2'), [KAP, kapDegis] = useKapali(katOn, typeof katlanir === 'string' ? katlanir : '', kapaliBasla);
  if (kip === 'serit') return (
    <aside data-bilgi-kutusu="serit" aria-label={etiket} style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-2) var(--bosluk-24)', minWidth: 0, padding: '0 var(--bosluk-12)', borderLeft: 'var(--cizgi-kalin, 3px) solid hsl(var(--uyari-renk, var(--action-terracotta-deep)))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))', ...style }}>
      {kartlar.filter(Boolean).map((k, i) => (
        <section key={k.id || i} data-bilgi-kart={k.id || ''} style={{ flex: '0 1 auto', minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-2) var(--bosluk-12)', minHeight: 'var(--kontrol-32, 32px)', paddingLeft: i ? 'var(--bosluk-24)' : 0, borderLeft: i ? 'var(--cizgi-ince) solid hsl(var(--border-hairline))' : 0 }}>
          <h3 style={{ margin: 0, flex: '0 0 auto', display: 'flex', gap: 'var(--bosluk-6)', whiteSpace: 'nowrap', fontSize: 'var(--size-body-small)', fontWeight: 700, color: k.uyari ? 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))' : 'hsl(var(--text-strong))' }}><span>{k.baslik}</span>{k.sag ? <span style={{ fontWeight: 600, color: 'hsl(var(--text-body))' }}>{'· ' + k.sag}</span> : null}</h3>
          {k.metin ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{k.metin}</span> : null}
          {(k.satirlar || []).map((s, j) => { const renk = s.uyari ? 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))' : s.ok ? 'hsl(var(--accent-air-green))' : 'hsl(var(--text-body))'; const ic = <>{s.ad}{s.deger ? <b style={{ fontWeight: 600, color: renk, fontVariantNumeric: 'tabular-nums' }}>{s.deger}</b> : s.ok ? <b style={{ color: renk }}>{'\u2713'}</b> : null}</>; const st: React.CSSProperties = { position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: 'var(--kontrol-32, 32px)', fontFamily: 'inherit', fontSize: 'inherit', color: 'hsl(var(--text-body))' }; return s.onClick ? <button data-ds-ozel="ozel" key={j} type="button" onClick={s.onClick} style={{ ...st, whiteSpace: 'nowrap', padding: '0 var(--bosluk-8)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kucuk)', background: 'transparent', color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'max(100%, var(--hedef-min, 36px))', transform: 'translateY(-50%)' }}></span>{ic}{' \u2192'}</button> : <span key={j} style={st}>{ic}</span>; })}
          {k.eylem ? <button data-ds-ozel="ozel" type="button" onClick={k.eylem.onClick} style={{ position: 'relative', minHeight: 'var(--bosluk-32, 32px)', padding: 0, border: 0, background: 'none', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 700, color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'max(100%, var(--hedef-min, 36px))', transform: 'translateY(-50%)' }}></span>{k.eylem.ad + ' \u2192'}</button> : null}
        </section>
      ))}
    </aside>
  );
  const kartG = typeof document !== 'undefined' && document.documentElement.dataset.gorsel === '2' /* 11-29 yeniden yapı C (görsel 01/05): yeni görünümde her bilgi ayrı kart */;
  return (
    <aside data-bilgi-kutusu="" aria-label={etiket} style={{ display: 'flex', flexDirection: 'column', gap: kartG ? 'var(--bosluk-8)' : 'var(--bosluk-16)', minWidth: 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))', ...style }}>
      {kartlar.filter(Boolean).map((k, i) => (
        <section key={k.id || i} data-bilgi-kart={k.id || ''} style={{ display: 'flex', flexDirection: 'column', gap: 0, paddingTop: i ? 'var(--bosluk-12)' : 0, borderTop: i ? 'var(--cizgi-ince) solid hsl(var(--border-hairline))' : 0, ...(kartG ? { flex: '0 0 auto', width: '100%', boxSizing: 'border-box', padding: 'var(--bilgi-kart-dolgu, var(--bosluk-10) var(--bosluk-12))', background: 'var(--bilgi-kart-zemin, hsl(var(--surface-card)))', border: 'var(--bilgi-kart-kenar, var(--cizgi-ince) solid hsl(var(--border-hairline)))', borderRadius: 'var(--bilgi-kart-kose, var(--bosluk-8))', gap: 'var(--bilgi-kart-aralik, 0)' } : {}) /* 12-01 d-18: kutu görünüşü değişkenden (kalıp 14 .pt-yan-kutu: panel-gorunum.css) */ }}>
          {katOn && k.baslik ? (() => { const kid = k.id || String(i), kp = KAP.includes(kid), s0 = (k.satirlar || [])[0], oz = k.sag || (kp && s0 ? [s0.ad, s0.deger].filter((x) => x != null && x !== '').join(' · ') : ''); return <h3 data-bilgi-baslik="" style={{ margin: kp ? 0 : '0 0 var(--bosluk-6)', fontSize: 'var(--bilgi-baslik-boy, var(--size-body-small))', fontWeight: 700, textTransform: 'var(--bilgi-baslik-harf, none)', letterSpacing: 'var(--bilgi-baslik-aralik, normal)' } /* 12-01 d-20 kalıp 14: BÜYÜK HARF küçük kalın (panel-gorunum.css) */}><button type="button" aria-expanded={!kp} onClick={() => kapDegis(kid)} style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', width: '100%', minHeight: 'var(--kontrol-28, 28px)', padding: 0, border: 0, background: 'transparent', font: 'inherit', letterSpacing: 'normal', textAlign: 'left', color: k.uyari ? 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))' : 'hsl(var(--text-strong))', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'var(--hedef-min)', transform: 'translateY(-50%)' }}></span><span style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-6)', minWidth: 0 }}><span aria-hidden="true" style={{ flex: 'none', width: 'var(--bosluk-10)', color: 'hsl(var(--text-body))', fontWeight: 400 }}>{kp ? '\u25B8' : '\u25BE'}</span><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{k.baslik}</span></span>{oz ? <span style={{ flex: '0 1 auto', minWidth: 0, fontWeight: 600, color: 'hsl(var(--text-body))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{oz}</span> : null}</button></h3>; })() : <h3 style={{ margin: '0 0 var(--bosluk-6)', display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)', fontSize: 'var(--bilgi-baslik-boy, var(--size-body-small))', fontWeight: 700, textTransform: 'var(--bilgi-baslik-harf, none)', letterSpacing: 'var(--bilgi-baslik-aralik, normal)', color: k.uyari ? 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))' : 'hsl(var(--text-strong))' }}><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{k.baslik}</span>{k.sag ? <span style={{ flex: 'none', fontWeight: 600, color: 'hsl(var(--text-body))' }}>{k.sag}</span> : null}</h3>}
          {katOn && k.baslik && KAP.includes(k.id || String(i)) ? null : <React.Fragment>
          {k.metin ? <p style={{ margin: '0 0 var(--bosluk-6)', fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{k.metin}</p> : null}
          {(k.satirlar || []).map((s, j) => {
            const renk = s.uyari ? 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))' : s.ok ? 'hsl(var(--accent-air-green))' : 'hsl(var(--text-strong))';
            const ic = <><span style={{ minWidth: 0, color: 'hsl(var(--text-body))', textAlign: 'left', overflowWrap: 'anywhere' }}>{s.ad}</span><span style={{ flex: 'none', fontWeight: 600, color: s.onClick && !s.uyari && !s.ok ? 'hsl(var(--primary-navy))' : renk, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{s.ok && !s.deger ? '\u2713' : s.deger}{s.onClick ? ' \u2192' : ''}</span></>;
            const st: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--kontrol-32, 32px)', padding: 'var(--bosluk-2) 0', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontFamily: 'inherit', fontSize: 'inherit', lineHeight: 1.35 };
            return s.onClick ? <button data-ds-ozel="ozel" key={j} type="button" onClick={s.onClick} style={{ ...st, position: 'relative', width: '100%', border: 0, borderBottom: st.borderBottom, background: 'transparent', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }}></span>{ic}</button> /* 11-06 karar (ds-karar-2026-11-06-basma-alani): görünüş 32 kalır, basma alanı --hedef-min görünmez katman */ : <div key={j} style={st}>{ic}</div>;
          })}
          {k.cubuk ? <div data-bilgi-cubuk="" role="img" aria-label={k.cubuk.etiket || ''} style={{ position: 'relative', height: 'var(--bosluk-16)', marginTop: 'var(--bosluk-8)', borderRadius: 'var(--bosluk-8)', background: 'hsl(var(--surface-subtle))', overflow: 'hidden' }}><span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: Math.max(0, Math.min(100, Number(k.cubuk.oran) || 0)) + '%', background: k.cubuk.uyari ? 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))' : 'hsl(var(--accent-air-green))' }}></span>{k.cubuk.yazi ? <span style={{ position: 'relative', display: 'block', paddingLeft: 'var(--bosluk-6)', fontSize: 'var(--size-caption)', lineHeight: 'var(--bosluk-16)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{k.cubuk.yazi}</span> : null}</div> : null /* 11-29 Recep (görsel 01): Kâr analizi çubuğu */}
          {k.eylem ? <button data-ds-ozel="ozel" type="button" onClick={k.eylem.onClick} style={{ alignSelf: 'flex-start', marginTop: 'var(--bosluk-6)', position: 'relative', minHeight: 'var(--bosluk-32, 32px)', padding: 0, border: 0, background: 'none', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 700, color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }}></span>{k.eylem.ad + ' \u2192'}</button> : null}
          </React.Fragment>}
        </section>
      ))}
    </aside>
  );
}
