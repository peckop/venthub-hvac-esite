import { z } from 'zod'

import type { UrunKaynagi } from './kart-tipleri'
import { teslimGunuMu } from './teslim-gun'
import { SINIRLAR, type AlanHatasi, type YazmaHatasi } from './yazma-tipleri'

/**
 * Sunucu girdi doğrulaması (TSR-260 PR2; derinlemesine savunma): istemciden gelen HER ŞEY güvenilmezdir. İzinli alan adları, tipler ve uzunluk
 * sınırları burada; `.strict()` şemalar bilinmeyen alanı reddeder, böylece UnoPIM kaynaklı üründe `durum`, `teklif_modu`, `kdv_orani` dışında HİÇBİR
 * alan RPC çağrısına ulaşamaz (RPC'nin 42501'ine güvenilmez). `kaynak`, `tenant_id`, `id`, `created_at`, `updated_at`, `sku` (güncellemede),
 * `hiz_profili`, `isi_egrisi` hiçbir şemada yoktur: gönderilirse KOD HATASIDIR (`kayit-yapilamadi`), alan hatası değil.
 * Zod ayrıntısı (mesaj, yol) istemciye gitmez; yalnız `AlanHatasi` türü ve alan adı gider.
 */

const NUL = String.fromCharCode(0)
const temiz = (s: string): boolean => !s.includes(NUL)
const YASAK_ANAHTARLAR: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype'])

const gerekliMetin = (en: number) => z.string().trim().min(1).max(en).refine(temiz)
/** İsteğe bağlı metin: boş metin `null` olur (alan boşaltılır); `null` kabul edilir. */
const istegeBagliMetin = (en: number) =>
  z.union([z.null(), z.string().trim().max(en).refine(temiz).transform((v) => (v === '' ? null : v))])

const durum = z.enum(['taslak', 'yayinda', 'arsiv'])
const teklifModu = z.boolean()
const kdvOrani = z.number().min(0).max(100)
/** Teslim günü (URN-409): tam sayı 0-365 ya da null (boşaltır); aralık dışı değer sessizce boşa çevrilmez, alan hatasıdır. */
const teslimGun = z.union([z.null(), z.number().refine(teslimGunuMu)])

const maddeler = z.union([z.null(), z.array(z.string().trim().min(1).max(SINIRLAR.madde).refine(temiz)).max(SINIRLAR.maddeSayisi)])

const teknikDegeri = z.union([
  z.null(),
  z.string().trim().min(1).max(SINIRLAR.teknikMetin).refine(temiz),
  z.number(),
  z.literal(true),
  z.tuple([z.number(), z.string().trim().min(1).max(SINIRLAR.teknikBirim).refine(temiz)]),
])
const teknik = z
  .record(z.string().min(1).max(SINIRLAR.teknikAnahtar).refine(temiz).refine((k) => !YASAK_ANAHTARLAR.has(k)), teknikDegeri)
  .refine((r) => Object.keys(r).length >= 1 && Object.keys(r).length <= SINIRLAR.teknikAnahtarSayisi)
  .refine((r) => JSON.stringify(r).length <= SINIRLAR.teknikBayt)

/**
 * Elle eklenen (kaynak = panel) ürünün güncellemesi: `sku`, `model_kodu`, slug alanları YOKTUR (değişmez, VB-2/VB-3). `aile_id` (URN-430) YALNIZ bu şemada vardır:
 * firma kendi ürününü başka seriye taşıyabilir (marka ve tür seriden gelir); UnoPIM kaynaklı ürünün şemasında YOKTUR (RPC 42501; `yazma.ts` ayrıca yetkisiz döner).
 */
const guncellePanel = z
  .strictObject({
    aile_id: z.guid(),
    ad_tr: gerekliMetin(SINIRLAR.ad),
    ad_en: istegeBagliMetin(SINIRLAR.ad),
    kisa_aciklama_tr: istegeBagliMetin(SINIRLAR.kisaAciklama),
    kisa_aciklama_en: istegeBagliMetin(SINIRLAR.kisaAciklama),
    ekstra: maddeler,
    teknik,
    durum,
    teklif_modu: teklifModu,
    kdv_orani: kdvOrani,
    teslim_gun: teslimGun,
  })
  .partial()

/** UnoPIM kaynaklı (ya da bilinmeyen kaynaklı) ürün: YALNIZ bu dört alan (VB-12..VB-14, HL-6; teslim günü URN-409: ticari alan, KDV gibi firmaya aittir). */
const guncelleUnopim = z.strictObject({ durum, teklif_modu: teklifModu, kdv_orani: kdvOrani, teslim_gun: teslimGun }).partial()

const SKU_BICIMI = /^[A-Z0-9-]+$/
// Biçim büyük harfe çevirmeden ÖNCE ASCII ile sınırlanır (ß→SS gibi genişleyen harfler girmez); uzunluk dönüşümden SONRA da denetlenir.
const sku = z
  .string()
  .trim()
  .min(1)
  .max(SINIRLAR.sku)
  .regex(/^[A-Za-z0-9-]+$/)
  .transform((v) => v.toLocaleUpperCase('en-US'))
  .refine((v) => SKU_BICIMI.test(v) && v.length <= SINIRLAR.sku)

/** Yeni ürün (kaynak sunucuda `panel` sabitidir). Zorunlu: `sku`, `aile_id`, `ad_tr`. */
const ekle = z.strictObject({
  sku,
  aile_id: z.guid(),
  ad_tr: gerekliMetin(SINIRLAR.ad),
  ad_en: istegeBagliMetin(SINIRLAR.ad).optional(),
  kisa_aciklama_tr: istegeBagliMetin(SINIRLAR.kisaAciklama).optional(),
  kisa_aciklama_en: istegeBagliMetin(SINIRLAR.kisaAciklama).optional(),
  ekstra: maddeler.optional(),
  durum: durum.optional(),
  teklif_modu: teklifModu.optional(),
  kdv_orani: kdvOrani.optional(),
  teslim_gun: teslimGun.optional(),
})

export type DogrulamaSonucu = { ok: true; alanlar: Record<string, unknown> } | { ok: false; hata: YazmaHatasi }

const KOD_HATASI: DogrulamaSonucu = { ok: false, hata: { kod: 'kayit-yapilamadi' } }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

function yoldaDeger(kok: unknown, yol: readonly PropertyKey[]): unknown {
  let simdi: unknown = kok
  for (const parca of yol) {
    if (!nesneMi(simdi) && !Array.isArray(simdi)) return undefined
    simdi = (simdi as Record<PropertyKey, unknown>)[parca]
  }
  return simdi
}

/** Zod sorunları → alan adı + tür. Bilinmeyen alan (strict) KOD HATASIDIR. Alan adı `teknik` için `teknik.<anahtar>` olur. */
function sorunlariCevir(sorunlar: readonly z.core.$ZodIssue[], ham: unknown): DogrulamaSonucu {
  if (sorunlar.some((s) => s.code === 'unrecognized_keys')) return KOD_HATASI
  const alanlar: Record<string, AlanHatasi> = {}
  for (const sorun of sorunlar) {
    const yol = sorun.path
    const ilk = yol[0]
    if (typeof ilk !== 'string') return KOD_HATASI
    const alan = ilk === 'teknik' && typeof yol[1] === 'string' ? `teknik.${yol[1]}` : ilk
    const deger = yoldaDeger(ham, yol.length > 0 ? [ilk] : [])
    const eksik = deger === undefined || deger === null || (typeof deger === 'string' && deger.trim() === '')
    alanlar[alan] = alanlar[alan] ?? (eksik ? 'zorunlu' : 'gecersiz')
  }
  return { ok: false, hata: { kod: 'dogrulama', alanlar } }
}

function sonuc(sema: z.ZodType, ham: unknown): DogrulamaSonucu {
  if (!nesneMi(ham)) return KOD_HATASI
  const ayrisim = sema.safeParse(ham)
  if (!ayrisim.success) return sorunlariCevir(ayrisim.error.issues, ham)
  const cikti: Record<string, unknown> = {}
  for (const [anahtar, deger] of Object.entries(ayrisim.data as Record<string, unknown>)) if (deger !== undefined) cikti[anahtar] = deger
  return { ok: true, alanlar: cikti }
}

/**
 * Güncelleme girdisi. `kaynak` SUNUCUDA okunan değerdir (istemci beyanı değil). `teknikAnahtarlari`: kartta bugün bulunan teknik anahtarlar;
 * PR2'de yeni anahtar eklenmez (alan sözlüğü EV-2 yok), listede olmayan anahtar KOD HATASIDIR.
 */
export function guncelleGirdisiniDogrula(kaynak: UrunKaynagi, ham: unknown, teknikAnahtarlari: ReadonlySet<string>): DogrulamaSonucu {
  const s = sonuc(kaynak === 'panel' ? guncellePanel : guncelleUnopim, ham)
  if (!s.ok) return s
  const t = s.alanlar.teknik
  if (nesneMi(t) && Object.keys(t).some((k) => !teknikAnahtarlari.has(k))) return KOD_HATASI
  return s
}

/** Yeni ürün girdisi (kaynak sabit `panel`; `slug_*` ve `model_kodu` çağıranda türetilir). */
export function ekleGirdisiniDogrula(ham: unknown): DogrulamaSonucu {
  // Eksik zorunlu alanlar TEK turda raporlanır (HL-7): zod `required` hatası alan başına bir sorun üretir.
  return sonuc(ekle, ham)
}
