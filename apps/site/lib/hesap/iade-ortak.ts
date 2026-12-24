/**
 * İade kaydının SAF kuralları (ALT-409 ekran PR'ı, şartname TSR-255 IM-2, IM-3, IM-4; karar E0): durumdan adım ve grup, talep numarası,
 * açıklamanın başına yazılan "Ürün: <ad> × <miktar>" satırı ve neden kodları. Supabase'e, Next'e ve sözlüğe bağlı DEĞİLDİR: hem servis
 * (`iade.ts`, `iade-islemleri.ts`) hem ekran (`components/hesap/iade-servis*.tsx`) aynı kuralı buradan alır; kural tek yerde yazılıdır.
 *
 * DURUM (kural 11: yalnız DB, yönetici ya da Edge yazar; istemci okur): `venthub_returns.status` değerleri `requested`, `approved`,
 * `in_transit`, `received`, `refunded`, `rejected`, `cancelled`. Eşleme (OPS kararı, 24 Aralık) AŞAMA ve GRUP için tek tablodur:
 *   requested                          → adım 1 Alındı       · grup Açık
 *   approved, in_transit, received     → adım 2 İnceleniyor  · grup Açık
 *   refunded                           → adım 3 Sonuçlandı   · grup Çözüldü
 *   rejected, cancelled                → adım 3 Sonuçlandı   · grup Kapandı
 * Bilinmeyen bir durum kodu: adım YOK (null; çizelgede hiçbir adım "şimdi" olmaz) ama grup Açık ("kalanı Açık", karar E0): kapanış
 * varsayılmaz, kayıt bekleyen sayılır ve görünür kalır.
 */

/** İade nedenleri: DB'de CHECK yok (serbest metin), ekran bu altı sabit kodu yazar; metin sözlük anahtarıyla eşlenir (`iade-servis-ortak.ts`). */
export const IADE_NEDEN_KODLARI = ['hasarli', 'yanlis-urun', 'eksik-parca', 'arizali', 'vazgectim', 'diger'] as const
export type IadeNedenKodu = (typeof IADE_NEDEN_KODLARI)[number]

/** Kullanıcının açıklaması için üst sınır (ürün satırı bunun dışındadır). Sunucu eylemi ve servis aynı sınırı uygular. */
export const IADE_ACIKLAMA_UST_SINIRI = 1000

/** Ürün adının açıklama satırına yazılan en çok uzunluğu (tek satır; uzun ad kırpılır). */
export const IADE_URUN_AD_UST_SINIRI = 120

/** Aşama çubuğu: iade üç adımdır. */
export const IADE_ADIM_SAYISI = 3
export type IadeAdimi = 1 | 2 | 3

export type IadeGrubu = 'acik' | 'cozuldu' | 'kapandi'

/** Grupların ekran sırası (şartname IS-7). */
export const IADE_GRUPLARI: readonly IadeGrubu[] = ['acik', 'cozuldu', 'kapandi']

/** Durum kodundan aşama adımı; bilinmeyen kod `null`. */
export function iadeAdimi(durum: string): IadeAdimi | null {
  switch (durum) {
    case 'requested':
      return 1
    case 'approved':
    case 'in_transit':
    case 'received':
      return 2
    case 'refunded':
    case 'rejected':
    case 'cancelled':
      return 3
    default:
      return null
  }
}

/** Durum kodundan grup: refunded Çözüldü; rejected ve cancelled Kapandı; kalanı (bilinmeyen dahil) Açık. */
export function iadeGrubu(durum: string): IadeGrubu {
  if (durum === 'refunded') return 'cozuldu'
  if (durum === 'rejected' || durum === 'cancelled') return 'kapandi'
  return 'acik'
}

/** Durum kodunun sözlük anahtarı (ekranda "Durum" metni); bilinmeyen kodda `null` (ham DB değeri ekrana yazılmaz). */
export function iadeDurumAnahtari(durum: string): string | null {
  switch (durum) {
    case 'requested':
      return 'isv.a-alindi'
    case 'approved':
    case 'in_transit':
    case 'received':
      return 'isv.a-inceleniyor'
    case 'refunded':
      return 'isv.g-cozuldu'
    case 'rejected':
      return 'tl.d-reddedildi'
    case 'cancelled':
      return 'bl.d-iptal'
    default:
      return null
  }
}

/**
 * Talep numarası (YALNIZ GÖSTERİM, sorgu anahtarı değildir; kayıt kimliği tam uuid kalır): "TL" + açılış yılı + kimliğin SON 6 hanesi
 * büyük harf (prototip biçimi, karar E0). Yıl İstanbul saatiyle okunur (yılbaşı gecesi sunucu saatinden bağımsız). Tarih okunamazsa
 * yıl atılır ("TL" + 6 hane).
 */
export function iadeTalepNo(id: string, olusturma: string): string {
  const son = id.slice(-6).toUpperCase()
  const an = new Date(olusturma)
  if (Number.isNaN(an.getTime())) return `TL${son}`
  const yil = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Istanbul', year: 'numeric' }).format(an)
  return `TL${yil}${son}`
}

const AYIRAC = ' × '
const ONEK = 'Ürün: '

/**
 * Açıklamanın BAŞINA yazılan sabit biçimli TEK satır: `Ürün: <ad> × <miktar>` (iade tablosunda ürün ve miktar kolonu yok; kolonlar ALT-410).
 * Ad tek satırdır: satır sonu ve ardışık boşluk tek boşluğa iner, `IADE_URUN_AD_UST_SINIRI`'nda kırpılır. Miktar tam sayı olmalıdır
 * (çağıran doğrular; burada yazılan sayı dizesidir).
 */
export function iadeUrunSatiri(ad: string, miktar: number): string {
  return `${ONEK}${iadeUrunAdi(ad)}${AYIRAC}${miktar}`
}

/** Ürün satırına yazılan ad (tek satır, kırpılmış). Açık talep denetimi kalem eşlemesini bu adla yapar (kalem kimliği kolonu yok, ALT-410). */
export function iadeUrunAdi(ad: string): string {
  return ad.replace(/\s+/g, ' ').trim().slice(0, IADE_URUN_AD_UST_SINIRI).trim()
}

/** Kaydedilecek açıklama: ürün satırı, boş satır, kullanıcının açıklaması; kullanıcı açıklaması boşsa yalnız ürün satırı. */
export function iadeAciklamasi(urunSatiri: string, kullaniciAciklamasi: string | null | undefined): string {
  const not = kullaniciAciklamasi?.trim() ?? ''
  return not === '' ? urunSatiri : `${urunSatiri}\n\n${not}`
}

export interface IadeAciklamasi {
  /** Ürün satırından ad; satır yoksa ya da biçim tutmuyorsa `null`. */
  urun: string | null
  /** Ürün satırından miktar (tam sayı ≥ 1); okunamazsa `null`. */
  miktar: number | null
  /** Kullanıcının yazdığı kısım; yoksa `null`. Ürün satırı tanınmazsa bütün metin buraya düşer. */
  not: string | null
}

/** `iadeAciklamasi`nın tersi. Eski kayıtlar ve elle yazılmış açıklamalar için güvenlidir: tanınmayan biçim bütünüyle `not` olur. */
export function iadeAciklamasiniCoz(aciklama: string | null): IadeAciklamasi {
  if (aciklama === null || aciklama.trim() === '') return { urun: null, miktar: null, not: null }
  const metin = aciklama.replace(/\r\n/g, '\n')
  const satirSonu = metin.indexOf('\n')
  const ilk = satirSonu === -1 ? metin : metin.slice(0, satirSonu)
  const kalan = satirSonu === -1 ? '' : metin.slice(satirSonu).trim()
  if (ilk.startsWith(ONEK)) {
    const govde = ilk.slice(ONEK.length)
    const ayirac = govde.lastIndexOf(AYIRAC)
    if (ayirac > 0) {
      const sayi = govde.slice(ayirac + AYIRAC.length)
      if (/^\d+$/.test(sayi) && Number(sayi) >= 1) {
        return { urun: govde.slice(0, ayirac), miktar: Number(sayi), not: kalan === '' ? null : kalan }
      }
    }
  }
  return { urun: null, miktar: null, not: metin.trim() }
}
