import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ArticleBody, type ArticleBlok } from '../../components/ds/content/ArticleBody'
import yazilar from './fikstur/yazilar.json'
import { yaziGovdesiCoz, type YaziGovdesi } from './govde'

/** Canlı `icerik_yazi` tablosundaki 18 yayında rehber yazısının gövdesi (anon okuma, 20 Aralık 2026). Metin değiştirilmemiştir. */
const YAZILAR = yazilar.map((y) => ({ kod: y.kod, govde: y.govde, md: y.govde.map((g) => g.x).join('\n\n') }))

const boslukSil = (s: string) => s.replace(/\s+/g, '')

/**
 * Bağımsız kontrol: ham markdown satır satır okunur, yalnız blok işaretleri (#, -, 1., |) atılır.
 * Satır içi söz dizimi (**kalın**, [ad](adres)) olduğu gibi kalır; dönüştürücünün ayrıştırıcısı kullanılmaz.
 */
function kaynakAkisi(md: string): string {
  const parcalar: string[] = []
  for (const satir of md.split('\n')) {
    const s = satir.trim()
    if (!s || /^\|[\s:|-]+\|$/.test(s)) continue
    if (s.startsWith('|')) parcalar.push(...s.slice(1, -1).split('|'))
    else parcalar.push(s.replace(/^(#{1,6}|-|\d+\.)\s+/, ''))
  }
  return boslukSil(parcalar.join(''))
}

function blokMetni(b: ArticleBlok): string[] {
  const ogeler = (b.li ?? []).map((o) => (Array.isArray(o) ? `**${o[0]}**${o[1]}` : typeof o === 'string' ? o : o.x))
  return [b.baslik ?? '', b.x ?? '', ...ogeler, ...(b.b ?? []), ...(b.s ?? []).flat()]
}

const tumBloklar = (g: YaziGovdesi): ArticleBlok[] =>
  g.parcalar.flatMap((p) => (p.tur === 'sss' ? [...p.bloklar, ...p.sorular.flatMap((s) => s.bloklar)] : p.bloklar))

function ciktiAkisi(g: YaziGovdesi): string {
  const out = [g.baslik]
  for (const p of g.parcalar) {
    out.push(p.ad, ...p.bloklar.flatMap(blokMetni))
    if (p.tur === 'sss') for (const s of p.sorular) out.push(s.soru, ...s.bloklar.flatMap(blokMetni))
  }
  return boslukSil(out.join(''))
}

describe('yaziGovdesiCoz — canlı 18 yazı', () => {
  it('fikstür 18 yazıdır', () => {
    expect(YAZILAR).toHaveLength(18)
  })

  it.each(YAZILAR)('$kod: her başlık, paragraf, madde, hücre ve bağlantı aynı sırada, eksiksiz ve eklemesiz', ({ govde, md }) => {
    expect(ciktiAkisi(yaziGovdesiCoz(govde))).toBe(kaynakAkisi(md))
  })

  it.each(YAZILAR)('$kod: ham HTML ve ifade edilemeyen yapı yok', ({ govde }) => {
    const g = yaziGovdesiCoz(govde)
    expect(g.hamHtml).toBe(0)
    expect(g.uyarilar).toEqual([])
  })

  it.each(YAZILAR)('$kod: ArticleBody çizince işaret sızmaz, her vh bağlantısı <a> olur', ({ govde, md }) => {
    const vhAdres: Record<string, string> = {}
    const hedefler = [...md.matchAll(/\]\((vh:[^)]+)\)/g)].map((m) => m[1] ?? '')
    for (const h of hedefler) vhAdres[h] = '/' + h.replace(':', '/')
    const html = renderToStaticMarkup(createElement(ArticleBody, { bloklar: tumBloklar(yaziGovdesiCoz(govde)), vhAdres }))
    expect(html).not.toContain('**')
    expect(html).not.toContain('](')
    expect([...html.matchAll(/<a href="\/vh\//g)]).toHaveLength(hedefler.length)
  })

  it.each(YAZILAR)('$kod: bölüm sırası giriş, bölümler; SSS, kaynaklar ve not ayrı türde', ({ govde, md }) => {
    const g = yaziGovdesiCoz(govde)
    expect(g.parcalar.map((p) => p.ad).filter(Boolean)).toEqual([...md.matchAll(/^## (.+)$/gm)].map((m) => m[1]))
    expect(g.parcalar[0]?.tur).toBe('giris')
    expect(g.parcalar.filter((p) => p.tur === 'kaynaklar')).toHaveLength(1)
    expect(g.parcalar.filter((p) => p.tur === 'not')).toHaveLength(1)
    const sss = g.parcalar.flatMap((p) => (p.tur === 'sss' ? p.sorular : []))
    const basliklar = md.slice(md.indexOf('## Sık sorulan sorular') + 3).split(/^## /m)[0] ?? ''
    expect(sss.map((s) => s.soru)).toEqual([...basliklar.matchAll(/^### (.+)$/gm)].map((m) => m[1]))
    expect(sss.every((s) => s.bloklar.length > 0)).toBe(true)
  })

  it('"Kısaca:" ve altındaki liste kısaca kutusu olur', () => {
    for (const { govde } of YAZILAR) {
      const giris = yaziGovdesiCoz(govde).parcalar[0]
      expect(giris?.bloklar.some((b) => b.t === 'kisaca' && b.duz === true && (b.li?.length ?? 0) > 0)).toBe(true)
    }
  })
})

const coz = (x: string) => yaziGovdesiCoz([{ t: 'md', x }])

describe('yaziGovdesiCoz — sınır durumlar', () => {
  it('tablo, sıralı ve sırasız liste, kalın başlı madde', () => {
    const g = coz('## B\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n1. bir\n2. iki\n\n- **Kanal çapı.** Metin [1].')
    expect(g.parcalar[0]?.bloklar).toEqual([
      { t: 'tablo', b: ['a', 'b'], s: [['1', '2']] },
      { t: 'ol', li: ['bir', 'iki'] },
      { t: 'ul', li: [['Kanal çapı.', 'Metin [1].']] },
    ])
  })

  it('ham HTML basılmaz, sayılır', () => {
    const g = coz('## B\n\n<script>alert(1)</script>\n\nsatır <b>içi</b> metin')
    expect(g.hamHtml).toBe(3)
    expect(JSON.stringify(g.parcalar)).not.toContain('<')
    expect(g.parcalar[0]?.bloklar).toEqual([{ t: 'p', x: 'satır içi metin' }])
  })

  it('satır içinde çizilemeyen biçim uyarılır, metni korunur', () => {
    const g = coz('## B\n\n*eğik* ve `kod` ve [göreli](/tr/x)')
    expect(g.parcalar[0]?.bloklar).toEqual([{ t: 'p', x: 'eğik ve kod ve [göreli](/tr/x)' }])
    expect(g.uyarilar).toHaveLength(3)
  })

  it('kalın içinde bağlantı ya da kaynak numarası uyarılır', () => {
    expect(coz('**[a](vh:x/y)**').uyarilar).toHaveLength(1)
    expect(coz('**a [1]**').uyarilar).toHaveLength(1)
  })

  it('alıntı ve iç içe liste uyarılır, metin kaybolmaz', () => {
    const g = coz('## B\n\n> alıntı\n\n- üst\n  - alt')
    expect(g.parcalar[0]?.bloklar).toEqual([
      { t: 'p', x: 'alıntı' },
      { t: 'ul', li: ['üst', 'alt'] },
    ])
    expect(g.uyarilar).toHaveLength(2)
  })

  it('tek başına görsel görsel bloğu olur', () => {
    expect(coz('![Kesit](/a.png)').parcalar[0]?.bloklar).toEqual([{ t: 'gorsel', src: '/a.png', alt: 'Kesit' }])
  })

  it('soru başlığı olmayan düz metinde "Kısaca:" tek başınaysa paragraf kalır', () => {
    expect(coz('Kısaca:\n\nmetin').parcalar[0]?.bloklar.map((b) => b.t)).toEqual(['p', 'p'])
  })

  it('boş ya da tanınmayan gövde hata fırlatmaz', () => {
    for (const govde of [null, [], [{ t: 'html', x: 'a' }], 'metin']) {
      const g = yaziGovdesiCoz(govde)
      expect(g.parcalar).toEqual([])
      expect(g.uyarilar).toHaveLength(1)
    }
  })
})

describe('yazı dönüştürücüsü sunucuda kalır', () => {
  it("hiçbir 'use client' dosyası lib/yazi içe almaz", () => {
    const kok = path.resolve(__dirname, '../..')
    const dosyalar = ['app', 'components', 'lib'].flatMap((k) =>
      readdirSync(path.join(kok, k), { recursive: true, encoding: 'utf8' })
        .filter((d) => /\.tsx?$/.test(d))
        .map((d) => path.join(kok, k, d)),
    )
    const istemci = dosyalar.filter((d) => /^\s*['"]use client['"]/.test(readFileSync(d, 'utf8')))
    expect(istemci.length).toBeGreaterThan(0)
    expect(istemci.filter((d) => /from ['"][^'"]*yazi\/govde['"]/.test(readFileSync(d, 'utf8')))).toEqual([])
  })
})
