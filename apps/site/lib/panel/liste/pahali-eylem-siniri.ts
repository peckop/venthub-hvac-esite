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
 * SÜRE SINIRI (URN-439): kilitli sınıfta işin toplam süresi `sureMs` ile sınırlıdır. Yanıtsız kalan bir istekte `finally` hiç çalışmaz ve kilit sonsuza dek tutulurdu; bu yüzden
 *    süre dolunca işe verilen `AbortSignal` iptal edilir, iş sonucu BEKLENMEZ (geç dönen sonuç yok sayılır), kilit bırakılır ve `zaman-asimi` döner. Kilit bir SAHİPLİK JETONU taşır:
 *    süresi dolmuş eski eylemin geç `finally`'si yeni sahibin kilidini silemez (yalnız kendi jetonuyla bırakır). Sayaç zaman aşımında GERİ VERİLMEZ (kabul edilmişti).
 *    `kilitli: false` sınıfta süre sınırı yoktur (yalnız sayaç).
 * TEK ÖRNEK (URN-439): `pahaliEylemSiniri`, `globalThis` üzerinde `Symbol.for('venthub.pahaliEylemSiniri')` anahtarıyla tutulur; birden çok rota paketi aynı modülü ayrı örneklerle
 *    yüklese de tek sayaç ve kilit kümesi paylaşılır (kod ile sağlandı; derlenmiş çıktıda ölçülmedi).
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
  /** İşin toplam süre sınırı (ms); dolunca sinyal iptal edilir ve `zaman-asimi` döner. Yalnız kilitli sınıfta uygulanır; yoksa süre sınırı yok. */
  readonly sureMs?: number
}

/**
 * Kilitli sınıfların toplam süresi (ms), ölçüme göre (URN-439, 31 Aralık). Okumalar SIRALI RPC sayfalarıdır (200 satır/sayfa); yerel CPU ihmal edilir (1.306 model 13 ms, 10.000 model 52 ms,
 * 25.000 model 107 ms, sahte istemciyle) ve süreyi sayfa sayısı × RPC gecikmesi belirler. Sayfa sayıları: bugünkü katalog (1.306 model) 7, 10.000 satır 50 (`kimlik` tavanı), seçili dışa aktarma
 * tarama tavanı 125. RPC başına gerçek gecikme ölçülemedi (canlıda yetkili çağrı yok); tek RPC'yi `statement_timeout` (8 sn) sınırlar. Bütçe: `kimlik` 30 sn = en kötü durumda sayfa başına 0,6 sn;
 * `disa-aktar` 60 sn = 125 sayfada sayfa başına 0,48 sn, bugünkü katalogda 7 sayfada 8,5 sn. Kilit en çok bu kadar tutulur; gerçek gecikme ölçülünce ayar sıkılaştırılabilir.
 */
export const KILIT_SURESI_MS = 30_000
export const DISA_AKTAR_SURESI_MS = 60_000

/**
 * Sınıf başına ayarlı sabitler. 60 sn / 10 eylem: bir kişi için bol (elle "hepsini seç" ve indirme tıklamaları), betikli taramaya karşı sıkı;
 * bu eylemlerin her biri 10.000 satıra kadar okur (kimlik) ya da dosya üretir ve iz yazar (dışa aktarma).
 */
export const SINIF_AYARLARI: Readonly<Record<PahaliEylemSinifi, SinifAyari>> = {
  kimlik: { pencereMs: 60_000, azami: 10, sureMs: KILIT_SURESI_MS },
  'disa-aktar': { pencereMs: 60_000, azami: 10, sureMs: DISA_AKTAR_SURESI_MS },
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
  /** Enjekte edilebilir zamanlayıcı: `bekle(fn, ms)` bir iptal işlevi döner. Varsayılan `setTimeout`/`clearTimeout`; sınavda sahte verilir. */
  readonly zamanlayici?: (fn: () => void, ms: number) => () => void
}

const gercekZamanlayici = (fn: () => void, ms: number): (() => void) => {
  const t = setTimeout(fn, ms)
  return () => clearTimeout(t)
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

export type PahaliSonuc<T> = { readonly durum: 'tamam'; readonly deger: T } | { readonly durum: 'cok-istek' } | { readonly durum: 'kimlik-yok' } | { readonly durum: 'zaman-asimi' }

export interface PahaliEylemSiniri {
  /**
   * Eylemi sınır ve kilitle çalıştırır. Kimlik çözülemediyse (`null` alan) iş HİÇ çağrılmaz ve `kimlik-yok` döner (çağıran kendi sabit hatasına çevirir).
   * `iş` fırlatırsa hata yukarı çıkar, kilit yine bırakılır. İşe ikinci parametre olarak bir `AbortSignal` verilir: süre (`sureMs`) dolarsa iptal edilir ve sonuç `zaman-asimi` olur;
   * iş sinyali okuma ve yazma isteklerine iletmelidir (iletmezse iş arkada sürer ama sonucu yok sayılır).
   */
  calistir<T>(kim: CagiranAnahtari, sinif: PahaliEylemSinifi, is: (kimlik: DogrulanmisAnahtar, sinyal: AbortSignal) => Promise<T>): Promise<PahaliSonuc<T>>
  /** Sınav ve test içindir: bütün sayaçları ve kilitleri siler. */
  sifirla(): void
}

export function pahaliEylemSiniriKur(ayar: PahaliEylemSiniriAyari = {}): PahaliEylemSiniri {
  const siniflar = ayar.sinifAyarlari ?? SINIF_AYARLARI
  const tavan = ayar.anahtarTavani ?? ANAHTAR_TAVANI
  const saat = ayar.saat ?? Date.now
  /** `kiraci:aktor|sinif` → pencere uzunluğu ve kabul zamanları (artan). */
  const pencereler = new Map<string, { readonly pencereMs: number; readonly zamanlar: number[] }>()
  const zamanlayici = ayar.zamanlayici ?? gercekZamanlayici
  /** Şu an çalışan pahalı eylemi olan kullanıcı anahtarı → sahiplik jetonu (geç `finally` yalnız kendi jetonuyla bırakır). */
  const devam = new Map<string, symbol>()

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
    async calistir<T>(kim: CagiranAnahtari, sinif: PahaliEylemSinifi, is: (kimlik: DogrulanmisAnahtar, sinyal: AbortSignal) => Promise<T>): Promise<PahaliSonuc<T>> {
      if (kim.kiraciId === null || kim.aktorId === null) return { durum: 'kimlik-yok' }
      const kimlik = { kiraciId: kim.kiraciId, aktorId: kim.aktorId }
      const anahtar = `${kimlik.kiraciId}:${kimlik.aktorId}`
      const { pencereMs, azami, kilitli = true, sureMs } = siniflar[sinif]
      if (kilitli && devam.has(anahtar)) return { durum: 'cok-istek' }
      const simdi = saat()
      const depoAnahtari = `${anahtar}|${sinif}`
      const gecerli = suz(pencereler.get(depoAnahtari)?.zamanlar ?? [], simdi, pencereMs)
      if (gecerli.length >= azami) return { durum: 'cok-istek' }
      if (!pencereler.has(depoAnahtari)) yerAc(simdi)
      // delete + set: kayıt Map sırasının SONUNA geçer; tahliye (`yerAc`) baştan atar = gerçek LRU (en az yakın zamanda KABUL edilen).
      pencereler.delete(depoAnahtari)
      pencereler.set(depoAnahtari, { pencereMs, zamanlar: [...gecerli, simdi] })
      const denetci = new AbortController()
      const jeton = Symbol(anahtar)
      if (kilitli) devam.set(anahtar, jeton)
      let zamanlayiciyiIptalEt = (): void => undefined
      try {
        // İş sonucu her durumda bir değere çevrilir: süre dolduktan SONRA gelen ret işlenmemiş söz reddi olmaz, geç sonuç yok sayılır.
        const isSonucu = (async () => is(kimlik, denetci.signal))().then(
          (deger) => ({ tur: 'tamam' as const, deger }),
          (hata: unknown) => ({ tur: 'hata' as const, hata }),
        )
        const yarisanlar: Promise<{ tur: 'tamam'; deger: T } | { tur: 'hata'; hata: unknown } | { tur: 'zaman-asimi' }>[] = [isSonucu]
        if (kilitli && sureMs !== undefined) {
          yarisanlar.push(
            new Promise((coz) => {
              zamanlayiciyiIptalEt = zamanlayici(() => {
                denetci.abort()
                coz({ tur: 'zaman-asimi' })
              }, sureMs)
            }),
          )
        }
        const sonuc = await Promise.race(yarisanlar)
        if (sonuc.tur === 'zaman-asimi') return { durum: 'zaman-asimi' }
        if (sonuc.tur === 'hata') throw sonuc.hata
        return { durum: 'tamam', deger: sonuc.deger }
      } finally {
        zamanlayiciyiIptalEt()
        if (devam.get(anahtar) === jeton) devam.delete(anahtar)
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

/** `tamam` olmayan sonucun istemciye giden sabit şekli: sınır/kilit reddi `cok-istek`; çözülemeyen kimlik ve süre aşımı `okunamadi` (ham ayrıntı yok, yeni hata kodu yok). */
export function pahaliRet(sonuc: Exclude<PahaliSonuc<unknown>, { durum: 'tamam' }>): { readonly ok: false; readonly hata: 'cok-istek' | 'okunamadi' } {
  return sonuc.durum === 'cok-istek' ? COK_ISTEK : { ok: false, hata: 'okunamadi' }
}

const GLOBAL_ANAHTAR = Symbol.for('venthub.pahaliEylemSiniri')

const sinirMi = (x: unknown): x is PahaliEylemSiniri =>
  typeof x === 'object' && x !== null && typeof Reflect.get(x, 'calistir') === 'function' && typeof Reflect.get(x, 'sifirla') === 'function'

/** Süreç genelindeki tek örneği döndürür; yoksa kurar ve `globalThis`e koyar (paket kopyaları arasında paylaşım). */
export function ortakSiniriAl(): PahaliEylemSiniri {
  const mevcut: unknown = Reflect.get(globalThis, GLOBAL_ANAHTAR)
  if (sinirMi(mevcut)) return mevcut
  const yeni = pahaliEylemSiniriKur()
  Reflect.set(globalThis, GLOBAL_ANAHTAR, yeni)
  return yeni
}

/** Süreç genelindeki tek örnek: panel eylemleri bunu kullanır. */
export const pahaliEylemSiniri: PahaliEylemSiniri = ortakSiniriAl()
