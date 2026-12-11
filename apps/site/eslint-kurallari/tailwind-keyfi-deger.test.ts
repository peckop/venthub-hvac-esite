// @vitest-environment node
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'
import { ihlaller } from './tailwind-keyfi-deger.mjs'

/**
 * INV-YENI-SITE-ESLINT-2 (ALT-261 Dalga 0, TSR-104): Tailwind keyfi değer yasağı (kural 8, plan §2.6 ve §5 madde 1).
 * Üç ayak: (1) saf işlev `ihlaller` (hangi belirteç yasak, hangisi serbest); (2) kural GERÇEK `eslint.config.mjs` ile
 * (yasak kalıp kırmızı, temiz kod yeşil, yanlış-pozitif kolu); (3) yapılandırma kuralı error düzeyinde taşır ve satır içi
 * yorum onu susturamaz. Yalnız "kırmızı" kolu olsaydı her şeyi reddeden bozuk kural da geçerdi; bu yüzden serbest küme
 * de ölçülür. Kök koşuda aynı yapılandırma CI'da `pnpm exec eslint --config apps/site/eslint.config.mjs apps/site` ile koşar.
 */

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEPO_KOKU = path.resolve(SITE, '../..')
const YAPILANDIRMA = path.join(SITE, 'eslint.config.mjs')
const HEDEF = path.join(SITE, 'components/kabuk/inv-tailwind-keyfi-deger.tsx')
const KURAL = 'venthub/tailwind-keyfi-deger'

const belirtecler = (metin: string) => ihlaller(metin).map((ihlal) => ihlal.belirtec)

async function kuralHatalari(kod: string, dosya = HEDEF): Promise<string[]> {
  const eslint = new ESLint({ cwd: DEPO_KOKU, overrideConfigFile: YAPILANDIRMA })
  const [sonuc] = await eslint.lintText(kod, { filePath: dosya })
  return (sonuc?.messages ?? []).filter((mesaj) => mesaj.ruleId === KURAL && mesaj.severity === 2).map((mesaj) => mesaj.message)
}

/** Parametre bildirimi (`on`, `x`, `w` yalnız fikstürün ifadelerinde geçer; fikstür derlenmez, yalnız ayrıştırılır). */
const AC = '{ on }: { on: boolean }'
const bilesen = (govde: string, parametre = '') => `export function A(${parametre}) {\n  return ${govde}\n}\n`

describe('INV-YENI-SITE-ESLINT-2: ihlaller (saf işlev)', () => {
  it('YASAK değer: gövdede köşeli parantez, varyant öneki ne olursa olsun', () => {
    const yasak = [
      'w-[92vw]',
      'bg-[#fff]',
      'duration-[2000ms]',
      'hover:w-[1px]',
      '!w-[1px]',
      '-mt-[3px]',
      'bg-red/[0.3]',
      'text-[14px]/[20px]',
      'grid-cols-[1fr_2fr]',
      "content-['']",
      'bg-[url(/a.png)]',
      'md:hover:p-[7px]',
      '[&>svg]:w-[12px]',
      'data-[state=open]:w-[2px]',
    ]
    for (const sinif of yasak) expect(belirtecler(sinif), sinif).toEqual([sinif])
  })

  it('YASAK arbitrary özellik: gövdenin kendisi köşeli parantez', () => {
    expect(belirtecler('[mask-type:luminance]')).toEqual(['[mask-type:luminance]'])
    expect(belirtecler('hover:[mask-type:luminance]')).toEqual(['hover:[mask-type:luminance]'])
  })

  it('YASAK değer taşıyan varyant: ekran kırılımı ve medya sorgusu değeri (eski eklentinin kaçırdığı)', () => {
    for (const sinif of ['min-[320px]:flex', 'max-[600px]:hidden', '[@media(min-width:800px)]:flex', '@[400px]:grid', 'md:min-[320px]:flex']) {
      const bulunan = ihlaller(sinif)
      expect(bulunan, sinif).toEqual([{ belirtec: sinif, tur: 'varyant' }])
    }
  })

  it('YANLIŞ-POZİTİF KOLU: token sınıfları ve seçici varyantlar serbest', () => {
    const serbest = [
      'flex w-full max-w-icerik gap-grid px-page-mobile md:px-page',
      'w-1/2 -mt-grid hover:bg-surface-inset focus-visible:shadow-overlay',
      'data-[state=open]:bg-surface-card',
      'data-[in-view=true]:flex',
      'aria-[sort=ascending]:text-primary-navy',
      '[&>svg]:size-bosluk-16',
      '[&_p]:text-body',
      '[&:nth-child(3)]:mt-grid',
      '[&[data-x]]:flex',
      'group-data-[open=true]:block',
      'group-[.is-open]:block',
      'group-[.is-open]/menu:block',
      'peer-aria-[invalid=true]:text-status-danger',
      'has-[:checked]:bg-surface-inset',
      'supports-[backdrop-filter]:bg-surface-card',
      'supports-[display:grid]:grid',
      'md:data-[state=open]:hover:bg-surface-card',
      '',
      '   ',
    ]
    for (const sinif of serbest) expect(belirtecler(sinif), JSON.stringify(sinif)).toEqual([])
  })

  it('bir listede her ihlal ayrı, serbest olanlar karışmaz; şablon yer tutucusu köşeli çift sayılır', () => {
    expect(belirtecler('flex w-[1px] data-[state=open]:flex min-[1px]:flex p-card')).toEqual(['w-[1px]', 'min-[1px]:flex'])
    expect(belirtecler('flex w-[\u0000px]')).toEqual(['w-[\u0000px]'])
  })
})

describe('INV-YENI-SITE-ESLINT-2: kural gerçek yapılandırmayla', () => {
  it('JSX className, şablon, koşul, mantıksal ifade, dizi ve nesne anahtarı: HATA verir', async () => {
    const yasakKodlar = [
      bilesen('<div className="w-[92vw]" />'),
      bilesen('<div className={"w-[92vw]"} />'),
      bilesen('<div className={`flex w-[${w}px]`} />', '{ w }: { w: number }'),
      bilesen('<div className={on ? "p-[7px]" : "p-card"} />', AC),
      bilesen('<div className={on && "bg-[#fff]"} />', AC),
      bilesen('<div className={["flex", "h-[3px]"].join(" ")} />'),
      bilesen('<div className={cn("flex", { "h-[3px]": true })} />'),
      bilesen('<div className={cn("flex", "min-[320px]:hidden")} />'),
      bilesen('<Kutu containerClassName="mt-[1px]" />'),
      bilesen('<div className="hover:[mask-type:luminance]" />'),
      `export const dugme = cva('flex', { variants: { boy: { kucuk: 'text-[13px]' } } })\n`,
      `export const s = twMerge('p-card', 'w-[1px]')\n`,
    ]
    for (const kod of yasakKodlar) expect((await kuralHatalari(kod)).length, kod).toBeGreaterThan(0)
  }, 60_000)

  // Kuralın bildirdiği her çağrı adı BAĞIMSIZ bir satırla sınanır: listeden bir ad silinirse yalnız o satır kırmızı olur.
  it.each(['cn', 'clsx', 'cx', 'twMerge', 'twJoin', 'cva', 'tv', 'ctl', 'classNames', 'classnames'])(
    '%s("w-[1px]") çağrısı HATA verir (JSX dışında, düz dışa aktarım)',
    async (ad) => {
      expect(await kuralHatalari(`export const a = ${ad}('w-[1px]')\n`)).toHaveLength(1)
    },
    60_000,
  )

  // Aynı şey öznitelik adları için: her ad ayrı satır.
  it.each([
    ['class', '<div class="w-[1px]" />'],
    ['className', '<div className="w-[1px]" />'],
    ['classNames (nesne)', "<K classNames={{ a: 'w-[1px]' }} />"],
    ['containerClassName', '<K containerClassName="w-[1px]" />'],
    ['iconClassName', '<K iconClassName="w-[1px]" />'],
  ])(
    '%s özniteliği HATA verir',
    async (_ad, govde) => {
      expect(await kuralHatalari(bilesen(govde))).toHaveLength(1)
    },
    60_000,
  )

  it('negatif çapa: sınıf listesi olmayan çağrı ve öznitelik adı temiz (listede olmayan ad denetlenmez)', async () => {
    expect(await kuralHatalari(`export const a = rastgele('w-[1px]')\n`)).toEqual([])
    expect(await kuralHatalari(bilesen('<div title="w-[1px]" classy="w-[1px]" />'))).toEqual([])
  }, 60_000)

  it('mesaj sınıfı ve çözümü söyler', async () => {
    const [mesaj] = await kuralHatalari(bilesen('<div className="w-[92vw]" />'))
    expect(mesaj).toContain("'w-[92vw]'")
    expect(mesaj).toContain("token'a bağla")
    const [varyant] = await kuralHatalari(bilesen('<div className="min-[320px]:flex" />'))
    expect(varyant).toContain("'min-[320px]:flex'")
    expect(varyant).toContain('tailwind.config.ts')
  }, 60_000)

  it('iç içe sınıf bağlamı aynı dizgiyi İKİ kez bildirmez', async () => {
    const hatalar = await kuralHatalari(bilesen('<div className={cn(clsx("w-[1px]"))} />'))
    expect(hatalar).toHaveLength(1)
  }, 60_000)

  it('YANLIŞ-POZİTİF KOLU: token sınıfları, seçici varyantlar ve sınıf olmayan köşeli dizgiler temiz', async () => {
    const temizKodlar = [
      bilesen('<div className="flex w-full max-w-icerik gap-grid px-page-mobile md:px-page" />'),
      bilesen('<div className="data-[state=open]:bg-surface-card [&>svg]:size-bosluk-16 group-data-[open=true]:block" />'),
      bilesen('<div className={cn("flex", on && "supports-[backdrop-filter]:bg-surface-card")} />', AC),
      bilesen('<div className={`flex ${x} aria-[sort=ascending]:text-primary-navy`} />', '{ x }: { x: string }'),
      // Sınıf bağlamı DEĞİL: aria-label, href, veri dizgileri köşeli parantez taşıyabilir.
      bilesen('<a href="/urunler/x[1]" aria-label="w-[92vw]" data-x="bg-[#fff]" />'),
      `export const k = 'w-[92vw]'\nexport const d = ['a[0]', 'b[1]']\n`,
      `export const o = { 'bg-[#fff]': 1 }\nexport const t = \`w-[\${1}px]\`\n`,
    ]
    for (const kod of temizKodlar) expect(await kuralHatalari(kod), kod).toEqual([])
  }, 60_000)

  it('kural error düzeyinde; yapılandırma .ts, .tsx ve .mjs dosyalarına uygular', async () => {
    const eslint = new ESLint({ cwd: DEPO_KOKU, overrideConfigFile: YAPILANDIRMA })
    for (const dosya of ['components/kabuk/x.tsx', 'lib/x.ts', 'scripts/x.mjs']) {
      const ayar = await eslint.calculateConfigForFile(path.join(SITE, dosya))
      expect(ayar?.rules?.[KURAL]?.[0], dosya).toBe(2)
    }
  }, 60_000)

  it('satır içi yorumla KAPATILAMAZ (noInlineConfig)', async () => {
    const kapatma = `/* ${'eslint-'}${'disable'} ${KURAL} */\n`
    const hatalar = await kuralHatalari(kapatma + bilesen('<div className="w-[92vw]" />'))
    expect(hatalar.length).toBeGreaterThan(0)
  }, 60_000)

  it('apps/site kaynağının bugünkü hâli temiz: hiçbir .tsx dosyası kuralı çiğnemiyor', async () => {
    const eslint = new ESLint({ cwd: DEPO_KOKU, overrideConfigFile: YAPILANDIRMA })
    const sonuclar = await eslint.lintFiles([path.join(SITE, 'app'), path.join(SITE, 'components')])
    expect(sonuclar.length, 'taranan dosya yok: test boşa koşar').toBeGreaterThan(5)
    const ihlal = sonuclar.flatMap((s) => s.messages.filter((m) => m.ruleId === KURAL).map((m) => `${s.filePath}: ${m.message}`))
    expect(ihlal).toEqual([])
  }, 120_000)
})
