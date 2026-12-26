'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { Segmented } from '@/components/ds/form/Segmented'
import { useCikisUyarisi } from '@/components/panel/cikis-uyarisi'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import type { Dil } from '@/lib/dil'
import { panelAdresi, urunKartiAdresi } from '@/lib/panel/adres'
import { degistiMi, eklemeHesabi, type FormDegeri, guncellemeHesabi, type Hatalar, tabanDegeri } from '@/lib/panel/urunler/kart-form'
import type { KartIliskiOkuma } from '@/lib/panel/urunler/kart-iliski'
import type { KartKomsulari, KomsuUrun } from '@/lib/panel/urunler/kart-komsu'
import { eksikBilgiler } from '@/lib/panel/urunler/kart-yardim'
import type { KartSozlugu } from '@/lib/panel/urunler/kart-sozluk'
import { KART_SEKMELERI, type KartSekmesi, type UrunKarti, type UrunKaynagi } from '@/lib/panel/urunler/kart-tipleri'
import type { SeriSecenegi } from '@/lib/panel/urunler/tipler'
import type { EkleEylemi, KaydetEylemi, YazmaHatasi, YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'

import { GenelFormu, SatisFormu, TeknikFormu } from './kart-form-sekmeleri'
import type { UrunKartiMetni } from './kart-metin'
import { SagKutu } from './kart-sag-kutu'
import type { OlcumEk } from './olcum-ek'
import { kayitBildir } from './yan-kip'

/**
 * Ürün kartı kabuğu (TSR-260 PR1 + PR2; UK-1, UK-2, UK-4, UK-5, HL-5..HL-12; URN-404 şablondan yeniden kuruluş, `PanelUrun.dc.html`): kırıntı, başlık, komşu gezinme, üst eylemler,
 * sayfa düzeni (içerik sütunu + sağ bilgi sütunu), sekme şeridi ve FORM DURUMU.
 * Düzen şablondaki gibidir: sol sütunda fotoğraf + (stok kartları, SEKME ŞERİDİ, sekme gövdesi) yan yana; sekme şeridi tüm sayfa genişliğinde DEĞİL, içerik sütunundadır. Sağ sütunda
 * (`--panel-sag-sutun`) Eksik bilgiler, Tekliflerde, Bağlantılar kutuları durur; dar ekranda (< 768) tek sütundur ve kutular içeriğin altına iner.
 * Üst eylemler şablondaki sırayla: Kaydet, Föyden doldur, Sitede gör, Stok hareketi ekle; "Değişiklikleri geri al" yalnız değişiklik/hata varken. Sitede gör ve Stok hareketi yalnız değişiklik
 * yokken görünür (şablon `!degisti`). Dar ekranda eylemler alt yapışkan çubuktadır (⋯ menüsü + Kaydet), alt gezinmenin üstünde.
 * İki katman: dıştaki `KartKabugu` sekmeyi ve "Değişikliklerimi göster" kaydını tutar (yenilemede iç katman yeniden kurulur, bunlar kaybolmaz);
 * içteki `KartKabuguGovdesi` form durumunu tutar ve `key={kart.guncelleme}` ile kurulur: sunucudan yeni sürüm gelince (Yenile) form güncel kayda döner.
 * Sunucu eylemleri prop olarak gelir (testte sahtesi verilir). Kaydet yalnız DEĞİŞEN alanları gönderir; sonuçta gelen yeni `updated_at` bir sonraki
 * kaydın beklenen damgası olur (HL-12). Sessiz üzerine yazma YOK: VH409'da kullanıcının girdileri korunur (HL-8).
 */

export interface KartKonumOgesi {
  ad: string
  href?: string
}

export interface KartFormBaglantisi {
  /** null = yeni ürün (HL-5). */
  kart: UrunKarti | null
  kaynak: UrunKaynagi
  dil: Dil
  seriler: readonly SeriSecenegi[]
  seriDurumu: 'tamam' | 'olculemedi'
  kaydet: KaydetEylemi
  ekle: EkleEylemi
  /** Özellik sözlüğü (UK-10); okunamadıysa ya da yeni üründe `null`/yok: Teknik sekmesinde hiçbir değer adsız çizilmez, not yazılır. */
  sozluk?: KartSozlugu | null
  /** UK-19: `?ad=` ile gelen model adı; yalnız yeni üründe forma dolu gelir. */
  ilkAd?: string | null
  /** UK-19: `?yan=1`; kayıttan sonra açan pencereye ileti gider. */
  yan?: boolean
}

type FormsuzSekme = Exclude<KartSekmesi, 'genel' | 'teknik' | 'satis'>

export interface KartKabuguProps {
  baslik: string
  alt: string
  konum: readonly KartKonumOgesi[]
  yeni: boolean
  /** UK-5: kaynağı elle eklenen kayıtlı üründe Föyden doldur, kayıtlıda Sitede gör ve Stok hareketi ekle yerinde (devre dışı) çizilir. */
  eylemler: readonly ('foyden' | 'sitede-gor' | 'stok-hareket')[]
  metin: UrunKartiMetni
  ilkSekme: KartSekmesi
  /** Fotoğraf önizlemesi (UK-3; şablon `data-urun-foto`): içerik sütununda sekmelerin SOLUNDA; yoksa ya da yeni üründe verilmez. */
  foto?: ReactNode
  /** Stok ve fiyat kartları (UK-3; şablon `data-urun-sayi`): içerik sütununun en üstü; yeni üründe yok. */
  stok?: ReactNode
  bant?: ReactNode
  /** UK-18: SKU sırasındaki önceki ve sonraki ürün (kayıtlı üründe). */
  komsu?: KartKomsulari
  /** UK-5: "Sitede gör" adresi (yalnız kayıtlı, yayında ve vitrin adresi olan üründe); düğme ayrıca değişiklik yokken görünür ve yeni sekmede açar. */
  sitedeGor?: string | null
  /** UK-22: ilişki okuması; bilgi kutusunun Bağlantılar bölümü kayıt yok ≠ okunamadı ≠ yetkisiz ayırır. Verilmezse okunamadı sayılır (yanlış "0" yazılmaz). */
  iliskiOkuma?: KartIliskiOkuma
  /** UK-22: ürünün türünün liste sütunlarındaki ilk üç alan anahtarı (tür çözülemediyse `null`: "hiç teknik değer yok" ölçütüne düşülür). */
  teknikIlkUc?: readonly string[] | null
  /** Ölçüm ek verisi: YALNIZ ölçüm rotası verir (prototip değerleri); üretim sayfası vermez ve veri yolu olmayan kutular "Henüz açık değil" der. */
  olcumEk?: OlcumEk
  /** UK-23: sayfanın altındaki bölüm(ler) (yalnız kayıtlı üründe ve yalnız verisi varken); sekmelerin içinde değildir. */
  altKutular?: ReactNode
  form: KartFormBaglantisi
  /** Formsuz sekmeler ("Henüz açık değil" gövdeleri). Genel, Teknik ve Satış form olarak kabuğun içinde çizilir. */
  paneller: Readonly<Record<FormsuzSekme, ReactNode>>
}

interface KayipGirdi {
  ad: string
  deger: string
}

const SEKME_ANAHTARI: Readonly<Record<KartSekmesi, string>> = {
  genel: 'pk.s-genel',
  teknik: 'pk.s-teknik',
  gorsel: 'pk.s-gorsel',
  satis: 'pk.s-satis',
  tedarik: 'pk.s-tedarik',
  iliski: 'pk.s-iliski',
  agac: 'pk.s-agac',
  gecmis: 'se.gecmis',
}

/** Satış ve fiyat sekmesinin form alanları (UK-13): hata bu sekmenin sekme başlığında işaretlenir. */
const SATIS_ALANLARI: readonly string[] = ['teklif_modu', 'kdv_orani']

const EYLEM_ANAHTARI = { foyden: 'pk.foyden', 'sitede-gor': 'pk.sitede-gor', 'stok-hareket': 'pk.stok-hareket' } as const

type GenelHata = 'dogrulama' | 'eski' | 'yok' | 'yetkisiz' | 'kayit-yapilamadi' | 'ag'

export function KartKabugu(p: KartKabuguProps) {
  const router = useRouter()
  const [sekme, setSekme] = useState<KartSekmesi>(p.ilkSekme)
  const [kayip, setKayip] = useState<readonly KayipGirdi[] | null>(null)
  // "Kaydedildi" durumu dış katmanda tutulur: kayıttan sonra kart prop'u tazelenince (router.refresh) iç katman yeniden kurulur, ileti kaybolmaz.
  const [kaydedildi, setKaydedildi] = useState(false)
  return (
    <KartKabuguGovdesi
      key={p.form.kart?.guncelleme ?? 'yeni'}
      {...p}
      sekme={sekme}
      onSekme={setSekme}
      kayip={kayip}
      ilkKaydedildi={kaydedildi}
      onKaydedildi={setKaydedildi}
      onYenile={(liste) => {
        setKayip(liste)
        router.refresh()
      }}
    />
  )
}

interface GovdeProps extends KartKabuguProps {
  sekme: KartSekmesi
  onSekme: (s: KartSekmesi) => void
  kayip: readonly KayipGirdi[] | null
  onYenile: (liste: readonly KayipGirdi[]) => void
  ilkKaydedildi: boolean
  onKaydedildi: (b: boolean) => void
}

const hataAnahtari = (h: GenelHata): string => {
  switch (h) {
    case 'dogrulama':
      return 'pk.h-genel'
    case 'eski':
      return 'pk.eski-surum'
    case 'yok':
      return 'pk.yok-artik'
    case 'yetkisiz':
      return 'hb.h-yetki'
    case 'ag':
      return 'pk.kayit-ag'
    case 'kayit-yapilamadi':
      return 'pk.kayit-yapilamadi'
  }
}

function KartKabuguGovdesi(p: GovdeProps) {
  const router = useRouter()
  const dar = useDarEkran()
  const { form, metin } = p
  const { kart, dil } = form
  const yeni = kart === null
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')

  const [taban, setTaban] = useState<FormDegeri>(() => tabanDegeri(kart, dil, form.ilkAd ?? null))
  const [deger, setDeger] = useState<FormDegeri>(taban)
  const [beklenen, setBeklenen] = useState(kart?.guncelleme ?? '')
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const [kaydedildi, setKaydedildi] = useState(p.ilkKaydedildi)
  // Yeni ürün eklendi, yönlendirme sürüyor: Kaydet bu sayfada bir daha AÇILMAZ (çift ekleme ve yanıltıcı "kod var" hatası olmaz).
  const [yonleniyor, setYonleniyor] = useState(false)
  const [yerel, setYerel] = useState<Hatalar>({})
  const [sunucu, setSunucu] = useState<Hatalar>({})
  const [genel, setGenel] = useState<GenelHata | null>(null)
  // Dar ekran alt çubuğunun ⋯ menüsü.
  const [menuAcik, setMenuAcik] = useState(false)
  // Sağ bilgi sütunu daraltma (şablon: kalıcılık kullanıcıya göre saklanır; burada yalnız bu açılış, veri istemez).
  const [sagDar, setSagDar] = useState(false)
  const sagUyari = kart === null ? 0 : eksikBilgiler(kart, p.teknikIlkUc ?? null).length + (p.olcumEk?.eksik.length ?? 0)
  // Sekme şeridi taşan sekmeleri "⋯" menüsüne alır; ölçüm yalnız ilk çizimde yapılırdı. Şerit genişliği değişince ya da yazı tipi yüklenince şerit yeniden ölçülsün diye anahtar değişir.
  const sekmeKap = useRef<HTMLDivElement>(null)
  const [sekmeOlcusu, setSekmeOlcusu] = useState('0:0')
  useEffect(() => {
    const kap = sekmeKap.current
    if (kap === null || typeof ResizeObserver === 'undefined') return undefined
    let genislik = 0
    let yuklenme = 0
    const yaz = () => setSekmeOlcusu(`${genislik}:${yuklenme}`)
    const gozcu = new ResizeObserver((girdiler) => {
      const g = Math.round(girdiler[0]?.contentRect.width ?? 0)
      if (g === genislik) return
      genislik = g
      yaz()
    })
    gozcu.observe(kap)
    // Yazı tipi dosyaları gelince sekme yazıları genişler: bir kez daha ölç.
    void document.fonts?.ready.then(() => {
      yuklenme = 1
      yaz()
    })
    return () => gozcu.disconnect()
  }, [])

  const hatalar: Hatalar = { ...yerel, ...sunucu }
  const hataVar = Object.keys(hatalar).length > 0
  const kirli = degistiMi(taban, deger)
  const kilit = kaydediliyor || yonleniyor || genel === 'yetkisiz' || genel === 'yok'
  const seriVar = form.seriDurumu === 'tamam' && form.seriler.length > 0

  // HL-11: değişiklik varken çıkış uyarısı (kabuğun kendi penceresi `__vhDegisti` + `__vhSor` ile, tarayıcı kapatma/yenileme `beforeunload` ile).
  // Ortak kanca (components/panel/cikis-uyarisi): bayrak + beforeunload + uygulama içi bağlantı onayı.
  useCikisUyarisi(kirli, metin['pn.degisti-cik'] ?? '')

  const isaretle = (b: boolean): void => {
    setKaydedildi(b)
    p.onKaydedildi(b)
  }

  const degistir = (parca: Partial<FormDegeri>): void => {
    setDeger((onceki) => ({ ...onceki, ...parca }))
    setYerel({})
    setSunucu({})
    setGenel((g) => (g === 'dogrulama' || g === 'kayit-yapilamadi' || g === 'ag' ? null : g))
    isaretle(false)
  }

  const vazgec = (): void => {
    setDeger(taban)
    setYerel({})
    setSunucu({})
    setGenel(null)
    isaretle(false)
    setMenuAcik(false)
  }

  const hataIsle = (h: YazmaHatasi): void => {
    if (h.kod === 'dogrulama') {
      if (Object.keys(h.alanlar).length > 0) setSunucu({ ...h.alanlar })
      else setGenel('dogrulama')
    } else setGenel(h.kod)
  }

  const kaydet = async (): Promise<void> => {
    if (kilit) return
    const hesap = kart === null ? eklemeHesabi(deger) : guncellemeHesabi(kart, taban, deger)
    setGenel(null)
    isaretle(false)
    if (Object.keys(hesap.hatalar).length > 0) {
      setYerel(hesap.hatalar)
      setSunucu({})
      return
    }
    setYerel({})
    setSunucu({})
    // Değişen alan yoksa sunucuya gidilmez (gereksiz çağrı yok).
    if (kart !== null && Object.keys(hesap.alanlar).length === 0) return
    setKaydediliyor(true)
    let sonuc: YazmaSonucu
    try {
      sonuc = kart === null ? await form.ekle(hesap.alanlar) : await form.kaydet(kart.sku, beklenen, hesap.alanlar)
    } catch {
      // Ağ kopması ya da sunucu eylemi hatası: girdi korunur, aynı beklenen damgayla yeniden denenir (HL-10).
      sonuc = { ok: false, hata: { kod: 'ag' } }
    }
    setKaydediliyor(false)
    if (!sonuc.ok) {
      hataIsle(sonuc.hata)
      return
    }
    setTaban(deger)
    setBeklenen(sonuc.guncelleme)
    isaretle(sonuc.islem !== 'degismez')
    if (kart === null) {
      setYonleniyor(true)
      // UK-19: yan kipte (iş penceresi) açan sayfaya "ürün kaydedildi" iletisi gider; adres yeni koda geçer ve yan kipi korur.
      if (form.yan === true) kayitBildir(sonuc.sku)
      router.replace(`${urunKartiAdresi(dil, sonuc.sku)}${form.yan === true ? '?yan=1' : ''}`)
    } else router.refresh() // kart prop'u taze gelsin (ör. silinen teknik anahtar)
  }

  const yenile = (): void => {
    p.onYenile(degisenler(taban, deger, metin))
  }

  const durumYazisi = kaydediliyor
    ? 'pk.kaydediliyor'
    : hataVar
      ? 'pk.eksik'
      : kaydedildi
        ? 'ma.kaydedildi-kisa'
        : yeni
          ? 'ma.yeni-kayitsiz'
          : kirli
            ? 'ma.degisti'
            : 'ma.kayitli'

  const ad = yeni ? '' : dil === 'en' && taban.adEn !== '' ? taban.adEn : taban.adTr
  const baslik = yeni ? p.baslik : ad
  const konum = yeni ? p.konum : p.konum.map((o, i, tum) => (i === tum.length - 1 ? { ...o, ad } : o))

  // Hata hangi sekmede: teknik.* Teknik'te, teklif modu ve KDV Satış ve fiyat'ta (UK-13), kalanı Genel'de.
  const hataAnahtarlari = Object.keys(hatalar)
  const hataTeknik = hataAnahtarlari.some((k) => k.startsWith('teknik'))
  const hataSatis = hataAnahtarlari.some((k) => SATIS_ALANLARI.includes(k))
  const hataGenel = hataAnahtarlari.some((k) => !k.startsWith('teknik') && !SATIS_ALANLARI.includes(k))
  const sekmeler = KART_SEKMELERI.map((id) => ({ id, ad: M(SEKME_ANAHTARI[id]), uyari: (id === 'genel' && hataGenel) || (id === 'teknik' && hataTeknik) || (id === 'satis' && hataSatis) }))

  const formProps = { kart, kaynak: form.kaynak, dil, metin, deger, onDeger: degistir, hatalar, kilit }
  const panel =
    p.sekme === 'genel' ? (
      <GenelFormu {...formProps} seriler={form.seriler} seriDurumu={form.seriDurumu} sozluk={form.sozluk ?? null} teknikIlkUc={p.teknikIlkUc ?? null} olcumEk={p.olcumEk} />
    ) : p.sekme === 'teknik' ? (
      <TeknikFormu {...formProps} sozluk={form.sozluk ?? null} />
    ) : p.sekme === 'satis' ? (
      <SatisFormu {...formProps} />
    ) : (
      p.paneller[p.sekme]
    )

  const kaydetDugmesi = (
    <Button tur="ana" onClick={() => void kaydet()} disabled={kilit || (yeni ? !seriVar : !kirli)}>
      {M('ma.kaydet')}
    </Button>
  )
  const vazgecGorunur = kirli || hataVar || genel !== null
  const vazgecDugmesi = vazgecGorunur ? (
    <Button tur="cerceveli" onClick={vazgec} disabled={kaydediliyor}>
      {M('tm.vazgec')}
    </Button>
  ) : null
  // Şablon `!degisti`: Sitede gör ve Stok hareketi ekle yalnız değişiklik yokken görünür; yeni üründe hiç yok (kayıt kodu yok).
  const eylemGorunur = (e: (typeof p.eylemler)[number]): boolean => (e === 'foyden' ? true : !yeni && !kirli)
  const eylemDugmesi = (e: (typeof p.eylemler)[number]): ReactNode =>
    e === 'sitede-gor' && typeof p.sitedeGor === 'string' ? (
      <Button key={e} tur="cerceveli" href={p.sitedeGor} target="_blank" rel="noopener noreferrer">
        {M(EYLEM_ANAHTARI[e])}
      </Button>
    ) : (
      // Arka ucu olmayan düğme gizlenmez, yerinde devre dışıdır (D-4, D-7).
      <Button key={e} tur="cerceveli" disabled aria-disabled="true" title={HAD}>
        {M(EYLEM_ANAHTARI[e])}
      </Button>
    )
  const eylemler = p.eylemler.filter(eylemGorunur)
  const durumSatiri = (
    <span role="status" data-durum-satiri={durumYazisi}>
      {M(durumYazisi)}
    </span>
  )

  const komsuGorunur = p.komsu !== undefined && !yeni && (p.komsu.okunamadi?.length ?? 0) < 2

  return (
    <main id="icerik" data-sayfa="urun-karti" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)', paddingBottom: dar ? 'var(--alt-pay)' : undefined, minWidth: 0 }}>
      <nav aria-label={M('pn.konum')}>
        <ol style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', margin: 0, padding: 0, listStyle: 'none', fontSize: 'var(--size-body-small)' }}>
          {konum.map((o, i) => (
            <li key={`${i}-${o.ad}`} aria-current={o.href === undefined ? 'page' : undefined}>
              {i > 0 ? <span aria-hidden="true">{'› '}</span> : null}
              {o.href === undefined ? o.ad : <Link href={o.href}>{o.ad}</Link>}
            </li>
          ))}
        </ol>
      </nav>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ margin: 0, overflowWrap: 'anywhere' }}>{baslik}</h1>
          <p style={{ margin: 0 }}>{p.alt}</p>
        </div>
        {komsuGorunur && p.komsu !== undefined ? (
          // UK-18: önceki ve sonraki kayıt, sağ üstte iki simge düğme (şablon `komsu`, 36x36). Komşu yoksa pasif; okunamayan yön hiç çizilmez.
          <nav aria-label={`${M('pn.onceki')} / ${M('pn.sonraki')}`} data-komsu="" style={{ display: 'flex', gap: 'var(--bosluk-8)' }}>
            {p.komsu.okunamadi?.includes('onceki') === true ? null : komsuBaglantisi(p.komsu.onceki, 'onceki', dil, M)}
            {p.komsu.okunamadi?.includes('sonraki') === true ? null : komsuBaglantisi(p.komsu.sonraki, 'sonraki', dil, M)}
          </nav>
        ) : null}
      </header>
      {dar ? (
        // Dar ekran: eylemler alt yapışkan çubukta (aşağıda); durum satırı burada kalır.
        <div data-kart-eylemler="dar">{durumSatiri}</div>
      ) : (
        <div data-kart-eylemler="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {/* K5: sayfada tek dolu düğme, sayfanın işini bitiren eylem = Kaydet. Sıra şablondaki gibi: Kaydet, Föyden doldur, Sitede gör, Stok hareketi ekle, (değişince) Değişiklikleri geri al. */}
          {kaydetDugmesi}
          {eylemler.map((e) => eylemDugmesi(e))}
          {vazgecDugmesi}
          {durumSatiri}
        </div>
      )}
      {genel === null ? null : (
        <div role="alert" data-hata={genel}>
          <p style={{ margin: 0, fontWeight: 600 }}>{M(hataAnahtari(genel))}</p>
          {genel === 'eski' ? (
            <Button tur="cerceveli" onClick={yenile}>
              {M('pn.sag-yenile')}
            </Button>
          ) : null}
          {genel === 'yok' ? <Link href={panelAdresi(dil, 'urunler')}>{M('pk.urunlere')}</Link> : null}
          {genel === 'ag' ? (
            <Button tur="cerceveli" onClick={() => void kaydet()}>
              {M('tx.tekrar')}
            </Button>
          ) : null}
        </div>
      )}
      {p.kayip === null || p.kayip.length === 0 ? null : (
        <details data-kayip="">
          <summary>{M('pk.degisikliklerim')}</summary>
          <p style={{ margin: 0 }}>{M('pk.degisikliklerim-not')}</p>
          <ul>
            {p.kayip.map((k, i) => (
              <li key={`${i}-${k.ad}`}>
                <strong>{k.ad}</strong>
                {': '}
                <span style={{ whiteSpace: 'pre-wrap' }}>{k.deger}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {p.bant}
      {/* Düzen: sol içerik sütunu + sağ bilgi sütunu. Dar ekranda tek sütun (sağ sütun içeriğin altına iner). */}
      <div
        data-kart-duzen=""
        style={
          {
            // Şablon `PanelShell` "kutulu" kalıbı: sol iş alanı `999 1 760` + sağ bilgi sütunu `1 1 280`; yer yoksa sağ sütun alta iner.
            display: 'flex',
            flexWrap: 'wrap',
            gap: 'var(--bosluk-20) var(--bosluk-24)',
            alignItems: 'flex-start',
            minWidth: 0,
            // GEÇİCİ (ölçüm 1366: bölüm başlığı 13 px, şablonda 16; bilgi kutusu başlığı 13, şablonda 14): `components/kabuk/panel-modul.tsx` kabuk div'ine de `data-gorsel="2"` yazar;
            // `[data-gorsel='2']` içindeki `--kayit-bolum-boy: var(--size-body)` o div'de (panel ölçeği, 13) yeniden çözülür. Şablonda yalnız `<html>`de çözülür (16). Kök düzelince bu iki satır kalkar.
            '--kayit-bolum-boy': 'var(--belge-genel)',
            '--bilgi-baslik-boy': 'var(--belge-ekran-yazi)',
          } as CSSProperties
        }
      >
        <div data-kart-ana="" style={{ flex: '999 1 760px', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', minWidth: 0 }}>
          <div data-urun-ozet="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 'var(--bosluk-16)', minWidth: 0 }}>
            {p.foto}
            {/* Şablon `data-urun-sag`: kayıt kartının tek beyaz kartı (stok kutuları + sekme şeridi + gövde); zemin, kenar ve dolgu `--kayit-kart-*` jetonlarından. */}
            <div
              data-urun-sag=""
              style={{
                flex: '3 1 var(--kolon-genis)',
                minWidth: 0,
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--kayit-bolum-ara, var(--bosluk-20))',
                background: 'var(--kayit-kart-zemin, transparent)',
                border: 'var(--kayit-kart-kenar, 0)',
                borderRadius: 'var(--radius-kart)',
                padding: 'var(--kayit-kart-dolgu, 0)',
              }}
            >
              {p.stok}
              {/* Sekme şeridi içerik sütunundadır (şablon `data-urun-sekme`, sağ kutunun solunda), tüm sayfa genişliğinde değil. Sığmayan sekmeler "Diğer" menüsüne düşer. */}
              <div ref={sekmeKap} data-kaydir="" data-urun-sekme="" style={{ flex: 'none', display: 'flex', minWidth: 0, maxWidth: '100%', overflowX: 'auto', scrollbarWidth: 'none' }}>
                <Segmented
                  key={sekmeOlcusu}
                  tur="sekme"
                  etiket={M('ks.sekme')}
                  digerAd={M('pk.b-diger')}
                  secenekler={sekmeler}
                  secili={p.sekme}
                  onSec={(id) => {
                    const bulunan = KART_SEKMELERI.find((k) => k === id)
                    if (bulunan !== undefined) p.onSekme(bulunan)
                  }}
                />
              </div>
              <div data-kayit-govde="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--kayit-bolum-ara, var(--bosluk-32))', minWidth: 0 }}>
                <div role="tabpanel" aria-label={M(SEKME_ANAHTARI[p.sekme])} data-sekme={p.sekme} style={{ minWidth: 0 }}>
                  {panel}
                </div>
              </div>
            </div>
          </div>
          {yeni ? null : p.altKutular}
        </div>
        {yeni ? null : !dar && sagDar ? (
          // Daraltılmış hâl (şablon `data-panel-kutu-dar`): dar şerit, dikey "Bilgi" etiketi ve uyarı sayısı; basınca sütun yeniden açılır.
          <button
            type="button"
            data-panel-kutu-dar=""
            onClick={() => setSagDar(false)}
            aria-label={M('pn.kutu-ac')}
            title={M('pn.kutu-ac')}
            aria-expanded={false}
            style={{
              flex: 'none',
              alignSelf: 'stretch',
              position: 'sticky',
              top: 'var(--bosluk-16)',
              width: 'var(--hedef-min)',
              minHeight: 'var(--sutun-orta)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 'var(--bosluk-8)',
              padding: 'var(--bosluk-8) 0',
              border: 0,
              borderLeft: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
              background: 'transparent',
              color: 'hsl(var(--primary-navy))',
              fontFamily: 'inherit',
              cursor: 'pointer',
            }}
          >
            <span aria-hidden="true" style={{ fontSize: 'var(--size-body)' }}>
              {'‹'}
            </span>
            <span style={{ writingMode: 'vertical-rl', fontSize: 'var(--size-caption)', fontWeight: 600 }}>{M('pn.kutu')}</span>
            {sagUyari === 0 ? null : (
              <span
                data-uyari-sayisi=""
                style={{ minWidth: 'var(--bosluk-20)', height: 'var(--bosluk-20)', borderRadius: 'var(--bosluk-10)', background: 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-overline)', fontWeight: 700, lineHeight: 'var(--bosluk-20)', textAlign: 'center' }}
              >
                {sagUyari}
              </span>
            )}
          </button>
        ) : (
          // Şablon: sağ sütun `1 1 280`, yapışkan, solunda ince çizgi ve 16 dolgu; "›" daraltma düğmesi çizginin üstünde ortalıdır (36x36, dar ekranda yok).
          <div
            data-kart-sag-sutun=""
            style={dar ? { flex: '1 1 100%', minWidth: 0 } : { flex: '1 1 280px', maxWidth: '100%', minWidth: 0, position: 'sticky', top: 'var(--bosluk-16)', paddingLeft: 'var(--bosluk-16)', borderLeft: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxSizing: 'border-box' }}
          >
            {dar ? null : (
              <button
                type="button"
                data-panel-kutu-daralt=""
                onClick={() => setSagDar(true)}
                aria-label={M('pn.kutu-daralt')}
                title={M('pn.kutu-daralt')}
                aria-expanded
                style={{ position: 'absolute', top: 0, left: 'calc(var(--hedef-min) / -2)', zIndex: 1, width: 'var(--hedef-min)', height: 'var(--kontrol-36)', padding: 0, border: 0, background: 'transparent', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-body)', cursor: 'pointer' }}
              >
                <span aria-hidden="true" style={{ display: 'inline-grid', placeItems: 'center', width: 'var(--bosluk-20)', height: 'var(--bosluk-20)', borderRadius: '50%', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-page))', lineHeight: 1 }}>
                  {'›'}
                </span>
              </button>
            )}
            <SagKutu kart={kart} metin={metin} onSekme={p.onSekme} iliski={p.iliskiOkuma ?? { durum: 'olculemedi' }} teknikIlkUc={p.teknikIlkUc ?? null} olcumEk={p.olcumEk} />
          </div>
        )}
      </div>
      {dar ? (
        // Dar ekran yapışkan eylem çubuğu (şablon: position:fixed, ⋯ 44x44 + Kaydet, alt gezinmenin üstünde). ⋯ menüsü: Föyden doldur, Sitede gör, Stok hareketi ekle, Değişiklikleri geri al.
        <div
          data-kart-alt-cubuk=""
          style={{
            // Şablon: sayfa altına tam genişlikte beyaz şerit (üst çizgili); düğmeler sağa yaslı, alt gezinme (z 49) şeridin üstünde yüzer.
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 48,
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'flex-end',
            gap: 'var(--bosluk-8)',
            padding: 'var(--bosluk-8) var(--bosluk-16) calc(var(--alt-cubuk) + var(--bosluk-32) + env(safe-area-inset-bottom, 0px))',
            background: 'hsl(var(--surface-card))',
            borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
          }}
        >
          <div data-kart-alt-eylemler="" style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <div style={{ position: 'relative' }}>
            <Button tur="cerceveli" aria-haspopup="menu" aria-expanded={menuAcik} aria-label={M('pn.diger-islemler')} onClick={() => setMenuAcik((a) => !a)} style={{ minWidth: 'var(--hedef-min)', minHeight: 'var(--hedef-min)' }}>
              {'⋯'}
            </Button>
            {menuAcik ? (
              <ul
                role="menu"
                aria-label={M('pn.diger-islemler')}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setMenuAcik(false)
                }}
                style={{ position: 'absolute', right: 0, bottom: '100%', margin: 0, marginBottom: 'var(--bosluk-8)', padding: 'var(--bosluk-8)', listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 'var(--kolon-orta)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }}
              >
                {eylemler.map((e) => (
                  <li key={e} role="none">
                    {eylemDugmesi(e)}
                  </li>
                ))}
                {vazgecDugmesi === null ? null : <li role="none">{vazgecDugmesi}</li>}
              </ul>
            ) : null}
          </div>
          {kaydetDugmesi}
          </div>
        </div>
      ) : null}
    </main>
  )
}

/**
 * UK-18: komşu ürün düğmesi (şablon `komsu`: ‹ › simge düğme, 36x36). Komşu yoksa pasif. Bağlantı uygulama içidir: değişiklik varken çıkış uyarısı (HL-11) sorar.
 * Erişilebilir ad komşunun adını taşır; görünür metin yalnız oktur.
 */
function komsuBaglantisi(komsu: KomsuUrun | null, yon: 'onceki' | 'sonraki', dil: Dil, M: (k: string) => string): ReactNode {
  const ok = yon === 'onceki' ? '‹' : '›'
  const boyut = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', width: 'var(--hedef-min)', height: 'var(--hedef-min)', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', textDecoration: 'none', fontSize: 'var(--size-body)' } as const
  if (komsu === null) {
    return (
      <span data-komsu-yok={yon} role="img" aria-label={M(yon === 'onceki' ? 'pn.onceki' : 'pn.sonraki')} aria-disabled="true" title={M(yon === 'onceki' ? 'ds.onceki-seri-yok' : 'ds.sonraki-seri-yok')} style={{ ...boyut, color: 'hsl(var(--text-muted))' }}>
        {ok}
      </span>
    )
  }
  const etiket = M(yon === 'onceki' ? 'ds.onceki-seri' : 'ds.sonraki-seri').replace('{ad}', komsu.ad)
  return (
    <Link href={urunKartiAdresi(dil, komsu.sku)} aria-label={etiket} title={etiket} data-komsu-bag={yon} style={{ ...boyut, color: 'hsl(var(--text-strong))' }}>
      {ok}
    </Link>
  )
}

/** "Değişikliklerimi göster" için: kullanıcının girdiği ama kaydedilemeyen değerler (alan adı + değer). */
function degisenler(taban: FormDegeri, deger: FormDegeri, metin: UrunKartiMetni): KayipGirdi[] {
  const M = (k: string): string => metin[k] ?? ''
  const liste: KayipGirdi[] = []
  const ekle = (ad: string, a: string, b: string): void => {
    if (a.trim() !== b.trim()) liste.push({ ad, deger: b })
  }
  ekle(`${M('pu.ek-ad')} · ${M('ma.dil-vars-TR')}`, taban.adTr, deger.adTr)
  ekle(`${M('pu.ek-ad')} · ${M('ma.dil-vars-EN')}`, taban.adEn, deger.adEn)
  ekle(`${M('pk.kisa')} · ${M('ma.dil-vars-TR')}`, taban.kisaTr, deger.kisaTr)
  ekle(`${M('pk.kisa')} · ${M('ma.dil-vars-EN')}`, taban.kisaEn, deger.kisaEn)
  ekle(M('pk.madde'), taban.maddeler, deger.maddeler)
  ekle(M('pu.durum'), taban.durum, deger.durum)
  ekle(M('t.yalniz-teklif'), String(taban.teklifModu), String(deger.teklifModu))
  ekle(M('pf.kdv-oran'), taban.kdv, deger.kdv)
  for (const anahtar of Object.keys(deger.teknik)) ekle(anahtar, taban.teknik[anahtar] ?? '', deger.teknik[anahtar] ?? '')
  return liste
}
