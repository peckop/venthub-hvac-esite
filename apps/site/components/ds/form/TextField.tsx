'use client';

import React from 'react';
import { FieldLabel } from './FieldLabel';
import { AyarHataCtx } from './SettingRow';
import { BOS_SATIR, useAlanDuyurusu } from './alanHata';

/* TextField — metin giriş kutusu (iş emri #5 madde 5). Ürün sayfası "Teklif bilgileri" (proje adı, not) ve teklif formu.
 * Etiket üstte 14 px --text-body · kutu 44 px (çok satırda en az 3 satır), köşe 12, 1 px --border-control, zemin --surface-card;
 * yazı 15 px --text-strong, yer tutucu --text-muted; odakta 2 px petrol halka (kenar yerine, boy değişmez); açıklama altta 14 px --text-body.
 * zorunlu: etiketin yanında "· Zorunlu" (t.zorunlu) + aria-required. ek: o yazının yerine çağıranın sözcüğü (teklif formu: ds.teklif-zorunlu / -istege-bagli, iş emri #15 aşama 3). Parça yazı tutmaz: etiket/yerTutucu/aciklama çağırandan, sabit sözcük `metin`den.
 * birim: kutunun sağında birim (m³/h, Pa); sayisal: sayı klavyesi + eşit genişlikte rakam (Performans girişleri, 10-26).
 * Sayfa geneline kural yazmaz; yer tutucu rengi kökün data-vh-metin-girisi seçicisine bağlı. */
export interface TextFieldProps {
  /** Alan yardımı (11-17): etiketin yanında "?" (FieldLabel.yardim). */
  yardim?: string;
  /** Tablo hücresi: etiket görünmez (aria-label olur), 36 px, sayısalda sağa yaslı; birim sütun başlığında yazılır. */
  hucre?: boolean;
  /** Etiket görünmez (aria-label olur); görünür başlık alanın üstünde ayrıca yazılıysa. Boy değişmez (hucre'den farkı). */
  etiketGizli?: boolean;
  /** Sayı kutusu: ▲▼ düğmeleri ve ok tuşlarıyla artır/azalt. */
  sayiAdim?: { min?: number; max?: number; adim?: number };
  /** Sayısal alanda kutunun altında parmakla kaydırıcı (debi, basınç gibi ihtiyaç girişleri · mobil dil 11c). Kutu ile aynı değeri yazar. */
  kaydirici?: { min: number; max: number; adim?: number };
  /** Etiket (çağıran verir; sözlükten). */
  etiket?: string;
  deger?: string;
  /** Girdi türü: text (varsayılan) · email · password · tel · date (tarih seçici; değer YYYY-AA-GG · f-93 Gün özeti). */
  tip?: 'text' | 'email' | 'password' | 'tel' | 'date';
  /** Tarayıcı otomatik doldurma (autocomplete). */
  otomatik?: string;
  onDeger?: (deger: string) => void;
  /** Yer tutucu (--text-muted). */
  yerTutucu?: string;
  /** Kutunun sağında birim (m³/h, Pa). */
  birim?: string;
  /** Birimin yeri: 'sag' (öntanımlı, mevcut davranış) ya da 'sol' (prototipte Teslim günü: "gün" girdinin DIŞINDA, solunda, boşluk --bosluk-14; girdi satırın kalanını doldurur). */
  birimYeri?: 'sag' | 'sol';
  /** Sayı girişi: sayı klavyesi, eşit genişlikte rakam. */
  sayisal?: boolean;
  /** Çok satır (textarea, en az 3 satır, dikey büyür). */
  cokSatir?: boolean;
  /** Çok satırda etiket kutunun solunda (panel Kısa tanıtım): yan yana, sarmaz, etiket 96 px sabit. Açıklama (aciklama) ya da hata yazısı verilirse etiket üstte kalır (prototip TextField ile aynı kural). */
  etiketYanda?: boolean;
  /** 11-30 c-4: çok satırda görünen satır sayısı (verilmezse en az 3 alan boyu). Akış kutusu: boşken 2, odakta 4. */
  satir?: number;
  /** Eksik: kiremit (--action-terracotta-deep) 2 px çerçeve + aria-invalid (form kuralı 10-27). Yazı verilirse alanın altında kırmızı hata satırı da çıkar (11-14). */
  hata?: boolean | string;
  /** Etikette kırmızı * + aria-required. */
  zorunlu?: boolean;
  /** Pasif alan (henüz açık olmayan yüzey, STS-76 OD-25): yazılamaz, odaklanmaz. */
  disabled?: boolean;
  /** Etiket yanındaki ek yazı ("· " + ek); verilirse t.zorunlu yerine yazılır. Zorunlu olmayan alanda "isteğe bağlı" için de kullanılır. */
  ek?: string;
  /** Kutunun altındaki açıklama (aria-describedby). */
  aciklama?: string;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (sozluk-s5). Eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  id?: string;
  style?: React.CSSProperties;
}
export function TextField({ yardim, kaydirici, etiket, deger, onDeger, yerTutucu, birim, birimYeri = 'sag', tip = 'text', otomatik, sayisal = false, cokSatir = false, etiketYanda = false, satir, zorunlu = false, disabled = false, hata = false, ek, aciklama, metin, id, hucre = false, etiketGizli = false, sayiAdim, style }: TextFieldProps) {
  /* sayiAdim {min,max,adim} (10-28 'sayıyı indirip çıkaracak pratik araç'): sayı kutusu — ok tuşları, fare tekeri değil, tarayıcı ▲▼ düğmeleri; mobilde sayı klavyesi. */
  /* hucre (Recep 10-28 'derli toplu tablo'): tablo hücresi — etiket görünmez (aria-label), 36 px, sağa yaslı rakam, birim sütun başlığında. */
  const [odak, setOdak] = React.useState(false);
  /* S2 11-26: e-posta alanı çıkınca satır içi denetlenir (tek yer; kural VHForm.epostaOk ile aynı). Yazı düzelince uyarı kalkar; boş alan sayfanın zorunlu denetimine kalır. */
  const [cikti, setCikti] = React.useState(false);
  const epV = String(deger ?? '').trim(), epYanlis = tip === 'email' && !hucre && cikti && epV !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(epV), epMsj = epYanlis && metin && metin['ds.teklif-eposta-hata'] ? metin['ds.teklif-eposta-hata'] : null;
  hata = typeof hata === 'string' && hata ? hata : epYanlis && aciklama !== epMsj ? epMsj || true : hata;
  const [ust, setUst] = React.useState(false); /* hücre: üstüne gelince kenar görünür (11-06 · ERP ızgarası) */
  const oto = React.useId();
  const kimlik = id || 'vh-mg-' + String(oto).replace(/[^a-zA-Z0-9_-]/g, '');
  const acId = aciklama ? kimlik + '-ac' : undefined;
  const hataId = typeof hata === 'string' && hata && !hucre ? kimlik + '-hata' : undefined; /* yalnız çizilen hata yazısına bağ kurulur */
  const satirHataId = React.useContext(AyarHataCtx);
  const duyuru = useAlanDuyurusu();
  const tanimIds = [acId, hataId, satirHataId].filter(Boolean).join(' ') || undefined;
  const ortak: React.InputHTMLAttributes<HTMLInputElement> & React.TextareaHTMLAttributes<HTMLTextAreaElement> = {
    id: kimlik, value: deger ?? '', placeholder: yerTutucu, 'aria-label': (hucre || etiketGizli) && typeof etiket === 'string' ? etiket : undefined /* etiketGizli (11-07): görünür etiket alanın üstünde başka öğede (İletişim model arama) */, ...(sayiAdim ? { min: sayiAdim.min, max: sayiAdim.max, step: sayiAdim.adim || 1 } : {}), required: zorunlu || undefined, disabled: disabled || undefined, 'aria-required': zorunlu || undefined, 'aria-invalid': hata ? true : undefined, 'aria-describedby': tanimIds,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onDeger && onDeger(e.target.value), onFocus: () => setOdak(true), onBlur: () => { setOdak(false); if (tip === 'email') setCikti(true); }, onMouseEnter: hucre ? () => setUst(true) : undefined, onMouseLeave: hucre ? () => setUst(false) : undefined,
    style: {
      display: 'block', width: '100%', boxSizing: 'border-box', margin: 0, ...(hucre ? {} : { flex: 'var(--alan-kontrol-esnek, 0 0 auto)', minWidth: 0, maxWidth: 'var(--ayar-kontrol-max, none)', }), minHeight: cokSatir ? 'calc(3 * 1.5em + 22px)' : hucre ? 'var(--kontrol-36)' : 'var(--hedef-min)', height: cokSatir ? undefined : hucre ? 'var(--kontrol-36)' : 'var(--alan-boy, var(--hedef-min))', ...(cokSatir || hucre ? {} : { minHeight: 'var(--alan-boy, var(--hedef-min))' }),
      padding: cokSatir ? '10px 14px' : hucre ? '0 var(--bosluk-8)' : birim && birimYeri !== 'sol' ? '0 64px 0 14px' : '0 14px', textAlign: hucre && sayisal ? 'right' : undefined, fontVariantNumeric: sayisal ? 'tabular-nums' : undefined, ...(hucre ? { border: 'var(--cizgi-ince) solid ' + 'hsl(var(--border-input, var(--border-control)))', borderRadius: 'var(--radius-kucuk)' } : { border: 'var(--alan-kenar, ' + 'var(--cizgi-ince) solid ' + 'hsl(var(--border-input, var(--border-control)))' + ')', borderBottom: 'var(--alan-kenar-alt, ' + 'var(--cizgi-ince) solid ' + 'hsl(var(--border-input, var(--border-control)))' + ')', borderRadius: 'var(--alan-kose, var(--radius-kucuk))' }) /* 11-29 yeniden yapı D: alan biçimi token (--alan-*); belge formunda altı çizgili */, background: hucre && !odak ? 'var(--hucre-zemin, hsl(var(--surface-card)))' : hucre ? 'hsl(var(--surface-card))' : 'var(--alan-zemin, hsl(var(--surface-card)))',
      fontFamily: 'var(--font-sans)', fontSize: hucre ? 'var(--size-body-small)' : 'var(--alan-yazi, var(--size-body-small))', lineHeight: 1.5, color: 'hsl(var(--text-strong))', outline: 0, resize: cokSatir ? 'vertical' : undefined,
      boxShadow: odak ? '0 0 0 2px hsl(var(--primary-navy))' : 'none' /* hata çerçevesi ortak katmanda: tokens/taban.css [aria-invalid] (R4 · 11-28) */, borderColor: odak ? 'hsl(var(--primary-navy))' : hucre && !ust ? 'var(--hucre-kenar, hsl(var(--border-control)))' : 'hsl(var(--border-input, var(--border-control)))' /* panelde hücre düz yazı gibi durur (--hucre-kenar: transparent), üstüne gelince ve odakta kutu olur */,
      transition: 'box-shadow var(--hareket-hizli) var(--hareket-egri), border-color var(--hareket-hizli) var(--hareket-egri)', WebkitAppearance: 'none',
    },
  };
  /* 11-24 OPS tur7 1: açıklama girintisi sabit sınırdan değil alanın gerçek düzeninden — etiket ile denetim yan yanaysa denetimin solundan, alt altaysa 0 (ResizeObserver; şerit açılıp kapanınca da). */
  const kokR = React.useRef<HTMLDivElement>(null), [gir, setGir] = React.useState<number | null>(null);
  React.useLayoutEffect(() => { const k = kokR.current; if (!k || !(aciklama || (typeof hata === 'string' && hata))) return; const olc = () => { const C = [...k.children].filter((x) => x.tagName !== 'STYLE' && x.getBoundingClientRect().width > 0), L = C[0], D = C[1]; if (!L || !D) return; const a = L.getBoundingClientRect(), b = D.getBoundingClientRect(), kk = k.getBoundingClientRect(); const yan = b.left >= a.right - 1 && b.top < a.bottom && b.bottom > a.top /* 11-25 OPS tur8 1: çok satırlı kutu etiketin üstünden başlıyor (−31); dikey örtüşme ölçütü */; setGir(yan ? Math.max(0, Math.round(b.left - kk.left)) : 0); k.setAttribute('data-gir-olcu', (yan ? 'yan ' : 'alt ') + Math.round(a.right) + '/' + Math.round(b.left) + '/' + Math.round(b.top - a.top)); }; olc(); const z1 = setTimeout(olc, 120), z2 = setTimeout(olc, 600), z3 = setTimeout(olc, 1500); try { if (document.fonts) document.fonts.ready.then(olc); } catch {} /* 11-24 ölçüm: yazı tipi geç yüklenince etiket önce geniş, alan alt alta ölçülüp 0 kalıyordu */ window.addEventListener('resize', olc); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(olc) : null; if (ro) { ro.observe(k); [...k.children].forEach((c) => c.tagName !== 'STYLE' && ro.observe(c)); } return () => { clearTimeout(z1); clearTimeout(z2); clearTimeout(z3); window.removeEventListener('resize', olc); if (ro) ro.disconnect(); }; }, [aciklama, hata]) /* ilk ölçüm görünmez/çizilmemiş anda 0 çıkabiliyordu (Mağaza ayarları 924–1440 ölçüldü): etiket ve denetim de izlenir, iki gecikmeli yeniden ölçüm */;
  const yanda = cokSatir && etiketYanda && !aciklama && !(typeof hata === 'string' && hata);
  const girP = gir == null ? 'var(--alan-aciklama-girinti, 0)' : gir + 'px';
  return (
    <div ref={kokR} data-vh-metin-girisi="" style={{ display: 'flex', flexDirection: yanda ? 'row' : 'var(--alan-yon, column)' as unknown as 'column', flexWrap: yanda ? 'nowrap' : typeof hata === 'string' && hata ? 'wrap' : aciklama ? 'var(--alan-sar-ac, var(--alan-sar, nowrap))' as unknown as 'nowrap' : 'var(--alan-sar, nowrap)' as unknown as 'nowrap' /* 11-29 Recep (Model kodu kutusu 36 px'e sıkışmıştı): yan yana kipte açıklama alanın altına iner */ /* 11-15 tur 10: hata yazısı alanın altına iner, dar sütunda 5 satıra kırılmaz */ /* sütun kipinde sarma yok: çok satırlı sütun flex genişliği içerikten alır, taşar (denetim 11-06) */, alignItems: 'var(--alan-hiza, stretch)', height: 'max-content' /* 11-30 v4-165: yan yana alanlarda komşu uzunsa (açıklama satırı) ızgara bu alanı uzatıp etiket ve kutuyu ortaya itiyordu (12 px kayma); alan içeriği kadar */, gap: 'var(--bosluk-6) var(--bosluk-24)', padding: 'var(--alan-satir-dolgu, 0)', borderTop: 'var(--alan-satir-cizgi, 0)' /* ayar kalıbı (11-06): PanelShell kalip="ayar" altında etiket solda, denetim sağda */, minWidth: 0, fontFamily: 'var(--font-sans)', ...style }}>
      <style>{'[data-vh-hucre-katman]{display:none}@media (max-width:720px),(pointer:coarse){[data-vh-hucre-katman]{display:block;z-index:0 !important}[data-vh-hucre-girdi] input{position:relative;z-index:1}}'}</style><style>{'[data-vh-metin-girisi] input::placeholder,[data-vh-metin-girisi] textarea::placeholder{color:hsl(var(--text-muted));opacity:1}[data-vh-metin-girisi] input:focus-visible,[data-vh-metin-girisi] textarea:focus-visible{border-color:hsl(var(--primary-navy));box-shadow:0 0 0 2px hsl(var(--primary-navy))}'}</style>
      {etiket && !hucre && !etiketGizli ? <FieldLabel yardim={yardim} htmlFor={kimlik} ek={ek} zorunlu={zorunlu} style={{ flex: yanda ? '0 0 96px' : 'var(--alan-etiket-esnek, 0 0 auto)', maxWidth: '100%' }}>{etiket}</FieldLabel> : null}
      {cokSatir ? <textarea rows={satir || 4} {...ortak} style={{ ...ortak.style, flex: '1 1 auto', minWidth: yanda ? 0 : 'min(100%, var(--ayar-kontrol, 360px))', minHeight: satir ? 'calc(var(--size-body-small) * 1.5 * ' + satir + ' + var(--bosluk-16))' : 'calc(var(--alan-boy, var(--hedef-min)) * 3)', ...(satir ? { height: 'auto', lineHeight: 1.5, paddingTop: 'var(--bosluk-8)', paddingBottom: 'var(--bosluk-8)' } : null), resize: 'vertical' }}></textarea> /* 11-30 c-4: satir verilirse o kadar satır (Akış kutusu boşken 2, odakta 4) */ : birim && !hucre && birimYeri === 'sol' ? <span style={{ position: 'relative', display: 'block', flex: 'var(--alan-kontrol-esnek, 0 0 auto)', minWidth: 0, maxWidth: 'var(--ayar-kontrol-max, none)' }}><span aria-hidden="true" data-birim-yeri="sol" style={{ position: 'absolute', right: 'calc(100% + var(--bosluk-14))', top: '50%', transform: 'translateY(-50%)', fontSize: 'var(--size-caption)' /* birim her genişlikte 13 (prototip); --alan-yazi/--size-body mobilde 14'e çıkar */, lineHeight: 1.5, color: 'hsl(var(--text-muted))', whiteSpace: 'nowrap', pointerEvents: 'none' }}>{birim}</span><input type={sayiAdim ? 'number' : tip} autoComplete={otomatik} inputMode={sayisal ? 'decimal' : undefined} {...ortak} /></span> /* URN-409: birim girdinin DIŞINDA, solunda 14 px; akıştan çıkar (absolute), girdi sütun başında kalır (prototip Teslim günü: "gün" etiket sütununa taşar) */ : birim && !hucre ? <span style={{ position: 'relative', display: 'block', flex: 'var(--alan-kontrol-esnek, 0 0 auto)', minWidth: 0, maxWidth: 'var(--ayar-kontrol-max, none)', }}><input type={sayiAdim ? 'number' : tip} autoComplete={otomatik} inputMode={sayisal ? 'decimal' : undefined} {...ortak} /><span aria-hidden="true" data-birim-yeri={birimYeri} style={{ position: 'absolute', right: 'var(--bosluk-14)', top: '50%', transform: 'translateY(-50%)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-muted))', pointerEvents: 'none' }}>{birim}</span></span> : hucre ? <span data-vh-hucre-girdi="" style={{ position: 'relative', display: 'block' }}><input type={sayiAdim ? 'number' : tip} autoComplete={otomatik} inputMode={sayisal ? 'decimal' : undefined} {...ortak} /><span aria-hidden="true" data-vh-hucre-katman="" onMouseDown={(e) => { e.preventDefault(); const g = document.getElementById(kimlik); if (g) g.focus(); }} style={{ position: 'absolute', left: 0, right: 0, top: 'calc((var(--kontrol-36) - var(--hedef-dokunma)) / 2)', bottom: 'calc((var(--kontrol-36) - var(--hedef-dokunma)) / 2)', zIndex: -1 }}></span></span> /* 11-21 OPS ek5 2: hücre girdisi 36 görünür; mobilde (dar ya da dokunmatik) üstte-altta 4'er px görünmez basma katmanı → 44 (WCAG; karar 2026-11-06 basma alanı) */ : <input type={sayiAdim ? 'number' : tip} autoComplete={otomatik} inputMode={sayisal ? 'decimal' : undefined} {...ortak} />}
      {kaydirici && sayisal ? <input type="range" min={kaydirici.min} max={kaydirici.max} step={kaydirici.adim || 1} value={deger === '' || deger == null || isNaN(parseFloat(String(deger).replace(',', '.'))) ? kaydirici.min : parseFloat(String(deger).replace(',', '.'))} onChange={(e) => onDeger && onDeger(e.target.value)} aria-label={typeof etiket === 'string' ? etiket : undefined} style={{ width: '100%', height: 'var(--hedef-min)', margin: 0, accentColor: 'hsl(var(--primary-navy))', touchAction: 'pan-y', cursor: 'pointer' }} /> : null /* Recep 10-27 · mobil dil 11c: sayısal ihtiyaç girişinde parmakla kaydırıcı; kutu ile aynı değer */}
      {aciklama ? <span id={acId} style={{ flexBasis: '100%', paddingLeft: girP, boxSizing: 'border-box', fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{aciklama}</span> : null}
      {hucre ? null : <span id={hataId} aria-live={duyuru} data-alan-hata={hataId ? '' : undefined} style={hataId ? { flexBasis: '100%', paddingLeft: girP, boxSizing: 'border-box', fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.45, color: 'hsl(var(--status-danger))', textWrap: 'pretty' } : BOS_SATIR}>{hataId ? hata : null}</span>}
      {/* 11-14 kalıp A: hata yazı olarak verilirse alanın altında görünür (önce yalnız çerçeve çıkıyordu, yazı kayboluyordu) · duyuru: alanHata.ts */}
    </div>
  );
}
