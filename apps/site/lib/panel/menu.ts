import type { PanelMenuOge, PanelModulKaydi } from '@/components/kabuk'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { AYAR_YOLU, ayarAdresi, KURULU_SAYFALAR, PANEL_KOKU, sayfaAdresi, tabanAdresi } from './adres'
import { AYARLAR_GENEL, PANEL_MENUSU, yakindaToplu, type PlanSayfaKimligi, type SayfaModulKimligi } from './modul-plan'

/** Masa (panel girişi) modül kimliği: `secili` bu kimlikle gelir (`seciliKimlik`). */
export const MASA_KIMLIGI = 'masa'

/** Ayarlar kabuk satırı kimliği (şeridin dibinde modül; menüsü ayar sayfalarıdır). */
export const AYARLAR_KIMLIGI = 'ayarlar'

/** Masa'nın adı: prototipte ana ekranın konum adı (`go.konum-a`). */
const MASA_ADI_ANAHTARI = 'go.konum-a'

/**
 * Şerit kümeleri (prototip `moduller.js` `KUME`, satır 38): iş akışı, ortak kayıtlar, finans, site. Kümeler arasında ince çizgi (`ayrac`):
 * bir modülün kümesi PANEL_MENUSU'ndaki bir önceki modülünkinden farklıysa çizgi o modülden önce çizilir (prototip `ayrac: i > 0 && KUME[m.id] !== KUME[gorunen[i-1].id]`).
 */
const KUME: Readonly<Record<SayfaModulKimligi, string>> = { satis: 'is', satinalma: 'is', stok: 'is', uretim: 'is', servis: 'is', cari: 'kayit', katalog: 'kayit', muhasebe: 'finans', magaza: 'site' }

/** Ayarlar şeridinde Kullanıcılar satırının adı (prototip `A('pn.kullanicilar-roller')`); öteki satırlar `pn.<kimlik>`. */
const AD_ANAHTARI_ISTISNASI: Readonly<Partial<Record<PlanSayfaKimligi, string>>> = { kullanicilar: 'pn.kullanicilar-roller' }

/** Modülün Ayarlar grubu mu (prototip `moduller.js` satır 78: `/^g-.*ayar/`; grup kimliği `pn.` önekiyle yazılıdır). */
const AYAR_GRUBU = /^pn\.g-.*ayar/

/**
 * Panel modül menüsü (SUNUCU): prototip `moduller.js`'in modül sırası (`SIRA`) ve grup sırasıyla, planlanan ve kurulu bütün sayfalar. Kurulu sayfalar (bugün
 * `talepler`, `urunler`, ...) gerçek rotaya gider; kurulmamış her satır `plan` etiketlidir ve `/panel/plan/<kimlik>` iskeletine açılır.
 * Adlar sözlükten (`pn.g-*` modül ve ara başlık, `pn.<kimlik>` sayfa); anahtar sözlükte yoksa anahtarın kendisi görünür.
 * Ölçüm yolu (TSR-257 ek): `taban` = `panel-olcum` ise bütün bağlantılar o köke gider; varsayılan çıktı değişmez.
 * Yetkiye göre süzme Dalga 2'dir: prototipte görünme koşulu rol ∩ abonelik ile modül, bölüm yetkisiyle satır, yalnız yöneticide plan satırı demektir
 * (`moduller.js` 40, 60-67); panel kapısından geçen herkes bugün yönetici gibi tüm listeyi görür (M12'ye kadar).
 */
export function panelModulleri(dil: Dil, taban: string = PANEL_KOKU): PanelModulKaydi[] {
  const kaynak: Readonly<Record<string, string>> = sozluk(dil)
  const ad = (anahtar: string) => kaynak[anahtar] ?? anahtar
  const sayfa = (kimlik: PlanSayfaKimligi): PanelMenuOge => ({
    id: kimlik,
    ad: ad(AD_ANAHTARI_ISTISNASI[kimlik] ?? `pn.${kimlik}`),
    href: sayfaAdresi(dil, kimlik, taban),
    ...(KURULU_SAYFALAR[kimlik] === undefined ? { plan: true } : {}),
  })
  const ayarlarHref = taban === PANEL_KOKU ? ayarAdresi(dil, 'firma') : tabanAdresi(taban, dil, AYAR_YOLU, 'firma')
  // Ayarlar şeridi (prototip satır 77-79): ilk grup Firma (Firma bilgileri ... Kullanıcılar ve roller), sonra her modülün kendi Ayarlar grubu (modül adıyla ara başlık).
  // Liste modül menülerinden TÜRER: ayrı kopya veri yoktur. Ayar yedeği satırları (indir, yükle; prototip 81) HENÜZ YOKTUR: "yükle" yalnız `super_admin`'e görünür (hedef `ayarlar/ortak-listeler?bolum=yedek`) ve bu menü rolsüz kurulur (Dalga 2), yani satır herkese çıkardı; rol bilgisi menüye verilince eklenir (`pn.ayar-yukle` sözlükte VAR).
  const ayarMenusu: PanelMenuOge[] = [
    { id: 'ag-firma', ad: ad('pn.ag-firma'), alti: AYARLAR_GENEL.map(sayfa) },
    // Prototipte `ayarGrup`, `yakindaTopla`dan SONRA türer: iskelete düşen Ayarlar maddesi (Üretim ayarları) Yakında'ya gider, şeritte görünmez.
    ...PANEL_MENUSU.flatMap((modul) =>
      yakindaToplu(modul.gruplar)
        .filter((grup) => AYAR_GRUBU.test(grup.baslik))
        .map((grup): PanelMenuOge => ({ id: `ag-${modul.kimlik}`, ad: ad(modul.ad), alti: grup.sayfalar.map(sayfa) })),
    ),
  ]
  return [
    { id: MASA_KIMLIGI, ad: ad(MASA_ADI_ANAHTARI), ana: true, href: tabanAdresi(taban, dil) },
    ...PANEL_MENUSU.map((modul, sira): PanelModulKaydi => {
      const onceki = sira > 0 ? PANEL_MENUSU[sira - 1] : undefined
      return {
        id: modul.kimlik,
        ad: ad(modul.ad),
        menu: yakindaToplu(modul.gruplar).map((grup) => ({ id: grup.baslik, ad: ad(grup.baslik), alti: grup.sayfalar.map(sayfa) })),
        ...(onceki !== undefined && KUME[modul.kimlik] !== KUME[onceki.kimlik] ? { ayrac: true } : {}),
      }
    }),
    // Ayarlar: şeridin dibinde (prototip `ayarlar`, `alt: true`); simgesi menüsünü açar, başka modüldeyken ilk ayar sayfasına (Firma bilgileri) götürür (`href`).
    { id: AYARLAR_KIMLIGI, ad: ad('pn.ayarlar'), alt: true, href: ayarlarHref, menu: ayarMenusu },
  ]
}
