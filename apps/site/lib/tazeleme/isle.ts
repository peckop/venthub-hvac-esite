import { z } from 'zod'

import type { TazelemeProfili } from './etiket'
import { tazelemeKarari, type WebhookOlayi } from './esleme'
import { gunluk } from './gunluk'
import { imzaDogrula, imzaTekrariMi } from './imza'
import { olayKimligi, type OlaySonucu } from './olay'

/**
 * Tazeleme ucunun karar akışı (ALT-261 parça H). Route yalnız bağlar (başlık, ortam, `revalidateTag`); sıra ve ret
 * kararları burada ve DB'siz, Next'siz test edilir.
 *
 * Sıra eski uçla (`src/app/api/webhook/supabase/route.ts:299-390`) AYNIDIR; eski uçla farklar:
 *  - yük şeması zod ile doğrulanır (bozuk şekil 400, olay kimliği TÜKETİLMEDEN);
 *  - yanıt yol değil etiket listesi taşır; tanınmayan tablo 200 + `revalidated:false` + `neden` (sessiz değil, görünür);
 *  - kiracı çıkarılamayan olay 400 (eski uç kiracısız olayı sessizce atlıyordu).
 *
 * TOPLU (BATCH) ZARF (ALT-313 P1): tek olay biçimine EK olarak `{ event_id, type: 'BATCH', events: [...] }` kabul edilir
 * (gönderen: kuyruk boşaltıcı; bir HTTP çağrısında en çok `BATCH_OLAY_SINIRI` olay). Ayrım `type` ile yapılır; tek olay
 * yolu ve yanıtı DEĞİŞMEDİ. BATCH kuralları:
 *  - İmza, zaman penceresi ve kalıcı tekrar koruması ZARF başına bir kez uygulanır (kök `event_id`; iç olayların kimliği
 *    yok). Şema, olay sayısı ya da imza hatası mevcut kodlarla döner (400/413/401/503) ve olay kimliği tüketilmez.
 *  - Her iç olay mevcut `tazelemeKarari`'ndan geçer (karar tek kaynak, burada kopyası yok). Tek kötü olay (kiracı yok,
 *    kayıt yok) parçayı 400 YAPMAZ: o olay kendi sınıfıyla yanıtta döner, kalanlar tazelenir.
 *  - Etiketler PARÇA İÇİNDE tekilleştirilir; aynı etiket hem `anlik` hem `max` istenirse güçlü (`anlik`) kazanır (olay içi
 *    kuralın aynısı, `esleme.ts` `ekle`); `revalidateTag` her tekil etiket için bir kez çağrılır.
 *  - Sonuç sınıfı gönderen içindir: `tazelendi`/`ilgisiz` başarı; `eslesme-yok` GEÇİCİ (tablo kuralı henüz yok, sonra
 *    eklenebilir); `kayit-yok`/`kiraci-yok` KALICI (aynı olay tekrar denenince aynı sonucu verir).
 */

export interface IsleGirdisi {
  hamGovde: string
  /** `x-webhook-timestamp` başlığı. */
  zamanSn: string | null
  /** `x-webhook-signature` başlığı. */
  imza: string | null
  /** Kabul edilen sırlar (`SUPABASE_WEBHOOK_SECRET`, rotasyon penceresinde `_NEXT`); boşsa istek reddedilir. */
  secrets: readonly string[]
  simdiMs: number
}

export interface IsleBagimliligi {
  /** Kalıcı tekrar koruması (`webhook_olay_tuket`); ulaşılamazsa `'hata'` dönmelidir (fail-closed). */
  olayTuket(a: { zamanSn: string; hamGovde: string; imza: string }): Promise<OlaySonucu>
  /** `revalidateTag` köprüsü; profil `nextProfili` ile çevrilir. */
  tazele(etiket: string, profil: TazelemeProfili): void
}

export interface IsleSonucu {
  durum: number
  govde: Readonly<Record<string, unknown>>
}

/** Bir HTTP çağrısındaki en çok iç olay. Aşan zarf 413 alır, olay kimliği tüketilmez; gönderen parçayı küçültür. */
export const BATCH_OLAY_SINIRI = 500

/** BATCH'te her iç olayın sonuç sınıfı (`tazelemeKarari` sonuçlarının yanıt adı; `tazele` -> `tazelendi`). */
export type BatchOlaySonucu = 'tazelendi' | 'ilgisiz' | 'eslesme-yok' | 'kayit-yok' | 'kiraci-yok'

const kayit = z.record(z.string(), z.unknown())
const olayTuru = z.enum(['INSERT', 'UPDATE', 'DELETE'])
const tabloAdi = z.string().min(1).max(128)

/** Tetiğin gönderdiği tek olay gövdesi (`handle_supabase_webhook`: `to_jsonb(NEW/OLD)` + `event_id`). */
const tekOlaySemasi = z.object({
  event_id: z.string(),
  type: olayTuru,
  table: tabloAdi,
  record: kayit.nullish(),
  old_record: kayit.nullish(),
})

/**
 * BATCH'teki iç olay. `ref`: gönderenin kuyruk satır kimliği (yanıtta AYNEN geri döner; büyük tamsayı kimlikler 2^53'ü
 * aşabilir, gönderen bunları string yollar). `surum`: gönderenin o satır için sürümü (yanıtta geri döner, burada yorumlanmaz).
 * `schema` kabul edilir ama karara girmez (karar tablo adıyla verilir). İç olayın `event_id`'si YOKTUR.
 */
const icOlaySemasi = z.object({
  ref: z.union([z.string().min(1).max(128), z.number()]),
  surum: z.number(),
  type: olayTuru,
  table: tabloAdi,
  schema: z.string().max(128).nullish(),
  record: kayit.nullish(),
  old_record: kayit.nullish(),
})

const batchSemasi = z.object({
  event_id: z.string(),
  type: z.literal('BATCH'),
  events: z.array(icOlaySemasi).min(1),
})

/** Birleşim `type` ile ayrılır: INSERT/UPDATE/DELETE tek olay, BATCH toplu zarf; başka her değer geçersiz. */
const yukSemasi = z.discriminatedUnion('type', [tekOlaySemasi, batchSemasi])

type IcOlay = z.infer<typeof icOlaySemasi>

interface BatchSatiri {
  ref: string | number
  surum: number
  sonuc: BatchOlaySonucu
  etiket_sayisi: number
}

const yetkisiz = (): IsleSonucu => ({ durum: 401, govde: { error: 'Unauthorized' } })

/**
 * Doğrulanmış (imzalı, tüketilmiş) BATCH zarfını işler. Karar her iç olay için `tazelemeKarari`'ndan gelir; burada yalnız
 * birleştirme ve sonuç sınıfı vardır.
 *
 * Etiket birleştirme: ilk görülen konum korunur; aynı etiket sonradan `anlik` istenirse `max`'ın üstüne yazılır, tersi yazmaz
 * (`esleme.ts` olay içi kuralıyla aynı: güçlü profil kazanır, sıradan bağımsız). `revalidateTag` her tekil etiket için BİR kez
 * çağrılır, tüm olaylar işlendikten SONRA (profil ancak o zaman kesindir).
 *
 * `etiket_sayisi` olayın KENDİ ürettiği etiket sayısıdır (başka olayla çakışsa da); `etiket_sayisi_toplam` TEKİL etiket
 * sayısıdır (yani `revalidateTag` çağrı sayısı), olay başına sayıların toplamı değildir.
 *
 * Hata yolu: bir etiketin tazelenmesi fırlatırsa kalan etiketler yine denenir, sonunda fırlatılır (500; zarf tüketilmiş
 * olduğundan gönderen YENİ zarfla yeniden dener, tazeleme idempotenttir). Böylece tek bozuk etiket 499 sağlam etiketi
 * bayat bırakmaz.
 */
function batchTazele(olaylar: readonly IcOlay[], bag: IsleBagimliligi): IsleSonucu {
  const birlesik = new Map<string, TazelemeProfili>()
  const satirlar: BatchSatiri[] = []
  // Önbellek neden düştü sorusu için (URN-436): tazelenen olayların tablo dağılımı; yalnız tablo adı ve sayı, kayıt içeriği yok.
  const tablolar: Record<string, number> = {}

  for (const o of olaylar) {
    const karar = tazelemeKarari({
      type: o.type,
      table: o.table,
      record: o.record ?? null,
      old_record: o.old_record ?? null,
    })
    if (karar.sonuc !== 'tazele') {
      satirlar.push({ ref: o.ref, surum: o.surum, sonuc: karar.sonuc, etiket_sayisi: 0 })
      // Kalıcı sınıflar (aynı olay hep aynı sonucu verir) günlükte GÖRÜNÜR; gönderen bunları yanıttan da okur.
      if (karar.sonuc === 'kiraci-yok') gunluk('hata', 'webhook-kiraci-yok', { table: o.table, type: o.type, ref: o.ref })
      else if (karar.sonuc === 'kayit-yok') gunluk('uyari', 'webhook-kayit-yok', { table: o.table, type: o.type, ref: o.ref })
      continue
    }
    for (const e of karar.etiketler) {
      const onceki = birlesik.get(e.etiket)
      if (onceki === undefined || (onceki === 'max' && e.profil === 'anlik')) birlesik.set(e.etiket, e.profil)
    }
    if (karar.uyarilar.length > 0 || karar.eskiDegerYok) {
      gunluk('uyari', 'webhook-tazeleme-uyari', {
        table: o.table,
        type: o.type,
        ref: o.ref,
        uyarilar: karar.uyarilar,
        eskiDegerYok: karar.eskiDegerYok,
      })
    }
    satirlar.push({ ref: o.ref, surum: o.surum, sonuc: 'tazelendi', etiket_sayisi: karar.etiketler.length })
    tablolar[o.table] = (tablolar[o.table] ?? 0) + 1
  }

  let basarisiz = 0
  for (const [etiket, profil] of birlesik) {
    try {
      bag.tazele(etiket, profil)
    } catch (error: unknown) {
      basarisiz += 1
      gunluk('hata', 'webhook-etiket-tazelenemedi', { alan: etiket.split(':')[3], ileti: error instanceof Error ? error.message : String(error) })
    }
  }
  if (basarisiz > 0) throw new Error(`${basarisiz} etiket tazelenemedi`)

  const sayim: Record<string, number> = {}
  for (const s of satirlar) sayim[s.sonuc] = (sayim[s.sonuc] ?? 0) + 1
  gunluk('bilgi', 'webhook-batch-tazelendi', { olaySayisi: olaylar.length, sonuclar: sayim, etiketSayisi: birlesik.size, anlikEtiketSayisi: [...birlesik.values()].filter((p) => p === 'anlik').length, tablolar })

  return {
    durum: 200,
    govde: { revalidated: birlesik.size > 0, sonuclar: satirlar, etiket_sayisi_toplam: birlesik.size },
  }
}

export async function webhookIsle(girdi: IsleGirdisi, bag: IsleBagimliligi): Promise<IsleSonucu> {
  try {
    /**
     * FAIL-CLOSED: sır tanımsızsa istek 401 ile reddedilir (500 değil: eksik yapılandırma çağırana sunucunun iç durumunu
     * bildirmemeli). Eski hâli `if (expectedSecret && ...)` idi, env eksikliği kapıyı SESSİZCE açıyordu. `_NEXT` yalnız
     * rotasyon penceresinde tanımlı ikinci geçerli değerdir (T031-VH); liste boşsa ya da değer listede yoksa yine 401.
     */
    if (girdi.secrets.length === 0) {
      gunluk('hata', 'webhook-sir-tanimsiz', { not: 'SUPABASE_WEBHOOK_SECRET tanımsız, istek reddedildi' })
      return yetkisiz()
    }

    // HMAC-SHA256 imza + zaman penceresi (ALT-76, kural 11): düz secret yolu YOK, imzasız istek 401.
    const imzaSonucu = imzaDogrula({
      secrets: girdi.secrets,
      zamanSn: girdi.zamanSn,
      imza: girdi.imza,
      hamGovde: girdi.hamGovde,
      simdiMs: girdi.simdiMs,
    })
    if (imzaSonucu !== 'gecerli' || girdi.zamanSn === null || girdi.imza === null) {
      gunluk('uyari', 'webhook-yetkisiz', { imza: imzaSonucu })
      return yetkisiz()
    }
    // Aynı örnekteki tekrar DB'ye gitmeden kesilir; tekrar anahtarı doğrulamanın baktığı kanonik (küçük harf) biçimdir.
    if (imzaTekrariMi(girdi.imza.toLowerCase(), girdi.simdiMs)) {
      gunluk('uyari', 'webhook-yetkisiz', { imza: 'tekrar' })
      return yetkisiz()
    }

    // Gövde YALNIZ kimlik doğrulandıktan sonra çözülür: kimliksiz çağıran ayrıştırma hatasıyla iç durum öğrenemez.
    let cozulmus: unknown
    try {
      cozulmus = JSON.parse(girdi.hamGovde)
    } catch {
      return { durum: 400, govde: { error: 'Invalid JSON body' } }
    }
    if (cozulmus === null || typeof cozulmus !== 'object') {
      return { durum: 400, govde: { error: 'Invalid JSON body' } }
    }
    if (olayKimligi(cozulmus) === null) return { durum: 400, govde: { error: 'Missing event_id' } }
    const yuk = yukSemasi.safeParse(cozulmus)
    if (!yuk.success) return { durum: 400, govde: { error: 'Invalid payload' } }
    const veri = yuk.data

    // BATCH olay sayısı sınırı: şekil geçerli, ama bu çağrıya sığmıyor. Olay kimliği TÜKETİLMEDEN 413 (tam sınırdaki 500 olay geçer).
    if (veri.type === 'BATCH' && veri.events.length > BATCH_OLAY_SINIRI) {
      gunluk('uyari', 'webhook-batch-cok-olay', { olaySayisi: veri.events.length, sinir: BATCH_OLAY_SINIRI })
      return { durum: 413, govde: { error: 'Too many events', azami: BATCH_OLAY_SINIRI } }
    }

    // ALT-76 PR 3 · KALICI tekrar koruması (BATCH'te de ZARF başına bir kez: kimlik kök `event_id`). RPC ulaşılamazsa
    // 503 (fail-closed): korumasız işlemek yerine olay tazelenmez.
    const olay = await bag.olayTuket({ zamanSn: girdi.zamanSn, hamGovde: girdi.hamGovde, imza: girdi.imza })
    if (olay === 'tekrar' || olay === 'reddedildi') {
      gunluk('uyari', 'webhook-yetkisiz', { olay })
      return yetkisiz()
    }
    if (olay !== 'yeni') return { durum: 503, govde: { error: 'Service Unavailable' } }

    if (veri.type === 'BATCH') return batchTazele(veri.events, bag)

    const webhookOlayi: WebhookOlayi = {
      type: veri.type,
      table: veri.table,
      record: veri.record ?? null,
      old_record: veri.old_record ?? null,
    }
    const { table, type } = webhookOlayi
    const zaman = new Date(girdi.simdiMs).toISOString()
    const karar = tazelemeKarari(webhookOlayi)

    if (karar.sonuc === 'kiraci-yok') {
      gunluk('hata', 'webhook-kiraci-yok', { table, type })
      return { durum: 400, govde: { error: 'Missing tenant_id' } }
    }
    if (karar.sonuc !== 'tazele') {
      // Tanınmayan tablo ya da ilgisiz satır: iş yok ama görünür (yanıtta `neden`, günlükte kayıt).
      gunluk('bilgi', 'webhook-tazeleme-yok', { table, type, neden: karar.sonuc })
      return { durum: 200, govde: { revalidated: false, neden: karar.sonuc, event: { table, type }, timestamp: zaman } }
    }

    for (const e of karar.etiketler) bag.tazele(e.etiket, e.profil)
    if (karar.uyarilar.length > 0) gunluk('uyari', 'webhook-tazeleme-uyari', { table, type, uyarilar: karar.uyarilar })
    gunluk('bilgi', 'webhook-tazelendi', { table, type, etiketSayisi: karar.etiketler.length })

    return {
      durum: 200,
      govde: {
        revalidated: true,
        event: { table, type },
        revalidatedTags: karar.etiketler.map((e) => ({ tag: e.etiket, profile: e.profil })),
        uyarilar: karar.uyarilar,
        // UPDATE'te `old_record` eksik: eski adres bilinemedi (görünür güvenli düşüş).
        eskiDegerYok: karar.eskiDegerYok,
        timestamp: zaman,
      },
    }
  } catch (error: unknown) {
    // ALT-76: iç hata metni çağırana dönmez; ayrıntı yalnız sunucu günlüğündedir.
    gunluk('hata', 'webhook-ic-hata', { ileti: error instanceof Error ? error.message : String(error) })
    return { durum: 500, govde: { error: 'Internal error' } }
  }
}
