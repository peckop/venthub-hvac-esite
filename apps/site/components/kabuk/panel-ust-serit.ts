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

/** "+ Yeni" listesi: arka ucu olmayan her madde pasif ve "Henüz açık değil". */
export function yeniGruplari(metin: Metin, ac?: { dil: Dil; git: (adres: string) => void }): CommandPaletteGroup[] {
  const henuz = m(metin, 'pu.henuz-acik-degil')
  const satir = (id: string, anahtar: string) => ({ id, ad: m(metin, anahtar), alt: henuz, yakinda: true, eylem: true })
  // Yeni ürün ekranı kurulu (TSR-260): o satır gerçek adrese gider; teklif, sipariş, cari sayfaları yok, pasif kalır.
  const urun = ac
    ? { id: 'urun', ad: m(metin, 'cp.y-urun'), eylem: true, onSec: () => ac.git(urunKartiAdresi(ac.dil, YENI_URUN_KODU)) }
    : satir('urun', 'cp.y-urun')
  return [
    {
      id: 'olustur',
      ad: m(metin, 'cp.g-olustur'),
      satirlar: [satir('teklif', 'cp.y-teklif'), satir('siparis', 'cp.y-siparis'), satir('cari', 'cp.y-cari'), urun],
    },
  ]
}

export function tekKutuKurucu(
  moduller: readonly PanelModulKaydi[],
  metin: Metin,
  git: (adres: string) => void,
  dil?: Dil,
): NonNullable<ModuleShellProps['tekKutu']> {
  return {
    ara: aramaKurucu(moduller, metin, git),
    bos: [],
    yeni: yeniGruplari(metin, dil ? { dil, git } : undefined),
    yerTutucu: m(metin, 'cp.kutu'),
  }
}

export function bildirimKurucu(metin: Metin): NonNullable<ModuleShellProps['bildirim']> {
  return { baslik: m(metin, 'bd.baslik'), bos: m(metin, 'pu.henuz-acik-degil'), satirlar: [] }
}

export function yardimKurucu(metin: Metin): NonNullable<ModuleShellProps['yardim']> {
  return { baslik: m(metin, 'yd.baslik'), alt: m(metin, 'yd.alt'), bos: m(metin, 'yd.bos'), bolumler: [] }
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
