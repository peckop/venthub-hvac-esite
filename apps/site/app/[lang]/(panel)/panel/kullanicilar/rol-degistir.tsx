/**
 * Kullanıcı yazma hatalarının ortak metin çevirisi (STS-126, STS-135): hata KODU → görünen metin. Tek rol formu `rol-paneli.tsx`'tedir (eski satır içi form kalktı;
 * prototip hızlı bakışta rol formu taşımaz, "Rolü değiştir" çekmeceyi açar). Bu dosya `i18n` içe almaz: metin ekranın çözdüğü sözlükten prop olarak gelir.
 */
export interface HataMetinleri {
  readonly 'son-sahip': string
  readonly 'kendi-rol': string
  readonly sahip: string
  readonly yetkisiz: string
  readonly yok: string
  readonly ag: string
  readonly dogrulama: string
  readonly kayit: string
}

/** Hata kodu → görünen metin; bilinmeyen kod genel "kayıt yapılamadı"ya düşer. */
export function kullaniciHataMetni(kod: string, metin: HataMetinleri): string {
  switch (kod) {
    case 'son-sahip':
    case 'kendi-rol':
    case 'sahip':
    case 'yetkisiz':
    case 'yok':
    case 'ag':
    case 'dogrulama':
      return metin[kod]
    default:
      return metin.kayit
  }
}
