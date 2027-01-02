// Çağıran sınıfı: (c) DB tetiği (pg_net) — paylaşılan sır + ZORUNLU timestamp replay guard
//
// NİÇİN BU UÇ VAR (T068-VH · 2026-08-17)
// -------------------------------------
// Teklif/RFQ modülü (T067) uçtan uca canlı ama müşteri talebini gönderdikten sonra
// HİÇBİR onay almıyordu: ekranda "gönderildi" yazısı vardı, e-posta kutusunda hiçbir şey.
// Sipariş tarafında bu boşluk kapalı (`order-confirmation`), teklif tarafında açıktı.
//
// NİÇİN İSTEMCİDEN DEĞİL, DB TETİĞİNDEN
// --------------------------------------
// Teklif kaydı İSTEMCİDE oluşuyor (`quoteService.createQuoteRequest`). E-postayı oradan
// tetiklemek iki şeyi birden bozardı: (1) istemci kapanır/ağ düşerse kayıt DB'de kalır
// ama e-posta HİÇ gitmez — yani "gönderildi" yalanı sessizce sürer; (2) uç, istemciden
// çağrılabilir olmak zorunda kalır ve spam yüzeyi doğar. Tetik, e-postayı VERİNİN
// KENDİSİNE bağlar: satır yazıldıysa bildirim yolu işlemiştir.
//
// NİÇİN "webhook" ADINDA
// -----------------------
// Bu uç sınıf (c)'dir ve `verify_jwt = false` ile çalışır; tek kimlik kanıtı gövdedeki
// sırdır. Adında `webhook` geçmesi tesadüf DEĞİL: `INV-EDGE-SECURITY` R9 kapısı webhook
// uçlarını ADA göre seçip HMAC/sır + ZORUNLU timestamp guard'ı zorunlu kılar. Ad böyle
// seçilerek uç, kapının KAPSAMI İÇİNDE doğar — sonradan "acaba kapsıyor mu" sorusu kalmaz.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

import { checkRateLimit } from '../_shared/rate_limit.ts'
import { DEFAULT_TENANT_ID } from '../_shared/tenant.ts'
import { getTenantBranding, VARSAYILAN_GONDERICI } from '../_shared/tenant_config.ts'
import { kacir } from '../_shared/kodlama.ts'
import { metniMaskele } from '../_shared/maske.ts'
import { timingSafeEquals, webhookImzaGecerli } from '../_shared/sabit_zaman.ts'
import { icBildirimOlustur, musteriOnayAnahtari } from './ic_bildirim.ts'

const SKEW_MS = 5 * 60 * 1000 // 5 dk tolerans (returns-webhook ile aynı pencere)
const KULLANICI_SAATLIK = 5 // REC-380: oturumlu kullanıcı başına saatlik teklif e-postası (misafir e-posta sınırıyla aynı)
const KIRACI_SAATLIK = 30 // REC-380: kiracı başına saatlik iç bildirim (Resend günlük kota 100)

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

interface QuotePayload {
  quote_id?: string
  record?: { id?: string }
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

    const raw = await req.text()

    // ── Sıra kutsal: (1) kimlik kanıtı → (2) replay guard → (3) ancak sonra DB ────────
    const secret = Deno.env.get('QUOTE_WEBHOOK_SECRET') || ''
    if (!secret) return json({ error: 'CONFIG_MISSING' }, 500) // fail-closed: sır yoksa çalışma

    const sign = req.headers.get('x-signature') || ''
    const token = req.headers.get('x-webhook-secret') || ''
    // İmzalı yol (ALT-138 sözleşmesi, returns-webhook ile aynı): imza `<x-timestamp>.<x-event-id>.<ham gövde>`
    // üzerindedir; zaman ya da olay kimliği eksikse imzalı yol reddedilir (webhookImzaGecerli fail-closed).
    const tsHeader = req.headers.get('x-timestamp') || ''
    const eventId = (req.headers.get('x-event-id') || '').trim()
    let authorized = false
    if (sign) authorized = await webhookImzaGecerli(secret, tsHeader.trim(), eventId, raw, sign)
    // ISTISNA-OPS293-D1 (15 Kasim 2026): duz secret yolu; kapanis D2 migration paketiyle (3 gonderen SQL imzali yollayinca). Silinmeden once SQL gondericiler imzalanmali.
    if (!authorized && token) authorized = timingSafeEquals(token, secret)
    if (!authorized) return json({ error: 'unauthorized' }, 401)

    // Timestamp ZORUNLU. "Başlık varsa kontrol et" fail-OPEN'dır: göndermeyen çağıran için
    // guard hiç çalışmaz (§3.5 — yeni kapıya geçiş modu konmaz).
    if (!tsHeader) return json({ error: 'missing_timestamp' }, 401)
    const t = /^\d+$/.test(tsHeader.trim()) ? parseInt(tsHeader.trim(), 10) : Date.parse(tsHeader)
    if (!t || Math.abs(Date.now() - t) > SKEW_MS) return json({ error: 'stale_timestamp' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
    if (!supabaseUrl || !serviceKey) return json({ error: 'CONFIG_MISSING' }, 500)

    let payload: QuotePayload = {}
    try {
      payload = JSON.parse(raw) as QuotePayload
    } catch {
      return json({ error: 'invalid_json' }, 400)
    }
    const quoteId = payload.quote_id || payload.record?.id
    if (!quoteId) return json({ error: 'quote_id_required' }, 400)

    const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })

    const { data: quote, error: quoteErr } = await supabase
      .from('venthub_quotes')
      .select('id, tenant_id, user_id, status, created_at, request_email_sent_at, contact_email, contact_name, contact_phone, source')
      .eq('id', quoteId)
      .maybeSingle()
    // Okuma düştüyse 503: "bakamadım" ile "yok" AYNI cevaba düşmemeli. ⚠pg_net TEK ATIMLIKTIR
    // (net.http_post yeniden denemez — güvenlik incelemesi 2026-09-23); 5xx yalnız
    // net._http_response'ta ve log'da görünür, kendiliğinden tekrar çağrı YOKTUR.
    if (quoteErr) return json({ error: 'quote_lookup_failed' }, 503)
    if (!quote) return json({ error: 'quote_not_found' }, 404)

    // ── ELLE AÇILAN TASLAK (STS-130) ────────────────────────────────────────────────
    // source = 'manual' panelden elle açılan taslaktır, müşteri talebi DEĞİL: hiçbir ileti, deftere satır ya da
    // damga yazılmaz. Tetik (WHEN) ve işlev gövdesi zaten çağırmaz; bu, elle/yanlış çağrıya karşı üçüncü katmandır.
    // İdempotency ve alıcı çözümünden ÖNCE durur (200: çağıran açısından iş tamam).
    // ⚠ Bu uç bugün yalnız TALEP olayını işler. Yayım olayı (published) buraya eklenirse bu süzgeç onu da yutar:
    // yayım dalı yazılırken olay ayrımı (talep / yayım) bu manual süzgecinden ÖNCE gelmelidir.
    if (quote.source === 'manual') {
      return json({ ok: true, atlandi: true, skipped: 'manual_source', quote_id: quote.id }, 200)
    }

    // ── İDEMPOTENCY ────────────────────────────────────────────────────────────────
    // Tetik yeniden kurulur, uç elle yeniden çağrılır, migration yeniden koşar — hepsinde bu
    // uç ikinci kez çağrılabilir. Damga DB'de tutulur (bellekte değil): aynı teklif için
    // ikinci e-posta ASLA gitmez. 200 dönülür çünkü çağıran açısından iş TAMAMDIR.
    if (quote.request_email_sent_at) {
      return json({ ok: true, skipped: 'already_sent', quote_id: quote.id }, 200)
    }

    // ⭐ALICI = `contact_email`, TEK DAL (REC-117, 2026-09-08 red-team bulgusu).
    //
    // Eskiden burada `supabase.auth.admin.getUserById(quote.user_id)` vardı ve alıcı
    // AUTH KAYDINDAN okunuyordu. Misafir teklifinde `user_id` NULL'dır — o çağrı 503
    // `user_lookup_failed` döndürürdü ve E-POSTA HİÇ GİTMEZDİ. Dahası bu uç
    // `quote_email_events` defterine YAZMIYOR, `pg_net` de ateşle-unut çalışıyor: arıza
    // hiçbir yerde satır bırakmazdı. Yani Recep'in kararının ikinci yarısı — "belirli
    // bilgiler olmadan teklif ve BİLGİLENDİRME yürümez" — sessizce karşılanmamış olurdu.
    //
    // Tek dal iki sebeple doğru: (1) `contact_email` her teklifte NOT NULL (prod ölçümü,
    // 2026-09-08), yani daima bir değer bulunur; (2) teklif yanıtının gitmesi gereken adres,
    // kullanıcının FORMDA yazdığı adrestir — üyeli akışta da o alan formdan doldurulur.
    const to = (quote.contact_email || '').trim()
    if (!to) return json({ error: 'quote_has_no_contact_email' }, 422)

    // ⭐OTURUMLU KAYITTA ÇAPRAZ DOĞRULAMA (güvenlik incelemesi, bulgu 7).
    //
    // Alıcının tek dala inmesinin bir yan etkisi var: `authenticated` rolünün
    // `contact_email` üzerinde INSERT grant'i var (quote_v2_schema §8), yani PostgREST'e
    // doğrudan yazan oturumlu bir kullanıcı `contact_email`'e BAŞKASININ adresini koyup
    // VentHub'dan ona e-posta gönderttirebilirdi. Misafir kaydında (`user_id` NULL) böyle
    // bir sorun yok — orada zaten hesap yok ve uç kendi kapılarını uyguluyor.
    //
    // Hesap sahibinin kendi teklifini BAŞKA bir adrese istemesi meşru olabilir (muhasebe,
    // satın alma birimi), o yüzden gönderim ENGELLENMİYOR; ayrışma DEFTERE yazılıyor.
    // Engellemek meşru bir kullanımı kırardı, susmak ise röleyi görünmez bırakırdı.
    if (quote.user_id) {
      const { data: userInfo } = await supabase.auth.admin.getUserById(quote.user_id)
      const authEposta = (userInfo?.user?.email || '').trim().toLowerCase()
      if (authEposta && authEposta !== to.toLowerCase()) {
        await supabase.from('quote_email_events').insert({
          quote_id: quote.id,
          email_to: to,
          subject: 'contact_email auth e-postasindan AYRISIYOR',
          provider: 'guard',
          status: 'mismatch',
          error: 'contact_email != auth.email (bulgu 7 — kayit, engelleme degil)',
        })
      }
    }

    // ⭐KALEM YARIŞI (güvenlik incelemesi 2026-09-23, bulgu 4): misafir uç önce BAŞLIĞI yazar
    // (tetik orada ateşler), kalemleri AYRI istekle sonra yazar. Bu uç kalemleri onlardan önce
    // okuyabilir → "kalem bulunamadı" diyen bildirim. Kısa bekleyip yeniden okunur; yine boşsa
    // bildirim kalemsiz gider (kalemsiz teklif meşru olabilir) ama bu durum log'a yazılır.
    let items: Array<{ product_name: string | null; qty: number | null; note: string | null }> = []
    for (let deneme = 0; deneme < 4; deneme++) {
      if (deneme > 0) await new Promise((r) => setTimeout(r, 500 * deneme))
      const { data, error: itemsErr } = await supabase
        .from('venthub_quote_items')
        .select('product_name, qty, note')
        .eq('quote_id', quote.id)
      if (itemsErr) return json({ error: 'items_lookup_failed' }, 503)
      items = data ?? []
      if (items.length) break
    }
    if (!items.length) console.warn('[quote-notification-webhook] kalem yok (3 sn beklendi)', { quote_id: quote.id })

    const resendApiKey = Deno.env.get('RESEND_API_KEY') || ''
    if (!resendApiKey) return json({ error: 'CONFIG_MISSING' }, 500)
    const emailFrom = Deno.env.get('EMAIL_FROM') || VARSAYILAN_GONDERICI

    // ⭐HTML KAÇIŞI — ZORUNLU (güvenlik incelemesi 2026-09-09, KRİTİK bulgu 1).
    //
    // `product_name` e-posta gövdesine KAÇIŞSIZ giriyordu. Misafir teklif akışı açılınca
    // bu, kimliksiz bir uçtan tetiklenebilir hâle geldi: saldırgan alıcıya kurbanın
    // adresini, ürün adına `<a href="https://evil.tld">Ödemeyi tamamlayın</a>` yazar ve
    // kurban VentHub alan adından bir KİMLİK AVI e-postası alırdı. İki kapı birden kondu:
    // misafir uçta ad artık DB'den çözülüyor (istemciden alınmıyor) ve burada kaçış var.
    // İkisi ayrı katman: biri kaynağı, diğeri çıktıyı korur. (`kacir` artık `_shared/kodlama.ts`'te;
    // iç bildirim de aynı kaçışı kullanır. Kapı: INV-CIKTI-KODLAMA-1.)

    const kalemlerHtml = (items ?? [])
      .map((i) => `<li>${kacir(i.product_name)} — ${kacir(i.qty)} adet</li>`)
      .join('')
    const kisaId = quote.id.slice(0, 8).toUpperCase()
    const subject = `Teklif talebiniz alındı (#${kisaId})`
    const html = [
      '<div style="font-family:Arial,Helvetica,sans-serif;line-height:1.6">',
      '<h2>Teklif talebiniz bize ulaştı</h2>',
      `<p><strong>#${kacir(kisaId)}</strong> numaralı teklif talebinizi aldık. Ekibimiz kalemleri fiyatlandırıp size dönecek.</p>`,
      kalemlerHtml ? `<p>Talebinizdeki ürünler:</p><ul>${kalemlerHtml}</ul>` : '',
      // ⭐MİSAFİR DALI (güvenlik incelemesi, bulgu 9): metin "hesabınızdaki Tekliflerim
      // sayfasından" diyordu — ama misafirin hesabı YOK ve prospect belge cetvel §7/R17
      // gereği müşteri portalında GÖRÜNMEZ. Yani e-posta, var olmayan bir yere yönlendirip
      // kullanıcıyı boşuna aratacaktı. Vaat, gerçekten yapabildiğimiz şey kadar olmalı.
      quote.user_id
        ? '<p>Teklifiniz hazır olduğunda hesabınızdaki <em>Tekliflerim</em> sayfasından görüntüleyip onaylayabilir ya da reddedebilirsiniz.</p>'
        : '<p>Teklifiniz hazır olduğunda size bu e-posta adresinden döneceğiz. Dilerseniz bir hesap oluşturarak taleplerinizi tek yerden takip edebilirsiniz.</p>',
      '<p>Teşekkürler,<br><strong>VentHub Ekibi</strong></p>',
      '</div>',
    ].join('')

    // notification-standard §B3.3: defter hem başarıda hem başarısızlıkta satır bırakır.
    // Defter yazımı düşerse yutulmaz, log'a çıkar (§B4) — gönderimin sonucunu DEĞİŞTİRMEZ.
    const deftereYaz = async (satir: {
      email_to: string
      subject: string
      status: 'sent' | 'failed'
      provider_message_id?: string | null
      error?: string | null
    }) => {
      const { error: defterErr } = await supabase
        .from('quote_email_events')
        .insert({ quote_id: quote.id, provider: 'resend', ...satir })
      if (defterErr) {
        console.error('[quote-notification-webhook] defter yazilamadi', {
          quote_id: quote.id,
          status: satir.status,
          detay: defterErr.message,
        })
      }
    }

    // ⛔HIZ SINIRI — OTURUMLU YOL (REC-380, güvenlik incelemesi 2026-09-23 bulgu 1). `authenticated`
    // rolü venthub_quotes'a PostgREST'ten doğrudan yazabiliyor; misafir ucun IP/e-posta sayaçları bu
    // yolu GÖRMÜYOR. Bir hesap döngüyle satır yazıp her satırda iki e-posta (keyfi adrese müşteri
    // onayı + kiracıya iç bildirim) ürettirebilirdi. Kullanıcı başına saatte 5 (misafir e-posta
    // sınırıyla aynı). Aşılırsa HİÇBİR e-posta gitmez, defter + log'a yazılır, 429.
    // Sayaç ÖLÇÜLEMEZSE gönderim sürer (fail-open) ve bu log'a düşer: satır zaten DB'de, bildirimi
    // düşürmek meşru talebi sessizce kaybettirirdi (notification-standard §B4) — kötüye kullanım
    // riski ise tek istek kadar.
    const sayac = async (anahtar: string, limit: number): Promise<boolean> => {
      try {
        const { result } = await checkRateLimit(anahtar, supabaseUrl, serviceKey, { limit, windowSec: 3600 })
        return result.allowed
      } catch (e) {
        console.error('[quote-notification-webhook] hiz sayaci olculemedi (fail-open)', { anahtar, hata: String(e) })
        return true
      }
    }
    if (quote.user_id && !(await sayac(`quote-notify-user:${quote.user_id}`, KULLANICI_SAATLIK))) {
      console.warn('[quote-notification-webhook] kullanici hiz siniri asildi, e-posta YOK', { quote_id: quote.id })
      await deftereYaz({ email_to: to, subject, status: 'failed', error: `hiz_siniri: kullanici saatte ${KULLANICI_SAATLIK}` })
      return json({ error: 'rate_limited', quote_id: quote.id }, 429)
    }

    // Katman 1 (§B3.1): Resend Idempotency-Key — eşzamanlı ya da 24 saat içindeki tekrar
    // çağrıda ikinci e-posta ÜRETİLMEZ. Katman 2 = `request_email_sent_at` (yukarıda okunur).
    const resendGonder = (govde: Record<string, unknown>, anahtar: string) =>
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': anahtar,
        },
        body: JSON.stringify(govde),
      })

    // 409 = aynı Idempotency-Key daha önce kullanıldı (farklı gövde) ya da eşzamanlı istek sürüyor
    // (§B3.1). İkisinde de o e-posta ZATEN gönderildi/gönderiliyor → hata sayılmaz, adım geçilir.
    // Aksi hâlde kalemler sonradan yazıldığında yeniden çağrı iç bildirimi hiç göndermezdi.
    const resp = await resendGonder(
      { from: emailFrom, to: [to], subject, html, text: subject },
      musteriOnayAnahtari(quote.id),
    )

    if (!resp.ok && resp.status !== 409) {
      const govde = await resp.text().catch(() => '')
      // GÖNDERİLEMEDİ → damga ATILMAZ ve 5xx dönülür. Böylece pg_net'in yanıt defterinde
      // (net._http_response) başarısızlık GÖRÜNÜR olur; "ok" demek arızayı gizlerdi.
      console.error('[quote-notification-webhook] resend basarisiz', {
        quote_id: quote.id,
        status: resp.status,
        govde: metniMaskele(govde, 300),
      })
      await deftereYaz({ email_to: to, subject, status: 'failed', error: `resend ${resp.status}: ${metniMaskele(govde, 300)}` })
      return json({ error: 'send_failed', status: resp.status }, 502)
    }
    const musteriSonuc = resp.ok ? ((await resp.json().catch(() => null)) as { id?: string } | null) : null
    await deftereYaz({
      email_to: to,
      subject,
      status: 'sent',
      provider_message_id: musteriSonuc?.id ?? null,
      error: resp.ok ? null : 'resend 409: idempotent — onceden gonderilmis sayildi',
    })

    // ⭐İÇ BİLDİRİM (2026-09-23): kiracının destek adresine (VentHub: info@venthub.com.tr) yeni
    // talep haberi. Alıcı KİRACIDAN çözülür (CLAUDE.md kural 12) — sabit adres yazılmaz.
    // Başarısızsa damga ATILMAZ ve 502 döner: talep "işlendi" sayılmaz, arıza pg_net yanıt
    // defterinde + quote_email_events'te görünür. Kendiliğinden yeniden deneme YOK (pg_net tek
    // atım); elle yeniden çağrıda müşteri onayı 24 saat içinde Idempotency-Key ile üretilmez.
    //
    // ⛔KİRACI SIZINTISI KAPISI (güvenlik incelemesi 2026-09-23, bulgu 2): `getTenantBranding`
    // kiracı okuması düşerse SESSİZCE ortama/`info@venthub.com.tr`'ye düşer. Gönderen adı için bu
    // kabul edilebilir, ALICI için değil: kiracı B'nin müşteri verisi VentHub kutusuna giderdi.
    // Varsayılan kiracı dışındaki her kiracının alıcısı kendi `tenants.config`'inden okunur;
    // okunamazsa 503 (sabit adrese düşüş YOK).
    const marka = await getTenantBranding(quote.tenant_id)
    let icAlici = ''
    if (quote.tenant_id === DEFAULT_TENANT_ID) {
      icAlici = (marka.supportEmail || '').trim()
    } else {
      const { data: kiraci, error: kiraciErr } = await supabase
        .from('tenants')
        .select('config')
        .eq('id', quote.tenant_id)
        .maybeSingle()
      if (kiraciErr) return json({ error: 'tenant_lookup_failed', quote_id: quote.id }, 503)
      const cfg = (kiraci?.config ?? {}) as Record<string, string>
      icAlici = (cfg.support_email || cfg.supportEmail || '').trim()
    }
    if (!icAlici) {
      console.error('[quote-notification-webhook] kiracinin destek adresi yok', { quote_id: quote.id })
      await deftereYaz({ email_to: '', subject: 'ic bildirim', status: 'failed', error: 'supportEmail bos' })
      return json({ error: 'internal_recipient_missing', quote_id: quote.id }, 500)
    }
    // Kiracı başına iç bildirim tavanı (REC-380): Resend günlük kotası 100; bir saatte 30'dan fazla
    // iç bildirim kötüye kullanım işaretidir. Aşılırsa iç bildirim ATLANIR (müşteri onayı gitti),
    // defter + log'a yazılır ve damga basılır — talep panelde görünür, kota korunur.
    const icIzinli = await sayac(`quote-notify-tenant:${quote.tenant_id}`, KIRACI_SAATLIK)
    if (!icIzinli) {
      console.warn('[quote-notification-webhook] kiraci ic bildirim tavani asildi, ic bildirim ATLANDI', { quote_id: quote.id })
      await deftereYaz({ email_to: icAlici, subject: 'ic bildirim', status: 'failed', error: `hiz_siniri: kiraci saatte ${KIRACI_SAATLIK}` })
    }
    // SITE_URL yoksa panel bağlantısı konmaz (sabit adrese düşüş YOK, INV-CONFIG-1) ve bu görünür olur.
    const siteUrl = Deno.env.get('SITE_URL') ?? null
    if (!siteUrl) console.warn('[quote-notification-webhook] SITE_URL tanimsiz — ic bildirimde panel baglantisi YOK', { quote_id: quote.id })
    const ic = icBildirimOlustur({
      quoteId: quote.id,
      source: quote.source,
      contactName: quote.contact_name,
      contactEmail: to,
      contactPhone: quote.contact_phone,
      kalemler: items ?? [],
      panelTabanUrl: siteUrl,
    }, kacir)
    if (icIzinli) {
      const icResp = await resendGonder(
        { from: marka.emailFrom || emailFrom, to: [icAlici], reply_to: to, subject: ic.subject, html: ic.html, text: ic.text },
        ic.idempotencyKey,
      )
      if (!icResp.ok && icResp.status !== 409) {
        const govde = await icResp.text().catch(() => '')
        console.error('[quote-notification-webhook] ic bildirim basarisiz', {
          quote_id: quote.id,
          status: icResp.status,
          govde: metniMaskele(govde, 300),
        })
        await deftereYaz({ email_to: icAlici, subject: ic.subject, status: 'failed', error: `resend ${icResp.status}: ${metniMaskele(govde, 300)}` })
        return json({ error: 'internal_notify_failed', status: icResp.status, quote_id: quote.id }, 502)
      }
      const icSonuc = icResp.ok ? ((await icResp.json().catch(() => null)) as { id?: string } | null) : null
      await deftereYaz({
        email_to: icAlici,
        subject: ic.subject,
        status: 'sent',
        provider_message_id: icSonuc?.id ?? null,
        error: icResp.ok ? null : 'resend 409: idempotent — onceden gonderilmis sayildi',
      })
    }

    // Damgayı ancak GÖNDERİM BAŞARILI olduktan sonra at.
    const { error: stampErr } = await supabase
      .from('venthub_quotes')
      .update({ request_email_sent_at: new Date().toISOString() })
      .eq('id', quote.id)
    if (stampErr) {
      // E-posta GİTTİ ama damga düştü: bir sonraki tetik ikinci e-posta gönderir.
      // Yutma — görünür kıl (tek fazla e-posta, sessiz belirsizlikten iyidir).
      console.error('[quote-notification-webhook] damga yazilamadi', {
        quote_id: quote.id,
        detay: stampErr.message,
      })
      return json({ error: 'stamp_failed_email_sent', quote_id: quote.id }, 500)
    }

    return json({ ok: true, quote_id: quote.id, sent_to_domain: to.split('@')[1] ?? null }, 200)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[quote-notification-webhook] beklenmeyen hata', msg)
    return json({ error: 'internal_error' }, 500)
  }
})
