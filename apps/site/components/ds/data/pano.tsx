'use client';

import React from 'react';
import { Button } from '../button/Button';
import { basHarf } from '../shell/KiyasBaglam';
import type { VhPencere } from '../shell/vh-global';
import { PanoOzet } from './PanoOzet';
import type { DataTablePanoKart, DataTableProps, DataTableSatir } from './DataTable';

/** Pano kartı ve görünümü için dış bağlar (arşivde tipsizdi; DataTable çağrısından çıkarıldı). */
export type PanoRozet = (o: { rozetler: Array<{ ad: string; sinif?: 'nesnel' | 'hukum' | 'soluk' | 'tehlike' }> }) => React.ReactNode;
/** Sürüklenen kartın öznitelikleri (pano.onTasi verilince). */
export type PanoSurukle = React.HTMLAttributes<HTMLElement> & { draggable?: boolean; 'data-suruk'?: string };
export interface PanoKartProps {
  r: DataTableSatir;
  durumGoster?: boolean;
  kartKip?: boolean;
  telKip?: boolean;
  onSatir?: (id: string) => void;
  onCift?: (id: string) => React.MouseEventHandler<HTMLElement> | undefined;
  onTik?: (id: string) => React.MouseEventHandler<HTMLElement> | undefined;
  sagTik: (id: string) => React.MouseEventHandler<HTMLElement> | undefined;
  rozet: PanoRozet;
  ucNokta?: (id: string) => React.ReactNode;
  bakilan?: boolean;
  surukle?: PanoSurukle | null;
}
type PanoSutunEl = NonNullable<DataTableProps['pano']>['sutunlar'][number] & { L: DataTableSatir[] };
export interface PanoGorunumProps {
  kokRef: React.Ref<HTMLDivElement>;
  pano: NonNullable<DataTableProps['pano']>;
  satirlar: DataTableSatir[];
  etiket?: string;
  onSatir?: (id: string) => void;
  sagTik: (id: string) => React.MouseEventHandler<HTMLElement> | undefined;
  eskiKart: (r: DataTableSatir) => React.ReactNode;
  rozet: PanoRozet;
  ust?: React.ReactNode;
  menEl?: React.ReactNode;
  M: (k: string, v?: Record<string, string | number>) => string;
}


/* 11-30 d-5 · Pano görünümü (DataTable kip="pano"). Kalıp: referans/gemini-2026-11-29/10-teklif-panosu.html (Recep beğendi).
 * Stil tek yer: tokens/pano.css (vh-pano-* sınıfları, !important yok). Satır içi stil yalnız çalışma anı değeri: pay çubuğu ve kâr çubuğu genişliği (veri), ızgaranın sütun sayısı ve görünür yüksekliği (--pano-n, --pano-h).
 * 12-03 OPS-540 (Recep onaylı): pano.onTasi verilirse kart sürüklenir, sütuna bırakılınca onTasi(id, sütun) — kural sayfada (VHBelge.gecis); kart yerinden oynamaz, durum değişirse veriyle yeni sütuna geçer, izin yoksa yerinde kalır. Verilmezse yalnız gösterir (11-30 c-10); karta basınca / Enter → onSatir, sağ tık → satır menüsü. Kartın içeriği sayfadan gelir (satır.panoKart); yoksa DataTable'ın kartı (eskiKart). */
/* 11-30 d-6/d-8: sayfa kaymaz — öğe kayan alanın (pencere ya da kaydırılan kap) kalan yüksekliğini doldurur: yeni boy = bugünkü boy + (görünür yükseklik − içerik yüksekliği). Altındaki her şey hesaba kendiliğinden girer; sığmazsa en az enAz (o zaman sayfa kayar).
 * d-8: başlık satırı sonradan dolunca (PanoOzet) yeniden ölçülür (ResizeObserver: kayan alan ve içeriği). Pano ve Teklif tablosu aynı hesabı kullanır. */
export function useKalanYukseklik(ref: React.RefObject<HTMLElement | null>, enAz = 200) {
  const [h, setH] = React.useState<number | null>(null);
  React.useLayoutEffect(() => { const el = ref.current; if (!el) return undefined; let sp = el.parentElement; while (sp && sp !== document.body && sp !== document.documentElement && !/(auto|scroll)/.test(getComputedStyle(sp).overflowY)) sp = sp.parentElement; const pen = !sp || sp === document.body || sp === document.documentElement, D = document.documentElement;
    const olc = () => { if (!el.isConnected) return; const er = el.getBoundingClientRect(), kr = pen ? { top: 0 } : sp!.getBoundingClientRect(), gorAlt = pen ? window.innerHeight : kr.top + sp!.clientHeight, eskiH = el.style.height; const buyuk = Math.max(enAz, Math.floor(gorAlt - er.top)); el.style.height = buyuk + 'px'; const tasma = pen ? Math.max(D.scrollHeight, document.body.scrollHeight) - window.innerHeight : sp!.scrollHeight - sp!.clientHeight; el.style.height = eskiH; const v = Math.max(enAz, buyuk - Math.max(0, tasma)); setH((o) => (o == null || Math.abs(o - v) > 1 ? v : o)); } /* 12-01 d-12: öğe önce görünür alanın tamamına açılır, taşan kadar geri alınır (kabuk en az 100vh uzadığı için içerik altı ölçülemiyordu; 1440'ta altta 220 px boş, 530'da dıştan kayma) */;
    let r = 0; const sonra = () => { cancelAnimationFrame(r); r = requestAnimationFrame(olc); };
    olc(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sonra) : null; if (ro) { ro.observe(pen ? document.body : sp!); const ic0 = pen ? document.body.firstElementChild : sp!.firstElementChild; if (ic0) ro.observe(ic0); }
    window.addEventListener('resize', sonra); return () => { cancelAnimationFrame(r); if (ro) ro.disconnect(); window.removeEventListener('resize', sonra); }; }) /* her çizimde (öğe sonradan da gelebilir: görünüm değişimi) */;
  return h;
}
/* 12-01 d-11: Teklif kartı tek parça — Pano sütununda ve Kart görünümünde aynı (görsel 10 kart kalıbı uploads/10-teklif-kartlari-5.html). kartKip: başlıkta durum rozeti + kalan süre + ⋯; numarasız taslakta başlık müşteri adı (k.noYok), müşteri satırı yinelenmez. */
export function PanoKart({ r, durumGoster, kartKip = false, telKip = false, onSatir, onCift, onTik, sagTik, rozet, ucNokta, bakilan, surukle }: PanoKartProps) {
  const k = r.panoKart as DataTablePanoKart, noAd = kartKip && k.noYok ? k.musteri : k.no;
  if (telKip) return (
    /* TSR-105 axe: <article role="listitem"> geçersizdi (article için listitem rolü yok); kart <div role="listitem"> olur, sınıf ve davranış aynı. */
    <div className="vh-pano-kart" data-kip="tel" data-gecikti={k.gecikti ? '' : undefined} role="listitem" tabIndex={0} aria-label={k.etiket || k.no} data-dt-kart="" onClick={() => onSatir && onSatir(r.id)} onKeyDown={(e) => { if (e.key === 'Enter' && onSatir) { e.preventDefault(); onSatir(r.id); } }} onContextMenu={sagTik(r.id)}>
      <div className="vh-pano-k-ust"><span className="vh-pano-k-no" title={noAd}>{noAd}</span>{k.rev ? <span className="vh-pano-k-rev">{k.rev}</span> : null}<span className="vh-pano-k-haplar">{k.kalan ? <span className="vh-pano-hap" data-ton={k.kalan.ton} title={k.kalan.ipucu}>{k.kalan.yazi}</span> : null}</span></div>
      <div className="vh-pano-k-alt">{k.noYok ? <span></span> : <span className="vh-pano-k-musteri" title={k.musteri}>{k.musteri}</span>}{k.tutar ? <span className="vh-pano-k-tutar">{k.tutar}</span> : null}</div>
      <div className="vh-pano-k-ikincil"><span>{[k.proje].filter(Boolean).join(' · ')}{k.proje && k.durum ? ' · ' : ''}</span>{k.durum ? rozet({ rozetler: [k.durum] }) : null}</div>
      {k.adim || k.gecikti || k.kar || k.kisi ? <div className="vh-pano-k-alt"><span className="vh-pano-k-adim" title={[k.gecikti && k.gecikti.ipucu, k.adim].filter(Boolean).join(' · ')}>{k.gecikti ? <strong className="vh-pano-gecikti">{k.gecikti.yazi}</strong> : null}{k.gecikti && k.adim ? ' · ' : ''}{k.adim || ''}</span>{k.kar ? <span className="vh-pano-k-kar" data-eksi={k.kar.eksi ? '' : undefined} title={k.kar.ipucu}><span>{k.kar.yazi}</span><span className="vh-pano-kar-cubuk" aria-hidden="true"><span style={{ width: k.kar.yuzde + '%' } /* çalışma anı */}></span></span></span> : null}{k.kisi ? <span className="vh-pano-kisi" data-ben={k.kisi.ben ? '' : undefined} role="img" aria-label={(k.kisi.etiket ? k.kisi.etiket + ': ' : '') + k.kisi.ad} title={k.kisi.ad}>{basHarf(k.kisi.ad)}</span> : null}</div> : null}
    </div>
  ) /* 12-01 d-12 (telefon kalıbı uploads/10-teklif-telefon-5.html): no + kalan süre · müşteri + tutar · proje, şehir + durum · sıradaki iş + kâr + sorumlu. Aynı veri (r.panoKart). */;
  return (
      <div className="vh-pano-kart" {...(surukle || {})} data-kip={kartKip ? 'kart' : undefined} data-bakilan={bakilan ? '' : undefined} data-gecikti={k.gecikti ? '' : undefined} role="listitem" tabIndex={0} aria-label={k.etiket || k.no} data-dt-kart="" onDoubleClick={onCift ? onCift(r.id) : onTik && onSatir ? (e) => { if ((e.target as Element).closest('button,a,input,label,select,textarea')) return; onSatir(r.id); } : undefined /* f-50 KIRIK-1: tek tık hızlı bakışsa çift tık formu açar (DataTable ciftTik ile aynı kural) */} onClick={onTik ? onTik(r.id) : () => onSatir && onSatir(r.id)} onKeyDown={(e) => { if (e.key === 'Enter' && onSatir) { e.preventDefault(); onSatir(r.id); } }} onContextMenu={sagTik(r.id)}>
        {kartKip ? <div className="vh-pano-k-ust"><span className="vh-pano-k-no" title={noAd}>{noAd}</span>{k.rev ? <span className="vh-pano-k-rev">{k.rev}</span> : null}<span className="vh-pano-k-haplar">{k.durum ? rozet({ rozetler: [k.durum] }) : null}{k.kalan ? <span className="vh-pano-hap" data-ton={k.kalan.ton} title={k.kalan.ipucu}>{k.kalan.yazi}</span> : null}{ucNokta ? ucNokta(r.id) : null}</span></div>
        : <div className="vh-pano-k-ust"><span className="vh-pano-k-no" title={k.no}>{k.no}</span>{k.rev ? <span className="vh-pano-k-rev">{k.rev}</span> : null}{durumGoster && k.durum ? <span className="vh-pano-k-durum">{rozet({ rozetler: [k.durum] })}</span> : k.kalan ? <span className="vh-pano-hap" data-ton={k.kalan.ton} title={k.kalan.ipucu}>{k.kalan.yazi}</span> : null}</div>}
        {kartKip && k.noYok ? null : <div className="vh-pano-k-musteri" title={k.musteri}>{k.musteri}</div>}
        {k.proje || (k.resimler && k.resimler.length) ? <div className="vh-pano-k-ikincil"><span title={k.proje || undefined}>{k.proje || ''}</span>{k.resimler && k.resimler.length ? <span className="vh-pano-k-resim">{k.resimler.map((x, i) => <img key={i} src={x.src} alt={x.ad || ''} title={x.ad || undefined} loading="lazy" decoding="async" />)}</span> : null}</div> : null}
        {(() => {
          const metaEl = k.meta && k.meta.length ? <div className="vh-pano-k-meta" style={k.asama && kartKip ? { flex: '0 1 auto', minWidth: 0 } : undefined}>{k.meta.map((m, i) => <span key={i} data-sabit={m.sabit ? '' : undefined} title={m.ipucu || undefined}>{m.yazi}</span>)}</div> : null;
          if (!k.asama || !kartKip) return metaEl;
          /* Kart aşama zinciri (prototip kart.json pt-asama-izgi): sol beş nokta, sağ meta; yalnız Kart görünümünde, Pano'da yok */
          const nokta = (dolu: boolean): React.CSSProperties => ({ width: 7, height: 7, borderRadius: 999, boxSizing: 'border-box', border: '1.5px solid hsl(var(--primary-navy))', background: dolu ? 'hsl(var(--primary-navy))' : 'transparent', display: 'inline-block', flex: 'none' });
          const parca = [] as React.ReactNode[];
          for (let i = 0; i < k.asama.toplam; i++) { if (i) parca.push(<span key={'b' + i} aria-hidden="true" style={{ width: 8, height: 1.5, background: 'hsl(var(--border-control))', display: 'inline-block', flex: 'none' }}></span>); parca.push(<span key={'n' + i} aria-hidden="true" data-asama-nokta={i < k.asama.dolu ? "dolu" : "bos"} style={nokta(i < k.asama.dolu)}></span>); }
          return <div className="vh-pano-k-asama" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', minWidth: 0 }}><span role="img" aria-label={k.asama.ipucu} title={k.asama.ipucu} style={{ display: 'inline-flex', alignItems: 'center', gap: 'calc(var(--bosluk-6) / 2)', flex: 'none' }}>{parca}</span>{metaEl}</div>;
        })()}
        {k.adim || k.gecikti ? <div className="vh-pano-k-adim" title={[k.gecikti && k.gecikti.ipucu, k.adim].filter(Boolean).join(' · ')}>{k.gecikti ? <strong className="vh-pano-gecikti">{k.gecikti.yazi}</strong> : null}{k.gecikti && k.adim ? ' · ' : ''}{k.adim || ''}</div> : null}
        {k.tutar || k.kar || k.kisi ? <div className="vh-pano-k-alt">{k.tutar ? <span className="vh-pano-k-tutar">{k.tutar}</span> : null}{k.kar ? <span className="vh-pano-k-kar" data-eksi={k.kar.eksi ? '' : undefined} title={k.kar.ipucu}><span>{k.kar.yazi}</span><span className="vh-pano-kar-cubuk" aria-hidden="true"><span style={{ width: k.kar.yuzde + '%' }}></span></span></span> : null}{k.kisi ? <span className="vh-pano-kisi" data-ben={k.kisi.ben ? '' : undefined} role="img" aria-label={(k.kisi.etiket ? k.kisi.etiket + ': ' : '') + k.kisi.ad} title={k.kisi.ad}>{basHarf(k.kisi.ad)}</span> : null}</div> : null}
      </div>
  );
}
export function PanoGorunum({ kokRef, pano, satirlar, etiket, onSatir, sagTik, eskiKart, rozet, ust, menEl, M }: PanoGorunumProps) {
  const izR = React.useRef<HTMLDivElement>(null);
  const h = useKalanYukseklik(izR, 160), [kpAc, setKpAc] = React.useState(false);
  const KP = new Set(pano.kapali || []);
  const S = (pano.sutunlar || []).map((g) => ({ ...g, L: satirlar.filter((r) => r.pano === g.id) }));
  const ana = S.filter((g) => !KP.has(g.id)), kp = S.filter((g) => KP.has(g.id)), kpL = kp.flatMap((g) => g.L);
  const tasi = pano.onTasi, [sur, setSur] = React.useState<{ id: string; s?: string } | null>(null), [hed, setHed] = React.useState<string | null>(null), [bildir, setBildir] = React.useState<{ metin: string; t: number } | null>(null) /* f-62 OPS: izinsiz taşımanın nedeni panonun üstünde kısa bildirim (yalnız durum çubuğunda görülmüyordu); 6 sn ya da × ile kapanır */;
  React.useEffect(() => { if (!bildir) return undefined; const z = setTimeout(() => setBildir(null), 6000); return () => clearTimeout(z); }, [bildir]) /* 12-03 OPS-540: sürüklenen kart { id, s: kaynak sütun } · üstünde durulan sütun */;
  const surukle = (r: DataTableSatir): PanoSurukle | null => (tasi && r.pano && (!pano.tasinir || pano.tasinir(r.id)) ? { draggable: true, 'data-suruk': sur && sur.id === r.id ? '' : undefined, onDragStart: (e: React.DragEvent) => { try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.id); } catch {} setSur({ id: r.id, s: r.pano }); }, onDragEnd: () => { setSur(null); setHed(null); } } : null);
  const birak = (g: { id: string }) => (tasi && sur && g.id !== 'kapali' && g.id !== sur.s ? { onDragOver: (e: React.DragEvent) => { e.preventDefault(); try { e.dataTransfer.dropEffect = 'move'; } catch {} if (hed !== g.id) setHed(g.id); }, onDragLeave: (e: React.DragEvent) => { if (e.currentTarget.contains(e.relatedTarget as Node | null)) return; if (hed === g.id) setHed(null); }, onDrop: (e: React.DragEvent) => { e.preventDefault(); const id = sur.id; setSur(null); setHed(null); const x = tasi(id, g.id) as { hata?: boolean; metin?: string } | undefined; setBildir(x && x.hata && x.metin ? { metin: x.metin, t: Date.now() } : null); } } : {});
  /* f-66 (OPS gerçek fare, 924 px): Kabul edildi sütunu kabın sağ kenarında yarım görünüyordu; tarayıcı sürüklerken kabı kendiliğinden sağa kaydırıyor, kart sütun olmayan yere (kapalı şerit düğmesi, sütun arası) bırakılıyor ve hiçbir tepki olmuyordu. Artık: (1) kapalı şeride (düğme ya da açık şerit) bırakmak = İptal'e taşımak (kural yine VHBelge.gecis; izinsizse bildirim) · (2) sütun dışı bir yere bırakınca "Kartı bir sütunun üstüne bırakın" bildirimi. Sentetik olay hedefe doğrudan gönderildiği için bunu yakalamıyordu. */
  const kpHedef = KP.has('iptal') ? 'iptal' : (pano.kapali || [])[0];
  const artBirak = tasi && sur ? { onDragOver: (e: React.DragEvent) => { e.preventDefault(); }, onDrop: (e: React.DragEvent) => { const hd = e.target as Element | null, t = hd && hd.closest ? hd.closest('[data-dt-pano-sutun],.vh-pano-kapali') : null, sid = t ? t.getAttribute('data-dt-pano-sutun') : null; if (sid && sid !== 'kapali') return; e.preventDefault(); const id = sur.id; setSur(null); setHed(null); if (t && kpHedef) { if (sur.s === kpHedef) return; const x = tasi(id, kpHedef) as { hata?: boolean; metin?: string } | undefined; setBildir(x && x.hata && x.metin ? { metin: x.metin, t: Date.now() } : null); return; } setBildir({ metin: M('dt.pano-birak-yer'), t: Date.now() }); } } : {};
  const simgeK = typeof window !== 'undefined' ? (window as VhPencere).__vhSimgeKok : null;
  const kartEl = (r: DataTableSatir, durumGoster: boolean) => (r.panoKart ? <PanoKart key={r.id} r={r} durumGoster={durumGoster} onSatir={onSatir} sagTik={sagTik} rozet={rozet} surukle={surukle(r)} /> : <React.Fragment key={r.id}>{eskiKart(r)}</React.Fragment>);
  const sutunEl = (g: PanoSutunEl, ek?: { durum?: boolean; kapat?: React.ReactNode }) => (
    <section key={g.id} className="vh-pano-sutun" data-durum={g.id} data-dt-pano-sutun={g.id} data-hedef={hed === g.id ? '' : undefined} aria-label={g.ad + ' · ' + g.L.length} {...birak(g)}>
      <header className="vh-pano-s-bas">
        <div className="vh-pano-s-ust">{g.simge && simgeK ? <img className="vh-pano-s-simge" src={simgeK + 'venthub-ui-' + g.simge + '-22.svg'} alt="" aria-hidden="true" /> : null}<h3 className="vh-pano-s-ad">{g.ad}</h3><span className="vh-pano-s-adet">{g.L.length}</span>{g.eski ? <span className="vh-pano-s-eski" title={g.eski}>{g.eski}</span> : null}{ek && ek.kapat}</div> {/* 11-30 d-6: en eski başlık satırında (sütun başlığı iki satır; gövdeye yer kalır) */}
        {g.toplam || g.kar ? <div className="vh-pano-s-toplam"><span>{g.toplam || ''}</span>{g.kar ? <span className="vh-pano-s-kar">{g.kar}</span> : null}</div> : null}
        {!g.toplam && !g.eski && g.alt ? String(g.alt).split('\n').slice(1).map((x, i) => <div key={i} className="vh-pano-s-eski">{x}</div>) : null}
      </header>
      <div className="vh-pano-s-govde" role="list" aria-label={g.ad}>{g.L.map((r) => kartEl(r, !!(ek && ek.durum)))}</div>
      {g.ekle ? <button data-ds-ozel="ozel" type="button" className="vh-pano-ekle" onClick={g.ekle.onClick}>{g.ekle.ad}</button> : null}
    </section>
  );
  const kpG = { id: 'kapali', ad: pano.kapaliAd || '', L: kpL, toplam: pano.kapaliToplam || '' };
  const n = ana.length + (kp.length && kpAc ? 1 : 0);
  return (
    <div ref={kokRef} className="vh-pano" data-dt-pano-kap="">
      {ust}
      {pano.ozet && pano.ozet.length && !pano.ozetDisarda ? <PanoOzet ozet={pano.ozet} /> : null /* 11-30 d-7: ozetDisarda → sayfa başlık satırında (PanelShell baslikEk) */}
      {pano.pay && pano.pay.length && !pano.payDisarda ? <PanoOzet pay={pano.pay} payAd={pano.payAd} /> : null /* 11-30 d-8: pay çubuğu PanoOzet'te (Tablo ile aynı parça) */}
      {bildir ? <div className="vh-pano-bildirim" role="alert" key={bildir.t}><span>{bildir.metin}</span><Button tur="ikon" type="button" className="vh-pano-bildirim-kapat" aria-label={M('dt.bildirim-kapat')} onClick={() => setBildir(null)}>×</Button></div> : null}
      <div ref={izR} className="vh-pano-izgara" role="region" aria-label={etiket} data-dt-pano="" {...artBirak} data-kapali={kp.length && !kpAc ? '' : undefined} style={{ '--pano-n': n, ...(h ? { '--pano-h': h + 'px' } : {}) } as React.CSSProperties}>
        {ana.map((g) => sutunEl(g))}
        {kp.length ? (kpAc ? sutunEl(kpG, { durum: true, kapat: <button type="button" className="vh-pano-s-kapat" aria-expanded="true" aria-label={M('dt.pano-daralt')} title={M('dt.pano-daralt')} onClick={() => setKpAc(false)}>›</button> }) : <button type="button" className="vh-pano-kapali" aria-expanded="false" onClick={() => setKpAc(true)}><span>{kpG.ad + ' (' + kpL.length + ')'}</span></button>) : null}
      </div>
      {menEl}
    </div>
  );
}
