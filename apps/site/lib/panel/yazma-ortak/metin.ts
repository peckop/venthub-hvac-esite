/**
 * Ortak yazma parçalarının (`NedenAlani`, `GecisDugmesi`) sözlük anahtarları (STS-115). Ekranın metin listesine yayılır; ekran çözdüğü sözlükten `yazmaMetni` ile
 * kısa adlı haritayı kurar (bileşenler sözlüğü bilmez). `mo.vazgec` üretilmiş "Vazgeç"tir; `sy.yenile` bu işte eklenen tek yeni ortak anahtardır.
 * Bu dosya `@/i18n` içe almaz: istemci bileşenlerinden de kullanılabilir.
 */
export const YAZMA_ANAHTARLARI = [
  'sy.neden',
  'sy.neden-yardim',
  'sy.neden-sayac',
  'sy.neden-zorunlu',
  'sy.neden-gecersiz',
  'sy.henuz-acik',
  'sy.onayla',
  'mo.vazgec',
  'sy.yenile',
  'sy.hata-eski',
  'sy.hata-yok',
  'sy.hata-yetkisiz',
  'sy.hata-gecis',
  'sy.hata-ag',
  'sy.hata-kayit',
  'sy.hata-dogrulama',
] as const

const KISA_AD: Readonly<Record<(typeof YAZMA_ANAHTARLARI)[number], string>> = {
  'sy.neden': 'neden',
  'sy.neden-yardim': 'neden-yardim',
  'sy.neden-sayac': 'neden-sayac',
  'sy.neden-zorunlu': 'neden-zorunlu',
  'sy.neden-gecersiz': 'neden-gecersiz',
  'sy.henuz-acik': 'henuz-acik',
  'sy.onayla': 'onayla',
  'mo.vazgec': 'vazgec',
  'sy.yenile': 'yenile',
  'sy.hata-eski': 'hata-eski',
  'sy.hata-yok': 'hata-yok',
  'sy.hata-yetkisiz': 'hata-yetkisiz',
  'sy.hata-gecis': 'hata-gecis',
  'sy.hata-ag': 'hata-ag',
  'sy.hata-kayit': 'hata-kayit',
  'sy.hata-dogrulama': 'hata-dogrulama',
}

/** Çözülmüş sözlükten (en azından `YAZMA_ANAHTARLARI`) bileşenlerin beklediği kısa adlı metin haritası. */
export function yazmaMetni(kaynak: Readonly<Record<string, string>>): Record<string, string> {
  const sonuc: Record<string, string> = {}
  for (const anahtar of YAZMA_ANAHTARLARI) sonuc[KISA_AD[anahtar]] = kaynak[anahtar] ?? ''
  return sonuc
}
