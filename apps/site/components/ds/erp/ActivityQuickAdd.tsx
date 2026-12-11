'use client'
import React from 'react';
import { Panel } from '../surface/Panel';
import { Segmented } from '../form/Segmented';
import { TextField } from '../form/TextField';
import { SelectField } from '../form/SelectField';

/* ActivityQuickAdd · Hızlı görüşme / not / görev (Recep 11-04 "görüşme girmek için cariyi bulup karta mı gidecek?"): her yerden tek panel.
 * Açılış: + Yeni, Tek kutu ("görüşme"), satır "⋯" menüsü, hızlı bakış. Kayıt (cari, proje…) önceden seçili gelir ya da kutuda aranır.
 * Kaydedince öğe o kaydın Akış'ına düşer (görev Masa'ya). Ürüne özgü bir şey bilmez: arama ve kaydetme çağırandan. */
/* f-73 Recep 12-03 (görev planla gelişmemiş · kişi kayıttan yok · servis aynı pencere mi): görev alanları TEK YER — hızlı pencere (ActivityQuickAdd) ve Akış kutusu (ActivityFeed) aynı parçayı kullanır; servis iş emri de bu pencereyi açar (vh-akis-ac).
 * Tarih kısa yolları (Bugün · Yarın · 3 gün · Haftaya · Ay sonu) + elle GG.AA.YYYY · Atanan kullanıcı listeden · İlgili kişi kaydın yetkililerinden. Liste kaynağı çağırandan (kaynak) ya da kabuğun window.__vhAkisKaynak'ından; bileşen ürünü bilmez. */
export interface ActivityQuickAddTarget { ref: string; ad: string; alt?: string }
export interface AkisKaynak { ben?: string; kullanicilar?: () => Array<{ deger: string; ad: string }>; ilgililer?: (kayit: ActivityQuickAddTarget) => Array<{ deger: string; ad: string }> }
/** Akış kutusu ve hızlı pencerenin ortak form değerleri (arşiv .d.ts'inde `v` yalnız tarih/kime/kisi sayıyordu; saat de kullanılıyor). */
export interface AkisDegerleri { metin: string; kanal: string; sonuc: string; tarih: string; kime: string; saat?: string; kisi?: string }
export interface ActivityQuickAddProps {
  acik?: boolean;
  tur?: 'gorusme' | 'not' | 'gorev';
  /** Önceden seçili kayıt (cari satırından açılınca). */
  kayit?: ActivityQuickAddTarget | null;
  /** Kayıt araması (cari, proje …). */
  ara?: (q: string) => ActivityQuickAddTarget[];
  onKaydet?: (o: { tur: string; metin: string; kanal?: string; sonuc?: string; tarih?: string; kime?: string }, kayit: ActivityQuickAddTarget) => void;
  onKapat?: () => void;
  metin?: Record<string, string | null>;
  mobil?: boolean;
  /** f-73: liste kaynağı — ben (varsayılan atanan), kullanicilar() → [{deger, ad}], ilgililer(kayit) → [{deger, ad}] (kaydın yetkilileri). Verilmezse kabuğun window.__vhAkisKaynak'ı. */
  kaynak?: AkisKaynak;
}
export interface GorevAlanlariProps<V extends { tarih?: string; saat?: string; kime?: string; kisi?: string }> { v: V; setV: (v: V) => void; kaynak?: AkisKaynak; kayit?: ActivityQuickAddTarget | null; metin?: Record<string, string | null>; mobil?: boolean; on?: string; gorev?: boolean }
const gunIso = (d: number) => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4 + d * 864e5).toISOString().slice(0, 10);
const aySonu = () => { const n = new Date(), x = new Date(n.getFullYear(), n.getMonth() + 1, 0); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
export const gorevTarihIso = (t: string | undefined) => { const s = String(t || '').trim(), m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/); return m ? m[3] + '-' + m[2]!.padStart(2, '0') + '-' + m[1]!.padStart(2, '0') : s; };
export const akisKaynak = (k?: AkisKaynak): AkisKaynak => k || (typeof window !== 'undefined' && (window as Window & { __vhAkisKaynak?: AkisKaynak }).__vhAkisKaynak) || {};
export function GorevAlanlari<V extends { tarih?: string; saat?: string; kime?: string; kisi?: string }>({ v, setV, kaynak, kayit, metin, mobil = false, on = 'akh', gorev = true }: GorevAlanlariProps<V>) {
  const M = (k: string) => (metin && metin[k] != null ? metin[k] : (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : ''));
  const K = akisKaynak(kaynak), kul = K.kullanicilar ? K.kullanicilar() : [], ilg = kayit && K.ilgililer ? K.ilgililer(kayit) : [];
  const kisa: Array<[string, string]> = [['bugun', gunIso(0)], ['yarin', gunIso(1)], ['3gun', gunIso(3)], ['hafta', gunIso(7)], ['ay', aySonu()]], iso = gorevTarihIso(v.tarih), sec = (kisa.find((x) => x[1] === iso) || [])[0] || '';
  const gor = (t: string | undefined) => (/^\d{4}-\d{2}-\d{2}$/.test(t || '') ? (t || '').split('-').reverse().join('.') : t || '');
  const iki: React.CSSProperties = { display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'repeat(2, minmax(0,1fr))', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'end' };
  return <>
    {gorev ? <><Segmented tur="kip" etiket={M('ak.tarih')} baslik={M('ak.tarih')} secili={sec} onSec={(x) => x && setV({ ...v, tarih: (kisa.find((y) => y[0] === x) || [])[1] || '' })} secenekler={kisa.map(([id]) => ({ id, ad: M('ak.ks-' + id) }))} />
      <div style={iki}><TextField id={on + '-tarih'} etiket={M('ak.tarih-elle')} deger={gor(v.tarih)} onDeger={(x) => setV({ ...v, tarih: x })} yerTutucu="GG.AA.YYYY" metin={metin} /><TextField id={on + '-saat'} etiket={M('ak.saat')} deger={v.saat || ''} onDeger={(x) => setV({ ...v, saat: String(x).replace(/[^\d:.]/g, '').replace('.', ':').slice(0, 5) })} yerTutucu="SS:DD" metin={metin} />{/* f-118 karar 8: saatli görev (takvim) */}
        {kul.length ? <SelectField baslik={M('ak.kime')} secili={v.kime || '*'} onSec={(x) => setV({ ...v, kime: x === '*' ? '' : x })} secenekler={[{ deger: '*', ad: M('ak.kime-yok') }].concat(kul)} /> : <TextField id={on + '-kime'} etiket={M('ak.kime')} deger={v.kime} onDeger={(x) => setV({ ...v, kime: x })} metin={metin} />}</div></> : null}
    {ilg.length ? <SelectField baslik={M('ak.ilgili')} secili={v.kisi || '*'} onSec={(x) => setV({ ...v, kisi: x === '*' ? '' : x })} secenekler={[{ deger: '*', ad: M('ak.ilgili-yok') }].concat(ilg)} /> : null}
  </>;
}

export function ActivityQuickAdd({ acik = false, tur: tur0 = 'gorusme', kayit, ara, onKaydet, onKapat, metin, mobil = false, kaynak }: ActivityQuickAddProps) {
  const M = (k: string) => (metin && metin[k] != null ? metin[k] : (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : '') /* 11-19: sözlük yüklenirken boş */);
  const [tur, setTur] = React.useState<'gorusme' | 'not' | 'gorev'>(tur0);
  const [sec, setSec] = React.useState<ActivityQuickAddTarget | null>(kayit || null);
  const [q, setQ] = React.useState('');
  const [v, setV] = React.useState<AkisDegerleri>({ metin: '', kanal: 'telefon', sonuc: '', tarih: '', kime: akisKaynak(kaynak).ben || '', kisi: '' });
  const [hata, setHata] = React.useState(false);
  /* LINT-DÜZELTME: açılış / tür / kayıt değişince formu sıfırlama, efekt içinde setState yerine çizim sırasında yapılır (react-hooks/set-state-in-effect, exhaustive-deps karmaşık bağımlılık); sonuç aynı. */
  const sifirAnahtar = String(acik) + '|' + tur0 + '|' + (kayit ? kayit.ref : '');
  const [sifirOnceki, setSifirOnceki] = React.useState(sifirAnahtar);
  if (sifirOnceki !== sifirAnahtar) { setSifirOnceki(sifirAnahtar); if (acik) { setTur(tur0); setSec(kayit || null); setQ(''); setV({ metin: '', kanal: 'telefon', sonuc: '', tarih: '', kime: akisKaynak(kaynak).ben || '', kisi: '' }); setHata(false); } }
  const sonuc = !sec && q.trim() && ara ? ara(q).slice(0, 6) : [];
  const kaydet = () => { if (!sec || !String(v.metin).trim()) { setHata(true); return; } onKaydet?.({ tur, ...v, tarih: gorevTarihIso(v.tarih) + (/^\d{1,2}:\d{2}$/.test(v.saat || '') && gorevTarihIso(v.tarih) ? 'T' + String(v.saat).padStart(5, '0') : ''), metin: v.metin.trim() }, sec); onKapat?.(); };
  const iki: React.CSSProperties = { display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'repeat(2, minmax(0,1fr))', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'end' };
  return (
    <Panel acik={acik} mobil={mobil} genislik={480} onKapat={onKapat} metin={metin} baslik={M('ak.h-baslik')} eylemler={{ ana: { ad: M('ak.ekle-' + tur), onClick: kaydet }, ikincil: { ad: M('t.vazgec'), onClick: onKapat } } /* 11-30 OPS: boş formda 'Değişiklikleri geri al' değil Vazgeç */}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', minWidth: 0 } /* 11-30 OPS: çekmecede etiket üstte (Akış ve hızlı cari ile aynı) */}>
        <Segmented tur="kip" etiket={M('ak.tur')} secili={tur} onSec={(x) => x && setTur(x as typeof tur)} secenekler={['gorusme', 'not', 'gorev'].map((x) => ({ id: x, ad: M('ak.t-' + x) }))} />
        {sec ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8) 0 var(--bosluk-14)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--p2-tint))' }}><span style={{ minWidth: 0, fontSize: 'var(--size-body-small)' }}><b>{sec.ad}</b>{sec.alt ? <span style={{ color: 'hsl(var(--text-body))' }}>{' · ' + sec.alt}</span> : null}</span>{kayit ? null : <button data-ds-ozel="ozel" type="button" onClick={() => setSec(null)} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8)', border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}>{M('ak.h-degistir')}</button>}</div>
          : <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}><TextField id="akh-ara" etiket={M('ak.h-kim')} zorunlu hata={hata && !sec} deger={q} onDeger={setQ} yerTutucu={M('ak.h-ara')} metin={metin} />
            {sonuc.map((s) => <button data-ds-ozel="ozel" key={s.ref} type="button" onClick={() => setSec(s)} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-inset))', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', textAlign: 'left', cursor: 'pointer', alignItems: 'center' }}><b>{s.ad}</b><span style={{ color: 'hsl(var(--text-body))', fontSize: 'var(--size-caption)' }}>{s.alt}</span></button>)}
            {q.trim() && !sonuc.length ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('ak.h-yok')}</span> : null}</div>}
        <TextField id="akh-metin" etiket={M('ak.m-' + tur)} deger={v.metin} onDeger={(x) => setV({ ...v, metin: x })} cokSatir zorunlu hata={hata && !String(v.metin).trim()} yerTutucu={M('ak.y-' + tur)} metin={metin} />
        {tur === 'gorusme' ? <div style={iki}><SelectField baslik={M('ak.kanal')} secili={v.kanal} onSec={(x) => setV({ ...v, kanal: x })} secenekler={['telefon', 'toplanti', 'ziyaret', 'video'].map((x) => ({ deger: x, ad: M('ak.k-' + x) }))} /><SelectField baslik={M('ak.sonuc')} secili={v.sonuc || '*'} onSec={(x) => setV({ ...v, sonuc: x === '*' ? '' : x })} secenekler={[{ deger: '*', ad: '–' }].concat(['olumlu', 'tekrar', 'olumsuz'].map((x) => ({ deger: x, ad: M('ak.s-' + x) })))} /></div> : null}
        <GorevAlanlari v={v} setV={setV} kaynak={kaynak} kayit={sec} metin={metin} mobil={mobil} on="akh" gorev={tur === 'gorev'} />
      </div>
    </Panel>
  );
}
