import { z } from 'zod'

import { DAMGA_EN_UZUN, ISO_DAMGA } from '../yazma'
import { teslimGunuMu } from '../teslim-gun'
import { SINIRLAR } from '../yazma-tipleri'
import { YAZIM_PARCA_UST, type DogrulananParca, type YazimHataKaydi, type YazimSatiri } from './yaz-tipleri'

/**
 * Yazma eyleminin girdi doğrulaması (URN-409): istemciden gelen HER ŞEY güvenilmezdir. Bilinmeyen alan reddedilir (`strictObject`): `kaynak`, `tenant_id`, `id`, tarih
 * alanları, fiyat ve stok bu şemada yoktur, yani eyleme ulaşamaz. Zod ayrıntısı istemciye gitmez.
 *
 * İKİ KATMAN: PARÇA YAPISI (dizi, 1..`YAZIM_PARCA_UST` eleman, her eleman nesne, okunabilir ve tekil satır numarası, tekil kod) bozuksa parça tümden `null` olur.
 * Yapı sağlamsa her satır AYRI doğrulanır: geçersiz satır yazılmaz ve yalnız kendi `dogrulama` hata kaydını alır; tek uzun hücre 100 satırlık parçayı düşürmez.
 */

const NUL = String.fromCharCode(0)
const temiz = (s: string): boolean => !s.includes(NUL)
const satirNo = z.number().int().min(2).max(1_000_000)
const kod = z.string().trim().min(1).max(SINIRLAR.sku).refine(temiz)
const ad = z.string().trim().min(1).max(SINIRLAR.ad).refine(temiz)
const kimlik = z.uuid()
const anahtar = z.string().min(1).max(SINIRLAR.teknikAnahtar).refine(temiz).refine((k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype')
const teknikDegeri = z.union([z.number(), z.string().trim().min(1).max(SINIRLAR.teknikMetin).refine(temiz)])
const teknik = z.record(anahtar, teknikDegeri).refine((r) => Object.keys(r).length <= SINIRLAR.teknikAnahtarSayisi)
const sitede = z.union([z.null(), z.boolean()])
/** Önizlemenin okuduğu `updated_at` ham metni: `urunuGuncelle`'nin kabul ettiği damga kalıbıyla (`ISO_DAMGA`) aynı. */
const damga = z.string().max(DAMGA_EN_UZUN).regex(ISO_DAMGA)

/** Eksikse `null` (değişmez): teslim kolonu olmayan eski istemci parçası da geçerlidir; değer varsa 0-365 tam sayı olmalı. */
const teslim = z.union([z.null(), z.number().refine(teslimGunuMu)]).default(null)

const yeni = z.strictObject({ tur: z.literal('yeni'), satirNo, kod, ad, seriId: z.union([z.null(), kimlik]), teknik, sitede, teslim })
const guncel = z.strictObject({ tur: z.literal('guncel'), satirNo, kod, ad: z.union([z.null(), ad]), sitede, teknik, teslim, beklenen: z.union([z.null(), damga]) })
const satir = z.discriminatedUnion('tur', [yeni, guncel])

/** Hata kaydında görünecek kod: ham girdi kırpılır, NUL ayıklanır, `SINIRLAR.sku` ile kesilir (uzun hücre hata listesini şişirmez). */
const gosterilenKod = (ham: string): string => ham.split(NUL).join('').trim().slice(0, SINIRLAR.sku)

/** Geçerli satırlar + geçersiz satırların hata kaydı; parça yapısı bozuksa `null`. Aynı satır numarası ya da kod iki kez gelirse parça tümden reddedilir (çift yazım yok). */
export function yazimGirdisiniDogrula(ham: unknown): DogrulananParca | null {
  if (!Array.isArray(ham) || ham.length === 0 || ham.length > YAZIM_PARCA_UST) return null
  const dizi: readonly unknown[] = ham
  const satirlar: YazimSatiri[] = []
  const gecersiz: YazimHataKaydi[] = []
  const gorulenNo = new Set<number>()
  const gorulenKod = new Set<string>()
  for (const eleman of dizi) {
    if (typeof eleman !== 'object' || eleman === null || Array.isArray(eleman)) return null
    const hamNo: unknown = Reflect.get(eleman, 'satirNo')
    const no = satirNo.safeParse(hamNo)
    if (!no.success || gorulenNo.has(no.data)) return null
    gorulenNo.add(no.data)
    const hamKod: unknown = Reflect.get(eleman, 'kod')
    const kodMetni = typeof hamKod === 'string' ? hamKod.trim() : ''
    if (kodMetni !== '') {
      if (gorulenKod.has(kodMetni)) return null
      gorulenKod.add(kodMetni)
    }
    const sonuc = satir.safeParse(eleman)
    if (sonuc.success) {
      const veri: YazimSatiri = sonuc.data
      satirlar.push(veri)
    } else gecersiz.push({ satirNo: no.data, kod: gosterilenKod(kodMetni), hata: 'dogrulama' })
  }
  return { satirlar, gecersiz }
}
