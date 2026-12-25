/**
 * Adres parçası (slug) üretimi (TSR-260 PR2, HL-5): `ad_tr`/`ad_en` → `^[a-z0-9]+(-[a-z0-9]+)*$`. Türkçe harfler ASCII karşılığına, kalan her
 * ASCII dışı ya da harf-rakam olmayan dizi tek tireye iner. Boş sonuç `''` döner (çağıran bunu "ad geçersiz" sayar; adres uydurulmaz).
 * Yayındaki satırın slug'ı değiştirilemez (M1 (C)); bu işlev yalnız YENİ satırda ve boştan doldurmada kullanılır.
 */
export const SLUG_BICIMI = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const SLUG_EN_UZUN = 200

const TR_HARITA: Readonly<Record<string, string>> = { ı: 'i', İ: 'i', ş: 's', Ş: 's', ğ: 'g', Ğ: 'g', ü: 'u', Ü: 'u', ö: 'o', Ö: 'o', ç: 'c', Ç: 'c' }

export function slugUret(ad: string): string {
  const harita = Array.from(ad, (c) => TR_HARITA[c] ?? c).join('')
  const sade = harita
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const kesik = sade.length > SLUG_EN_UZUN ? sade.slice(0, SLUG_EN_UZUN).replace(/-+$/g, '') : sade
  return SLUG_BICIMI.test(kesik) ? kesik : ''
}
