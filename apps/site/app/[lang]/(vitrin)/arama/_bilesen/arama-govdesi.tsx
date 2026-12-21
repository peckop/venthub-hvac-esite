import type { CSSProperties, ReactNode } from 'react'
import { guvenliAdres } from '@/components/ds/listing/guvenliAdres'
import { SeriesCard } from '@/components/ds/listing/SeriesCard'
import { MedyaImg } from '@/components/ds/photo/MedyaImg'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { AramaSonucu } from '@/lib/katalog/sayfa/arama'
import type { KategoriKarti } from '@/lib/katalog/sayfa/icerik'
import { kartMetniDilden, yerelAd } from '@/lib/katalog/sayfa/metin'
import { rotaAdresi } from '@/lib/rota'
import { SayfaKabi } from '../../[bolum]/_bilesen/liste-bolumleri'
import { MetinUst } from '../../[bolum]/_bilesen/metin-ust'

/**
 * Arama sonuç sayfasının gövdesi (URN-203 D2). SUNUCU bileşenidir: sonuç satırı düz veridir, sayfalama düz bağlantıdır (`?q=…&sayfa=n`,
 * betik gerekmez). Sıra prototipteki gibi: Doğrudan git → Seriler → Modeller (24/sayfa) → Sayfalar; boş grup çizilmez; sonuçsuzda
 * yazım ipucu, ürün grupları ve teklif bağlantısı. Metin sözlükten (kural 7), adresler rota tablosundan.
 */

const BOLUM: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }
const LISTE: CSSProperties = { listStyle: 'none', margin: 0, padding: 0 }
const SERI_IZGARASI: CSSProperties = {
  ...LISTE,
  display: 'grid',
  gap: 'var(--bosluk-16)',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))',
  alignItems: 'stretch',
}
const NOT: CSSProperties = { margin: 0, maxWidth: 760, fontSize: 'var(--size-body-small)', lineHeight: 1.5 }
const KUCUK: CSSProperties = { fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums' }
const BAGLANTI_SINIFI = 'text-primary-navy no-underline hover:underline focus-visible:underline'

/** `{ad}` yer tutucularını doldurur (sözlük değeri tek süslüdür). */
function doldur(sablon: string, degerler: Record<string, string | number>): string {
  let s = sablon
  for (const ad of Object.keys(degerler)) s = s.split(`{${ad}}`).join(String(degerler[ad]))
  return s
}

function Baslik({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} style={{ margin: 0, fontSize: 'var(--size-h3)' }}>
      {children}
    </h2>
  )
}

/** Sayfa numaraları: ilk, son ve geçerli ±1; aralarda boşluk varsa "…". */
function sayfaNumaralari(sayfa: number, sayi: number): (number | null)[] {
  const kume = [...new Set([1, sayi, sayfa - 1, sayfa, sayfa + 1].filter((k) => k >= 1 && k <= sayi))].sort((a, b) => a - b)
  const cikti: (number | null)[] = []
  kume.forEach((k, i) => {
    const onceki = kume[i - 1]
    if (onceki !== undefined && k - onceki > 1) cikti.push(null)
    cikti.push(k)
  })
  return cikti
}

const DUGME: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 'var(--hedef-min)',
  height: 'var(--hedef-min)',
  padding: '0 var(--bosluk-10)',
  borderRadius: 'var(--radius-dugme)',
  border: 'var(--cizgi-ince) solid hsl(var(--border-control))',
  background: 'hsl(var(--surface-card))',
  color: 'hsl(var(--text-strong))',
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
  textDecoration: 'none',
}
const DUGME_SECILI: CSSProperties = { ...DUGME, background: 'hsl(var(--primary-navy))', borderColor: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))' }
const DUGME_PASIF: CSSProperties = { ...DUGME, borderColor: 'hsl(var(--border-hairline))', color: 'hsl(var(--text-muted))' }

export function AramaGovdesi({ sonuc, dil, gruplar }: { sonuc: AramaSonucu; dil: Dil; gruplar: readonly KategoriKarti[] }) {
  const s = sozluk(dil)
  const yerel = yerelAd(dil)
  const nf = (n: number) => new Intl.NumberFormat(yerel).format(n)
  const aramaYolu = rotaAdresi('sabit', 'arama', dil)
  /** Aynı aramanın adresi (sayfa 1'de `sayfa` yazılmaz); arama sayfası rota tablosunda yoksa bağlantı verilmez. */
  const adres = (q: string, sayfa = 1): string | undefined => {
    if (aramaYolu === null) return undefined
    const p = new URLSearchParams({ q })
    if (sayfa > 1) p.set('sayfa', String(sayfa))
    return `${aramaYolu}?${p.toString()}`
  }

  const kisa = sonuc.durum === 'kisa'
  const yok = sonuc.durum === 'sonucsuz'
  const baslik = kisa ? s['ds.ne-ariyorsunuz'] : yok ? doldur(s['ds.arama-yok-baslik'], { q: sonuc.q }) : doldur(s['ds.arama-sonuc-baslik'], { q: sonuc.q })
  const alt = sonuc.durum === 'sonuc' ? doldur(s['ds.arama-sonuc-n'], { n: nf(sonuc.toplam) }) : undefined
  const bunuMuAdres = sonuc.bunuMu === null ? undefined : adres(sonuc.bunuMu.q)

  const sablonMetni = kartMetniDilden(dil)
  const modelBasligi = 'arama-modeller'
  const gorunenGruplar = gruplar.filter((g) => g.href !== undefined && (g.modelSayisi ?? 0) > 0)
  const teklifAdresi = rotaAdresi('sabit', 'teklif-iste', dil)

  return (
    <SayfaKabi tur="arama">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        <MetinUst
          baslik={baslik}
          alt={alt}
          konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['t.arama'].replace(/:\s*$/, '') }]}
          metin={{
            'tx.e_konumN': s['tx.e_konumN'],
            'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
            'ds.bolumler': s['ds.bolumler'],
            'ds.diger-n': s['ds.diger-n'],
          }}
        />
        {kisa ? <p style={NOT}>{s['ds.arama-en-az-2']}</p> : null}
        {sonuc.gevsek === null ? null : <p style={NOT}>{doldur(s['ds.arama-gevsek'], { q: sonuc.gevsek.q, q2: sonuc.gevsek.q2 })}</p>}
        {sonuc.bunuMu === null ? null : (
          <p style={NOT}>
            {bunuMuAdres === undefined ? (
              doldur(s['ds.arama-bunu-mu'], { ad: sonuc.bunuMu.ad })
            ) : (
              <a href={bunuMuAdres} className={BAGLANTI_SINIFI}>
                {doldur(s['ds.arama-bunu-mu'], { ad: sonuc.bunuMu.ad })}
              </a>
            )}
          </p>
        )}
      </div>

      {sonuc.dogrudan === null ? null : <DogrudanGit dogrudan={sonuc.dogrudan} etiket={s['ds.arama-dogrudan-git']} alt={doldur(s['ds.n-model-n-seri'], { s: nf(sonuc.dogrudan.seriSayisi), n: nf(sonuc.dogrudan.modelSayisi) })} />}

      {sonuc.seriler.length === 0 ? null : (
        <section aria-labelledby="arama-seriler" style={BOLUM}>
          <Baslik id="arama-seriler">{s['t.seriler']}</Baslik>
          <p style={{ ...NOT, ...KUCUK }}>{doldur(s['ds.arama-n-seri'], { n: nf(sonuc.seriler.length) })}</p>
          <ul style={SERI_IZGARASI}>
            {sonuc.seriler.map((seri) => (
              <li key={seri.slug}>
                <SeriesCard
                  seri={{ slug: seri.slug, ad: seri.ad, foto: seri.foto ?? null, modelSayisi: seri.modelSayisi, ...(seri.kisaAd === undefined ? {} : { kisaAd: seri.kisaAd }) }}
                  href={seri.href}
                  metin={sablonMetni}
                  dil={dil === 'tr' ? 'TR' : 'EN'}
                  yerel={yerel}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {sonuc.modelToplam === 0 ? null : (
        <section aria-labelledby={modelBasligi} style={BOLUM}>
          <Baslik id={modelBasligi}>{s['t.modeller']}</Baslik>
          <p style={{ ...NOT, ...KUCUK }}>{doldur(s['ds.arama-n-model'], { n: nf(sonuc.modelToplam) })}</p>
          <ul
            style={{
              ...LISTE,
              display: 'flex',
              flexDirection: 'column',
              background: 'hsl(var(--surface-card))',
              border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
              borderRadius: 'var(--bosluk-16)',
              overflow: 'hidden',
            }}
          >
            {sonuc.modeller.map((model) => (
              <li key={model.sku} style={{ borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
                <ModelSatiri ad={model.ad} href={model.href} alt={`${model.sku} · ${model.seriAd}`} />
              </li>
            ))}
          </ul>
          {sonuc.sayfaSayisi <= 1 ? null : (
            <nav aria-label={s['t.sayfalar']} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-6)' }}>
              <SayfaBagi etiket={s['ds.onceki-sayfa']} yazi="‹" href={sonuc.sayfa > 1 ? adres(sonuc.q, sonuc.sayfa - 1) : undefined} />
              {sayfaNumaralari(sonuc.sayfa, sonuc.sayfaSayisi).map((k, i) =>
                k === null ? (
                  <span key={`bosluk-${i}`} aria-hidden="true" style={{ minWidth: 'var(--simge-24)', textAlign: 'center' }}>
                    …
                  </span>
                ) : (
                  <a key={k} href={adres(sonuc.q, k)} aria-current={k === sonuc.sayfa ? 'page' : undefined} className="no-underline" style={k === sonuc.sayfa ? DUGME_SECILI : DUGME}>
                    {k}
                  </a>
                ),
              )}
              <SayfaBagi etiket={s['ds.sonraki-sayfa']} yazi="›" href={sonuc.sayfa < sonuc.sayfaSayisi ? adres(sonuc.q, sonuc.sayfa + 1) : undefined} />
            </nav>
          )}
        </section>
      )}

      {sonuc.sayfalar.length === 0 ? null : (
        <section aria-labelledby="arama-sayfalar" style={BOLUM}>
          <Baslik id="arama-sayfalar">{s['ds.arama-sayfalar']}</Baslik>
          <ul style={{ ...LISTE, display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
            {sonuc.sayfalar.map((sayfa) => (
              <li key={sayfa.href}>
                <a href={sayfa.href} className="no-underline" style={DUGME}>
                  {s[sayfa.anahtar]}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!yok ? null : (
        <section aria-labelledby="arama-yok" style={{ ...BOLUM, maxWidth: 760, gap: 'var(--bosluk-16)' }}>
          <p id="arama-yok" style={{ ...NOT, fontSize: 'var(--size-body)' }}>
            {s['ds.arama-yok-yazim']}
          </p>
          {gorunenGruplar.length === 0 ? null : (
            <div style={BOLUM}>
              <h2 style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>{s['ds.arama-yok-gruplar']}</h2>
              <ul style={{ ...LISTE, display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
                {gorunenGruplar.map((g) => (
                  <li key={g.slug}>
                    <a href={g.href} className="no-underline" style={DUGME}>
                      {g.ad}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {teklifAdresi === null ? (
            <p style={NOT}>{s['ds.arama-yok-teklif']}</p>
          ) : (
            <p style={NOT}>
              <a href={teklifAdresi} className={BAGLANTI_SINIFI}>
                {s['ds.arama-yok-teklif']}
              </a>
            </p>
          )}
        </section>
      )}
    </SayfaKabi>
  )
}

function DogrudanGit({ dogrudan, etiket, alt }: { dogrudan: NonNullable<AramaSonucu['dogrudan']>; etiket: string; alt: string }) {
  const foto = guvenliAdres(dogrudan.foto)
  const icerik = (
    <>
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 72, borderRadius: 'var(--bosluk-12)', background: 'hsl(var(--surface-subtle))', overflow: 'hidden' }}>
        {foto === undefined ? null : <MedyaImg src={foto} alt="" width={64} height={64} loading="lazy" style={{ display: 'block', maxWidth: '86%', maxHeight: '86%', objectFit: 'contain' }} />}
      </span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
        <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{etiket}</span>
        <b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h2-mobil)' }}>{dogrudan.ad}</b>
        <span style={{ ...KUCUK, color: 'hsl(var(--text-body))' }}>{alt}</span>
      </span>
      <span aria-hidden="true" style={{ fontSize: 'var(--size-h2-mobil)', color: 'hsl(var(--primary-navy))' }}>
        →
      </span>
    </>
  )
  const kutu: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: '88px minmax(0, 1fr) auto',
    gap: 'var(--bosluk-16)',
    alignItems: 'center',
    padding: 'var(--bosluk-12) var(--bosluk-16) var(--bosluk-12) var(--bosluk-12)',
    borderRadius: 'var(--bosluk-16)',
    background: 'hsl(var(--surface-card))',
    border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))',
    color: 'hsl(var(--text-strong))',
    textDecoration: 'none',
  }
  if (dogrudan.href === undefined) return <div style={kutu}>{icerik}</div>
  return (
    <a href={dogrudan.href} data-arama-dogrudan="" className="hover:bg-p2-tint focus-visible:bg-p2-tint" style={kutu}>
      {icerik}
    </a>
  )
}

function ModelSatiri({ ad, href, alt }: { ad: string; href: string | undefined; alt: string }) {
  const stil: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', padding: 'var(--bosluk-12) var(--bosluk-16)', color: 'hsl(var(--text-strong))', textDecoration: 'none' }
  const govde = (
    <>
      <b style={{ fontSize: 'var(--size-body)' }}>{ad}</b>
      <span style={{ ...KUCUK, color: 'hsl(var(--text-body))' }}>{alt}</span>
    </>
  )
  if (href === undefined) return <div style={stil}>{govde}</div>
  return (
    <a href={href} className="hover:bg-p2-tint focus-visible:bg-p2-tint" style={stil}>
      {govde}
    </a>
  )
}

function SayfaBagi({ etiket, yazi, href }: { etiket: string; yazi: string; href: string | undefined }) {
  if (href === undefined) {
    return (
      <span aria-label={etiket} aria-disabled="true" style={DUGME_PASIF}>
        {yazi}
      </span>
    )
  }
  return (
    <a href={href} aria-label={etiket} className="no-underline" style={DUGME}>
      {yazi}
    </a>
  )
}
