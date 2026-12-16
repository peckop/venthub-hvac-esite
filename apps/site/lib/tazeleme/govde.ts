/**
 * İmzadan ÖNCE gövde boyut sınırı (EDG-9 güvenlik incelemesi, LOW bulgu; eski uçta da vardı).
 *
 * NİÇİN: HMAC gövdenin tamamı üzerinden hesaplanır; sınırsız `request.text()` imzasız bir çağırana çok MB'lık gövdeyle
 * bellek ve CPU harcatır (sonunda 401 alsa da). Sınır imzadan önce uygulanır; aşan istek 413 alır, olay kimliği
 * tüketilmez, hiçbir etiket tazelenmez.
 *
 * NİÇİN 256 KB: sınır ZARFIN tamamı içindir. Tek olay biçiminde DB tetiği (`handle_supabase_webhook`) tek satırın `record`
 * ve `old_record` JSON'unu yollar; en geniş vitrin satırı (açıklama, özellik ve SEO JSONB kolonları) tek başına onlarca KB'ı
 * geçmez, iki kopya artı zarf 64 KB altında kalır, 256 KB dört kat pay bırakır. BATCH zarfı (`isle.ts`, ALT-313 P1) aynı
 * sınıra TOPLAM olarak tabidir: 256 KB / `BATCH_OLAY_SINIRI` (500) olay başına ortalama ~524 bayt eder; dar satırlarda 500
 * olay sığabilir, iki görüntülü UPDATE olaylarında ve geniş satırlarda (yukarıdaki 64 KB varsayımıyla en geniş satırdan
 * ~4 olay) sığmaz, yani bayt sınırı olay sayısı sınırından ÖNCE dolar. Gönderen parçayı olay sayısına VE bayta göre
 * bölmelidir; sınırı aşan zarf bu sabitle 413 alır, olay kimliği tüketilmez, hiçbir etiket tazelenmez. Sabit BATCH için
 * DEĞİŞMEDİ.
 */
export const GOVDE_SINIRI_BAYT = 256 * 1024

export type GovdeSonucu = { tur: 'tamam'; metin: string } | { tur: 'buyuk' }

/**
 * Gövdeyi en çok `sinir` bayta kadar okur. `content-length` sınırı aşıyorsa hiç okumaz; başlık yoksa ya da yalansa akışı
 * parça parça okur ve sınır aşıldığı anda keser (tamamını belleğe almaz).
 */
export async function sinirliGovdeOku(istek: Request, sinir: number = GOVDE_SINIRI_BAYT): Promise<GovdeSonucu> {
  const uzunluk = istek.headers.get('content-length')
  if (uzunluk !== null) {
    const sayi = Number(uzunluk)
    if (Number.isFinite(sayi) && sayi > sinir) return { tur: 'buyuk' }
  }
  if (istek.body === null) return { tur: 'tamam', metin: '' }

  const okuyucu = istek.body.getReader()
  const parcalar: Uint8Array[] = []
  let toplam = 0
  for (;;) {
    const { done, value } = await okuyucu.read()
    if (done) break
    toplam += value.byteLength
    if (toplam > sinir) {
      await okuyucu.cancel()
      return { tur: 'buyuk' }
    }
    parcalar.push(value)
  }
  const birlesik = new Uint8Array(toplam)
  let konum = 0
  for (const parca of parcalar) {
    birlesik.set(parca, konum)
    konum += parca.byteLength
  }
  return { tur: 'tamam', metin: new TextDecoder().decode(birlesik) }
}
