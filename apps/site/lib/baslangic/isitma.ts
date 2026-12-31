import { gunluk } from '@/lib/tazeleme/gunluk'
import { hazirIsaretle } from './hazirlik'

/** Açılış ısıtması isteğini ayıran başlık (URN-436; yalnız günlük etiketi, karar vermez). */
export const ISITMA_BASLIGI = 'x-venthub-isitma'

/**
 * Sunucu açılışı ısıtması (ALT-xxx, URN-436): yayın sonrası ilk `/api/hesapla-sec` isteği ~5,8 sn sürüyordu, çünkü
 * `fanVeriSetiYukle` önbelleği (unstable_cache, tr ve en ayrı anahtar) yeni kapsayıcıda boştur ve ilk istek 4 aşamalı
 * tam okumayı yapar. Isıtma, sunucu dinlemeye başladıktan sonra kendi kendine her dil için tek GET atar; önbellek
 * ziyaretçiden önce dolar.
 *
 * Neden `register` içinde doğrudan `fanVeriSetiYukle` çağrılmaz: `unstable_cache` istek bağlamı ister; açılışta çağrı
 * "incrementalCache missing" ile düşer. Gerçek ucu çağırmak aynı yolu, aynı anahtarı ve aynı kiracı çözümünü kullanır.
 *
 * Güvenlik: yalnız `127.0.0.1` (dışarı çıkmaz), ateşle-unut (açılışı bloklamaz, zamanlayıcı `unref`), her hata yutulur ve
 * günlüğe yazılır. Yanıt kodu önemsizdir: yükleyici seçimden ÖNCE koşar, 200 olmasa da önbellek dolar.
 */
export const ISITMA_SORGULARI: readonly string[] = ['lang=tr', 'lang=en'].map((l) => `/api/hesapla-sec?${l}&q=1000&p=100&cikis=kanal`)
/**
 * Zenginleştirme ısıtması (URN-441): veri seti okuması bitince öneri satırlarının (en çok 25 SKU) model + galeri okumaları SKU başına önbelleklenir.
 * İlk ziyaretçi isteğinde bu okumalar soğuktu (ölçüm 31 Aralık: zenginlestirme 3,7 sn, sonra 4-42 ms). Sorgular BURADA YAZILMAZ: çağıran, sayfanın
 * kendi varsayılan sorgularını üreten işlevi verir (`app/.../hesapla-isitma-sorgulari.ts`); varsayılan durum değişince ısıtma da değişir.
 * Yalnız açılışta koşar (webhook sonrası ısıtmada veri seti yeterli; SKU önbellekleri kendi etiketleriyle düşer).
 */
export type ZenginSorgular = (dil: 'tr' | 'en') => readonly string[]
const DENEME_AZAMI = 6
const ILK_BEKLEME_MS = 2_000
const ARALIK_MS = 3_000
const ISTEK_ZAMAN_ASIMI_MS = 30_000

type Getir = (adres: string, ayar: { signal: AbortSignal; headers: Record<string, string> }) => Promise<{ status: number }>

export interface IsitmaBagimliliklari {
  getir: Getir
  bekle: (ms: number) => Promise<void>
}

export const gercek: IsitmaBagimliliklari = {
  getir: (adres, ayar) => fetch(adres, ayar),
  bekle: (ms) => new Promise<void>((coz) => { setTimeout(coz, ms).unref() }),
}

/** Tek sorgu: sunucu henüz dinlemiyorsa (bağlantı hatası) aralıklı yeniden dener; döner: ısındı mı. */
export async function sorguyuIsit(kok: string, sorgu: string, b: IsitmaBagimliliklari = gercek): Promise<boolean> {
  for (let deneme = 1; deneme <= DENEME_AZAMI; deneme++) {
    try {
      const yanit = await b.getir(`${kok}${sorgu}`, { signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS), headers: { [ISITMA_BASLIGI]: '1' } })
      // 429 (oran sınırı) ve 5xx yeniden denenir; 200 ve 400 yükleyiciyi koşturmuştur.
      if (yanit.status === 200 || yanit.status === 400) return true
    } catch {
      /* sunucu henüz dinlemiyor ya da istek zaman aşımı: aşağıda beklenip yeniden denenir */
    }
    if (deneme < DENEME_AZAMI) await b.bekle(ARALIK_MS)
  }
  return false
}

/**
 * Diller sırayla (veritabanına aynı anda iki tam okuma binmesin). Hata fırlatmaz.
 *
 * İki aşama (ALT-494): 1) her dilin veri seti + varsayılan sorgusu (zengin listenin ilki: sayfanın ilk HTML için hesapladığı durum);
 * bu aşama bitince açılış hazır bayrağı kalkar (`hazirlik.ts`, /api/health 200 verir). 2) kalan mekân sorguları bayrağı BEKLETMEZ:
 * ilk ziyaretçinin en olası isteği 1. aşamada ısınmıştır, ötekiler arka planda sürer.
 */
export async function hesaplaIsit(port: string, b: IsitmaBagimliliklari = gercek, ilkBeklemeMs: number = ILK_BEKLEME_MS, zengin?: ZenginSorgular): Promise<void> {
  const kalanlar: string[][] = []
  try {
    if (ilkBeklemeMs > 0) await b.bekle(ilkBeklemeMs)
    const kok = `http://127.0.0.1:${port}`
    for (const sorgu of ISITMA_SORGULARI) {
      // Dil başına süre (URN-436): yalnız ms ve süreç yaşı; sorgu adresi zaten `lang=..` parçasıyla sınırlı.
      const bas = performance.now()
      const tamam = await sorguyuIsit(kok, sorgu, b)
      gunluk(tamam ? 'bilgi' : 'uyari', 'hesapla-isitma', { sorgu: sorgu.split('&')[0], tamam, ms: Math.round(performance.now() - bas), uptimeSn: Math.floor(process.uptime()) })
      if (zengin === undefined) continue
      // Aynı dilin varsayılan SKU okuması, o dilin veri seti hazır olunca hemen ısınır (tr ziyaretçisi en'i beklemez); sırayla, veritabanına aynı anda çok okuma binmesin.
      const dil = /lang=en/.test(sorgu) ? 'en' : 'tr'
      const [varsayilan, ...geri] = zengin(dil)
      if (varsayilan !== undefined) await zenginIsit(kok, varsayilan, b)
      kalanlar.push(geri)
    }
  } catch (hata) {
    gunluk('uyari', 'hesapla-isitma-hata', { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
  }
  // Başarılı, başarısız ya da hatalı: ısıtma denendi, bayrak kalkar (veritabanı kapalıyken yayın takılmasın; tavan ayrıca korur).
  hazirIsaretle('isitma-bitti')
  try {
    for (const sorgular of kalanlar) for (const zSorgu of sorgular) await zenginIsit(`http://127.0.0.1:${port}`, zSorgu, b)
  } catch (hata) {
    gunluk('uyari', 'hesapla-isitma-hata', { neden: hata instanceof Error ? hata.message : 'bilinmiyor' })
  }
}

async function zenginIsit(kok: string, zSorgu: string, b: IsitmaBagimliliklari): Promise<void> {
  const zBas = performance.now()
  const zTamam = await sorguyuIsit(kok, zSorgu, b)
  gunluk(zTamam ? 'bilgi' : 'uyari', 'hesapla-isitma-zengin', { sorgu: zSorgu.split('&').slice(0, 3).join('&'), tamam: zTamam, ms: Math.round(performance.now() - zBas), uptimeSn: Math.floor(process.uptime()) })
}

/** Isıtma yalnız üretim sunucusunda koşar (derleme aşamasında ve geliştirmede değil). */
export function isitmaGerekli(ortam: Readonly<Record<string, string | undefined>>): boolean {
  return ortam.NODE_ENV === 'production' && ortam.NEXT_PHASE !== 'phase-production-build' && ortam.VENTHUB_ISITMA !== '0'
}
