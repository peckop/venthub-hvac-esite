import { Card } from '@/components/ds/surface/Card'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { dogrudanKanallar, firmaSatirlari, ILETISIM_KONULARI, kiraciIletisimi, type KiraciIletisimi } from '@/lib/iletisim/veri'
import { rotaAdresi } from '@/lib/rota'
import { IletisimKonulari } from './iletisim-konulari'
import { SAYFA_ICI_SINIFI, SAYFA_KABI_SINIFI } from './liste-bolumleri'
import { MetinUst } from './metin-ust'

/**
 * İletişim (URN-240): `/tr/iletisim`, `/en/contact`. Prototip `templates/iletisim/Iletisim.dc.html` (sihirbaz hariç: prototipte
 * yalnız ayar anahtarıyla açılıyor, sayfada açan bir denetim yok). Konu satırları ilgili sayfaya gider; doğrudan kanallar ve firma
 * kartı yalnız kiracı bilgisi varsa çizilir. SUNUCU bileşenidir; yalnız konu satırları istemcidir.
 */
export function iletisimGovdesi(dil: Dil, kiraci: KiraciIletisimi = kiraciIletisimi()) {
  const s = sozluk(dil)
  const konular = ILETISIM_KONULARI.filter((k) => k.hazir)
    .flatMap((k) => {
      const href = rotaAdresi('sabit', k.hedef, dil)
      return href === null ? [] : [{ baslik: s[k.baslik], alt: s[k.alt], sag: s[k.sag], href }]
    })
    .map((k, i) => ({ ...k, no: String(i + 1).padStart(2, '0') }))
  const kanallar = dogrudanKanallar(kiraci)
  const firma = firmaSatirlari(kiraci)
  const yaz = (x: (typeof kanallar)[number]['ad']): string => (typeof x === 'object' ? x.metin : s[x])
  return (
    <main id="icerik" data-tur="iletisim" className={SAYFA_KABI_SINIFI}>
      {/* IL-2 (TSR-154): prototip bölüm boşluğu masaüstünde 40, telefonda 26 */}
      <div className={`${SAYFA_ICI_SINIFI} gap-bosluk-26 md:gap-bosluk-40`} style={{ color: 'hsl(var(--text-strong))' }}>
        <MetinUst
          baslik={s['tx.e_iletisim']}
          alt={kanallar.length === 0 ? s['ds.il-konu-alt'] : s['ds.il-lead']}
          konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['tx.e_iletisim'] }]}
          metin={{
            'tx.e_konumN': s['tx.e_konumN'],
            'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
            'ds.bolumler': s['ds.bolumler'],
            'ds.diger-n': s['ds.diger-n'],
          }}
        />
        {kanallar.length === 0 ? null : (
          <section aria-label={s['ds.il-hizli']} data-il="kanal" className="flex flex-col gap-bosluk-16">
            <SectionHeading baslik={s['ds.il-hizli']} />
            <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-iletisim-kanal)', gap: 'var(--bosluk-12)' }}>
              {kanallar.map((k) => (
                <Card key={k.id} href={k.href} dolgu="var(--bosluk-20)" style={{ height: '100%' }} {...(k.id === 'whatsapp' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                  <span className="flex items-center gap-bosluk-16" style={{ minHeight: 'var(--hedef-min)' }}>
                    <span className="flex min-w-0 flex-1 flex-col gap-bosluk-2">
                      <span style={{ fontSize: 'var(--size-body)', fontWeight: 700 }}>{yaz(k.ad)}</span>
                      {k.not === null ? null : (
                        <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.45, color: 'hsl(var(--text-body))', overflowWrap: 'anywhere' }}>{yaz(k.not)}</span>
                      )}
                    </span>
                    <span aria-hidden="true" style={{ flex: 'none', color: 'hsl(var(--primary-navy))', fontWeight: 700 }}>→</span>
                  </span>
                </Card>
              ))}
            </div>
          </section>
        )}
        <section aria-label={s['ds.il-konu']} className="flex flex-col gap-bosluk-16">
          <SectionHeading baslik={s['ds.il-konu']} alt={s['ds.il-konu-alt']} />
          <IletisimKonulari baslik={s['ds.il-konu']} konular={konular} />
        </section>
        {firma.length === 0 ? null : (
          <Card data-il="firma">
            <SectionHeading seviye={3} baslik={s['ds.il-firma']} />
            <dl
              className="m-0"
              style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-yazi-etiket)', gap: 'var(--bosluk-8) var(--bosluk-16)', fontSize: 'var(--size-body-small)', lineHeight: 1.5 }}
            >
              {firma.map((f) => (
                <div key={f.etiket} style={{ display: 'contents' }}>
                  <dt style={{ color: 'hsl(var(--text-body))' }}>{s[f.etiket]}</dt>
                  <dd className="m-0">{f.deger}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}
      </div>
    </main>
  )
}
