import { revalidateTag } from 'next/cache'
import { after, NextResponse, type NextRequest } from 'next/server'

import { isitmaGerekli } from '@/lib/baslangic/isitma'
import { hesapEtkilendiMi, webhookSonrasiIsit } from '@/lib/baslangic/isitma-tetik'
import { fanVeriBelleginiDusur } from '@/lib/katalog/sayfa/fan-veri-bellegi'
import { nextProfili } from '@/lib/tazeleme/etiket'
import { GOVDE_SINIRI_BAYT, sinirliGovdeOku } from '@/lib/tazeleme/govde'
import { gunluk } from '@/lib/tazeleme/gunluk'
import { webhookIstemcisi } from '@/lib/tazeleme/istemci'
import { webhookIsle } from '@/lib/tazeleme/isle'
import { olayTuket } from '@/lib/tazeleme/olay'

/**
 * İmzalı önbellek tazeleme ucu (ALT-261 Dalga 0 parça H; plan §2.11). Eski sitenin `/api/webhook/supabase` ucunun AYNI YOLLA
 * taşınmasıdır: canlı DB tetiği (`handle_supabase_webhook`) hedef olarak bu yolu çağırıyor (geçiş kitabı satır 79: hedef
 * değişmez); yol bulunamazsa tetik 404 alır ve vitrin sessizce bayatlar.
 *
 * Aynı kalanlar: yol, yöntem, ortam değişkeni adları (`SUPABASE_WEBHOOK_SECRET`, rotasyon için `_NEXT`), başlık adları
 * (`x-webhook-timestamp`, `x-webhook-signature`), imza biçimi `HMAC-SHA256(secret, "<zaman damgası>.<ham gövde>")` hex,
 * 5 dakikalık pencere, bellek içi + DB (`webhook_olay_tuket`) tekrar koruması, fail-closed (sır yoksa 401, RPC yoksa 503).
 * Değişen yalnız tazeleme eşlemesi: tablo -> sayfa YOLU yerine tablo -> ETİKET (`lib/tazeleme/esleme.ts`, rota modülünden);
 * etiket anahtarında kiracı ve dil var; profil `anlik` ({ expire: 0 }: fiyat, satış kipi, yayın durumu) ya da 'max'.
 *
 * Eklenen (ALT-313 P1): aynı uç TOPLU (`type: 'BATCH'`, `events: [...]`) zarfı da kabul eder; tek olay biçimi ve yanıtı
 * değişmedi. İmza, tekrar koruması ve gövde sınırı zarf başına bir kez uygulanır; sözleşme `lib/tazeleme/isle.ts` başlığındadır.
 *
 * Çağıran sınıfı (edge-function-security-standard.md §2 karşılığı; bu uç Edge Function değil Next rotasıdır): (c) imzalı dış
 * çağıran. DB tetiği pg_net ile gelir, JWT gönderemez; tek kimlik kanıtı HMAC imzası + zaman damgası + olay kimliğidir.
 * İş mantığı `lib/tazeleme/isle.ts`'te (DB'siz, Next'siz test edilir); bu dosya yalnız başlık, ortam ve `revalidateTag` bağı.
 */
export const dynamic = 'force-dynamic'
// `node:crypto` (HMAC) için: Edge çalışma zamanında bu uç çalışmaz.
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    // ALT-76: imza HAM gövde üzerinden doğrulanır; gövde bir kez okunur, JSON olarak sonra çözülür.
    // Boyut sınırı imzadan ÖNCE (lib/tazeleme/govde.ts): aşan istek 413, olay kimliği tüketilmez.
    const govde = await sinirliGovdeOku(request)
    if (govde.tur === 'buyuk') {
      gunluk('uyari', 'webhook-govde-buyuk', { sinir: GOVDE_SINIRI_BAYT })
      return NextResponse.json({ error: 'Payload too large' }, { status: 413 })
    }
    const hamGovde = govde.metin
    const secrets = [process.env.SUPABASE_WEBHOOK_SECRET, process.env.SUPABASE_WEBHOOK_SECRET_NEXT].filter(
      (s): s is string => typeof s === 'string' && s.length > 0,
    )
    const tazelenenler: string[] = []
    const anlikTazelenenler: string[] = []
    const sonuc = await webhookIsle(
      {
        hamGovde,
        zamanSn: request.headers.get('x-webhook-timestamp'),
        imza: request.headers.get('x-webhook-signature'),
        secrets,
        simdiMs: Date.now(),
      },
      {
        olayTuket: async (a) => {
          const istemci = webhookIstemcisi(process.env)
          if (istemci === null) {
            gunluk('hata', 'webhook-istemci-yok', { not: 'NEXT_PUBLIC_SUPABASE_URL ya da NEXT_PUBLIC_SUPABASE_ANON_KEY tanımsız' })
            return 'hata'
          }
          return olayTuket(istemci, a)
        },
        tazele: (etiket, profil) => {
          revalidateTag(etiket, nextProfili(profil))
          tazelenenler.push(etiket)
          if (profil === 'anlik') anlikTazelenenler.push(etiket)
        },
      },
    )
    // URN-436: hesapla veri setini düşüren etiket tazelendiyse ilk müşteri soğuk okumayı beklemesin; yanıttan SONRA,
    // tek uçuşlu (ardışık webhook'lar en çok 2 tur eder). Yalnız üretim sunucusunda; hata yanıtı etkilemez.
    // Süreç içi son-iyi-değer katmanı (URN-436, `fan-veri-bellegi.ts`): zaman damgalı; bu andan önce okunmuş değer bayat olur (etiketler
    // istek sonunda işlense de damga yeter). `anlik` (yayın durumu) ise eski değer sunulmaz, okuma taze değeri bekler; `max` eskiyi sunar, arkada yeniler.
    if (hesapEtkilendiMi(tazelenenler)) fanVeriBelleginiDusur({ anlik: hesapEtkilendiMi(anlikTazelenenler) })
    if (hesapEtkilendiMi(tazelenenler) && isitmaGerekli(process.env)) {
      try {
        after(() => webhookSonrasiIsit(process.env.PORT ?? '3000'))
      } catch (hata: unknown) {
        // Isıtma kurulamazsa (istek bağlamı yok vb.) tazeleme zaten yapıldı: webhook 500 DÖNMEZ (gönderen boşuna yeniden dener).
        gunluk('uyari', 'webhook-isitma-kurulamadi', { ileti: hata instanceof Error ? hata.message : String(hata) })
      }
    }
    return NextResponse.json(sonuc.govde, { status: sonuc.durum })
  } catch (error: unknown) {
    gunluk('hata', 'webhook-istek-hatasi', { ileti: error instanceof Error ? error.message : String(error) })
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
