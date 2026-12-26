import type { CommandPaletteGroup } from '../ds/erp/CommandPalette'
import type { ModuleShellProps } from '../ds/erp/ModuleShell'
import { ayarAdresi, urunKartiAdresi } from '@/lib/panel/adres'
import { YENI_URUN_KODU } from '@/lib/panel/urunler/kart-tipleri'
import type { Dil } from '@/lib/dil'
import type { PanelMenuOge, PanelModulKaydi } from './panel-modul'
import type { UygulamaKimligi } from './panel-tercih'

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

/**
 * `ara(q)`: boş sorgu → boş. Prototip `katalog.js` `tekKutu.ara` (734-): önce "Eylemler" (komut satırı: adı ya da anahtar kelimesi yazılanı içerir,
 * ör. "fiyat" → Yeni teklif; hedef ekranı olan komut oraya gider, olmayan "Henüz açık değil" der), sonra "Sayfalar" (menü sayfası adında ya da
 * modül adında geçiyorsa). Cari, ürün ve belge kayıt aramaları sunucu verisi ister (Dalga 2), burada yok.
 */
export function aramaKurucu(
  moduller: readonly PanelModulKaydi[],
  metin: Metin,
  git: (adres: string) => void,
  komutlar: readonly KomutSatiri[] = [],
): (q: string) => CommandPaletteGroup[] {
  const sayfalar = aramaSayfalari(moduller)
  return (q) => {
    const sorgu = normalle(q)
    if (sorgu === '') return []
    const gruplar: CommandPaletteGroup[] = []
    const eylem = komutlar.filter((c) => normalle(`${c.satir.ad} ${c.k}`).includes(sorgu)).map((c) => c.satir)
    if (eylem.length > 0) gruplar.push({ id: 'eylem', ad: m(metin, 'cp.g-eylem'), satirlar: eylem })
    const uyan = sayfalar.filter((s) => normalle(s.ad).includes(sorgu) || normalle(s.modul).includes(sorgu)).slice(0, EN_COK_SONUC)
    if (uyan.length > 0) {
      gruplar.push({
        id: 'sayfalar',
        ad: m(metin, 'cp.g-sayfa'),
        satirlar: uyan.map((s) => ({ id: s.id, ad: s.ad, alt: s.modul, onSec: () => git(s.href) })),
      })
    }
    return gruplar
  }
}

/**
 * "+ Yeni" listesinin 14 satırı: prototip `templates/_kart/moduller.js` modüllerin `yeni` listelerinin birleşimi (modül sırası
 * `SIRA` = mh, satis, satinalma, stok, uretim, servis, cari, katalog, muhasebe; satır numaraları rapordadır). Grup
 * `olustur` "Yeni kayıt", `kaydet` "Kayda ekle" (`katalog.js:757`); `tus` prototipteki `alt` kısayol ipucudur.
 */
const YENI_SATIRLARI: ReadonlyArray<{ id: string; kisim: string; grup: 'olustur' | 'kaydet'; tus?: string; k: string }> = [
  { id: 'teklif', kisim: 'teklif', grup: 'olustur', k: 'yeni teklif ver fiyat' },
  { id: 'siparis', kisim: 'siparis', grup: 'olustur', k: 'yeni siparis' },
  { id: 'satinalma', kisim: 'satinalma', grup: 'olustur', k: 'satinalma siparis tedarikci' },
  { id: 'stok-hareket', kisim: 'stok-hareket', grup: 'olustur', k: 'stok giris cikis hareket' },
  { id: 'servis', kisim: 'servis', grup: 'olustur', k: 'servis is emri ariza bakim' },
  { id: 'gorusme', kisim: 'gorusme', grup: 'kaydet', tus: 'G', k: 'gorusme konusma arama telefon toplanti ziyaret kaydet' },
  { id: 'not', kisim: 'not', grup: 'kaydet', tus: 'N', k: 'not ekle yaz' },
  { id: 'gorev', kisim: 'gorev', grup: 'kaydet', tus: 'V', k: 'gorev hatirlatma planla yapilacak' },
  { id: 'cari', kisim: 'cari', grup: 'olustur', k: 'yeni cari musteri firma tedarikci ekle' },
  { id: 'urun', kisim: 'urun', grup: 'olustur', k: 'yeni urun model ekle' },
  { id: 'fatura', kisim: 'fatura', grup: 'olustur', k: 'fatura kes satis' },
  { id: 'alis', kisim: 'alis', grup: 'olustur', k: 'alis faturasi masraf gider' },
  { id: 'tahsilat', kisim: 'tahsilat', grup: 'olustur', k: 'tahsilat gir para al' },
  { id: 'odeme', kisim: 'odeme', grup: 'olustur', k: 'odeme yap para ode' },
]

type YeniAc = { dil: Dil; git: (adres: string) => void; henuz?: () => void }
type KomutSatiri = { satir: CommandPaletteGroup['satirlar'][number]; k: string; grup: 'olustur' | 'kaydet' }

/**
 * "+ Yeni" ve Ctrl K komut satırlarının tek kaynağı: 14 satır, her biri prototipteki arama anahtar kelimeleriyle (`k`, `moduller.js` `yeni` listeleri:
 * 14-34. satırlar). Yeni ürün ekranı kurulu (TSR-260): o satır gerçek adrese gider. Öteki 13 satırın ekranı ya da arka ucu yok: `henuz` verilirse
 * satır etkin görünür, seçilince "Henüz açık değil" der; verilmezse (ya da `ac` yoksa) satır pasif ve "Henüz açık değil".
 */
export function komutSatirlari(metin: Metin, ac?: YeniAc): KomutSatiri[] {
  const henuz = m(metin, 'pu.henuz-acik-degil')
  return YENI_SATIRLARI.map((s) => {
    const ortak = { id: s.id, ad: m(metin, `cp.y-${s.kisim}`), aciklama: m(metin, `cp.a-${s.kisim}`), ...(s.tus ? { alt: s.tus } : {}), eylem: true }
    const satir =
      s.id === 'urun' && ac
        ? { ...ortak, onSec: () => ac.git(urunKartiAdresi(ac.dil, YENI_URUN_KODU)) }
        : ac?.henuz
          ? { ...ortak, onSec: ac.henuz }
          : { ...ortak, alt: henuz, yakinda: true }
    return { satir, k: s.k, grup: s.grup }
  })
}

/** "+ Yeni" listesi: `komutSatirlari` iki gruba bölünür (Yeni kayıt · Kayda ekle). */
export function yeniGruplari(metin: Metin, ac?: YeniAc): CommandPaletteGroup[] {
  const komutlar = komutSatirlari(metin, ac)
  const grup = (id: 'olustur' | 'kaydet') => ({
    id,
    ad: m(metin, `cp.g-${id}`),
    satirlar: komutlar.filter((c) => c.grup === id).map((c) => c.satir),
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
  const ac = dil ? { dil, git, henuz } : undefined
  return {
    ara: aramaKurucu(moduller, metin, git, komutSatirlari(metin, ac)),
    bos: [],
    yeni: yeniGruplari(metin, ac),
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

/**
 * Telefon alt çubuğunun "İşler" sekmesi: prototipte İş takibi satırı (`takip`, `bundle.js:47564`); satır yoksa sekme yok ve yerinde Ara kalır.
 * `takip` Satış menüsündedir (ERP uygulaması): `uyg` verilirse yalnız o uygulamanın modüllerine bakılır, yani Mağaza uygulamasında İşler yok, Ara var.
 */
export function islerKurucu(moduller: readonly PanelModulKaydi[], uyg?: UygulamaKimligi): { id: string; href: string } | undefined {
  for (const mod of uyg ? uygulamaSuz(moduller, uyg) : moduller) {
    const takip = yaprakBul(mod.menu, 'takip')
    if (takip?.href && !takip.yakinda) return { id: takip.id, href: takip.href }
  }
  return undefined
}

/**
 * Uygulama süzgeci (prototip `moduller.js` `UYG`, 69-75): Mağaza modülü `magaza` uygulamasıdır; Masa (ana) ve öteki iş modülleri `erp`;
 * Katalog (Ürün) ve şeridin dibindeki Ayarlar (`alt`) ortaktır, iki uygulamada da görünür. Mağaza uygulamasında yalnız Ürün, Mağaza ve Ayarlar kalır;
 * ev (Masa) simgesi yalnız ERP'dedir.
 */
function modulUygulamasi(mod: PanelModulKaydi): UygulamaKimligi | null {
  if (mod.id === 'katalog' || mod.alt) return null
  return mod.id === 'magaza' ? 'magaza' : 'erp'
}

function agacta(ogeler: readonly PanelMenuOge[] | null | undefined, kimlik: string): boolean {
  return (ogeler ?? []).some((o) => o.id === kimlik || agacta(o.alti, kimlik))
}

const modulIcinde = (mod: PanelModulKaydi, secili: string): boolean => mod.id === secili || agacta(mod.menu, secili) || agacta(mod.alti, secili)

/**
 * Hangi uygulamadayız: bulunulan sayfa hangi uygulamanın menüsündeyse o; ortak sayfada (Ürün, Ayarlar) son seçilen (`tercih`, prototipte
 * `vh-uygulama`), yoksa ERP. Seçilen uygulamanın modülü yoksa öteki.
 */
export function uygulamaBelirle(moduller: readonly PanelModulKaydi[], secili: string | undefined, tercih?: UygulamaKimligi): UygulamaKimligi {
  const bulunan = secili === undefined ? undefined : moduller.find((x) => modulUygulamasi(x) !== null && modulIcinde(x, secili))
  const bulunanUyg = bulunan ? modulUygulamasi(bulunan) : null
  if (bulunanUyg) return bulunanUyg
  const erpVar = moduller.some((x) => modulUygulamasi(x) === 'erp')
  const magVar = moduller.some((x) => modulUygulamasi(x) === 'magaza')
  const uyg = tercih ?? 'erp'
  if (uyg === 'erp' && !erpVar && magVar) return 'magaza'
  if (uyg === 'magaza' && !magVar) return 'erp'
  return uyg
}

/** Seçili uygulamanın modülleri (+ ortaklar). Sıra korunur. */
export function uygulamaSuz(moduller: readonly PanelModulKaydi[], uyg: UygulamaKimligi): PanelModulKaydi[] {
  return moduller
    .filter((x) => {
      const u = modulUygulamasi(x)
      return u === null || u === uyg
    })
    .map((x) => (x.alt && x.menu?.length ? { ...x, menu: x.menu.filter((g) => ayarGrubuUygulamada(g.id, uyg)) } : x))
}

/**
 * Ayarlar şeridinin ara başlıkları seçili uygulamaya göre süzülür (prototip `moduller.js` 78: `ayarGrup` `menu`den, yani uygulamaya süzülmüş `gorunen`den türer):
 * ERP'de Mağaza ayarları yoktur, Mağaza uygulamasında yalnız Mağaza ve ortaklar (Firma, Ürün) kalır. Grup kimliği `ag-<modül>` (`lib/panel/menu.ts`).
 */
function ayarGrubuUygulamada(grupKimligi: string, uyg: UygulamaKimligi): boolean {
  if (!grupKimligi.startsWith('ag-')) return true
  const modul = grupKimligi.slice(3)
  if (modul === 'firma' || modul === 'katalog') return true
  return uyg === 'magaza' ? modul === 'magaza' : modul !== 'magaza'
}

/** Modülün ilk açık adresi: kendi `href`'i, yoksa menüsünün ilk yaprağı. */
function ilkAdres(mod: PanelModulKaydi): string | undefined {
  if (mod.href) return mod.href
  const bak = (ogeler: readonly PanelMenuOge[] | null | undefined): string | undefined => {
    for (const o of ogeler ?? []) {
      if (o.href && !o.yakinda) return o.href
      const alt = bak(o.alti)
      if (alt) return alt
    }
    return undefined
  }
  return bak(mod.menu) ?? bak(mod.alti)
}

/** Üst çubuktaki marka işaretine basınca gidilecek yer: Masa varsa Masa, yoksa görünen ilk modülün ilk sayfası (prototip `ilk`). */
export function girisAdresi(gorunen: readonly PanelModulKaydi[]): string | undefined {
  const ana = gorunen.find((x) => x.ana)?.href
  if (ana) return ana
  for (const mod of gorunen) {
    const adres = ilkAdres(mod)
    if (adres) return adres
  }
  return undefined
}

/**
 * ERP ↔ Mağaza uygulama değiştirici (prototip `moduller.js` `uygulama`, 91): iki uygulama de varsa ikisi listelenir; ERP seçilince Masa'ya, Mağaza
 * seçilince Mağaza'nın ilk sayfasına gidilir (tercih `sec` ile saklanır). `moduller` SÜZÜLMEMİŞ tam liste olmalıdır. Tek uygulama varsa liste boş (▾ çizilmez).
 */
export function uygulamaKurucu(args: {
  moduller: readonly PanelModulKaydi[]
  secili?: string
  metin: Metin
  git: (adres: string) => void
  /** Ortak sayfada (Ürün, Ayarlar) son seçilen uygulama. */
  tercih?: UygulamaKimligi
  /** Seçim saklansın (tarayıcı tercihi). */
  sec?: (uyg: UygulamaKimligi) => void
}): NonNullable<ModuleShellProps['uygulama']> {
  const { moduller, secili, metin, git, tercih, sec } = args
  const uyg = uygulamaBelirle(moduller, secili, tercih)
  const magaza = moduller.find((x) => modulUygulamasi(x) === 'magaza')
  const magazaHedef = magaza ? ilkAdres(magaza) : undefined
  const erpHedef = moduller.find((x) => x.ana)?.href ?? ((): string | undefined => { const ilk = moduller.find((x) => modulUygulamasi(x) === 'erp'); return ilk ? ilkAdres(ilk) : undefined })()
  const liste =
    magazaHedef && erpHedef
      ? [
          { id: 'erp', ad: m(metin, 'pn.app-erp'), aciklama: m(metin, 'pn.app-erp-a'), secili: uyg === 'erp', onSec: () => { sec?.('erp'); git(erpHedef) } },
          { id: 'magaza', ad: m(metin, 'pn.app-magaza'), aciklama: m(metin, 'pn.app-magaza-a'), secili: uyg === 'magaza', onSec: () => { sec?.('magaza'); git(magazaHedef) } },
        ]
      : []
  return { secili: uyg, ad: m(metin, `pn.app-${uyg}`), baslik: m(metin, 'pn.uygulamalar'), degistir: m(metin, 'pn.uyg-degistir'), liste }
}

/**
 * Hesap menüsü: prototip `moduller.js` 81-86 ve `bundle.js:46930` sırasıyla düz liste, her satırda `grup` anahtarı:
 * HESAP (`hesap`): Ayarlar, Abonelik · GÖRÜNÜM (`gorunum`): Tablolar (ferah ↔ sık) · YARDIM (`yardim`): Klavye kısayolları, Yardım ·
 * OTURUM (`oturum`): Siteyi gör, Çıkış yap (Siteyi gör Çıkış'tan ÖNCE, Çıkış oturum grubunun son satırıdır; OPS kararı STS-143).
 * Kullanıcılar ve Firma bilgileri satırları menüde yoktur (Ayarlar merkezinde). Yardım bütün yardım konularını
 * açar (`vh-yardim-tum`), kısayol paneli `?` tuşuyla açılır (ikisini de `ModuleShell` dinler). Abonelik'in ekranı yok: prototipteki gibi HER ZAMAN pasif
 * ("Yakında", aria-disabled, tıklama ve tost yok; `henuz` verilse bile etkinleşmez). Tablo yoğunluğu `tablo` verilirse çalışır (tarayıcı tercihi), verilmezse satır yok.
 *
 * Simge: `simgeler` (panel kabuğunun simge tablosu, anahtar → adres) verilirse satırlar `simge` adresini taşır: ayarlar (dişli), kilit (Abonelik), sirala (Klavye
 * kısayolları), yardim, site, cikis; Tablolar satırı prototipteki gecici-gorunum-tablo simgesini (`gorunumTablo`) taşır. `ModuleShell` `simge` alanını satırda çizer;
 * `PanelShell` `simgeler`i buraya iletir.
 */
export function hesapKurucu(args: {
  dil: Dil
  metin: Metin
  /** Kartta (`ModuleShell` `kullaniciAd`) ve panel alt satırında ("<ad> · Panel") görünür. */
  kullaniciAd?: string
  siteHref?: string
  git: (adres: string) => void
  cikis?: () => void
  /** Eski çağıranlar için kabul edilir; Abonelik'i etkinleştirmez (prototip: her zaman pasif). */
  henuz?: () => void
  tablo?: { ferah: boolean; degistir: () => void }
  /** Panel kabuğunun simge tablosu (`panelSimgeleri()`; anahtar → adres). Verilmezse satırlarda `simge` yoktur. */
  simgeler?: Readonly<Record<string, string>>
}): NonNullable<ModuleShellProps['hesap']> {
  const { dil, metin, kullaniciAd, siteHref, git, cikis, tablo, simgeler } = args
  const henuzYazi = m(metin, 'pu.henuz-acik-degil')
  const ayarlar = ayarAdresi(dil, 'firma')
  /** Satırın simge adresi (tabloda anahtar yoksa alan hiç yazılmaz: boş adres çizilmez). */
  const ik = (anahtar: string | null): { simge?: string } => {
    const adres = anahtar === null ? undefined : simgeler?.[anahtar]
    return adres ? { simge: adres } : {}
  }
  const pasif = (id: string, anahtar: string, grup: string, simge: string) => ({ id, ad: m(metin, anahtar), alt: henuzYazi, yakinda: true, grup, ...ik(simge) })
  type Olay = { preventDefault: () => void }
  const satir = (id: string, ad: string, grup: string, simge: string | null, calis: () => void) => ({ id, ad, grup, ...ik(simge), onClick: (e: Olay) => { e.preventDefault(); calis() } })
  return {
    // Başlık = markanın sabit adı (kabukta firma/mağaza adı verisi yok; `ds.genel-kapak-ust` sitenin marka kaynağıdır).
    // Alt satır prototip `hesapP.alt` (bundle.js: `[kuAd, yonetim ? rozet : M('pn.panel')].filter(Boolean).join(' · ')`): "<kullanıcı> · Panel";
    // kullanıcı yoksa yalnız "Panel". Kart alt satırı adı süzer (`ModuleShell` hAlt) ve "Panel" kalır. Yönetim rozeti bu kabukta yok.
    // Ekran okuyucu adı diyalogun işlevidir: "Hesap menüsü".
    baslik: m(metin, 'ds.genel-kapak-ust'),
    adAria: m(metin, 'pn.hesap-menu'),
    alt: [kullaniciAd, m(metin, 'pn.panel')].filter(Boolean).join(' · '),
    satirlar: [
      // HESAP
      { ...satir('ayarlar', m(metin, 'pn.ayarlar'), 'hesap', 'ayarlar', () => git(ayarlar)), href: ayarlar },
      // Prototip: Abonelik her zaman pasif ("Yakında", aria-disabled, tıklanmaz, tostsuz); `henuz` verilse bile etkinleşmez.
      pasif('abonelik', 'pn.abonelik', 'hesap', 'kilit'),
      // GÖRÜNÜM. Etiket geçiş sonrasını söyler (prototip `moduller.js:85`): sık iken "Tablolar: ferah", ferah iken "Tablolar: sık". Simge: gorunumTablo.
      ...(tablo ? [satir('tablo', m(metin, tablo.ferah ? 'pn.tablo-sik' : 'pn.tablo-ferah'), 'gorunum', 'gorunumTablo', tablo.degistir)] : []),
      // YARDIM
      satir('kisayol', m(metin, 'pn.kisayollar'), 'yardim', 'sirala', () => tusYolla({ key: '?' })),
      satir('yardim', m(metin, 'pn.yardim'), 'yardim', 'yardim', () => { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('vh-yardim-tum')) }),
      // OTURUM: Siteyi gör, Çıkış'tan ÖNCE; Çıkış son satır.
      ...(siteHref ? [{ id: 'site', ad: m(metin, 'pn.siteyi-gor'), href: siteHref, grup: 'oturum', ...ik('site') }] : []),
      cikis ? satir('cikis', m(metin, 'pn.cikis'), 'oturum', 'cikis', cikis) : pasif('cikis', 'pn.cikis', 'oturum', 'cikis'),
    ],
  }
}
