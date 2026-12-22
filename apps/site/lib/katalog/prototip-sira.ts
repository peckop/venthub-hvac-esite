/**
 * KTL-165: prototipin seri ve model sırası (`prototip-sira.json`), yalnız EŞİTLİK bozar. Panelden sıra yönetimi gelince bu modül ve veri dosyası kalkar.
 * Listede olmayan seri ya da SKU `SIRA_YOK` alır: eşitler arasında sona düşer, kendi aralarında geldiği sırayı korur.
 */
import veri from './prototip-sira.json'

export const SIRA_YOK = Number.MAX_SAFE_INTEGER

const dizinle = (kodlar: readonly string[]): ReadonlyMap<string, number> => new Map(kodlar.map((kod, i) => [kod, i] as const))

/** Genel şeritlerin seri sırası (seri kodu -> yer). */
export const GENEL_SERI_SIRASI = dizinle(veri.seriSirasi)

/** Mekân şeritlerinin seri sırası: prototip burada tür içi diziyi kullanır, Genel'den farklıdır. */
export const MEKAN_SERI_SIRASI = dizinle(veri.mekanSeriSirasi)

/** Seri içi model sırası (SKU -> yer). */
export const MODEL_SIRASI = dizinle(Object.values(veri.modelSirasi).flat())

export const siraNo = (sira: ReadonlyMap<string, number>, anahtar: string): number => sira.get(anahtar) ?? SIRA_YOK
