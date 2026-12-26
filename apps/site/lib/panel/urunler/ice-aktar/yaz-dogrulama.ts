import { z } from 'zod'

import { SINIRLAR } from '../yazma-tipleri'
import { YAZIM_PARCA_UST, type YazimSatiri } from './yaz-tipleri'

/**
 * Yazma eyleminin girdi doğrulaması (URN-409): istemciden gelen HER ŞEY güvenilmezdir. Bilinmeyen alan reddedilir (`strictObject`): `kaynak`, `tenant_id`, `id`, tarih
 * alanları, fiyat ve stok bu şemada yoktur, yani eyleme ulaşamaz. Zod ayrıntısı istemciye gitmez; geçersiz girdi tek `null` olur.
 */

const NUL = String.fromCharCode(0)
const temiz = (s: string): boolean => !s.includes(NUL)
const satirNo = z.number().int().min(2).max(1_000_000)
const kod = z.string().trim().min(1).max(SINIRLAR.sku).refine(temiz)
const ad = z.string().trim().min(1).max(SINIRLAR.ad).refine(temiz)
const kimlik = z.uuid()
const anahtar = z.string().min(1).max(SINIRLAR.teknikAnahtar).refine(temiz).refine((k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype')
const teknikDegeri = z.union([z.number(), z.string().trim().min(1).max(SINIRLAR.teknikMetin).refine(temiz)])

const yeni = z.strictObject({ tur: z.literal('yeni'), satirNo, kod, ad, seriId: z.union([z.null(), kimlik]) })
const guncel = z.strictObject({
  tur: z.literal('guncel'),
  satirNo,
  kod,
  ad: z.union([z.null(), ad]),
  sitede: z.union([z.null(), z.boolean()]),
  teknik: z.record(anahtar, teknikDegeri).refine((r) => Object.keys(r).length <= SINIRLAR.teknikAnahtarSayisi),
})
const girdi = z.array(z.discriminatedUnion('tur', [yeni, guncel])).min(1).max(YAZIM_PARCA_UST)

/** Geçerli parça ya da `null`. Aynı satır numarası ya da aynı kod iki kez gelirse parça tümden reddedilir (çift yazım yok). */
export function yazimGirdisiniDogrula(ham: unknown): YazimSatiri[] | null {
  const sonuc = girdi.safeParse(ham)
  if (!sonuc.success) return null
  const veri: YazimSatiri[] = sonuc.data
  if (new Set(veri.map((s) => s.satirNo)).size !== veri.length) return null
  if (new Set(veri.map((s) => s.kod)).size !== veri.length) return null
  return veri
}
