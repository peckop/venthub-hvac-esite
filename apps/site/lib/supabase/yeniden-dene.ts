/**
 * ALT-332: derleme sırasında veritabanı okuması zaman aşımına (57014) ya da yarım işlemli bağlantıya (25P02) düşerse artan
 * beklemeyle yeniden dener. Yalnız `next build` içinde; çalışma anında davranış değişmez. Denemeler biterse son hata
 * yanıtı AYNEN döner: derleme yine kırmızı olur, boş ya da yarım sayfa üretilmez.
 *
 * ALT-354: AYNI kural geçici ağ geçidi hatalarına da uzar: 502, 504 ve Cloudflare 521/522/523/524. postgrest-js'in kendi
 * `fetchWithRetry`ı GET'te yalnız ağ hatasını (fetch reddi) ve HTTP 503/520'yi dener; bu altı kodu HİÇBİR katman denemez ve 22 Aralık
 * 02:07 UTC'de tek bir 522 (o dakika 1256 istekten 4'ü 5xx) "Yeni site imajı" derlemesini düşürdü. YALNIZ GET/HEAD (okuma) denenir;
 * yazma, 4xx ve çalışma anı DEĞİŞMEZ. En çok 3 yeniden deneme (1, 3, 7 sn); biterse son yanıt aynen döner.
 */
import { yanitiOlc } from './derleme-olcum'

const BEKLEMELER_MS = [1000, 3000] as const
const GECICI_HATA = /"code":\s*"(57014|25P02)"/
const AG_GECIDI_BEKLEMELER_MS = [1000, 3000, 7000] as const
const AG_GECIDI_DURUMLARI: ReadonlySet<number> = new Set([502, 504, 521, 522, 523, 524])

function okumaMi(girdi: Parameters<typeof fetch>[0], secenek: RequestInit | undefined): boolean {
  const yontem = (secenek?.method ?? (typeof girdi === 'object' && 'method' in girdi ? girdi.method : undefined) ?? 'GET').toUpperCase()
  return yontem === 'GET' || yontem === 'HEAD'
}

export function derlemeYenidenDeneyenFetch(
  asil: typeof fetch = (girdi, secenek) => fetch(girdi, secenek),
  bekle: (ms: number) => Promise<void> = (ms) => new Promise((coz) => setTimeout(coz, ms)),
  derlemede: () => boolean = () => process.env.NEXT_PHASE === 'phase-production-build',
): typeof fetch {
  return async (girdi, secenek) => {
    let yanit = await asil(girdi, secenek)
    let veritabani = 0
    let agGecidi = 0
    for (;;) {
      if (!derlemede()) return yanit
      if (yanit.ok) {
        // ALT-426: derlemenin canlıdan okuduğu bayt sayılır (yanıtın kopyası; gövdeye ve davranışa dokunmaz).
        // Okuma sayılır: GET/HEAD ve /rest/v1/rpc/ (PostgREST RPC okumaları POST gider; yeniden deneme koşulu AYRI kalır, burada değişmez).
        const adres = typeof girdi === 'string' ? girdi : girdi instanceof URL ? girdi.href : girdi.url
        if (okumaMi(girdi, secenek) || adres.includes('/rest/v1/rpc/')) await yanitiOlc(adres, yanit)
        return yanit
      }
      let ms: number | undefined
      if (AG_GECIDI_DURUMLARI.has(yanit.status) && okumaMi(girdi, secenek)) {
        ms = AG_GECIDI_BEKLEMELER_MS[agGecidi++]
      } else if (GECICI_HATA.test(await yanit.clone().text())) {
        ms = BEKLEMELER_MS[veritabani++]
      }
      if (ms === undefined) return yanit
      await bekle(ms)
      // Next, sayfa çizimi sırasında sinyalsiz ve aynı GET'i tekilleştirip ilk yanıtın kopyasını verir; taze sinyal isteği
      // bunun dışına çıkarır. İlk istek değiştirilmez, başarılı okumalar tekil kalır. Sinyal hiç iptal edilmez.
      yanit = await asil(girdi, { ...secenek, signal: secenek?.signal ?? new AbortController().signal })
    }
  }
}
