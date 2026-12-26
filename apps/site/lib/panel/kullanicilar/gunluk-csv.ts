import { csvUret } from '@/lib/panel/liste/disa-aktar'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { MotorSutunu } from '@/lib/panel/liste/tipler'

import { gunlukZamani, kisaKimlik } from './gunluk-gorunum'
import { GUNLUK_TABLOLARI, UUID, type GunlukDegeri, type GunlukDegisimi, type GunlukKaydi } from './gunluk-okuma'

/**
 * İşlem günlüğü CSV'si (STS-138). Ad, e-posta, IP ve tam kimlik İÇERMEZ (kısa kimlik zaman damgasıyla birlikte takma adlı veridir; bu yüzden dışa aktarım izlenir) ve sütunlar SABİTTİR; ekrandaki tablonun düz metin karşılığıdır, ekrandan FARKLARI şunlardır:
 *  - Kim: ad ya da e-posta YAZILMAZ; kimliğin ilk sekiz karakteri ya da "Bilinmiyor". Ad haritası (`adlar`) bu işleve HİÇ verilmez: sızması için yol yoktur.
 *  - Kayıt: okunur tablo adı + (satır kimliği UUID ise) ilk sekiz karakteri; tam kimlik hiçbir hücrede yoktur.
 *  - Eski → yeni: YALNIZ yetki tablolarında ve `gunluk-okuma.ts`'in izinli alan/değer kümesinden gelen değerler (kümeye girmeyen değer "gizlendi"); `rol_id` değeri
 *    UUID olduğundan kısaltılır. Öteki tablolarda değer YAZILMAZ, yalnız işlemin türü (oluşturdu / değiştirdi / sildi).
 * Biçim ortak `csvUret`'indir (UTF-8 BOM, `;`, CRLF, her hücre tırnaklı, `=+-@` önek koruması): bu dosya hücre metnini üretir, kaçışı üretmez.
 * Sözlük bilmez: başlıklar ve ad çözücüler çağıranın verdiği hazır metinlerdir (`GunlukCsvMetni`).
 */
export interface GunlukCsvMetni {
  readonly tarih: string
  readonly kim: string
  readonly kayit: string
  readonly islem: string
  readonly degisim: string
  readonly bilinmiyor: string
  readonly gizlendi: string
  /** Eylem kodunun okunur adı; eylem yoksa "—", tanınmayan eylem "Diğer" (ham kod yazılmaz). */
  readonly islemAdi: (eylem: string | null) => string
  /** Tanınan yetki tablolarının okunur adı; tanınmayan teknik ad ham kalır, yoksa "—". */
  readonly tabloAdi: (tablo: string | null) => string
  /** Yetki tablosu dışı satırın işlem TÜRÜ (oluşturdu / değiştirdi / sildi); İşlem sütunuyla aynıysa ya da bilinmiyorsa `null`. */
  readonly turAdi: (eylem: string | null, islem: string) => string | null
  readonly rolAdi: (kod: string) => string
  readonly alanAdi: (alan: string) => string
}

const TIRE = '—'

function degerYazisi(metin: GunlukCsvMetni, alan: GunlukDegisimi['alan'], deger: GunlukDegeri): string {
  if (deger === null) return TIRE
  if (typeof deger !== 'string') return metin.gizlendi
  if (alan === 'role' || alan === 'rol') return metin.rolAdi(deger)
  if (alan === 'alan') return metin.alanAdi(deger)
  if (alan === 'rol_id') return kisaKimlik(deger)
  return deger
}

const yetkiTablosuMu = (tablo: string | null): boolean => tablo !== null && (GUNLUK_TABLOLARI as readonly string[]).includes(tablo)

/** Tek satırın "Eski → yeni" hücresi: yetki tablosunda değişimler, öteki tablolarda yalnız işlem türü (yoksa boş). */
export function degisimHucresi(metin: GunlukCsvMetni, k: GunlukKaydi): string {
  if (yetkiTablosuMu(k.tablo)) return k.degisimler.map((d) => `${d.alan}: ${degerYazisi(metin, d.alan, d.eski)} → ${degerYazisi(metin, d.alan, d.yeni)}`).join(' · ')
  return metin.turAdi(k.eylem, metin.islemAdi(k.eylem)) ?? ''
}

function gunlukSutunlari(metin: GunlukCsvMetni): readonly MotorSutunu<GunlukKaydi>[] {
  return [
    { id: 'tarih', ad: metin.tarih, metin: (k) => gunlukZamani(k.at) },
    // Kim: yalnız UUID biçimli kimliğin ilk sekiz karakteri; UUID olmayan ya da boş değer "Bilinmiyor" (serbest metin hücreye giremez).
    { id: 'kim', ad: metin.kim, metin: (k) => (k.actor !== null && UUID.test(k.actor) ? kisaKimlik(k.actor) : metin.bilinmiyor) },
    { id: 'kayit', ad: metin.kayit, metin: (k) => (k.satir === null ? metin.tabloAdi(k.tablo) : `${metin.tabloAdi(k.tablo)} · ${kisaKimlik(k.satir)}`) },
    { id: 'islem', ad: metin.islem, metin: (k) => metin.islemAdi(k.eylem) },
    { id: 'degisim', ad: metin.degisim, metin: (k) => degisimHucresi(metin, k) },
  ]
}

export function gunlukCsv(kayitlar: readonly GunlukKaydi[], metin: GunlukCsvMetni, dil: ListeDili): string {
  return csvUret(gunlukSutunlari(metin), kayitlar, dil)
}
