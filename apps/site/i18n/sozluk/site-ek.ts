/**
 * Yeni sitenin KENDİ metinleri (ALT-261 Dalga 0, TSR-104): elle yazılır, üretilmez.
 *
 * Neden ayrı dosya: `tr.ts` ve `en.ts` ÜRETİLMİŞTİR (`scripts/sozluk-birlestir.mjs`, prototip sözlüklerinden). Elle
 * düzenlenmez: yeniden üretimde ezilir ve `kaynak-ozeti.json` sha256'sı tutmadığı için kapı kırmızı olur. Prototipte
 * bulunmayan, yalnız yeni sitenin yüzeylerine ait metin üretilmiş dosyaya giremez; buraya girer. `sozluk(dil)` ikisini
 * birleştirir (`i18n/index.ts`). Plan §2.7 tek `tr.json` + `en.json` yazar; bu ek, o tek sözlüğün üretilmeyen kısmıdır,
 * kullanıcı için ikisi tek sözlük gibi okunur.
 *
 * Kurallar (ölçen test: `i18n/site-ek.test.ts`):
 *  1. Anahtar üretilmiş sözlükte BULUNAMAZ. Çakışma derleme zamanında (`SITE_EK_CAKISMASI`) ve testte kırmızıdır;
 *     üretilmiş değer sessizce ezilmez.
 *  2. TR ve EN anahtar kümeleri eşit (derleme zamanı mührü `SITE_EK_PARITESI` ve test); boş ya da yalnız-boşluk değer yok.
 *  3. Önce üretilmiş sözlükte aranır: metin prototipte varsa orada durur ve çağıran o anahtara bağlanır; burada YALNIZ
 *     prototipte karşılığı olmayan metin durur. Ölçü: ek değer, üretilmiş sözlükte AYNI DİLDE başka bir anahtarın değeriyle
 *     aynıysa test kırmızıdır (ilk sürümde yedi kabuk metninin beşi böyle yinelenmişti: `pn.menu`, `pn.menu-kisa`,
 *     `pn.icerige-gec`, `tx.e_konumN`, `f.dil`; kabuk onlara bağlandı).
 *  4. Anahtarın öneki sahibi yüzeydir: `kabuk.*` (SiteShell ve PanelShell, tek kaynak `components/kabuk/metin.ts`).
 *     İstisna, adıyla: `js.esles-onay` ve `js.esles-onayla` DS kabuğunundur (`components/ds/shell/SiteShell.tsx`, telefonla
 *     tarama eşleşme onayı; TSR-105, I18-7). Sahipliği `i18n/site-ek.test.ts` `DS_SHELL_EKTE` listesi ve kaynakta kullanım
 *     ölçümüyle tutulur; öksüz kalırsa test kırmızıdır. `cerez.*` çerez bandınındır (`components/kabuk/cerez-bandi.tsx`,
 *     `CEREZ_EKTE` listesi).
 */

/** Kabuğun prototipte karşılığı olmayan iki erişilebilir adı (gezinme ve araç grubu). Kalan beşi `KABUK_ANAHTARLARI`'nda mevcut anahtara bağlı. */
export const trEk = {
  'kabuk.vitrinGezinme': 'Ana gezinme',
  'kabuk.panelAraclar': 'Araçlar',
  // Telefonla tarama eşleşme onayı (SiteShell, ?tara=1&es=...): kullanıcı onaylamadan kamera ve eşleşme başlamaz (TSR-105, I18-7).
  'js.esles-onay': 'Bu bağlantı telefonunuzun kamerasını bir eşleşme kanalına bağlamak istiyor. Yalnız bağlantıyı siz başlattıysanız devam edin.',
  'js.esles-onayla': 'Taramayı başlat',
  // Çerez bandı (TSR-105 Dalga 1): grup adları; açıklama metinleri mevzuat onayı bekliyor.
  'cerez.analitik': 'Analitik',
  'cerez.pazarlama': 'Pazarlama',
  'cerez.taslak-aciklama': 'TASLAK: Mevzuat metni bekleniyor',
  // Hesabım servisleri (lib/hesap/ortak.ts, STS-28): kullanıcı başına üst sınır (adres 50, fatura profili 20) ya da yazma hız sınırı.
  'hesap.hata.sinir_asildi':
    'Kayıt sınırına ulaştınız ya da kısa sürede çok fazla işlem yaptınız. Kullanmadığınız kayıtları silin ya da biraz sonra tekrar deneyin.',
} as const satisfies Readonly<Record<string, string>>

export const enEk = {
  'kabuk.vitrinGezinme': 'Main navigation',
  'kabuk.panelAraclar': 'Tools',
  'js.esles-onay': 'This link wants to connect your phone camera to a pairing channel. Continue only if you started it yourself.',
  'js.esles-onayla': 'Start scan',
  'cerez.analitik': 'Analytics',
  'cerez.pazarlama': 'Marketing',
  'cerez.taslak-aciklama': 'DRAFT: legal text pending',
  'hesap.hata.sinir_asildi':
    'You have reached the record limit or made too many changes in a short time. Delete records you no longer use, or try again shortly.',
} as const satisfies Readonly<Record<string, string>>
