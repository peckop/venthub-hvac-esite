import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * STS-59 / STS-60 STATİK KİLİT: istemci IP'si yalnız `_shared/istemci_ip.ts`'ten gelir; çağıranlarda `x-real-ip` okuması ve
 * `x-forwarded-for` ilk öğe (`[0]`) kalıbı YOKTUR; hız sınırı sayacı düşünce `catch` sessiz geçmez.
 * Kaynak dosya metni okunur (Deno çalıştırılmaz); yorumlar sıyrılır (CRLF güvenli) ve dizgeler korunur.
 */

const FN = path.resolve(__dirname, '..', '..')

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

const CAGIRANLAR = [
  'apply-coupon/index.ts',
  'iyzico-payment/index.ts',
  'quote-request-guest/index.ts',
] as const

describe('istemci IP kaynağı tek yerden', () => {
  for (const dosya of CAGIRANLAR) {
    describe(dosya, () => {
      const kod = yorumsuz(oku(dosya))

      it('ortak yardımcıyı içe aktarır ve çağırır', () => {
        expect(kod).toMatch(/import\s*\{[^}]*\bistemciIp\b[^}]*\}\s*from\s*'\.\.\/_shared\/istemci_ip\.ts'|await import\('\.\.\/_shared\/istemci_ip\.ts'\)/)
        expect(kod).toMatch(/istemciIp\(\s*req\.headers\s*\)/)
      })

      it('x-real-ip okunmaz', () => {
        expect(kod.toLowerCase()).not.toContain('x-real-ip')
      })

      it("x-forwarded-for ilk öğe kalıbı yok (split(',')[0])", () => {
        expect(kod).not.toMatch(/split\(\s*['"],['"]\s*\)\s*\[\s*0\s*\]/)
        expect(kod).not.toMatch(/forwarded\.split\(/)
      })
    })
  }

  it('iyzico-payment: hız sınırı anahtarı ve realIp aynı yardımcıdan (iki çağrı)', () => {
    const kod = yorumsuz(oku('iyzico-payment/index.ts'))
    expect((kod.match(/istemciIp\(\s*req\.headers\s*\)/g) ?? []).length).toBe(2)
  })

  it('apply-coupon: hız sınırı catch bloğu boş değil (konsola yazar)', () => {
    const kod = yorumsuz(oku('apply-coupon/index.ts'))
    expect(kod).not.toMatch(/catch\s*(\([^)]*\))?\s*\{\s*\}/)
    expect(kod).toMatch(/console\.error\([^)]*rate_limit/)
  })

  it('yardımcı: x-real-ip okumaz, cf önce, x-forwarded-for son öğe', () => {
    const kod = yorumsuz(oku('_shared/istemci_ip.ts'))
    expect(kod.toLowerCase()).not.toContain('x-real-ip')
    expect(kod.indexOf('cf-connecting-ip')).toBeGreaterThan(-1)
    expect(kod.indexOf('cf-connecting-ip')).toBeLessThan(kod.indexOf('x-forwarded-for'))
  })

  it('rate_limit.ts: boş/bozuk RPC yanıtında allowed:true uydurulmaz', () => {
    const kod = yorumsuz(oku('_shared/rate_limit.ts'))
    expect(kod).toContain('rate_limit_rpc_empty')
    expect(kod).not.toMatch(/allowed:\s*true/)
  })
})
