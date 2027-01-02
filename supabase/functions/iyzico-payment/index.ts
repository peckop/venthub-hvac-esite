// Çağıran sınıfı: (a) oturumlu müşteri tarayıcısı — getUser(jwt) + sahiplik kapısı
//
// NİÇİN BU KAPI VAR (T026-VH Adım 4 · 2026-08-15)
// Bu uç `venthub_orders` satırı YAZAR ve `user_id` kolonunu doldurur. 2026-08-15'e kadar
// o değer doğrudan istek gövdesinden geliyordu (`requestData.user_id`) ve yalnız "boş mu"
// diye bakılıyordu. `verify_jwt = true` olması yetmez: anon key de GEÇERLİ bir JWT'dir ve
// frontend paketinde herkese açıktır → pratikte herkes BAŞKASININ `user_id`'siyle sipariş
// oluşturabiliyordu (cetvel §3.2: "gövdeden gelen user_id asla yetki kaynağı olamaz").
// Artık kimlik `resolveCaller` içindeki TEK `auth.getUser(<jwt>)` çağrısından gelir; tenant
// de aynı doğrulanmış kimliğin `user_profiles` satırından türetilir (cetvel §3.9 · plan §4).
import Iyzipay from "npm:iyzipay";

import {
    CallerConfigError,
    type CallerContext,
    CallerLookupError,
    resolveCaller,
    TenantMismatchError,
} from '../_shared/caller.ts'
import { resolveIyzicoBase } from '../_shared/config_audit.ts'
import { getCorsHeaders } from '../_shared/cors.ts'
import { istemciIpHam, istemciIpKova } from '../_shared/istemci_ip.ts'
// Maske + hata ayıklama bayrağı tek yerde (güvenlik karnesi 2026-11 S1).
import { hataAyiklamaAcik, maskAd, maskEposta, maskTelefon, metniMaskele, nesneyiMaskele, sirDurumu } from '../_shared/maske.ts'
import { buildAllowedOrigins, isOriginAccepted, pickRedirectOrigin } from '../_shared/origins.ts'
import { raiseRevenueAlarm } from '../_shared/revenue_alarm.ts'
import { denemeSiparisiKaydet, satisKipiKarari } from '../_shared/satis_kipi.ts'


/**
 * @file Supabase Edge Function - Iyzico Payment
 * IDE help: Declare Deno for environments without Deno extension
 */
declare const Deno: {
    serve: (handler: (req: Request) => Promise<Response> | Response) => void;
    env: {
        get: (key: string) => string | undefined;
    };
};

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

    // T043-VH: allowlist artik YALNIZ `ALLOWED_ORIGINS`'ten degil, site adresi
    // degiskenlerinden de kuruluyor. Eskiden `ALLOWED_ORIGINS` bos olunca koken denetimi
    // tamamen kapaniyordu (fail-open); artik `PUBLIC_SITE_URL`/`FRONTEND_URL`/`SITE_URL`
    // tanimliysa denetim kendiliginden SILAHLANIR. Detay: `_shared/origins.ts`.
    const origin = req.headers.get('origin') || '';
    const allowlist = buildAllowedOrigins({
        PUBLIC_SITE_URL: Deno.env.get('PUBLIC_SITE_URL'),
        FRONTEND_URL: Deno.env.get('FRONTEND_URL'),
        SITE_URL: Deno.env.get('SITE_URL'),
        ALLOWED_ORIGINS: Deno.env.get('ALLOWED_ORIGINS'),
    });
    const okOrigin = isOriginAccepted(allowlist, origin);
    const requestId = (typeof crypto?.randomUUID === 'function') ? crypto.randomUUID() : String(Date.now());

    if (req.method === 'OPTIONS') {
        return new Response(null, { status: 200, headers: corsHeaders });
    }

    if (!okOrigin && req.method !== 'OPTIONS') {
        return new Response(JSON.stringify({ error: 'forbidden_origin' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId } });
    }
    if (req.method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), {
            status: 405,
            headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
        });
    }
    // Content-Type & size checks
    const ct = (req.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
        return new Response(JSON.stringify({ error: 'unsupported_media_type' }), { status: 415, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId } });
    }
    const max = parseInt(Deno.env.get('MAX_BODY_KB') || '200', 10) * 1024;
    const cl = parseInt(req.headers.get('content-length') || '0', 10) || 0;
    if (cl > max) {
        return new Response(JSON.stringify({ error: 'payload_too_large' }), { status: 413, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId } });
    }

    let debugEnabled = false;
    try {
        // S1 (güvenlik karnesi 2026-11): bayrak YALNIZ ortamdan. Eskiden `?debug=1` ya da
        // `x-debug: 1` gönderen her çağıran sunucu loguna istek dökümü yazdırabiliyordu.
        debugEnabled = hataAyiklamaAcik(Deno.env.get('IYZICO_DEBUG'));

        // Per-IP rate limiting
        try {
            const supabaseUrl = Deno.env.get('SUPABASE_URL') || ''
            const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''
            if (!supabaseUrl || !serviceRoleKey) {
                // T100-VH: SESSIZ ATLAMA BITTI. Davranis AYNI kaldi — hiz sinirlayici bozuksa
                // odemeyi oldurmuyoruz (fail-open bilincli bir tercih). Degisen tek sey GORUNURLUK:
                // eskiden bu dal hicbir iz birakmiyordu, yani sinirlayicinin HIC KOSMADIGI ile
                // kostugu disaridan AYNI goruniyordu. Alarmsiz fail-open, kapali kapiyla ayni
                // gorunur ve kimse fark etmez.
                console.error('rate_limit DEVRE DISI: SUPABASE_URL / SERVICE_ROLE_KEY eksik — odeme ucu sinirsiz calisiyor')
            }
            if (supabaseUrl && serviceRoleKey) {
                const ip = istemciIpKova(req.headers)
                const key = `iyzico:${ip}`
                const { checkRateLimit, rateLimitHeaders } = await import('../_shared/rate_limit.ts')
                const { result } = await checkRateLimit(key, supabaseUrl, serviceRoleKey, { limit: Number(Deno.env.get('PAYMENT_RATE_LIMIT_PER_MINUTE') || 30), windowSec: Number(Deno.env.get('PAYMENT_RATE_LIMIT_WINDOW_SEC') || 60) })
                if (!result.allowed) {
                    const rl = rateLimitHeaders(Number(Deno.env.get('PAYMENT_RATE_LIMIT_PER_MINUTE') || 30), result.remaining, result.resetAt)
                    return new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Çok fazla istek' } }), { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json', ...rl } })
                }
            }
        } catch (_e) {
            // KOSULSUZ: eskiden yalniz debugEnabled iken yaziliyordu, yani prod'da bozuk bir
            // sinirlayici TAMAMEN gorunmezdi. Hata ayiklama bayragi bir TESHIS anahtaridir;
            // bir guvenlik katmaninin sessizce dusmesini ona bagli birakmak, alarmi da kapatir.
            console.error('rate_limit COKTU — odeme ucu bu istekte sinirsiz gecti:', _e)
        }

        // S1: ad/soyad ve teslim alıcısı adı da maskelenir (eskiden yalnız e-posta ve telefon).
        type BuyerMin = { name?: string; surname?: string; email?: string; gsmNumber?: string; registrationAddress?: string; ip?: string }
        type AddressMin = { contactName?: string; address?: string }
        type PaymentMin = { buyer?: BuyerMin; shippingAddress?: AddressMin; billingAddress?: AddressMin;[k: string]: unknown }
        const adresMaskele = (a?: AddressMin) => a ? { ...a, contactName: maskAd(a.contactName), address: '***' } : undefined;
        const sanitize = (obj: PaymentMin) => ({
            ...obj,
            buyer: obj?.buyer ? { ...obj.buyer, name: maskAd(obj.buyer.name), surname: maskAd(obj.buyer.surname), email: maskEposta(obj.buyer.email), gsmNumber: maskTelefon(obj.buyer.gsmNumber), registrationAddress: '***', ip: '***' } : undefined,
            shippingAddress: adresMaskele(obj?.shippingAddress),
            billingAddress: adresMaskele(obj?.billingAddress),
        });
        if (debugEnabled) console.warn('İyzico Payment Request Started');

        interface IyzicoPaymentRequestData {
            /** Sonlu pozitif SAYI beklenir; başka her tür 400 `AMOUNT_INVALID` (tip bilerek geniş: doğrulama kodda). */
            amount?: unknown;
            cartItems?: Array<{ product_id: string; quantity: number; price?: number }>;
            /**
             * YETKİ KAYNAĞI DEĞİL. Sipariş sahibi DAİMA doğrulanmış JWT'den (`caller.user.id`)
             * alınır; bu alan yalnız "istemci kendini kim sanıyor" tutarlılık kontrolüdür
             * (uyuşmazlıkta 403). Buradan okunup bir yere YAZILMAZ.
             */
            user_id?: string | null;
            invoiceInfo?: Record<string, unknown> | null;
            invoiceType?: string | null;
            legalConsents?: Record<string, unknown> | null;
            shippingMethod?: string | null;
            customerInfo?: { name?: string; email?: string; phone?: string } | null;
            customer?: { name?: string; email?: string; phone?: string } | null;
            shippingAddress?: { fullAddress: string; city: string; postalCode: string } | null;
            shipping?: { fullAddress: string; city: string; postalCode: string } | null;
            shipping_address?: { fullAddress: string; city: string; postalCode: string } | null;
            billingAddress?: { fullAddress: string; city: string; postalCode: string } | null;
            billing?: { fullAddress: string; city: string; postalCode: string } | null;
            billing_address?: { fullAddress: string; city: string; postalCode: string } | null;
            couponCode?: string | null;
        }

        // Parse request body safely
        let requestData: IyzicoPaymentRequestData | null = null;
        try {
            const bodyText = await req.text();
            if (!bodyText || bodyText.trim().length === 0) {
                return new Response(JSON.stringify({
                    error: { code: 'VALIDATION_ERROR', message: 'İstek gövdesi boş olamaz' }
                }), {
                    status: 400,
                    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
                });
            }
            requestData = JSON.parse(bodyText);
        } catch {
            // S5: ayrıştırıcının iç hata metni istemciye dönmez; kod ve sabit mesaj yeterli.
            return new Response(JSON.stringify({
                error: { code: 'VALIDATION_ERROR', message: 'Geçersiz JSON formatı' }
            }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
            });
        }

        // ── Kimlik kapısı (cetvel §3.2 / §3.3) ─────────────────────────────────────
        // `resolveCaller` içinde `auth.getUser(<token>)` **tek kez** çağrılır — token açıkça
        // geçirilir, çünkü argümansız `getUser()` edge'de oturum deposu olmadığı için DAİMA
        // 401 verir (§3.3). Rol ve tenant AYNI `user_profiles` satırından, filtresi YALNIZ
        // doğrulanmış `id` olan tek sorguyla okunur; yani bu dosyada ikinci bir Auth ya da
        // profil round-trip'i YOKTUR.
        //
        // Gövde bilerek GEÇİLMİYOR (`resolveCaller(req)`): burası saf sınıf (a). Tek üretim
        // çağıranı `src/hooks/useCheckoutPayment.ts`; service_role ile çağıran bir kardeş uç
        // yok. Gövdeyi geçseydik service_role dalı gövdedeki `tenant_id`'yi kabul ederdi —
        // bu uçta böyle bir çağıran olmadığı için o yüzeyi hiç açmıyoruz.
        let caller: CallerContext | null = null
        try {
            caller = await resolveCaller(req)
        } catch (e) {
            if (e instanceof TenantMismatchError) {
                // Doğrulanmış `app_metadata.tenant_id` claim'i profil satırıyla çelişiyor.
                // UUID'ler YALNIZ log'a yazılır; cevap gövdesine kopyalanmaz (tenant.ts sözleşmesi).
                console.error('iyzico-payment tenant_mismatch:', requestId, e.profileTenantId, e.claimTenantId)
                return new Response(JSON.stringify({
                    error: { code: 'FORBIDDEN', message: 'Tenant doğrulanamadı' }
                }), {
                    status: 403,
                    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
                });
            }
            if (e instanceof CallerConfigError || e instanceof CallerLookupError) {
                // Fail-closed: profil sorgusu HATA verdiyse (satır yok değil) tenant'ı
                // "bilinmiyor" sayıp varsayılana düşmek kullanıcıyı YANLIŞ tenant'a yazardı.
                console.error('iyzico-payment caller resolution failed:', requestId, e.message)
                return new Response(JSON.stringify({
                    error: { code: 'CONFIG_ERROR', message: 'Sunucu yapılandırma hatası' }
                }), {
                    status: 500,
                    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
                });
            }
            throw e
        }

        // Authorization başlığı yok, JWT geçersiz, ya da yalnız anon key gönderilmiş
        // (`resolveCaller` bu üçünü de `kind: 'anon'` olarak döndürür) → 401.
        // `service_role` de burada reddedilir: bu uç sınıf (a)'dır, sipariş sahibi bir
        // KULLANICI olmak zorundadır.
        if (caller.kind !== 'user' || !caller.user) {
            return new Response(JSON.stringify({
                error: { code: 'UNAUTHORIZED', message: 'Oturum doğrulanamadı' }
            }), {
                status: 401,
                headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
            });
        }

        // Sipariş sahibi ve tenant: ikisi de DOĞRULANMIŞ kimlikten. İstekten değil.
        const user_id = caller.user.id
        const tenantId = caller.tenantId

        // Gövdedeki `user_id` artık yalnız TUTARLILIK kontrolüdür.
        // Neden "yok say" değil de 403: meşru istemci ya kendi oturumunun id'sini gönderir
        // ya da (oturum context'i henüz hidrate olmadıysa) `null` gönderir — ikisi de
        // aşağıdaki koşulu tetiklemez. DOLU ve FARKLI bir değer üreten tek senaryo
        // taahhüt-uyuşmazlığıdır (başkası adına sipariş denemesi ya da istemcide oturum
        // karışması); ikisini de sessizce doğru id'ye çevirmek gerçek hatayı gizlerdi.
        const claimedUserId = typeof requestData?.user_id === 'string' ? requestData.user_id.trim() : ''
        if (claimedUserId.length > 0 && claimedUserId !== user_id) {
            console.error('iyzico-payment identity_mismatch:', requestId, user_id, claimedUserId)
            return new Response(JSON.stringify({
                error: { code: 'FORBIDDEN', message: 'Kimlik uyuşmazlığı' }
            }), {
                status: 403,
                headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
            });
        }

        const amount = requestData?.amount
        const cartItems = requestData?.cartItems
        const invoiceInfo = requestData?.invoiceInfo
        const invoiceType = requestData?.invoiceType
        const legalConsents = requestData?.legalConsents
        const shippingMethod = requestData?.shippingMethod

        // Coalesce customer/shipping/billing from alternative keys and apply fallbacks
        let ci = requestData?.customerInfo || requestData?.customer || {}
        let shipAddr = requestData?.shippingAddress || requestData?.shipping || requestData?.shipping_address || null
        const billAddr = requestData?.billingAddress || requestData?.billing || requestData?.billing_address || null
        if (!shipAddr && billAddr) shipAddr = billAddr
        if (!ci?.name || String(ci.name).trim().length === 0) {
            const emailStr = String(ci?.email || '')
            const prefix = emailStr.includes('@') ? emailStr.split('@')[0] : 'Musteri'
            ci = { ...(ci || {}), name: prefix }
        }

        // Zorunlu alanlar: e-posta ve teslimat adresi. `amount` burada aranmaz; sonlu pozitif sayı olma
        // koşulu (`AMOUNT_INVALID`) satış kipi kapısından SONRA gelir. `cartItems` istemciden okunmaz,
        // kalemler ve toplam sunucuda türetilir.
        if (!(ci?.email) || !(shipAddr?.fullAddress)) {
            const missing = [!ci?.email ? 'email' : null, !shipAddr?.fullAddress ? 'shipping.fullAddress' : null].filter(Boolean)
            return new Response(JSON.stringify({
                error: { code: 'VALIDATION_ERROR', message: 'Eksik alanlar', details: missing }
            }), {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
            });
        }

        // Environment variables
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
        const supabaseUrl = Deno.env.get('SUPABASE_URL');

        if (!serviceRoleKey || !supabaseUrl) {
            return new Response(JSON.stringify({
                error: { code: 'CONFIG_ERROR', message: 'Sunucu yapılandırma hatası' }
            }), {
                status: 500,
                headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
            });
        }

        // ── SUNUCU TARAFI SATIŞ KİPİ KAPISI (REC-355 alt işi · 2026-09-29) ────────
        //
        // Satış kipi bugüne kadar yalnız tarayıcıda kontrol ediliyordu; oturumlu bir kullanıcı bu
        // uca doğrudan POST atarsa ödeme oturumu açar ve sipariş yazardı. Kapı, kimlik ve sunucu
        // yapılandırması geçildikten SONRA, `order-validate` çağrısından ve sipariş yazısından
        // ÖNCE durur. Karar ve gerekçeler: `_shared/satis_kipi.ts` (saf fonksiyon, vitest'te sınanır).
        // Bu uç sipariş yazan ve ödeme oturumu açan TEK yoldur; uçuştaki ödeme/iade uçları
        // (callback, webhook, refund) bilerek kapısızdır: kapatmak parası çekilmiş müşteriyi
        // siparişsiz bırakır.
        const satisKapisi = await satisKipiKarari({
            supabaseUrl,
            serviceRoleKey,
            tenantId,
            userId: user_id,
            env: {
                IYZICO_BASE_URL: Deno.env.get('IYZICO_BASE_URL') ?? undefined,
                SATIS_KIPI_DENEME_KULLANICILARI: Deno.env.get('SATIS_KIPI_DENEME_KULLANICILARI') ?? undefined,
            },
            fetchImpl: fetch,
            requestId,
            corsHeaders,
        });
        for (const alarm of satisKapisi.alarmlar) {
            await raiseRevenueAlarm(supabaseUrl, serviceRoleKey, { fn: 'iyzico-payment', ...alarm });
        }
        if (satisKapisi.engel) return satisKapisi.engel;
        // Deneme izniyle geçildiyse sipariş yazılmadan ÖNCE denetim günlüğüne kaydedilir (aşağıda).
        const satisDenemeIzni = satisKapisi.neden === 'DENEME_IZNI';

        // ── SUNUCU FİYAT OTORİTESİ (T041-VH · 2026-08-15) ─────────────────────────
        //
        // ÖNCEKİ HÂLİ NİÇİN HİÇ ÇALIŞMADI. `order-validate` kimliği token'dan alır
        // (`auth.getUser(<token>)`); burada gönderilen SERVICE_ROLE anahtarının `sub`
        // claim'i YOKTUR → çağrı HER SEFERİNDE 401 döndü. `if (vResp.ok)` bunu sessizce
        // atladı, `catch {}` de öyle, ve akış aşağıdaki "cartItems'a düş" dalına indi:
        // yani **tahsil edilecek tutarı tarayıcı belirliyordu.** Üstelik gövdedeki
        // `user_id` de boşunaydı — `order-validate` kullanıcıyı DOĞRULANMIŞ token'dan
        // okur, gövdeye bakmaz.
        //
        // İKİ AYAK BİRLİKTE DÜZELTİLİR, biri tek başına yetmez:
        //   (1) KİMLİK — çağıranın kendi doğrulanmış JWT'si iletilir. Bu, `resolveCaller`
        //       içinde `auth.getUser` ile İMZASI DOĞRULANMIŞ token'ın ta kendisidir
        //       (bu satıra gelinebilmesi için sınıf (a) kapısından geçilmiş olmalı).
        //       `order-validate` sepeti o kullanıcının `shopping_carts` satırından bulur.
        //   (2) FAIL-CLOSED — doğrulama yapılamıyorsa ödeme BAŞLAMAZ. İstemci fiyatına
        //       düşen yedek yol SİLİNDİ. "Ödeme bloklanmasın" iyi niyeti, sunucu
        //       otoritesini isteğe bağlı hâle getirdiği an otoriteyi yok eder.
        //
        // Boş sepet de bir RET sebebidir: `order-validate` boş sepette 200 + `items: []`
        // döner; eskiden bu da yedek yolu tetikliyordu. Sunucu "sepette bir şey yok"
        // diyorsa tahsilat yapılamaz.
        interface StockIssue { product_id: string; required: number; available: number }
        interface ValidationResponse {
            stock_issues?: StockIssue[];
            mismatches?: unknown[];
            // Yeni alanlar (STS-87): eski bir `order-validate` bunları HİÇ göndermeyebilir (karışık dağıtım
            // penceresi); yokluğu "sorun yok" demektir ve `unit_price > 0` kontrolü bunlardan BAĞIMSIZ koşar.
            price_issues?: { product_id: string }[];
            missing_products?: { product_id: string }[];
            items?: { product_id: string; quantity: number; unit_price: number; price_list_id: string | null }[];
            totals?: { subtotal: number };
        }
        const validationFail = (code: string, message: string, extra: Record<string, unknown> = {}, status = 409) =>
            new Response(JSON.stringify({ error: { code, message, ...extra } }), {
                status,
                headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
            });

        // ── GÖVDE KAPILARI (STS-87) ────────────────────────────────────────────────
        // Satış kipi kapısından SONRA, `order-validate` çağrısından, sipariş yazımından ve sağlayıcıdan
        // ÖNCE. Sıra bilerek bu: kapalı kipte yanıt 403 `SALES_CLOSED` kalır; gövde retleri yalnız kapıyı
        // geçen çağrıda (kip açık ya da deneme izni) değerlendirilir.

        // (1) Tutar: sonlu ve pozitif SAYI. Dize, eksik, null, `Infinity`, negatif ve sıfır reddedilir.
        // Tahsil edilen tutar sunucu toplamıdır; bu kapı istemcinin onayladığı tutarın okunabilir olmasını
        // zorunlu kılar (aşağıdaki `AMOUNT_MISMATCH` kıyası yalnız sayıyla anlamlıdır).
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
            return validationFail('AMOUNT_INVALID', 'Tutar geçersiz.', {}, 400);
        }

        // (2) Kupon (karar a): bu yolda kupon sunucuda tutara uygulanmaz, bu yüzden dolu bir kupon alanı
        // tahsilattan önce reddedilir. Boş dize/boşluk/null/yok geçer; dize olmayan her dolu değer
        // (nesne, dizi, sayı) reddedilir. `coupon_code`/`coupon_discount` yazımı ve callback kupon bloğu
        // bu işte DEĞİŞMEZ.
        const hamKupon: unknown = requestData?.couponCode;
        const kuponBos = hamKupon === undefined || hamKupon === null || (typeof hamKupon === 'string' && hamKupon.trim().length === 0);
        if (!kuponBos) {
            return validationFail('COUPON_DISABLED', 'Kupon kodu bu ödeme yolunda kullanılamıyor.', {}, 400);
        }

        // (3) Yasal onay: yalnız ön bilgilendirme ve mesafeli satış sözleşmesi ödeme için zorunludur,
        // `=== true` ile. KVKK, sipariş onayı ve pazarlama ret sebebi DEĞİLDİR (eski arayüz ilk dördünü
        // zorunlu tutar; bu fark bilinçli, hukuk teyidi ayrı konudur).
        const onayVerildi = (anahtar: string): boolean => {
            const kayit = (legalConsents as Record<string, unknown> | null | undefined)?.[anahtar];
            return typeof kayit === 'object' && kayit !== null && (kayit as { accepted?: unknown }).accepted === true;
        };
        if (!onayVerildi('preInfo') || !onayVerildi('distanceSales')) {
            return validationFail('LEGAL_CONSENT_MISSING', 'Ön bilgilendirme ve mesafeli satış sözleşmesi onayı gerekli.', {}, 400);
        }
        // Sipariş kaydı izinli anahtarlardan YENİDEN kurulur; biçim `{ accepted, ts }` korunur. Zaman damgası
        // yalnız kabul edilen alanda ve SUNUCU saatidir (istemci saati güvenilir değil); diğerlerinde `null`.
        const onayZamani = new Date().toISOString();
        const legalConsentsKaydi = Object.fromEntries(
            ['kvkk', 'distanceSales', 'preInfo', 'orderConfirm', 'marketing'].map((anahtar) => {
                const verildi = onayVerildi(anahtar);
                return [anahtar, { accepted: verildi, ts: verildi ? onayZamani : null }];
            }),
        );

        let authoritativeItems: Array<{ product_id: string; quantity: number; unit_price: number; price_list_id: string | null }> = []
        let authoritativeTotalNum = 0

        {
            const callerAuth = req.headers.get('Authorization') || '';
            let vResp: Response;
            try {
                vResp = await fetch(`${supabaseUrl}/functions/v1/order-validate`, {
                    method: 'POST',
                    headers: {
                        // Çağıranın KENDİ doğrulanmış JWT'si — service_role DEĞİL.
                        'Authorization': callerAuth,
                        'apikey': Deno.env.get('SUPABASE_ANON_KEY') || '',
                        'Content-Type': 'application/json'
                    },
                    // Gövde bilerek BOŞ: `order-validate` kullanıcıyı token'dan okur.
                    body: JSON.stringify({})
                });
            } catch (e) {
                // T045-VH: fail-closed sessiz kalmamali — bu dal "kimse satin alamiyor"
                // demektir ve hicbir yerde patlamaz. Alarm admin panelinde gorunur.
                await raiseRevenueAlarm(supabaseUrl, serviceRoleKey, {
                    fn: 'iyzico-payment',
                    code: 'VALIDATION_UNAVAILABLE',
                    message: 'order-validate erisilemedi; odeme baslatilamiyor.',
                    extra: { reason: e instanceof Error ? e.message : String(e) },
                });
                return validationFail('VALIDATION_UNAVAILABLE', 'Fiyat doğrulaması yapılamadı, ödeme başlatılmadı.', {}, 502);
            }

            if (!vResp.ok) {
                const detail = await vResp.text().catch(() => '');
                await raiseRevenueAlarm(supabaseUrl, serviceRoleKey, {
                    fn: 'iyzico-payment',
                    code: 'VALIDATION_UNAVAILABLE',
                    message: `order-validate ${vResp.status} dondu; odeme baslatilamiyor.`,
                    extra: { upstream_status: vResp.status, detail: metniMaskele(detail, 300) },
                });
                return validationFail('VALIDATION_UNAVAILABLE', 'Fiyat doğrulaması yapılamadı, ödeme başlatılmadı.', { upstream_status: vResp.status }, 502);
            }

            const validation = await vResp.json().catch(() => null) as ValidationResponse | null;
            if (!validation) {
                await raiseRevenueAlarm(supabaseUrl, serviceRoleKey, {
                    fn: 'iyzico-payment',
                    code: 'VALIDATION_UNAVAILABLE',
                    message: 'order-validate yaniti JSON olarak cozulemedi; odeme baslatilamiyor.',
                });
                return validationFail('VALIDATION_UNAVAILABLE', 'Fiyat doğrulaması okunamadı, ödeme başlatılmadı.', {}, 502);
            }

            const stockIssues = Array.isArray(validation.stock_issues) ? validation.stock_issues : [];
            if (stockIssues.length > 0) {
                return validationFail('VALIDATION_STOCK', 'Stock issue', { stock_issues: stockIssues });
            }

            authoritativeItems = Array.isArray(validation.items) ? validation.items : [];
            authoritativeTotalNum = Number(validation.totals?.subtotal ?? 0);

            // Fiyatsız ya da bulunamayan ürün: boş sepet kontrolünden ÖNCE (tek kalemli fiyatsız sepet
            // "boş sepet" diye yanlış sınıflanmasın). `unit_price` kontrolü `price_issues` alanının varlığından
            // BAĞIMSIZDIR: eski bir order-validate yeni alanları göndermese de fiyatsız kalem geçmez.
            const fiyatsizKimlikler = new Set<string>();
            for (const k of Array.isArray(validation.price_issues) ? validation.price_issues : []) fiyatsizKimlikler.add(String(k?.product_id));
            for (const k of Array.isArray(validation.missing_products) ? validation.missing_products : []) fiyatsizKimlikler.add(String(k?.product_id));
            for (const k of authoritativeItems) {
                if (!(typeof k.unit_price === 'number' && Number.isFinite(k.unit_price) && k.unit_price > 0)) fiyatsizKimlikler.add(String(k.product_id));
            }
            if (fiyatsizKimlikler.size > 0) {
                return validationFail('VALIDATION_PRICE_MISSING', 'Sepetteki bir ürünün fiyatı doğrulanamadı, ödeme başlatılmadı.', { product_ids: [...fiyatsizKimlikler] });
            }
            // Miktar tamsayı ve pozitif olmalı (veritabanı da garanti eder; bu ikinci kat).
            const gecersizMiktar = authoritativeItems.filter((k) => !(typeof k.quantity === 'number' && Number.isInteger(k.quantity) && k.quantity > 0));
            if (gecersizMiktar.length > 0) {
                return validationFail('VALIDATION_QUANTITY_INVALID', 'Sepetteki bir ürünün miktarı geçersiz, ödeme başlatılmadı.', { product_ids: gecersizMiktar.map((k) => String(k.product_id)) });
            }

            if (authoritativeItems.length === 0 || !(authoritativeTotalNum > 0)) {
                // Sunucu sepeti boş/sıfır: istemcinin sepeti sunucuya yazılmamış olabilir
                // (oturum düşmüş, senkron hatası). Tahsilat yapılamaz — istemci sepeti
                // yeniden senkronlayıp tekrar denemeli.
                return validationFail('VALIDATION_EMPTY_CART', 'Sunucudaki sepet boş, ödeme başlatılmadı.');
            }

            // İstemcinin GÖRDÜĞÜ tutar ile sunucunun hesabı aynı olmalı. Farklıysa ya
            // istemci değiştirilmiştir ya da iki çağrı arasında fiyat değişmiştir; ikisinde
            // de kullanıcının onaylamadığı bir tutarı çekmek YANLIŞ. Sunucu toplamı geri
            // döndürülür ki istemci yeniden doğrulayıp kullanıcıya göstersin.
            if (Math.abs(amount - authoritativeTotalNum) > 0.01) {
                return validationFail('AMOUNT_MISMATCH', 'Tutar sunucu hesabıyla uyuşmuyor.', {
                    server_total: Number(authoritativeTotalNum.toFixed(2)),
                });
            }
        }

        // İyzico credentials (Environment)
        const iyzicoApiKey = Deno.env.get('IYZICO_API_KEY');
        const iyzicoSecretKey = Deno.env.get('IYZICO_SECRET_KEY');
        // T100-VH: ADRES DE EN AZ ANAHTAR KADAR KIMLIKTIR.
        // Eskiden burada `|| 'https://sandbox-api.iyzipay.com'` vardi. O satir, yapilandirma
        // bosugunu bir ARIZA olmaktan cikarip SESSIZ BIR DAVRANIS DEGISIKLIGINE ceviriyordu:
        // prod anahtarlariyla sandbox'a istek. Hemen asagidaki anahtar kontrolu fail-CLOSED'di,
        // yani ayni fonksiyonda ayni yapilandirma ailesi icin IKI ZIT POLITIKA yasiyordu.
        // Cozucu varsayilan URETMEZ: deger yoksa ya da URL ayristirilamiyorsa null doner.
        const iyzicoCfg = resolveIyzicoBase({ IYZICO_BASE_URL: Deno.env.get('IYZICO_BASE_URL') });

        if (!iyzicoApiKey || !iyzicoSecretKey) {
            return new Response(JSON.stringify({
                error: { code: 'CONFIG_ERROR', message: 'IYZICO_API_KEY / IYZICO_SECRET_KEY eksik' }
            }), {
                status: 500,
                headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
            });
        }

        if (!iyzicoCfg) {
            // Anahtarlarla AYNI bicim: yeni bir hata sozlesmesi icat edilmiyor.
            return new Response(JSON.stringify({
                error: { code: 'CONFIG_ERROR', message: 'IYZICO_BASE_URL eksik veya gecersiz' }
            }), {
                status: 500,
                headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
            });
        }

        const iyzicoBaseUrl = iyzicoCfg.base;

        // S1: anahtarın hiçbir karakteri loga girmez (eskiden ilk 6 + son 4; 10 karakterden kısa
        // anahtar TAMAMEN basılıyordu). Teşhis için yalnız "tanımlı mı" bilgisi yeterli.
        if (debugEnabled) console.warn('Iyzico keys:', sirDurumu(iyzicoApiKey), sirDurumu(iyzicoSecretKey));

        // Generate unique identifiers
        const orderId = `VH-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
        const conversationId = `CONV-${Date.now()}`;

        // Odeme sonrasi donulecek KOKEN — T043-VH.
        //
        // ESKIDEN: dogrudan `Origin` basligindan, o yoksa `Referer`'dan aliniyordu. Ikisi de
        // saldirganin serbestce yazdigi degerlerdir ve buradan cikan adres `successUrl` olarak
        // Iyzico'ya gonderilip callback tarafindan `location.replace` ile ACILIYORDU. Yani
        // GERCEK odeme tamamlandiktan sonra musteri saldirganin sayfasina dusuyordu.
        //
        // SIMDI: aday ancak allowlist'i GECERSE kullanilir; gecemezse kanonik adrese dusulur,
        // o da yoksa yonlendirme hic yapilmaz. Istekten gelen deger sonuca dogrudan SIZAMAZ.
        const clientOrigin = pickRedirectOrigin(allowlist, req.headers.get('origin')) ?? '';

        // Resolve client IP from headers
        // Ödeme kaydına/İyzico'ya giden adres: doğrulanmış HAM IP (/64'e çevrilmez); başlık yoksa ya da IP değilse boş dize.
        const realIp = istemciIpHam(req.headers);

        if (debugEnabled) console.warn('Order ID:', orderId);

        // Create order in database
        // Not: venthub_orders.id NOT NULL ise, burada UUID oluşturup gönderiyoruz.
        const dbGeneratedId = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const orderData = {
            id: dbGeneratedId,
            // Doğrulanmış JWT'den; `|| null` fallback'i KALDIRILDI — kimlik kapısı geçilmeden
            // buraya gelinemez, dolayısıyla sahipsiz sipariş satırı da üretilemez.
            user_id: user_id,
            conversation_id: conversationId,
            // order_number kolonu şemada yoksa göndermiyoruz; gerekirse ileride eklenir.
            total_amount: Number(authoritativeTotalNum.toFixed(2)),
            subtotal_snapshot: Number(authoritativeTotalNum.toFixed(2)),
            shipping_address: shipAddr,
            billing_address: billAddr || shipAddr,
            customer_email: ci.email,
            customer_name: ci.name,
            customer_phone: ci.phone || null,
            payment_method: 'iyzico',
            // Islem para birimi DAIMA TRY (pricing-standard 4.1; ayni deger asagida
            // iyzico istegine de yaziliyor). Odeme defteri cetveli para birimini
            // TASINIR sayar, TURETILMEZ (payment-ledger-standard 3, degismez 3) — bu
            // yuzden kolonun DEFAULT'una GUVENMIYORUZ, degeri aciktan gonderiyoruz.
            currency: 'TRY',
            status: 'pending',
            invoice_type: invoiceType || null,
            invoice_info: invoiceInfo || null,
            legal_consents: legalConsentsKaydi,
            shipping_method: (typeof shippingMethod === 'string' && shippingMethod) ? shippingMethod : 'standard',
            // Kupon kapısı (COUPON_DISABLED) geçildiyse kupon alanı boştur: her durumda null yazılır.
            coupon_code: null,
            coupon_discount: 0,
            tenant_id: tenantId
        };

        // Deneme izniyle açılan HER sipariş, sipariş satırından ÖNCE denetim günlüğüne yazılır
        // (satış kipi kapısı, B′). Yazılamazsa sipariş OLUŞTURULMAZ: izlenemeyen bir deneme siparişinin
        // yan etkileri (stok, kupon, e-posta, fatura) sonradan temizlenemez.
        if (satisDenemeIzni) {
            const denemeKaydi = await denemeSiparisiKaydet({
                supabaseUrl,
                serviceRoleKey,
                tenantId,
                orderId: dbGeneratedId,
                userId: user_id,
                requestId,
                ortam: iyzicoCfg.ortam,
                fetchImpl: fetch,
            });
            if (!denemeKaydi) {
                await raiseRevenueAlarm(supabaseUrl, serviceRoleKey, {
                    fn: 'iyzico-payment',
                    code: 'SALES_TRIAL_AUDIT_FAILED',
                    message: 'Deneme izniyle gelen sipariş denetim günlüğüne yazılamadı; sipariş oluşturulmadı (fail-closed).',
                    extra: { orderId: dbGeneratedId },
                });
                return validationFail('SALES_STATE_UNAVAILABLE', 'Satış durumu şu anda doğrulanamıyor; lütfen biraz sonra tekrar deneyin.', {}, 503);
            }
            console.warn('[iyzico-payment] deneme izniyle sipariş:', requestId, dbGeneratedId, user_id);
        }

        // Try creating order; if schema drift (shipping_method column missing), retry without it
        let orderResponse = await fetch(`${supabaseUrl}/rest/v1/venthub_orders`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${serviceRoleKey as string}`,
                'apikey': serviceRoleKey as string,
                'Content-Type': 'application/json',
                'Prefer': 'return=representation'
            },
            body: JSON.stringify(orderData)
        });

        if (!orderResponse.ok) {
            const errorText = await orderResponse.text();
            // Fallback: sema sapmasinda eksik kolonu dusurup bir kez daha dene.
            //
            // ADIM-1 PENCERESI (payment-ledger-standard 6.0 — GECICI, ADIM-2'de kaldirilir):
            // master'a push, supabase-migrate.yml ile deploy-functions.yml is akislarini
            // PARALEL tetikler ve aralarinda sira garantisi YOKTUR. Bu fonksiyon migration'dan
            // ONCE dagitilirsa venthub_orders.currency kolonu henuz yoktur ve PostgREST
            // "column does not exist" doner. O pencerede siparis olusturma KIRILMASIN diye
            // alani dusurup yeniden deniyoruz.
            //
            // BILINEN SINIR (sessiz birakilmiyor): PostgREST tek seferde tek kolonu sikayet
            // eder; iki alan da eksik olsaydi ikinci deneme yine patlardi. Kabul edilebilir,
            // cunku shipping_method kolonu canlida ZATEN VAR (o dal tarihi bir artiktir).
            const eksikKolonHatasi = /does not exist|column/i.test(errorText)
            const dusurulecekAlanlar = ['shipping_method', 'currency']
                .filter((alan) => eksikKolonHatasi && new RegExp(alan, 'i').test(errorText))
            if (dusurulecekAlanlar.length > 0) {
                const withoutShipMethod: Record<string, unknown> = { ...(orderData as Record<string, unknown>) }
                for (const alan of dusurulecekAlanlar) delete withoutShipMethod[alan]
                orderResponse = await fetch(`${supabaseUrl}/rest/v1/venthub_orders`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${serviceRoleKey}`,
                        'apikey': serviceRoleKey,
                        'Content-Type': 'application/json',
                        'Prefer': 'return=representation'
                    },
                    body: JSON.stringify(withoutShipMethod)
                });
            } else {
                // PostgREST kısıt ihlali metni satır değeri (e-posta, telefon) taşıyabilir.
                console.error('Order creation failed:', metniMaskele(errorText, 1000));
            }
        }

        if (!orderResponse.ok) {
            try {
                const { slackNotify } = await import('../_shared/notify.ts')
                await slackNotify('DB error while creating order', [
                    { title: 'Request-Id', value: requestId, short: true },
                    { title: 'Status', value: String(orderResponse.status), short: true },
                ])
            } catch { }
            return new Response(JSON.stringify({
                error: { code: 'DATABASE_ERROR', message: 'Sipariş oluşturulamadı' }
            }), {
                status: 500,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

        const createdOrders = await orderResponse.json().catch(() => null);
        const dbOrderId = (Array.isArray(createdOrders) && createdOrders[0]?.id) ? createdOrders[0].id: dbGeneratedId;

        if (debugEnabled) console.warn('✅ Order created successfully with id:', dbOrderId);


        // Create order items (order_id olarak veritabanındaki gerçek id kullanılır) using authoritative items
        // Fetch product metadata for snapshots
        const ids = authoritativeItems.map((it) => it.product_id)
        const uniqIds = Array.from(new Set(ids))
        // F5-B D4: products.image_url kolonu DROP edildi — select listesine geri ekleme
        // (PostgREST bilinmeyen kolonda TUM sorguyu 400 ile reddeder, prodMap bos kalir).
        // Gorsel snapshot'i client-side imageMap'ten gelir; ad/SKU sunucudan dogrulanir.
        //
        // W2b-2: bu blok ESKIDEN `try { ... } catch { }` ile sarilmisti ve `pRes.ok` degilse
        // sessizce gecerdi. Sonuc: prodMap bos kalir, siparis YINE olusur, ad istemci
        // sepetinden alinir, SKU/KDV hic yazilmaz. Snapshot kolonlari artik NOT NULL
        // (20260815210000_pricing_w2b2_order_item_snapshots.sql) — sessiz bozulma yerine ACIK RET.
        type ProductMeta = { id: string; name: string; sku: string; tax_rate: number | string; is_taxable: boolean }
        const metaFail = (msg: string) => new Response(
            JSON.stringify({ error: { code: 'DATABASE_ERROR', message: msg } }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
        let prodMap = new Map<string, ProductMeta>()
        if (uniqIds.length > 0) {
            let pRes: Response
            try {
                pRes = await fetch(`${supabaseUrl}/rest/v1/products?select=id,name,sku,tax_rate,is_taxable&id=in.(${uniqIds.map(encodeURIComponent).join(',')})`, {
                    headers: {
                        'Authorization': `Bearer ${serviceRoleKey}`,
                        'apikey': serviceRoleKey,
                        'Content-Type': 'application/json'
                    }
                })
            } catch (e) {
                console.error('Product metadata fetch threw:', e)
                return metaFail('Urun bilgileri alinamadi; siparis olusturulamadi')
            }
            if (!pRes.ok) {
                console.error('Product metadata fetch failed:', pRes.status, await pRes.text().catch(() => ''))
                return metaFail('Urun bilgileri alinamadi; siparis olusturulamadi')
            }
            const rows = await pRes.json().catch(() => null)
            if (!Array.isArray(rows)) {
                console.error('Product metadata response was not an array')
                return metaFail('Urun bilgileri alinamadi; siparis olusturulamadi')
            }
            prodMap = new Map((rows as ProductMeta[]).map((p) => [p.id, p]))
            // Kismi sonuc da basarisizliktir: sepetteki bir urunun metadatasi yoksa o kalemin
            // snapshot'i uydurulmus olurdu — kayit olmayan kayit, kayittan kotudur.
            const missingMeta = uniqIds.filter((id) => !prodMap.has(id))
            if (missingMeta.length > 0) {
                console.error('Product metadata missing for ids:', missingMeta.join(','))
                return metaFail('Sepetteki bir urunun bilgisi bulunamadi; siparis olusturulamadi')
            }
        }

        // Gorsel istemci sepetinden gelir — `products.image_url` kolonu F5-B D4'te DROP edildi,
        // sunucuda karsiligi yok. AD icin istemci yedegi BILEREK KALDIRILDI (W2b-2): urun adi
        // artik yalnizca sunucudan gelir, cunku snapshot bir kayittir ve tarayicinin yazdigi
        // metin kayit degeri tasimaz. Metadata alinamazsa yukaridaki kapi zaten 500 doner.
        const imageMap = new Map<string, string | null>()
        try {
            if (Array.isArray(cartItems)) {
                for (const ci of cartItems as Array<{ product_id: string; product_image_url?: string | null }>) {
                    if (ci?.product_id && ci.product_image_url !== undefined) {
                        imageMap.set(String(ci.product_id), ci.product_image_url as string | null)
                    }
                }
            }
        } catch { }

        // Siparis satirinin ANLIK GORUNTUSU (cetvel: pricing-standard §4.1 + §13).
        //
        // Neden 9 alan: siparis satiri bir FATURA KAYDIDIR, canli katalogun bir gorunumu degil.
        // Urun adi degisir, KDV orani degisir, fiyat listesi degisir, kur oynar — cekilen tutarin
        // neye dayandigi kaydedilmemisse uyusmazlikta elde hicbir sey kalmaz. Bu alanlar
        // veritabaninda NOT NULL; asagidaki hesabin hepsi ya bir degere ya da 500'e cikar.
        //
        // Gosterim kuru: islem para birimi DAIMA TRY (§4.1). Gosterim para birimi secimi henuz
        // hicbir yuzeyde yok (W5 ile gelecek), bu yuzden TRY/1.0. Alanlarin SIMDI yazilmasinin
        // sebebi, W5 acildiginda gecmis siparislerin her kur hareketinde yeniden
        // degerlenmesini onlemek.
        // Kur tarihi ISTANBUL gunudur, UTC degil (W5, cetvel §14.1'de acik borc olarak yaziliydi).
        //
        // NIYE. `new Date().toISOString().slice(0,10)` UTC gunu verir. TSI = UTC+3, yani
        // 00:00-03:00 arasi verilen siparis BIR ONCEKI gunu yazardi. Bugun zararsizdi (kur
        // daima 1.0), ama W5 ile gercek kurlar bu tarihe gore eslenecek: `currency_rates`
        // kayitlarini TCMB isi Istanbul gunuyle yaziyor, dolayisiyla gece yarisindan sonraki
        // siparis kendini bir gun eski kura baglardi ve fark KIMSEYE gorunmezdi.
        //
        // `en-CA` bilerek: YYYY-MM-DD ureten tek yaygin yerel ayar (ISO ile ayni sekil).
        const orderDateIso = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Europe/Istanbul',
            year: 'numeric', month: '2-digit', day: '2-digit',
        }).format(new Date())
        const orderItems: Array<Record<string, unknown>> = []
        for (const raw of authoritativeItems) {
            const _productId = raw.product_id
            const unitPrice = Number(raw.unit_price)
            const qty = Math.max(1, Number(raw.quantity ?? 1))
            const safeUnit = Number.isFinite(unitPrice) ? unitPrice : 0
            const fid = String(_productId || '')
            const p = prodMap.get(fid)
            // Yukaridaki eksik-metadata kapisi bunu zaten eler; burada tekrar bakiyoruz ki
            // ileride o kapi kaldirilirsa sessizce uydurma snapshot uretilmesin.
            if (!p) return metaFail('Sepetteki bir urunun bilgisi bulunamadi; siparis olusturulamadi')
            const taxRate = p.is_taxable === false ? 0 : Number(p.tax_rate)
            if (!Number.isFinite(taxRate)) return metaFail('Urun KDV orani okunamadi; siparis olusturulamadi')
            const productImage = imageMap.get(fid) || null
            orderItems.push({
                order_id: dbOrderId,
                product_id: _productId,
                product_name: p.name,
                unit_price: safeUnit,
                quantity: qty,
                total_price: safeUnit * qty,
                price_at_time: safeUnit,
                product_image_url: productImage,
                tenant_id: tenantId,
                // --- W2b-2 snapshot sozlesmesi (9 alan) ---
                unit_price_snapshot: safeUnit,
                price_list_id_snapshot: raw.price_list_id ?? null,
                product_name_snapshot: p.name,
                product_sku_snapshot: p.sku,
                tax_rate_snapshot: taxRate,
                product_snapshot: {
                    id: p.id,
                    name: p.name,
                    sku: p.sku,
                    tax_rate: taxRate,
                    is_taxable: p.is_taxable !== false,
                    image_url: productImage,
                    captured_at: new Date().toISOString(),
                },
                display_currency: 'TRY',
                display_rate: 1,
                rate_effective_date: orderDateIso,
            })
        }

        // Insert order items ve sonucu kontrol et; başarısızsa işlemi durdur
        const itemsResp = await fetch(`${supabaseUrl}/rest/v1/venthub_order_items`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${serviceRoleKey}`,
                'apikey': serviceRoleKey,
                'Content-Type': 'application/json',
                'Prefer': 'return=representation'
            },
            body: JSON.stringify(orderItems)
        });
        if (!itemsResp.ok) {
            const errTxt = await itemsResp.text().catch(() => '')
            // PostgREST kısıt ihlali metni satır değeri taşıyabilir (K8).
            console.error('Order items insert failed:', itemsResp.status, metniMaskele(errTxt, 1000))
            return new Response(JSON.stringify({ error: { code: 'DATABASE_ERROR', message: 'Sipariş kalemleri eklenemedi' } }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }

        // İyzico checkout form initialize request
        // Fiyat tutarlılığı: price == basketItems toplamı olmalı, paidPrice >= price olabilir.
        const to2 = (n: number) => Number(Number(n).toFixed(2))
        const toCents = (n: number) => Math.round(Number(n) * 100)
        const basketItems = authoritativeItems.map((item) => ({
            id: item.product_id,
            name: (typeof prodMap.get === 'function' ? (prodMap.get(item.product_id)?.name) : undefined) || 'Ürün',
            category1: 'HVAC',
            category2: 'Products',
            itemType: 'PHYSICAL',
            price: to2(Number(item.unit_price) * Number(item.quantity)).toFixed(2)
        }));
        // Toplamı kuruş bazında hesapla ve her iki alana da aynı değeri yaz
        const subtotalCents = authoritativeItems.reduce((s: number, it) => s + toCents(Number(it.unit_price)) * Number(it.quantity), 0)
        const normalizedTotal = subtotalCents / 100
        const itemsTotal = normalizedTotal
        const paidPriceNumber = normalizedTotal

        const callbackBase = Deno.env.get('IYZICO_CALLBACK_URL') || (() => {
            const su = Deno.env.get('SUPABASE_URL') || ''
            try {
                const host = new URL(su).host // tnofewwkwlyjsqgwjjga.supabase.co
                const projectRef = host.split('.')[0]
                return `https://${projectRef}.functions.supabase.co/iyzico-callback`
            } catch {
                return ''
            }
        })();
        if (!callbackBase) {
            return new Response(JSON.stringify({ error: { code: 'CONFIG_ERROR', message: 'Callback URL çözümlenemedi' } }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
        const successUrl = clientOrigin ? `${clientOrigin}/payment-success` : '';
        const callbackUrlWithParams = `${callbackBase}?orderId=${encodeURIComponent(dbOrderId)}&conversationId=${encodeURIComponent(conversationId)}${successUrl ? `&successUrl=${encodeURIComponent(successUrl)}` : ''}`;
        const iyzicoRequest: {
            locale: string; conversationId: string; price: string; paidPrice: string; currency: string;
            basketId: string; paymentGroup: string; paymentChannel: string; callbackUrl: string;
            enabledInstallments: number[];
            buyer: { id: string; name: string; surname: string; gsmNumber: string; email: string; identityNumber: string; lastLoginDate: string; registrationDate: string; registrationAddress: string; ip: string; city: string; country: string; zipCode: string };
            shippingAddress: { contactName: string; city: string; country: string; address: string; zipCode: string };
            billingAddress: { contactName: string; city: string; country: string; address: string; zipCode: string };
            basketItems: Array<{ id: string; name: string; category1: string; category2: string; itemType: string; price: string }>;
        } = {
            locale: 'tr',
            conversationId: conversationId,
            price: itemsTotal.toFixed(2),
            paidPrice: paidPriceNumber.toFixed(2),
            currency: 'TRY',
            basketId: orderId,
            paymentGroup: 'PRODUCT',
            paymentChannel: 'WEB',
            callbackUrl: callbackUrlWithParams,
            enabledInstallments: [1, 2, 3, 6, 9, 12],
            buyer: {
                // `'guest_' + Date.now()` dalı SİLİNDİ. Ulaşılamazdı (eski kodda da bir satır
                // yukarıda `if (!user_id) → 400` vardı) ve bir "misafir ödeme" akışını temsil
                // etmiyordu: her istekte DEĞİŞEN bir alıcı kimliği üretiyordu, yani İyzico
                // tarafında hiçbir işe yaramayan sahte bir sabitti. Ölçüm de destekliyor:
                // prod'da `venthub_orders` 0 satır — kıracak canlı misafir akışı yok.
                // Misafir ödeme gerçekten istenirse bu, sınıf beyanını değiştiren AYRI bir
                // tasarım kararıdır (anonim oturum ya da ayrı bir uç), sessiz bir fallback değil.
                id: user_id,
                name: (ci.name || '').split(' ')[0] || 'Ad',
                surname: (ci.name || '').split(' ').slice(1).join(' ') || 'Soyad',
                gsmNumber: (() => { const raw = ci.phone || '+905555555555'; const digits = raw.replace(/\s+/g, ''); return digits.startsWith('+') ? digits : ('+' + digits.replace(/[^0-9]/g, '')); })(),
                email: ci.email,
                identityNumber: '11111111110',
                lastLoginDate: new Date().toISOString().split('T')[0] + ' 12:00:00',
                registrationDate: new Date().toISOString().split('T')[0] + ' 12:00:00',
                registrationAddress: shipAddr.fullAddress,
                ip: realIp || '85.34.78.112',
                city: shipAddr.city,
                country: 'Turkey',
                zipCode: shipAddr.postalCode
            },
            shippingAddress: {
                contactName: ci.name || '',
                city: shipAddr.city,
                country: 'Turkey',
                address: shipAddr.fullAddress,
                zipCode: shipAddr.postalCode
            },
            billingAddress: {
                contactName: ci.name || '',
                city: (billAddr || shipAddr).city,
                country: 'Turkey',
                address: (billAddr || shipAddr).fullAddress,
                zipCode: (billAddr || shipAddr).postalCode
            },
            basketItems
        };

        if (debugEnabled) console.warn('İyzico Request:', JSON.stringify(sanitize(iyzicoRequest), null, 2));

        // İyzipay Node SDK ile isteği yap
        type IyziStatic = { PAYMENT_CHANNEL?: { WEB: string }, BASKET_ITEM_TYPE?: { PHYSICAL: string } }
        const IYZI = Iyzipay as unknown as IyziStatic
        type IyziSdk = { checkoutFormInitialize: { create: (req: Record<string, unknown>, cb: (err: unknown, res: { status?: string; token?: string; paymentPageUrl?: string; checkoutFormContent?: string; errorMessage?: string }) => void) => void } }
        const IyziCtor = Iyzipay as unknown as { new(args: { apiKey: string; secretKey: string; uri: string }): IyziSdk }
        const sdk = new IyziCtor({ apiKey: iyzicoApiKey, secretKey: iyzicoSecretKey, uri: iyzicoBaseUrl });

        const sdkRequest: Record<string, unknown> = {
            locale: iyzicoRequest.locale,
            conversationId: iyzicoRequest.conversationId,
            price: iyzicoRequest.price,
            paidPrice: iyzicoRequest.paidPrice,
            currency: iyzicoRequest.currency,
            basketId: iyzicoRequest.basketId,
            paymentGroup: iyzicoRequest.paymentGroup,
            paymentChannel: IYZI.PAYMENT_CHANNEL?.WEB ?? 'WEB',
            callbackUrl: iyzicoRequest.callbackUrl,
            enabledInstallments: iyzicoRequest.enabledInstallments,
            buyer: iyzicoRequest.buyer,
            shippingAddress: iyzicoRequest.shippingAddress,
            billingAddress: iyzicoRequest.billingAddress,
            basketItems: iyzicoRequest.basketItems.map((it) => ({
                id: it.id,
                name: it.name,
                category1: it.category1,
                category2: it.category2,
                itemType: IYZI.BASKET_ITEM_TYPE?.PHYSICAL ?? 'PHYSICAL',
                price: it.price,
            })),
        };

        const iyzicoResult = await new Promise<{ status?: string; token?: string; paymentPageUrl?: string; checkoutFormContent?: string; errorMessage?: string }>((resolve, reject) => {
            sdk.checkoutFormInitialize.create(sdkRequest, (err: unknown, res: { status?: string; token?: string; paymentPageUrl?: string; checkoutFormContent?: string; errorMessage?: string }) => {
                if (err) return reject(err);
                resolve(res);
            });
        });

        if (debugEnabled) console.warn('İyzico Result:', { status: iyzicoResult?.status, hasToken: !!iyzicoResult?.token, hasPaymentPageUrl: !!iyzicoResult?.paymentPageUrl });
        if (iyzicoResult && iyzicoResult.status === 'success' && (iyzicoResult.checkoutFormContent || iyzicoResult.paymentPageUrl || iyzicoResult.token)) {
            if (debugEnabled) console.warn('✅ İyzico checkout form created successfully');

            // Minimal token saklama: reconcile için yeterli.
            // YALNIZ bekleyen siparişe yazılır (status=eq.pending): form oluşturulurken sipariş iptal edildiyse (panel iptali ya da süre aşımı)
            // jeton iptalli siparişe yazılmaz ve form DÖNÜLMEZ; yoksa iptalli siparişe ödeme açılırdı (ALT-448).
            // Sonuç üç hâlli: 'yazildi' (tek satır güncellendi), 'bekleyen-degil' (sıfır satır: sipariş iptal edilmiş), 'belirsiz' (ağ/HTTP/yanıt hatası).
            // Belirsizlikte bir kez daha denenir; yine belirsizse form DÖNÜLMEZ (503): jetonsuz açılmış form iptalli ya da eşleşmeyen siparişe ödeme yazdırabilir.
            let jetonSonucu: 'yazildi' | 'bekleyen-degil' | 'belirsiz' = iyzicoResult.token ? 'belirsiz' : 'yazildi'
            for (let deneme = 0; deneme < 2 && jetonSonucu === 'belirsiz'; deneme++) {
                try {
                    const jetonYaniti = await fetch(`${supabaseUrl}/rest/v1/venthub_orders?id=eq.${encodeURIComponent(dbOrderId)}&tenant_id=eq.${encodeURIComponent(tenantId)}&status=eq.pending&select=id`, {
                        method: 'PATCH',
                        headers: {
                            'Authorization': `Bearer ${serviceRoleKey}`,
                            'apikey': serviceRoleKey,
                            'Content-Type': 'application/json',
                            'Prefer': 'return=representation'
                        },
                        body: JSON.stringify({ payment_token: iyzicoResult.token })
                    })
                    if (jetonYaniti.ok) {
                        const satirlar: unknown = await jetonYaniti.json().catch(() => null)
                        if (Array.isArray(satirlar)) jetonSonucu = satirlar.length === 0 ? 'bekleyen-degil' : 'yazildi'
                    }
                } catch (_e) {
                    const msg = _e instanceof Error ? _e.message : String(_e ?? '')
                    console.warn('payment_data token patch hatasi:', msg)
                }
            }

            if (jetonSonucu === 'bekleyen-degil') {
                return new Response(JSON.stringify({
                    error: { code: 'ORDER_NOT_PAYABLE', message: 'Sipariş artık ödemeye açık değil' }
                }), { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
            }
            if (jetonSonucu === 'belirsiz') {
                return new Response(JSON.stringify({
                    error: { code: 'PAYMENT_TOKEN_STORE_FAILED', message: 'Ödeme başlatılamadı, lütfen tekrar deneyin' }
                }), { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
            }

            return new Response(JSON.stringify({
                data: {
                    status: 'success',
                    orderId: dbOrderId,
                    orderNumber: orderId,
                    conversationId: conversationId,
                    checkoutFormContent: iyzicoResult.checkoutFormContent,
                    paymentPageUrl: iyzicoResult.paymentPageUrl,
                    token: iyzicoResult.token,
                    amount: Number(paidPriceNumber.toFixed(2)),
                    currency: 'TRY'
                }
            }), {
                status: 200,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        } else {
            // Sağlayıcı yanıtı serbest metindir (hata mesajı alıcı verisini yankılayabilir) → maskeli (K8).
            const iyzicoHata = metniMaskele(String(iyzicoResult?.errorMessage || 'unknown'), 500)
            console.error('İyzico checkout form creation failed:', requestId, nesneyiMaskele(iyzicoResult));
            try {
                const { slackNotify } = await import('../_shared/notify.ts')
                await slackNotify('İyzico checkout form creation failed', [
                    { title: 'Request-Id', value: requestId, short: true },
                    { title: 'Details', value: iyzicoHata, short: false },
                ])
            } catch { }

            return new Response(JSON.stringify({
                error: {
                    code: 'IYZICO_FORM_ERROR',
                    message: 'İyzico ödeme formu oluşturulamadı',
                    details: iyzicoResult.errorMessage ? iyzicoHata : 'Bilinmeyen hata'
                }
            }), {
                status: 500,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            });
        }

    } catch (error) {
        // KOŞULSUZ: iç hata metni artık yanıtta değil (S5), tek izi bu log + Slack.
        // İstemci `X-Request-Id` ile bu satırı bulur.
        // Geniş catch: hata nesnesi (mesaj + yığın) alıcı adı, e-posta, telefon ya da TCKN taşıyan bir
        // değer içerebilir → log ve Slack yalnız maskeli metni görür (OPS-213, cetvel K8).
        const hataMetni = error instanceof Error ? `${error.name}: ${error.message}\n${error.stack ?? ''}` : String(error)
        console.error('Critical Error:', requestId, metniMaskele(hataMetni, 2000));
        try {
            const { slackNotify } = await import('../_shared/notify.ts')
            const errMsg = metniMaskele(error instanceof Error ? error.message : String(error), 500)
            await slackNotify('iyzico-payment crashed', [
                { title: 'Request-Id', value: requestId, short: true },
                { title: 'Error', value: errMsg, short: false },
            ])
        } catch { }

        return new Response(JSON.stringify({
            error: {
                code: 'INTERNAL_ERROR',
                message: 'Sunucu hatası oluştu',
            }
        }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Request-Id': requestId }
        });
    }
});
