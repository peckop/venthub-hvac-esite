import { notFound, redirect } from 'next/navigation'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Card } from '@/components/ds/surface/Card'
import { sozluk } from '@/i18n'
import { dilMi } from '@/lib/dil'
import { KURULU_SAYFALAR, panelAdresi, planSayfasiMi } from '@/lib/panel/adres'
import { MODUL_PLANI, PANEL_MENUSU, PLAN_SAYFALARI, type ModulPlani, type PlanKarti } from '@/lib/panel/modul-plan'
import { panelKapisi } from '@/lib/yetki'

export const dynamic = 'force-dynamic'

const doldur = (sablon: string, degerler: Readonly<Record<string, string>>) =>
  sablon.replace(/\{(\w+)\}/g, (parca, ad: string) => (Object.hasOwn(degerler, ad) ? (degerler[ad] ?? parca) : parca))

const metinStili = { fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))' } as const

/** Planı olan modülün kayıtı; planı olmayan Mağaza (`site-siparisler`) için `undefined`. */
const modulPlani = (kimlik: string): ModulPlani | undefined =>
  Object.hasOwn(MODUL_PLANI, kimlik) ? MODUL_PLANI[kimlik as keyof typeof MODUL_PLANI] : undefined

/** PI-5: sayfanın ilgili kartı planda varsa yalnız o; yoksa modülün bütün kartları. Maddesi olmayan kart çizilmez (PI-4). */
function gosterilecekKartlar(kartlar: readonly PlanKarti[], ilgili: string | null): { kartlar: PlanKarti[]; ilgiliVar: boolean } {
  const dolu = kartlar.filter((k) => k.maddeler.length > 0)
  const secilen = ilgili === null ? [] : dolu.filter((k) => k.baslik === ilgili)
  return secilen.length > 0 ? { kartlar: secilen, ilgiliVar: true } : { kartlar: dolu, ilgiliVar: false }
}

/**
 * Panel › Planlanan sayfa iskeleti (TSR-257; şartname PanelIskelet PI-1..8, PM-1..3): henüz kurulmamış her menü sayfasının
 * adresi. Modül ve sayfa adı, kurulacağı adım, planlanan kapsam kartları ve bağlı modüller; salt okunur, veri yok (Supabase
 * kullanılmaz). PI-7: bilinmeyen kimlik panel girişine yönlenir. PM-3: gerçek sayfası kurulmuş kimlik o sayfaya yönlenir.
 * Kapı ilk satırda (kaynak-kapisi.test.ts).
 */
export default async function PlanSayfasi({ params }: { params: Promise<{ lang: string; kimlik: string }> }) {
  await panelKapisi()
  const { lang, kimlik } = await params
  if (!dilMi(lang)) notFound()
  if (!planSayfasiMi(kimlik)) redirect(panelAdresi(lang))
  const kurulu = KURULU_SAYFALAR[kimlik]
  if (kurulu !== undefined) redirect(panelAdresi(lang, kurulu))

  const metin: Readonly<Record<string, string>> = sozluk(lang)
  const ad = (anahtar: string) => metin[anahtar] ?? anahtar
  const sayfa = PLAN_SAYFALARI[kimlik]
  const plan = modulPlani(sayfa.modul)
  const menuModulu = PANEL_MENUSU.find((m) => m.kimlik === sayfa.modul)
  const modulAdi = menuModulu === undefined ? '' : ad(menuModulu.ad)
  const sayfaAdi = ad(`pn.${kimlik}`)
  const { kartlar, ilgiliVar } = gosterilecekKartlar(plan?.kartlar ?? [], sayfa.ilgili)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', padding: 'var(--bosluk-16)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', maxWidth: 'var(--bolum-sutun)' }}>
        <header style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
          <nav aria-label={ad('tx.e_konumN')}>
            <ol style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-6)', margin: 0, padding: 0, listStyle: 'none', ...metinStili }}>
              <li>{modulAdi}</li>
              <li aria-hidden="true">›</li>
              <li aria-current="page">{sayfaAdi}</li>
            </ol>
          </nav>
          <h1 style={{ margin: 0 }}>{sayfaAdi}</h1>
          <p style={{ margin: 0, ...metinStili }}>{doldur(ad('ik.alt'), { m: modulAdi })}</p>
        </header>

        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
            <b style={{ fontSize: 'var(--size-body)' }}>{doldur(ad('ik.adim'), { a: plan?.adim ?? '—' })}</b>
            {plan === undefined ? null : <span style={metinStili}>{plan.ozet}</span>}
          </div>
        </Card>

        {kartlar.length === 0 ? null : (
          <section aria-labelledby="plan-kapsam" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
            <SectionHeading id="plan-kapsam" baslik={ad('ik.kapsam')} alt={doldur(ad(ilgiliVar ? 'ik.kapsam-alt' : 'ik.kapsam-modul'), { m: modulAdi })} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 'var(--bosluk-12)' }}>
              {kartlar.map((kart) => (
                <Card key={kart.baslik}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
                    <b style={{ fontSize: 'var(--size-body-small)' }}>{kart.baslik}</b>
                    <ul style={{ margin: 0, paddingLeft: 'var(--bosluk-18)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
                      {kart.maddeler.map((madde) => (
                        <li key={madde} style={{ ...metinStili, lineHeight: 1.45 }}>
                          {madde}
                        </li>
                      ))}
                    </ul>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="plan-bag" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
          <SectionHeading id="plan-bag" baslik={ad('ik.bag')} />
          <p style={{ margin: 0, ...metinStili }}>{plan?.bag ?? '—'}</p>
        </section>
      </div>
    </main>
  )
}
