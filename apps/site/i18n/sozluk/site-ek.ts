/**
 * Yeni sitenin KENDİ metinleri (ALT-261 Dalga 0, TSR-104): elle yazılır, üretilmez.
 *
 * Neden ayrı dosya: `tr.ts` ve `en.ts` ÜRETİLMİŞTİR (`scripts/sozluk-birlestir.mjs`, prototip sözlüklerinden). Elle
 * düzenlenmez: yeniden üretimde ezilir ve `kaynak-ozeti.json` sha256'sı tutmadığı için kapı kırmızı olur. Prototipte
 * bulunmayan, yalnız yeni sitenin yüzeylerine ait metin (kabuğun erişilebilir adları gibi) üretilmiş dosyaya giremez;
 * buraya girer. `sozluk(dil)` ikisini birleştirir (`i18n/index.ts`). Plan §2.7 tek `tr.json` + `en.json` yazar; bu ek,
 * o tek sözlüğün üretilmeyen kısmıdır, kullanıcı için ikisi tek sözlük gibi okunur.
 *
 * Kurallar (ölçen test: `i18n/site-ek.test.ts`):
 *  - Anahtar üretilmiş sözlükte BULUNAMAZ. Çakışma derleme zamanında (`SITE_EK_CAKISMASI`) ve testte kırmızıdır;
 *    üretilmiş değer sessizce ezilmez.
 *  - TR ve EN anahtar kümeleri eşit (derleme zamanı mührü `SITE_EK_PARITESI` ve test); boş ya da yalnız-boşluk değer yok.
 *  - Önce üretilmiş sözlükte aranır: metin prototipte varsa orada durur, burada yalnız onda olmayan metin durur.
 *  - Anahtarın öneki sahibi yüzeydir: `kabuk.*` (SiteShell ve PanelShell, tek kaynak `components/kabuk/metin.ts`).
 */

/** Kabuk (SiteShell, PanelShell) erişilebilir adları ve atla bağlantısı: yedi anahtarın tamamı `KABUK_ANAHTARLARI`ndadır. */
export const trEk = {
  'kabuk.icerigeAtla': 'İçeriğe atla',
  'kabuk.menu': 'Menü',
  'kabuk.vitrinGezinme': 'Ana gezinme',
  'kabuk.dilSecici': 'Dil',
  'kabuk.panelGezinme': 'Panel menüsü',
  'kabuk.panelKirinti': 'Kırıntı',
  'kabuk.panelAraclar': 'Araçlar',
} as const satisfies Readonly<Record<string, string>>

export const enEk = {
  'kabuk.icerigeAtla': 'Skip to content',
  'kabuk.menu': 'Menu',
  'kabuk.vitrinGezinme': 'Main navigation',
  'kabuk.dilSecici': 'Language',
  'kabuk.panelGezinme': 'Panel menu',
  'kabuk.panelKirinti': 'Breadcrumb',
  'kabuk.panelAraclar': 'Tools',
} as const satisfies Readonly<Record<string, string>>
