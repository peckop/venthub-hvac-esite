/**
 * ALT-332: derleme sırasında veritabanı okuması zaman aşımına (57014) ya da yarım işlemli bağlantıya (25P02) düşerse artan
 * beklemeyle yeniden dener. Yalnız `next build` içinde; çalışma anında davranış değişmez. Denemeler biterse son hata
 * yanıtı AYNEN döner: derleme yine kırmızı olur, boş ya da yarım sayfa üretilmez.
 */
const BEKLEMELER_MS = [1000, 3000] as const
const GECICI_HATA = /"code":\s*"(57014|25P02)"/

export function derlemeYenidenDeneyenFetch(
  asil: typeof fetch = (girdi, secenek) => fetch(girdi, secenek),
  bekle: (ms: number) => Promise<void> = (ms) => new Promise((coz) => setTimeout(coz, ms)),
  derlemede: () => boolean = () => process.env.NEXT_PHASE === 'phase-production-build',
): typeof fetch {
  return async (girdi, secenek) => {
    let yanit = await asil(girdi, secenek)
    for (const ms of BEKLEMELER_MS) {
      if (yanit.ok || !derlemede() || !GECICI_HATA.test(await yanit.clone().text())) return yanit
      await bekle(ms)
      // Next, sayfa çizimi sırasında sinyalsiz ve aynı GET'i tekilleştirip ilk yanıtın kopyasını verir; taze sinyal isteği
      // bunun dışına çıkarır. İlk istek değiştirilmez, başarılı okumalar tekil kalır. Sinyal hiç iptal edilmez.
      yanit = await asil(girdi, { ...secenek, signal: secenek?.signal ?? new AbortController().signal })
    }
    return yanit
  }
}
