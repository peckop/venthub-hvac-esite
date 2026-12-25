import { csvUret } from '@/lib/panel/liste/disa-aktar'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { MotorSutunu } from '@/lib/panel/liste/tipler'
import { panelTarih } from '@/lib/panel/tarih'

import type { KullaniciKaydi } from './okuma'

/**
 * Kullanıcı CSV'si (STS-126). Kolonlar SABİTTİR ve yalnız dörttür: Ad, E-posta, Rol, Kayıt tarihi. Telefon, kimlik (id) ve başka hiçbir alan yoktur:
 * sütun tanımı kayıttan yalnız bu dört değeri okur, kayıtta fazladan alan olsa bile dosyaya girmez. Biçim ortak `csvUret`'indir (UTF-8 BOM, `;`, CRLF,
 * her hücre tırnaklı, `=+-@` önek koruması). Başlıklar ve rol adları çağıranın sözlükten verdiği hazır metinlerdir.
 */
export interface DisaAktarMetni {
  readonly ad: string
  readonly eposta: string
  readonly rol: string
  readonly kayit: string
  readonly rolAdi: (kod: string) => string
}

export function kullaniciCsv(kayitlar: readonly KullaniciKaydi[], metin: DisaAktarMetni, dil: ListeDili): string {
  const sutunlar: readonly MotorSutunu<KullaniciKaydi>[] = [
    { id: 'ad', ad: metin.ad, metin: (k) => k.ad ?? '' },
    { id: 'eposta', ad: metin.eposta, metin: (k) => k.eposta ?? '' },
    { id: 'rol', ad: metin.rol, metin: (k) => metin.rolAdi(k.rol) },
    { id: 'kayit', ad: metin.kayit, metin: (k) => panelTarih(k.kayit) },
  ]
  return csvUret(sutunlar, kayitlar, dil)
}
