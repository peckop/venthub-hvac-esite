import { describe, expect, it } from 'vitest'
import { svgTemizle, svgYoluGecerli } from './svgTemizle'

/** ModuleShell simge süzgeci (TSR-105 güvenlik): kötü yol reddedilir, kötü içerik kırpılır, temiz svg aynen geçer. */
const NS = 'xmlns="http://www.w3.org/2000/svg"'
const temiz = `<svg ${NS} viewBox="0 0 24 24"><path d="M0 0h24v24H0z" stroke="currentColor"/></svg>`

describe('svgYoluGecerli', () => {
  it.each(['/assets/icons/ui/ev.svg', '/a.svg'])('kabul: %s', (yol) => {
    expect(svgYoluGecerli(yol)).toBe(true)
  })

  it.each([
    '//evil.example/x.svg',
    'https://evil.example/x.svg',
    'javascript:alert(1)',
    '/assets/../gizli.svg',
    '/assets/%2e%2e/gizli.svg',
    '/\\evil.example/x.svg',
    '/\t/evil.example/x.svg',
    '/\n/evil.example/x.svg',
    '/\r/evil.example/x.svg',
    '/a b.svg',
    '/assets/ev.png',
    '/assets/ev.svg?x=1',
    'assets/ev.svg',
    '',
  ])('red: %s', (yol) => {
    expect(svgYoluGecerli(yol)).toBe(false)
  })

  it('metin olmayan değer reddedilir', () => {
    expect(svgYoluGecerli(undefined)).toBe(false)
    expect(svgYoluGecerli(42)).toBe(false)
  })
})

describe('svgTemizle', () => {
  it('temiz path svg aynen geçer', () => {
    const cikti = svgTemizle(temiz)
    expect(cikti).toContain('<path d="M0 0h24v24H0z" stroke="currentColor"')
    expect(cikti).toContain('viewBox="0 0 24 24"')
  })

  it('script elemanı kırpılır', () => {
    const cikti = svgTemizle(`<svg ${NS}><script>alert(1)</script><path d="M0 0"/></svg>`)
    expect(cikti).not.toMatch(/script|alert/i)
    expect(cikti).toContain('<path')
  })

  it('onload ve on* öznitelikleri kırpılır', () => {
    const cikti = svgTemizle(`<svg ${NS} onload="alert(1)"><path d="M0 0" onclick="alert(2)"/></svg>`)
    expect(cikti).not.toMatch(/onload|onclick|alert/i)
    expect(cikti).toContain('<path')
  })

  it('foreignObject ve içeriği kırpılır', () => {
    const cikti = svgTemizle(`<svg ${NS}><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject><circle r="2"/></svg>`)
    expect(cikti).not.toMatch(/foreignObject|div/i)
    expect(cikti).toContain('<circle')
  })

  it('iframe, object, embed kırpılır', () => {
    const cikti = svgTemizle(`<svg ${NS}><iframe src="x"/><object data="x"/><embed src="x"/><rect width="1" height="1"/></svg>`)
    expect(cikti).not.toMatch(/iframe|object|embed/i)
    expect(cikti).toContain('<rect')
  })

  it('javascript: href kırpılır', () => {
    const cikti = svgTemizle(`<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink"><a href="javascript:alert(1)"><path d="M0 0"/></a><use xlink:href="javascript:alert(1)"/></svg>`)
    expect(cikti).not.toMatch(/javascript|alert/i)
  })

  it('harici use href kırpılır, yerel #başvuru kalır', () => {
    const cikti = svgTemizle(`<svg ${NS}><defs><path id="p" d="M0 0"/></defs><use href="https://evil.example/x.svg#p"/><use href="#p"/></svg>`)
    expect(cikti).not.toContain('evil.example')
    expect(cikti).toContain('href="#p"')
  })

  it('dış adresli url() özniteliği kırpılır', () => {
    const cikti = svgTemizle(`<svg ${NS}><rect width="1" height="1" fill="url(https://evil.example/x)"/></svg>`)
    expect(cikti).not.toContain('evil.example')
  })

  it("style özniteliği kalkar: image-set ve kaçışlı u\\72l( biçimleri", () => {
    const a = svgTemizle(`<svg ${NS}><rect width="1" height="1" style="background-image:image-set('//evil.example/p' 1x)"/></svg>`)
    const b = svgTemizle(`<svg ${NS} style="fill:u\\72l(//evil.example/p)"><rect width="1" height="1" style="fill:u\\72l(//evil.example/p)"/></svg>`)
    for (const cikti of [a, b]) {
      expect(cikti).not.toMatch(/style|evil/i)
      expect(cikti).toContain('<rect')
    }
  })

  it('sunum özniteliği: yalnız yerel url(#..) kalır, kaçışlı dış adres gider', () => {
    const cikti = svgTemizle(`<svg ${NS}><rect width="1" height="1" fill="url(#g)" stroke="u\\72l(//evil.example/p)"/></svg>`)
    expect(cikti).toContain('fill="url(#g)"')
    expect(cikti).not.toMatch(/evil|stroke/i)
  })

  it('izin listesi dışı eleman (style, image, a) silinir', () => {
    const cikti = svgTemizle(`<svg ${NS}><style>*{}</style><image href="https://evil.example/a.png"/><path d="M0 0"/></svg>`)
    expect(cikti).not.toMatch(/style|image|evil/i)
    expect(cikti).toContain('<path')
  })

  it('yorum, CDATA ve işlem talimatı düğümleri düşer', () => {
    const cikti = svgTemizle('<?xml version="1.0"?><svg ' + NS + '><?php evil ?><!-- <img src=x onerror=alert(1)> --><g><![CDATA[<script>alert(2)</script>]]><path d="M0 0"/></g></svg>')
    expect(cikti).not.toMatch(/<!--|CDATA|<\?|onerror|script|img|alert|evil/i)
    expect(cikti).toContain('<path d="M0 0"')
  })

  it('kök svg değilse boş döner', () => {
    expect(svgTemizle('<html><body>x</body></html>')).toBe('')
    expect(svgTemizle('<div>x</div>')).toBe('')
    expect(svgTemizle('')).toBe('')
  })

  it('bozuk XML boş döner', () => {
    expect(svgTemizle('<svg><path></svg')).toBe('')
  })
})
