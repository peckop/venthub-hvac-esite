import type { PanelMenuOge, PanelModulKaydi } from '@/components/kabuk'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { AYAR_YOLU, ayarAdresi, KURULU_SAYFALAR, PANEL_KOKU, sayfaAdresi, tabanAdresi } from './adres'
import { PANEL_MENUSU, type PlanSayfaKimligi } from './modul-plan'

/** Masa (panel girişi) modül kimliği: `secili` bu kimlikle gelir (`seciliKimlik`). */
export const MASA_KIMLIGI = 'masa'

/** Ayarlar kabuk satırı kimliği (tek satır, modül değil). */
export const AYARLAR_KIMLIGI = 'ayarlar'

/** Masa'nın adı: prototipte ana ekranın konum adı (`go.konum-a`). */
const MASA_ADI_ANAHTARI = 'go.konum-a'

/**
 * Panel modül menüsü (SUNUCU): prototipteki modül ve grup sırasıyla, 58 planlanan sayfanın hepsi. Kurulu sayfalar (bugün
 * `talepler`) gerçek rotaya gider; kurulmamış her satır `plan` etiketlidir ve `/panel/plan/<kimlik>` iskeletine açılır.
 * Adlar sözlükten (`pn.g-*` modül ve ara başlık, `pn.<kimlik>` sayfa); anahtar sözlükte yoksa anahtarın kendisi görünür.
 * Ölçüm yolu (TSR-257 ek): `taban` = `panel-olcum` ise bütün bağlantılar o köke gider; varsayılan çıktı değişmez.
 * Yetkiye göre süzme Dalga 2'dir (M12'ye kadar panel kapısından geçen herkes tüm listeyi görür; `PanelModul` başı).
 */
export function panelModulleri(dil: Dil, taban: string = PANEL_KOKU): PanelModulKaydi[] {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const ad = (anahtar: string) => kaynak[anahtar] ?? anahtar
  const sayfa = (kimlik: PlanSayfaKimligi): PanelMenuOge => ({
    id: kimlik,
    ad: ad(`pn.${kimlik}`),
    href: sayfaAdresi(dil, kimlik, taban),
    ...(KURULU_SAYFALAR[kimlik] === undefined ? { plan: true } : {}),
  })
  return [
    { id: MASA_KIMLIGI, ad: ad(MASA_ADI_ANAHTARI), ana: true, href: tabanAdresi(taban, dil) },
    ...PANEL_MENUSU.map((modul) => ({
      id: modul.kimlik,
      ad: ad(modul.ad),
      menu: modul.gruplar.map((grup) => ({ id: grup.baslik, ad: ad(grup.baslik), alti: grup.sayfalar.map(sayfa) })),
    })),
    // Ayarlar: kabuk menüsünde TEK satır, şeridin dibinde (prototip moduller.js `ayarlar`, `alt: true`); ilk açık ayar sayfasına gider.
    // Ayar sayfalarında ikinci bir ayar ağacı yoktur; Satış › Ayarlar grubuna Firma satırı eklenmez.
    { id: AYARLAR_KIMLIGI, ad: ad('pn.ayarlar'), alt: true, href: taban === PANEL_KOKU ? ayarAdresi(dil, 'firma') : tabanAdresi(taban, dil, AYAR_YOLU, 'firma') },
  ]
}
