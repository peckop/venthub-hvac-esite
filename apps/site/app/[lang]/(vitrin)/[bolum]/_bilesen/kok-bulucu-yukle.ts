import type { KokBulucuAgirVeri } from './kok-bulucu-veri'

/**
 * Ürünler kökü bulucusunun ağır verisinin (model kayıtları, ürün ve tür kartları) istemci deposu (URN-314, sayfa ağırlığı). Sayfa HTML'inde yoktur:
 * ilk seçimde ya da adreste `?b=`/`#marka=`/`?ihtD=` varken `GET /api/urun-bulucu?lang=` ucundan bir kez çekilir; uç başına tek istek, sonuç
 * oturum boyunca kalır. Yükleniyor ve hata durumları depoda durur (bileşen `useSyncExternalStore` ile okur, efektte durum yazmaz).
 * Hata olunca `agirYukle(uc, true)` yeniden dener.
 */

export type AgirDurum = { durum: 'yukleniyor' } | { durum: 'hata' } | { durum: 'hazir'; veri: KokBulucuAgirVeri }

const durumlar = new Map<string, AgirDurum>()
const dinleyiciler = new Set<() => void>()
const bildir = (): void => dinleyiciler.forEach((d) => d())

export function agirAbone(d: () => void): () => void {
  dinleyiciler.add(d)
  return () => {
    dinleyiciler.delete(d)
  }
}

export const agirAnlik = (uc: string): AgirDurum | undefined => durumlar.get(uc)

const dizi = (x: unknown): boolean => Array.isArray(x)

/** Uç yanıtı beklenen biçimde mi (bozuk gövde `hata` sayılır, bileşen çökmez). */
function agirMi(x: unknown): x is { durum: 'ok'; veri: KokBulucuAgirVeri } {
  if (typeof x !== 'object' || x === null) return false
  const g = x as { durum?: unknown; veri?: unknown }
  if (g.durum !== 'ok' || typeof g.veri !== 'object' || g.veri === null) return false
  const v = g.veri as Record<string, unknown>
  return dizi(v['modeller']) && dizi(v['urunler']) && dizi(v['turler']) && dizi(v['gruplar'])
}

export function agirYukle(uc: string, yeniden = false): void {
  const var_ = durumlar.get(uc)
  if (var_ !== undefined && !(yeniden && var_.durum === 'hata')) return
  durumlar.set(uc, { durum: 'yukleniyor' })
  bildir()
  void fetch(uc)
    .then(async (y) => {
      if (!y.ok) throw new Error(`urun-bulucu ${y.status}`)
      const g: unknown = await y.json()
      if (!agirMi(g)) throw new Error('urun-bulucu: bozuk yanıt')
      durumlar.set(uc, { durum: 'hazir', veri: g.veri })
    })
    .catch(() => {
      durumlar.set(uc, { durum: 'hata' })
    })
    .finally(bildir)
}

/** Yalnız testler: depoyu boşaltır. */
export function agirSifirla(): void {
  durumlar.clear()
  bildir()
}
