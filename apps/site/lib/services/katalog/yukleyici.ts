import { cache } from 'react'
import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { vitrinFiyatlari, type VitrinFiyati } from './fiyat'
import {
  aileGetir,
  aileModelleri,
  aileUygulamaAlanlari,
  kategoriAgaci,
  kategoriGetir,
  markaGetir,
  markaListesi,
  modelAdresiylaGetir,
  modelGetir,
  modelGorselleri,
  ozellikSozlugu,
  ozellikleriCoz,
  uygulamaAlanlari,
} from './index'

/**
 * RSC yükleyicileri (URN-188 D3; CLAUDE.md kural 6: ağaçta tekrarlanabilen Supabase sorguları `React.cache` ile
 * tekilleştirilir). Servisler (`./index`) saf kalır ve istemciyi parametre alır (kural 2); bu modül istemciyi sunucu
 * fabrikasından (`supabaseSunucuIstemcisi`) alıp servise bağlar. Bir sayfa ağacında aynı veriyi isteyen N bileşen tek
 * sorgu atar (örnek: breadcrumb ve sayfa gövdesi aynı kategoriyi ister).
 *
 * Kurallar:
 *  - `React.cache` argümanları `Object.is` ile karşılaştırır: yükleyiciler YALNIZ dizgi argüman alır (nesne her
 *    çağrıda yeni olur ve hiç isabet etmez). Bu yüzden `modelOzellikleriYukle` `teknik` nesnesini bellek anahtarı
 *    yapmaz; bellekli olan `ozellikSozlugunuYukle` sözlüğüdür, çözümleme saf ve ucuzdur.
 *  - Önbellek anahtarında dil: slug dile göre kolon seçtiği için dil argümanı olan yükleyicilerde (`kategoriYukle`,
 *    `aileYukle`, `modelAdresiyleYukle`) dil anahtarın parçasıdır. Dil bağımsız yükleyiciler (ağaç, liste, sözlük)
 *    iki dilin kolonlarını birlikte getirir; seçimi çizen taraf yapar. Kiracı bilinmez: okuma RLS'te
 *    `jwt_tenant_id()` ile kapsanır (anon için varsayılan kiracı); Faz 2'de kiracı çözülünce argüman olarak eklenir.
 *  - `React.cache` yalnız bir sunucu render'ı içinde önbellekler ve render bitince düşer: kiracılar arası ya da
 *    istekler arası veri taşımaz. Kalıcı veri önbelleği (`unstable_cache`, etiketler, webhook) BU dilimde YOKTUR;
 *    gerektiğinde anahtarına dil ve kiracı girer (kural 12).
 *  - Hata yutulmaz: istemci kurulamazsa ya da sorgu hata verirse yükleyici aynı hatayla reddeder.
 */

/**
 * Vitrin okuma istemcisinin TEK giriş noktası. Bugün çerezli sunucu fabrikasını kullanır; bu çağrı `cookies()` okuduğu
 * için statik/ISR vitrin sayfasını dinamiğe çevirir (rendering-cache-standard). OPS kararı (12 Ara, URN-188): ALTYAPI
 * çerezsiz anon okuma fabrikasını Dalga 2 sayfalarından önce yazar; o gelince YALNIZ bu satır değişir.
 */
const vitrinOkumaIstemcisi = () => supabaseSunucuIstemcisi()

export const kategoriAgaciYukle = cache(async () => kategoriAgaci(await vitrinOkumaIstemcisi()))

export const kategoriYukle = cache(async (slug: string, dil: Dil) => kategoriGetir(await vitrinOkumaIstemcisi(), slug, dil))

export const markaListesiYukle = cache(async () => markaListesi(await vitrinOkumaIstemcisi()))

export const markaYukle = cache(async (slug: string) => markaGetir(await vitrinOkumaIstemcisi(), slug))

export const aileYukle = cache(async (slug: string, dil: Dil) => aileGetir(await vitrinOkumaIstemcisi(), slug, dil))

export const aileModelleriYukle = cache(async (aileId: string) => aileModelleri(await vitrinOkumaIstemcisi(), aileId))

export const modelYukle = cache(async (sku: string) => modelGetir(await vitrinOkumaIstemcisi(), sku))

export const modelAdresiyleYukle = cache(async (parca: string, dil: Dil) =>
  modelAdresiylaGetir(await vitrinOkumaIstemcisi(), parca, dil),
)

export const modelGorselleriYukle = cache(async (modelId: string) => modelGorselleri(await vitrinOkumaIstemcisi(), modelId))

export const ozellikSozlugunuYukle = cache(async () => ozellikSozlugu(await vitrinOkumaIstemcisi()))

export const uygulamaAlanlariYukle = cache(async () => uygulamaAlanlari(await vitrinOkumaIstemcisi()))

export const aileUygulamaAlanlariYukle = cache(async (aileId: string) =>
  aileUygulamaAlanlari(await vitrinOkumaIstemcisi(), aileId),
)

/**
 * Fiyat (URN-188 D4). TEK `React.cache` sarmalı, ANAHTARI dizgidir: dizi argümanı `Object.is` ile hiç isabet etmez, bu yüzden
 * kümeyi sıralı ve tekilleştirilmiş, virgülle birleşik bir dizgiye çeviririz (kimlikler UUID'dir, virgül içermez). Sonuç
 * oturuma bağlı olabilir (taslak §2: anon standart liste, oturumlu organizations.tier_level); `React.cache` bir sunucu isteğiyle
 * sınırlıdır ve kullanıcılar arasında taşımaz. `unstable_cache` fiyatta ASLA kullanılmaz.
 * Yüzey kuralı çağıranındır: önce `fiyatGosterilirMi(yuzey)` (fiyat.ts); liste, kart ve arama yüzeyleri bu yükleyiciyi çağırmaz.
 */
const fiyatlariAnahtarlaYukle = cache(async (anahtar: string) => vitrinFiyatlari(await vitrinOkumaIstemcisi(), anahtar.split(',')))

/** Model kümesinin fiyatı: sonuç, istenen her kimlik için fiyat ya da teklif taşır. Boş küme RPC atmaz. */
export async function vitrinFiyatlariYukle(modelIdleri: readonly string[]): Promise<ReadonlyMap<string, VitrinFiyati>> {
  if (modelIdleri.length === 0) return new Map()
  return fiyatlariAnahtarlaYukle([...new Set(modelIdleri)].sort().join(','))
}

/** Tek modelin fiyatı (PDP). Sonuçta kimlik yoksa bile TEKLİF döner (fail-closed: belirsiz fiyat gösterilmez). */
export async function modelFiyatiYukle(modelId: string): Promise<VitrinFiyati> {
  return (await vitrinFiyatlariYukle([modelId])).get(modelId) ?? { durum: 'teklif' }
}

/** Modelin teknik özelliği: sözlük istek başına bir kez okunur (bellekli), çözümleme her çağrıda saf yapılır. */
export async function modelOzellikleriYukle(teknik: Json, dil: Dil) {
  return ozellikleriCoz(teknik, await ozellikSozlugunuYukle(), dil)
}
