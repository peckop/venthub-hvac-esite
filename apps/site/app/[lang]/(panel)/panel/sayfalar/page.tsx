import { notFound } from 'next/navigation'

import { Button } from '@/components/ds/button/Button'
import { SayfaListesi } from '@/components/panel/sayfalar/sayfa-listesi'
import { dilMi } from '@/lib/dil'
import { sabitSayfalar } from '@/lib/panel/sayfalar/okuma'
import { panelKapisi } from '@/lib/yetki'
import { sayfaMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

/**
 * Panel › Mağaza › Sayfalar (TSR-261; şartname sartname-panelsayfa SY-1..SY-3, C bölümü; prototip panel-sayfa/PanelSayfa.dc.html liste kipi): SALT OKUNUR.
 * Kapı ilk satırda (page.test.tsx ölçer). Canlıda sayfa kayıt tablosu yok (25 Aralık ölçümü): liste sitenin kodda çizdiği sabit sayfalardır
 * (`lib/panel/sayfalar/okuma.ts`); veri tabanına istek atılmaz, yazma yok. Kayıtlı içerik varmış gibi gösterilmez: bir not bunu söyler; "Yeni sayfa",
 * Kaydet, Vazgeç ve düzenleme "Henüz açık değil" kalır (düzenleyici, künye ve bölümler kayıt tablosu gelince ayrı iştir).
 */
export default async function SayfalarSayfasi({ params }: { params: Promise<{ lang: string }> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const M = sayfaMetniDilden(lang)
  const HAD = M['pu.henuz-acik-degil'] ?? ''
  const satirlar = sabitSayfalar(lang, M)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{M['pn.sayfalar']}</h1>
          <p style={{ margin: 0 }}>{M['sy.alt-liste']}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <span role="status">{M['ma.kayitli']}</span>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M['ma.kaydet']}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {M['tm.vazgec']}
          </Button>
        </div>
      </header>
      <p data-kodda-not="">{M['sy.kodda-sayfalar']}</p>
      <SayfaListesi
        satirlar={satirlar}
        dil={lang}
        metin={{ ara: M['sy.ara'] ?? '', yeni: M['sy.yeni'] ?? '', yayinda: M['ic.d-yayinda'] ?? '', bos: M['sy.bos'] ?? '', acikDegil: HAD, baslik: M['pn.sayfalar'] ?? '' }}
      />
    </main>
  )
}
