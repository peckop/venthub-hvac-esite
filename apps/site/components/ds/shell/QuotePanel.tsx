'use client'

import React from 'react';
import { TextField } from '../form/TextField';
import { PhotoStage } from '../photo/PhotoStage';
import { Panel } from '../surface/Panel';
import { Button } from '../button/Button';
import { QuantityStepper } from '../data/QuantityStepper';
import { formatPrice, kdvEtiket } from '../data/bicim';
import { SwipeRow } from '../surface/SwipeRow';
import { SelectField } from '../form/SelectField';
import { CheckboxField } from '../form/CheckboxField';
import { ExpandCard } from '../surface/ExpandCard';
import { StepCard } from '../home/StepCard';
import { FormAdimlar, ilkHata } from '../form/FormFrame';
import type { FormFrameAdim } from '../form/FormFrame';

export interface QuotePanelUrun {
  sku: string;
  ad: string;
  kod?: string;
  foto?: string;
  adet: number;
  /** Birim fiyat (satış kipinde satır tutarı ve ara toplam). */
  fiyat?: number | null;
}
export interface QuotePanelProps {
  acik?: boolean;
  onKapat?: () => void;
  /** satis: "Sepetiniz", "Siparişi tamamla →". */
  kip?: 'teklif' | 'satis';
  urunler: QuotePanelUrun[];
  onAdet?: (sku: string, adet: number) => void;
  onSil?: (sku: string) => void;
  /** "Geri al": kaldırılan ürünü adediyle geri koyar. */
  onGeriKoy?: (sku: string, adet: number) => void;
  /** "Tümünü kaldır → Boşalt". */
  onTemizle?: () => void;
  /** Sonraya saklananlar (silmeden önce hatırlanır). */
  saklananlar?: QuotePanelUrun[];
  /** Bir ya da birden çok ürünü listeden saklananlara taşır. */
  onSakla?: (sku: string | string[]) => void;
  onSaklaGeri?: (sku: string) => void;
  onSaklaSil?: (sku: string) => void;
  /** Listeyi paylaş (telefonda paylaşım menüsü, yoksa bağlantı kopyalanır). Dönüş: 'paylasildi' | 'kopyalandi' | null. */
  onPaylas?: () => Promise<string | null>;
  /** Proje klasörleri: her projenin ayrı listesi; '' = genel liste. */
  projeler?: Array<{ id: string; ad: string }>;
  aktifProje?: string;
  onProjeSec?: (id: string) => void;
  onProjeEkle?: (ad: string) => void;
  /** Son talepler: durum rozeti + "Aynı listeyi yeniden iste". */
  talepler?: Array<{ no: string; urunler: Array<{ sku: string; adet: number }>; durum: 'alindi' | 'hazirlaniyor' | 'gonderildi' }>;
  onTekrar?: (no: string) => void;
  yerel?: string;
  /** Ürüne basınca ürün sayfası (panel kapanır — çağıranın). */
  onAc?: (sku: string) => void;
  onTamamla?: () => void;
  /** Teklif kipinde talep panelde tamamlanır (1 Liste · 2 Bilgiler · 3 Alındı). Dönüş: talep no (null: gönderilmedi) ya da gerçek gönderim için Promise<{ no } | { hata } | null>: cevap gelmeden Alındı gösterilmez, hata gonderimUyari yerinde çıkar (TSR-248). Verilmezse "Talebi tamamla" onTamamla'yı çağırır. */
  onGonder?: (bilgi: { ad: string; eposta: string; tel: string; sehir: string; projeAdi: string; not: string }) => string | null | Promise<{ no: string } | { hata: string } | null>;
  /** "Nasıl çalışır" (TL-32): boş listede açık adımlar, dolu listede kapalı açılır kart (aria-expanded). Verilmezse çizilmez. */
  nasil?: { baslik: string; adimlar: string[]; not?: string };
  /** Gönderim kapalıyken uyarı: verilirse Gönder'e basınca (alan doğrulaması geçtikten sonra) bu metin role="alert" ile çıkar; onGonder çağrılmaz, Alındı adımına geçilmez, girilen alanlar ve KVKK korunur. */
  gonderimUyari?: string;
  /** Listedeki ürünlerin teknik uyumluları (en çok 4): liste adımının altında, + ekle düğmesiyle. */
  birlikte?: { sku: string; ad: string; foto?: string; neden?: string }[];
  onEkle?: (sku: string) => void;
  /** Şehir listesi (Bilgiler adımı). */
  iller?: string[] | (() => Promise<string[]>);
  /** Ön dolu bilgiler (giriş yapan kullanıcı). */
  bilgi?: { ad?: string; eposta?: string; tel?: string; sehir?: string };
  /** KVKK metnini açar; onaylanınca onOnay. */
  onKvkk?: (onOnay: () => void) => void;
  mobil?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  /** Teklif kipinde proje adı ve not (TextField), "Talebi tamamla"nın üstünde. */
  projeAdi?: string;
  onProjeAdi?: (v: string) => void;
  not?: string;
  onNot?: (v: string) => void;
  style?: React.CSSProperties;
}
type SonKayit =
  | { tip: 'sil'; ad: string; sku: string; adet: number }
  | { tip: 'sakla'; ad: string; sku: string }
  | { tip: 'hepsi' | 'hepsiSakla'; L: Array<{ sku: string; adet: number }> }
  | { tip: 'tekrar'; ad: string };
type TalepAdim = 'liste' | 'bilgi' | 'alindi';
interface TalepForm { ad: string; eposta: string; tel: string; sehir: string; projeAdi: string; not: string }

/* QuotePanel — header "Teklif"/"Sepet" yan paneli (Panel içinde; depo QuotePanel.tsx · S5 6c-9 · karar 21). Yenilendi 10-27 (Recep: "pratik sil işareti yok").
 * Satır: --satir-gorsel foto (64 · mobil 48) · adet + Sonraya sakla aynı satırda · ad + kod · QuantityStepper (ortak) · satışta satır tutarı · sağda çöp kutusu (Button sil) + "Sonraya sakla" bağlantısı.
 * Kaldırınca üstte "… kaldırıldı · Geri al" (6 sn). Liste başında "Tümünü kaldır" → iki adımlı onay: "Boşalt" ya da "Sakla ve boşalt".
 * Altta "Sonraya saklananlar" (açılır): her satırda "Listeye al" · çöp. Satışta ara toplam + KDV notu. Alt: Button ana "Siparişi/Talebi tamamla →" + cerceveli "Sayfaya dön".
 * 11-23: onGonder verilirse (teklif kipi) talep panelde biter: 1 Liste → 2 Bilgiler (ad · e-posta · telefon · şehir · KVKK · isteğe bağlı proje adı/not) → 3 Alındı + no. Ürünsüz talep "İhtiyaç talebi", tekrar düğmesi yok. */
export function QuotePanel({ acik = true, onKapat, kip = 'teklif', urunler = [], saklananlar = [], onAdet, onSil, onGeriKoy, onTemizle, onSakla, onSaklaGeri, onSaklaSil, onPaylas, projeler = [], aktifProje = '', onProjeSec, onProjeEkle, talepler = [], onTekrar, onAc, birlikte = [], onEkle, onTamamla, onGonder, nasil, gonderimUyari, iller, bilgi, onKvkk, projeAdi, onProjeAdi, not, onNot, mobil = false, metin, yerel = 'tr-TR', style }: QuotePanelProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s: string | null | undefined = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = String(s).split('{' + x + '}').join(String(v[x])); return s; };
  const [paylasM, setPaylasM] = React.useState(''), [yeniP, setYeniP] = React.useState<string | null>(null);
  const DUR = { alindi: 'ds.talep-durum-alindi', hazirlaniyor: 'ds.talep-durum-hazirlaniyor', gonderildi: 'ds.talep-durum-gonderildi' };
  const cip = (on: boolean, ad: string, f: () => void, k: string) => <button key={k} type="button" onClick={f} aria-pressed={on} style={{ position: 'relative', flex: 'none', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-14)', borderRadius: 'var(--bosluk-18)', border: on ? 0 : '1px solid hsl(var(--border-hairline))', background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}><span aria-hidden="true" data-basma-katman="" style={{ position: 'absolute', inset: 'min(0px, calc((100% - var(--hedef-min)) / 2)) 0' }}></span>{ad}</button>; /* f-86 S15: proje çipi 36 → basma 44 (görünür boy aynı); f-88: çerçeveli çipte 42 kalıyordu → iç yükseklikten hesap */
  const [son, setSon] = React.useState<SonKayit | null>(null), [onay, setOnay] = React.useState(false), [sakAcik, setSakAcik] = React.useState(false);
  React.useEffect(() => { if (!son) return; const t = setTimeout(() => setSon(null), 6000); return () => clearTimeout(t); }, [son]);
  /* 11-23 Recep: teklif talebi panelde tamamlanır — 1 Liste · 2 Bilgiler · 3 Alındı; sayfaya gidilmez. Gönderme çağıranın (VHKatalog.liste.teklifGonder, teklif formuyla ortak). */
  const [adim, setAdim] = React.useState<TalepAdim>('liste'), [bf, setBf] = React.useState<Partial<TalepForm> | null>(null), [hataG, setHataG] = React.useState(false), [kvkk, setKvkk] = React.useState(false), [uyariG, setUyariG] = React.useState(false), [no, setNo] = React.useState(''), [bekle, setBekle] = React.useState(false), [gHata, setGHata] = React.useState(''), [il, setIl] = React.useState<string[]>([]), [gEp, setGEp] = React.useState('');
  if (!acik && adim === 'alindi') { setAdim('liste'); setNo(''); } /* panel kapanınca Alındı adımı sıfırlanır (render sırasında durum ayarı) */
  const illerR = React.useRef(iller);
  React.useEffect(() => { illerR.current = iller; });
  React.useEffect(() => { const yk = illerR.current; if (adim !== 'bilgi' || il.length || !yk) return; Promise.resolve(typeof yk === 'function' ? yk() : yk).then((x) => setIl(x || [])).catch(() => {}); }, [adim, il.length]);
  if (!acik) return null;
  const satis = kip === 'satis', top = urunler.reduce((a, x) => a + (x.adet || 0), 0), dolu = urunler.length > 0;
  const tutar = urunler.reduce((a, x) => a + (typeof x.fiyat === 'number' ? x.fiyat * (x.adet || 1) : 0), 0), fiyatsiz = urunler.some((x) => typeof x.fiyat !== 'number');
  const B = satis ? M('t.sepetiniz') : M('t.teklif-listeniz');
  const sil = (u: QuotePanelUrun) => { if (onSil) onSil(u.sku); setSon({ tip: 'sil', ad: u.ad, sku: u.sku, adet: u.adet }); };
  const sakla = (u: QuotePanelUrun) => { if (onSakla) onSakla(u.sku); setSon({ tip: 'sakla', ad: u.ad, sku: u.sku }); };
  const bosalt = (sak: boolean) => { const L = urunler.map((u) => ({ sku: u.sku, adet: u.adet })); if (sak && onSakla) onSakla(L.map((x) => x.sku)); else if (onTemizle) onTemizle(); setOnay(false); setSon({ tip: sak ? 'hepsiSakla' : 'hepsi', L }); };
  const geriAl = () => { if (!son) return; if (son.tip === 'sil' && onGeriKoy) onGeriKoy(son.sku, son.adet); if (son.tip === 'sakla' && onSaklaGeri) onSaklaGeri(son.sku); if (son.tip === 'hepsi' && onGeriKoy) son.L.forEach((x) => onGeriKoy(x.sku, x.adet)); if (son.tip === 'hepsiSakla' && onSaklaGeri) son.L.forEach((x) => onSaklaGeri(x.sku)); setSon(null); };
  const sonM = son ? (son.tip === 'sil' ? M('ds.liste-kaldirildi', { ad: son.ad }) : son.tip === 'sakla' ? M('ds.liste-saklandi', { ad: son.ad }) : son.tip === 'hepsi' ? M('ds.liste-bosaltildi') : son.tip === 'tekrar' ? M('ds.talep-tekrarlandi', { no: son.ad }) : M('ds.liste-hepsi-saklandi')) : '';
  const foto = (u: QuotePanelUrun) => u.foto ? <Button tur="ikon" type="button" onClick={() => onAc && onAc(u.sku)} aria-label={u.ad} style={{ flex: 'none', width: 'var(--satir-gorsel, 64px)', height: 'var(--satir-gorsel, 64px)', padding: 0, border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kucuk)', background: 'transparent', cursor: 'pointer', overflow: 'hidden' }}><PhotoStage src={u.foto} alt={u.ad} boy="satir" genislik={mobil ? '46px' : '62px'} yukseklik={mobil ? 46 : 62} kose="9px" /></Button> : <span aria-hidden="true" style={{ alignSelf: 'stretch', width: 'var(--bosluk-2)', borderRadius: 'var(--cizgi-ince)', background: 'hsl(var(--primary-navy))' }}></span>;
  const adBlok = (u: QuotePanelUrun) => <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><button data-ds-ozel="ozel" type="button" onClick={() => onAc && onAc(u.sku)} style={{ padding: 0, border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.3, color: 'hsl(var(--text-strong))' }}>{u.ad}</button>{u.kod ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{u.kod}</span> : null}</span>;
  const pad = mobil ? '16px' : '20px';
  const akis = !satis && !!onGonder, AD = adim === 'bilgi' && !dolu ? 'liste' : adim;
  const F: TalepForm = { ad: '', eposta: '', tel: '', sehir: '', projeAdi: '', not: '', ...(bilgi || {}), ...(bf || {}) }, setF = (k: keyof TalepForm) => (v: string) => setBf({ ...F, [k]: v });
  const epOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(F.eposta || '').trim());
  const eksik = ([[!String(F.ad).trim(), M('tx.e_adSoyadN')], [!epOk, M('tx.e_epostaKN')], [!F.sehir, M('ds.teklif-sehir')], [!kvkk, M('qp.kvkk')]] as Array<[boolean, string]>).filter((x) => x[0]).map((x) => x[1]);
  const gonder = (ev?: React.MouseEvent<HTMLElement>) => { if (bekle) return; if (eksik.length) { setHataG(true); ilkHata(ev && ev.currentTarget && ev.currentTarget.closest ? ev.currentTarget.closest('[role="dialog"],aside,section') || document.body : document.body); return; } /* S2 11-26: ilk eksik alana kaydır + odak */ if (gonderimUyari) { setUyariG(true); return; } setGHata(''); const r = onGonder!({ ad: String(F.ad).trim(), eposta: String(F.eposta).trim(), tel: F.tel || '', sehir: F.sehir, projeAdi: F.projeAdi || '', not: F.not || '' });
    const tamam = (n: string) => { setNo(n); setGEp(String(F.eposta).trim()); setAdim('alindi'); setHataG(false); setKvkk(false); setBf(null); setGHata(''); };
    if (r && typeof r === 'object' && typeof r.then === 'function') { /* TSR-248: gerçek gönderim — çift tıklama kilidi; cevap gelince Alındı ya da hata, girilen alanlar ve KVKK korunur */ setBekle(true); r.then((c) => { if (c && 'no' in c && c.no) tamam(c.no); else if (c && 'hata' in c) setGHata(c.hata); }, (e: unknown) => { setGHata(e instanceof Error && e.message ? e.message : String(e || '')); }).finally(() => setBekle(false)); return; }
    if (typeof r === 'string' && r) tamam(r); };
  const adimlar: FormFrameAdim[] = akis ? ([['liste', 'qp.adim-liste'], ['bilgi', 'qp.adim-bilgi'], ['alindi', 'qp.adim-alindi']] as Array<[TalepAdim, string]>).map(([id, k], i, L) => { const si = L.findIndex((x) => x[0] === AD); return { ad: M(k), durum: i < si ? 'bitti' : i === si ? 'simdi' : 'sonra', onClick: i < si && AD !== 'alindi' ? () => setAdim(id) : undefined }; }) : [];
  const adimEl = akis && (dolu || AD !== 'liste') ? <div style={{ padding: 'var(--bosluk-12) ' + pad + ' var(--bosluk-10)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}><FormAdimlar adimlar={adimlar} adimlarEtiket={M('qp.adimlar')} mobil={mobil} dil={yerel === 'en-GB' ? 'EN' : 'TR'} /></div> : null;
  /* TL-32: prototip QuotePanel nasil bloğu — StepCard numaralı adımlar (+ isteğe bağlı son not); boşta p2-tint kutu, dolu listede ExpandCard çizgi (kapalı) */
  const nasilIc = nasil && nasil.adimlar.length ? <div data-qp-nasil="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
    {nasil.adimlar.map((a, i) => <StepCard key={i} no={String(i + 1)} metin={a} />)}
    {nasil.not ? <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{nasil.not}</span> : null}
  </div> : null;
  const nasilEl = !nasil || !nasilIc || satis ? null : dolu
    ? <div style={{ padding: 'var(--bosluk-8) ' + pad }}><ExpandCard tur="cizgi" baslik={nasil.baslik}>{nasilIc}</ExpandCard></div>
    : <section aria-label={nasil.baslik} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', margin: '0 ' + pad + ' var(--bosluk-16)', padding: 'var(--bosluk-12)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--p2-tint))' }}>
      <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{nasil.baslik}</span>
      {nasilIc}
    </section>;
  const ustYazi = { margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' };
  if (akis && AD !== 'liste') return (
    <Panel acik mobil={mobil} genislik={440} onKapat={onKapat} metin={metin} baslik={B} alt={AD === 'bilgi' ? M('ds.n-urun-n-adet', { n: urunler.length, adet: top }) : undefined} style={style}
      hata={AD === 'bilgi' && hataG && eksik.length ? M('tf.eksik-liste', { eksik: eksik.join(', ') }) : AD === 'bilgi' && uyariG && gonderimUyari ? gonderimUyari : AD === 'bilgi' && gHata ? gHata : undefined}
      eylemler={AD === 'bilgi' ? { ana: { ad: bekle ? M('teklifIste.gonderiliyor') : M('tf.gonder'), onClick: gonder, disabled: bekle }, ikincil: { ad: M('ds.teklif-geri'), onClick: () => { setAdim('liste'); setHataG(false); setUyariG(false); } } } : { ana: { ad: M('t.sayfaya-don'), onClick: onKapat } }}>
      <div style={{ display: 'flex', flexDirection: 'column', margin: mobil ? '-12px -16px' : '-16px -20px' }}>
        {adimEl}
        {AD === 'bilgi' ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', padding: 'var(--bosluk-16) ' + pad + ' var(--bosluk-20)' }}>
          <p style={ustYazi}>{M('qp.bilgi-not')}</p>
          <TextField etiket={M('tx.e_adSoyadN')} zorunlu deger={F.ad} onDeger={setF('ad')} otomatik="name" hata={hataG && !String(F.ad).trim()} metin={metin} />
          <TextField etiket={M('tx.e_epostaKN')} zorunlu tip="email" otomatik="email" deger={F.eposta} onDeger={setF('eposta')} hata={hataG && !epOk ? (F.eposta ? M('ds.teklif-eposta-hata') : true) : false} metin={metin} />
          <TextField etiket={M('tx.e_telefonN')} ek={M('ds.teklif-istege-bagli')} tip="tel" otomatik="tel" deger={F.tel} onDeger={setF('tel')} metin={metin} />
          <SelectField baslik={M('ds.teklif-sehir')} zorunlu secenekler={il.map((x) => ({ deger: x, ad: x }))} secili={F.sehir || null} onSec={setF('sehir')} hata={hataG && !F.sehir} />
          <ExpandCard tur="cizgi" baslik={M('ds.teklif-ek-bilgiler')} alt={M('ds.teklif-istege-bagli')}><div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', padding: 'var(--bosluk-8) 0 var(--bosluk-12)' }}><TextField etiket={M('ds.proje-adi')} deger={F.projeAdi} onDeger={setF('projeAdi')} metin={metin} /><TextField etiket={M('t.not')} cokSatir deger={F.not} onDeger={setF('not')} yerTutucu={M('ds.proje-not-yer')} metin={metin} /></div></ExpandCard>
          <CheckboxField secili={kvkk} onDegis={(v) => setKvkk(!!v)} zorunlu hata={hataG && !kvkk}><a href="#" onClick={(e) => { e.preventDefault(); if (onKvkk) onKvkk(() => setKvkk(true)); }} style={{ color: 'hsl(var(--primary-navy))', fontWeight: 600 }}>{M('tx.e_kvkkLink')}</a> {M('tx.e_kvkkSon')}</CheckboxField>
        </div> : <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-20) ' + pad }}>
          <b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', fontWeight: 'var(--weight-baslik)', lineHeight: 1.25 }}>{M('tx.e_alindi')}</b>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-8)', fontSize: 'var(--size-body-small)' }}><span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', color: 'hsl(var(--text-body))' }}>{M('tx.e_talepNoUN').replace(/\s*·\s*$/, '')}</span><b style={{ fontVariantNumeric: 'tabular-nums' }}>{no}</b></span>
          {gEp ? <p style={ustYazi}>{M('ds.teklif-alindi-eposta', { eposta: gEp })}</p> : null}
          <p style={ustYazi}>{M('ds.teklif-alindi-1-ne')}</p>
        </div>}
      </div>
    </Panel>
  );
  return (
    <Panel acik mobil={mobil} genislik={440} onKapat={onKapat} metin={metin} baslik={B} eylemler={{ ana: dolu && (akis || onTamamla) ? { ad: satis ? M('t.siparisi-tamamla') : M('t.talebi-tamamla'), onClick: akis ? () => setAdim('bilgi') : onTamamla } : undefined, ikincil: { ad: M('t.sayfaya-don'), onClick: onKapat } }} alt={dolu ? M('ds.n-urun-n-adet', { n: urunler.length, adet: top }) : undefined} style={style}
      altBolum={(
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
          {dolu && satis ? <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}><span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{M('ds.liste-ara-toplam')}</span><span style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-6)' }}><b style={{ fontSize: 'var(--size-h3)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(tutar, yerel)}</b><span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{kdvEtiket(M)}</span></span></div> : null}
          {dolu && satis && fiyatsiz ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{M('ds.liste-fiyatsiz-not')}</span> : null}
          {dolu && kip === 'teklif' && (onProjeAdi || onNot) ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>{onProjeAdi ? <TextField etiket={M('ds.proje-adi')} deger={projeAdi} onDeger={onProjeAdi} metin={metin} /> : null}{onNot ? <TextField etiket={M('t.not')} cokSatir deger={not} onDeger={onNot} yerTutucu={M('ds.proje-not-yer')} metin={metin} /> : null}</div> : null}

        </div>
      )}>
      <div style={{ display: 'flex', flexDirection: 'column', margin: mobil ? '-12px -16px' : '-16px -20px' }}>
        {adimEl}
        {son ? <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-6) var(--bosluk-8) var(--bosluk-6) ' + pad, background: 'hsl(var(--p2-tint))', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-caption)', fontWeight: 600 }}><span style={{ minWidth: 0 }}>{sonM}</span><Button tur="baglanti" onClick={geriAl}>{M('ds.teklif-geri-al')}</Button></div> : null}
        {onProjeSec ? <div style={{ display: 'flex', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-10) ' + pad, overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
          {cip(!aktifProje, M('ds.proje-genel'), () => onProjeSec(''), 'genel')}
          {projeler.map((p) => cip(aktifProje === p.id, p.ad, () => onProjeSec(p.id), p.id))}
          {yeniP == null ? cip(false, '+ ' + M('ds.proje-yeni'), () => setYeniP(''), 'yeni') : <span style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-6)' }}><input autoFocus value={yeniP} onChange={(e) => setYeniP(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && yeniP.trim()) { if (onProjeEkle) onProjeEkle(yeniP); setYeniP(null); } if (e.key === 'Escape') setYeniP(null); }} placeholder={M('ds.proje-adi')} aria-label={M('ds.proje-adi')} style={{ width: '150px', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-12)', boxSizing: 'border-box', borderRadius: 'var(--bosluk-18)', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', font: 'inherit', fontSize: 'var(--size-caption)', outline: 0 }} /><Button tur="baglanti" onClick={() => { if (yeniP.trim() && onProjeEkle) onProjeEkle(yeniP); setYeniP(null); }}>{M('ds.proje-ekle')}</Button></span>}
        </div> : null /* proje klasörleri (Ada 10-27) */}
        {dolu ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-8) 0 ' + pad, borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
          {onay ? <><span style={{ marginRight: 'auto', fontSize: 'var(--size-caption)', fontWeight: 600 }}>{M('ds.liste-bosalt-soru')}</span>{onSakla ? <Button tur="baglanti" onClick={() => bosalt(true)}>{M('ds.liste-sakla-bosalt')}</Button> : null}<Button tur="baglanti" onClick={() => bosalt(false)}>{M('ds.liste-bosalt')}</Button><Button tur="kapat" onClick={() => setOnay(false)}>{M('t.vazgec')}</Button></> : <>{onPaylas ? <Button tur="baglanti" onClick={async () => { const r = await onPaylas(); if (r === 'kopyalandi') { setPaylasM(M('ds.liste-baglanti-kopyalandi')); setTimeout(() => setPaylasM(''), 3000); } }} style={{ marginRight: 'auto' }}>{paylasM || M('ds.liste-paylas')}</Button> : null}<Button tur="baglanti" onClick={() => setOnay(true)}>{M('ds.liste-tumunu-kaldir')}</Button></>}
        </div> : null}
        {!dolu ? <p style={{ margin: 0, padding: 'var(--bosluk-24) ' + pad, fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))' }}>{satis ? M('t.sepetiniz-bos-fiyati-gorunen-urunleri-model-kart') : M('t.listeniz-bos-model-kartlarindaki-teklif-listesin')}</p> : null}
        {urunler.map((u) => (
          <SwipeRow key={u.sku} devre={!mobil} sol={onSakla ? { ad: M('ds.liste-sonraya-sakla'), onClick: () => sakla(u), ton: 'ikincil' } : undefined} sag={{ ad: satis ? M('t.sepetten-cikar') : M('t.listeden-cikar'), onClick: () => sil(u), ton: 'sil' }} style={{ borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}><div style={{ display: 'grid', gridTemplateColumns: (u.foto ? 'var(--satir-gorsel, 64px)' : '2px') + ' minmax(0,1fr) auto', gap: 'var(--bosluk-4) var(--bosluk-12)', alignItems: 'start', padding: (mobil ? 'var(--bosluk-10)' : 'var(--bosluk-12)') + ' var(--bosluk-8) ' + (mobil ? 'var(--bosluk-10) ' : 'var(--bosluk-12) ') + pad, }}>
            {foto(u)}
            <div style={{ display: 'flex', flexDirection: 'column', gap: mobil ? 'var(--bosluk-6)' : 'var(--bosluk-8)', minWidth: 0 }}>
              {adBlok(u)}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-6) var(--bosluk-12)' }}><QuantityStepper deger={u.adet} min={1} ad={u.ad} metin={metin} etiket={M('ds.teklif-adet-et')} onDegisim={(n: number) => onAdet && onAdet(u.sku, n)} />{satis && typeof u.fiyat === 'number' ? <b style={{ fontSize: 'var(--size-body-small)', fontVariantNumeric: 'tabular-nums' }}>{formatPrice(u.fiyat * (u.adet || 1), yerel)}</b> : null}{onSakla ? <Button tur="baglanti" onClick={() => sakla(u)}>{M('ds.liste-sonraya-sakla')}</Button> : null /* Recep 10-27: adet ile aynı satırda (satır kısalır) */}</div>
            </div>
            <Button tur="sil" onClick={() => sil(u)} aria-label={(satis ? M('t.sepetten-cikar') : M('t.listeden-cikar')) + ': ' + u.ad}>{satis ? M('t.sepetten-cikar') : M('t.listeden-cikar')}</Button>
          </div></SwipeRow>
        ))}
        {dolu && birlikte.length && onEkle ? <div data-qp-birlikte="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-14) ' + pad, borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><b style={{ fontSize: 'var(--size-body-small)' }}>{M('ds.birlikte')}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('qp.birlikte-alt')}</span></span>
          {birlikte.slice(0, 4).map((b) => <div key={b.sku} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)' }}>
            <button data-ds-ozel="ozel" type="button" onClick={() => onAc && onAc(b.sku)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', flex: 1, minWidth: 0, minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'none', font: 'inherit', color: 'hsl(var(--text-strong))', textAlign: 'left', cursor: 'pointer' }}><PhotoStage src={b.foto} alt="" boy="satir" genislik="48px" yukseklik={48} bos={!b.foto} /><span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.ad}</span>{b.neden ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{b.neden}</span> : null}</span></button>
            <Button tur="cerceveli" onClick={() => onEkle(b.sku)} aria-label={M(satis ? 't.sepete-ekle' : 'qr.listeye-ekle') + ': ' + b.ad}>+ {M(satis ? 't.sepete-ekle' : 'qr.listeye-ekle')}</Button>
          </div>)}
        </div> : null /* 11-24 Recep: birlikte kullanılanlar ana sayfadan liste paneline taşındı (listedeki ürünlerin teknik uyumluları; VHKatalog.birlikte). Ekle → satır listeye iner, öneri kalkar. */}
        {nasilEl /* VRP-36 · s-52 karar 5 B (TL-32): prototipteki yerinde: boşta mesajın altında açık, dolu listede birlikte bölümünün altında kapalı */}
        {saklananlar.length ? <div style={{ display: 'flex', flexDirection: 'column', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
          <button type="button" aria-expanded={sakAcik} onClick={() => setSakAcik(!sakAcik)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-10)', minHeight: 'var(--kontrol-52)', padding: '0 var(--bosluk-16) 0 ' + pad, border: 0, background: 'hsl(var(--surface-subtle))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-strong))', cursor: 'pointer', textAlign: 'left' }}><span>{M('ds.liste-saklananlar', { n: saklananlar.length })}</span><span aria-hidden="true" style={{ color: 'hsl(var(--primary-navy))', transform: sakAcik ? 'rotate(180deg)' : 'none' }}>▾</span></button>
          {sakAcik ? saklananlar.map((u) => (
            <div key={u.sku} style={{ display: 'grid', gridTemplateColumns: (u.foto ? 'var(--satir-gorsel, 64px)' : '2px') + ' minmax(0,1fr) auto', gap: 'var(--bosluk-4) var(--bosluk-12)', alignItems: 'center', padding: 'var(--bosluk-10) var(--bosluk-8) var(--bosluk-10) ' + pad, borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
              {foto(u)}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}>{adBlok(u)}<span><Button tur="baglanti" onClick={() => onSaklaGeri && onSaklaGeri(u.sku)}>{satis ? M('ds.liste-sepete-al') : M('ds.liste-listeye-al')}</Button></span></div>
              <Button tur="sil" onClick={() => onSaklaSil && onSaklaSil(u.sku)} aria-label={M('ds.liste-saklanandan-sil') + ': ' + u.ad}>{M('ds.liste-saklanandan-sil')}</Button>
            </div>
          )) : null}
        </div> : null}
        {talepler.length ? <div style={{ display: 'flex', flexDirection: 'column', padding: 'var(--bosluk-14) ' + pad + ' 6px', gap: 'var(--bosluk-8)' }}><span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{M('ds.talep-son')}</span>
          {talepler.slice(0, 3).map((t) => <div key={t.no} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-10) var(--bosluk-12)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))' }}><span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><b style={{ fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums' }}>{t.no}</b><span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{(t.urunler || []).length ? M('ds.talep-ozet', { n: t.urunler.length }) : M('ds.talep-ihtiyac')}</span></span><span style={{ flex: 'none', padding: '3px var(--bosluk-8)', borderRadius: 'var(--bosluk-10)', background: 'hsl(var(--p2-tint))', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-overline)', fontWeight: 700 }}>{M(DUR[t.durum] || DUR.alindi)}</span>{onTekrar && (t.urunler || []).length ? <Button tur="baglanti" onClick={() => { onTekrar(t.no); setSon({ tip: 'tekrar', ad: t.no }); }}>{M('ds.talep-tekrar')}</Button> : null}</div>)}
        </div> : null /* teklif durumu + tekrar (Ada 10-27) */}
      </div>
    </Panel>
  );
}
