'use client'
import React from 'react';
import { Segmented } from '../form/Segmented';
import { TextField } from '../form/TextField';
import { SelectField } from '../form/SelectField';
import { GorevAlanlari, gorevTarihIso, type ActivityQuickAddTarget, type AkisDegerleri, type AkisKaynak } from './ActivityQuickAdd';

export interface ActivityItem { id: string; tur: 'not' | 'gorusme' | 'gorev' | 'mesaj' | 'degisiklik' | 'belge' | 'talep' /* 11-10 B5: müşteri kartı tek tarihçe */; t: string; kim?: string; metin: string; kanal?: string; sonuc?: 'olumlu' | 'tekrar' | 'olumsuz'; tarih?: string; kime?: string; bitti?: boolean; /** Başka kayıttan geldiyse ("Teklif TK-0141"). */ kaynak?: string; /** Belge/talep satırı: basınca kaydı açar. */ ac?: () => void }
export interface ActivityFeedProps {
  ogeler?: ActivityItem[];
  onEkle?: (o: { tur: string; metin: string; tarih?: string; kime?: string; kanal?: string; sonuc?: string }) => void;
  onBitti?: (id: string) => void;
  /** E-posta/WhatsApp gönderimi bağlıysa "Mesaj" türü görünür. */
  mesajVar?: boolean;
  /** Kısa görünüş (kayıt kartı Özet sekmesi): yazma kutusu ve süzgeç yok, en yeni N öğe. 0 = tam akış. */
  kisa?: number;
  metin?: Record<string, string | null>;
  mobil?: boolean;
  dil?: 'TR' | 'EN';
  style?: React.CSSProperties;
  /** d-57: kalıp akışı (uploads/11-akis-3.html) — yeni ekranlar verir; çağıranın .vh-kalip kapsamında çizilir, stil tokens/kalip.css. */
  kalip?: boolean;
  /** f-73: ilgili kişi listesi için kayıt (cari:… · teklif:…) ve liste kaynağı (ActivityQuickAdd.kaynak ile aynı). */
  kayit?: ActivityQuickAddTarget;
  kaynak?: AkisKaynak;
}

/* ActivityFeed · Akış (etkileşim şeması › 5b · Recep 11-04 "konuşmalar, notlar?"): her kaydın tek akışı.
 * Üstte yazma kutusu: Not (yalnız ekip, @kişi) · Görüşme (telefon, toplantı, ziyaret + sonuç) · Görev (ne, ne zaman, kime) · Mesaj (e-posta / WhatsApp; gönderim bağlanınca).
 * Altta tarih sırası; süzgeç: Hepsi · Belgeler · Talepler (11-10 B5, varsa) · Notlar · Görüşmeler · Görevler · Mesajlar · Değişiklikler. Değişiklikler kayıt geçmişinden gelir.
 * Desen: Odoo chatter, Salesforce/Dynamics etkinlik zaman çizelgesi, HubSpot kayıt zaman çizelgesi. Ürüne özgü bir şey bilmez: öğeler ve kayıt çağırandan. */
const TURLER = ['gorusme', 'not', 'gorev', 'mesaj'] /* 11-30 c-4 (görsel 11): Görüşme · Not · Görev sırası */;
export function ActivityFeed({ ogeler = [], onEkle, onBitti, mesajVar = false, kisa = 0, metin, mobil = false, dil = 'TR', style, kalip = false, kayit, kaynak }: ActivityFeedProps) {
  const M = (k: string) => (metin && metin[k] != null ? metin[k] : (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : '') /* 11-19: sözlük yüklenirken boş */);
  const [tur, setTur] = React.useState('not');
  const [v, setV] = React.useState<AkisDegerleri>({ metin: '', tarih: '', kime: '', kanal: 'telefon', sonuc: '' });
  const [suz, setSuz] = React.useState('hepsi');
  const [hata, setHata] = React.useState(false);
  const [odak, setOdak] = React.useState(false);
  const acik = odak || !!String(v.metin).trim() || hata /* 11-30 c-4: kutu boşken 2 satır, odakta ya da yazı varken büyür ve ayrıntı alanları açılır */;
  const yer = String(dil).toUpperCase() === 'EN' ? 'en-GB' : 'tr-TR';
  const tf = (t: string) => { try { return new Date(t).toLocaleString(yer, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return t; } };
  const ekle = () => { if (!String(v.metin).trim()) { setHata(true); return; } setHata(false); onEkle?.({ tur, ...v, tarih: (gorevTarihIso(v.tarih) + (/^\d{1,2}:\d{2}$/.test(v.saat || '') && gorevTarihIso(v.tarih) ? 'T' + String(v.saat).padStart(5, '0') : '')), metin: v.metin.trim() }); setV({ metin: '', tarih: '', kime: '', kanal: v.kanal, sonuc: '' }); };
  const L = ogeler.filter((o) => suz === 'hepsi' || o.tur === suz).slice().sort((a, b) => String(b.t).localeCompare(String(a.t))).slice(0, kisa || undefined) /* kisa: Özet sekmesi (11-06) · yazma kutusu ve süzgeç yok, son N */;
  const renk: Record<string, string> = { belge: 'hsl(var(--primary-navy))', talep: 'hsl(var(--brand-cyan-ink))', not: 'hsl(var(--primary-navy))', gorusme: 'hsl(var(--primary-navy))', gorev: 'hsl(var(--action-terracotta-deep))', mesaj: 'hsl(var(--primary-navy))', degisiklik: 'hsl(var(--border-hairline))' };
  const turSec = TURLER.filter((x) => x !== 'mesaj' || mesajVar);
  /* d-57 kalıp akışı (uploads/11-akis-3.html, Recep onaylı): yeni ekranlarda kalip=true; kutu başlığı çağıranın pt-kutu'sunda. Kalıpta olup veride olmayan (Dosya düğmesi, Dosyalar sekmesi, eski → yeni değer kutuları, dosya boyutu) çizilmez. */
  if (kalip) {
    const gun = (t: string | undefined) => String(t || '').slice(0, 10), gunAd = (t: string) => { try { return new Date(t).toLocaleDateString(yer, { day: '2-digit', month: 'long', year: 'numeric' }); } catch { return gun(t); } }, saat = (t: string) => { try { return new Date(t).toLocaleTimeString(yer, { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
    const G: Array<{ g: string; ad: string; L: ActivityItem[] }> = []; L.forEach((o) => { const g = gun(o.t), s = G[G.length - 1]; if (s && s.g === g) s.L.push(o); else G.push({ g, ad: gunAd(o.t), L: [o] }); });
    const ikon: Record<string, string> = { gorev: ' gorev', degisiklik: ' sistem', belge: ' belge', talep: ' belge' };
    /* LINT-DÜZELTME: arşivdeki kullanılmayan `alan` yardımcısı kaldırıldı (no-unused-vars); çizime etkisi yok. */
    const secim = (id: string, ad: string, val: string, L2: Array<{ deger: string; ad: string }>, on: (x: string) => void) => <select id={id} className="pt-hizli-not-girdi" aria-label={ad} value={val} onChange={(e) => on(e.target.value)}>{L2.map((x) => <option key={x.deger} value={x.deger}>{x.ad}</option>)}</select>;
    return (
      <div className="pt-akis-govde" data-erp-akis="" style={style}>
        {kisa ? null : <>
          <div className="pt-eylem-4-grid" role="group" aria-label={M('ak.tur')}>{turSec.map((x) => <button key={x} type="button" className={'pt-eylem-dugme' + (tur === x ? ' aktif' : '')} aria-pressed={tur === x} onClick={() => setTur(x)}><span>{M('ak.t-' + x)}</span></button>)}</div>
          <div className="pt-hizli-not-satir"><input id="ak-metin" type="text" className="pt-hizli-not-girdi" placeholder={M('ak.y-' + tur)} aria-label={M('ak.m-' + tur)} aria-invalid={hata || undefined} value={v.metin} onChange={(e) => setV({ ...v, metin: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ekle(); } }} /><button data-ds-ozel="ozel" type="button" className="pt-ikincil-dugme" onClick={ekle}>{M('ak.ekle-' + tur)}</button></div>
          {tur === 'gorev' ? <div className="pt-hizli-not-satir" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}><GorevAlanlari v={v} setV={setV} kaynak={kaynak} kayit={kayit} metin={metin} mobil={mobil} on="akk" /></div> : null /* f-73: görev alanları ortak parça */}
          {tur === 'gorusme' ? <div className="pt-hizli-not-satir">{secim('ak-kanal', M('ak.kanal'), v.kanal, ['telefon', 'toplanti', 'ziyaret', 'video'].map((x) => ({ deger: x, ad: M('ak.k-' + x) })), (x) => setV({ ...v, kanal: x }))}{secim('ak-sonuc', M('ak.sonuc'), v.sonuc || '', [{ deger: '', ad: M('ak.sonuc') + ': –' }].concat(['olumlu', 'tekrar', 'olumsuz'].map((x) => ({ deger: x, ad: M('ak.s-' + x) }))), (x) => setV({ ...v, sonuc: x }))}</div> : null}
          <div className="pt-cip-serit" role="group" aria-label={M('ak.tur')}>{['hepsi', 'belge', 'talep', 'not', 'gorusme', 'gorev', 'mesaj', 'degisiklik'].filter((x) => x === 'hepsi' || x === suz || ogeler.some((o) => o.tur === x)).map((x) => <button key={x} type="button" className={'pt-cip' + (suz === x ? ' aktif' : '')} aria-pressed={suz === x} onClick={() => setSuz(x)}>{M('ak.s2-' + x) + ' · ' + (x === 'hepsi' ? ogeler.length : ogeler.filter((o) => o.tur === x).length)}</button>)}</div>
        </>}
        {G.length ? G.map((g) => <React.Fragment key={g.g}>
          <div className="pt-gun-ayirici"><span>{g.ad}</span><span>{g.L.length}</span></div>
          {g.L.map((o) => <div key={o.id} className="pt-akis-kayit" data-kayit-tur={o.tur}>
            <span className={'pt-kayit-ikon' + (ikon[o.tur] || '')} aria-hidden="true"></span>
            <div className="pt-kayit-icerik">
              <div className="pt-kayit-ust"><span className="pt-kayit-baslik">{M('ak.t-' + o.tur) + (o.kanal && (o.tur === 'gorusme' || o.tur === 'mesaj') ? ' · ' + M('ak.k-' + o.kanal) : '') /* f-73: gönderim yolu */}</span><span className="pt-kayit-meta">{[o.kim, o.kaynak, saat(o.t)].filter(Boolean).join(' · ')}</span></div>
              {o.ac ? <button data-ds-ozel="baglanti" type="button" className="pt-kayit-metin" onClick={o.ac} style={{ padding: 0, border: 0, background: 'none', font: 'inherit', textAlign: 'left', textDecoration: 'underline', cursor: 'pointer' } /* kayıt açar (11-10 B5) */}>{o.metin}</button> : <div className="pt-kayit-metin" style={o.bitti ? { textDecoration: 'line-through' } : undefined}>{o.metin}</div>}
              {o.sonuc ? <div className="pt-kayit-metin">{M('ak.sonuc') + ': ' + M('ak.s-' + o.sonuc)}</div> : null}
              {o.tur === 'gorev' ? <div className="pt-gorev-alt"><label className="pt-gorev-onay-etiket"><input type="checkbox" checked={!!o.bitti} disabled={!!o.bitti || !onBitti} onChange={() => onBitti && !o.bitti && onBitti(o.id)} /> {M('ak.bitti')}</label>{o.tarih || o.kime ? <span className="pt-termin-rozet">{[o.tarih ? M('ak.tarih') + ': ' + o.tarih : '', o.kime ? M('ak.kime') + ': ' + o.kime : ''].filter(Boolean).join(' · ')}</span> : null}</div> : null}
            </div>
          </div>)}
        </React.Fragment>) : <div className="pt-kayit-metin">{M('ak.bos')}</div>}
      </div>
    );
  }
  return (
    <div data-erp-akis="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', '--alan-yon': 'column', '--alan-hiza': 'stretch', '--alan-etiket-esnek': '0 0 auto', '--alan-kontrol-esnek': '1 1 auto', '--alan-sar-ac': 'nowrap', '--ayar-kontrol': '100%', ...style } as React.CSSProperties /* 11-30 OPS: dar sağ sütunda etiket üstte, kutu panel genişliğinde (yan etiket yeri bölüyor, not kutusu taşıyordu); akış her yerde aynı */}>
      {kisa ? null : <>
      <div data-akis-yaz="" onFocus={() => setOdak(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOdak(false); }} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>{/* 11-30 c-4 (görsel 11): iç kart kalktı; kutu, altında tür + Ekle tek sıra */}
        <TextField id="ak-metin" etiket={M('ak.m-' + tur)} etiketGizli deger={v.metin} onDeger={(x) => setV({ ...v, metin: x })} cokSatir satir={acik ? 4 : 2} zorunlu hata={hata} yerTutucu={M('ak.y-' + tur)} metin={metin} />
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}><Segmented tur="kip" etiket={M('ak.tur')} secili={tur} onSec={(x) => x && setTur(x)} secenekler={turSec.map((x) => ({ id: x, ad: M('ak.t-' + x) }))} style={{ width: 'max-content', maxWidth: '100%' }} /><button data-ds-ozel="ozel" type="button" onClick={ekle} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', border: 0, borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 700, cursor: 'pointer' }}>{M('ak.ekle-' + tur)}</button></div>
        {acik && (tur === 'gorev' || tur === 'gorusme') ? <div style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'repeat(2, minmax(0,1fr))', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'end' }}>
          {tur === 'gorev' || tur === 'gorusme' ? <GorevAlanlari v={v} setV={setV} kaynak={kaynak} kayit={kayit} metin={metin} mobil={mobil} on="ak" gorev={tur === 'gorev'} /> : null /* f-73: görev alanları ortak parça (ActivityQuickAdd ile aynı) */}
          {tur === 'gorusme' ? <><SelectField baslik={M('ak.kanal')} secili={v.kanal} onSec={(x) => setV({ ...v, kanal: x })} secenekler={['telefon', 'toplanti', 'ziyaret', 'video'].map((x) => ({ deger: x, ad: M('ak.k-' + x) }))} /><SelectField baslik={M('ak.sonuc')} secili={v.sonuc || '*'} onSec={(x) => setV({ ...v, sonuc: x === '*' ? '' : x })} secenekler={[{ deger: '*', ad: '–' }].concat(['olumlu', 'tekrar', 'olumsuz'].map((x) => ({ deger: x, ad: M('ak.s-' + x) })))} /></> : null}
        </div> : null}
      </div>
      <div data-akis-suzgec="" style={{ display: 'flex', flexWrap: 'nowrap', gap: 'var(--bosluk-6)', overflowX: 'auto', scrollbarWidth: 'none', minWidth: 0 }}>{['hepsi', 'belge', 'talep', 'not', 'gorusme', 'gorev', 'mesaj', 'degisiklik'].filter((x) => x === 'hepsi' || x === suz || ogeler.some((o) => o.tur === x)) /* 11-30 OPS: sıfır olan süzgeç gizli, tek satır (yana kayar) */.map((x) => { const on = suz === x, n = x === 'hepsi' ? ogeler.length : ogeler.filter((o) => o.tur === x).length; return <button key={x} type="button" aria-pressed={on} onClick={() => setSuz(x)} style={{ flex: 'none', whiteSpace: 'nowrap', minHeight: 'var(--kontrol-32, 32px)', padding: '0 var(--bosluk-10)', border: 0, borderRadius: 'var(--radius-dugme)', background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--p2-tint))', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', fontFamily: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, cursor: 'pointer' }}>{M('ak.s2-' + x) + ' · ' + n}</button>; })}</div>
      </>}
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
        {L.length ? L.map((o) => (
          <li key={o.id} data-akis-satir="" style={{ display: 'grid', gridTemplateColumns: 'var(--bosluk-20) minmax(0,1fr)', gap: 'var(--bosluk-10)', padding: '0 0 var(--bosluk-14)' }}>{/* 11-30 c-4 (görsel 11): solda tür işareti ve ince dikey çizgi; sağda tür + tarih, metin, altta kişi */}
            <span aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--bosluk-4)', paddingTop: 'var(--bosluk-4)' }}><span style={{ flex: 'none', width: 'var(--bosluk-10)', height: 'var(--bosluk-10)', borderRadius: o.tur === 'gorev' ? 'var(--radius-kucuk)' : '50%', boxSizing: 'border-box', border: 'var(--cizgi-kalin) solid ' + (o.bitti ? 'hsl(var(--border-hairline))' : renk[o.tur] || renk.not), background: o.tur === 'not' || o.tur === 'degisiklik' ? 'transparent' : (o.bitti ? 'hsl(var(--border-hairline))' : renk[o.tur] || renk.not) }}></span><span style={{ flex: '1 1 auto', width: 'var(--cizgi-ince)', background: 'hsl(var(--border-hairline))' }}></span></span>
            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
              <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 var(--bosluk-8)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}><b style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>{M('ak.t-' + o.tur)}{o.kanal && o.tur === 'gorusme' ? <span style={{ fontWeight: 400 }}>{' (' + M('ak.k-' + o.kanal) + ')'}</span> : null}</b><span style={{ marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' }}>{tf(o.t)}</span></span>
              {o.ac ? <button type="button" data-etkin="genel" onClick={o.ac} style={{ alignSelf: 'flex-start', minHeight: 'var(--hedef-min)', margin: 'calc((var(--size-body-small) * 1.5 - var(--hedef-min)) / 2) 0', padding: 0, border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', lineHeight: 1.5, fontWeight: 600, color: 'hsl(var(--primary-navy))', textAlign: 'left', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>{o.metin}</button> /* 11-10 B5: belge ve talep satırı kaydı açar */ : <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, whiteSpace: 'pre-wrap', textDecoration: o.bitti ? 'line-through' : 'none', color: o.tur === 'degisiklik' ? 'hsl(var(--text-body))' : 'hsl(var(--text-strong))' }}>{o.metin}</span>}
              {o.tur === 'gorev' ? <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)', fontSize: 'var(--size-caption)' }}>{o.tarih ? <span>{M('ak.tarih') + ': ' + o.tarih}</span> : null}{o.kime ? <span>{M('ak.kime') + ': ' + o.kime}</span> : null}{onBitti && !o.bitti ? <button data-ds-ozel="baglanti" type="button" onClick={() => onBitti(o.id)} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8)', border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--primary-navy))', textDecoration: 'underline', cursor: 'pointer' }}>{M('ak.bitti')}</button> : null}</span> : null}
              {o.sonuc ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('ak.sonuc') + ': ' + M('ak.s-' + o.sonuc)}</span> : null}
              {o.kim || o.kaynak ? <span style={{ alignSelf: 'flex-end', display: 'flex', flexWrap: 'wrap', gap: '0 var(--bosluk-8)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{o.kim ? <span>{o.kim}</span> : null}{o.kaynak ? <span>{o.kaynak}</span> : null}</span> : null}
            </div>
          </li>)) : <li style={{ padding: 'var(--bosluk-16) 0', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{M('ak.bos')}</li>}
      </ol>
    </div>
  );
}
