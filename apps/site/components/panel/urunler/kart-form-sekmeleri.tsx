'use client'

import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from 'react'

import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { CurrencyPicker } from '@/components/ds/form/CurrencyPicker'
import { SelectField } from '@/components/ds/form/SelectField'
import { Segmented } from '@/components/ds/form/Segmented'
import { TextField } from '@/components/ds/form/TextField'
import { SpecGrid } from '@/components/ds/data/SpecGrid'
import { Card } from '@/components/ds/surface/Card'
import { fiyatYaz } from '@/lib/panel/urunler/bicim'
import { type FormDegeri, type Hatalar, MARKA_ZORUNLU, teknikAlanlari } from '@/lib/panel/urunler/kart-form'
import { ozetDegerleri } from '@/lib/panel/urunler/kart-ozet'
import { type KartSozlugu, teknikGruplari } from '@/lib/panel/urunler/kart-sozluk'
import { turDisiAnahtarlar, turGruplari, type TurAlanTipi } from '@/lib/panel/urunler/teknik-tur'
import { alanYazilabilirMi, type TeknikDeger, type UrunKarti, type UrunKaynagi } from '@/lib/panel/urunler/kart-tipleri'
import type { SeriSecenegi } from '@/lib/panel/urunler/tipler'
import type { AlanHatasi } from '@/lib/panel/urunler/yazma-tipleri'
import type { SeriBagOkuma, YeniSeriSecenekleri } from '@/lib/panel/urunler/yeni-seri-tipleri'

import type { UrunKartiMetni } from './kart-metin'
import { KapaliKume } from './kapali-alan'
import { HenuzDugmesi } from './henuz-dugmesi'
import { dl, KapaliAlan, kutu, Satir, TIRE } from './kart-sekmeleri'
import { YeniSeriBlogu } from './kart-sekme-govdeleri'
import type { OlcumEk } from './olcum-ek'

/**
 * Ürün kartı FORM sekmeleri (TSR-260 PR2; UK-6, UK-7, UK-10, UK-12, HL-5..HL-7; URN-404 şablondan yeniden kuruluş). İstemci ucu: durum üstteki `KartKabugu`dadır, burada yalnız çizim.
 * Kaynağa göre kilit (HL-6): UnoPIM ürününde yalnız Durum, Teklif modu, KDV oranı giriş kutusudur; kalanı salt gösterim (`data-yazilabilir`).
 * Alan hatası kutunun altında (HL-7). Metin sözlükten gelir. Alan görünümü (etiket yanda, 28 px kutu, 13/400 etiket, h2 16/700 başlık) `[data-kayit-govde]` kapsamının jetonlarından gelir
 * (`styles/tokens/panel.css`, prototip `data-kayit-govde`); bu dosya hiçbir ölçü yazmaz. Yazma yolu olmayan alan KAPALI girdi olarak çizilir ve "Henüz açık değil" der (`KapaliAlan`).
 */

type Dil = 'tr' | 'en'

export interface FormSekmesiProps {
  kart: UrunKarti | null
  kaynak: UrunKaynagi
  dil: Dil
  metin: UrunKartiMetni
  deger: FormDegeri
  onDeger: (parca: Partial<FormDegeri>) => void
  hatalar: Hatalar
  kilit: boolean
}

export interface GenelFormuProps extends FormSekmesiProps {
  seriler: readonly SeriSecenegi[]
  seriDurumu: 'tamam' | 'olculemedi'
  /** URN-409: "+ Yeni seri" bloğunun Tür ve Marka listeleri (yalnız yeni ürün); verilmezse blok eski kapalı görünümünde kalır (önizleme). */
  yeniSeri?: YeniSeriSecenekleri
  /** URN-430: seri → (tür, marka) bağı; kayıtlı üründe seri değişince özet yeni türü ve markayı kayıttan önce gösterir. Yoksa değişen seri için özet "–" yazar. */
  seriBaglari?: SeriBagOkuma
  /** URN-409: seri zaten vardı; bilgi satırı seri seçicisinin altında görünür. */
  seriVarBilgisi?: boolean
  /** URN-409 eki: açılan seride marka bilgisi (`var` = aynı adlı marka vardı, `ekle` = yeni marka taslak açıldı); `secili`/yok = bilgi satırı yok. */
  markaIslemi?: 'var' | 'ekle' | null
  /** Ölçüm ek verisi (yalnız ölçüm rotası): veri yolu olmayan Genel alanlarında prototip değeri. Üretimde verilmez. */
  olcumEk?: OlcumEk
  /** Özet listesinin teknik satırları (URN-423, şablon `ozetSatir`): türün kategori kodu, vitrin kartının sütun seçimi; yoksa yalnız Seri, Tür, Marka. */
  turKodu?: string | null
}

/** Merkezi katalog ürününün "Temel bilgiler" özet listesi (şablon `ozetSatir`): sıkı iki sütun, etiket sol 400, değer kalın 600. */
const ozetListesi = { margin: 0, display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', gap: 'var(--bosluk-8) var(--bosluk-16)', fontSize: 'var(--size-body-small)' } as const

const HATA_ANAHTARI: Readonly<Record<AlanHatasi, string>> = { zorunlu: 'hs.k-adr-zorunlu', gecersiz: 'pk.h-gecersiz', var: 'ys.kod-var' }

const hataMetni = (h: AlanHatasi | undefined, metin: UrunKartiMetni): string | false => (h === undefined ? false : (metin[HATA_ANAHTARI[h]] ?? ''))

/** Seri adı hatası: `var` (aynı markada aynı ad, 23505) kendi metnini taşır; kalanı ortak. */
const seriAdHatasi = (h: AlanHatasi | undefined, metin: UrunKartiMetni): string | false => (h === 'var' ? (metin['pk.h-seri-var'] ?? '') : hataMetni(h, metin))

const DURUMLAR = [
  { deger: 'yayinda', anahtar: 'pu.d-gorunur' },
  { deger: 'taslak', anahtar: 'pu.d-gizli' },
  { deger: 'arsiv', anahtar: 'pu.d-arsiv' },
] as const

/** Seri seçicisinin "+ Yeni seri" seçeneğinin değeri (şablon `deger: '+'`, urun-mantik.js:105): kayıt değeri değil, yalnız görünüm anahtarıdır. */
const YENI_SERI = '+'
const DAHA_FAZLA_ARA = '__daha-fazla'

/** Bölümler arası boşluk: şablon `--kayit-bolum-ara`. */
const bolumler = { display: 'flex', flexDirection: 'column', gap: 'var(--kayit-bolum-ara, var(--bosluk-20))', minWidth: 0 } as const

/** Genel sekmesi bölümleri (URN-404 F2): başlık ile kart arası 14, şablon `gap:var(--bosluk-14)`; yan yana ölçümde 16 her bölümde 2 px fazla çıkıyordu (h2 → ilk alan 44 ↔ 42). */
const genelKutu = { ...kutu, gap: 'var(--bosluk-14)' } as const

/** Satış ve fiyat bölümleri: başlık ile kart arası 14 (şablon `gap:var(--bosluk-14)`).Açıklamalı alanın açıklaması denetimin altına sarar (`--alan-sar-ac`). */
const satisKutusu = { ...kutu, gap: 'var(--bosluk-14)', '--alan-sar': 'nowrap', '--alan-sar-ac': 'wrap' } as CSSProperties

/**
 * Satış ve fiyat alan kapları (şablon PanelUrun.dc.html:39-44, TASARIM listesi 4. bölüm). Şablonda yedi alan tek 120 px'lik kolona çöker ve girdiler 28-40 px'e sıkışır
 * (K-1, K-2 prototip kusurları, sitede UYGULANMAZ): burada her alan kendi kabında durur, kap = etiket sütunu (96) + aralık (24) + denetim; denetim `--alan-sayi` (kısa sayı),
 * `--alan-tutar` (tutar) genişliğinde kalır (`--ayar-kontrol-max`). Açıklamalı alanın kabı `--kolon-genis` kadar geniştir: açıklama denetimin altında 480 px'te sarılır (şablonda 120 px'te 94-151 px yüksekliğe uzuyordu).
 */
const alanKabi = (denetim: string, kap: string = denetim): CSSProperties =>
  ({ flex: 'none', width: `calc(var(--bosluk-96) + var(--bosluk-24) + ${kap})`, maxWidth: '100%', minWidth: 0, '--ayar-kontrol-max': denetim }) as CSSProperties
const sayiKabi = alanKabi('var(--alan-sayi)')
/**
 * Teslim günü (URN-409): "gün" girdinin dışında solda ve AKIŞTAN ÇIKAR (absolute, etiket sütununa taşar); denetim = girdi: `--alan-sayi` − 40 − `--cizgi-ince` (1) = 79 px (prototip 1366'da 78, 375'te 79,7: ikisi de 1 px içinde).
 * 375'te yükseklik 44 / yazı 14 (prototip 79,7×44): `TESLIM_TELEFON` kuralı (yazı mobilde `--size-body` 14 ile zaten 14); masaüstünde belge alan biçimi (28 / 13) kalır.
 */
const TESLIM_TELEFON = '[data-panel-shell][data-olcu="mobil"] [data-alan="teslim_gun"]{--alan-boy:var(--hedef-dokunma)}' /* `panel.css` üretilmiştir (Y15, elle düzenlenmez): kural bileşende, `plan-sayfa-kabi.tsx` TELEFON_BASLIK kalıbıyla; tek mobil kapsamı `data-olcu="mobil"` */
const teslimKabi = alanKabi('calc(var(--alan-sayi) - var(--bosluk-40) - var(--cizgi-ince))')
const tutarKabi = alanKabi('var(--alan-tutar)')
const aciklamaliKabi = alanKabi('var(--alan-sayi)', 'var(--kolon-genis)')
/** Satış alan satırları: sarılan akış, aralık 16 × 20 (Teknik sekmesindeki alan satırıyla aynı). */
const alanSatiri = { display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-16) var(--bosluk-20)', minWidth: 0 } as const

/** Para birimi seçimi: yalnız kartta OKUNAN liste fiyatının birimi (`TL` ve `TRY` aynı birim); okunmadıysa hiçbir seçenek seçili gelmez (değer uydurulmaz). */
function paraSecimi(kart: UrunKarti | null): string {
  const birim = kart?.fiyat?.paraBirimi ?? ''
  return birim === 'TL' ? 'TRY' : birim
}

/** Lojistik ızgarası (şablon `data-urun-lojistik`): en fazla dört sütun, dar ekranda tek. */
const lojistikIzgarasi = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, var(--kolon-dar)), 1fr))', gap: 'var(--bosluk-12) var(--bosluk-16)', minWidth: 0 } as const

/**
 * Genel sekmesi Lojistik ızgarası (şablon PanelUrun.dc.html:27, TASARIM listesi 9.2): `repeat(auto-fill, minmax(max(min(100%, 180px), (100% - 3 * 16px) / 4), 1fr))`, aralık
 * `--form-aralik` ve 16, `align-items: end`. 1604'te üç sütun (adım 245), 1351'de iki; 375'te tek. (Satış sekmesindeki `lojistikIzgarasi` ayrı kalır.)
 */
const genelLojistik = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(max(min(100%, calc(var(--kolon-kutu) + var(--bosluk-20))), calc((100% - 3 * var(--bosluk-16)) / 4)), 1fr))',
  gap: 'var(--form-aralik) var(--bosluk-16)',
  alignItems: 'end',
  minWidth: 0,
} as const

/** Genel sekmesi Temel bilgiler ızgarası (şablon PanelUrun.dc.html:24): `repeat(auto-fit, minmax(min(100%, 240px), 1fr))`, aralık 16 (liste 9.2: Model adı ve Model kodu yan yana). */
const temelIzgarasi = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--kolon-dar)), 1fr))', gap: 'var(--bosluk-16)', minWidth: 0 } as const

/** Lojistik alanlarının örnek biçim ipuçları (şablon: GTİP `8414.59`, Barkod `8690000000000`; rakam biçimi dile bağlı değildir, menşei ipucu sözlükten gelir). Değer değil yer tutucudur. */
const GTIP_ORNEGI = '8414.59'
const BARKOD_ORNEGI = '8690000000000'

/** Genel sekmesi kart içi dikey akış (şablon: kart içi `gap: var(--bosluk-16)`). */
const kartAkisi = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', minWidth: 0 } as const

/** Kayıtlı üründe Seri seçiminin sonucu olarak gösterilecek tür ve marka (URN-430). `degisiyor` = kayıtlı seriden farklı bir seri (mevcut ya da yeni) seçili. */
export function seriOzetiniKur(kart: UrunKarti, deger: FormDegeri, dil: Dil, secenekler: YeniSeriSecenekleri | undefined, baglar: SeriBagOkuma | undefined): { tur: string | null; marka: string | null; degisiyor: boolean } {
  const turAdi = (id: string | null): string | null => {
    if (id === null || secenekler === undefined || secenekler.turler.durum !== 'tamam') return null
    const t = secenekler.turler.turler.find((x) => x.deger === id)
    return t === undefined ? null : dil === 'en' ? (t.adEn ?? t.ad) : t.ad
  }
  const markaAdi = (id: string | null): string | null => {
    if (id === null || secenekler === undefined || secenekler.markalar.durum !== 'tamam') return null
    return secenekler.markalar.markalar.find((x) => x.deger === id)?.ad ?? null
  }
  if (deger.yeniSeri) {
    const yeniMarkaAdi = deger.yeniMarkaAd.trim()
    return { tur: turAdi(deger.turId === '' ? null : deger.turId), marka: deger.yeniMarka ? (yeniMarkaAdi === '' ? null : yeniMarkaAdi) : markaAdi(deger.markaId === '' ? null : deger.markaId), degisiyor: true }
  }
  if (deger.aileId !== (kart.aileId ?? '')) {
    const bag = baglar !== undefined && baglar.durum === 'tamam' ? baglar.baglar[deger.aileId] : undefined
    return { tur: bag === undefined ? null : turAdi(bag.kategoriId), marka: bag === undefined ? null : markaAdi(bag.markaId), degisiyor: true }
  }
  return { tur: (dil === 'en' ? (kart.turAdEn ?? kart.turAdTr) : kart.turAdTr) ?? null, marka: kart.markaAd, degisiyor: false }
}

/** Genel sekmesi (UK-7, UK-12, VB-1..VB-14). `kart` null = yeni ürün. Sıra şablondaki gibi: Temel · Ürün tipi · Lojistik · Açıklama. */
export function GenelFormu(p: GenelFormuProps) {
  const { kart, kaynak, metin, dil, deger, onDeger, hatalar } = p
  const M = (k: string): string => metin[k] ?? ''
  const yeni = kart === null
  const yaz = (alan: string): boolean => yeni || alanYazilabilirMi(kaynak, alan)
  const dilEtiketi = (alan: string, d: 'TR' | 'EN'): string => `${M(alan)} · ${M(`ma.dil-vars-${d}`)}`
  const durumAdi = (d: string): string => M(DURUMLAR.find((x) => x.deger === d)?.anahtar ?? '')
  const maddeler = kart !== null && kart.maddeler.bicim === 'dizi' ? kart.maddeler.maddeler : []
  const maddeYazilabilir = yaz('ekstra') && (yeni || kart.maddeler.bicim !== 'taninmayan')
  const seriVar = p.seriDurumu === 'tamam' && p.seriler.length > 0
  // URN-430: Seri yalnız yeni üründe ve elle eklenen (kaynak = panel) kayıtlı üründe seçilir; katalog (UnoPIM) ürününde seri salt okunur kalır. Seri listesi okunamadıysa kayıtlı ürün salt gösterime düşer.
  const seriSecilebilir = yeni || (kaynak === 'panel' && seriVar)
  const sar = (alan: string, cocuk: ReactNode) => (
    <div data-alan={alan} data-yazilabilir="true" style={{ minWidth: 0 }}>
      {cocuk}
    </div>
  )
  const saltAlan = (alan: string, etiket: string, saltDeger: string, aciklama?: string) => (
    <div data-alan={alan} data-yazilabilir={alanYazilabilirMi(kaynak, alan) ? 'true' : 'false'} style={{ minWidth: 0 }}>
      <TextField etiket={etiket} zorunlu disabled deger={saltDeger} aciklama={aciklama} />
    </div>
  )
  const merkezi = kart !== null && kaynak === 'unopim'
  // "+ Yeni seri" (şablon `yeniSeri`, X1) URN-409'dan beri FORM DEĞERİDİR (`deger.yeniSeri`, `seriAd`, `turId`, `markaId`): Kaydet önce seriyi açar. "+ Yeni marka" (X2) de form değeridir
  // (`yeniMarka`, `yeniMarkaAd`); tür ve marka listesi verilmeyen önizlemede (`p.yeniSeri` yok) yalnız görünüm durumudur (kapalı).
  const yeniSeriAcik = deger.yeniSeri
  const [yeniMarkaGorunum, setYeniMarkaGorunum] = useState(false)
  const baglantili = p.yeniSeri !== undefined
  const yeniMarka = baglantili ? deger.yeniMarka : yeniMarkaGorunum
  const setYeniMarka = (acik: boolean): void => (baglantili ? onDeger({ yeniMarka: acik }) : setYeniMarkaGorunum(acik))
  // Şablon `ozetSatir` (urun-mantik.js:75): Seri, Tür, Marka + türün liste sütunlarının dolu ilk üçü (Debi, Isıtma gücü, Uyumlu seriler); değeri olmayan satır çizilmez.
  const ozetTeknik = kart !== null ? ozetDegerleri(kart.teknik, p.turKodu ?? null, dil, M, (satir) => saltDeger(satir.anahtar, satir.deger, null, dil, M('pk.s-var'))) : []
  // URN-430: seçilen (ya da açılmak üzere olan) serinin türü ve markası, kayıttan ÖNCE. Seri değişmediyse kartın kendi türü ve markası; değiştiyse yeni serinin bağı (adları listelerden); çözülemeyen "–".
  const seriOzeti = !yeni && kart !== null && seriSecilebilir ? seriOzetiniKur(kart, deger, dil, p.yeniSeri, p.seriBaglari) : null
  // Seri değişir bloğunun sol girintisi (Tasarım ölçümü): alan altı yardım notu girintisini TextField kendi ölçer (denetimin sol kenarı − alan kökü); `--alan-aciklama-girinti` jetonu ürün kartı
  // kapsamında tanımlı değil. Blok aynı yoldan ölçer: Seri girdisinin sol kenarı − blok kabının sol kenarı (etiket yanda ya da üstte olsa da aynı kural; üstteyse 0).
  const blokRef = useRef<HTMLDivElement>(null)
  const [blokGirinti, setBlokGirinti] = useState(0)
  const blokAcik = seriOzeti !== null && seriOzeti.degisiyor
  useLayoutEffect(() => {
    const blok = blokRef.current
    const kap = blok?.parentElement
    const girdi = kap?.querySelector('[data-alan="aile_id"] input')
    if (!blok || !kap || !girdi) return
    const olc = (): void => setBlokGirinti(Math.max(0, Math.round(girdi.getBoundingClientRect().left - kap.getBoundingClientRect().left)))
    olc()
    if (typeof ResizeObserver === 'undefined') return
    const gozlem = new ResizeObserver(olc)
    gozlem.observe(kap)
    return () => gozlem.disconnect()
  }, [blokAcik])
  return (
    <div style={bolumler}>
      {yeni && !seriVar && !deger.yeniSeri ? (
        <p role="alert" data-not="seri-yok">
          {M('pk.seri-yok')}
        </p>
      ) : null}
      {merkezi ? (
        <section style={genelKutu} aria-label={M('pk.temel')} data-bolum="temel-merkezi">
          <SectionHeading baslik={M('pk.temel')} />
          {/* F12: şablon (PanelUrun.dc.html:20-21) not ve listeyi Card içinde `gap: 16` ile dizer (başlık ↔ not 14, not ↔ liste 16) ve notun satır yüksekliği 1,5'tir. */}
          <p data-not="merkezi" style={{ margin: '0 0 var(--bosluk-2)', fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>
            {M('pk.merkezi-salt')}
          </p>
          <dl data-ozet-liste="" style={ozetListesi}>
            {[
              { anahtar: 'aile_id', ad: M('pu.ek-seri'), deger: kart.seriAd ?? TIRE },
              { anahtar: 'tur', ad: M('pu.tur'), deger: (dil === 'en' ? (kart.turAdEn ?? kart.turAdTr) : kart.turAdTr) ?? TIRE },
              { anahtar: 'marka', ad: M('pu.marka'), deger: kart.markaAd ?? TIRE },
              ...ozetTeknik.map((o) => ({ anahtar: o.kod, ad: o.ad, deger: o.deger })),
            ].map((s) => (
              <div key={s.anahtar} data-alan={s.anahtar} data-yazilabilir="false" style={{ display: 'contents' }}>
                <dt style={{ color: 'hsl(var(--text-body))', fontWeight: 400 }}>{s.ad}</dt>
                <dd style={{ margin: 0, minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600 }}>{s.deger}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : (
      <section style={genelKutu} aria-label={M('pk.temel')}>
        <SectionHeading baslik={M('pk.temel')} />
        <Card>
          <div style={kartAkisi}>
            {/* Şablon sırası (PanelUrun.dc.html:19-25): Seri (tam satır) · Model adı + Model kodu (iki sütun, G-3..G-8 / GY-3..GY-8). Veri yolu olan EN ad ve Durum şablonda yoktur:
                şablon ızgarasının ALTINDA ek satır olur, şablondaki hiçbir alanın yerini kaydırmaz. Kayıtlı üründe Seri ve Model kodu girdi görünümündedir ama KAPALIDIR (seri ve kod
                güncellemede değişmez, VB-2): "Henüz açık değil" yazmaz, çünkü alan açılacak bir özellik değil. */}
            {seriSecilebilir
              ? sar(
                  'aile_id',
                  <SelectField
                    baslik={M('pu.ek-seri')}
                    etiket={M('pu.ek-seri')}
                    zorunlu
                    aranir
                    // Şablon (urun-mantik.js:105): "+ Yeni seri" seçicinin İLK seçeneğidir (`deger: '+'`). '+' kayıt değeri değildir: seçilince blok açılır, seri kimliği boşalır (kayıt yolu yok).
                    // DS özel listbox (TSR-307): boş sorguda ilk "+ Yeni seri", son "Daha fazla ara…"; yazınca ilk gizlenir. İki ek satır seri kimliği DEĞİLDİR (onSec'te elenir).
                    // "+ Yeni seri" seçiliyken kutu "+ Yeni seri" yazar (şablon, URN-430): DS seçili adı yalnız `secenekler`den bulur, `ilkSecenek`ten değil; bu yüzden seçiliyken satır
                    // gerçek seçenek olarak başa konur (aynı sıra, aynı ad) ve `ilkSecenek` verilmez (liste iki kez göstermez). Seçili değilken `ilkSecenek` olarak kalır.
                    ilkSecenek={yeniSeriAcik ? undefined : { deger: YENI_SERI, etiket: M('pu.ek-yeni-seri') }}
                    sonSecenek={{ deger: DAHA_FAZLA_ARA, etiket: M('sf.daha-fazla') }}
                    secenekler={[...(yeniSeriAcik ? [{ deger: YENI_SERI, ad: M('pu.ek-yeni-seri') }] : []), ...p.seriler.map((s) => ({ deger: s.deger, ad: s.ad }))]}
                    secili={yeniSeriAcik ? YENI_SERI : deger.aileId === '' ? null : deger.aileId}
                    onSec={(v) => {
                      // Daha geniş arama yolu yok (şablonda da yalnız bağlantıdır): seri kimliğine yazılmaz.
                      if (v === DAHA_FAZLA_ARA) return
                      if (v === YENI_SERI) {
                        onDeger({ yeniSeri: true, aileId: '' })
                        return
                      }
                      onDeger({ yeniSeri: false, aileId: v, yeniMarka: false })
                      setYeniMarkaGorunum(false)
                    }}
                    yerTutucu={M('pu.ek-seri-sec')}
                    hata={hataMetni(hatalar.aile_id, metin)}
                  />,
                )
              : saltAlan('aile_id', M('pu.ek-seri'), kart?.seriAd ?? '')}
            {/* Şablonda blok Seri alanının hemen altında açılır (X1-6). */}
            {seriSecilebilir && p.seriVarBilgisi === true ? (
              <p role="status" data-not="seri-var" style={{ margin: 0 }}>
                {M(yeni ? 'pk.seri-var' : 'pk.seri-var-kayitli')}
              </p>
            ) : null}
            {seriSecilebilir && p.markaIslemi !== undefined && p.markaIslemi !== null ? (
              <p role="status" data-not={p.markaIslemi === 'var' ? 'marka-var' : 'marka-ekle'} style={{ margin: 0 }}>
                {M(p.markaIslemi === 'var' ? 'pk.marka-var' : 'pk.marka-ekle')}
              </p>
            ) : null}
            {seriSecilebilir && yeniSeriAcik ? (
              <YeniSeriBlogu
                metin={metin}
                yeniMarka={yeniMarka}
                onYeniMarka={setYeniMarka}
                bag={p.yeniSeri === undefined ? undefined : {
                  dil,
                  ad: deger.seriAd,
                  tur: deger.turId,
                  marka: deger.markaId,
                  yeniMarkaAd: deger.yeniMarkaAd,
                  aciklama: deger.seriAciklama,
                  onAd: (v) => onDeger({ seriAd: v }),
                  onTur: (v) => onDeger({ turId: v }),
                  onMarka: (v) => onDeger({ markaId: v }),
                  onYeniMarkaAd: (v) => onDeger({ yeniMarkaAd: v }),
                  onAciklama: (v) => onDeger({ seriAciklama: v }),
                  secenekler: p.yeniSeri,
                  hata: {
                    ad: seriAdHatasi(hatalar.seri_ad, metin),
                    tur: hataMetni(hatalar.tur, metin),
                    marka: hataMetni(hatalar.marka, metin),
                    markaAd: hataMetni(hatalar.marka_ad, metin),
                    aciklama: hataMetni(hatalar.seri_aciklama, metin),
                  },
                  markaZorunlu: p.yeniSeri?.markaZorunlu ?? MARKA_ZORUNLU,
                  kilit: p.kilit,
                }}
              />
            ) : null}
            {/* OPS-993 (Recep onayı): seri DEĞİŞİNCE görünen ekleme (prototipte yok). Değişmemişken blok çizilmez, ekran prototiple aynıdır. Yazı alan altı not/yardım kalıbında (caption + text-body), Tasarım ölçüm notu. Tasarım ölçümü: satır yüksekliği 1,45 ve sol girinti yardım notuyla aynı (--alan-aciklama-girinti). */}
            {seriOzeti !== null && blokAcik ? (
              <div ref={blokRef} data-seri-ozet="" style={{ ...kartAkisi, paddingLeft: blokGirinti, boxSizing: 'border-box', lineHeight: 1.45 }}>
                <p role="status" data-not="seri-degisir" style={{ margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>
                  {M('pk.seri-degisir')}
                </p>
                <dl style={{ ...ozetListesi, fontSize: 'var(--size-caption)' }}>
                  {[
                    { anahtar: 'tur', ad: M('pu.tur'), deger: seriOzeti.tur ?? TIRE },
                    { anahtar: 'marka', ad: M('pu.marka'), deger: seriOzeti.marka ?? TIRE },
                  ].map((s) => (
                    <div key={s.anahtar} data-alan={s.anahtar} data-yazilabilir="false" style={{ display: 'contents' }}>
                      <dt style={{ color: 'hsl(var(--text-body))', fontWeight: 400 }}>{s.ad}</dt>
                      <dd style={{ margin: 0, minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600 }}>{s.deger}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            <div style={temelIzgarasi}>
              {yaz('ad_tr') ? (
                sar('ad_tr', <TextField etiket={M('pu.ek-ad')} zorunlu deger={deger.adTr} onDeger={(v) => onDeger({ adTr: v })} hata={hataMetni(hatalar.ad_tr, metin)} />)
              ) : (
                <dl style={dl}>
                  <Satir ad={M('pu.ek-ad')} alan="ad_tr" kaynak={kaynak}>
                    {kart?.adTr ?? TIRE}
                  </Satir>
                </dl>
              )}
              {yeni
                ? sar('sku', <TextField etiket={M('pu.ek-kod')} zorunlu deger={deger.kod} onDeger={(v) => onDeger({ kod: v })} aciklama={M('pu.ek-kod-ac')} hata={hataMetni(hatalar.sku, metin)} />)
                : saltAlan('model_kodu', M('pu.ek-kod'), kart.modelKodu ?? kart.sku, M('pu.ek-kod-ac'))}
            </div>
            {/* F10: yeni üründe şablonda EN ad ve Durum yoktur (16 görünür alan); yalnız kayıtlı üründe ek satır (EN ad isteğe bağlıdır, yeni ürün "taslak" açılır). */}
            {yeni ? null : (
            <div data-ek-satir="" style={temelIzgarasi}>
              {yaz('ad_en') ? (
                sar('ad_en', <TextField etiket={dilEtiketi('pu.ek-ad', 'EN')} deger={deger.adEn} onDeger={(v) => onDeger({ adEn: v })} hata={hataMetni(hatalar.ad_en, metin)} />)
              ) : (
                <dl style={dl}>
                  <Satir ad={dilEtiketi('pu.ek-ad', 'EN')} alan="ad_en" kaynak={kaynak}>
                    {kart?.adEn ?? TIRE}
                  </Satir>
                </dl>
              )}
              {sar(
                'durum',
                <SelectField
                  baslik={M('pu.durum')}
                  etiket={M('pu.durum')}
                  secenekler={DURUMLAR.map((d) => ({ deger: d.deger, ad: durumAdi(d.deger) }))}
                  secili={deger.durum}
                  onSec={(v) => {
                    const bulunan = DURUMLAR.find((d) => d.deger === v)
                    if (bulunan !== undefined) onDeger({ durum: bulunan.deger })
                  }}
                  hata={hataMetni(hatalar.durum, metin)}
                />,
              )}
            </div>
            )}
            {/* UK-7 (VB-5, UM-3, EV-1, EV-13): "+ Yeni seri" Seri seçicisinin, "+ Yeni marka" blok içindeki Marka seçicisinin seçeneğidir (şablon, X1, X2); ayrı düğme satırı yoktur (Tasarım #3929). */}
          </div>
        </Card>
      </section>
      )}
      {/* UK-8 (VB-19, EV-7): ürün tipi ve faturalama politikası; UK-9: lojistik. İkisinin de kolonu yok: bölüm yerinde, alanlar kapalı girdi ve "Henüz açık değil". */}
      <section style={genelKutu} aria-label={M('pk.tip')} data-bolum="tip">
        <SectionHeading baslik={M('pk.tip')} alt={M('pk.tip-alt')} />
        <Card>
          {/* Şablon (PanelUrun.dc.html:26, G-12..G-17): TEK satırda sarılan akış, hizası alta (`align-items: flex-end`): Ürün tipi, Faturalama (her biri 320 px = 120 etiket + 200 kutu), not
              (`flex: 1 1 220px`, alt boşluk 12). 1604'te not iki kutunun altına sarılır (x=539), 1366'da Faturalama ikinci satıra düşer ve not yanında durur. */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8) var(--bosluk-20)', alignItems: 'flex-end' }}>
            <div style={{ flex: '0 1 var(--ayar-kontrol)', minWidth: 0, maxWidth: '100%' }}>
              {/* Yeni ürün (şablon ölçümü): Ürün tipi "Mamul", Faturalama "Teslim edilen miktar" ÖNDEN seçili gelir. Bu iki değer yazma yolu olmadığından kaydedilen değere girmez; kayıtlı üründe değer uydurulmaz (okuma yok). */}
              <KapaliAlan secici ad={M('pk.tip')} metin={metin} ek={p.olcumEk?.alanlar.tip} deger={yeni ? M('pk.tip-mamul') : ''} />
            </div>
            <div style={{ flex: '0 1 var(--ayar-kontrol)', minWidth: 0, maxWidth: '100%' }}>
              <KapaliAlan secici ad={M('pk.fat-pol')} metin={metin} ek={p.olcumEk?.alanlar['fat-pol']} yardim={M('yd.fat-pol')} deger={yeni ? M('pk.fat-pol-teslim') : ''} />
            </div>
            <p style={{ margin: 0, flex: '1 1 calc(var(--kolon-kutu) + var(--bosluk-48) + var(--bosluk-12))', paddingBottom: 'var(--bosluk-12)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('pk.tip-not')}</p>
          </div>
        </Card>
      </section>
      <section style={genelKutu} aria-label={M('pk.lojistik')} data-bolum="lojistik" data-urun-lojistik="">
        <SectionHeading baslik={M('pk.lojistik')} alt={M('pk.lojistik-alt')} />
        <Card>
          <div style={genelLojistik}>
            {[
              { ad: M('pk.lj-birim'), secici: true, ek: p.olcumEk?.alanlar['lj-birim'], deger: yeni ? M('pk.b-adet') : '' },
              { ad: M('pk.lj-gtip'), ek: p.olcumEk?.alanlar['lj-gtip'], yardim: M('yd.gtip'), yerTutucu: GTIP_ORNEGI },
              { ad: M('pk.lj-mensei'), ek: p.olcumEk?.alanlar['lj-mensei'], yardim: M('yd.mensei'), yerTutucu: M('pk.lj-mensei-ipucu') },
              { ad: M('pk.lj-agirlik'), birim: M('pk.b-kg'), ek: p.olcumEk?.alanlar['lj-agirlik'] },
              { ad: M('pk.lj-en'), birim: M('ds.birim-cap'), ek: p.olcumEk?.alanlar['lj-en'] },
              { ad: M('pk.lj-boy'), birim: M('ds.birim-cap'), ek: p.olcumEk?.alanlar['lj-boy'] },
              { ad: M('pk.lj-yukseklik'), birim: M('ds.birim-cap'), ek: p.olcumEk?.alanlar['lj-yukseklik'] },
              { ad: M('pk.lj-koli'), birim: M('pk.b-adet'), ek: p.olcumEk?.alanlar['lj-koli'] },
              { ad: M('lc.barkod'), ek: p.olcumEk?.alanlar.barkod, yardim: M('yd.barkod'), yerTutucu: BARKOD_ORNEGI },
            ].map((a) => (
              <KapaliAlan key={a.ad} secici={a.secici} ad={a.ad} metin={metin} birim={a.birim} ek={a.ek} yardim={a.yardim} deger={a.deger} yerTutucu={a.yerTutucu} />
            ))}
          </div>
        </Card>
      </section>
      {/* OPS 28 Aralık (şablon: Açıklama `duzenlenir` bloğunun içindedir): salt okunur merkezi katalog ürününde çizilmez; yeni ve düzenlenebilir üründe çizilir. */}
      {merkezi ? null : (
      <section style={genelKutu} aria-label={M('pk.aciklama')}>
        <SectionHeading baslik={M('pk.aciklama')} />
        <Card>
          {/* Şablon (PanelUrun.dc.html:34-35, G-48..G-53): Kısa tanıtım, Öne çıkanlar (kart içi aralık 16; ikisi de `satir` almaz). Veri yolu olan EN kısa tanıtım şablonda yoktur: en sonda ek satır. */}
          <div style={kartAkisi}>
            {yaz('kisa_aciklama_tr') ? (
              sar('kisa_aciklama_tr', <TextField etiket={M('pk.kisa')} cokSatir etiketYanda deger={deger.kisaTr} onDeger={(v) => onDeger({ kisaTr: v })} hata={hataMetni(hatalar.kisa_aciklama_tr, metin)} />)
            ) : (
              <dl style={dl}>
                <Satir ad={M('pk.kisa')} alan="kisa_aciklama_tr" kaynak={kaynak}>
                  {kart?.kisaAciklamaTr ?? TIRE}
                </Satir>
              </dl>
            )}
            {maddeYazilabilir ? (
              sar('ekstra', <TextField etiket={M('pk.madde')} cokSatir deger={deger.maddeler} onDeger={(v) => onDeger({ maddeler: v })} aciklama={M('pk.madde-not')} hata={hataMetni(hatalar.ekstra, metin)} />)
            ) : (
              <dl style={dl}>
                <Satir ad={M('pk.madde')} alan="ekstra" kaynak={kaynak}>
                  {maddeler.length === 0 ? (
                    TIRE
                  ) : (
                    <ul style={{ margin: 0, paddingInlineStart: 'var(--bosluk-16)', fontWeight: 400 }}>
                      {maddeler.map((m, i) => (
                        <li key={`${i}-${m}`}>{m}</li>
                      ))}
                    </ul>
                  )}
                </Satir>
              </dl>
            )}
            {/* Yeni üründe şablonda EN kısa tanıtım yoktur (16 giriş; Model adı · İngilizce ve Durum ile aynı karar): yalnız kayıtlı üründe veri yolu olarak kalır. */}
            {yeni ? null : yaz('kisa_aciklama_en') ? (
              sar('kisa_aciklama_en', <TextField etiket={dilEtiketi('pk.kisa', 'EN')} cokSatir deger={deger.kisaEn} onDeger={(v) => onDeger({ kisaEn: v })} hata={hataMetni(hatalar.kisa_aciklama_en, metin)} />)
            ) : (
              <dl style={dl}>
                <Satir ad={dilEtiketi('pk.kisa', 'EN')} alan="kisa_aciklama_en" kaynak={kaynak}>
                  {kart?.kisaAciklamaEn ?? TIRE}
                </Satir>
              </dl>
            )}
          </div>
        </Card>
      </section>
      )}
    </div>
  )
}

/**
 * Satış ve fiyat sekmesi (UK-13, VB-12..VB-19; URN-404): Teklif modu ve KDV oranı BURADA; ikisi de yazılabilir (UnoPIM ürününde de, HL-6). Liste fiyatı okunur ve kapalı kutuda gösterilir
 * (yazma Fiyatlar ekranının işidir, EV-6); para birimi seçicisinde kartta okunan birim seçili durur (KDV: liste fiyatı KDV hariçtir). Satış alanları (stok durumu, teslim, en az sipariş, birim, garanti,
 * seri takibi, bakım, çarpanlar, kademe) ve satış kuralları için kolon/yazma yolu yok (EV-5, EV-7): şablondaki girdi görünümünde KAPALI çizilir ve "Henüz açık değil" der, değer seçili gelmez.
 * Prototip kusurları K-1 (yedi alanın 120 px kolona çökmesi), K-2 (28-40 px girdiler) ve K-5 (fiyat notunda "Fiyat Fiyatlar") taşınmadı.
 */
export function SatisFormu(p: FormSekmesiProps) {
  const { kart, metin, dil, deger, onDeger, hatalar, kilit } = p
  const M = (k: string): string => metin[k] ?? ''
  const merkezi = kart !== null && kart.kaynak === 'unopim'
  const sar = (alan: string, cocuk: ReactNode) => (
    <div data-alan={alan} data-yazilabilir="true" style={{ minWidth: 0 }}>
      {cocuk}
    </div>
  )
  return (
    <div style={bolumler}>
      {/* Şablon sırası (`PanelUrun.dc.html` Satış ve fiyat): Stok seçici + Teslim + En az sipariş + birim/çarpan sütunu + Garanti; Fiyat + Para birimi + Girilen fiyat; Satış kuralları.
          Yazma yolu olan tek şey bu sayfada KDV oranı, Teklif modu (ve merkezi üründe Durum): şablonda karşılığı olmadığından en sonda, aynen kaydeder. Kalanı kapalı, değer seçili gelmez. */}
      <section style={satisKutusu} aria-label={M('pk.satis')} data-bolum="satis">
        <SectionHeading baslik={M('pk.satis')} />
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-20)', minWidth: 0 }}>
            <style>{TESLIM_TELEFON}</style>
            {/* Şablon sırası (S-2..S-35): Stok seçici · Teslim · En az sipariş; Birim · Stok birimi çarpanı · Alış birimi · Alış birimi çarpanı · Kademeli iskonto · Bakım periyodu;
                Seri takipli; Garanti. "Stok adedi" (S-7, S-8) yalnız stok "Adet" seçiliyken çizilir (şablon `stokAdet`); stok durumu okunmadığından hiçbir seçenek seçili gelmez, alan çizilmez.
                Her alan kendi kabındadır (K-1, K-2 taşınmadı, bkz. `alanKabi`). */}
            <div data-alan-grup="stok" style={{ ...alanSatiri, alignItems: 'flex-end' }}>
              <KapaliKume metin={metin}>
                <Segmented tur="kip" baslik={M('pk.stok')} secenekler={['var', 'yok', 'adet'].map((x) => ({ id: x, ad: M(`pk.s-${x}`) }))} />
              </KapaliKume>
              {/* URN-409: Teslim günü yazılır (`teslim_gun`, 0-365 tam sayı). Prototipte "gün" birimi girdinin SOLUNDA: DS `TextField.birimYeri="sol"`. */}
              <div id="pk-teslim" data-alan="teslim_gun" data-yazilabilir="true" style={teslimKabi}>
                <TextField etiket={M('pk.teslim')} sayisal birim={M('pk.gun')} birimYeri="sol" deger={deger.teslim} onDeger={(v) => onDeger({ teslim: v })} disabled={kilit} hata={hataMetni(hatalar.teslim_gun, metin)} />
              </div>
              <div style={sayiKabi}>
                <KapaliAlan ad={M('pk.min')} metin={metin} sayisal />
              </div>
            </div>
            <div data-alan-grup="birim" style={{ ...alanSatiri, alignItems: 'flex-start' }}>
              <div style={sayiKabi}>
                <KapaliKume metin={metin}>
                  <SelectField baslik={M('pk.birim')} etiket={M('pk.birim')} secenekler={[{ deger: 'adet', ad: M('pk.b2-adet') }]} />
                </KapaliKume>
              </div>
              <div style={aciklamaliKabi}>
                <KapaliAlan ad={M('pk.carpan')} metin={metin} sayisal aciklama={M('pk.carpan-ac')} />
              </div>
              <div style={sayiKabi}>
                <KapaliKume metin={metin}>
                  <SelectField baslik={M('pk.alis-birim')} etiket={M('pk.alis-birim')} secenekler={[{ deger: '', ad: M('pk.alis-birim-yok') }]} />
                </KapaliKume>
              </div>
              <div style={aciklamaliKabi}>
                <KapaliAlan ad={M('pk.alis-carpan')} metin={metin} sayisal aciklama={M('pk.alis-carpan-ac')} />
              </div>
              <div style={aciklamaliKabi}>
                <KapaliAlan ad={M('pk.kademe')} metin={metin} aciklama={M('pk.kademe-ac')} />
              </div>
              <div style={aciklamaliKabi}>
                <KapaliAlan ad={M('pk.bakim')} metin={metin} sayisal birim={M('pk.ay')} aciklama={M('pk.bakim-ac')} />
              </div>
            </div>
            <div data-alan-grup="takip" style={{ ...alanSatiri, alignItems: 'flex-end' }}>
              <KapaliKume metin={metin}>
                <CheckboxField secili={false}>{M('pk.seri-takip')}</CheckboxField>
              </KapaliKume>
              <div style={sayiKabi}>
                <KapaliAlan ad={M('pk.garanti')} metin={metin} sayisal birim={M('pk.yil')} />
              </div>
            </div>
            {/* Fiyat (S-36..S-47): tutar okunan liste fiyatıdır (KDV hariç, kapalı kutuda); para birimi kartta OKUNAN birimdir, seçici kapalı. Yazma Fiyatlar ekranının işidir (EV-6). */}
            <div data-alan="fiyat" style={{ ...alanSatiri, alignItems: 'flex-end' }}>
              <div style={tutarKabi}>
                <KapaliAlan ad={M('pf.fiyat')} metin={metin} sayisal deger={(kart === null ? null : fiyatYaz(kart.fiyat, dil)) ?? ''} />
              </div>
              <KapaliKume metin={metin}>
                <CurrencyPicker baslik={M('pf.para')} secili={paraSecimi(kart)} metin={metin} />
              </KapaliKume>
              <KapaliKume metin={metin}>
                <Segmented tur="kip" baslik={M('pf.fiyat-kdv')} secili={kart !== null && kart.fiyat !== null ? 'haric' : undefined} secenekler={[{ id: 'haric', ad: M('pf.kdv-haric') }, { id: 'dahil', ad: M('pf.kdv-dahil') }]} />
              </KapaliKume>
            </div>
            <p style={{ margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M(merkezi ? 'pk.fiyat-not-merkezi' : 'pk.fiyat-not-fiyatlar')}</p>
          </div>
        </Card>
      </section>
      <section style={satisKutusu} aria-label={M('pk.kural')} data-bolum="kural">
        <SectionHeading baslik={M('pk.kural')} alt={M('pk.kural-alt')} />
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', minWidth: 0 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(max(min(100%, var(--alan-bicim)), calc((100% - 2 * var(--bosluk-16)) / 3)), 1fr))', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'end', minWidth: 0 }}>
              <KapaliAlan ad={M('pk.k-min')} metin={metin} sayisal birim={M('pk.b-adet')} />
              <KapaliAlan ad={M('pk.k-kat')} metin={metin} sayisal birim={M('pk.b-adet')} />
              <KapaliAlan ad={M('pk.k-isk')} metin={metin} sayisal birim="%" yardim={M('yd.isk-ust')} />
            </div>
            <KapaliKume metin={metin}>
              <CheckboxField secili={false}>{M('pk.k-kapali')}</CheckboxField>
            </KapaliKume>
          </div>
        </Card>
      </section>
      <section style={kutu} data-bolum="firma">
        <Card>
          <div style={lojistikIzgarasi}>
            {/* Merkezi katalog ürününde Durum bu sekmededir (şablon: Genel yalnız katalogdan gelen bilgiyi gösterir; durum, teklif modu ve KDV firmaya aittir). */}
            {merkezi
              ? sar(
                  'durum',
                  <SelectField
                    baslik={M('pu.durum')}
                    etiket={M('pu.durum')}
                    secenekler={DURUMLAR.map((d) => ({ deger: d.deger, ad: M(d.anahtar) }))}
                    secili={deger.durum}
                    onSec={(v) => {
                      const bulunan = DURUMLAR.find((d) => d.deger === v)
                      if (bulunan !== undefined) onDeger({ durum: bulunan.deger })
                    }}
                    hata={hataMetni(hatalar.durum, metin)}
                  />,
                )
              : null}
            {sar(
              'teklif_modu',
              <CheckboxField tur="anahtar" secili={deger.teklifModu} onDegis={(s) => onDeger({ teklifModu: s })} disabled={kilit}>
                {M('t.yalniz-teklif')}
              </CheckboxField>,
            )}
            {sar(
              'kdv_orani',
              <TextField etiket={M('pf.kdv-oran')} sayisal deger={deger.kdv} onDeger={(v) => onDeger({ kdv: v })} birim="%" hata={hataMetni(hatalar.kdv_orani, metin)} />,
            )}
          </div>
          {merkezi ? <p style={{ margin: 'var(--bosluk-12) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('pk.unopim-firma')}</p> : null}
        </Card>
      </section>
    </div>
  )
}

/**
 * Merkezi katalog satırının görünen değeri (şablon urun-mantik.js:154): güç (`_w` sonekli anahtar, sözlükte birim yok) 1000 ve üstündeyse bir ondalığa yuvarlanıp kW (6000 → "6 kW", 1500 → "1,5 kW"),
 * altındaysa W; doğru → "Var"; kalanı değer ve birim. Sitenin sözlüğünde `bicim` alanı yok: güç `_w` sonekinden anlaşılır. Yalnız bu kartın biçimidir (ortak yardımcı değişmedi).
 */
function saltDeger(anahtar: string, d: TeknikDeger, sozlukBirimi: string | null, dil: Dil, evet: string): string {
  if (d.tur === 'sayi' && d.birim === null && (sozlukBirimi ?? '') === '' && /_w$/.test(anahtar)) {
    const yer = dil === 'en' ? 'en-GB' : 'tr-TR'
    return d.sayi >= 1000 ? `${new Intl.NumberFormat(yer, { useGrouping: false, maximumFractionDigits: 1 }).format(Math.round(d.sayi / 100) / 10)} kW` : `${degerYaz(d, dil, evet)} W`
  }
  return degerYaz(d, dil, evet, sozlukBirimi)
}

/** Değerin kendi birimi yoksa özellik sözlüğünün birimi eklenir (canlı değer çıplak sayıdır, birim sözlüktedir: "380 V", "4000 m³/h"; URN-423). */
function degerYaz(d: TeknikDeger, dil: Dil, evet: string, sozlukBirimi: string | null = null): string {
  if (d.tur === 'evet') return evet
  if (d.tur === 'metin') return d.metin
  const sayi = new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 6, useGrouping: false }) /* şablon: binlik ayraç yok (4000 m³/h); yalnız bu kartın biçimi, ortak yardımcı değişmedi */.format(d.sayi)
  const birim = d.birim ?? ((sozlukBirimi ?? '') !== '' ? sozlukBirimi : null)
  return birim === null ? sayi : `${sayi} ${birim}`
}

/** Seçim alanının listesi (prototip): başta "–" (boş), sonra tanımlı seçenekler; kayıtlı değer seçeneklerde yoksa o da listede görünür ve seçili gelir. */
export function secimSecenekleri(secenek: readonly string[] | null, simdiki: string): { deger: string; ad: string }[] {
  const liste = secenek ?? []
  return [{ deger: '', ad: '–' }, ...liste.map((x) => ({ deger: x, ad: x })), ...(simdiki !== '' && !liste.includes(simdiki) ? [{ deger: simdiki, ad: simdiki }] : [])]
}

/** Teknik sekmesinde çizilecek grup ve satır (URN-425): `tip` `null` = türün listesinden değil, eski sözlük gruplamasından gelen DOLU anahtar. */
interface CizGrubu {
  kod: string
  ad: string | null
  satirlar: readonly { id: string; anahtar: string | null; ad: string; listede: boolean; tip: TurAlanTipi | null; birim: string | null; secenek: readonly string[] | null; ornek: string | null }[]
}

export interface TeknikFormuProps extends FormSekmesiProps {
  /** Özellik sözlüğü (URN-404, UK-10): alan adı ve grup; `null` = okunamadı ya da yetkisiz (hiçbir değer adsız çizilmez, yalnız not yazılır). */
  sozluk: KartSozlugu | null
  /**
   * Ürünün türünün liste sütunları (`kart_kolonlari`, sıralı; URN-423, OPS kuralı): dolu alanlar önce bu sırayla, kalanlar sözlük sırasıyla gelir ve sütundaki alan
   * "listede görünür" bayrağı taşır. `null`/yok (tür çözülemedi ya da okunamadı): sözlük sırası, bayrak yok. Sütunda olup değeri olmayan alan için satır çizilmez.
   */
  listeKolonlari?: readonly string[] | null
  /** Ürünün türü (kart okumasında çözülen tür kodu); yok = tür seçili değil (şablon `turYok`: "Önce seri ya da tür seçin"; URN-425). */
  turKodu?: string | null
}

/**
 * Teknik sekmesi (UK-10, VB-9): mevcut anahtarların değerleri, özellik sözlüğündeki ADIYLA (grup başlığı + alanlar; düzenlenebilir üründe giriş kutusu, aksi hâlde ad/değer satırı).
 * Sıra (URN-423, OPS): türün liste sütunlarındaki dolu alanlar o sütun sırasıyla, kalanlar sözlük sırasıyla. Sözlükte adı OLMAYAN anahtar (ham `cap`, `ip_sinifi` gibi) ekrana ÇIKMAZ ve not yazılır;
 * değeri formda aynen korunur, kaydetme onu silmez ya da değiştirmez. Sözlük okunamadıysa hiçbir değer çizilmez.
 * Sözlükte olmayan teknik alan eklenemez (tür → alan listesi anlık görüntüdür, alan tipi sözlükte yoktur): "+ Özellik ekle" yerinde pasiftir. UnoPIM ürününde salt gösterim.
 */
export function TeknikFormu(p: TeknikFormuProps) {
  const { kart, kaynak, metin, dil, deger, onDeger, hatalar, kilit, sozluk, listeKolonlari = null, turKodu = null } = p
  const M = (k: string): string => metin[k] ?? ''
  const satirlar = kart?.teknik ?? []
  const satirHaritasi = new Map(satirlar.map((s) => [s.anahtar, s]))
  const tumGruplar = teknikGruplari(satirlar.map((s) => s.anahtar), sozluk, dil, listeKolonlari)
  const gruplar = tumGruplar.filter((g) => g.kod !== null)
  // Adı sözlükte olmayan anahtar (ham `cap`, `ip_sinifi` gibi) ekrana ÇIKMAZ ve not yazılır; sözlük okunamadıysa da hiçbir değer çizilmez.
  const gizli = satirlar.length > 0 && (sozluk === null || tumGruplar.some((g) => g.kod === null))
  // Tasarım prototip ölçümü (28 Aralık): "listede görünür" soneki etikette YOK; yalnız bölüm alt yazısında (pk.teknik-alt) geçer.
  const alanlar = new Map(teknikAlanlari(kart).map((a) => [a.anahtar, a]))
  const duzenle = kart !== null && alanYazilabilirMi(kaynak, 'teknik')
  // Firmanın kendi ürünü (URN-425, OPS 29 Aralık; prototip `KT.turAlanlari`): türün prototip listesindeki alanların TAMAMI prototipteki grup ve sırayla, boş olanlar boş girdi, listede
  // görünenin etiketinde "· listede görünür". Türe girmeyen dolu anahtarlar (site eki, tür dışı) eski sözlük gruplamasıyla sonda kalır; tür çözülemezse yalnız eski gruplama.
  const turG = kart !== null && kart.kaynak !== 'unopim' ? turGruplari(turKodu, new Set(satirlar.map((s) => s.anahtar)), sozluk, dil, listeKolonlari) : null
  const turDisi = turG === null ? null : new Set(turDisiAnahtarlar(turG, satirlar.map((s) => s.anahtar)))
  const cizilecek: CizGrubu[] = [
    ...(turG ?? []).map((g): CizGrubu => ({ kod: g.kod, ad: g.ad, satirlar: g.satirlar.map((s) => ({ id: s.id, anahtar: s.anahtar, ad: s.ad, listede: s.listede, tip: s.tip, birim: s.birim, secenek: s.secenek, ornek: s.ornek })) })),
    ...gruplar
      .map((g) => ({ ...g, satirlar: g.satirlar.filter((gs) => turDisi === null || turDisi.has(gs.anahtar)) }))
      .filter((g) => g.satirlar.length > 0)
      .map((g): CizGrubu => ({ kod: turG === null ? (g.kod ?? 'diger') : `sozluk-${g.kod ?? 'diger'}`, ad: g.ad, satirlar: g.satirlar.map((gs) => ({ id: gs.anahtar, anahtar: gs.anahtar, ad: gs.ad, listede: false, tip: null, birim: null, secenek: null, ornek: null })) })),
  ]
  // Merkezi KATALOG ürünü (şablon `data-pk-salt="teknik"`): başlık + "VentHub kataloğundan gelir; firmada değiştirilmez." alt yazısı + düz, salt-okunur satır listesi (SpecGrid liste kipi).
  // Gruplu form (UK-10) yalnız firmanın KENDİ ürününde kalır.
  if (kart !== null && kart.kaynak === 'unopim') {
    // Şablon (urun-mantik.js:154): satırlar özellik sözlüğündeki `sira`ya göre küçükten büyüğe, gruba bakılmadan; eşitlikte verideki sıra (kararlı).
    // URN-423 (OPS): türün liste sütunlarındaki dolu alanlar önce sütun sırasıyla; adı sözlükten çözülemeyen anahtar çizilmez (ham anahtar ekrana çıkmaz).
    const adlar = new Map(gruplar.flatMap((g) => g.satirlar.map((gs) => [gs.anahtar, gs] as const)))
    const siralar = new Map((sozluk?.alanlar ?? []).map((al) => [al.anahtar, al] as const))
    const sutunSirasi = new Map((listeKolonlari ?? []).map((a, i) => [a, i] as const))
    const sutunSira = (anahtar: string): number => sutunSirasi.get(anahtar) ?? Number.POSITIVE_INFINITY
    const bilinen = satirlar
      .flatMap((s) => {
        const gs = adlar.get(s.anahtar)
        const alan = siralar.get(s.anahtar)
        return gs === undefined || alan === undefined ? [] : [{ ad: gs.ad, sutun: sutunSira(s.anahtar), sira: alan.sira, v: saltDeger(s.anahtar, s.deger, alan.birim, dil, M('pk.s-var')) }]
      })
      .sort((x, y) => (x.sutun === y.sutun ? x.sira - y.sira : x.sutun < y.sutun ? -1 : 1))
    const salt = bilinen.map(({ ad, v }) => ({ ad, v }))
    return (
      <section style={satisKutusu} aria-label={M('pk.teknik')} data-pk-salt="teknik">
        <SectionHeading baslik={M('pk.teknik')} alt={M('pk.merkezi-salt')} />
        {!gizli ? null : (
          <p role="note" data-not="ham-anahtar" style={{ margin: 0 }}>
            {M('pk.teknik-ham-not')}
          </p>
        )}
        <Card>{satirlar.length === 0 ? <p style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{M('pk.teknik-yok')}</p> : <SpecGrid liste satirlar={salt} />}</Card>
      </section>
    )
  }
  // Şablon (PanelUrun.dc.html:30-31, T-1..T-67): bölüm başlığı + alt yazı (`pk.teknik-alt`), tek kart; kart içinde grup başlığı (overline) ve altında SARILAN alan satırı (aralık 16 × 20),
  // her alan sabit genişlikli kapta (sayı `--alan-tutar`, metin `--alan-metin`), etiket yanda; en altta "+ Özellik ekle". Tür seçilmemişse (yeni ürün) tek satır `pk.tur-yok`.
  return (
    <section style={satisKutusu} aria-label={M('pk.teknik')} data-bolum="teknik">
      <SectionHeading baslik={M('pk.teknik')} alt={M('pk.teknik-alt')} />
      {!gizli ? null : (
        <p role="note" data-not="ham-anahtar" style={{ margin: 0 }}>
          {M('pk.teknik-ham-not')}
        </p>
      )}
      {hatalar.teknik === undefined ? null : (
        <p role="alert" style={{ margin: 0 }}>
          {M('pk.h-genel')}
        </p>
      )}
      <Card>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-20)', minWidth: 0 }}>
          {cizilecek.length === 0 ? (
            <p style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{M(kart === null || turKodu === null ? 'pk.tur-yok' : 'pk.teknik-yok')}</p>
          ) : (
            cizilecek.map((g) => (
              <div key={g.kod} data-teknik-grup={g.kod} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', minWidth: 0 }}>
                <span style={{ fontSize: 'var(--size-overline)', letterSpacing: 'var(--track-overline)', fontWeight: 'var(--weight-overline)', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{g.ad}</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-16) var(--bosluk-20)', minWidth: 0 }}>
                  {g.satirlar.map((gs) => {
                    const s = gs.anahtar === null ? undefined : satirHaritasi.get(gs.anahtar)
                    // Prototip (urun-mantik.js:32): "listede görünür" etikete eklenmez, alanın `ek` özelliğiyle verilir (DS "· " + ek); salt satırda (ek yok) metne eklenir.
                    const etiket = gs.ad
                    const ek = gs.listede ? M('pk.listede') : undefined
                    const satirAdi = ek === undefined ? gs.ad : `${gs.ad} · ${ek}`
                    if (s === undefined) {
                      if (gs.tip === null) return null
                      const sayisal = gs.tip === 'sayi'
                      const anah = gs.anahtar
                      return (
                        <div key={gs.id} data-teknik={gs.id} data-yazilabilir={anah !== null && duzenle ? 'true' : 'false'} data-teknik-bos="" style={{ flex: 'none', maxWidth: '100%', width: sayisal || gs.tip === 'secim' ? 'var(--alan-tutar)' : 'var(--alan-metin)', minWidth: 0 }}>
                          {anah === null ? (
                            // Sözlükte (katalog_ozellik) karşılığı yok: anahtar uydurulmaz, girdi kapalı kalır.
                            <KapaliAlan ad={etiket} etiketEk={ek} metin={metin} sayisal={sayisal} birim={gs.birim ?? undefined} yerTutucu={gs.ornek ?? undefined} />
                          ) : duzenle && gs.tip === 'secim' ? (
                            // Prototip: `tip: secim` alanı açılır liste; seçenekler başta "–" (boş), sonra tanımlı seçenekler (Faz, Motor).
                            <SelectField baslik={etiket} etiket={etiket} ek={ek} secenekler={secimSecenekleri(gs.secenek, deger.teknik[anah] ?? '')} secili={deger.teknik[anah] ?? ''} onSec={(v) => onDeger({ teknik: { ...deger.teknik, [anah]: v } })} yerTutucu="–" />
                          ) : duzenle ? (
                            <TextField etiket={etiket} ek={ek} sayisal={sayisal} birim={gs.birim ?? undefined} yerTutucu={gs.ornek ?? undefined} deger={deger.teknik[anah] ?? ''} onDeger={(v) => onDeger({ teknik: { ...deger.teknik, [anah]: v } })} hata={hataMetni(hatalar[`teknik.${anah}`], metin)} />
                          ) : (
                            <dl style={{ ...dl, gap: 0 }}>
                              <Satir ad={satirAdi} alan={`teknik.${anah}`} kaynak={kaynak}>
                                <span>{TIRE}</span>
                              </Satir>
                            </dl>
                          )}
                        </div>
                      )
                    }
                    const alan = alanlar.get(s.anahtar)
                    const tur = alan?.tur ?? 'salt'
                    const yazilabilir = duzenle && tur !== 'salt'
                    const hata = hataMetni(hatalar[`teknik.${s.anahtar}`], metin)
                    return (
                      <div key={s.anahtar} data-teknik={s.anahtar} data-yazilabilir={yazilabilir ? 'true' : 'false'} style={{ flex: 'none', maxWidth: '100%', width: tur === 'sayi' || tur === 'sayi-birim' || gs.tip === 'secim' ? 'var(--alan-tutar)' : 'var(--alan-metin)', minWidth: 0 }}>
                        {!yazilabilir ? (
                          <dl style={{ ...dl, gap: 0 }}>
                            <Satir ad={satirAdi} alan={`teknik.${s.anahtar}`} kaynak={kaynak}>
                              <span title={duzenle && tur === 'salt' ? M('pk.teknik-salt') : undefined} style={{ fontVariantNumeric: 'tabular-nums' }}>
                                {degerYaz(s.deger, dil, M('pk.s-var'), alan?.birim ?? null)}
                              </span>
                            </Satir>
                          </dl>
                        ) : tur === 'evet' ? (
                          <CheckboxField
                            secili={deger.teknik[s.anahtar] === 'true'}
                            onDegis={(sec) => onDeger({ teknik: { ...deger.teknik, [s.anahtar]: sec ? 'true' : 'false' } })}
                            disabled={kilit}
                          >
                            {etiket}
                          </CheckboxField>
                        ) : gs.tip === 'secim' && tur === 'metin' ? (
                          // Dolu değer seçeneklerde yoksa kaybolmaz: listede görünür ve seçili gelir.
                          <SelectField baslik={etiket} etiket={etiket} ek={ek} secenekler={secimSecenekleri(gs.secenek, deger.teknik[s.anahtar] ?? '')} secili={deger.teknik[s.anahtar] ?? ''} onSec={(v) => onDeger({ teknik: { ...deger.teknik, [s.anahtar]: v } })} yerTutucu="–" />
                        ) : (
                          <TextField
                            etiket={etiket}
                            ek={ek}
                            sayisal={tur === 'sayi' || tur === 'sayi-birim'}
                            birim={alan?.birim ?? gs.birim ?? undefined}
                            deger={deger.teknik[s.anahtar] ?? ''}
                            onDeger={(v) => onDeger({ teknik: { ...deger.teknik, [s.anahtar]: v } })}
                            hata={hata}
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))
          )}
          {/* UK-10: "Ek özellikler" (Özellik + Değer satırları, her satırda Kaldır) için kayıt yolu yok (RPC bilinmeyen teknik anahtarı 23514 ile reddeder): satır çizilmez; "+ Özellik ekle" şablondaki
              yerinde (aynı kartın sonunda) ve basınca "Henüz açık değil" der. */}
          <div data-bolum="ek-ozellik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            <div style={{ display: 'flex' }}>
              {/* URN-404 F6: şablonda Button tur="sade" (çerçeveli kutu; panel.css `--dugme-boy-sade` 36 px): 1366'da 100 × 36, 375'te 94,6 × 36; boyu çağıran ezmez. */}
              <HenuzDugmesi tur="sade" yazi={M('pu.henuz-acik-degil')}>
                {M('pk.oz-ekle')}
              </HenuzDugmesi>
            </div>
          </div>
        </div>
      </Card>
    </section>
  )
}
