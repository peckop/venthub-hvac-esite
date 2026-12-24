// supabase/functions/_shared/rate_limit.ts
// Small helper to call DB-side rate _limit and emit standard headers.
// Env vars: RATE_LIMIT_PER_MINUTE (default 60), RATE_LIMIT_WINDOW_SEC (default 60)

export type RateLimitResult = { allowed: boolean; remaining: number; resetAt: string };

export async function checkRateLimit(key: string, fetchBase: string, serviceRoleKey: string, opts?: { limit?: number; windowSec?: number }) {
  let limit = Number(opts?.limit ?? Number((globalThis as unknown as { Deno?: { env?: { get?: (key: string) => string | undefined } } }).Deno?.env?.get?.('RATE_LIMIT_PER_MINUTE') ?? 60));
  if (!Number.isFinite(limit) || limit <= 0) {
    limit = 60;
  }

  let windowSec = Number(opts?.windowSec ?? Number((globalThis as unknown as { Deno?: { env?: { get?: (key: string) => string | undefined } } }).Deno?.env?.get?.('RATE_LIMIT_WINDOW_SEC') ?? 60));
  if (!Number.isFinite(windowSec) || windowSec <= 0) {
    windowSec = 60;
  }

  const body = { p_key: key, p_limit: limit, p_window_seconds: windowSec } as Record<string, unknown>
  const resp = await fetch(`${fetchBase}/rest/v1/rpc/bump_rate_limit`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${serviceRoleKey}`,
      'apikey': serviceRoleKey,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation'
    },
    body: JSON.stringify(body)
  })
  if (!resp.ok) throw new Error(`rate_limit_rpc_failed:${resp.status}`)
  const data = await resp.json().catch(()=> null) as unknown
  const row = (Array.isArray(data) ? data[0] : undefined) as { allowed?: unknown; remaining?: number; reset_at?: string } | null | undefined
  // STS-60: boş ya da bozuk yanıtta `allowed: true` UYDURULMAZ (eskiden sayaç ölçülemediği hâlde istek geçerdi).
  // Satır yoksa ya da `allowed` boolean değilse fırlatır; çağıranın catch dalı fail-open/closed kararını verir.
  if (!row || typeof row !== 'object' || typeof row.allowed !== 'boolean') throw new Error('rate_limit_rpc_empty')
  const resetGecerli = typeof row.reset_at === 'string' && !Number.isNaN(new Date(row.reset_at).getTime())
  if (row.allowed === false) {
    // RET kararı reset_at bozuk olsa da KORUNUR (ret, ölçülmüş bir sonuçtur; fırlatmak onu fail-open çağıranda geçişe çevirirdi).
    const resetAt = resetGecerli ? String(row.reset_at) : new Date(Date.now() + windowSec * 1000).toISOString()
    return { result: { allowed: false, remaining: Number(row.remaining || 0), resetAt } as RateLimitResult, limit, windowSec }
  }
  // İZİN kararında reset_at eksik ya da geçersiz tarihse yanıt bozuk sayılır: RateLimit-Reset "undefined"dan hesaplanmasın.
  if (!resetGecerli) throw new Error('rate_limit_rpc_empty')
  const result: RateLimitResult = { allowed: row.allowed, remaining: Number(row.remaining||0), resetAt: String(row.reset_at) }
  return { result, limit, windowSec }
}

export function rateLimitHeaders(limit: number, remaining: number, resetAt: string) {
  return {
    'RateLimit-Limit': String(limit),
    'RateLimit-Remaining': String(Math.max(0, remaining)),
    'RateLimit-Reset': String(Math.max(1, Math.ceil((new Date(resetAt).getTime() - Date.now())/1000))),
  } as Record<string,string>
}
