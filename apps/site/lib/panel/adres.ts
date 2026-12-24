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

/** Kimlik 58 planlanan sayfadan biri mi (prototip `SAYFA[kimlik]`; `constructor` gibi nesne adları sayılmaz). */
export function planSayfasiMi(kimlik: string): kimlik is PlanSayfaKimligi {
  return Object.hasOwn(PLAN_SAYFALARI, kimlik)
}

/**
 * Menü satırının adresi: kuruluysa gerçek sayfa, değilse iskelet sayfası. Ölçüm tabanında (`PANEL_OLCUM_KOKU`) kurulu sayfalar
 * ölçüm kapsamı dışıdır (örnek veriyle çizilmez): her satır iskelet adresine gider.
 */
export function sayfaAdresi(dil: Dil, kimlik: PlanSayfaKimligi, taban: string = PANEL_KOKU): string {
  if (taban !== PANEL_KOKU) return tabanAdresi(taban, dil, PLAN_YOLU, kimlik)
  const kurulu = KURULU_SAYFALAR[kimlik]
  return kurulu === undefined ? panelAdresi(dil, PLAN_YOLU, kimlik) : panelAdresi(dil, kurulu)
}
