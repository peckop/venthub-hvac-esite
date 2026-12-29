import { csvUret } from '@/lib/panel/liste/disa-aktar'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { MotorSutunu } from '@/lib/panel/liste/tipler'
import { panelTarih } from '@/lib/panel/tarih'

import type { UiDurum } from './durum'
import { revizyonEtiketi, tutarYazisi } from './gorunum'
import type { TeklifKaydi } from './okuma'

/**
 * Teklif listesi CSV'si (STS-141). Kolonlar SABİTTİR: Numara, Revizyon, Müşteri, Durum, Tutar (KDV dahil), Vergisiz tutar (KDV hariç), Para birimi, Geçerlilik, Tarih.
 * KİŞİSEL VERİ: dosyadaki tek kişisel veri alanı MÜŞTERİ ADIDIR. İletişim e-postası ve telefonu okuma katmanında hiç seçilmez, dolayısıyla dosyaya giremez.
 * Dosyanın SONUNA, kişisel veri içerdiğini söyleyen tek satırlık not eklenir (çağıranın verdiği sözlük metni). Biçim ortak `csvUret`'indir (UTF-8 BOM, `;`, CRLF,
 * her hücre tırnaklı, `=+-@` önek koruması); not satırı da aynı kuralla yazılır.
 */
export interface TeklifCsvMetni {
  readonly no: string
  readonly revizyon: string
  readonly musteri: string
  readonly durum: string
  readonly genel: string
  readonly vergisiz: string
  readonly para: string
  readonly gecerlilik: string
  readonly tarih: string
  /** Dosya sonundaki kişisel veri notu. */
  readonly kvkkNotu: string
  readonly durumAdi: (d: UiDurum) => string
}

function sutunlar(metin: TeklifCsvMetni, dil: ListeDili): readonly MotorSutunu<TeklifKaydi>[] {
  const yerel = dil === 'en' ? 'en-GB' : 'tr-TR'
  // Para birimi ayrı sütundadır; tutar hücresi yalnız sayıdır (boşsa "—" yerine boş bırakılır: hesap tablosu boş hücreyi sayı sanmaz).
  const sayi = (n: number | null): string => (n === null ? '' : tutarYazisi(n, null, yerel))
  return [
    { id: 'no', ad: metin.no, metin: (t) => t.no ?? '' },
    { id: 'revizyon', ad: metin.revizyon, metin: (t) => revizyonEtiketi(t.revizyon) },
    { id: 'musteri', ad: metin.musteri, metin: (t) => t.musteri },
    { id: 'durum', ad: metin.durum, metin: (t) => metin.durumAdi(t.durum) },
    { id: 'genel', ad: metin.genel, hiza: 'sag', metin: (t) => sayi(t.genel) },
    { id: 'vergisiz', ad: metin.vergisiz, hiza: 'sag', metin: (t) => sayi(t.vergisiz) },
    { id: 'para', ad: metin.para, metin: (t) => t.para ?? '' },
    { id: 'gecerlilik', ad: metin.gecerlilik, metin: (t) => (t.gecerlilik === null ? '' : panelTarih(t.gecerlilik)) },
    { id: 'tarih', ad: metin.tarih, metin: (t) => panelTarih(t.olusturma) },
  ]
}

export function teklifCsv(kayitlar: readonly TeklifKaydi[], metin: TeklifCsvMetni, dil: ListeDili): string {
  const govde = csvUret(sutunlar(metin, dil), kayitlar, dil)
  const not = `"${metin.kvkkNotu.replace(/"/g, '""')}"`
  return `${govde}${not}\r\n`
}
