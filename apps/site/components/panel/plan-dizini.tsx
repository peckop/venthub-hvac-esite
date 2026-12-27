import Link from 'next/link'
import { Card } from '@/components/ds/surface/Card'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { KURULU_SAYFALAR, panelAdresi, PLAN_YOLU } from '@/lib/panel/adres'
import { AYAR_SEKMELERI, AYARLAR_GENEL, DIZIN_SIRASI, PANEL_MENUSU, type PlanSayfaKimligi } from '@/lib/panel/modul-plan'
import { PlanSayfaKabi } from './plan-sayfa-kabi'

const metinStili = { fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))' } as const

interface DizinGrubu {
  readonly modulAdi: string
  readonly sayfalar: readonly { readonly kimlik: PlanSayfaKimligi; readonly ad: string; readonly href: string }[]
}

/**
 * Modül sırasıyla (prototip `MODULLER` dizi sırası, `DIZIN_SIRASI`), her modülün gerçek sayfası KURULMAMIŞ (iskelete düşen) maddeleri; hiç maddesi kalmayan modül
 * listelenmez (prototip PanelIskelet `dizin`: `yerT` yalnız iskelete düşen maddeleri toplar, boş grup süzülür). Ölçüt kodda: `KURULU_SAYFALAR`'da satırı yok.
 * Menüde satırı olmayan planlanan ayar sayfaları (Satış ayarları sekmeleri; Ayarlar şeridinin ilk grubu) kaybolmasın diye dizinde yer alır.
 */
function dizinGruplari(lang: Dil, ad: (anahtar: string) => string): DizinGrubu[] {
  const satir = (kimlik: PlanSayfaKimligi) => ({ kimlik, ad: ad(`pn.${kimlik}`), href: panelAdresi(lang, PLAN_YOLU, kimlik) })
  const kurulmamis = (kimlik: PlanSayfaKimligi) => KURULU_SAYFALAR[kimlik] === undefined
  const gruplar: DizinGrubu[] = DIZIN_SIRASI.map((kimlik) => {
    const modul = PANEL_MENUSU.find((m) => m.kimlik === kimlik)
    const menu = (modul?.gruplar ?? []).flatMap((g) => g.sayfalar)
    const sekmeler = menu.flatMap((k) => AYAR_SEKMELERI[k] ?? [])
    return { modulAdi: modul === undefined ? '' : ad(modul.ad), sayfalar: [...menu, ...sekmeler].filter(kurulmamis).map(satir) }
  })
  gruplar.push({ modulAdi: ad('pn.ayarlar'), sayfalar: AYARLAR_GENEL.filter(kurulmamis).map(satir) })
  return gruplar.filter((grup) => grup.sayfalar.length > 0)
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
    <PlanSayfaKabi baslik={ad('ik.dizin-baslik')} alt={ad('ik.dizin-alt')}>
      <p style={{ margin: 0, maxWidth: 'var(--kolon-genis)', ...metinStili }}>{ad('ik.dizin-not')}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 'var(--bosluk-12)' }}>
        {gruplar.map((grup) => (
          <Card key={grup.modulAdi}>
            <section aria-label={grup.modulAdi} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
              <b style={{ fontSize: 'var(--size-body)' }}>{grup.modulAdi}</b>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)' }}>
                {grup.sayfalar.map((sayfa) => (
                  <li key={sayfa.kimlik}>
                    <Link href={sayfa.href} style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--action-link, var(--text-strong)))', textDecoration: 'underline' }}>
                      {sayfa.ad}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </Card>
        ))}
      </div>
    </PlanSayfaKabi>
  )
}
