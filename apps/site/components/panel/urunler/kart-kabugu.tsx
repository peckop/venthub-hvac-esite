'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type CSSProperties, type ReactNode, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ds/button/Button'
import { Segmented } from '@/components/ds/form/Segmented'
import { ToastBaglam } from '@/components/ds/shell/KiyasBaglam'
import { useCikisUyarisi } from '@/components/panel/cikis-uyarisi'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, panelAdresi, urunKartiAdresiTaban } from '@/lib/panel/adres'
import { degistiMi, eklemeHesabi, type FormDegeri, guncellemeHesabi, type Hatalar, MARKA_ZORUNLU, tabanDegeri } from '@/lib/panel/urunler/kart-form'
import type { KartIliskiOkuma } from '@/lib/panel/urunler/kart-iliski'
import type { KartKomsulari, KomsuUrun } from '@/lib/panel/urunler/kart-komsu'
import { eksikBilgiler } from '@/lib/panel/urunler/kart-yardim'
import { turGruplari, yeniTeknikAlanlari } from '@/lib/panel/urunler/teknik-tur'
import type { KartSozlugu } from '@/lib/panel/urunler/kart-sozluk'
import { KART_SEKMELERI, type KartSekmesi, type UrunKarti, type UrunKaynagi } from '@/lib/panel/urunler/kart-tipleri'
import type { SeriSecenegi } from '@/lib/panel/urunler/tipler'
import type { EkleEylemi, KaydetEylemi, YazmaHatasi, YazmaSonucu } from '@/lib/panel/urunler/yazma-tipleri'
import type { SeriBagOkuma, SeriEkleEylemi, SeriYazmaSonucu, YeniSeriSecenekleri } from '@/lib/panel/urunler/yeni-seri-tipleri'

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
  /** URN-409: "+ Yeni seri" bloğunun Tür ve Marka listeleri (yalnız yeni üründe); yoksa seçici "okunamadı" der. */
  yeniSeri?: YeniSeriSecenekleri
  /** URN-430: seri → (tür, marka) bağı; kayıtlı üründe seri değişince özet yeni türü ve markayı kayıttan önce gösterir. Yoksa özet "okunamadı" der. */
  seriBaglari?: SeriBagOkuma
  kaydet: KaydetEylemi
  ekle: EkleEylemi
  /** URN-409: seri açan sunucu eylemi (yalnız üretim sayfası verir); yoksa yeni seri açılamaz (`kayit-yapilamadi`). */
  seriEkle?: SeriEkleEylemi
  /** Özellik sözlüğü (UK-10); okunamadıysa ya da yeni üründe `null`/yok: Teknik sekmesinde hiçbir değer adsız çizilmez, not yazılır. */
  sozluk?: KartSozlugu | null
  /** URN-423: ürünün türünün liste sütunları (`kart_kolonlari`, sıralı): Teknik sekmesi sırası ve "listede görünür" bayrağı. `null`/yok: sözlük sırası, bayrak yok. */
  listeKolonlari?: readonly string[] | null
  /** URN-423: türün kategori kodu; Genel özetinin teknik satırları vitrin kartının sütun seçimiyle gelir. `null`/yok: yalnız Seri, Tür, Marka. */
  turKodu?: string | null
  /** UK-19: `?ad=` ile gelen model adı; yalnız yeni üründe forma dolu gelir. */
  ilkAd?: string | null
  /** UK-19: `?yan=1`; kayıttan sonra açan pencereye ileti gider. */
  yan?: boolean
  /** URN-419: kart içi bağlantıların (komşu ok, kayıt sonrası yönlendirme) adres tabanı; yok = `panel`, ölçüm yolunda `panel-olcum`. */
  kartTaban?: string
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
const SATIS_ALANLARI: readonly string[] = ['teklif_modu', 'kdv_orani', 'teslim_gun']

const EYLEM_ANAHTARI = { foyden: 'pk.foyden', 'sitede-gor': 'pk.sitede-gor', 'stok-hareket': 'pk.stok-hareket' } as const

type GenelHata = 'dogrulama' | 'eski' | 'yok' | 'yetkisiz' | 'kayit-yapilamadi' | 'ag'

/** Yalnız ekran okuyucuya yazılan metin (görünmez, yer kaplamaz). */
/** Başlık altı açıklama satır yüksekliği (URN-404 F1): prototipte iki satır 40 px = 20 px/satır (14 px yazıda 1,43). */
// Tasarım prototip ölçümü (28 Ara): kayıtlı kartta alt yazı satır yüksekliği "normal" (13 px → 15,9; 375'te 14 px), başlıkla aralık 4; yeni üründe 1,55 ve aralık 6.
const ALT_SATIR = 'normal'
/** Yeni ürün açıklaması (şablon PanelShell `altAyri` paragrafı, bundle.js:49006): satır yüksekliği 1,55; 13 px × 1,55 = 20,15, iki satır 40,3. */
const ALT_SATIR_YENI = 1.55

const GIZLI: CSSProperties = { position: 'absolute', width: 1, height: 1, margin: 0, padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }

/** Masaüstü eylem düğmesi (şablon ölçümü, 1366: 32 yüksek, 13/500, ince kenar, şeffaf zemin, köşe 6, yan dolgu 10). */
const EYLEM_STIL: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 'var(--bosluk-6)',
  boxSizing: 'border-box',
  height: 'var(--kontrol-32)',
  padding: '0 var(--bosluk-10)',
  border: 'var(--cizgi-ince) solid hsl(var(--border-input))',
  borderRadius: 'var(--radius-dugme)',
  background: 'transparent',
  color: 'hsl(var(--text-strong))',
  fontFamily: 'inherit',
  fontSize: 'var(--size-body-small)',
  fontWeight: 500,
  lineHeight: 1.2,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  cursor: 'pointer',
}

/** Pasif komut (liste O-60: yazı rengi değişmez, tüm düğme 0,45 opaklık). */
const PASIF_STIL: CSSProperties = { opacity: 0.45, cursor: 'not-allowed' }

/** Komut şeridi toplam yüksekliği (liste O-55: 28 grup sekmeleri + 40 komut satırı + 0,8 çizgi payı; jeton karşılığı yok). */
const SERIT_YUKSEKLIK = '68.8px'

/**
 * Yeni ürünün komut satırı (şablon ölçümü, 1366): kutu 40,8 = üst dolgu 4 + satır 36 + 0,8 ince çizgi (Tasarım #3929 yeniden ölçüm madde 3); dolgu kayıtlı şeritle aynıdır, çizgi yalnız yeni üründe (liste O-55).
 */
const YENI_SERIT: CSSProperties = { padding: 'var(--bosluk-4) 0 0', minHeight: 'calc(var(--kontrol-36) + var(--bosluk-4))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }

/** Komut şeridi grup sekmeleri (liste O-57/O-58; X7-1): "Paylaş" açılışta seçilidir, "Düzenle" arkadadır. */
type KomutGrubu = 'duzenle' | 'paylas'
const GRUP_ANAHTARI: Readonly<Record<KomutGrubu, string>> = { duzenle: 'pn.rc3-duzenle', paylas: 'pn.rc3-gonder' }

function EylemSimgesi({ tur }: { tur: 'tik' | 'kare' | 'indir' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
      {tur === 'tik' ? (
        <path d="M3 8.5l3.2 3.2L13 4.8" />
      ) : tur === 'indir' ? (
        // Şablon ölçümü: Föyden doldur simgesi indirme okudur (aşağı ok + tepsi).
        <>
          <path d="M8 2.2v7.6M4.8 6.8L8 10l3.2-3.2" />
          <path d="M2.8 13.2h10.4" />
        </>
      ) : (
        <>
          {/* Prototip venthub-ui-urunler-22.svg: dört 6×6 kare, içlerinde nokta (22 birimlik çizim 16 px'e ölçeklenir). */}
          <g transform="scale(0.7273)">
            <rect x="4" y="4" width="6" height="6" />
            <rect x="12" y="4" width="6" height="6" />
            <rect x="4" y="12" width="6" height="6" />
            <rect x="12" y="12" width="6" height="6" />
            <circle cx="7" cy="7" r="0.9" fill="currentColor" stroke="none" />
            <circle cx="15" cy="7" r="0.9" fill="currentColor" stroke="none" />
            <circle cx="7" cy="15" r="0.9" fill="currentColor" stroke="none" />
            <circle cx="15" cy="15" r="0.9" fill="currentColor" stroke="none" />
          </g>
        </>
      )}
    </svg>
  )
}

/** Sağ bilgi sütununun yanda durduğu genişlik (şablon: ≥ 1100 px); altında tek sütun. Sunucuda `false`. */
const yanAbone = (f: () => void): (() => void) => {
  window.addEventListener('resize', f)
  return () => window.removeEventListener('resize', f)
}
const yanOku = (): boolean => window.innerWidth >= 1100
const yanSunucu = (): boolean => false
function useYanSutun(): boolean {
  return useSyncExternalStore(yanAbone, yanOku, yanSunucu)
}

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
      return 'sz.h-kayit'
  }
}

function KartKabuguGovdesi(p: GovdeProps) {
  const router = useRouter()
  const dar = useDarEkran()
  const yanSutun = useYanSutun()
  const { form, metin } = p
  const { kart, dil } = form
  const yeni = kart === null
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  // Arka ucu olmayan komut basılınca panelin ortak "Henüz açık değil" bildirimi çıkar (HenuzDugmesi emsali); bağlam yoksa (kabuk dışı) sessiz kalır.
  const tost = useContext(ToastBaglam)
  const henuz = (): void => tost?.goster({ metin: HAD })
  // Komut şeridi grup sekmesi: yalnız görünüm durumu, kayıt ve değişiklik durumuyla karışmaz. Açılışta "Paylaş".
  const [grup, setGrup] = useState<KomutGrubu>('paylas')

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
  // URN-409: bu oturumda açılan seri (liste sayfa yenilenene dek eski kalır) ve "seri zaten var" bilgisi.
  const [eklenenSeri, setEklenenSeri] = useState<SeriSecenegi | null>(null)
  const [seriVarBilgisi, setSeriVarBilgisi] = useState(false)
  const [markaIslemi, setMarkaIslemi] = useState<'var' | 'ekle' | null>(null)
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
  const seriler: readonly SeriSecenegi[] = eklenenSeri === null || form.seriler.some((s) => s.deger === eklenenSeri.deger) ? form.seriler : [...form.seriler, eklenenSeri]
  const seriVar = form.seriDurumu === 'tamam' && seriler.length > 0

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
    setSeriVarBilgisi(false)
    setMarkaIslemi(null)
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
    // Türün boş teknik alanları (URN-425): yalnız doldurulanlar yazılır.
    const turSatirlari = kart === null ? null : turGruplari(form.turKodu ?? null, new Set(kart.teknik.map((s) => s.anahtar)), form.sozluk ?? null, dil === 'en' ? 'en' : 'tr', form.listeKolonlari ?? null)
    const markaZorunlu = form.yeniSeri?.markaZorunlu ?? MARKA_ZORUNLU
    const hesap = kart === null ? eklemeHesabi(deger, markaZorunlu) : guncellemeHesabi(kart, taban, deger, turSatirlari === null ? {} : yeniTeknikAlanlari(turSatirlari), markaZorunlu)
    setGenel(null)
    isaretle(false)
    if (Object.keys(hesap.hatalar).length > 0) {
      setYerel(hesap.hatalar)
      setSunucu({})
      return
    }
    setYerel({})
    setSunucu({})
    // Değişen alan yoksa sunucuya gidilmez (gereksiz çağrı yok). Açılacak yeni seri varsa (URN-430) değişiklik vardır.
    if (kart !== null && hesap.seri === undefined && Object.keys(hesap.alanlar).length === 0) return
    setKaydediliyor(true)
    let sonDeger = deger
    let alanlar = hesap.alanlar
    // URN-409: "+ Yeni seri" önce seriyi açar; model eklemesi başarısız olursa seri form durumunda "seçili mevcut seri" kalır (yeniden denemede ikinci seri açılmaz).
    // URN-430: kayıtlı (elle eklenen) üründe aynı yol; dönen kimlik güncellemede `aile_id` olur.
    if (hesap.seri !== undefined) {
      let seriSonuc: SeriYazmaSonucu
      try {
        seriSonuc = form.seriEkle === undefined ? { ok: false, hata: { kod: 'kayit-yapilamadi' } } : await form.seriEkle(hesap.seri)
      } catch {
        seriSonuc = { ok: false, hata: { kod: 'ag' } }
      }
      if (!seriSonuc.ok) {
        setKaydediliyor(false)
        hataIsle(seriSonuc.hata)
        return
      }
      const acilan: SeriSecenegi = { deger: seriSonuc.id, ad: seriSonuc.ad }
      setEklenenSeri(acilan)
      sonDeger = { ...deger, yeniSeri: false, seriAd: '', turId: '', markaId: '', yeniMarka: false, yeniMarkaAd: '', seriAciklama: '', aileId: seriSonuc.id }
      setDeger(sonDeger)
      // Marka bilgisi: aynı adlı marka vardıysa o kullanıldı; yeni marka açıldıysa taslaktır. Seçili markada bilgi satırı yok.
      setMarkaIslemi(seriSonuc.markaIslem === 'var' || seriSonuc.markaIslem === 'ekle' ? seriSonuc.markaIslem : null)
      if (seriSonuc.islem === 'var') {
        // Aynı marka ve adla seri zaten var: mevcut seri seçili kalır, bilgi yazılır, model YAZILMAZ (kullanıcı görüp yeniden Kaydet der).
        setSeriVarBilgisi(true)
        setKaydediliyor(false)
        return
      }
      alanlar = { ...alanlar, aile_id: seriSonuc.id }
    }
    let sonuc: YazmaSonucu
    try {
      sonuc = kart === null ? await form.ekle(alanlar) : await form.kaydet(kart.sku, beklenen, alanlar)
    } catch {
      // Ağ kopması ya da sunucu eylemi hatası: girdi korunur, aynı beklenen damgayla yeniden denenir (HL-10).
      sonuc = { ok: false, hata: { kod: 'ag' } }
    }
    setKaydediliyor(false)
    if (!sonuc.ok) {
      hataIsle(sonuc.hata)
      return
    }
    setTaban(sonDeger)
    setBeklenen(sonuc.guncelleme)
    isaretle(sonuc.islem !== 'degismez')
    if (kart === null) {
      setYonleniyor(true)
      // UK-19: yan kipte (iş penceresi) açan sayfaya "ürün kaydedildi" iletisi gider; adres yeni koda geçer ve yan kipi korur.
      if (form.yan === true) kayitBildir(sonuc.sku)
      router.replace(`${urunKartiAdresiTaban(form.kartTaban ?? PANEL_KOKU, dil, sonuc.sku)}${form.yan === true ? '?yan=1' : ''}`)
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
      <GenelFormu {...formProps} seriler={seriler} seriDurumu={form.seriDurumu} yeniSeri={form.yeniSeri} seriBaglari={form.seriBaglari}seriVarBilgisi={seriVarBilgisi} markaIslemi={markaIslemi} olcumEk={p.olcumEk} turKodu={form.turKodu ?? null} />
    ) : p.sekme === 'teknik' ? (
      <TeknikFormu {...formProps} sozluk={form.sozluk ?? null} listeKolonlari={form.listeKolonlari ?? null} turKodu={form.turKodu ?? null} />
    ) : p.sekme === 'satis' ? (
      <SatisFormu {...formProps} />
    ) : (
      p.paneller[p.sekme]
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
      // Arka ucu olmayan düğme gizlenmez ve prototipteki gibi etkin görünür; basınca "Henüz açık değil" bildirimi çıkar (D-4, D-7).
      <Button key={e} tur="cerceveli" onClick={henuz}>
        {M(EYLEM_ANAHTARI[e])}
      </Button>
    )
  const eylemler = p.eylemler.filter(eylemGorunur)
  // Şablonda "Kayıtlı" yazısı yok (URN-404 ölçüm): değişmemiş kayıtlı durumda satır yalnız ekran okuyucuya yazılır; öteki durumlar (kaydediliyor, değişti, hata, kaydedildi) görünür.
  // 375 (Tasarım prototip ölçümü): "Kayıtlı" ve "Yeni kayıt · kaydedilmedi" yazıları prototipte YOK; bu hâllerde satır yalnız ekran okuyucuya yazılır ve grid'de kendi satırını almaz (satır aralığı 24 ikiye katlanmasın).
  const durumGizli = dar && (durumYazisi === 'ma.kayitli' || durumYazisi === 'ma.yeni-kayitsiz')
  const satirKayma = durumGizli ? 1 : 0
  const durumSatiri = (
    <span role="status" data-durum-satiri={durumYazisi} style={durumYazisi === 'ma.kayitli' || durumGizli ? GIZLI : undefined}>
      {M(durumYazisi)}
    </span>
  )

  // Masaüstü eylem satırı (şablon `PanelUrun.dc.html` ölçümü: 32 yüksek, 13/500, ince kenar, şeffaf zemin; Kaydet pasifken ✓ simgeli, değişiklik varken dolu).
  // Şablon: yeni üründe de Kaydet değişiklik yokken PASİFTİR (✓ simgeli, gri); ilk girdiyle dolu olur. Seri listesi okunamadıysa ya da boşsa yeni ürün hiç kaydedilemez.
  // Seri açma yolu yoksa (ölçüm yolu: tür ve marka listesi verilmez) "+ Yeni seri" seçiliyken Kaydet pasif kalır.
  const kaydetKilitli = kilit || !kirli || (deger.yeniSeri && form.yeniSeri === undefined) || (yeni && !seriVar && !deger.yeniSeri)
  const kaydetGenis = (
    <button type="button" onClick={() => void kaydet()} disabled={kaydetKilitli} style={kaydetKilitli ? { ...EYLEM_STIL, ...PASIF_STIL } : { ...EYLEM_STIL, background: 'hsl(var(--eylem-ana, var(--action-terracotta-deep)))', border: 'var(--cizgi-ince) solid hsl(var(--eylem-ana, var(--action-terracotta-deep)))', color: 'hsl(var(--text-on-dark))' }}>
      {kaydetKilitli ? <EylemSimgesi tur="tik" /> : null}
      {M('ma.kaydet')}
    </button>
  )
  // Dar ekran alt çubuğundaki Kaydet (şablon 375: 68x36, 14/600, pasifken beyaz zemin ve gri yazı).
  const kaydetDar = (
    <button
      type="button"
      onClick={() => void kaydet()}
      disabled={kaydetKilitli}
      style={
        kaydetKilitli
          ? { ...EYLEM_STIL, height: 'var(--kontrol-36)', padding: '0 var(--dugme-yan)', fontWeight: 600, background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', color: 'hsl(var(--text-muted))', cursor: 'not-allowed' }
          : { ...EYLEM_STIL, height: 'var(--kontrol-36)', padding: '0 var(--dugme-yan)', fontWeight: 600, background: 'hsl(var(--eylem-ana, var(--action-terracotta-deep)))', border: 'var(--cizgi-ince) solid hsl(var(--eylem-ana, var(--action-terracotta-deep)))', color: 'hsl(var(--text-on-dark))' }
      }
    >
      {M('ma.kaydet')}
    </button>
  )
  const eylemGenis = (e: (typeof p.eylemler)[number]): ReactNode => {
    // Liste O-67: Föyden doldur simgeli (indirme oku, şablon ölçümü), Sitede gör yalnız yazı (X7-2), Stok hareketi ekle simgeli.
    const simge = e === 'stok-hareket' ? <EylemSimgesi tur="kare" /> : e === 'foyden' ? <EylemSimgesi tur="indir" /> : null
    return e === 'sitede-gor' && typeof p.sitedeGor === 'string' ? (
      <a key={e} href={p.sitedeGor} target="_blank" rel="noopener noreferrer" style={EYLEM_STIL}>
        {M(EYLEM_ANAHTARI[e])}
      </a>
    ) : (
      // Arka ucu olmayan düğme gizlenmez ve etkin görünür (liste O-66/X7-2: opaklık yok); basınca "Henüz açık değil" bildirimi çıkar (D-4, D-7).
      <button key={e} type="button" onClick={henuz} style={EYLEM_STIL}>
        {simge}
        {M(EYLEM_ANAHTARI[e])}
      </button>
    )
  }
  const vazgecGenis = vazgecGorunur ? (
    <button type="button" onClick={vazgec} disabled={kaydediliyor} style={EYLEM_STIL}>
      {M('tm.vazgec')}
    </button>
  ) : null
  // Komut şeridi (liste 0.1, 0.5, O-55..O-66): kayıtlı KENDİ ürününde iki grup sekmesi ("Düzenle" arkada, "Paylaş" açılışta seçili); katalog ürününde ve yeni üründe grup tek, komutlar doğrudan durur.
  // Kaydet ve Föyden doldur "Paylaş"ta, Sitede gör ve Stok hareketi ekle "Düzenle"dedir; Vazgeç ve durum satırı her grupta şeridin sonundadır.
  const gruplu = !yeni && form.kaynak !== 'unopim'
  const grupKomutlari = (g: KomutGrubu): ReactNode =>
    g === 'paylas' ? (
      <>
        {kaydetGenis}
        {eylemler.some((e) => e === 'foyden') ? <span aria-hidden="true" style={{ width: 'var(--cizgi-ince)', height: 'var(--bosluk-20)', margin: '0 var(--bosluk-4)', background: 'hsl(var(--border-hairline))' }} /> : null}
        {eylemler.filter((e) => e === 'foyden').map((e) => eylemGenis(e))}
      </>
    ) : (
      <>{eylemler.filter((e) => e !== 'foyden').map((e) => eylemGenis(e))}</>
    )
  const komutSatiri = (
    <>
      {gruplu ? (
        grupKomutlari(grup)
      ) : (
        <>
          {kaydetGenis}
          {eylemler.length === 0 ? null : <span aria-hidden="true" style={{ width: 'var(--cizgi-ince)', height: 'var(--bosluk-20)', margin: '0 var(--bosluk-4)', background: 'hsl(var(--border-hairline))' }} />}
          {eylemler.map((e) => eylemGenis(e))}
        </>
      )}
      {vazgecGenis}
      {/* Durum yazısı şeridin sağ ucundadır (müdür ölçümü: "Yeni kayıt …" x=1439). */}
      <span data-kart-durum="" style={{ marginLeft: 'auto' }}>
        {durumSatiri}
      </span>
    </>
  )

  const komsuGorunur = p.komsu !== undefined && !yeni && (p.komsu.okunamadi?.length ?? 0) < 2
  // Başlık satırı: seri adı (kayıtlı üründe konumun ortası) 20/700 bağlantı olarak başlığın soluna "Seri /" biçiminde gelir; "Ürünler" ve ürün adı ekran okuyucuya kalır (başlık zaten ürün adıdır).
  // Dar ekranda (şablon 375) başlık ve konum kabuğun üst çubuğundadır (‹ geri, başlık, ⋮); gövdede yalnız komşu düğmeleri, rozet ve tek satırlık alt metin kalır, başlık ekran okuyucuya yazılır.
  const seriKonum = dar ? null : !yeni && konum.length >= 3 ? (konum[konum.length - 2] ?? null) : yeni && konum.length >= 2 ? (konum[0] ?? null) : null
  const rozet = p.olcumEk?.alanlar.tip?.deger ?? ''
  const rozetEl =
    rozet === '' ? null : (
      <span data-rozet="" style={{ display: 'inline-flex', alignItems: 'center', padding: 'var(--bosluk-2) var(--bosluk-10)', border: 'var(--cizgi-ince) solid transparent', borderRadius: '9999px', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-caption)', fontWeight: 600, lineHeight: 1.2 }}>
        {rozet}
      </span>
    )
  const konumEl = (
    <nav aria-label={M('pn.konum')} style={dar ? GIZLI : { gridColumn: 1, gridRow: 1 }}>
      <ol style={{ display: 'flex', flexWrap: 'wrap', margin: 0, padding: 0, listStyle: 'none', fontSize: 'var(--size-h2)', fontWeight: 700, lineHeight: 1.2 }}>
        {konum.map((o, i) => {
          const gorunur = seriKonum !== null && o === seriKonum
          return (
            <li key={`${i}-${o.ad}`} aria-current={o.href === undefined ? 'page' : undefined} style={gorunur ? undefined : GIZLI}>
              {o.href === undefined ? o.ad : <Link href={o.href} style={{ color: 'hsl(var(--text-strong))', textDecoration: 'none', borderRadius: 'var(--radius-kucuk)' }}>{o.ad}</Link>}
              {/* Şablon PanelShell `h.ad + ' /'` (yeni ürün: "Ürünler /", müdür ölçümü; F11: kayıtlı üründe de "Seri /", Tasarım #3929 ölçümü h1 x 284,3 ↔ 295,6 = " /" payı; eski O-46/O-47 "ayırıcı yok" notu bu ölçümle çelişir, yenisi geçer). Ayraç süstür, bağlantının adına girmez. */}
              {gorunur ? (
                <span aria-hidden="true" data-kirinti-ayrac="">
                  {' /'}
                </span>
              ) : null}
            </li>
          )
        })}
      </ol>
    </nav>
  )
  // UK-18: önceki ve sonraki kayıt, sağ üstte iki simge düğme (şablon `komsu`, 36x36, aralık 4; dar ekranda 44x36 ve solda). Komşu yoksa pasif; okunamayan yön hiç çizilmez.
  // Sayaç ("1 / 1306", iki düğmenin arasında): komşu okumasının iki sorgusunun sayımından gelir (tek tür SKU sırası); sayı okunmadıysa `komsu.sayac` yoktur ve çizilmez ("0" yazılmaz). Dar ekranda sayaç yoktur (şablon 375'te yalnız iki düğmeyi çizer).
  const komsuEl =
    komsuGorunur && p.komsu !== undefined ? (
      <nav aria-label={`${M('pn.onceki')} / ${M('pn.sonraki')}`} data-komsu="" style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: dar ? 'var(--bosluk-4)' : 'var(--bosluk-4)', marginTop: dar ? 0 : 'var(--bosluk-4)' }}>
        {p.komsu.okunamadi?.includes('onceki') === true ? null : komsuBaglantisi(p.komsu.onceki, 'onceki', dil, M, dar, p.form.kartTaban ?? PANEL_KOKU)}
        {p.komsu.sayac === undefined || dar ? null : (
          <span data-komsu-sayac="" style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            {`${p.komsu.sayac.sira} / ${p.komsu.sayac.toplam}`}
          </span>
        )}
        {p.komsu.okunamadi?.includes('sonraki') === true ? null : komsuBaglantisi(p.komsu.sonraki, 'sonraki', dil, M, dar, p.form.kartTaban ?? PANEL_KOKU)}
      </nav>
    ) : null

  return (
    // Sayfa kenar boşluğu (URN-404 liste 9.1 "Okuma": masaüstünde x=24, telefonda x=16; başlık satırı açık sayfalar şeridinin 12 altında, y=96). Öteki panel sayfalarıyla (ayar, liste) aynı 24/16 yan dolgu.
    <main id="icerik" data-sayfa="urun-karti" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', paddingTop: dar ? 'var(--bosluk-10)' : 'var(--bosluk-12)', paddingLeft: dar ? 'var(--bosluk-16)' : 'var(--bosluk-24)', paddingRight: dar ? 'var(--bosluk-16)' : 'var(--bosluk-24)', paddingBottom: dar ? 'calc(var(--bosluk-40) + var(--hedef-min) + var(--bosluk-32) + var(--hedef-min) + var(--bosluk-20))' : 'var(--bosluk-40)', minWidth: 0 }}>
      {/* Düzen (şablon `PanelUrun.dc.html` ölçümü): 1. satır başlık + komşu kutusu (sol sütun genişliğinde), 2. satır tam genişlikte eylem satırı ve ince çizgi, 3. satır sol içerik sütunu + sağ bilgi
          sütunu (≥ 1100 px yan yana, 280 px; dar ekranda tek sütun, sağ sütun içeriğin altına iner). */}
      <div
        data-kart-duzen=""
        style={{
          display: 'grid',
          // Sağ bilgi sütunu YALNIZ kayıtlı üründe çizilir: yeni üründe 280 + 24 px boş sütun ayrılmaz, içerik kartı tam genişlikte durur (şablon ölçümü: yeni ürün, 1604/1366/1351).
          gridTemplateColumns: yanSutun && !yeni ? `minmax(0, 1fr) ${!dar && sagDar ? 'var(--hedef-min)' : 'var(--sutun-yan, 280px)'}` : 'minmax(0, 1fr)',
          // 375 (Tasarım prototip ölçümü): sayfa ana kabı flex kolon row-gap 24; 1366'da 12.
          gap: dar ? 'var(--bosluk-24)' : 'var(--bosluk-12) var(--bosluk-24)',
          alignItems: 'start',
          minWidth: 0,
        }}
      >
        <header data-kart-baslik="" style={{ gridColumn: dar ? 1 : '1 / -1', gridRow: 1, display: 'flex', alignItems: dar ? 'center' : 'flex-start', justifyContent: dar ? 'flex-start' : 'space-between', gap: dar ? 'var(--bosluk-8)' : 'var(--bosluk-12)', minWidth: 0 }}>
          {dar ? (
            <>
              {komsuEl}
              {rozetEl}
              {/* 375 yan yana ölçüm (URN-404 F1): prototip açıklamanın TAM metnini iki satırda sarar; kırpma (ellipsis, nowrap) yok. */}
              {/* Tasarım 375 ölçümü: kayıtlı üründe alt yazı TEK satır (kesik, 36 px sıra); yeni üründe iki satır (satır yüksekliği 21,7) ve ‹ › ile rozet yok. */}
              <span data-alt="" style={{ flex: '1 1 0', minWidth: 0, overflowWrap: 'anywhere', fontSize: 'var(--size-body-small)', lineHeight: yeni ? ALT_SATIR_YENI : ALT_SATIR, color: 'hsl(var(--text-body))', ...(yeni ? null : { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }) }}>
                {p.alt}
              </span>
              {konumEl}
              {/* Başlık ekran okuyucuya: genel `h1` kuralları `overflow`u ezdiğinden gizleme kapsayıcı div'dedir. */}
              <div style={GIZLI}>
                <h1 style={{ margin: 0 }}>{baslik}</h1>
              </div>
              {durumGizli ? durumSatiri : null}
            </>
          ) : (
            <>
              <div style={{ minWidth: 0, flex: '1 1 auto', display: 'grid', gridTemplateColumns: seriKonum === null ? 'minmax(0, 1fr)' : 'auto minmax(0, 1fr)', columnGap: 'var(--bosluk-6)', alignItems: 'center' }}>
                {konumEl}
                <div style={{ gridColumn: seriKonum === null ? 1 : 2, gridRow: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)', minWidth: 0 }}>
                  {/* F11: PanelShell rozetli başlık yazısı (font-baslik, `--sayfa-baslik-aralik`, ağırlık jetonu); önceden Onest ve aralıksızdı (h1 175,5 ↔ 170,7). */}
                  <h1 style={{ margin: 0, overflowWrap: 'anywhere', fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h2)', fontWeight: 'var(--sayfa-baslik-agirlik, var(--weight-h1))', letterSpacing: 'var(--sayfa-baslik-aralik, -0.025em)', lineHeight: 1.2, color: 'hsl(var(--text-strong))' }}>{baslik}</h1>
                  {rozetEl}
                </div>
                {/* Tasarım kabul ölçümü (29 Ara, URN-425): kayıtlı üründe prototip alt yazısı TEK satır (genişlik 1115/877/847, başlık sütununun tamamı); önceki 436 px sınırı iki satıra kırıyordu (+15,9). */}
                {/* Yeni ürün (şablon PanelShell alt yazısı: `maxWidth: 68ch`): açıklama kırıntı sütununa girintilenmez, sol kenara yaslı ve iki sütunu birden kaplar. Kayıtlı üründe önceki ölçü kalır. */}
                <p data-kart-alt="" style={{ gridColumn: yeni ? '1 / -1' : seriKonum === null ? 1 : 2, gridRow: 2, margin: `${yeni ? 'var(--bosluk-6)' : 'var(--bosluk-4)'} 0 0`, maxWidth: yeni ? '68ch' : 'none', fontSize: 'var(--size-body-small)', lineHeight: yeni ? ALT_SATIR_YENI : ALT_SATIR, color: 'hsl(var(--text-body))' }}>{p.alt}</p>
              </div>
              {komsuEl}
            </>
          )}
        </header>
        {dar ? (
          // Dar ekran: eylemler alt yapışkan çubukta (aşağıda); durum satırı burada kalır.
          durumGizli ? null : (
            <div data-kart-eylemler="dar" style={{ gridColumn: 1, gridRow: 2 }}>
              {durumSatiri}
            </div>
          )
        ) : (
          <div data-kart-eylemler="" data-kart-grup={gruplu ? grup : undefined} style={gruplu ? { gridColumn: '1 / -1', gridRow: 2, display: 'flex', flexDirection: 'column', height: SERIT_YUKSEKLIK, minWidth: 0, borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' } : { gridColumn: '1 / -1', gridRow: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-4)', ...YENI_SERIT }}>
            {/* K5: sayfada tek dolu düğme, sayfanın işini bitiren eylem = Kaydet. Kayıtlı kendi ürününde iki grup sekmesi (K-8 kusur sayılmaz, siteye taşınır): Paylaş (Kaydet, Föyden doldur) açılışta, Düzenle (Sitede gör, Stok hareketi ekle) arkada. */}
            {gruplu ? (
              <>
                <div role="tablist" aria-label={M('pn.eylemler')} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-16)', height: 'var(--kontrol-28, 28px)', flex: 'none' }}>
                  {(['duzenle', 'paylas'] as const).map((g) => {
                    const on = g === grup
                    return (
                      <button key={g} type="button" role="tab" aria-selected={on} data-kart-grup-sekme={g} onClick={() => setGrup(g)} style={{ padding: 0, border: 0, background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: on ? 700 : 500, lineHeight: 1.2, color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                        {M(GRUP_ANAHTARI[g])}
                      </button>
                    )
                  })}
                </div>
                <div role="tabpanel" aria-label={M(GRUP_ANAHTARI[grup])} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-4)', margin: 'var(--bosluk-4) 0 0', minHeight: 'var(--kontrol-36)', flex: 'none' }}>
                  {komutSatiri}
                </div>
              </>
            ) : (
              komutSatiri
            )}
          </div>
        )}
        <div data-kart-ana="" style={{ gridColumn: 1, gridRow: 3 - satirKayma, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', minWidth: 0 }}>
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
              {/* Sekme şeridinin alt çizgisi kartın TAM genişliğindedir (şablon ölçümü): sekme satırı içerik kadar geniş olduğundan çizgi kabın alt kenarına arka plan olarak çekilir; sekme satırının kendi çizgisi aynı satırı boyar. */}
              <div ref={sekmeKap} data-kaydir="" data-urun-sekme="" style={{ flex: 'none', display: 'flex', minWidth: 0, maxWidth: '100%', overflowX: 'auto', scrollbarWidth: 'none', backgroundImage: 'linear-gradient(hsl(var(--border-hairline)), hsl(var(--border-hairline)))', backgroundSize: '100% var(--cizgi-ince)', backgroundPosition: 'bottom', backgroundRepeat: 'no-repeat' }}>
                <Segmented
                  key={sekmeOlcusu}
                  tur="sekme"
                  etiket={M('ks.sekme')}
                  digerAd={M('pk.b-diger')}
                  secenekler={sekmeler}
                  secili={p.sekme}
                  style={{ width: '100%' }}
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
              gridColumn: yanSutun ? 2 : 1,
              gridRow: yanSutun ? 3 : 4 - satirKayma,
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
          // Şablon: sağ sütun `1 1 280`, yapışkan, çizgisiz, 16 sol dolgu (liste O-69: kenar yok); "›" daraltma düğmesi sütunun sol kenarında ortalıdır (36x36, dar ekranda yok).
          <div
            data-kart-sag-sutun=""
            style={dar || !yanSutun ? { gridColumn: 1, gridRow: 4 - satirKayma, minWidth: 0, paddingLeft: 'var(--bosluk-16)', boxSizing: 'border-box', marginTop: dar ? 'calc(-1 * var(--bosluk-4))' : undefined /* 375: Eksik bilgiler paneli ana sütunun 20 altında (grid aralığı 24) */ } : { gridColumn: 2, gridRow: 3, minWidth: 0, position: 'sticky', top: 'var(--bosluk-16)', paddingLeft: 'var(--bosluk-16)', boxSizing: 'border-box', borderLeft: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}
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
                <span aria-hidden="true" style={{ display: 'inline-grid', placeItems: 'center', width: 'var(--bosluk-22)', height: 'var(--bosluk-22)', borderRadius: '50%', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-page))', lineHeight: 1 }}>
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
            // F8: üst dolgu 6 (PanelShell mobil `paddingTop: --bosluk-6`); alt gezinme + 12 + 20 = 32 aynı kalır, düğmeler yerinde, çubuk üstü 2 px aşağı (148,8 → 146,8).
            padding: 'var(--bosluk-6) var(--bosluk-16) calc(var(--alt-cubuk) + var(--bosluk-32) + env(safe-area-inset-bottom, 0px))',
            background: 'hsl(var(--surface-card))',
            borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
          }}
        >
          <div data-kart-alt-eylemler="" style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <div style={{ position: 'relative' }}>
            <button type="button" aria-haspopup="menu" aria-expanded={menuAcik} aria-label={M('pn.diger-islemler')} onClick={() => setMenuAcik((a) => !a)} style={{ ...EYLEM_STIL, width: 'var(--hedef-min)', height: 'var(--hedef-min)', padding: 0, background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-input))', color: 'hsl(var(--text-body))' }}>
              {'⋯'}
            </button>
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
          {kaydetDar}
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
function komsuBaglantisi(komsu: KomsuUrun | null, yon: 'onceki' | 'sonraki', dil: Dil, M: (k: string) => string, dar: boolean, kartTaban: string): ReactNode {
  const ok = yon === 'onceki' ? '‹' : '›'
  const boyut = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', width: dar ? 'var(--hedef-min)' : 'var(--kontrol-36)', height: 'var(--kontrol-36)', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', textDecoration: 'none', fontSize: 'var(--dugme-sade-boy, var(--size-caption))', fontWeight: 500 } as const
  if (komsu === null) {
    return (
      <span data-komsu-yok={yon} role="img" aria-label={M(yon === 'onceki' ? 'pn.onceki' : 'pn.sonraki')} aria-disabled="true" title={M(yon === 'onceki' ? 'ds.onceki-seri-yok' : 'ds.sonraki-seri-yok')} style={{ ...boyut, border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', color: 'hsl(var(--text-muted))' }}>
        {ok}
      </span>
    )
  }
  const etiket = M(yon === 'onceki' ? 'ds.onceki-seri' : 'ds.sonraki-seri').replace('{ad}', komsu.ad)
  return (
    <Link href={urunKartiAdresiTaban(kartTaban, dil, komsu.sku)} aria-label={etiket} title={etiket} data-komsu-bag={yon} style={{ ...boyut, color: 'hsl(var(--text-strong))' }}>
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
  ekle(M('pk.teslim'), taban.teslim, deger.teslim)
  for (const anahtar of Object.keys(deger.teknik)) ekle(anahtar, taban.teknik[anahtar] ?? '', deger.teknik[anahtar] ?? '')
  return liste
}
