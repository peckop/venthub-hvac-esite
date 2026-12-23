/**
 * URN-313: geçiş günü (G) verisi olmayan seri bölümünü canlıda gizleme şalteri. TEK şalter vardır: dizine açma şalteri
 * `VENTHUB_YAYIN=canli` (next.config.ts). İkinci bir bayrak yok; G gününde unutulacak ayrı bir adım doğmaz.
 *
 * Önizlemede (şalter kapalı) davranış bugünküdür: verisi olmayan bölüm "—" + "veri yok" yer tutucusuyla yerinde durur (S3 önizleme kuralı).
 * Canlıda (şalter açık) verisi olmayan bölüm hiç çizilmez: kimlik, başlık ve DOM yok; bölüm şeridinde bağlantısı da çıkmaz.
 *
 * Değer derlemede sabitlenir: next.config.ts `env` bu değişkeni pakete gömer (ISR yeniden üretimi çalışma anında koşar, orada
 * ortam değişkeni verilmemiştir). Okuma yalnız sunucu bileşenlerinde yapılır; `'use client'` dosyaları bu modülü içe almaz.
 */
export function bosBolumGizleAcik(): boolean {
  return process.env.VENTHUB_YAYIN === 'canli'
}

/** Şerit çiplerini aynı kurala göre süzer: şalter açıkken verisi olmayan bölümlerin bağlantısı düşer, kalan sıra korunur. */
export function bosBolumleriSuz<T extends { id: string }>(bolumler: readonly T[], verisiYok: ReadonlySet<string>, gizle: boolean = bosBolumGizleAcik()): T[] {
  return gizle ? bolumler.filter((b) => !verisiYok.has(b.id)) : [...bolumler]
}
