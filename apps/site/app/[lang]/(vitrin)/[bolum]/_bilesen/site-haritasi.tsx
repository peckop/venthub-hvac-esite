import type { CSSProperties } from 'react'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { katalogHazirMi } from '@/lib/katalog/sayfa/hazirlik'
import { KATALOG_HAZIRLIGI, LISTE_YUKLEYICILERI } from '@/lib/katalog/sayfa/yukleyiciler'
import { rotaAdresi } from '@/lib/rota'
import { siteHaritasiBolumleri, siteHaritasiGruplari, type HaritaBaglantisi, type HaritaGrubu } from '@/lib/site-haritasi/icerik'
import { siteHaritasiSerileriYukle } from '@/lib/site-haritasi/veri'
import { SAYFA_ICI_SINIFI, SAYFA_KABI_SINIFI, SAYFA_KABI_STILI } from './liste-bolumleri'
import { SiteHaritasiUst } from './site-haritasi-ust'

/**
 * Site haritası sayfası (URN-242): `/tr/site-haritasi`, `/en/sitemap`. Prototip `templates/site-haritasi/SiteHaritasi.dc.html`
 * (yerleşim, ölçüler ve sıra oradan). SUNUCU bileşenidir. Katalog ağacı `kategoriAgaciYukle` + `siteHaritasiSerileriYukle`
 * (etiketli, rendering-cache-standard §1); kaynak, şirket ve yasal satırları rota tablosundan.
 */

const IZGARA: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))',
  gap: 'var(--bosluk-16)',
}
const KART: CSSProperties = {
  padding: 'var(--bosluk-18) var(--bosluk-20)',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  borderRadius: 'var(--bosluk-16)',
}
const BOLUM_BASLIGI: CSSProperties = { margin: 0, fontSize: 'var(--size-h3)', fontWeight: 700, lineHeight: 1.3 }
const SATIR: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)' }
const KUCUK: CSSProperties = { fontSize: 'var(--size-body-small)' }
const BAGLANTI_SINIFI = 'text-primary-navy no-underline hover:underline'

/** Bağlantı; adresi olmayan kayıt aynı görünümde düz metindir. */
function Ad({ ad, href, style, sinif = BAGLANTI_SINIFI }: { ad: string; href?: string; style?: CSSProperties; sinif?: string }) {
  if (href === undefined) return <span style={style}>{ad}</span>
  return (
    <a href={href} className={sinif} style={style}>
      {ad}
    </a>
  )
}

function Seriler({ seriler }: { seriler: readonly HaritaBaglantisi[] }) {
  if (seriler.length === 0) return null
  return (
    <p
      className="m-0 flex flex-wrap text-text-body"
      style={{ ...KUCUK, gap: '0 var(--bosluk-12)', lineHeight: 1.6 }}
    >
      {seriler.map((s) => (
        <Ad key={s.id} ad={s.ad} href={s.href} sinif="text-text-body no-underline hover:underline" />
      ))}
    </p>
  )
}

function Grup({ grup }: { grup: HaritaGrubu }) {
  return (
    <article data-sh-grup={grup.id} className="flex flex-col gap-bosluk-10" style={KART}>
      <h3 style={{ margin: 0, fontSize: 'var(--size-body)', fontWeight: 700, lineHeight: 1.35 }}>
        <Ad ad={grup.ad} href={grup.href} style={{ ...SATIR, fontWeight: 700 }} />
      </h3>
      <ul className="m-0 flex list-none flex-col gap-bosluk-8 p-0">
        {grup.turler.map((tur) => (
          <li
            key={tur.id}
            data-derinlik={tur.derinlik}
            className="flex flex-col gap-bosluk-4"
            style={tur.derinlik === 0 ? undefined : { paddingLeft: `var(--bosluk-${tur.derinlik * 12}, ${tur.derinlik * 12}px)` }}
          >
            <Ad ad={tur.ad} href={tur.href} style={{ ...SATIR, ...KUCUK, fontWeight: 600 }} />
            <Seriler seriler={tur.seriler} />
          </li>
        ))}
      </ul>
    </article>
  )
}

async function katalogGruplari(dil: Dil): Promise<HaritaGrubu[]> {
  // Derleme anında katalog okunamıyorsa sayfa ağaçsız üretilir (ana sayfayla aynı kapı); çalışma zamanında hata yükselir.
  const derleme = process.env.NEXT_PHASE === 'phase-production-build'
  if (derleme && !(await katalogHazirMi(KATALOG_HAZIRLIGI))) return []
  const [agac, seriler] = await Promise.all([LISTE_YUKLEYICILERI.kategoriAgaci(), siteHaritasiSerileriYukle()])
  return siteHaritasiGruplari(agac, seriler, dil)
}

/** Sayfanın gövdesi; rota bunu `await` eder (veri sayfa modülünün dışında, tek yerde okunur). */
export async function siteHaritasiGovdesi(dil: Dil) {
  const s = sozluk(dil)
  const gruplar = await katalogGruplari(dil)
  const urunler = rotaAdresi('kok', 'urunler', dil) ?? undefined
  return (
    <main id="icerik" data-tur="site-haritasi" className={SAYFA_KABI_SINIFI} style={SAYFA_KABI_STILI}>
      <div className={SAYFA_ICI_SINIFI} style={{ gap: 'var(--bosluk-32)', color: 'hsl(var(--text-strong))' }}>
        <SiteHaritasiUst
          baslik={s['f.harita']}
          alt={s['sh.alt']}
          anaSayfa={{ ad: s['tx.e_anasayfa'], href: `/${dil}` }}
          metin={{
            'tx.e_konumN': s['tx.e_konumN'],
            'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
            'ds.bolumler': s['ds.bolumler'],
            'ds.diger-n': s['ds.diger-n'],
          }}
        />
        {gruplar.length === 0 ? null : (
          <section data-sh-bolum="urunler" aria-labelledby="sh-urunler" className="flex flex-col gap-bosluk-16">
            <h2 id="sh-urunler" style={BOLUM_BASLIGI}>
              <Ad ad={s['f.urunler']} href={urunler} style={SATIR} />
            </h2>
            <div style={IZGARA}>
              {gruplar.map((grup) => (
                <Grup key={grup.id} grup={grup} />
              ))}
            </div>
          </section>
        )}
        <div style={IZGARA}>
          {siteHaritasiBolumleri(dil).map((bolum) => (
            <section key={bolum.id} data-sh-bolum={bolum.id} className="flex flex-col gap-bosluk-10">
              <h2 style={BOLUM_BASLIGI}>{bolum.ad}</h2>
              <ul className="m-0 flex list-none flex-col p-0">
                {bolum.baglantilar.map((b) => (
                  <li key={b.id}>
                    <Ad ad={b.ad} href={b.href} style={{ ...SATIR, ...KUCUK }} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}
