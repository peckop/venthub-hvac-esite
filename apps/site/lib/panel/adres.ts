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
 * Gerçek sayfası kurulmuş plan kimlikleri: kimlik → `/panel/` altındaki yol parçası. PM-3: kurulu kimliğin iskelet adresi
 * (`/panel/plan/<kimlik>`) gerçek sayfaya yönlenir; kimlik plan (`modul-plan.ts` `PLAN_SAYFALARI`, menü sırası ve adı) ile bu tabloda BİRLİKTE
 * yaşar, plan satırı silinmez. Yeni panel sayfası kurulunca yalnız satırı buraya eklenir.
 */
export const KURULU_SAYFALAR: Readonly<Partial<Record<PlanSayfaKimligi, string>>> = {
  talepler: 'talepler',
  teklifler: 'teklifler',
  urunler: 'urunler',
  seriler: 'urunler?seviye=seri',
  'site-urunler': 'urunler?kip=site',
  markalar: 'markalar',
  fiyatlar: 'fiyatlar',
  sayfalar: 'sayfalar',
  gorseller: 'gorseller',
  yazilar: 'yazilar',
  anasayfa: 'katalog-icerigi/ana-sayfa',
  rehberler: 'katalog-icerigi/bilgi-merkezi',
  teknik: 'teknik-alanlar',
  'k-iliski': 'urun-iliskileri',
  // Ölçü birimleri ayrı sayfa değildir: Ortak listeler sayfasının ölçü birimleri kartına iner (`?bolum=birim`; eski `olcu-birimleri` adresi buraya yönlenir). Sorgu yol parçasıyla birlikte taşınır (`seriler` gibi).
  'k-birim': 'ayarlar/ortak-listeler?bolum=birim',
  'site-siparisler': 'site-siparisleri',
  'site-kullanicilar': 'uyeler',
  'site-kuponlar': 'kuponlar',
  'site-iadeler': 'iadeler',
  kullanicilar: 'kullanicilar',
  // Ayarlar şeridinin ilk satırı Firma bilgileri (TSR-256; TSR-285 düzeltme: şerit menüsü kimlikli satır taşır, `ayarAdresi(dil, 'firma')` ile aynı adres).
  firma: 'ayarlar/firma',
  'site-satis': 'ayarlar/odeme-kargo',
  'site-yasal': 'ayarlar/yasal',
  'site-bilgi': 'ayarlar/site-bilgileri',
  'ay-ortak': 'ayarlar/ortak-listeler',
  'site-seo': 'arama-motoru',
  'site-yonlendirme': 'arama-motoru?bolum=yonlendirme',
}

/**
 * Panel ÖLÇÜM yolunun kökü (TSR-257 ek): `/<dil>/panel-olcum`. Gerçek panel adresi DEĞİLDİR; kapı `lib/panel-olcum` (yerel, örnek veri, oturumsuz).
 * Menü bu tabanla kurulunca bağlantılar bu köke gider.
 */
export const PANEL_OLCUM_KOKU = 'panel-olcum'

/** `/<dil>/<taban>[/parça…]`; taban `PANEL_KOKU` ya da `PANEL_OLCUM_KOKU`. */
export function tabanAdresi(taban: string, dil: Dil, ...parcalar: string[]): string {
  return ['', dil, taban, ...parcalar].join('/')
}

/** `/<dil>/panel[/parça…]`. */
export function panelAdresi(dil: Dil, ...parcalar: string[]): string {
  return tabanAdresi(PANEL_KOKU, dil, ...parcalar)
}

/**
 * Ürün kartının adresi (TSR-260): `/<dil>/panel/urunler/<SKU>`; kod adrese yazılırken kodlanır (boşluk, `/`, `?` kodun parçası olamaz).
 * `yeni` yeni ürün kabuğudur (`YENI_URUN_KODU`), SKU olarak kullanılamaz. Menü satırı değildir: kart listeden bağlanır, menüde ayrı satırı yoktur.
 */
export function urunKartiAdresi(dil: Dil, kod: string): string {
  return urunKartiAdresiTaban(PANEL_KOKU, dil, kod)
}

/** `urunKartiAdresi`nin tabanlı hâli (URN-419): ölçüm yolunda kart içi bağlantılar (komşu ok, ilişki Aç, kayıt sonrası) `panel-olcum` tabanında kalır, gerçek panele gitmez. */
export function urunKartiAdresiTaban(taban: string, dil: Dil, kod: string): string {
  return tabanAdresi(taban, dil, KURULU_SAYFALAR.urunler ?? 'urunler', encodeURIComponent(kod))
}

/**
 * Panel › Kullanıcılar (personel ve roller; STS-126) yol parçası: `/<dil>/panel/kullanicilar`. STS-128'den beri menü satırı da vardır (plan kimliği `kullanicilar`,
 * `KURULU_SAYFALAR` ve `OLCUM_SAYFALARI` satırı); Üyeler ekranındaki "Personel ve roller" bağlantısı da buraya gider.
 */
export const KULLANICILAR_YOLU = 'kullanicilar'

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

/**
 * Ölçüm yolunda (`(panel-olcum)/panel-olcum/<yol>`) örnek veriyle çizilen kurulu sayfalar (TSR-257 dilim 2): kimlik → `KURULU_SAYFALAR` yolu aynı.
 * Yeni ölçüm sayfası eklenince kimlik buraya (ve `e2e/sayfalar.ts` listesine) girer; kimlik `KURULU_SAYFALAR`'da olmalı (menu.test.ts ölçer).
 */
export const OLCUM_SAYFALARI: ReadonlySet<PlanSayfaKimligi> = new Set<PlanSayfaKimligi>([
  'markalar',
  'sayfalar',
  'yazilar',
  'anasayfa',
  'rehberler',
  'teknik',
  'fiyatlar',
  'urunler',
  'seriler',
  'site-urunler',
  'site-siparisler',
  'site-kullanicilar',
  'site-kuponlar',
  'site-iadeler',
  'kullanicilar',
  'firma',
  'site-satis',
  'site-yasal',
  'site-bilgi',
  'ay-ortak',
  'talepler',
  'teklifler',
])

/**
 * Menü satırının adresi: kuruluysa gerçek sayfa, değilse iskelet sayfası. Ölçüm tabanında (`PANEL_OLCUM_KOKU`) örnek veriyle çizilen
 * kurulu sayfalar (`OLCUM_SAYFALARI`) ölçüm adresine, ötekiler iskelet adresine gider; gerçek `/panel` adresleri değişmez.
 */
export function sayfaAdresi(dil: Dil, kimlik: PlanSayfaKimligi, taban: string = PANEL_KOKU): string {
  if (taban !== PANEL_KOKU) {
    const olcumYolu = OLCUM_SAYFALARI.has(kimlik) ? KURULU_SAYFALAR[kimlik] : undefined
    return olcumYolu === undefined ? tabanAdresi(taban, dil, PLAN_YOLU, kimlik) : tabanAdresi(taban, dil, olcumYolu)
  }
  const kurulu = KURULU_SAYFALAR[kimlik]
  return kurulu === undefined ? panelAdresi(dil, PLAN_YOLU, kimlik) : panelAdresi(dil, kurulu)
}
