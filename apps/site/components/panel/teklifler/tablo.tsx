import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { Badge } from '@/components/ds/surface/Badge'
import type { ListeBakisi, ListeEylemi, ListeSutunu } from '@/components/panel/liste'
import { durumAnahtari, durumRozetAdi, durumSinifi, GECERLILIK_ISLEYEN, LISTE_DURUMLARI } from '@/lib/panel/teklifler/durum'
import { ISLEM_ANAHTARI, satirIslemleri } from '@/lib/panel/teklifler/eylem'
import { MENU_SIMGE, numaraMenusu, satirMenusu, siradakiAdim } from '@/lib/panel/teklifler/menu'
import { doldur, doldurSayili } from '@/lib/panel/teklifler/doldur'
import { CEVAP_GUN, DOLACAK_GUN, gecikmeNedeni, gunFarki, kalemAdi, ortalamaKar, paraToplami, revizyonEtiketi, tutarYazisi } from '@/lib/panel/teklifler/gorunum'
import { karOrani, type TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { teklifZinciri } from '@/lib/panel/teklifler/zincir'
import { aramaMetni as teklifAramaMetni } from '@/lib/panel/teklifler/suzgec'
import { panelTarih } from '@/lib/panel/tarih'

/**
 * Teklifler listesi sütun, hızlı bakış ve satır işlemi tanımları (STS-141; prototip teklifler-mantik.js 118-147, 140). Saf: veriyi çekmez, yazmaz.
 * Veri olmayan sütunlar (Kâr, Teslim, Müşteri referansı) prototipteki yerinde çizilir, hücreleri "—" (tanımsız) olur; yazma işlemleri kapalı çizilir.
 */
export interface TabloBaglami {
  readonly M: (anahtar: string) => string
  readonly dil: 'tr' | 'en'
  readonly bugun: string
  /** Kâr/maliyet değerini görebilen rol (sunucuda belirlenir). Yoksa Kâr sütunu başlığıyla birlikte hiç çizilmez (prototip `PK.maliyet`). */
  readonly maliyetYetkisi?: boolean
}

const yerelDil = (dil: 'tr' | 'en'): string => (dil === 'en' ? 'en-GB' : 'tr-TR')
const ms = (iso: string): number => {
  const n = Date.parse(iso)
  return Number.isNaN(n) ? 0 : n
}
const TANIMSIZ = { tanimsiz: true } as const

/** Kâr yüzdesi yazısı (prototip `yuz`): eksi işaret başta, tek ondalık, Türkçe yazım (`-%210`). */
/** Yüzde yazısı: Türkçede işaret sayıdan ÖNCE ("%12"), İngilizcede sonra ("12%"). */
export const yuzdeYazisi = (v: number, dil: 'tr' | 'en'): string => {
  const s = v.toLocaleString(yerelDil(dil), { maximumFractionDigits: 1 })
  return dil === 'en' ? `${s}%` : `%${s}`
}
export const karYazisi = (v: number, dil: 'tr' | 'en'): string => `${v < 0 ? '-' : ''}${yuzdeYazisi(Math.abs(v), dil)}`

/** Geçerlilik altyazısı (prototip 146): süresi dolduysa "Doldu", işleyen durumda kalan gün; yedi gün ve altı uyarı rengi. */
export function gecerlilikAltyazisi(t: TeklifKaydi, { M, bugun }: Pick<TabloBaglami, 'M' | 'bugun'>): { alt?: string; altTon?: 'tehlike' | 'uyari' } {
  // Prototip teklifler-mantik.js:146: "Doldu" yazısı süresi_doldu durumunda da çıkar ama `altTon` yalnız açık durumda geçerlilik geçmişse tehlike olur; süresi dolan kayıtta ton yok (nötr, STS-156 ölçümü: rgb(92,92,92)).
  if (t.durum === 'suresi_doldu') return { alt: M('tk.tt-doldu') }
  if (!GECERLILIK_ISLEYEN.includes(t.durum)) return {}
  const g = gunFarki(t.gecerlilik, bugun)
  if (g === null) return {}
  if (g < 0) return { alt: M('tk.tt-doldu'), altTon: 'tehlike' }
  return { alt: doldur(M('tk.pano-gun'), { n: g }), ...(g <= DOLACAK_GUN ? { altTon: 'uyari' as const } : {}) }
}

/**
 * "Sıradaki: {adım}" yazısı (prototip `VHBelge.siradaki`, belge.js:1261; durum hücresinin altı, Pano kartı `adim`). Adım adı satır menüsünün durum tablosundan gelir
 * (`siradakiAdim`); yalnız ADIdır, yazan hiçbir iş açılmaz. Ana işi olmayan durumda boş yazı döner.
 */
export function siradakiYazisi(durum: TeklifKaydi['durum'], M: (a: string) => string): string {
  const adim = siradakiAdim(durum)
  const ad = adim === null ? '' : M(adim.anahtarlar[0] ?? '')
  return ad === '' ? '' : doldur(M('tk.pano-sira'), { e: ad })
}

/** KDV tutarı: ikisi de biliniyorsa genel − vergisiz; yoksa `null`. */
export const kdvTutari = (t: TeklifKaydi): number | null => (t.genel === null || t.vergisiz === null ? null : Math.round((t.genel - t.vergisiz) * 100) / 100)

/** Aranabilir metin: numara, müşteri, durum adı, kalem adları, tutar (ayraçsız tam sayı da), tarih (prototip ALAN, 38). */
export function aramaMetni(t: TeklifKaydi, M: (a: string) => string): string {
  // Tek tanım `lib/panel/teklifler/suzgec.ts`'tedir: CSV dışa aktarımı sunucuda aynı metinle arar (ekran = dosya).
  return teklifAramaMetni(t, (d) => M(durumAnahtari(d)))
}

/**
 * "Nerede aransın" alanları (prototip ALAN, teklifler-mantik.js 38; sıra OPS emriyle: Müşteri, Proje, Ürün, Durum, Sorumlu, Proje türü, Belge no, Ürün kodu).
 * `tur` kalıba yazılanın sınıfına uyan alanı öne almayı söyler. Canlı okumada proje adı, ürün kodu, sorumlu ve proje türü yoktur: o alanlarda aranacak metin boştur
 * (hiçbir kayıt eşleşmez, uydurma metin aranmaz).
 */
export function aramaAlanlari(M: (a: string) => string): readonly { id: string; ad: string; tur: 'sayi' | 'metin' | 'kod' | Array<'sayi' | 'metin' | 'kod'> }[] {
  return [
    { id: 'cari', ad: M('lt.a-musteri'), tur: 'metin' },
    { id: 'proje', ad: M('lt.a-proje'), tur: 'metin' },
    { id: 'urun', ad: M('lt.a-urun'), tur: 'metin' },
    { id: 'durum', ad: M('lt.a-durum'), tur: 'metin' },
    { id: 'sorumlu', ad: M('lt.a-sorumlu'), tur: 'metin' },
    { id: 'ptur', ad: M('lt.a-ptur'), tur: 'metin' },
    { id: 'no', ad: M('lt.a-belge-no'), tur: ['sayi', 'kod'] },
    { id: 'kod', ad: M('lt.a-urun-kodu'), tur: 'kod' },
  ]
}

/** Seçili alanda aranacak kayıt metni. Kişisel veri yalnız ekranda eşleşir (adrese ve CSV'ye yazılmaz; CSV arama süzgeci `suzgec.ts`'tedir ve değişmedi). */
export function aramaAlanMetni(t: TeklifKaydi, alanId: string, M: (a: string) => string): string {
  switch (alanId) {
    case 'cari':
      return t.musteri
    case 'urun':
      return t.kalemler.map((k) => k.ad).join(' ')
    case 'durum':
      return M(durumAnahtari(t.durum))
    case 'sorumlu':
      return t.sorumlu?.ad ?? ''
    case 'no':
      return t.no ?? ''
    default:
      // proje, ptur, kod: canlı okumada kolon yok.
      return ''
  }
}

/**
 * Sütunlar prototip sırasıyla (no, cari, durum, tutar, kâr*, sorumlu, tarih; gizliler sonra). `genislik` YALNIZ No sütunundadır (prototip `var(--kolon-mini)`); Cari esnektir
 * (genişlik yok), Durum · Tutar · Kâr · Tarih · Sorumlu hiç genişlik taşımaz (Tasarım kararı, TSR-307: prototipte de yoktur). Kalıp genişliği kendi `gen(s)` kuralıyla verir
 * (genislik varsa o; yoksa sağ hizalı sütun `--sutun-orta`; yoksa 140) ve sığmayınca yüksek öncelik sayısını önce gizler; bu yüzden Tutar ve Kâr `hiza: 'sag'` kalır.
 * Varsayılan gizli sütunlar (geçerlilik, revizyon, proje, vergisiz, KDV, teslim, müşteri ref.) bu karara dahil değildir. *Kâr yalnız maliyet yetkisinde.
 */
export function teklifSutunlari({ M, dil, bugun, maliyetYetkisi = false }: TabloBaglami): ListeSutunu<TeklifKaydi>[] {
  const yerel = yerelDil(dil)
  const tutar = (n: number | null, para: string | null): string => tutarYazisi(n, para, yerel)
  const kar: ListeSutunu<TeklifKaydi>[] = maliyetYetkisi
    ? [
        {
          id: 'kar',
          ad: M('tk.tt-kar'),
          hiza: 'sag',
          oncelik: 9,
          kartGizle: true,
          siralanir: false,
          metin: (t) => {
            const k = karOrani(t)
            return k === null ? '' : karYazisi(k, dil)
          },
          // Grup satırı (prototip 108-111, `sagSutun: { kar }`): grubun kâr ortalaması "Ort. kâr %x" yazısıyla Kâr sütununun altında; ölçülebilir kâr yoksa yazılmaz.
          // Sütun yalnız maliyet yetkisinde vardır; yetkisizde kayıtlarda kâr de yoktur.
          toplamlayici: (kayitlar) => {
            const o = ortalamaKar(kayitlar, true)
            return o === null ? '' : doldur(M('tk.pano-s-kar'), { n: karYazisi(o, dil) })
          },
          // Prototip 94, 147: yüzde yazısı + çubuk (mutlak değer, 100'e kadar), eksi kâr kırmızı; maliyeti girilmemişse "—".
          hucre: (t) => {
            const k = karOrani(t)
            return k === null ? TANIMSIZ : { kar: { yazi: karYazisi(k, dil), yuzde: Math.min(100, Math.abs(k)), eksi: k < 0, ipucu: M('tk.k-oran') } }
          },
        },
      ]
    : []
  return [
    {
      id: 'no',
      ad: M('pj.t-no'),
      genislik: 'var(--kolon-mini)',
      siralanir: false,
      metin: (t) => t.no ?? M('bl.d-taslak'),
      // Prototip 86, 143: numaranın altında "Rev. n" (ilk revizyonda yazılmaz).
      hucre: (t) => ({ iki: true, ana: t.no ?? M('bl.d-taslak'), ...(t.revizyon > 1 ? { alt: doldur(M('tk.pano-rev'), { n: t.revizyon }) } : {}) }),
    },
    {
      id: 'cari',
      ad: M('pj.t-cari'),
      // Prototipte cari esnektir (`esnek: true`), genişliği ve tabanı yoktur.
      esnek: true,
      metin: (t) => t.musteri,
      // Prototip 145 (`belgeSatir`): alt satır kalem sayısı; proje adı bu dilimde okunmuyor.
      hucre: (t) => (t.musteri === '' ? TANIMSIZ : { iki: true, ana: t.musteri, ...(t.kalemler.length === 0 ? {} : { alt: doldurSayili(M, 'tk.pano-kalem', 'tkl.kalem-tek', t.kalemler.length) }) }),
    },
    {
      id: 'durum',
      ad: M('pj.t-durum'),
      oncelik: 0.8,
      siralanir: false,
      metin: (t) => M(durumAnahtari(t.durum)),
      suzgecDeger: (t) => t.durum,
      suzgec: { baslik: M('tk.tt-durumlar'), etiket: (kod) => M(kod === 'is_emrine_dondu' ? durumAnahtari('is_emrine_dondu') : `bl.d-${kod}`), degerler: LISTE_DURUMLARI },
      // Prototip 120/146 (liste-kalip.js `belgeSatir`, 84): rozetin altında "Gecikti · Sıradaki: Gönder"; yalnız gecikmede kırmızı, "Sıradaki" tek başına nötr.
      // `durum` rozeti renkli hap yapar (Badge `durum`, Pano ile aynı renk); DataTable çalışma anında okur, tipi (DataTableHucre) bu alanı bildirmediğinden değişken olarak geçilir.
      hucre: (t) => {
        const rozet = { ad: durumRozetAdi(t.durum, M), sinif: durumSinifi(t.durum), durum: t.durum }
        const gecikti = gecikmeNedeni(t, bugun) === null ? '' : M('tk.pano-gecikti')
        const alt = [gecikti, siradakiYazisi(t.durum, M)].filter((p) => p !== '').join(' · ')
        // Belge zinciri (prototip `zincirNokta`): yalnız Gönderildi ve Kabul edildi satırında; kalıp tipi `zincir`/`zAlt` alanlarını rozet hücresinde bildirmez, DataTable çalışma anında okur.
        const z = teklifZinciri(t.durum, { id: t.id, no: t.no, tarih: panelTarih(t.olusturma), tutar: t.genel === null ? '' : tutar(t.genel, t.para) }, M, t.siparisBagli)
        return { rozetler: [rozet], ...(alt === '' ? {} : { alt, ...(gecikti === '' ? {} : { altTon: 'tehlike' as const }) }), ...(z === null ? {} : { zincir: z.zincir, zAlt: z.ipucu }) }
      },
    },
    {
      id: 'tutar',
      ad: M('pj.t-tutar'),
      hiza: 'sag',
      // Tutarı bilinmeyen teklifte düz metin sayı değildir: grup toplamı eksik tutarı sessizce atlayıp yanıltmasın, o grupta toplam yazılmaz.
      metin: (t) => (t.genel === null ? M('pu.henuz-acik-degil') : tutar(t.genel, t.para)),
      siraAnahtar: (t) => t.genel,
      // Grup toplamı (prototip PANO sütun toplamı): kuruşlu, para birimli; para birimleri karışıksa ya da bir tutar eksikse yazılmaz ('' = kalıbın kuralı, eksik tutarda toplam yok).
      toplamlayici: (kayitlar) => {
        const t = paraToplami(kayitlar)
        return t === null ? '' : tutar(t.toplam, t.para)
      },
      hucre: (t) => (t.genel === null ? TANIMSIZ : { iki: true, ana: tutar(t.genel, t.para), ...gecerlilikAltyazisi(t, { M, bugun }) }),
    },
    ...kar,
    {
      id: 'sorumlu',
      ad: M('pj.t-sorumlu'),
      oncelik: 10,
      kartGizle: true,
      siralanir: false,
      metin: (t) => t.sorumlu?.ad ?? '',
      // Prototip 95: adın yanında baş harf yuvarlağı, oturumdaki kullanıcıda "ben" vurgusu; kayıtta sorumlu yoksa "–".
      // STS-154: sorumlu `venthub_quote_assignments` + `user_profiles.full_name` okumasından gelir (`venthub_quotes.user_id` MÜŞTERİ hesabıdır); atama yoksa ya da okunamadıysa "–".
      // Gizlenme sırası (1366 px): DataTable yüksek öncelik sayısını önce gizler → Sorumlu (10), Kâr (9), en son Tarih (8); prototipte de Tarih kalır, Kâr ve Sorumlu düşer.
      hucre: (t) => (t.sorumlu === null ? TANIMSIZ : { kisi: { ad: t.sorumlu.ad, ben: t.sorumlu.ben, etiket: M('pj.t-sorumlu') } }),
    },
    // Tarih = belge tarihi (prototip `tarihA: tG(b.tarih)`). Sıralama anahtarı oluşturma zamanıdır: kalıp tek anahtar sıralar ve tam zaman damgası (gün, eşitse saat ve dakika)
    // prototipin `tarih` sonra `olustu` karşılaştırmasıyla (teklifler-mantik.js:62) aynı sırayı verir; ayrı bir "gün" anahtarı eşit günde sıra kararlılığına (dizi sırası) düşerdi.
    { id: 'tarih', ad: M('pj.t-tarih'), oncelik: 8, siralanir: false, metin: (t) => panelTarih(t.olusturma), siraAnahtar: (t) => ms(t.olusturma), hucre: (t) => panelTarih(t.olusturma) },
    {
      id: 'gecerlilik',
      ad: M('ta.gecerlilik_t'),
      genislik: 'var(--sutun-orta)',
      varsayilanGizli: true,
      oncelik: 11,
      siralanir: false,
      metin: (t) => (t.gecerlilik === null ? '' : panelTarih(t.gecerlilik)),
      siraAnahtar: (t) => t.gecerlilik,
      hucre: (t) => (t.gecerlilik === null ? TANIMSIZ : panelTarih(t.gecerlilik)),
    },
    { id: 'revizyon', ad: M('pj.t-revizyon'), genislik: 'var(--sutun-kisa)', hiza: 'sag', varsayilanGizli: true, oncelik: 11, siralanir: false, metin: (t) => revizyonEtiketi(t.revizyon), siraAnahtar: (t) => t.revizyon, hucre: (t) => revizyonEtiketi(t.revizyon) },
    { id: 'proje', ad: M('pj.proje'), genislik: 'var(--sutun-orta)', varsayilanGizli: true, oncelik: 11, siralanir: false, metin: () => '', hucre: (t) => (t.projeBagli ? M('pu.henuz-acik-degil') : TANIMSIZ) },
    {
      id: 'vergisiz',
      ad: M('pj.t-vergisiz'),
      genislik: 'var(--sutun-tutar-en)',
      hiza: 'sag',
      varsayilanGizli: true,
      oncelik: 11,
      siralanir: false,
      metin: (t) => (t.vergisiz === null ? '' : tutar(t.vergisiz, t.para)),
      siraAnahtar: (t) => t.vergisiz,
      hucre: (t) => (t.vergisiz === null ? TANIMSIZ : tutar(t.vergisiz, t.para)),
    },
    {
      id: 'kdv',
      ad: M('lc.kdv'),
      genislik: 'var(--sutun-tutar-en)',
      hiza: 'sag',
      varsayilanGizli: true,
      oncelik: 11,
      siralanir: false,
      metin: (t) => (kdvTutari(t) === null ? '' : tutar(kdvTutari(t), t.para)),
      siraAnahtar: (t) => kdvTutari(t),
      hucre: (t) => (kdvTutari(t) === null ? TANIMSIZ : tutar(kdvTutari(t), t.para)),
    },
    { id: 'teslim', ad: M('pj.t-teslim'), genislik: 'var(--sutun-orta)', varsayilanGizli: true, oncelik: 11, kartGizle: true, siralanir: false, metin: () => '', hucre: () => TANIMSIZ },
    { id: 'musteriRef', ad: M('lc.musteri-ref'), genislik: 'var(--sutun-orta)', varsayilanGizli: true, oncelik: 11, kartGizle: true, siralanir: false, metin: () => '', hucre: () => TANIMSIZ },
  ]
}

/**
 * Satır menüsü (⋯, sağ tık; prototip 184-190): maddeler ve sırası `satirMenusu`'ndan (duruma göre). Hiçbiri veri yazmaz ve belge sayfası olmadığı için hepsi kapalı
 * çizilir (disabled, "Henüz açık değil" ipucuyla çağıran verir); riskli işler kırmızıdır ve adı "…" ile biter. "Aç" maddesi prototipte yoktur: satıra basmak hızlı bakışı açar.
 */
export function satirEylemleri(t: TeklifKaydi, M: (a: string) => string, kopyala?: (tur: 'no' | 'bag', t: TeklifKaydi) => void): ListeEylemi[] {
  return satirMenusu(t).map((m) => {
    const ad = `${m.anahtarlar.map(M).join(' / ')}${m.uc ? '…' : ''}`
    // Numarayı / Bağlantıyı kopyala veri YAZMAZ: çalışır (panoya yazma). Kopyalama yolu verilmemişse kapalı kalır.
    // Simge adı prototipteki işlem adından çıkan simgedir (MENU_SIMGE); `null` açıkça simgesiz (kalıp adından tahmin etmesin).
    const simge = MENU_SIMGE[m.id]
    if ((m.id === 'no_kopyala' || m.id === 'bag_kopyala') && kopyala !== undefined) return { ad, simge, onClick: () => kopyala(m.id === 'no_kopyala' ? 'no' : 'bag', t), tehlike: m.tehlike }
    return { ad, simge, disabled: true, tehlike: m.tehlike }
  })
}

/**
 * Numara hücresi menüsü (prototip belge.js `noMenuOgeler`; kalıbın `numaraEylemleri` yuvası): maddeler ve sırası `numaraMenusu`'ndan (duruma göre), satır ⋯ menüsünden ayrıdır.
 * Numarayı / Bağlantıyı kopyala ÇALIŞIR (veri yazmaz, panoya yazar); Yazdır, Gönder, Revizyon, Çoğalt ve Sil bu dilimde kapalı çizilir (arka ucu yok). Kopyalama yolu
 * verilmemişse kopyalama maddeleri de kapalı kalır.
 */
export function numaraEylemleri(t: TeklifKaydi, M: (a: string) => string, kopyala?: (tur: 'no' | 'bag', t: TeklifKaydi) => void): ListeEylemi[] {
  return numaraMenusu(t).map((m) => {
    const ad = m.anahtarlar.map(M).join(' / ')
    const simge = MENU_SIMGE[m.id]
    if ((m.id === 'no_kopyala' || m.id === 'bag_kopyala') && kopyala !== undefined) return { ad, simge, onClick: () => kopyala(m.id === 'no_kopyala' ? 'no' : 'bag', t), tehlike: m.tehlike }
    return { ad, simge, disabled: true, tehlike: m.tehlike }
  })
}

/**
 * Panoya kopyalar; sonuç `true` (kopyalandı) ya da `false` (panoya erişim yok ya da izin verilmedi). Sessizce başarısız olmaz: çağıran kısa durum iletisi gösterir.
 * Kopyalanan metin yalnız teklif numarası ya da liste sayfasının adresidir (kişisel veri yok).
 */
export async function panoyaKopyala(metin: string, pano: Pick<Clipboard, 'writeText'> | undefined = typeof navigator === 'undefined' ? undefined : navigator.clipboard): Promise<boolean> {
  if (pano === undefined || typeof pano.writeText !== 'function') return false
  try {
    await pano.writeText(metin)
    return true
  } catch {
    return false
  }
}

export function gecikmeYazisi(t: TeklifKaydi, { M, bugun }: Pick<TabloBaglami, 'M' | 'bugun'>): string | null {
  const neden = gecikmeNedeni(t, bugun)
  return neden === null ? null : doldur(M(`tk.pano-gecikti-${neden}`), { n: CEVAP_GUN })
}

/** Hızlı bakış (prototip 122-124): proje, genel toplam, geçerlilik, satır sayısı; ilk dört kalem; yazan işlemler kapalı. Maliyet, kâr ve görüşme veri olmadığından "Henüz açık değil". */
export function teklifBakisi(t: TeklifKaydi, { M, dil, bugun }: TabloBaglami): ListeBakisi {
  const yerel = yerelDil(dil)
  const acikDegil = M('pu.henuz-acik-degil')
  const gec = gecikmeYazisi(t, { M, bugun })
  const kalemler: ReactNode =
    t.kalemler.length === 0 ? null : (
      <section aria-label={M('tk.tt-kalemler')}>
        <h3 style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, margin: 0 }}>{M('tk.tt-kalemler')}</h3>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {t.kalemler.slice(0, 4).map((k, i) => (
            <li key={`${i}:${k.ad}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
              <span>{kalemAdi(k, yerel)}</span>
              <span>{k.tutar === null ? '—' : tutarYazisi(k.tutar, t.para, yerel)}</span>
            </li>
          ))}
        </ul>
      </section>
    )
  return {
    baslik: t.no ?? M('bl.d-taslak'),
    alt: [t.musteri, M(durumAnahtari(t.durum))].filter((p) => p !== '').join(' · '),
    rozet: (
      <Badge sinif={durumSinifi(t.durum)} durum={t.durum}>
        {durumRozetAdi(t.durum, M)}
      </Badge>
    ),
    uyari: gec,
    ozet: [
      [M('pj.proje'), t.projeBagli ? acikDegil : '—'],
      [M('tk.genel'), tutarYazisi(t.genel, t.para, yerel)],
      [M('pj.t-vergisiz'), tutarYazisi(t.vergisiz, t.para, yerel)],
      [M('ta.gecerlilik_t'), t.gecerlilik === null ? '—' : panelTarih(t.gecerlilik)],
      [M('pj.t-revizyon'), revizyonEtiketi(t.revizyon)],
      [M('tk.satirlar'), String(t.kalemler.length)],
    ],
    eylemler: [{ ad: M('pn.ac'), ana: true, disabled: true }],
    govde: (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
        {kalemler}
        {satirIslemleri(t).length === 0 ? null : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
            {satirIslemleri(t).map((i) => (
              <Button key={i} tur="sade" disabled aria-disabled="true" title={acikDegil}>
                {M(ISLEM_ANAHTARI[i])}
              </Button>
            ))}
          </div>
        )}
        <p style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>{M('tkl.acik-degil-not')}</p>
      </div>
    ),
  }
}
