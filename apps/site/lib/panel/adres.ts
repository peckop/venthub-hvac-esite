import type { Dil } from '@/lib/dil'
import { PLAN_SAYFALARI, type PlanSayfaKimligi } from './modul-plan'

/**
 * Panel adresleri (TSR-257). Panel rotaları `lib/rota` tablosunda değildir (oturumlu, önbelleksiz; `html-onbellek.ts`
 * `/:lang(tr|en)/panel/:yol*`), iki dilde de `panel` kökü aynıdır; dil öneki her zaman `Dil` değerinden gelir, elle `/tr/` yazılmaz.
 */
export const PANEL_KOKU = 'panel'

/** Planlanan sayfa iskeletinin yol parçası: `/<dil>/panel/plan/<kimlik>`. */
export const PLAN_YOLU = 'plan'

/**
 * Gerçek sayfası kurulmuş plan kimlikleri: kimlik → `/panel/` altındaki yol parçası. PM-3: iskelet ile kurulu sayfa aynı
 * kimlikte birlikte yaşamaz; kurulu kimliğin iskelet adresi gerçek sayfaya yönlenir. Yeni panel sayfası kurulunca satırı buraya
 * eklenir ve `modul-plan.ts` içindeki `PLAN_SAYFALARI` satırı SİLİNİR (ikisi aynı işte).
 */
export const KURULU_SAYFALAR: Readonly<Partial<Record<PlanSayfaKimligi, string>>> = {
  talepler: 'talepler',
  urunler: 'urunler',
  seriler: 'urunler?seviye=seri',
  'site-urunler': 'urunler?kip=site',
  markalar: 'markalar',
  fiyatlar: 'fiyatlar',
  sayfalar: 'sayfalar',
  yazilar: 'yazilar',
  anasayfa: 'katalog-icerigi/ana-sayfa',
  rehberler: 'katalog-icerigi/bilgi-merkezi',
  teknik: 'teknik-alanlar',
  'site-siparisler': 'site-siparisleri',
  'site-kuponlar': 'kuponlar',
  'site-satis': 'ayarlar/odeme-kargo',
  'site-yasal': 'ayarlar/yasal',
  'site-bilgi': 'ayarlar/site-bilgileri',
}

/** `/<dil>/panel[/parça…]`. */
export function panelAdresi(dil: Dil, ...parcalar: string[]): string {
  return ['', dil, PANEL_KOKU, ...parcalar].join('/')
}

/**
 * Ürün kartının adresi (TSR-260): `/<dil>/panel/urunler/<SKU>`; kod adrese yazılırken kodlanır (boşluk, `/`, `?` kodun parçası olamaz).
 * `yeni` yeni ürün kabuğudur (`YENI_URUN_KODU`), SKU olarak kullanılamaz. Menü satırı değildir: kart listeden bağlanır, menüde ayrı satırı yoktur.
 */
export function urunKartiAdresi(dil: Dil, kod: string): string {
  return panelAdresi(dil, KURULU_SAYFALAR.urunler ?? 'urunler', encodeURIComponent(kod))
}

/** Ayarlar sayfalarının yol parçası (`/<dil>/panel/ayarlar/<sekme>`). Menüde tek "Ayarlar" satırı ilk ayar sayfasına (Firma bilgileri) gider; adres tek fonksiyonda durur. */
export const AYAR_YOLU = 'ayarlar'

/** Ayar ekranları: Firma bilgileri (TSR-256) ve Mağaza ayarlarının üç sekmesi (TSR-263: Ödeme ve kargo, Yasal ve arama motoru, Site bilgileri). */
export type AyarSekmesi = 'firma' | 'odeme-kargo' | 'yasal' | 'site-bilgileri'

/** Ayar ekranının adresi: `/<dil>/panel/ayarlar/<sekme>`. */
export function ayarAdresi(dil: Dil, sekme: AyarSekmesi): string {
  return panelAdresi(dil, AYAR_YOLU, sekme)
}

/** Kimlik 58 planlanan sayfadan biri mi (prototip `SAYFA[kimlik]`; `constructor` gibi nesne adları sayılmaz). */
export function planSayfasiMi(kimlik: string): kimlik is PlanSayfaKimligi {
  return Object.hasOwn(PLAN_SAYFALARI, kimlik)
}

/** Menü satırının adresi: kuruluysa gerçek sayfa, değilse iskelet sayfası. */
export function sayfaAdresi(dil: Dil, kimlik: PlanSayfaKimligi): string {
  const kurulu = KURULU_SAYFALAR[kimlik]
  return kurulu === undefined ? panelAdresi(dil, PLAN_YOLU, kimlik) : panelAdresi(dil, kurulu)
}
