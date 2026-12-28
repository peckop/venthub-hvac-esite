'use client'
import React from 'react';
import { AdetHap } from './AdetHap';
import { KiyasBaglam, OlcuBaglam, OnizlemeBaglam, ListeBaglam, ToastBaglam, uzunBas, yanaKaydir } from '../shell/KiyasBaglam';
import { PhotoStage } from '../photo/PhotoStage';
import { QuoteRequestButton } from '../button/QuoteRequestButton';
import { CompareButton } from '../button/CompareButton';
import { formatPrice, kdvEtiket } from '../data/bicim'; /* para yazımı tek kaynak */
import { AdMetni } from '../data/AdMetni'; /* URN-422: ad sonu bağı + balance tek yerde */
import { olcuYaz } from '../data/olcu'; /* URN-422: değer + birim bölünmez */
import { tarayiciyaBirak } from '../home/kartBaglanti';
import { guvenliAdres } from './guvenliAdres';

/* ProductCard — ürün kartı (S5 · 23 Ekim: Foto Dili Akış 1 · foto-ve-kart-kurali §3). Depo components/ProductCard.tsx, sözleşme aynen (quoteMode / showPrice).
 * En çok üç satır (Recep 10-26 · kart ailesi karar 2): ad · etiket + ana değer · fiyat (teklif kipinde fiyat yerine teklif düğmesi).
 *   Etiket: seri adı (ürün adında geçse de yazılır, markaya düşmez; Recep kararı 20 Ara, prototipten bilinçli fark); TEK SATIR, taşan yer üç nokta, tam metin title'da (OPS kararı 26 Ara, 20 Ara "en çok üç satır"ın yerine); seri yoksa marka (adda yazmıyorsa). Ana değer türün ilk sütunu ("300 m³/h"), veriden; yoksa yazılmaz. Satır boşken de yeri tutulur (yan yana kartlar hizalı).
 * Kart: beyaz, 1 px hairline, 16 px köşe; PhotoStage kart kademesi (4:3), kenardan 8 px, köşe 12. Metin dolgu 8 16 16, gap 4: ad 16/600 · seri 13 text-body · fiyat Onest 18/700 tabular, ₺ önde.
 * Eylemler: ⇄ (CompareButton) + teklif/sepet (QuoteRequestButton) 44 px, fiyatın sağında (karar 20). Üstüne gelince kart gölgesi + 2 px kalkma.
 * Liste görünümü ayrı parçadır: ModelRow (Recep 10-26 · kart ailesi: bir parça tek görünüm çizer; eski yerlesim="liste" anahtarı kaldırıldı, kullanan yoktu). */
export interface ProductCardUrun {
  sku: string;
  /** Ürün adı. */
  ad: string;
  /** Listeye ve kıyasa iki dilde ad saklamak için; yoksa `ad` iki dile de yazılır. */
  adlar?: { tr: string | null; en: string | null };
  /** Ürün sayfası adresi iki dilde; yoksa `href` yalnız kartın diline yazılır. */
  adresler?: { tr: string | null; en: string | null };
  /** Seri adı: "Lineo Quiet". */
  seri?: string;
  marka?: string;
  /** Türün ana değeri (kanal fanı: debi): { v: '300', birim: 'm³/h' }. Yoksa yazılmaz. */
  deger?: { v?: string | null; birim?: string } | null;
  gorseller?: string[];
  /** Görsel modelin değil serinin (urun.gs): "Seri görseli" yazılır (11-21). */
  seriGorseli?: boolean;
  /** KDV hariç ₺; yalnız satış kipinde. Kaynakta yoksa verilmez. */
  fiyat?: number | null;
  /** Satırın kendi teklif gerekçesi, ör. "Stokta yok, teklif isteyin". Yalnız satış kipinde, fiyat yokken fiyat alanında yazılır; yoksa o alan boş kalır. */
  teklifNot?: string;
  /** Ayrıntılı kart için türün ilk 3 değeri (VHKatalog.degerler); başlık sözlükte kol.<k>. */
  degerler?: Array<{ k: string; v: string; birim?: string }>;
  /** Verilirse seri adı bağlantı olur (seri / tanıtım sayfası); kartın geri kalanı ürün sayfasını açar. */
  onSeri?: () => void;
  /** Seri sayfasının gerçek adresi: verilince seri adı gerçek `<a href>` olur (URN-245); `onSeri` da verilirse düz tık onu çağırır. */
  seriHref?: string;
  seriSlug?: string;
}
export interface ProductCardProps extends Omit<React.ComponentPropsWithoutRef<'div'>, 'style'> {
  urun: ProductCardUrun;
  kip?: 'teklif' | 'satis';
  /** Ayrıntılı kart (ana sayfa şeritleri): adın altında degerler listesi (en çok 3). Tıklanınca ürün sayfası (onAc). */
  ayrinti?: boolean;
  listede?: boolean;
  karsilastirmada?: boolean;
  /** Ürün sayfası adresi (TSR-144): verilince kart gerçek `<a href>` verir (yeni sekmede açılır); `onAc` da verilirse düz tık onu çağırır. Verilmezse kart role="link" + `onAc`. */
  href?: string;
  onEkle?: (sku: string, eylem: 'teklif' | 'sepet') => void;
  onKarsilastir?: (sku: string) => void;
  onAc?: (sku: string) => void;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  /** Sayı biçimi (Intl yerel kodu). Varsayılan 'tr-TR'. */
  yerel?: string;
  style?: React.CSSProperties;
}
export function ProductCard({ urun, kip = 'teklif', ayrinti = false, listede, karsilastirmada: karsilastirmadaP, href, onEkle, onKarsilastir: onKarsilastirP, onAc, metin, yerel = 'tr-TR', style, ...rest }: ProductCardProps) {
  const YO = React.useContext(OlcuBaglam); /* mobil yoğun kart (mobil-kart-kesif 1 · 10-27): foto 144 (Recep 10-30 Amazon mobil: büyük foto; önce 104), dolgu 10, ad 13, kıyas düğmesi yok (kaydırma/uzun basma) */
  const TB = React.useContext(ToastBaglam);
  const M = (k: string, v?: Record<string, string | number>): string => { let x = metin && metin[k]; if (x == null) return (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const z in v) x = String(x).split('{' + z + '}').join(String(v[z])); return x; };
  const ON = React.useContext(OnizlemeBaglam), LB = React.useContext(ListeBaglam), [adetAc, setAdetAc] = React.useState(false), adT = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined), yutR = React.useRef(0);
  const adetGoster = () => { setAdetAc(true); clearTimeout(adT.current); adT.current = setTimeout(() => { setAdetAc(false); yutR.current = Date.now() + 450; }, 2200); }; /* 11-24 OPS tur4 13: hap kendiliğinden kapandıktan sonraki 450 ms'deki tık ürüne götürmez (hapın yerine basılmıştı) */ /* + → adet (2 sn) → ✓ n */
  const KB = React.useContext(KiyasBaglam); /* kıyas kabuktan (Ada 4 · Recep 10-27: ana sayfada Kıyasla bir şey yapmıyordu) */
  const onKarsilastir = onKarsilastirP || (KB && urun ? () => KB.cevir(urun.sku, { adlar: urun.adlar ?? { tr: urun.ad, en: urun.ad }, foto: urun.gorseller?.[0] }) : undefined), karsilastirmada = karsilastirmadaP ?? (KB && urun ? KB.skular.includes(urun.sku) : undefined);
  const [hv, setHv] = React.useState(false);
  const [icL, setIcL] = React.useState(false);
  const [icK, setIcK] = React.useState(false);
  const [gi, setGi] = React.useState(0); /* LINT-DÜZELTME: fotoğraf sırası durumu `if (!urun) return null` satırından önceye alındı (Rules of Hooks: koşullu hook); davranış aynı. */
  if (!urun) return null;
  const fiyatVar = typeof urun.fiyat === 'number' && urun.fiyat > 0, showPrice = kip === 'satis' && fiyatVar;
  const L = listede ?? (LB && LB.adet ? LB.adet(urun.sku) > 0 : icL) /* 11-21 OPS ek7 5: durum listenin kendisinden (kip değişince kart yeniden kurulsa da "ekle" görünmez, adet ikiye çıkmaz) */, K = karsilastirmada ?? icK;
  const dur = (e?: { stopPropagation?: () => void }) => e && e.stopPropagation && e.stopPropagation();
  /* Sayfa onEkle vermediyse kabuğun listesine eklenir. */
  const eklenebilir = !!(onEkle || LB?.ekle);
  const ekle = () => { if (onEkle) { onEkle(urun.sku, showPrice ? 'sepet' : 'teklif'); return; } const h = guvenliAdres(href) || null; LB?.ekle?.({ sku: urun.sku, adlar: urun.adlar ?? { tr: urun.ad, en: urun.ad }, adresler: urun.adresler ?? (h ? (yerel.startsWith('en') ? { tr: null, en: h } : { tr: h, en: null }) : undefined), foto: urun.gorseller?.[0] }); };
  const ac = () => Date.now() < yutR.current ? undefined : onAc && onAc(urun.sku);
  /* TSR-144: bağlantı modunda kart tıklanabilir div değildir; ad bağlantısının örtüsü kartı kaplar, diğer denetimler örtünün üstünde (ustte) durur — hiçbiri bağlantının içine gömülmez. */
  const adres = guvenliAdres(href), ustte: React.CSSProperties | undefined = adres ? { position: 'relative', zIndex: 2 } : undefined;
  const baglantiTik = (e: React.MouseEvent) => { if (tarayiciyaBirak(e)) return; if (Date.now() < yutR.current) { e.preventDefault(); return; } if (onAc) { e.preventDefault(); onAc(urun.sku); } };
  const kartEylem = href === undefined || (!adres && onAc) ? { role: 'link', tabIndex: 0, onClick: ac, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') ac(); } } : {};
  const GL = (urun && urun.gorseller) || [], foto = GL[Math.min(gi, Math.max(0, GL.length - 1))]; /* kartta fotoğraflar parmakla değişir (10-27) */
  const adK = String(urun.ad || '').toLocaleLowerCase(yerel), icinde = (x: unknown) => !!x && adK.includes(String(x).toLocaleLowerCase(yerel));
  const etiket = urun.seri ? urun.seri : (urun.marka && !icinde(urun.marka) ? urun.marka : null);
  const dv = urun.deger && urun.deger.v ? olcuYaz(urun.deger.v, urun.deger.birim) : null; /* URN-422: "300 m³/h" satır sonunda ayrılmaz */
  const seriAdres = guvenliAdres(urun.seriHref), seriBaglantisi = !!(seriAdres || urun.onSeri) && !!urun.seri;
  /* Seri satırı TEK SATIR, taşan yer üç nokta (OPS kararı 26 Ara; 20 Ara "en çok üç satır" kararının yerine geçer): 1366 ve 375'te aynı. Tam metin title özniteliğinde (aşağıda); metin DOM'da eksiksiz kalır, ekran okuyucu kesilmemiş adı okur. Kırpma iç parçada; display:block ve minWidth:0 flex çocuğunda üç noktanın çalışması için şart. */
  const tekSatir: React.CSSProperties = { display: 'block', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  return (
    <div {...(YO && ON ? uzunBas(() => ON.ac({ ...urun, deger: urun.deger ?? undefined /* OnizlemeOge.deger null kabul etmiyor */, kip, onEkle, onAc })) : {})} {...kartEylem} onMouseEnter={() => setHv(true)} onMouseLeave={() => setHv(false)} style={{ position: adres ? 'relative' : undefined, height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', overflow: 'hidden', boxShadow: hv ? 'var(--shadow-kart-hover)' : 'none', transform: hv ? 'translateY(-2px)' : 'none', transition: 'box-shadow var(--hareket-normal) var(--hareket-egri), transform var(--hareket-normal) var(--hareket-egri)', cursor: 'pointer', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, ...style }} {...rest}>
      {foto ? <div {...(GL.length > 1 ? yanaKaydir((y) => setGi((i) => (i + y + GL.length) % GL.length)) : {})} onPointerMove={GL.length > 1 ? (e) => { if (e.pointerType !== 'mouse') return; const r = e.currentTarget.getBoundingClientRect(), n = Math.min(GL.length, 6), k = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n))); if (k !== gi) setGi(k); } : undefined} onPointerLeave={GL.length > 1 ? (e) => { if (e.pointerType === 'mouse') setGi(0); } : undefined} /* Recep 11-03: masaüstünde fare fotoğraf üzerinde gezdikçe fotoğraf değişir (görünmez dilimler, en çok 6); çıkınca ilk fotoğraf; tıklama ürün sayfası. Telefonda kaydırma. */ style={{ position: 'relative', touchAction: 'pan-y' }}><PhotoStage src={foto} alt={urun.seriGorseli ? urun.ad + ' · ' + M('ds.seri-gorseli') : urun.ad} boy="kart" tembel yukseklik={YO ? 144 : undefined} style={{ margin: YO ? '6px' : '8px', width: 'auto' }} />{urun.seriGorseli ? <span style={{ position: 'absolute', left: YO ? '12px' : '16px', bottom: YO ? '10px' : '14px', pointerEvents: 'none' }}><span data-seri-gorseli="" style={{ display: 'block', fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--text-body))', lineHeight: 1.3 }}>{M('ds.seri-gorseli')}</span></span> : null /* 11-21 OPS ek7 8: model fotoğrafı değil — seri görseli yazılı (fotoğrafın altında, sahne zemininde) */}{GL.length > 1 ? <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: YO ? '10px' : '14px', display: 'flex', justifyContent: 'center', gap: 'var(--bosluk-4)', pointerEvents: 'none' }}>{GL.slice(0, 6).map((_, i) => <span key={i} style={{ width: i === gi ? '12px' : '5px', height: '5px', borderRadius: '3px', background: i === gi ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))', transition: 'width var(--hareket-hizli) var(--hareket-egri)' }}></span>)}</span> : null}{adres ? <a href={adres} tabIndex={-1} aria-hidden="true" draggable={false} onClick={baglantiTik} style={{ position: 'absolute', inset: 0, zIndex: 2 }} /> /* fotoğraf bağlantısı: olaylar kutuya kabarır (fare/parmakla fotoğraf değişimi sürer) */ : null}</div> : <span aria-hidden="true" style={{ display: 'block', aspectRatio: '4 / 3', margin: 'var(--bosluk-8)', borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)' }}></span> /* Recep 11-02: fotoğrafsız kartta aynı boyda boş fotoğraf alanı (çizgi yok) */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', padding: YO ? '4px 10px 10px' : '8px 16px 16px', minWidth: 0, containerType: 'inline-size' }}>
        <span style={{ fontSize: YO ? 'var(--size-caption)' : 'var(--size-body)', fontWeight: 'var(--weight-baslik)', lineHeight: 1.3, minHeight: '2.6em' /* Recep 10-25: yan yana kartlarda seri satırı aynı hizada */, display: '-webkit-box', WebkitLineClamp: YO ? 3 : 2 /* URN-422 (5): 375'te "(renk n)" ayrımı kesilmesin */, WebkitBoxOrient: 'vertical', overflow: 'hidden', textWrap: 'balance' /* URN-422: model kodu sonu tek başına son satıra düşmez */ }}>{adres ? <a href={adres} onClick={baglantiTik} aria-label={urun.ad /* URN-422: görünen ad bölünmez boşluk taşır; erişilebilir ad düz kalır */} className="focus-visible:underline" style={{ color: 'inherit', textDecorationColor: 'currentColor' }}><AdMetni ad={urun.ad} /><span aria-hidden="true" data-kart-ortu="" style={{ position: 'absolute', inset: 0, zIndex: 1 }} /></a> : <AdMetni ad={urun.ad} />}</span>
        <span data-etiket-satiri="" style={{ /* URN-336: prototipte etiket satırında min-height yok (tek satır 18 px); eski sabit yer (35 px) kaldırıldı. Seri bağlantısının basma alanı (4 + 18 + 22 = 44) aşağıdaki dolgu/negatif marjla AYNI; yan yana kartlarda alt satırın (fiyat) hizası marginTop:auto ile zaten korunur */ alignItems: 'flex-start', marginBottom: ayrinti && urun.degerler && urun.degerler.length ? 'var(--bosluk-14)' : 'var(--bosluk-10)' /* 11-22: seri bağlantısının basma alanı aşağıya uzar; alttaki satıra binmesin diye boşluk */, display: 'flex', gap: '0.35em', minWidth: 0, fontSize: 'var(--size-overline)', lineHeight: 1.35, color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{seriBaglantisi ? <a href={seriAdres || '#'} onClick={(e) => { e.stopPropagation(); if (urun.onSeri || !seriAdres) e.preventDefault(); urun.onSeri?.(); }} onKeyDown={(e) => e.stopPropagation()} style={{ minWidth: 0, padding: 'var(--bosluk-4) 0 var(--bosluk-22)', margin: 'calc(-1 * var(--bosluk-4)) 0 calc(-1 * var(--bosluk-22))' /* 11-22 (Recep: yanlış sayfa açılıyordu): basma alanı ad satırına binmez; yukarı yalnız 4 px (aradaki boşluk), aşağı 22 px → 4 + 18 + 22 = 44 */, color: 'hsl(var(--primary-navy))', fontWeight: 600, textDecoration: 'underline', textDecorationColor: 'hsl(var(--primary-navy) / 0.35)', textUnderlineOffset: '2px', ...ustte }}><span title={urun.seri} style={tekSatir}>{urun.seri}</span></a> : etiket ? <span title={etiket} style={tekSatir}>{etiket}</span> : null} {/* Recep 10-30: seri adı seri (tanıtım) sayfasına; kartın geri kalanı ürün sayfasına */}{(etiket || seriBaglantisi) && dv && !(ayrinti && urun.degerler && urun.degerler.length) ? <span aria-hidden="true">·</span> : null /* ayraç yalnız arkasında değer çiziliyorsa */}{dv && !(ayrinti && urun.degerler && urun.degerler.length) ? <span style={{ flex: 'none', whiteSpace: 'nowrap' }}>{dv}</span> : null}</span> {/* kart bilgi kuralı (10-28): ana değer hiç kesilmez; sığmazsa etiket kısalır */}
        {ayrinti && urun.degerler && urun.degerler.length ? <dl style={{ margin: 'var(--bosluk-4) 0 0', display: 'grid', gridTemplateColumns: 'auto minmax(0,1fr)', columnGap: 'var(--bosluk-10)', rowGap: 'var(--bosluk-2)', fontSize: YO ? 'var(--size-overline)' : 'var(--size-caption)', lineHeight: 1.4 }}>{urun.degerler.slice(0, 3).map((d, i) => <React.Fragment key={d.k || i}><dt style={{ color: 'hsl(var(--text-body))' }}>{M('kol.' + d.k)}</dt><dd style={{ margin: 0, textAlign: 'right', fontWeight: i === 0 ? 700 : 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{d.v}{d.birim ? ' ' + d.birim : ''}</dd></React.Fragment>)}</dl> : null} {/* ayrinti (Recep 10-30): türün ilk 3 değeri tablo gibi; ilk değer kalın */}
        <div style={{ marginTop: 'auto', paddingTop: 'var(--bosluk-8)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)', minWidth: 0 }}>{/* 11-23 OPS tur2 13: fiyat kesilmez; sığmazsa adet hapı alt satıra iner */}
          {showPrice ? <span style={{ flex: '1 0 auto', minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}><span style={{ fontSize: 'var(--size-h3)', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{formatPrice(urun.fiyat!, yerel)}</span><span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>{kdvEtiket(M)}</span></span> : kip === 'satis' && urun.teklifNot ? <span data-ds-teklif-not="" style={{ flex: '1 1 auto', minWidth: 0, overflowWrap: 'anywhere', fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{urun.teklifNot}</span> : null /* TSR-128 (Tur 50): satış kipinde fiyatsız kartın gerekçesi, ör. 'Stokta yok, teklif isteyin' */ /* 11-21 OPS ek7 1: KDV durumu tutarın altında (tek yer: kdvEtiket) */}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 'var(--bosluk-6)', ...ustte }}>
            {LB && (adetAc || LB.adet(urun.sku) > 0) ? <AdetHap urun={urun} kip={kip} M={M} LB={LB} acik={adetAc} onGoster={adetGoster} onKapat={() => { if (listede === undefined) setIcL(false); setAdetAc(false); clearTimeout(adT.current); if (TB) TB.goster({ metin: M(showPrice ? 'ds.tost-sepetten-cikarildi' : 'ds.tost-cikarildi', { ad: urun.ad }), foto: (urun.gorseller || [])[0], geri: eklenebilir ? ekle : undefined }) /* 11-24 OPS tur4 4: karttan çıkarınca da bildirim (ModelRow ile aynı) */; }} dur={dur} /> /* 11-23 OPS dış göz 6: masaüstü de telefon gibi; parça ortak (AdetHap) */
             : !eklenebilir ? null /* TSR-144: eklenecek yer yoksa düğme çizilmez (ölü düğme) */ : <QuoteRequestButton kip={kip} fiyatVar={fiyatVar} listede={L} urunAd={urun.ad} metin={metin} onClick={(e) => { dur(e); if (L && LB && LB.onSil) { LB.onSil(urun.sku); if (listede === undefined) setIcL(false); return; } /* 11-20 OPS ek3 14a: dolu (listede) simgeye basış listeden çıkarır; adet ürün sayfasında ve teklif çekmecesinde değişir */ if (listede === undefined) setIcL(true); ekle(); if (YO && LB) adetGoster(); if (TB) TB.goster({ metin: M(showPrice ? 'ds.tost-sepete-eklendi' : 'ds.tost-eklendi', { ad: urun.ad }) /* 11-24 OPS tur4 4: satışta 'sepete eklendi' */, foto: (urun.gorseller || [])[0], geri: LB && LB.onSil ? () => LB.onSil?.(urun.sku) : undefined }); }} />}
            {YO || !onKarsilastir ? null : <CompareButton secili={K} metin={metin} onClick={(e) => { dur(e); if (karsilastirmada === undefined) setIcK((v) => !v); onKarsilastir?.(urun.sku); }} />}
          </span>
        </div>
      </div>
    </div>
  );
}
