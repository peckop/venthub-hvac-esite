import { createRequire } from 'node:module'
import { AsyncLocalStorage } from 'node:async_hooks'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * URN-436 (OPS varsayımı, ölçüldü): dış `unstable_cache` içinde çalışan İÇ `unstable_cache` (marka-listesi, model ve kademe parçaları)
 * `max` tazelemede ESKİ girdiyi sunup dış girdiye yeni damgayla eski içerik yazdırır mı? Next 16.5.1 kaynağı (`unstable-cache.js:109-215`):
 * dış çağrının geri çağrısı içinde iç çağrı `isNestedUnstableCache` olur ve önbellekten OKUMAZ (her zaman veritabanı), sonucunu yazar. Bu test Next'in
 * KENDİ `unstable_cache` kodunu sahte `incrementalCache` ile koşturur: iç girdi bayatken dış girdi arkada yenilenince iç parça veritabanından okunmalı.
 * Next yükseltmesinde davranış değişirse bu test kırılır ve `fan-veri-bellegi.ts` tazelik damgası (`okunduMs`) yeniden değerlendirilir.
 */

const require = createRequire(import.meta.url)
const NEXT = path.dirname(require.resolve('next/package.json'))
const yukle = (yol: string): Record<string, unknown> => require(path.join(NEXT, 'dist', yol)) as Record<string, unknown>

interface Girdi {
  kind: string
  data: { body?: string }
}

describe('iç unstable_cache, dış unstable_cache içinde bayat girdi sunmaz (Next 16.5.1)', () => {
  it('dış girdi bayatken arkadaki yenilemede iç parça veritabanından okunur; dış girdi yeni içerik alır', async () => {
    Reflect.set(globalThis, 'AsyncLocalStorage', AsyncLocalStorage)
    const { unstable_cache: onbellek } = yukle('server/web/spec-extension/unstable-cache.js') as { unstable_cache: <T>(f: () => Promise<T>, k: string[], o: { tags: string[]; revalidate: number }) => () => Promise<T> }
    const { workAsyncStorage } = yukle('server/app-render/work-async-storage.external.js') as { workAsyncStorage: AsyncLocalStorage<unknown> }
    const { workUnitAsyncStorage } = yukle('server/app-render/work-unit-async-storage.external.js') as { workUnitAsyncStorage: AsyncLocalStorage<unknown> }

    const girdiler = new Map<string, Girdi>()
    let bayat = false
    const incrementalCache = {
      isOnDemandRevalidate: false,
      generateSimpleCacheKey: async (k: string) => `K:${k}`,
      get: async (key: string) => {
        const g = girdiler.get(key)
        return g === undefined ? null : { isStale: bayat, value: g }
      },
      set: async (key: string, data: Girdi) => void girdiler.set(key, data),
    }
    const calistir = <T>(is: () => Promise<T>): Promise<T> =>
      workAsyncStorage.run({ incrementalCache, nextFetchId: 1, isDraftMode: false, route: '/x', page: '/x' }, () =>
        workUnitAsyncStorage.run({ type: 'request', phase: 'render', url: { pathname: '/x', search: '' }, implicitTags: { tags: [] } }, is),
      ) as Promise<T>

    let veritabani = 'v1'
    let veritabaniOkuma = 0
    const ic = () =>
      onbellek(async () => { veritabaniOkuma++; return veritabani }, ['ic-parca'], { tags: ['t'], revalidate: 86400 })()
    const dis = () => onbellek(async () => ({ ic: await ic(), okunduMs: Date.now() }), ['dis'], { tags: ['t'], revalidate: 86400 })()

    expect((await calistir(dis)).ic).toBe('v1')
    expect(veritabaniOkuma).toBe(1)

    veritabani = 'v2'
    bayat = true // `max` tazeleme: Next artık her girdiyi BAYAT sunar
    const onceki = veritabaniOkuma
    expect((await calistir(dis)).ic).toBe('v1') // dış girdi bayat sunulur (SWR); arkada yenilenir
    await new Promise((coz) => setTimeout(coz, 20))
    expect(veritabaniOkuma).toBeGreaterThan(onceki) // iç parça bayat girdiden DEĞİL, veritabanından okundu

    bayat = false
    expect((await calistir(dis)).ic).toBe('v2') // dış girdi yeni içerikle yazıldı
  })
})
