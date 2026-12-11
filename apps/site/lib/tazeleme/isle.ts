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

const kayit = z.record(z.string(), z.unknown())

/** Tetiğin gönderdiği gövde (`handle_supabase_webhook`: `to_jsonb(NEW/OLD)` + `event_id`). */
const yukSemasi = z.object({
  event_id: z.string(),
  type: z.enum(['INSERT', 'UPDATE', 'DELETE']),
  table: z.string().min(1).max(128),
  record: kayit.nullish(),
  old_record: kayit.nullish(),
})

const yetkisiz = (): IsleSonucu => ({ durum: 401, govde: { error: 'Unauthorized' } })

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

    // ALT-76 PR 3 · KALICI tekrar koruması. RPC ulaşılamazsa 503 (fail-closed): korumasız işlemek yerine olay tazelenmez.
    const olay = await bag.olayTuket({ zamanSn: girdi.zamanSn, hamGovde: girdi.hamGovde, imza: girdi.imza })
    if (olay === 'tekrar' || olay === 'reddedildi') {
      gunluk('uyari', 'webhook-yetkisiz', { olay })
      return yetkisiz()
    }
    if (olay !== 'yeni') return { durum: 503, govde: { error: 'Service Unavailable' } }

    const webhookOlayi: WebhookOlayi = {
      type: yuk.data.type,
      table: yuk.data.table,
      record: yuk.data.record ?? null,
      old_record: yuk.data.old_record ?? null,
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
