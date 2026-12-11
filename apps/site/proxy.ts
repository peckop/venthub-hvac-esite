import { NextResponse } from 'next/server'

/**
 * Yeni sitenin proxy'si (Next 16 adı; Node çalışma zamanı). İskelette geçirgen: dil öneki ve eski adres 308'leri
 * Dalga 0 parça C ile gelir (`lib/dil`, `lib/yonlendirme`); veritabanı sorgusu YOK (kural 12).
 *
 * İskelette de dosya şart (ölçüldü 11 Aralık): bu dosya yokken Turbopack, çalışma alanı kökündeki eski sitenin
 * `src/middleware.ts`'ini bu uygulamanın ara katmanı diye topladı ve derleme kırıldı.
 */
export function proxy() {
  return NextResponse.next()
}
