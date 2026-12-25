import type { CommandPaletteGroup } from '../ds/erp/CommandPalette'
import type { ModuleShellProps } from '../ds/erp/ModuleShell'
import { ayarAdresi, urunKartiAdresi } from '@/lib/panel/adres'
import { YENI_URUN_KODU } from '@/lib/panel/urunler/kart-tipleri'
import type { Dil } from '@/lib/dil'
import type { PanelMenuOge, PanelModulKaydi } from './panel-modul'

/**
 * Panel üst şeridinin işlev gerektiren yüzeyleri (TSR-268): tek kutu, + Yeni, bildirim, yardım, hesap menüsü.
 * Saf kurucular: sunucuya sorgu yok, her şey verilen modül listesinden ve sözlük parçasından çıkar. Arka ucu olmayan
 * her yüzey "Henüz açık değil" diye açıkça işaretlenir; sahte sayı ya da sonuç üretilmez.
 */

type Metin = Record<string, string>
const m = (metin: Metin, anahtar: string): string => metin[anahtar] ?? anahtar

/** Tek kutudaki sayfa satırı: menü yaprağı (adresi olan, açık). */
export interface AramaSayfasi {
  id: string
  ad: string
  href: string
  modul: string
}

/** Türkçe hoşgörülü eşleme: büyük/küçük harf, noktalı-noktasız i ve aksan farkı yok sayılır. */
export function normalle(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function yapraklar(ogeler: readonly PanelMenuOge[], modulAd: string, cikti: AramaSayfasi[]): void {
  for (const oge of ogeler) {
    if (oge.href && !oge.yakinda && !oge.plan) cikti.push({ id: oge.id, ad: oge.ad, href: oge.href, modul: modulAd })
    if (oge.alti?.length) yapraklar(oge.alti, modulAd, cikti)
  }
}

/** Modül menülerinin açık yaprakları (modülün kendisi tek sayfaysa o da). Aynı adres bir kez. */
export function aramaSayfalari(moduller: readonly PanelModulKaydi[]): AramaSayfasi[] {
  const sonuc: AramaSayfasi[] = []
  for (const mod of moduller) {
    if (mod.yakinda) continue
    if (mod.menu?.length) yapraklar(mod.menu, mod.ad, sonuc)
    else if (mod.alti?.length) yapraklar(mod.alti, mod.ad, sonuc)
    else if (mod.href && !mod.ana) sonuc.push({ id: mod.id, ad: mod.ad, href: mod.href, modul: mod.ad })
  }
  const goruldu = new Set<string>()
  return sonuc.filter((s) => (goruldu.has(s.href) ? false : (goruldu.add(s.href), true)))
}

const EN_COK_SONUC = 8

/** `ara(q)`: boş sorgu → boş; yazılan menü sayfası adında ya da modül adında geçiyorsa "Sayfalar" grubu. */
export function aramaKurucu(
  moduller: readonly PanelModulKaydi[],
  metin: Metin,
  git: (adres: string) => void,
): (q: string) => CommandPaletteGroup[] {
  const sayfalar = aramaSayfalari(moduller)
  return (q) => {
    const sorgu = normalle(q)
    if (sorgu === '') return []
    const uyan = sayfalar.filter((s) => normalle(s.ad).includes(sorgu) || normalle(s.modul).includes(sorgu)).slice(0, EN_COK_SONUC)
    if (uyan.length === 0) return []
    return [
      {
        id: 'sayfalar',
        ad: m(metin, 'cp.g-sayfa'),
        satirlar: uyan.map((s) => ({ id: s.id, ad: s.ad, alt: s.modul, onSec: () => git(s.href) })),
      },
    ]
  }
}

/**
 * "+ Yeni" listesinin 14 satırı: prototip `templates/_kart/moduller.js` modüllerin `yeni` listelerinin birleşimi (modül sırası
 * `SIRA` = mh, satis, satinalma, stok, uretim, servis, cari, katalog, muhasebe; satır numaraları rapordadır). Grup
 * `olustur` "Yeni kayıt", `kaydet` "Kayda ekle" (`katalog.js:757`); `tus` prototipteki `alt` kısayol ipucudur.
 */
const YENI_SATIRLARI: ReadonlyArray<{ id: string; kisim: string; grup: 'olustur' | 'kaydet'; tus?: string }> = [
  { id: 'teklif', kisim: 'teklif', grup: 'olustur' },
  { id: 'siparis', kisim: 'siparis', grup: 'olustur' },
  { id: 'satinalma', kisim: 'satinalma', grup: 'olustur' },
  { id: 'stok-hareket', kisim: 'stok-hareket', grup: 'olustur' },
  { id: 'servis', kisim: 'servis', grup: 'olustur' },
  { id: 'gorusme', kisim: 'gorusme', grup: 'kaydet', tus: 'G' },
  { id: 'not', kisim: 'not', grup: 'kaydet', tus: 'N' },
  { id: 'gorev', kisim: 'gorev', grup: 'kaydet', tus: 'V' },
  { id: 'cari', kisim: 'cari', grup: 'olustur' },
  { id: 'urun', kisim: 'urun', grup: 'olustur' },
  { id: 'fatura', kisim: 'fatura', grup: 'olustur' },
  { id: 'alis', kisim: 'alis', grup: 'olustur' },
  { id: 'tahsilat', kisim: 'tahsilat', grup: 'olustur' },
  { id: 'odeme', kisim: 'odeme', grup: 'olustur' },
]

/**
 * "+ Yeni" listesi. Yeni ürün ekranı kurulu (TSR-260): o satır gerçek adrese gider. Öteki 13 satırın ekranı ya da arka ucu yok:
 * `henuz` verilirse satır etkin görünür, seçilince "Henüz açık değil" der; verilmezse (ya da `ac` yoksa) satır pasif ve "Henüz açık değil".
 */
export function yeniGruplari(
  metin: Metin,
  ac?: { dil: Dil; git: (adres: string) => void; henuz?: () => void },
): CommandPaletteGroup[] {
  const henuz = m(metin, 'pu.henuz-acik-degil')
  const satir = (s: (typeof YENI_SATIRLARI)[number]) => {
    const ortak = { id: s.id, ad: m(metin, `cp.y-${s.kisim}`), aciklama: m(metin, `cp.a-${s.kisim}`), ...(s.tus ? { alt: s.tus } : {}), eylem: true }
    if (s.id === 'urun' && ac) return { ...ortak, onSec: () => ac.git(urunKartiAdresi(ac.dil, YENI_URUN_KODU)) }
    if (ac?.henuz) return { ...ortak, onSec: ac.henuz }
    return { ...ortak, alt: henuz, yakinda: true }
  }
  const grup = (id: 'olustur' | 'kaydet') => ({
    id,
    ad: m(metin, `cp.g-${id}`),
    satirlar: YENI_SATIRLARI.filter((s) => s.grup === id).map(satir),
  })
  return [grup('olustur'), grup('kaydet')]
}

export function tekKutuKurucu(
  moduller: readonly PanelModulKaydi[],
  metin: Metin,
  git: (adres: string) => void,
  dil?: Dil,
  henuz?: () => void,
): NonNullable<ModuleShellProps['tekKutu']> {
  return {
    ara: aramaKurucu(moduller, metin, git),
    bos: [],
    yeni: yeniGruplari(metin, dil ? { dil, git, henuz } : undefined),
    yerTutucu: m(metin, 'cp.kutu'),
  }
}

/**
 * Bildirim türleri, prototip `BILDIRIM_TUR` sırası + satış sürümü (`gorev`, `izlenen`) + `bekleyen` (12 tür; onizleme `satis/` sözlüğü).
 * Sayı ve sonuç kaynağı henüz yok: her tür adıyla ve "Henüz açık değil" ile listelenir, sayı rozeti çizilmez. Adı (`bd.k-<tür>`)
 * sözlükte olmayan tür çizilmez (anahtar adı görünmesin).
 */
export const BILDIRIM_TURLERI = ['onay', 'onay-sa', 'gecen', 'borc', 'dolacak', 'servis', 'sevk', 'kritik', 'butce', 'gorev', 'izlenen', 'bekleyen'] as const

export function bildirimKurucu(metin: Metin, simge?: string): NonNullable<ModuleShellProps['bildirim']> {
  const henuz = m(metin, 'pu.henuz-acik-degil')
  return {
    baslik: m(metin, 'bd.baslik'),
    alt: metin['bd.alt'],
    bos: henuz,
    simge,
    satirlar: BILDIRIM_TURLERI.filter((t) => metin[`bd.k-${t}`] !== undefined).map((t) => ({ id: t, ad: m(metin, `bd.k-${t}`), alt: henuz })),
  }
}

/** Klavye olayını sayfaya yollar (kısayol paneli `?`, tek kutu Ctrl K: `ModuleShell` pencere dinleyicisi). */
function tusYolla(baslatici: KeyboardEventInit): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new KeyboardEvent('keydown', baslatici))
}

/**
 * Yardım paneli: sayfa adımları (prototip `panel-yardim.json`) sayfa başına metin ister; sözlükte sayfa yardımı anahtarları açılana kadar
 * bölüm listesi boş ve `yd.bos` görünür. Altındaki iki ek satır (Klavye kısayolları `?`, Ara `Ctrl K`) her sayfada vardır (`katalog.js:718`).
 */
export function yardimKurucu(
  metin: Metin,
  icerik?: { bolumler: Array<{ baslik: string; adimlar: string[] }>; tum: NonNullable<NonNullable<ModuleShellProps['yardim']>['tum']> },
  onAc?: () => void,
): NonNullable<ModuleShellProps['yardim']> {
  return {
    baslik: m(metin, 'yd.baslik'),
    alt: m(metin, 'yd.alt'),
    bos: m(metin, 'yd.bos'),
    ...(onAc ? { onAc } : {}),
    // TSR-279: bölümler sunucu eyleminden (açılınca, yalnız o sayfanın bölümleri) gelir; gelene kadar ve yardımı olmayan sayfada boş (`yd.bos`).
    bolumler: icerik?.bolumler ?? [],
    tum: icerik?.tum ?? [],
    tumBaslik: m(metin, 'yd.tum'),
    tumAlt: m(metin, 'yd.tum-alt'),
    tumAra: m(metin, 'yd.tum-ara'),
    tumBos: m(metin, 'yd.tum-bos'),
    buSayfa: m(metin, 'yd.bu-sayfa'),
    ekler: [
      { ad: m(metin, 'pn.kisayollar'), tus: '?', onClick: () => tusYolla({ key: '?' }) },
      { ad: m(metin, 'yd.ara'), tus: 'Ctrl K', onClick: () => tusYolla({ key: 'k', ctrlKey: true }) },
    ],
  }
}

function yaprakBul(ogeler: readonly PanelMenuOge[] | null | undefined, kimlik: string): PanelMenuOge | undefined {
  for (const oge of ogeler ?? []) {
    if (oge.id === kimlik && oge.href) return oge
    const alt = yaprakBul(oge.alti, kimlik)
    if (alt) return alt
  }
  return undefined
}

/** Telefon alt çubuğunun "İşler" sekmesi: prototipte İş takibi satırı (`takip`, `bundle.js:47564`); satır yoksa sekme yok (Ara kalır). */
export function islerKurucu(moduller: readonly PanelModulKaydi[]): { id: string; href: string } | undefined {
  for (const mod of moduller) {
    const takip = yaprakBul(mod.menu, 'takip')
    if (takip?.href && !takip.yakinda) return { id: takip.id, href: takip.href }
  }
  return undefined
}

/**
 * ERP ↔ Mağaza uygulama değiştirici (prototip `moduller.js` `uygulama`): Mağaza modülü varsa iki uygulama listelenir; bulunulan sayfa Mağaza
 * modülündeyse seçili Mağaza, aksi ERP. Mağaza seçilince modülün ilk sayfasına, ERP seçilince Masa'ya gidilir. Mağaza modülü yoksa liste boş (▾ çizilmez).
 */
export function uygulamaKurucu(args: {
  moduller: readonly PanelModulKaydi[]
  secili?: string
  metin: Metin
  git: (adres: string) => void
}): NonNullable<ModuleShellProps['uygulama']> {
  const { moduller, secili, metin, git } = args
  const magaza = moduller.find((x) => x.id === 'magaza')
  const magazaHedef = magaza?.menu?.flatMap((g) => (g.alti?.length ? g.alti : [g])).find((o) => o.href)?.href
  const erpHedef = moduller.find((x) => x.ana)?.href
  const magazadaMi = !!magaza && !!secili && (magaza.id === secili || yaprakBul(magaza.menu, secili) !== undefined)
  const uyg = magazadaMi ? 'magaza' : 'erp'
  const liste =
    magazaHedef && erpHedef
      ? [
          { id: 'erp', ad: m(metin, 'pn.app-erp'), aciklama: m(metin, 'pn.app-erp-a'), secili: uyg === 'erp', onSec: () => git(erpHedef) },
          { id: 'magaza', ad: m(metin, 'pn.app-magaza'), aciklama: m(metin, 'pn.app-magaza-a'), secili: uyg === 'magaza', onSec: () => git(magazaHedef) },
        ]
      : []
  return { secili: uyg, ad: m(metin, `pn.app-${uyg}`), baslik: m(metin, 'pn.uygulamalar'), degistir: m(metin, 'pn.uyg-degistir'), liste }
}

export function hesapKurucu(args: {
  dil: Dil
  metin: Metin
  kullaniciAd?: string
  siteHref?: string
  git: (adres: string) => void
  cikis?: () => void
}): NonNullable<ModuleShellProps['hesap']> {
  const { dil, metin, kullaniciAd, siteHref, git, cikis } = args
  const henuz = m(metin, 'pu.henuz-acik-degil')
  const firma = ayarAdresi(dil, 'firma')
  const pasif = (id: string, anahtar: string, grup: string) => ({ id, ad: m(metin, anahtar), alt: henuz, yakinda: true, grup })
  return {
    baslik: m(metin, 'pn.hesap-menu'),
    alt: kullaniciAd,
    satirlar: [
      { id: 'firma', ad: m(metin, 'pn.firma'), href: firma, grup: 'hesap', onClick: (e) => { e.preventDefault(); git(firma) } },
      pasif('kullanicilar', 'pn.kullanicilar', 'hesap'),
      pasif('abonelik', 'pn.abonelik', 'hesap'),
      ...(siteHref ? [{ id: 'site', ad: m(metin, 'pn.siteyi-gor'), href: siteHref, yeniSekme: true, grup: 'diger' }] : []),
      cikis
        ? { id: 'cikis', ad: m(metin, 'pn.cikis'), grup: 'oturum', onClick: (e: { preventDefault: () => void }) => { e.preventDefault(); cikis() } }
        : pasif('cikis', 'pn.cikis', 'oturum'),
    ],
  }
}
