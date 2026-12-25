// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

import { getCorsHeaders } from '../_shared/cors.ts'
import { istemciIpKova } from '../_shared/istemci_ip.ts'
import { metniMaskele } from '../_shared/maske.ts'
import { buildAllowedOrigins, isAllowedRedirectTarget } from '../_shared/origins.ts'
import { DEFAULT_TENANT_ID } from '../_shared/tenant.ts'

const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Tek canlı kiracı: `DEFAULT_TENANT_ID` ortamı geçerli UUID ise o, değilse `_shared/tenant.ts` sabiti. İstekten ALINMAZ. */
function kiraciKimligi(): string {
  const ortam = (Deno.env.get('DEFAULT_TENANT_ID') || '').trim()
  return UUID_DESENI.test(ortam) ? ortam : DEFAULT_TENANT_ID
}

/**
 * Köken denetimi FAIL-CLOSED (STS-87, STS-19 madde 4): `ALLOWED_ORIGINS` boş olsa da her köken kabul edilmez ve
 * köken başlığı yoksa istek geçmez. Kabul = ortak liste (`_shared/cors.ts`: kanonik alan adları, yeni site, üretim
 * takma adı, ekip önizlemeleri) VEYA ortamdaki liste (`ALLOWED_ORIGINS` + site adresi değişkenleri, `_shared/origins.ts`).
 * Başlık kurulumu ortak yardımcıdadır; burada yalnız karar ve yöntem listesi.
 */
function buildCors(req: Request) {
  const origin = req.headers.get('origin') || ''
  const ortak = getCorsHeaders(req)
  const liste = buildAllowedOrigins({
    ALLOWED_ORIGINS: Deno.env.get('ALLOWED_ORIGINS') ?? undefined,
    PUBLIC_SITE_URL: Deno.env.get('PUBLIC_SITE_URL') ?? undefined,
    FRONTEND_URL: Deno.env.get('FRONTEND_URL') ?? undefined,
    SITE_URL: Deno.env.get('SITE_URL') ?? undefined,
  })
  const ok = origin !== '' && (ortak['Access-Control-Allow-Origin'] === origin || isAllowedRedirectTarget(liste, origin))
  const headers: Record<string, string> = {
    'Access-Control-Allow-Origin': ok ? origin : 'null',
    'Access-Control-Allow-Headers': ortak['Access-Control-Allow-Headers'],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
  return { headers, ok }
}

type CouponRow = {
  code: string
  discount_type: 'percentage' | 'fixed_amount'
  discount_value: number
  minimum_order_amount: number | null
  valid_from: string | null
  valid_until: string | null
  is_active: boolean
  usage_limit: number | null
  used_count: number | null
}

type ApplyCouponReq = {
  code: string
  subtotal: number
}

type ApplyCouponResp = {
  valid: boolean
  reason?: string
  discount_amount?: number
  final_total?: number
  normalized_code?: string
}

/**
 * Kupon "uygulanamaz" yanıtının TEK tanımı (STS-19 madde 1): var olmayan, başka kiracının, pasif, süresi dolmuş,
 * limiti dolmuş, alt sınırın altında kalan ve sıfır indirimli kupon dışarıdan AYNI görünür (aynı durum + aynı gövde).
 * Yanıtın ayrı nedenleri kodun varlığını dışarı sızdırırdı.
 */
function tekRed(corsBasliklari: Record<string, string>, requestId: string): Response {
  return new Response(JSON.stringify({ valid: false, reason: 'invalid_code' } satisfies ApplyCouponResp), { status: 200, headers: { 'Content-Type': 'application/json', ...corsBasliklari, 'X-Request-Id': requestId } })
}

/** Günlüğe ham istisna/hata nesnesi yazılmaz: yalnız `code` + maskelenmiş `message`. */
function hataOzeti(e: unknown): { code: string | null; message: string } {
  const nesne = (typeof e === 'object' && e !== null ? e : {}) as { code?: unknown; message?: unknown }
  return { code: typeof nesne.code === 'string' ? nesne.code : null, message: metniMaskele(typeof e === 'string' ? e : (nesne.message ?? ''), 300) }
}

Deno.serve(async (req: Request) => {
  const requestId = (typeof crypto?.randomUUID === 'function') ? crypto.randomUUID() : String(Date.now())
  const cors = buildCors(req)
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors.headers })
  }
  if (!cors.ok) {
    return new Response(JSON.stringify({ error: 'forbidden_origin' }), { status: 403, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
  }

  // Content-Type & size limits
  const ct = (req.headers.get('content-type') || '').toLowerCase()
  if (!ct.includes('application/json')) {
    return new Response(JSON.stringify({ error: 'unsupported_media_type' }), { status: 415, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
  }
  const max = parseInt(Deno.env.get('MAX_BODY_KB') || '100', 10) * 1024
  const cl = parseInt(req.headers.get('content-length') || '0', 10) || 0
  if (cl > max) {
    return new Response(JSON.stringify({ error: 'payload_too_large' }), { status: 413, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
  }

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return new Response(JSON.stringify({ error: 'missing_env' }), { status: 500, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
    }
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Basic per-IP + route rate _limit
    try {
      const ip = istemciIpKova(req.headers)
      const key = `coupon:${ip}`
      const { checkRateLimit, rateLimitHeaders } = await import('../_shared/rate_limit.ts')
      const { result } = await checkRateLimit(key, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { limit: Number(Deno.env.get('COUPON_RATE_LIMIT_PER_MINUTE') || 60), windowSec: Number(Deno.env.get('COUPON_RATE_LIMIT_WINDOW_SEC') || 60) })
      if (!result.allowed) {
        const rl = rateLimitHeaders(Number(Deno.env.get('COUPON_RATE_LIMIT_PER_MINUTE') || 60), result.remaining, result.resetAt)
        return new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId, ...rl } })
      }
    } catch (e) {
      // FAIL-CLOSED (STS-87, OPS kararı): sayaç ölçülemezse kupon sorgusuna GEÇİLMEZ; kod tahmini korumasız kalmasın.
      // Gövde eski istemcinin okuduğu biçimde ({ valid:false, reason }); `error` anahtarı kullanıcıya ham basılırdı.
      console.error('apply-coupon: rate_limit olculemedi (fail-closed)', hataOzeti(e))
      return new Response(JSON.stringify({ valid: false, reason: 'internal' } satisfies ApplyCouponResp), { status: 503, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
    }

    const body = (await req.json().catch(()=>({}))) as ApplyCouponReq
    const code = String(body?.code || '').trim()
    const subtotal = Number(body?.subtotal || 0)
    if (!code || code.length < 3) {
      return new Response(JSON.stringify({ valid: false, reason: 'invalid_code' } satisfies ApplyCouponResp), { status: 400, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
    }
    if (!Number.isFinite(subtotal) || subtotal <= 0) {
      return new Response(JSON.stringify({ valid: false, reason: 'invalid_subtotal' } satisfies ApplyCouponResp), { status: 400, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
    }

    const { data, error } = await supabase
      .from('coupons')
      .select('code,discount_type,discount_value,minimum_order_amount,valid_from,valid_until,is_active,usage_limit,used_count')
      .eq('code', code)
      // Kiracı süzgeci (STS-19 madde 3, kural 12): kupon başka kiracının satırıysa görünmez. Kaynak sunucu ortamıdır
      // (emsal quote-request-guest), istek gövdesi ve başlıkları DEĞİL.
      .eq('tenant_id', kiraciKimligi())
      .maybeSingle()

    if (error) {
      console.error('apply-coupon: kupon sorgusu', hataOzeti(error))
      return new Response(JSON.stringify({ valid: false, reason: 'db_error' }), { status: 500, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
    }
    const row = data as CouponRow | null
    if (!row) return tekRed(cors.headers, requestId)

    const now = Date.now()
    const startsOk = !row.valid_from || new Date(row.valid_from).getTime() <= now
    const endsOk = !row.valid_until || new Date(row.valid_until).getTime() > now
    const activeOk = !!row.is_active
    const limitOk = row.usage_limit == null || (Number(row.used_count || 0) < Number(row.usage_limit))
    const minOk = row.minimum_order_amount == null || subtotal >= Number(row.minimum_order_amount)

    if (!(startsOk && endsOk && activeOk && limitOk && minOk)) {
      return tekRed(cors.headers, requestId)
    }

    let discount = 0
    if (row.discount_type === 'percentage') {
      discount = (subtotal * Number(row.discount_value)) / 100
    } else {
      discount = Number(row.discount_value)
    }
    if (!Number.isFinite(discount) || discount <= 0) {
      return tekRed(cors.headers, requestId)
    }
    if (discount > subtotal) discount = subtotal
    const finalTotal = Number((subtotal - discount).toFixed(2))

    const resp: ApplyCouponResp = { valid: true, discount_amount: Number(discount.toFixed(2)), final_total: finalTotal, normalized_code: row.code }
    return new Response(JSON.stringify(resp), { status: 200, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
  } catch (_e) {
    // İç hata metni istemciye DÖNMEZ (STS-19 madde 1); yalnız maskeli özet günlüğe gider.
    console.error('apply-coupon: ic hata', hataOzeti(_e))
    return new Response(JSON.stringify({ valid: false, reason: 'internal' } satisfies ApplyCouponResp), { status: 500, headers: { 'Content-Type': 'application/json', ...cors.headers, 'X-Request-Id': requestId } })
  }
})
