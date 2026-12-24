/**
 * INV-KOKEN-ALLOWLIST-1 KİLİDİ — Edge Function CORS allowlist'i JOKER SON EK içermez.
 *
 * NİÇİN BU KİLİT VAR (REC-296, ölçüldü 2026-09-09 08:3xZ)
 *
 * `_shared/cors.ts` içindeki dal `origin.endsWith('.vercel.app')` idi. `.vercel.app`
 * **paylaşılan** bir son ektir — oraya herkes deploy edebilir. Yani allowlist "bizim
 * önizlemelerimiz" değil, **"Vercel'e deploy eden herkes"** anlamına geliyordu. Bu
 * yardımcıyı 28 Edge fonksiyondan **21'i** kullanıyor, aralarında admin uçları da var.
 *
 * ⚠BU KUSURU HİÇBİR STATİK KAPI GÖRMEZ: `tsc` için `endsWith` kusursuz bir çağrıdır,
 * lint için de öyle. Kusur TİPTE değil, kabul edilen KÜMENİN GENİŞLİĞİNDE. O yüzden
 * ölçen katman burasıdır.
 *
 * ⭐AYIRT EDİCİ ÇİFT: bu kilit yalnız "doğru adres geçiyor mu" diye bakmaz — geçmemesi
 * GEREKEN adreslerin gerçekten REDDEDİLDİĞİNİ de ölçer. Yalnız yeşil tarafı ölçen bir
 * test, allowlist'i `() => true` yapsanız da yeşil kalır.
 *
 * ⭐DEDEKTÖR SAĞLIĞI: kalıp kaynaktan ÇIKARILAMAZSA test "ihlal yok" DEMEZ, PATLAR.
 * (Boş tarayıp yeşil veren kapı, kapı değildir — bu depoda ölçülmüş bir hata sınıfı.)
 */
import fs from 'node:fs'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { getCorsHeaders } from '../../../supabase/functions/_shared/cors'

const KOK = path.resolve(__dirname, '../../..')
const CORS_YOLU = path.join(KOK, 'supabase/functions/_shared/cors.ts')
const CETVEL_YOLU = path.join(KOK, 'docs/standards/edge-function-security-standard.md')

function kaynakOku(yol: string): string {
  const metin = fs.readFileSync(yol, 'utf8')
  // DEDEKTÖR SAĞLIĞI: boş/kırpılmış dosya "ihlal yok" değildir.
  if (metin.trim().length < 100) {
    throw new Error(`DEDEKTOR SAGLIGI: ${yol} beklenmeyecek kadar kisa (${metin.length} bayt)`)
  }
  return metin
}

/**
 * Yorumları söker — kural KODU yönetir, prozayı değil.
 *
 * ⚠BU KOL KENDİ YAZARINI YAKALADI: `cors.ts`'in doküman yorumunda "ÖNCESİ:
 * endsWith('.vercel.app')" cümlesi geçiyor ve ilk hâlinde bu kol KIRMIZI verdi —
 * dedektör prozayı kod saydı. Aynı sınıf bugün bir kez daha görüldü (`protect-config`
 * kancası bir yorumun içindeki deseni ihlal saymıştı). Ders: bir deseni yasaklayan
 * kapı, ÖNCE yorumu ayırmak zorundadır; yoksa kuralın NİÇİN'ini yazmak ihlal olur.
 */
function yorumlariSok(kaynak: string): string {
  // ⛔`(?<!:)` ZORUNLU — yoksa `https://` icindeki // yorum sanilir ve URL tasiyan
  // satirin GERI KALANI silinir; o satirdaki gercek bir ihlal SESSIZCE kaybolur.
  // Bu satiri ilk hâlinde onsuz yazdim ve INV-SCRUB-1 kapisi yakaladi (kendi kapim).
  return kaynak.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(?<!:)\/\/[^\n]*/g, ' ')
}

/** Kalıbı GERÇEK kaynaktan çıkarır — testin kendi kopyasını sınamasını engeller. */
function kalibiCikar(kaynak: string): RegExp {
  const esleme = kaynak.match(/ONIZLEME_KALIBI\s*=\s*(\/.+\/)\s*;?/)
  if (!esleme) {
    throw new Error('DEDEKTOR SAGLIGI: ONIZLEME_KALIBI kaynaktan cikarilamadi — kapi KOR kosar')
  }
  const govde = esleme[1].slice(1, -1)
  return new RegExp(govde)
}

describe('INV-KOKEN-ALLOWLIST-1 — Edge CORS allowlist genisligi', () => {
  const kaynak = kaynakOku(CORS_YOLU)

  const kod = yorumlariSok(kaynak)

  it('joker son ek dali KODDA kalmamis olmali', () => {
    expect(kod).not.toMatch(/endsWith\(\s*['"]\.vercel\.app['"]\s*\)/)
  })

  it('joker taramasi KOD ile PROZAYI ayirt etmeli (dedektor sagligi)', () => {
    // Yorumda gecen desen ihlal DEGILDIR — kuralin nicin'i yazilabilsin.
    const fikstur = `/* ONCESI: origin.endsWith('.vercel.app') idi */\nconst x = 1`
    expect(yorumlariSok(fikstur)).not.toMatch(/endsWith\(/)
    // Ama KODDA gecerse YAKALANIR — sokum, kapiyi kor yapmiyor.
    const ihlal = `const isVercel = origin.endsWith('.vercel.app')`
    expect(yorumlariSok(ihlal)).toMatch(/endsWith\(\s*['"]\.vercel\.app['"]\s*\)/)
  })

  /**
   * ALT SINIR (INV-SCRUB-1'in istedigi kanit): siyirici SEMAYI yemiyor.
   * Yalnizca "siyirdi mi" degil, o satirdan HEDEFIN GERCEKTEN toplandigi da olculur —
   * cunku semayi yiyen bir siyirici testi hep yesil yapar, yani KOR eder.
   */
  it('siyirici URL semasini YEMEZ ve o satirdaki ihlali YINE bulur', () => {
    const satir = `const x = 'https://venthub-hvac-esite.vercel.app'; const y = origin.endsWith('.vercel.app')`
    const temiz = yorumlariSok(satir)
    expect(temiz).toContain('https://venthub-hvac-esite.vercel.app')
    expect(temiz).toMatch(/endsWith\(\s*['"]\.vercel\.app['"]\s*\)/)
  })

  it('gercek dosyada kanonik URL satirlari siyirmadan SAG CIKAR', () => {
    expect(kod).toContain('https://venthub.com.tr')
  })

  it('kalip kaynaktan cikarilabilir olmali (dedektor sagligi)', () => {
    expect(() => kalibiCikar(kaynak)).not.toThrow()
  })

  it('kalip sonu civilemeli — aksi halde daraltma bir yanilsamadir', () => {
    const kalip = kalibiCikar(kaynak)
    expect(kalip.source.endsWith('$')).toBe(true)
    expect(kalip.source.startsWith('^')).toBe(true)
  })

  describe('AYIRT EDICI CIFT — kabul edilenler', () => {
    // C5 (2026-11-04): Vercel API'den ölçülen gerçek biçimler (son 20 dağıtım) + dal takma adı.
    const kabul = [
      'https://venthub-hvac-esite-1fk7v482n-peckops-projects.vercel.app',
      'https://venthub-hvac-esite-m8cog5tbe-peckops-projects.vercel.app',
      'https://venthub-hvac-esite-2frzpxoyx-peckops-projects.vercel.app',
      'https://venthub-hvac-esite-git-claude-ornek-dal-peckops-projects.vercel.app',
    ]
    it.each(kabul)('bizim onizlememiz KABUL: %s', (koken) => {
      expect(kalibiCikar(kaynak).test(koken)).toBe(true)
    })
  })

  describe('AYIRT EDICI CIFT — reddedilmesi GEREKENLER', () => {
    const red = [
      // Baskasinin Vercel projesi — kusurun ta kendisi.
      'https://baskasi.vercel.app',
      'https://evil.vercel.app',
      // Son ek civilenmezse gecerdi.
      'https://venthub-hvac-esite.vercel.app.evil.example',
      'https://venthub-hvac-esite.evil.example',
      // Sema onemli: http, https degil.
      'http://venthub-hvac-esite.vercel.app',
      // Alt alan adi bizim degil.
      'https://evil.venthub-hvac-esite.vercel.app',
      'https://venthub.com.tr.evil.example',
      // C5: serbest kuyruklu ön ek — başka hesabın `venthub-hvac-esite-x` projesi.
      'https://venthub-hvac-esite-x.vercel.app',
      'https://venthub-hvac-esite-1fk7v482n-evilteam.vercel.app',
      'https://venthub-hvac-esite-1fk7v482n-peckops-projects-evil.vercel.app',
      'https://venthub-hvac-esite-peckops-projects.vercel.app',
    ]
    it.each(red)('yabanci koken REDDEDILIR: %s', (koken) => {
      expect(kalibiCikar(kaynak).test(koken)).toBe(false)
    })
  })

  it('kanonik alan adi dali DURMALI (REC-117 bulgu 6 gerilemesin)', () => {
    expect(kaynak).toContain('https://venthub.com.tr')
    expect(kaynak).toContain('https://www.venthub.com.tr')
  })

  /** ALT-422: yeni site önizlemesi tam eşleşmeyle izinli; benzer ad ve alt alan adı reddedilir (ayırt edici çift). */
  describe('yeni site: yeni.venthub.com.tr TAM eslesme (ALT-422)', () => {
    const YEDEK = 'https://venthub-hvac-esite.vercel.app'
    const acao = (origin: string): string | null =>
      getCorsHeaders(new Request('https://x/f', { headers: { Origin: origin } }))['Access-Control-Allow-Origin']

    it('izinli: https://yeni.venthub.com.tr yansitilir, kanonik adlar da durur', () => {
      expect(acao('https://yeni.venthub.com.tr')).toBe('https://yeni.venthub.com.tr')
      expect(acao('https://venthub.com.tr')).toBe('https://venthub.com.tr')
      expect(acao('https://www.venthub.com.tr')).toBe('https://www.venthub.com.tr')
    })
    it.each([
      'https://yeni.venthub.com.tr.evil.example',
      'https://evilyeni.venthub.com.tr',
      'https://a.yeni.venthub.com.tr',
      'http://yeni.venthub.com.tr',
      'https://yeni.venthub.com.tr:8443',
      'https://yeni2.venthub.com.tr',
      'https://eski.venthub.com.tr',
      'https://yeni.venthub.com',
    ])('izinsiz/benzer ad reddedilir (yedege duser): %s', (koken) => {
      expect(acao(koken)).toBe(YEDEK)
    })
    it('kaynakta yeni site JOKER degil tam dize olarak yazili', () => {
      expect(kaynak).toContain("'https://yeni.venthub.com.tr'")
      expect(kaynak).not.toMatch(/\*\.venthub\.com\.tr|endsWith\(['"]\.?venthub\.com\.tr/)
    })
  })

  /**
   * ALT-156 (2026-11-05): C5'in localhost kısıtı geri alındı — CI admin-smoke localhost'tan barındırılan
   * edge'i çağırıyor. localhost:<port> her çalışma zamanında yansıtılır; kalıp dışı köken yine reddedilir.
   * Kol davranışı ölçer: gerçek getCorsHeaders, sahte Deno.env (env artık karara girmez).
   */
  describe('localhost: barindirilan edge de yansitir (ALT-156), kalip disi red', () => {
    type DenoSahte = { env: { get(k: string): string | undefined } }
    const g = globalThis as { Deno?: DenoSahte }
    const onceki = g.Deno
    afterEach(() => {
      g.Deno = onceki
    })
    function acao(origin: string, env: Record<string, string>): string | null {
      g.Deno = { env: { get: (k: string) => env[k] } }
      const req = new Request('https://x.supabase.co/functions/v1/f', { headers: { Origin: origin } })
      return getCorsHeaders(req)['Access-Control-Allow-Origin']
    }
    const PROD = { SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co' }

    it('prod (barindirilan) edge: localhost:<port> YANSITILIR (CI admin-smoke yolu)', () => {
      expect(acao('http://localhost:3000', PROD)).toBe('http://localhost:3000')
    })
    it.each(['http://kong:8000', 'http://127.0.0.1:54321', 'http://localhost:54321'])(
      'yerel edge (SUPABASE_URL=%s): localhost yansitilir',
      (url) => {
        expect(acao('http://localhost:3000', { SUPABASE_URL: url })).toBe('http://localhost:3000')
      },
    )
    it('localhost kalibi disi reddedilir (prod ve yerel)', () => {
      for (const env of [PROD, { SUPABASE_URL: 'http://kong:8000' }]) {
        expect(acao('http://localhost:3000.evil.example', env)).not.toBe('http://localhost:3000.evil.example')
        expect(acao('http://localhost', env)).not.toBe('http://localhost')
        expect(acao('https://localhost:3000', env)).not.toBe('https://localhost:3000')
      }
    })
    it('prod: kanonik, uretim takma adi ve ekip onizlemesi kabul; yabanci onek red', () => {
      expect(acao('https://venthub.com.tr', PROD)).toBe('https://venthub.com.tr')
      expect(acao('https://venthub-hvac-esite.vercel.app', PROD)).toBe('https://venthub-hvac-esite.vercel.app')
      const onizleme = 'https://venthub-hvac-esite-2frzpxoyx-peckops-projects.vercel.app'
      expect(acao(onizleme, PROD)).toBe(onizleme)
      expect(acao('https://venthub-hvac-esite-x.vercel.app', PROD)).toBe('https://venthub-hvac-esite.vercel.app')
    })
    it('Deno yoksa da karar ayni: localhost yansitilir, yabanci koken yedege duser', () => {
      g.Deno = undefined
      const yerel = new Request('https://x/f', { headers: { Origin: 'http://localhost:3000' } })
      expect(getCorsHeaders(yerel)['Access-Control-Allow-Origin']).toBe('http://localhost:3000')
      const yabanci = new Request('https://x/f', { headers: { Origin: 'https://evil.example' } })
      expect(getCorsHeaders(yabanci)['Access-Control-Allow-Origin']).toBe('https://venthub-hvac-esite.vercel.app')
    })
  })

  /**
   * ⚠NUMARA DUZELTILDI: plan ve OPS emri "§3.6" diyordu, ama §3.6 ZATEN DOLU
   * (`service_role` kurali). Yeni madde §3.13 olarak yazildi — olcmeden yazsaydim
   * cetvelde iki tane §3.6 olurdu. Kol da bu yuzden §3.13'u ariyor.
   */
  it('cetvel §3.13 yazilmis ve kola ADIYLA atif yapiyor olmali', () => {
    const cetvel = kaynakOku(CETVEL_YOLU)
    expect(cetvel).toContain('### 3.13')
    expect(cetvel).toContain('INV-KOKEN-ALLOWLIST-1')
    // Dedektor sagligi: numara CAKISMASI olmasin — §3.13 basligi TEK olmali.
    expect(cetvel.match(/^### 3\.13 /gm)?.length).toBe(1)
  })
})
