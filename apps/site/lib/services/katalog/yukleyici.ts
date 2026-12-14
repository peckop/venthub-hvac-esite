import { cache } from 'react'
import type { Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { supabaseOkumaIstemcisi } from '@/lib/supabase/okuma'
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
  ustAileGetir,
  ustAileSerileri,
  uygulamaAlanlari,
} from './index'

/**
 * RSC yükleyicileri (URN-188 D3; CLAUDE.md kural 6: ağaçta tekrarlanabilen Supabase sorguları `React.cache` ile
 * tekilleştirilir). Servisler (`./index`) saf kalır ve istemciyi parametre alır (kural 2); bu modül istemciyi fabrikadan
 * alıp servise bağlar: katalog için çerezsiz `supabaseOkumaIstemcisi`, fiyat için çerezli `supabaseSunucuIstemcisi`. Bir sayfa ağacında aynı veriyi isteyen N bileşen tek
 * sorgu atar (örnek: breadcrumb ve sayfa gövdesi aynı kategoriyi ister).
 *
 * Kurallar:
 *  - `React.cache` argümanları `Object.is` ile karşılaştırır: yükleyiciler YALNIZ dizgi argüman alır (nesne her
 *    çağrıda yeni olur ve hiç isabet etmez). Bu yüzden `modelOzellikleriYukle` `teknik` nesnesini bellek anahtarı
 *    yapmaz; bellekli olan `ozellikSozlugunuYukle` sözlüğüdür, çözümleme saf ve ucuzdur.
 *  - Önbellek anahtarında dil: slug dile göre kolon seçtiği için dil argümanı olan yükleyicilerde (`kategoriYukle`,
 *    `aileYukle`, `ustAileYukle`, `modelAdresiyleYukle`) dil anahtarın parçasıdır. Dil bağımsız yükleyiciler (ağaç, liste, sözlük)
 *    iki dilin kolonlarını birlikte getirir; seçimi çizen taraf yapar. Kiracı bilinmez: okuma RLS'te
 *    `jwt_tenant_id()` ile kapsanır (anon için varsayılan kiracı); Faz 2'de kiracı çözülünce argüman olarak eklenir.
 *  - `React.cache` yalnız bir sunucu render'ı içinde önbellekler ve render bitince düşer: kiracılar arası ya da
 *    istekler arası veri taşımaz. Kalıcı veri önbelleği (`unstable_cache`, etiketler, webhook) BU dilimde YOKTUR;
 *    gerektiğinde anahtarına dil ve kiracı girer (kural 12).
 *  - Hata yutulmaz: istemci kurulamazsa ya da sorgu hata verirse yükleyici aynı hatayla reddeder.
 */

/**
 * Vitrin KATALOG okumasının TEK giriş noktası: çerezsiz anon fabrikası (ALT-280, #2938). `cookies()` okumadığı için
 * statik/ISR vitrin sayfası statik kalır (rendering-cache-standard). Katalog okuması oturuma bağlı değildir (RLS: anon + yayında).
 */
const vitrinOkumaIstemcisi = () => supabaseOkumaIstemcisi()

/**
 * FİYAT okumasının TEK giriş noktası: ÇEREZLİ sunucu fabrikası. OPS kararı (12 Ara, URN-188): fiyat oturuma bağlıdır
 * (kademeli/bayi fiyatı); çerezsiz istemci burada sessizce anon standart fiyatı döndürürdü. Bu satır çerezsiz fabrikaya
 * ÇEVRİLMEZ; yukleyici.test.ts bunu ölçer.
 */
const fiyatOkumaIstemcisi = () => supabaseSunucuIstemcisi()

export const kategoriAgaciYukle = cache(async () => kategoriAgaci(vitrinOkumaIstemcisi()))

export const kategoriYukle = cache(async (slug: string, dil: Dil) => kategoriGetir(vitrinOkumaIstemcisi(), slug, dil))

export const markaListesiYukle = cache(async () => markaListesi(vitrinOkumaIstemcisi()))

export const markaYukle = cache(async (slug: string) => markaGetir(vitrinOkumaIstemcisi(), slug))

export const aileYukle = cache(async (slug: string, dil: Dil) => aileGetir(vitrinOkumaIstemcisi(), slug, dil))

export const aileModelleriYukle = cache(async (aileId: string) => aileModelleri(vitrinOkumaIstemcisi(), aileId))

/** Üst aile sayfası (URN-190): slug dile göre kolon seçtiği için dil anahtarın parçasıdır. */
export const ustAileYukle = cache(async (slug: string, dil: Dil) => ustAileGetir(vitrinOkumaIstemcisi(), slug, dil))

export const ustAileSerileriYukle = cache(async (ustAileId: string) => ustAileSerileri(vitrinOkumaIstemcisi(), ustAileId))

export const modelYukle = cache(async (sku: string) => modelGetir(vitrinOkumaIstemcisi(), sku))

export const modelAdresiyleYukle = cache(async (parca: string, dil: Dil) =>
  modelAdresiylaGetir(vitrinOkumaIstemcisi(), parca, dil),
)

export const modelGorselleriYukle = cache(async (modelId: string) => modelGorselleri(vitrinOkumaIstemcisi(), modelId))

export const ozellikSozlugunuYukle = cache(async () => ozellikSozlugu(vitrinOkumaIstemcisi()))

export const uygulamaAlanlariYukle = cache(async () => uygulamaAlanlari(vitrinOkumaIstemcisi()))

export const aileUygulamaAlanlariYukle = cache(async (aileId: string) =>
  aileUygulamaAlanlari(vitrinOkumaIstemcisi(), aileId),
)

/**
 * Fiyat (URN-188 D4). TEK `React.cache` sarmalı, ANAHTARI dizgidir: dizi argümanı `Object.is` ile hiç isabet etmez, bu yüzden
 * kümeyi sıralı ve tekilleştirilmiş, virgülle birleşik bir dizgiye çeviririz (kimlikler UUID'dir, virgül içermez). Sonuç
 * oturuma bağlı olabilir (taslak §2: anon standart liste, oturumlu organizations.tier_level); `React.cache` bir sunucu isteğiyle
 * sınırlıdır ve kullanıcılar arasında taşımaz. `unstable_cache` fiyatta ASLA kullanılmaz.
 * Yüzey kuralı çağıranındır: önce `fiyatGosterilirMi(yuzey)` (fiyat.ts); liste, kart ve arama yüzeyleri bu yükleyiciyi çağırmaz.
 */
const fiyatlariAnahtarlaYukle = cache(async (anahtar: string) => vitrinFiyatlari(await fiyatOkumaIstemcisi(), anahtar.split(',')))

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
