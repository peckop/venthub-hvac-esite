import { cache } from 'react'
import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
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

export const kategoriAgaciYukle = cache(async () => kategoriAgaci(await supabaseSunucuIstemcisi()))

export const kategoriYukle = cache(async (slug: string, dil: Dil) => kategoriGetir(await supabaseSunucuIstemcisi(), slug, dil))

export const markaListesiYukle = cache(async () => markaListesi(await supabaseSunucuIstemcisi()))

export const markaYukle = cache(async (slug: string) => markaGetir(await supabaseSunucuIstemcisi(), slug))

export const aileYukle = cache(async (slug: string, dil: Dil) => aileGetir(await supabaseSunucuIstemcisi(), slug, dil))

export const aileModelleriYukle = cache(async (aileId: string) => aileModelleri(await supabaseSunucuIstemcisi(), aileId))

export const modelYukle = cache(async (sku: string) => modelGetir(await supabaseSunucuIstemcisi(), sku))

export const modelAdresiyleYukle = cache(async (parca: string, dil: Dil) =>
  modelAdresiylaGetir(await supabaseSunucuIstemcisi(), parca, dil),
)

export const modelGorselleriYukle = cache(async (modelId: string) => modelGorselleri(await supabaseSunucuIstemcisi(), modelId))

export const ozellikSozlugunuYukle = cache(async () => ozellikSozlugu(await supabaseSunucuIstemcisi()))

export const uygulamaAlanlariYukle = cache(async () => uygulamaAlanlari(await supabaseSunucuIstemcisi()))

export const aileUygulamaAlanlariYukle = cache(async (aileId: string) =>
  aileUygulamaAlanlari(await supabaseSunucuIstemcisi(), aileId),
)

/** Modelin teknik özelliği: sözlük istek başına bir kez okunur (bellekli), çözümleme her çağrıda saf yapılır. */
export async function modelOzellikleriYukle(teknik: Json, dil: Dil) {
  return ozellikleriCoz(teknik, await ozellikSozlugunuYukle(), dil)
}
