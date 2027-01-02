import { Card } from '@/components/ds/surface/Card'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { kanalSimgesi, type KanalSimgeKimligi } from '@/components/ds/varlik/kanal-simge'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { dogrudanKanallar, firmaSatirlari, ILETISIM_KONULARI, kiraciIletisimi, type KiraciIletisimi } from '@/lib/iletisim/veri'
import { rotaAdresi } from '@/lib/rota'
import { IletisimKanalKarti } from './iletisim-kanal-karti'
import { IletisimKonulari } from './iletisim-konulari'
import { SAYFA_ICI_SINIFI, SAYFA_KABI_SINIFI, SAYFA_KABI_STILI } from './liste-bolumleri'
import { MetinUst } from './metin-ust'

/** Konu bölümünün sayfa içi adresi: kanal kartları veri yokken buraya iner (IL-9). */
const KONU_ADRESI = '#il-konu'

interface KanalKarti {
  id: KanalSimgeKimligi
  ad: string
  not: string | null
  href: string
  /** Gerçek dış adres (WhatsApp) yeni sekmede açılır. */
  dis: boolean
}

/**
 * İletişim (URN-240): `/tr/iletisim`, `/en/contact`. Prototip `templates/iletisim/Iletisim.dc.html` (sihirbaz hariç: prototipte
 * yalnız ayar anahtarıyla açılıyor, sayfada açan bir denetim yok). Konu satırları ilgili sayfaya gider. Doğrudan kanallar
 * veri yokken de çizilir (IL-9, OPS 22 Aralık): değer "—", numara uydurulmaz, kanal kartı dokununca konu bölümüne iner. Firma kartı
 * yalnız ünvan ya da adres varsa çizilir (OPS 24 Aralık, prototip).
 * SUNUCU bileşenidir; yalnız konu satırları istemcidir.
 */
export function iletisimGovdesi(dil: Dil, kiraci: KiraciIletisimi = kiraciIletisimi()) {
  const s = sozluk(dil)
  const konular = ILETISIM_KONULARI.filter((k) => k.hazir)
    .flatMap((k) => {
      const href = rotaAdresi('sabit', k.hedef, dil)
      return href === null ? [] : [{ baslik: s[k.baslik], alt: s[k.alt], sag: s[k.sag], href }]
    })
    .map((k, i) => ({ ...k, no: String(i + 1).padStart(2, '0') }))
  const dolu = dogrudanKanallar(kiraci)
  const wa = dolu.find((x) => x.id === 'whatsapp')
  const eposta = dolu.find((x) => x.id === 'eposta')
  const epostaMetin = eposta !== undefined && typeof eposta.not === 'object' && eposta.not !== null ? eposta.not.metin : '—'
  const kanallar: KanalKarti[] = [
    // Yanıt süresi beyanı yok: numara varken alt satır numaranın kendisi, yokken "Henüz açık değil" (OPS 26 Aralık).
    { id: 'whatsapp', ad: 'WhatsApp', not: wa !== undefined && typeof wa.not === 'object' && wa.not !== null ? wa.not.metin : s['sy.henuz-acik'], href: wa?.href ?? KONU_ADRESI, dis: wa !== undefined },
    // "Beni arayın": prototipte geri arama panelini açar (IL-8, TSR-155); panel kabukta yoksa bağlantı yedeği konu bölümüne iner.
    { id: 'telefon', ad: s['ds.beni-arayin'], not: s['ds.beni-arayin-alt'], href: KONU_ADRESI, dis: false },
    { id: 'eposta', ad: s['ds.ulas-eposta'], not: epostaMetin, href: eposta?.href ?? KONU_ADRESI, dis: false },
  ]
  // Prototip Iletisim.dc.html:31, :122: firma kartı yalnız ünvan ya da adres doluysa, satırlar yalnız değeri olanlarla çizilir (OPS 24 Aralık).
  const firma = firmaSatirlari(kiraci)
  return (
    <main id="icerik" data-tur="iletisim" className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
      {/* IL-2 (TSR-154): prototip bölüm boşluğu masaüstünde 40, telefonda 26 */}
      <div className={`${SAYFA_ICI_SINIFI} gap-bosluk-26 md:gap-bosluk-40`} style={{ color: 'hsl(var(--text-strong))' }}>
        <MetinUst
          baslik={s['tx.e_iletisim']}
          alt={s['ds.il-lead']}
          konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['tx.e_iletisim'] }]}
          metin={{
            'tx.e_konumN': s['tx.e_konumN'],
            'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
            'ds.bolumler': s['ds.bolumler'],
            'ds.diger-n': s['ds.diger-n'],
          }}
        />
        <section aria-label={s['ds.il-hizli']} data-il="kanal" className="flex flex-col gap-bosluk-16">
          <SectionHeading baslik={s['ds.il-hizli']} alt={s['ds.il-hizli-alt']} />
          <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-iletisim-kanal)', gap: 'var(--bosluk-12)' }}>
            {kanallar.map((k) => (
              <IletisimKanalKarti key={k.id} href={k.href} geriArama={k.id === 'telefon'} dis={k.dis}>
                <span className="flex items-center gap-bosluk-16" style={{ minHeight: 'var(--hedef-min)' }}>
                  <span
                    aria-hidden="true"
                    className="flex items-center justify-center"
                    style={{ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', borderRadius: 'var(--radius-hap)', background: 'hsl(var(--p2-tint))' }}
                  >
                    <img src={kanalSimgesi(k.id)} alt="" width={24} height={24} style={{ display: 'block', width: 'var(--bosluk-24)', height: 'var(--bosluk-24)' }} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-bosluk-2">
                    <span style={{ fontSize: 'var(--size-body)', fontWeight: 700 }}>{k.ad}</span>
                    {k.not === null ? null : (
                      <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.45, color: 'hsl(var(--text-body))', overflowWrap: 'anywhere' }}>{k.not}</span>
                    )}
                  </span>
                  <span aria-hidden="true" style={{ flex: 'none', color: 'hsl(var(--primary-navy))', fontWeight: 700 }}>→</span>
                </span>
              </IletisimKanalKarti>
            ))}
          </div>
        </section>
        <section id="il-konu" aria-label={s['ds.il-konu']} className="flex flex-col gap-bosluk-16" style={{ scrollMarginTop: 'var(--capa-pay)' }}>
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
