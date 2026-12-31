/**
 * Panel PAHALI sunucu eylemleri için KULLANICI anahtarlı oran sınırı ve eşzamanlılık kilidi (URN-437). Saf, DI'lı (saat enjekte edilir), DOM ve ağ yok.
 *
 * Neden ayrı modül: `lib/yetki/oran-siniri.ts` IP anahtarlı uç sınırıdır (herkese açık uçlar, Y25); panel eylemleri OTURUMLU kullanıcıdan gelir ve aynı ofis IP'sinin
 * arkasındaki kullanıcılar birbirinin hakkını yememeli. Anahtar = `kiraciId:aktorId`; İKİSİ DE doğrulanmış belirteçten gelir (`cagiranBilgisi`), istemciden asla.
 *
 * Kurallar:
 *  - Eylem SINIFI başına kayan pencere (`pencereMs` içinde en çok `azami` KABUL EDİLEN eylem). REDDEDİLEN istek sayaç TÜKETMEZ (saldırgan kendi kotasını değil, yalnız kendini kilitler).
 *  - EŞZAMANLILIK: aynı anahtardan (sınıf farkı gözetmeden) aynı anda en çok 1 pahalı eylem; ikincisi reddedilir. Kilit `finally` ile HER yolda (başarı, hata, fırlatma) bırakılır.
 *    İSTİSNA (URN-438): `kilitli: false` sınıf (`sayfa-oku`) kilidi NE bekler NE alır: sayfa gezintisi (sıralama, süzgeç, sayfa tıklaması; Suspense ve ön yükleme paralel GET) birbirini
 *    ve kilitli eylemleri engellemez; yalnız pencere sayacı vardır. Kilit kümesi ile pencere deposu sınıf başına ayrı anahtarlıdır (`anahtar|sinif`).
 *  - Sıra: kilit meşgul mü → pencere dolu mu → (kabul) sayaç + kilit → iş. Ret durumunda iş HİÇ çağrılmaz (okuma yok, iz yok).
 *  - Bellek üst sınırı: pencere deposu en çok `anahtarTavani` kayıt tutar; dolunca önce süresi dolanlar süpürülür, hâlâ doluysa en az yakın zamanda kabul edilen kayıt atılır (LRU; kilit kümesi etkilenmez).
 *
 * ÇOK ÖRNEK SINIRI: durum BELLEK İÇİDİR ve SÜREÇ BAŞINADIR. Barındırma tek kapsayıcıdır (`barindirma-standard`; Y25 ile aynı sınır): birden çok kopyaya ölçeklenirse her kopya kendi
 * sayacını tutar (etkin sınır kopya sayısı kadar gevşer) ve kilit kopyalar arası geçerli olmaz. Çok kopyaya geçildiğinde bu modülün deposu paylaşımlı depoya taşınmalıdır.
 */

export type PahaliEylemSinifi = 'kimlik' | 'disa-aktar' | 'sayfa-oku'

export interface SinifAyari {
  /** Pencere uzunluğu (ms). */
  readonly pencereMs: number
  /** Pencere içinde kabul edilen en çok eylem. */
  readonly azami: number
  /** Tek eşzamanlı eylem kilidi uygulanır mı (varsayılan `true`). `false`: kilidi ne bekler ne alır; yalnız pencere sayacı (URN-438). */
  readonly kilitli?: boolean
}

/**
 * Sınıf başına ayarlı sabitler. 60 sn / 10 eylem: bir kişi için bol (elle "hepsini seç" ve indirme tıklamaları), betikli taramaya karşı sıkı;
 * bu eylemlerin her biri 10.000 satıra kadar okur (kimlik) ya da dosya üretir ve iz yazar (dışa aktarma).
 */
export const SINIF_AYARLARI: Readonly<Record<PahaliEylemSinifi, SinifAyari>> = {
  kimlik: { pencereMs: 60_000, azami: 10 },
  'disa-aktar': { pencereMs: 60_000, azami: 10 },
  // Sayfa GET (Görseller, Ürün ilişkileri: her render tam tarama). Gezinti hızlı ve paralel olduğundan KİLİTSİZ; 60 sn / 120 kabul edilen okuma, insan gezintisine bol, betikli taramaya sınırlı.
  'sayfa-oku': { pencereMs: 60_000, azami: 120, kilitli: false },
}

/** Pencere deposundaki en çok kayıt (kullanıcı × sınıf). */
export const ANAHTAR_TAVANI = 5_000

export interface PahaliEylemSiniriAyari {
  readonly sinifAyarlari?: Readonly<Record<PahaliEylemSinifi, SinifAyari>>
  readonly anahtarTavani?: number
  /** Enjekte edilebilir saat (ms); sınavda sahte saat verilir. */
  readonly saat?: () => number
}

export interface CagiranAnahtari {
  readonly kiraciId: string | null
  readonly aktorId: string | null
}

/** İşe verilen, `null`suz kimlik: iş kiracıyı ikinci bir doğrulamayla DEĞİL, bununla kullanır (aynı belirteç okuması). */
export interface DogrulanmisAnahtar {
  readonly kiraciId: string
  readonly aktorId: string
}

export type PahaliSonuc<T> = { readonly durum: 'tamam'; readonly deger: T } | { readonly durum: 'cok-istek' } | { readonly durum: 'kimlik-yok' }

export interface PahaliEylemSiniri {
  /**
   * Eylemi sınır ve kilitle çalıştırır. Kimlik çözülemediyse (`null` alan) iş HİÇ çağrılmaz ve `kimlik-yok` döner (çağıran kendi sabit hatasına çevirir).
   * `iş` fırlatırsa hata yukarı çıkar, kilit yine bırakılır.
   */
  calistir<T>(kim: CagiranAnahtari, sinif: PahaliEylemSinifi, is: (kimlik: DogrulanmisAnahtar) => Promise<T>): Promise<PahaliSonuc<T>>
  /** Sınav ve test içindir: bütün sayaçları ve kilitleri siler. */
  sifirla(): void
}

export function pahaliEylemSiniriKur(ayar: PahaliEylemSiniriAyari = {}): PahaliEylemSiniri {
  const siniflar = ayar.sinifAyarlari ?? SINIF_AYARLARI
  const tavan = ayar.anahtarTavani ?? ANAHTAR_TAVANI
  const saat = ayar.saat ?? Date.now
  /** `kiraci:aktor|sinif` → pencere uzunluğu ve kabul zamanları (artan). */
  const pencereler = new Map<string, { readonly pencereMs: number; readonly zamanlar: number[] }>()
  /** Şu an çalışan pahalı eylemi olan kullanıcı anahtarları. */
  const devam = new Set<string>()

  const suz = (zamanlar: number[], simdi: number, pencereMs: number): number[] => zamanlar.filter((z) => simdi - z < pencereMs)

  const yerAc = (simdi: number): void => {
    if (pencereler.size < tavan) return
    for (const [k, kayit] of pencereler) {
      if (suz(kayit.zamanlar, simdi, kayit.pencereMs).length === 0) pencereler.delete(k)
    }
    while (pencereler.size >= tavan) {
      const enEski = pencereler.keys().next()
      if (enEski.done === true) break
      pencereler.delete(enEski.value)
    }
  }

  return {
    async calistir<T>(kim: CagiranAnahtari, sinif: PahaliEylemSinifi, is: (kimlik: DogrulanmisAnahtar) => Promise<T>): Promise<PahaliSonuc<T>> {
      if (kim.kiraciId === null || kim.aktorId === null) return { durum: 'kimlik-yok' }
      const kimlik = { kiraciId: kim.kiraciId, aktorId: kim.aktorId }
      const anahtar = `${kimlik.kiraciId}:${kimlik.aktorId}`
      const { pencereMs, azami, kilitli = true } = siniflar[sinif]
      if (kilitli && devam.has(anahtar)) return { durum: 'cok-istek' }
      const simdi = saat()
      const depoAnahtari = `${anahtar}|${sinif}`
      const gecerli = suz(pencereler.get(depoAnahtari)?.zamanlar ?? [], simdi, pencereMs)
      if (gecerli.length >= azami) return { durum: 'cok-istek' }
      if (!pencereler.has(depoAnahtari)) yerAc(simdi)
      // delete + set: kayıt Map sırasının SONUNA geçer; tahliye (`yerAc`) baştan atar = gerçek LRU (en az yakın zamanda KABUL edilen).
      pencereler.delete(depoAnahtari)
      pencereler.set(depoAnahtari, { pencereMs, zamanlar: [...gecerli, simdi] })
      if (!kilitli) return { durum: 'tamam', deger: await is(kimlik) }
      devam.add(anahtar)
      try {
        return { durum: 'tamam', deger: await is(kimlik) }
      } finally {
        devam.delete(anahtar)
      }
    },
    sifirla(): void {
      pencereler.clear()
      devam.clear()
    },
  }
}

/** Reddedilen istekte istemciye giden SABİT sonuç: ham ayrıntı, anahtar ve kiracı kimliği yok. `KimlikSonucu` ve `SeciliDisaAktarSonucu` hata birliklerine uyar. */
export const COK_ISTEK = { ok: false, hata: 'cok-istek' } as const

/** `tamam` olmayan sonucun istemciye giden sabit şekli: sınır/kilit reddi `cok-istek`, çözülemeyen kimlik `okunamadi` (ham ayrıntı yok). */
export function pahaliRet(sonuc: Exclude<PahaliSonuc<unknown>, { durum: 'tamam' }>): { readonly ok: false; readonly hata: 'cok-istek' | 'okunamadi' } {
  return sonuc.durum === 'cok-istek' ? COK_ISTEK : { ok: false, hata: 'okunamadi' }
}

/** Süreç genelindeki tek örnek: panel eylemleri bunu kullanır. */
export const pahaliEylemSiniri: PahaliEylemSiniri = pahaliEylemSiniriKur()
