import Link from 'next/link'
import { Card } from '@/components/ds/surface/Card'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { KURULU_SAYFALAR, panelAdresi, PLAN_YOLU } from '@/lib/panel/adres'
import { PANEL_MENUSU, type PlanSayfaKimligi } from '@/lib/panel/modul-plan'

const metinStili = { fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))' } as const

interface DizinGrubu {
  readonly modulAdi: string
  readonly sayfalar: readonly { readonly kimlik: PlanSayfaKimligi; readonly ad: string; readonly href: string }[]
}

/**
 * Modül menüsü sırasıyla, her modülün gerçek sayfası KURULMAMIŞ (iskelete düşen) maddeleri; hiç maddesi kalmayan modül listelenmez
 * (prototip PanelIskelet `dizin`: `yerT` yalnız iskelete düşen maddeleri toplar, boş grup süzülür).
 */
function dizinGruplari(lang: Dil, ad: (anahtar: string) => string): DizinGrubu[] {
  return PANEL_MENUSU.map((modul) => ({
    modulAdi: ad(modul.ad),
    sayfalar: modul.gruplar
      .flatMap((grup) => grup.sayfalar)
      .filter((kimlik) => KURULU_SAYFALAR[kimlik] === undefined)
      .map((kimlik) => ({ kimlik, ad: ad(`pn.${kimlik}`), href: panelAdresi(lang, PLAN_YOLU, kimlik) })),
  })).filter((grup) => grup.sayfalar.length > 0)
}

/**
 * Panel › Planlanan sayfaların dizini (TSR-285; prototip PanelIskelet, sayfa kimliği verilmeyen hâl): modül başına, gerçek sayfası olmayan
 * menü maddelerinin bağlantıları; her bağlantı o sayfanın iskeletine (`PlanIskeleti`) açılır. Salt okunur, veri yok. Kapı çağıranda.
 */
export function PlanDizini({ lang }: { lang: Dil }) {
  const metin: Readonly<Record<string, string>> = sozluk(lang)
  const ad = (anahtar: string) => metin[anahtar] ?? anahtar
  const gruplar = dizinGruplari(lang, ad)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', padding: 'var(--bosluk-16)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
        <header style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
          <h1 style={{ margin: 0 }}>{ad('ik.dizin-baslik')}</h1>
          <p style={{ margin: 0, ...metinStili }}>{ad('ik.dizin-alt')}</p>
        </header>
        <p style={{ margin: 0, maxWidth: 'var(--kolon-genis)', ...metinStili }}>{ad('ik.dizin-not')}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 'var(--bosluk-12)' }}>
          {gruplar.map((grup) => (
            <Card key={grup.modulAdi}>
              <section aria-label={grup.modulAdi} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
                <h2 style={{ margin: 0, fontSize: 'var(--size-body)' }}>{grup.modulAdi}</h2>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
                  {grup.sayfalar.map((sayfa) => (
                    <li key={sayfa.kimlik}>
                      <Link href={sayfa.href} style={{ ...metinStili, color: 'hsl(var(--action-link, var(--text-strong)))', textDecoration: 'underline' }}>
                        {sayfa.ad}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </Card>
          ))}
        </div>
      </div>
    </main>
  )
}
