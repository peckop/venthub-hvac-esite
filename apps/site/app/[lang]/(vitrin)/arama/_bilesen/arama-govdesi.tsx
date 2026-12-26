import type { CSSProperties, ReactNode } from 'react'
import { guvenliAdres } from '@/components/ds/listing/guvenliAdres'
import { SeriesCard } from '@/components/ds/listing/SeriesCard'
import { MedyaImg } from '@/components/ds/photo/MedyaImg'
import { Chip } from '@/components/ds/surface/Chip'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import type { AramaCipi, AramaSonucu } from '@/lib/katalog/sayfa/arama'
import { filtreMetniDilden, modelSatiriMetniDilden } from '@/lib/katalog/sayfa/arama-metin'
import type { KategoriKarti } from '@/lib/katalog/sayfa/icerik'
import { kartMetniDilden, yerelAd } from '@/lib/katalog/sayfa/metin'
import { rotaAdresi } from '@/lib/rota'
import { SayfaKabi } from '../../[bolum]/_bilesen/liste-bolumleri'
import { MetinUst } from '../../[bolum]/_bilesen/metin-ust'
import { FiltrePaneli, type SuzgecCipi } from './filtre-paneli'
import { ModelSatiri } from './model-satiri'
import { Sayfalama } from './sayfalama'

/**
 * Arama sonuç sayfasının gövdesi (URN-203 D2, şartname AR-1..38 URUN satırları). SUNUCU bileşenidir; istemci uçları yalnız süzgeç çipleri
 * (`FiltrePaneli`) ve model satırı (`ModelSatiri`: teklif listesi ve kıyas kabuk bağlamından). Sıra prototipteki gibi: Doğrudan git →
 * Seriler → Modeller (24/sayfa) → Sayfalar; boş grup çizilmez. Durumlar: `bos` yalnız H1 "Ne arıyorsunuz?" (AR-29); tek harfli sorgu
 * ve sonuç yok aynı sonuçsuz ekranıdır (AR-30, AR-28). Metin sözlükten (kural 7), adresler rota tablosundan.
 */

const BOLUM: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }
/** AR-15/18 (prototip `Arama.dc.html:16,20,21,22`): Modeller ve Sayfalar bölümlerinde başlık ile gövde arası 10 px (Seriler 12). */
const BOLUM_DAR: CSSProperties = { ...BOLUM, gap: 'var(--bosluk-10)' }
/** AR-15: sayfanın bölümleri (başlık bloğu, süzgeç, doğrudan git, seriler, modeller, sayfalar) 24 px aralıkla tek sütundur; kabın 30 px bloğu değil. */
const ARAMA_SUTUNU: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', minWidth: 0 }
/** AR-15: başlık bloğu (kırıntı + h1 + sayaç + notlar) 760 px'le sınırlı, öğeler 8 px aralıkla (prototip `Arama.dc.html:17`). */
const BASLIK_BLOGU: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', maxWidth: 760 }
/** AR-15: sonuç sayacı prototipte satır yüksekliği normal (21 px), `PageTitle` altı 24,8 px değil. */
const SAYAC: CSSProperties = { fontSize: 'var(--size-body)', lineHeight: 'normal', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }
/** AR-18/19: model satırları bordürlü tek kapsayıcıda bitişik durur (köşe 16, satırlar arası boşluk yok; prototip `Arama.dc.html:21`). */
const MODEL_KAPSAYICISI: CSSProperties = {
  ...{ listStyle: 'none', margin: 0, padding: 0 },
  display: 'flex',
  flexDirection: 'column',
  borderRadius: 'var(--bosluk-16)',
  background: 'hsl(var(--surface-card))',
  border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))',
  overflow: 'hidden',
}
const LISTE: CSSProperties = { listStyle: 'none', margin: 0, padding: 0 }
const NOT: CSSProperties = { margin: 0, maxWidth: 760, fontSize: 'var(--size-body-small)', lineHeight: 1.5 }
const KUCUK: CSSProperties = { fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums' }
const BASLIK_SATIRI: CSSProperties = { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-4) var(--bosluk-16)' }
const BAGLANTI_SINIFI = 'text-primary-navy no-underline hover:underline focus-visible:underline'
/** AR-16: telefonda 2 sütun (boşluk 10), masaüstünde 1280'den 6 sütun (boşluk 14); `md` altı ve üstü sınıfla, satır içi `display` yok. */
const SERI_IZGARASI_SINIFI = 'grid grid-cols-2 items-stretch gap-bosluk-10 md:grid-cols-3 md:gap-bosluk-14 xl:grid-cols-6'

/** `{ad}` yer tutucularını doldurur (sözlük değeri tek süslüdür). */
function doldur(sablon: string, degerler: Record<string, string | number>): string {
  let s = sablon
  for (const ad of Object.keys(degerler)) s = s.split(`{${ad}}`).join(String(degerler[ad]))
  return s
}

/** AR-15/18: sağdaki sayı YALNIZ sayıdır ("Ürünler 4", "Modeller 1"); prototip `SectionHeading sag={nf(n)}` çizer, sözcük eklemez. */
function BolumBasligi({ id, children, sayi }: { id: string; children: ReactNode; sayi: string }) {
  return (
    <div style={BASLIK_SATIRI}>
      <h2
        id={id}
        style={{
          margin: 0,
          fontFamily: 'var(--font-baslik)',
          fontSize: 'var(--size-h2)',
          fontWeight: 'var(--weight-h1)',
          letterSpacing: '-0.02em',
          lineHeight: 1.2,
          color: 'hsl(var(--text-strong))',
        }}
      >
        {children}
      </h2>
      <span style={{ ...KUCUK, color: 'hsl(var(--text-body))' }}>{sayi}</span>
    </div>
  )
}

/**
 * Bağlantı düğmesi (Sayfalar grubu AR-27 ve sonuçsuz ekranın teklif CTA'sı AR-28): boy `--dugme-boy` (masaüstü 48, mobil 44).
 * Öneri çipleri (AR-28) bu sabiti kullanmaz: DS `Chip` (36 görünen boy, 14 yazı) çizilir.
 */
const DUGME: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  minWidth: 'var(--hedef-min)',
  minHeight: 'var(--dugme-boy)',
  maxWidth: '100%',
  padding: 'var(--bosluk-6) var(--bosluk-14)',
  borderRadius: 'var(--radius-dugme)',
  border: 'var(--cizgi-ince) solid hsl(var(--border-control))',
  background: 'hsl(var(--surface-card))',
  color: 'hsl(var(--text-strong))',
  fontWeight: 600,
  textDecoration: 'none',
}

export function AramaGovdesi({ sonuc, dil, gruplar }: { sonuc: AramaSonucu; dil: Dil; gruplar: readonly KategoriKarti[] }) {
  const s = sozluk(dil)
  const yerel = yerelAd(dil)
  const nf = (n: number) => new Intl.NumberFormat(yerel).format(n)
  const aramaYolu = rotaAdresi('sabit', 'arama', dil)
  /**
   * Aynı aramanın adresi (AR-26: sayfa adrese yazılır; sayfa 1'de yazılmaz). `tur` ve `marka` verilmezse geçerli seçim korunur;
   * `null` o süzgeci kaldırır. Arama sayfası rota tablosunda yoksa bağlantı verilmez.
   */
  const adres = (o: { q?: string; sayfa?: number; tur?: string | null; marka?: string | null } = {}): string | undefined => {
    if (aramaYolu === null) return undefined
    const p = new URLSearchParams({ q: o.q ?? sonuc.q })
    const tur = o.tur === undefined ? sonuc.tur : o.tur
    const marka = o.marka === undefined ? sonuc.marka : o.marka
    if (tur !== null) p.set('tur', tur)
    if (marka !== null) p.set('marka', marka)
    if ((o.sayfa ?? 1) > 1) p.set('sayfa', String(o.sayfa))
    return `${aramaYolu}?${p.toString()}`
  }

  const bos = sonuc.durum === 'bos'
  const yok = sonuc.durum === 'sonucsuz'
  const baslik = bos ? s['ds.ne-ariyorsunuz'] : yok ? doldur(s['ds.arama-yok-baslik'], { q: sonuc.q }) : doldur(s['ds.arama-sonuc-baslik'], { q: sonuc.q })
  const alt = sonuc.durum === 'sonuc' ? doldur(s['ds.arama-sonuc-n'], { n: nf(sonuc.toplam) }) : undefined

  if (bos) {
    return (
      <SayfaKabi tur="arama">
        <div style={BASLIK_BLOGU}>
          <MetinUst
            baslik={baslik}
            konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['t.arama'].replace(/:\s*$/, '') }]}
            metin={{
              'tx.e_konumN': s['tx.e_konumN'],
              'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
              'ds.bolumler': s['ds.bolumler'],
              'ds.diger-n': s['ds.diger-n'],
            }}
          />
        </div>
      </SayfaKabi>
    )
  }

  const bunuMuAdres = sonuc.bunuMu === null ? undefined : adres({ q: sonuc.bunuMu.q, tur: null, marka: null })
  const sablonMetni = kartMetniDilden(dil)
  const satirMetni = modelSatiriMetniDilden(dil)
  const modelBasligi = 'arama-modeller'
  const gorunenGruplar = gruplar.filter((g) => g.href !== undefined && (g.modelSayisi ?? 0) > 0)
  const teklifAdresi = rotaAdresi('sabit', 'teklif-iste', dil)

  // Süzgeç çipleri: her çip kendi adresine gider (seçiliyse seçimi kaldırır); adres yoksa panel çizilmez.
  const cip = (c: AramaCipi, alan: 'tur' | 'marka'): SuzgecCipi | null => {
    const secim = c.secili ? null : c.deger
    const href = alan === 'tur' ? adres({ tur: secim }) : adres({ marka: secim })
    return href === undefined ? null : { deger: c.deger, ad: c.ad, sayi: c.sayi, secili: c.secili, href }
  }
  const cipler = (liste: readonly AramaCipi[], alan: 'tur' | 'marka'): SuzgecCipi[] => liste.flatMap((c) => cip(c, alan) ?? [])
  const turCipleri = cipler(sonuc.suzgec.turler, 'tur')
  const markaCipleri = cipler(sonuc.suzgec.markalar, 'marka')
  const temizleAdresi = sonuc.tur === null && sonuc.marka === null ? null : (adres({ tur: null, marka: null }) ?? null)

  return (
    <SayfaKabi tur="arama">
      <div style={ARAMA_SUTUNU}>
      <div style={BASLIK_BLOGU}>
        <MetinUst
          baslik={baslik}
          konum={[{ ad: s['tx.e_anasayfa'], href: `/${dil}` }, { ad: s['t.arama'].replace(/:\s*$/, '') }]}
          metin={{
            'tx.e_konumN': s['tx.e_konumN'],
            'ds.konum-gizli-seviyeler': s['ds.konum-gizli-seviyeler'],
            'ds.bolumler': s['ds.bolumler'],
            'ds.diger-n': s['ds.diger-n'],
          }}
        />
        {alt === undefined ? null : <p style={{ margin: 0, ...SAYAC }}>{alt}</p>}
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

      {yok ? null : <FiltrePaneli turler={turCipleri} markalar={markaCipleri} temizleAdresi={temizleAdresi} sonucSayisi={sonuc.toplam} metin={filtreMetniDilden(dil)} />}

      {sonuc.dogrudan === null ? null : <DogrudanGit dogrudan={sonuc.dogrudan} etiket={s['ds.arama-dogrudan-git']} alt={doldur(s['ds.n-model-n-seri'], { s: nf(sonuc.dogrudan.seriSayisi), n: nf(sonuc.dogrudan.modelSayisi) })} />}

      {sonuc.seriler.length === 0 ? null : (
        <section aria-labelledby="arama-seriler" style={BOLUM}>
          <BolumBasligi id="arama-seriler" sayi={nf(sonuc.seriler.length)}>
            {s['t.seriler']}
          </BolumBasligi>
          <ul style={LISTE} className={SERI_IZGARASI_SINIFI}>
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
        <section aria-labelledby={modelBasligi} style={BOLUM_DAR}>
          <BolumBasligi id={modelBasligi} sayi={nf(sonuc.modelToplam)}>
            {s['t.modeller']}
          </BolumBasligi>
          <ul style={MODEL_KAPSAYICISI}>
            {sonuc.modeller.map((model) => (
              <li key={model.sku}>
                <ModelSatiri model={model} metin={satirMetni} yerel={yerel} />
              </li>
            ))}
          </ul>
          <Sayfalama
            sayfa={sonuc.sayfa}
            sayfaSayisi={sonuc.sayfaSayisi}
            adres={(n) => adres({ sayfa: n })}
            metin={{ sayfalar: s['t.sayfalar'], onceki: s['ds.onceki-sayfa'], sonraki: s['ds.sonraki-sayfa'], sayfaN: s['ds.sayfa-n'] }}
          />
        </section>
      )}

      {sonuc.sayfalar.length === 0 ? null : (
        <section aria-labelledby="arama-sayfalar" style={BOLUM_DAR}>
          <h2 id="arama-sayfalar" style={{ margin: 0, fontSize: 'var(--size-h3)' }}>
            {s['ds.arama-sayfalar']}
          </h2>
          <ul style={{ ...LISTE, display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
            {sonuc.sayfalar.map((sayfa) => (
              <li key={sayfa.anahtar}>
                <a href={sayfa.href} className="no-underline" style={DUGME}>
                  {s[sayfa.anahtar]} <span aria-hidden="true">→</span>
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
            // AR-28: prototipte etiket düz metindir (`span`, 600, boşluk 10), başlık değildir; ikinci bir `h2` çizilmez.
            <div style={{ ...BOLUM, gap: 'var(--bosluk-10)' }}>
              <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600 }}>{s['ds.arama-yok-gruplar']}</span>
              <ul style={{ ...LISTE, display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
                {gorunenGruplar.map((g) => (
                  <li key={g.slug}>
                    <Chip href={g.href}>{g.ad}</Chip>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* AR-28: teklif bağlantısı düğme biçimindedir ve SARILIR (`nowrap` yok, `maxWidth` kabın genişliği): 375'te taşmaz, metin kesilmez. */}
          {teklifAdresi === null ? (
            <p style={NOT}>{s['ds.arama-yok-teklif']}</p>
          ) : (
            <p style={{ ...NOT, maxWidth: '100%' }}>
              <a href={teklifAdresi} data-arama-teklif="" className="no-underline" style={{ ...DUGME, whiteSpace: 'normal', textAlign: 'center', overflowWrap: 'anywhere' }}>
                {s['ds.arama-yok-teklif']}
              </a>
            </p>
          )}
        </section>
      )}
      </div>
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
        <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, lineHeight: 1.3, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{etiket}</span>
        <b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h2-mobil)', lineHeight: 1.2 }}>{dogrudan.ad}</b>
        <span style={{ ...KUCUK, lineHeight: 1.4, color: 'hsl(var(--text-body))' }}>{alt}</span>
      </span>
      <span aria-hidden="true" style={{ fontSize: 'var(--size-h2-mobil)', color: 'hsl(var(--primary-navy))' }}>
        →
      </span>
    </>
  )
  const kutu: CSSProperties = {
    display: 'grid',
    // AR-14: foto kutusu 88 (masaüstü) ile 64 (telefon) arasında, 375'te 64 ve 615'ten sonra 88. Kart boyu (98 = 72 kutu + 24 dolgu + 2 kenar)
    // foto kutusundan gelir; metin sütunu satır yükseklikleri (1,3 · 1,2 · 1,4 → en çok 65) 72'yi aşmasın diye açık verilir (+2,4 px farkı devralınan 1,5 satırdı).
    gridTemplateColumns: 'clamp(64px, calc(64px + (100vw - 375px) * 0.1), 88px) minmax(0, 1fr) auto',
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
