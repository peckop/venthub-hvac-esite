import type { List, Nodes, PhrasingContent, RootContent } from 'mdast'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table'
import { gfmTable } from 'micromark-extension-gfm-table'
import { z } from 'zod'

import type { ArticleBlok } from '../../components/ds/content/ArticleBody'

/**
 * Bilgi Merkezi yazı gövdesi (URN-204): `icerik_yazi.govde` tek markdown bloğunu `ArticleBody` bloklarına çevirir.
 * YALNIZ SUNUCU: ayrıştırıcı tarayıcıya gitmez, `'use client'` dosyası bu modülü içe almaz (govde.test.ts bekçisi).
 *
 * Metin değişmez: satır içi **kalın** ve [ad](vh:…|https:…) `satirIci.tsx`in okuduğu biçimde yazılır. HTML üretilmez; ham HTML atılır
 * ve sayılır. Çizilemeyen yapı kutuya zorlanmaz: metni korunur, `uyarilar`a yazılır.
 */

type OzelBolum = 'sss' | 'kaynaklar' | 'not'

interface OrtakParca {
  /** Sayfa içi bağ: 'giris' ya da 'b0', 'b1'… */
  id: string
  /** `##` başlığı; girişte boş. */
  ad: string
  bloklar: ArticleBlok[]
}

export interface YaziSoru {
  soru: string
  bloklar: ArticleBlok[]
}

export type YaziParcasi =
  | (OrtakParca & { tur: 'giris' | 'bolum' | 'kaynaklar' | 'not' })
  | (OrtakParca & { tur: 'sss'; sorular: YaziSoru[] })

export interface YaziGovdesi {
  /** `#` başlığı. */
  baslik: string
  /** Metindeki sırayla. Sayfa yerleşimi (ör. SSS'yi sona almak) çağıranın işidir. */
  parcalar: YaziParcasi[]
  hamHtml: number
  uyarilar: string[]
}

const GOVDE = z.array(z.object({ t: z.literal('md'), x: z.string() })).min(1)

/** `##` başlığı → özel bölüm. Başlık listede yoksa düz bölümdür. */
const OZEL: Record<string, OzelBolum> = {
  'sık sorulan sorular': 'sss',
  kaynaklar: 'kaynaklar',
  'teknik sorumluluk notu': 'not',
}

/** `satirIci.tsx` BICIM kalıbının kabul ettiği bağlantı hedefi. */
const HEDEF = /^(vh:|https?:)[^)\s]+$/

interface Sayac {
  hamHtml: number
  uyarilar: string[]
}

function satir(dugumler: PhrasingContent[], s: Sayac): string {
  return dugumler.map((d) => satirDugumu(d, s)).join('')
}

function satirDugumu(d: PhrasingContent, s: Sayac): string {
  switch (d.type) {
    case 'text':
      return d.value.replace(/\n/g, ' ')
    case 'strong': {
      const ic = satir(d.children, s)
      if (/\[[^\]]*\]|\*/.test(ic)) s.uyarilar.push('kalın içinde bağlantı, numara ya da yıldız: ' + ic)
      return `**${ic}**`
    }
    case 'link': {
      const ad = satir(d.children, s)
      if (!HEDEF.test(d.url) || ad.includes(']')) s.uyarilar.push('çizilemeyen bağlantı: ' + d.url)
      return `[${ad}](${d.url})`
    }
    case 'html':
      s.hamHtml += 1
      return ''
    case 'break':
      s.uyarilar.push('satır sonu')
      return ' '
    default:
      s.uyarilar.push('satır içi ' + d.type)
      if ('children' in d) return satir(d.children, s)
      if ('value' in d) return d.value
      return 'alt' in d ? (d.alt ?? '') : ''
  }
}

/** Ham HTML atılınca kalan çift boşluk toplanır. */
const metin = (dugumler: PhrasingContent[], s: Sayac) => satir(dugumler, s).replace(/ {2,}/g, ' ').trim()

/** Liste ya da alıntı içindeki düğümlerin paragraf metinleri (sırayla). */
function duzMetinler(dugum: Nodes, s: Sayac): string[] {
  if (dugum.type === 'paragraph' || dugum.type === 'heading') return [metin(dugum.children, s)]
  if (dugum.type === 'html') {
    s.hamHtml += 1
    return []
  }
  if ('children' in dugum) return dugum.children.flatMap((c) => duzMetinler(c, s))
  return 'value' in dugum ? [dugum.value] : []
}

function liste(d: List, s: Sayac): ArticleBlok {
  if (d.ordered && (d.start ?? 1) !== 1) s.uyarilar.push('1 dışında başlayan sıralı liste')
  const li = d.children.flatMap((oge): Array<string | [string, string]> => {
    const [ilk, ...kalan] = oge.children
    if (ilk?.type !== 'paragraph' || kalan.length) {
      s.uyarilar.push('iç içe ya da çok paragraflı madde')
      return duzMetinler(oge, s)
    }
    const x = metin(ilk.children, s)
    // [kalın baş, metin]: baş düz yazı olarak çizilir, o yüzden yalnız bağlantısız/numarasız baş ayrılır.
    const bas = /^\*\*([^*[\]]+)\*\* (.+)$/.exec(x)
    return [bas?.[1] && bas[2] ? [bas[1], bas[2]] : x]
  })
  return { t: d.ordered ? 'ol' : 'ul', li }
}

function bloklaraCevir(d: RootContent, s: Sayac): ArticleBlok[] {
  switch (d.type) {
    case 'paragraph': {
      const [tek] = d.children
      if (d.children.length === 1 && tek?.type === 'image') return [{ t: 'gorsel', src: tek.url, alt: tek.alt ?? '' }]
      const x = metin(d.children, s)
      return x ? [{ t: 'p', x }] : []
    }
    case 'heading':
      if (d.depth !== 3) s.uyarilar.push(`${d.depth}. düzey başlık`)
      return [{ t: 'h3', x: metin(d.children, s) }]
    case 'list':
      return [liste(d, s)]
    case 'table': {
      const [ust = [], ...satirlar] = d.children.map((r) => r.children.map((h) => metin(h.children, s)))
      // Başlık hücresi düz yazı çizilir (ArticleBody Tablo).
      if (ust.some((h) => /\*\*|\]\(/.test(h))) s.uyarilar.push('tablo başlığında biçim')
      return [{ t: 'tablo', b: ust, s: satirlar }]
    }
    case 'html':
      s.hamHtml += 1
      return []
    default:
      s.uyarilar.push('blok ' + d.type)
      return duzMetinler(d, s).map((x) => ({ t: 'p', x }))
  }
}

/** "Kısaca:" paragrafı + hemen altındaki düz liste → kısaca kutusu (kutu satır içi biçim çizmez). */
function kisaca(bloklar: ArticleBlok[]): ArticleBlok[] {
  const i = bloklar.findIndex((b) => b.t === 'p' && b.x === 'Kısaca:')
  const bas = bloklar[i]
  const alt = bloklar[i + 1]
  if (!bas || alt?.t !== 'ul') return bloklar
  const li = (alt.li ?? []).flatMap((o) => (typeof o === 'string' && !/\*\*|\]\(/.test(o) ? [{ x: o, bolum: '' }] : []))
  if (li.length !== alt.li?.length) return bloklar
  return [...bloklar.slice(0, i), { t: 'kisaca', baslik: bas.x, duz: true, li }, ...bloklar.slice(i + 2)]
}

export function yaziGovdesiCoz(govde: unknown): YaziGovdesi {
  const okunan = GOVDE.safeParse(govde)
  if (!okunan.success) return { baslik: '', parcalar: [], hamHtml: 0, uyarilar: ['gövde okunamadı'] }

  const kok = fromMarkdown(okunan.data.map((g) => g.x).join('\n\n'), {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  })
  const s: Sayac = { hamHtml: 0, uyarilar: [] }
  let baslik = ''
  const giris: YaziParcasi = { tur: 'giris', id: 'giris', ad: '', bloklar: [] }
  const parcalar: YaziParcasi[] = [giris]
  let parca: YaziParcasi = giris
  let soru: YaziSoru | undefined

  for (const d of kok.children) {
    if (d.type === 'heading' && d.depth === 1 && !baslik) {
      baslik = metin(d.children, s)
    } else if (d.type === 'heading' && d.depth === 2) {
      const ad = metin(d.children, s)
      const ortak = { id: `b${parcalar.length - 1}`, ad, bloklar: [] }
      const tur = OZEL[ad.toLocaleLowerCase('en-US')] ?? 'bolum'
      parca = tur === 'sss' ? { ...ortak, tur, sorular: [] } : { ...ortak, tur }
      parcalar.push(parca)
      soru = undefined
    } else if (d.type === 'heading' && d.depth === 3 && parca.tur === 'sss') {
      soru = { soru: metin(d.children, s), bloklar: [] }
      parca.sorular.push(soru)
    } else {
      ;(soru ?? parca).bloklar.push(...bloklaraCevir(d, s))
    }
  }

  giris.bloklar = kisaca(giris.bloklar)
  return {
    baslik,
    parcalar: parcalar.filter((p) => p.ad || p.bloklar.length),
    hamHtml: s.hamHtml,
    uyarilar: s.uyarilar,
  }
}
