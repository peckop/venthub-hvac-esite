import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * STS-59 / STS-60 STATİK KİLİT: istemci IP'si yalnız `_shared/istemci_ip.ts`'ten gelir. `x-forwarded-for` / `x-real-ip` / diğer istemci IP
 * başlığı taraması TÜM `supabase/functions` kaynaklarındadır (yeni dosya otomatik kapsanır). Çağıran kümesi `checkRateLimit(` geçen dosyalardan
 * TÜRETİLİR; ama anahtarın yardımcıya bağlılığı `BAGLAMALAR` sabit listesindedir: türetilen her çağıran `BAGLAMALAR`da ya da gerekçeli
 * `MUAF`ta değilse test KIRMIZI verir (yeni uç bilinçli bağlanmak/muaf yazılmak zorundadır). Davranış kilitleri ayrıdır
 * (`istemci_ip.test.ts`, `rate_limit.test.ts`, `quote-request-guest/__tests__/rate_limit.test.ts`, `satis-talep-guest/__tests__/index.test.ts`).
 * Yorumlar sıyrılır (CRLF güvenli, dizgeler korunur): yorumda geçen başlık adı sayılmaz, koddaki sayılır.
 */

const FN = path.resolve(__dirname, '..', '..')

/** `supabase/functions` altındaki .ts kaynakları (testler hariç), `FN`e göre göreli, `/` ayraçlı. */
function kaynaklar(): string[] {
  const sonuc: string[] = []
  const gez = (dizin: string): void => {
    for (const ad of fs.readdirSync(dizin, { withFileTypes: true })) {
      if (ad.name === '__tests__' || ad.name === 'node_modules') continue
      const tam = path.join(dizin, ad.name)
      if (ad.isDirectory()) gez(tam)
      else if (ad.name.endsWith('.ts')) sonuc.push(path.relative(FN, tam).split(path.sep).join('/'))
    }
  }
  gez(FN)
  return sonuc.sort()
}

function oku(goreli: string): string {
  return fs.readFileSync(path.join(FN, goreli), 'utf8').replace(/\r\n/g, '\n')
}

/** Satır ve blok yorumlarını sıyırır; dizge içeriğini tanır (`'a//b'` yorumu başlatmaz). */
function yorumsuz(kaynak: string): string {
  let cikti = ''
  let i = 0
  while (i < kaynak.length) {
    const c = kaynak[i]
    const s = kaynak[i + 1]
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1
      while (j < kaynak.length && kaynak[j] !== c) j += kaynak[j] === '\\' ? 2 : 1
      cikti += kaynak.slice(i, j + 1)
      i = j + 1
    } else if (c === '/' && s === '/') {
      while (i < kaynak.length && kaynak[i] !== '\n') i++
    } else if (c === '/' && s === '*') {
      const son = kaynak.indexOf('*/', i + 2)
      i = son === -1 ? kaynak.length : son + 2
    } else {
      cikti += c
      i++
    }
  }
  return cikti
}

const HEPSI = kaynaklar()
const ORTAK_IP = '_shared/istemci_ip.ts'
const CAGIRANLAR = HEPSI.filter((f) => f !== '_shared/rate_limit.ts' && /\bcheckRateLimit\(/.test(yorumsuz(oku(f))))

/** Kendi başlık okuması olan BİLİNÇLİ istisnalar (ayrı kart: iyzico-refund IP'yi doğrudan `cf-connecting-ip`ten okur, hız sayacı anahtarı DEĞİL). */
const CF_ISTISNALARI = ['iyzico-refund/index.ts']

/** İlk öğeyi alan kalıplar: `.split(',')[0]`, `.split(',').at(0)`, `const [ip] = ….split(',')`, `.split(',').shift()`. */
const ILK_OGE_KALIPLARI: RegExp[] = [
  /\.split\(\s*['"`],['"`]\s*\)\s*\[\s*0\s*\]/,
  /\.split\(\s*['"`],['"`]\s*\)[^;\n]*\.at\(\s*0\s*\)/,
  /\.split\(\s*['"`],['"`]\s*\)[^;\n]*\.shift\(\s*\)/,
  /const\s*\[\s*\w+\s*\]\s*=\s*[^;\n]*\.split\(\s*['"`],['"`]/,
]

describe('çağıran kümesi türetilir (sabit liste değil)', () => {
  it('checkRateLimit çağıran her uç taramaya girer; beklenen beş uç bulunur', () => {
    expect(CAGIRANLAR).toEqual(
      expect.arrayContaining([
        'apply-coupon/index.ts',
        'iyzico-payment/index.ts',
        'quote-notification-webhook/index.ts',
        'quote-request-guest/index.ts',
        'satis-talep-guest/index.ts',
      ]),
    )
  })
})

describe('istemci IP başlıkları yalnız ortak yardımcıda okunur', () => {
  it('`x-forwarded-for` ve `x-real-ip` dizgeleri, yorum dışında, yalnız _shared/istemci_ip.ts içinde geçer', () => {
    const ihlal = HEPSI.filter((f) => f !== ORTAK_IP && /x-forwarded-for|x-real-ip/i.test(yorumsuz(oku(f))))
    expect(ihlal).toEqual([])
  })

  it('diğer istemci IP başlıkları da okunmaz (true-client-ip, x-client-ip, x-cluster-client-ip, `forwarded`), ortak yardımcı dahil', () => {
    const KALIP = /['"`](?:true-client-ip|x-client-ip|x-cluster-client-ip|forwarded)['"`]/i
    const ihlal = HEPSI.filter((f) => KALIP.test(yorumsuz(oku(f))))
    expect(ihlal).toEqual([])
  })

  it('`cf-connecting-ip` okuması yalnız ortak yardımcıda ve belgelenmiş istisnada', () => {
    const okuyanlar = HEPSI.filter((f) => /cf-connecting-ip/i.test(yorumsuz(oku(f))))
    expect(okuyanlar.sort()).toEqual([ORTAK_IP, ...CF_ISTISNALARI].sort())
  })

  it('ortak yardımcı: x-real-ip okunmaz; cf önce, x-forwarded-for sonra', () => {
    const kod = yorumsuz(oku(ORTAK_IP))
    expect(kod.toLowerCase()).not.toContain('x-real-ip')
    expect(kod.indexOf('cf-connecting-ip')).toBeGreaterThan(-1)
    expect(kod.indexOf('cf-connecting-ip')).toBeLessThan(kod.indexOf('x-forwarded-for'))
    expect(kod).toMatch(/zincir\[zincir\.length - 1\]/)
    expect(kod).not.toMatch(/zincir\[0\]/)
  })

  it('ortak yardımcı ve her çağıranda x-forwarded-for ilk öğe kalıbı yok', () => {
    for (const f of [ORTAK_IP, ...CAGIRANLAR, 'satis-talep-guest/anahtar.ts']) {
      const kod = yorumsuz(oku(f))
      for (const kalip of ILK_OGE_KALIPLARI) expect(kod, `${f}: ${kalip}`).not.toMatch(kalip)
    }
  })

  it('ortak yardımcı IPv6 /64 indirgemesini yapar; ham işlev indirgemez', () => {
    const kod = yorumsuz(oku(ORTAK_IP))
    expect(kod).toMatch(/::\/64/)
    expect(kod).toMatch(/slice\(0, 4\)/)
    const ham = /export function istemciIpHam[\s\S]*$/.exec(kod)?.[0] ?? ''
    expect(ham).not.toMatch(/\/64|ipKovasi\(/)
  })
})

describe('sayaç anahtarı gerçekten yardımcıya bağlı', () => {
  /** `anahtarOnek:${degisken}` şablonunu bulur ve `degisken`in `istemciIpKova(req.headers)` ile bağlandığını doğrular. */
  const BAGLAMALAR: Array<[string, string]> = [
    ['apply-coupon/index.ts', 'coupon'],
    ['iyzico-payment/index.ts', 'iyzico'],
    ['quote-request-guest/index.ts', 'quote-guest-ip'],
  ]

  /** Anahtarı IP'den türemeyen çağıranlar (gerekçeli). satis-talep-guest ayrı teste bağlıdır (aşağıda); listede olması kapsamı belirtir. */
  const MUAF: Record<string, string> = {
    'quote-notification-webhook/index.ts': 'sayaç anahtarı oturumlu kullanıcı kimliğinden (`quote-notify-user:${quote.user_id}`), IP değil',
    'satis-talep-guest/index.ts': 'IP kovası anahtar.ts sarmalayıcısından; ayrı test aşağıda (HMAC anahtarlı)',
  }

  it('türetilen her çağıran BAGLAMALAR ya da gerekçeli MUAF listesinde (yeni çağıran KIRMIZI verir); MUAF bayat değil', () => {
    const bilinen = new Set([...BAGLAMALAR.map(([d]) => d), ...Object.keys(MUAF)])
    expect(CAGIRANLAR.filter((c) => !bilinen.has(c))).toEqual([])
    for (const m of Object.keys(MUAF)) expect(CAGIRANLAR, `MUAF bayat: ${m} artık checkRateLimit çağırmıyor`).toContain(m)
    for (const [d] of BAGLAMALAR) expect(CAGIRANLAR, `BAGLAMALAR bayat: ${d}`).toContain(d)
    for (const [, gerekce] of Object.entries(MUAF)) expect(gerekce.length).toBeGreaterThan(10)
  })

  it('MUAF çağıranlar IP başlığı okumaz (anahtar IP değilse ham IP de sayaca girmez)', () => {
    for (const m of ['quote-notification-webhook/index.ts']) expect(yorumsuz(oku(m)), m).not.toMatch(/cf-connecting-ip|istemciIp/i)
  })

  for (const [dosya, onek] of BAGLAMALAR) {
    it(`${dosya}: \`${onek}:\${…}\` anahtarı istemciIpKova(req.headers) değerinden türer`, () => {
      const kod = yorumsuz(oku(dosya))
      const sablon = new RegExp('`' + onek.replace(/-/g, '\\-') + ':\\$\\{(\\w+)\\}`').exec(kod)
      expect(sablon, `${dosya}: ${onek} anahtar şablonu bulunamadı`).not.toBeNull()
      const degisken = sablon![1]
      expect(kod).toMatch(new RegExp(`const\\s+${degisken}\\s*=\\s*istemciIpKova\\(\\s*req\\.headers\\s*\\)`))
      expect(kod).toMatch(/import\s*\{[^}]*\bistemciIpKova\b[^}]*\}\s*from\s*'\.\.\/_shared\/istemci_ip\.ts'/)
    })
  }

  it('satis-talep-guest: IP kovası anahtar.ts sarmalayıcısından, o da ortak işlevden', () => {
    const uc = yorumsuz(oku('satis-talep-guest/index.ts'))
    expect(uc).toMatch(/sayacAnahtari\([^)]*istemciIp\(\s*req\.headers\s*\)\s*\)/)
    const anahtar = yorumsuz(oku('satis-talep-guest/anahtar.ts'))
    expect(anahtar).toMatch(/from\s*'\.\.\/_shared\/istemci_ip\.ts'/)
    expect(anahtar).toMatch(/istemciIpKova\(\s*basliklar\s*\)/)
    expect(anahtar).toMatch(/istemciIpKovaKaba\(\s*basliklar\s*\)/)
  })

  it('iyzico-payment: ödeme kaydı IP\'si ham (doğrulanmış) yardımcıdan', () => {
    const kod = yorumsuz(oku('iyzico-payment/index.ts'))
    expect(kod).toMatch(/const\s+realIp\s*=\s*istemciIpHam\(\s*req\.headers\s*\)/)
  })
})

describe('apply-coupon: sayaç catch bloğu sessiz değil', () => {
  it('boş catch yok ve konsola yazar', () => {
    const kod = yorumsuz(oku('apply-coupon/index.ts'))
    expect(kod).not.toMatch(/catch\s*(\([^)]*\))?\s*\{\s*\}/)
    expect(kod).toMatch(/console\.error\([^)]*rate_limit/)
  })
})

describe('rate_limit.ts: boş/bozuk RPC yanıtında allowed uydurulmaz', () => {
  it('rate_limit_rpc_empty fırlatılır; kaynakta allowed:true varsayılanı yok', () => {
    const kod = yorumsuz(oku('_shared/rate_limit.ts'))
    expect(kod).toContain('rate_limit_rpc_empty')
    expect(kod).not.toMatch(/allowed:\s*true/)
    expect(kod).toMatch(/typeof row\.allowed !== 'boolean'/)
    expect(kod).toMatch(/typeof row\.reset_at === 'string'/)
    expect(kod).toMatch(/row\.allowed === false/)
  })
})

describe('fail-closed çağıranlarda catch 503 döner (blok içi)', () => {
  /** `rate_limit` işleyen catch bloğunun gövdesini çıkarır (süslü parantez dengesiyle). */
  function catchGovdeleri(kod: string): string[] {
    const sonuc: string[] = []
    const re = /\bcatch\s*(?:\([^)]*\))?\s*\{/g
    let m: RegExpExecArray | null
    while ((m = re.exec(kod)) !== null) {
      let derin = 1
      let i = m.index + m[0].length
      const bas = i
      while (i < kod.length && derin > 0) {
        if (kod[i] === '{') derin++
        else if (kod[i] === '}') derin--
        i++
      }
      sonuc.push(kod.slice(bas, i - 1))
    }
    return sonuc
  }

  for (const dosya of ['quote-request-guest/index.ts', 'satis-talep-guest/index.ts']) {
    it(`${dosya}: sayaç/idempotency catch blokları rate_limit_unavailable ile 503 döner`, () => {
      const kod = yorumsuz(oku(dosya))
      const bloklar = catchGovdeleri(kod).filter((g) => /rate_limit_unavailable/.test(g))
      // hız limiti catch'i + idempotency catch'i (satis-talep-guest'te ek olarak kiracı tavanı)
      expect(bloklar.length, dosya).toBeGreaterThanOrEqual(2)
      for (const g of bloklar) expect(g, dosya).toMatch(/,\s*503\s*,/)
    })
  }
})
