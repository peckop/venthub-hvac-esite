import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { IadelerGovdesi } from '@/app/[lang]/(panel)/panel/iadeler/govde'
import { KuponlarGovdesi } from '@/app/[lang]/(panel)/panel/kuponlar/govde'
import { SiparislerGovdesi } from '@/app/[lang]/(panel)/panel/site-siparisleri/govde'
import { UyelerGovdesi } from '@/app/[lang]/(panel)/panel/uyeler/govde'
import { PANEL_OLCUM_VERISI } from '@/lib/panel-olcum/ornek-veri'
import { sahtePanelIstemcisi } from '@/lib/panel-olcum/sahte-istemci'

/**
 * RSC SINIRI (STS-115): sunucu bileşeninden bir 'use client' bileşenine geçen prop SERİLEŞTİRİLEBİLİR olmalıdır (işlev, sınıf örneği, Date, Map, Set olmaz).
 * jsdom testleri sınırı geçmediği için bu hata yalnız üretimde ("Functions cannot be passed directly to Client Components") görünürdü. Bu test ağacı üretir,
 * sunucu bileşenlerini çalıştırarak açar ve istemci bileşenine giden her prop'u denetler. TEK izin: sunucu eylemi referansı (burada `ESKI_EYLEMLER` ile işaretli sahteler;
 * üretimde 'use server' işlevleri sınırı geçebilir).
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

function kaynaklar(klasor: string): string[] {
  return readdirSync(klasor, { withFileTypes: true }).flatMap((g) => {
    const yol = path.join(klasor, g.name)
    if (g.isDirectory()) return g.name === 'node_modules' ? [] : kaynaklar(yol)
    return /\.tsx$/.test(g.name) && !/\.test\./.test(g.name) ? [yol] : []
  })
}

/** 'use client' dosyalarının dışa açtığı bileşen adları (ad bazlı; sunucu ağacında tür adıyla eşleşir). */
function istemciAdlari(): Set<string> {
  const adlar = new Set<string>()
  for (const dosya of [...kaynaklar(path.join(SITE, 'components')), ...kaynaklar(path.join(SITE, 'app', '[lang]', '(panel)'))]) {
    const metin = readFileSync(dosya, 'utf8').replace(/^\uFEFF/, '').trimStart()
    if (!/^(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*['"]use client['"]/.test(metin)) continue
    for (const e of metin.matchAll(/export\s+(?:default\s+)?(?:async\s+)?(?:function|const)\s+([A-Z]\w*)/g)) {
      if (e[1] !== undefined) adlar.add(e[1])
    }
  }
  return adlar
}
const ISTEMCI = istemciAdlari()

const ESKI_EYLEMLER = new Set<unknown>()
const eylem = <T extends (...a: never[]) => unknown>(f: T): T => {
  ESKI_EYLEMLER.add(f)
  return f
}

/** Serileştirilemeyen prop yolları (boşsa sınır temiz). */
function ihlaller(deger: unknown, yol: string): string[] {
  if (deger === null || deger === undefined) return []
  const tur = typeof deger
  if (tur === 'string' || tur === 'number' || tur === 'boolean') return []
  if (tur === 'function') return ESKI_EYLEMLER.has(deger) ? [] : [`${yol}: işlev`]
  if (tur !== 'object') return [`${yol}: ${tur}`]
  if (isValidElement(deger)) return []
  if (Array.isArray(deger)) return deger.flatMap((d, i) => ihlaller(d, `${yol}[${i}]`))
  const proto = Object.getPrototypeOf(deger) as unknown
  if (proto !== Object.prototype && proto !== null) return [`${yol}: ${(deger as object).constructor.name} örneği`]
  return Object.entries(deger).flatMap(([k, v]) => ihlaller(v, `${yol}.${k}`))
}

type Eleman = ReactElement<Record<string, unknown> & { children?: ReactNode }>

async function gez(dugum: ReactNode, bulgu: string[]): Promise<void> {
  if (!isValidElement(dugum)) return
  const el = dugum as Eleman
  if (typeof el.type === 'object' && el.type !== null) {
    bulgu.push('memo/forwardRef ile sarılı bileşen: sınır denetlenemiyor')
    return
  }
  const ad = typeof el.type === 'function' ? el.type.name : typeof el.type === 'string' ? el.type : 'sembol'
  if (typeof el.type === 'function' && ISTEMCI.has(ad)) {
    for (const [k, v] of Object.entries(el.props)) if (k !== 'children') bulgu.push(...ihlaller(v, `${ad}.${k}`))
  } else if (typeof el.type === 'function') {
    // Sunucu (ya da isimsiz/yapı) bileşeni: çalıştır, çıktısını gez.
    const cikti = await (el.type as (p: unknown) => ReactNode | Promise<ReactNode>)(el.props)
    await gez(cikti, bulgu)
    return
  }
  for (const c of Children.toArray(el.props.children)) await gez(c, bulgu)
}

async function sinirBulgulari(dugum: ReactNode): Promise<string[]> {
  const bulgu: string[] = []
  await gez(dugum, bulgu)
  return bulgu
}

/** Üye ekranının rol formunu çizmesi için firma sahibi oturumu (belirteçte `user_role`). */
function sahipIstemcisi() {
  const temel = sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
  const auth = { ...temel.auth, getClaims: async () => ({ data: { claims: { sub: PANEL_OLCUM_VERISI.kullanici.id, app_metadata: { user_role: 'super_admin' } } }, error: null }) }
  return Object.assign(Object.create(Object.getPrototypeOf(temel) as object) as typeof temel, temel, { auth })
}

const SONUC = { ok: true, guncelleme: 'x' } as const
const ESKI_ISLEM = eylem(async () => SONUC)

describe('RSC sınırı: istemci bileşenlerine giden prop\'lar serileştirilebilir', () => {
  it('istemci bileşen adı taraması boş değil (tarama kendini boşa geçemez)', () => {
    for (const ad of ['GecisAlani', 'KuponYeni', 'KuponDuzenle', 'KuponDurdur', 'RolFormu', 'DenemeAlani', 'ListeSuzgecSatiri']) expect(ISTEMCI.has(ad), ad).toBe(true)
  })

  it('site siparişleri (eylemli ve eylemsiz)', async () => {
    const db = sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
    expect(await sinirBulgulari(SiparislerGovdesi({ supabase: db, lang: 'tr', suzgec: 'hepsi', eylem: ESKI_ISLEM }))).toEqual([])
    expect(await sinirBulgulari(SiparislerGovdesi({ supabase: db, lang: 'tr', suzgec: 'hepsi' }))).toEqual([])
  })

  it('iadeler (eylemli ve eylemsiz)', async () => {
    const db = sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
    expect(await sinirBulgulari(IadelerGovdesi({ supabase: db, lang: 'tr', suzgec: 'hepsi', eylem: ESKI_ISLEM }))).toEqual([])
    expect(await sinirBulgulari(IadelerGovdesi({ supabase: db, lang: 'tr', suzgec: 'hepsi' }))).toEqual([])
  })

  it('kuponlar (eylemli ve eylemsiz)', async () => {
    const db = sahtePanelIstemcisi(PANEL_OLCUM_VERISI)
    const eylemler = { olustur: eylem(async () => SONUC), durdur: ESKI_ISLEM, guncelle: ESKI_ISLEM }
    expect(await sinirBulgulari(KuponlarGovdesi({ supabase: db, lang: 'tr', suzgec: 'hepsi', secili: null, eylemler }))).toEqual([])
    expect(await sinirBulgulari(KuponlarGovdesi({ supabase: db, lang: 'tr', suzgec: 'hepsi', secili: null }))).toEqual([])
  })

  it('üyeler (firma sahibi oturumuyla rol formu çizilir)', async () => {
    const rolEylemi = eylem(async () => ({ ok: true }) as const)
    expect(await sinirBulgulari(UyelerGovdesi({ supabase: sahipIstemcisi(), lang: 'tr', suzgec: 'hepsi', rolEylemi }))).toEqual([])
    expect(await sinirBulgulari(UyelerGovdesi({ supabase: sahtePanelIstemcisi(PANEL_OLCUM_VERISI), lang: 'tr', suzgec: 'hepsi' }))).toEqual([])
  })

  it('bekçi sahte işlev prop\'unu YAKALAR (negatif çapa)', () => {
    expect(ihlaller({ etiket: () => 'x' }, 'P')).toEqual(['P.etiket: işlev'])
    expect(ihlaller(new Date(0), 'P')).toEqual(['P: Date örneği'])
    expect(ihlaller(new Map(), 'P')).toEqual(['P: Map örneği'])
  })
})
