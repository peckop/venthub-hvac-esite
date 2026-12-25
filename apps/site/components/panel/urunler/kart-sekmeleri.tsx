import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { RecordSummary } from '@/components/ds/erp/RecordSummary'
import { Card } from '@/components/ds/surface/Card'
import { fiyatYaz, stokYaz } from '@/lib/panel/urunler/bicim'
import { alanYazilabilirMi, type TeknikDeger, type UrunKarti, type UrunKaynagi } from '@/lib/panel/urunler/kart-tipleri'

import type { UrunKartiMetni } from './kart-metin'

/**
 * Ürün kartı sekme gövdeleri (TSR-260 PR1, UK-3, UK-6, UK-7, UK-10, UK-12, HL-5, HL-6). Hepsi SALT OKUNUR gösterimdir (yazma PR2'dir); form kutusu
 * çizilmez, çünkü DS alanlarında salt okunur kip yoktur ve düzenlenemeyen kutu yanıltır. Her satırda `data-yazilabilir`: o kaynakta (UnoPIM ya da
 * elle eklenen) PR2'de yazılabilecek alan. Boş değer "–" yazar; teknik değerde boş satır hiç çizilmez (K7).
 * Sunucu bileşenleri: durum yok, DS bileşenleri istemci uçlarıdır.
 */

type Dil = 'tr' | 'en'
const TIRE = '–'

interface Ortak {
  metin: UrunKartiMetni
  dil: Dil
}

const kutu = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' } as const

function Satir({ ad, alan, kaynak, children }: { ad: string; alan: string; kaynak: UrunKaynagi; children: ReactNode }) {
  return (
    <div data-alan={alan} data-yazilabilir={alanYazilabilirMi(kaynak, alan) ? 'true' : 'false'} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 'var(--bosluk-4) var(--bosluk-16)' }}>
      <dt style={{ flex: '0 0 var(--kolon-mini, 160px)', color: 'hsl(var(--text-body))', fontSize: 'var(--size-body-small)' }}>{ad}</dt>
      <dd style={{ flex: '1 1 var(--kolon-mini, 160px)', margin: 0, minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600, fontSize: 'var(--size-body-small)' }}>{children}</dd>
    </div>
  )
}

const dl = { margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' } as const

/** Kayıtlı ürünün özet bandı (UK-3, yeni görünüm): veri kaynağı olmayan kutu prototipteki yerinde "Henüz açık değil" yazar. */
export function OzetBandi({ kart, metin, dil }: Ortak & { kart: UrunKarti }) {
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  return (
    <RecordSummary
      etiket={metin['pk.s-genel']}
      ogeler={[
        { ad: metin['pk.ob-stok'] ?? '', deger: stokYaz(kart.stokAdedi, dil) ?? HAD },
        { ad: metin['pk.ob-yolda'] ?? '', deger: HAD },
        { ad: metin['pk.ob-ayrilmis'] ?? '', deger: HAD },
        { ad: metin['pk.ob-son-alis'] ?? '', deger: HAD },
        { ad: metin['pk.ob-satis'] ?? '', deger: fiyatYaz(kart.fiyat, dil) ?? HAD },
      ]}
    />
  )
}

/** UnoPIM kaynaklı ürün bandı (UK-6, D-3, HL-6). */
export function UnopimBandi({ metin }: { metin: UrunKartiMetni }) {
  return (
    <div role="note" data-bant="unopim">
      <Card>
        <p style={{ margin: 0, fontWeight: 600 }}>{metin['pk.merkezi-salt']}</p>
        <p style={{ margin: 0 }}>{metin['pk.unopim-firma']}</p>
      </Card>
    </div>
  )
}

/** Genel sekmesi (UK-7, UK-12, VB-1..VB-14). `kart` null = yeni ürün: aynı yerleşim, bütün değerler boş (HL-5). */
export function GenelSekmesi({ kart, kaynak, metin, dil }: Ortak & { kart: UrunKarti | null; kaynak: UrunKaynagi }) {
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const dilEtiketi = (alan: string, d: 'TR' | 'EN'): string => `${M(alan)} · ${M(`ma.dil-vars-${d}`)}`
  const durumAdi = kart === null ? null : M(({ yayinda: 'pu.d-gorunur', taslak: 'pu.d-gizli', arsiv: 'pu.d-arsiv' } as const)[kart.durum])
  const maddeler = kart !== null && kart.maddeler.bicim === 'dizi' ? kart.maddeler.maddeler : []
  const kdv = kart === null ? null : `%${String(kart.kdvOrani).replace('.', dil === 'en' ? '.' : ',')}`
  return (
    <div style={kutu}>
      {kart === null ? (
        <p role="status" data-not="yeni">
          {M('pk.yeni-henuz')}
        </p>
      ) : null}
      <section style={kutu} aria-label={M('pk.temel')}>
        <SectionHeading baslik={M('pk.temel')} seviye={3} />
        <Card>
          <dl style={dl}>
            <Satir ad={M('st.c-urun-kod')} alan="sku" kaynak={kaynak}>
              <span>{kart?.sku ?? TIRE}</span>{' '}
              {/* EV-12 (a): sku değişmez; kod değiştirme yerinde, devre dışı. */}
              <Button tur="sade" disabled aria-disabled="true" title={HAD}>
                {`${M('pk.kod-degistir')} · ${HAD}`}
              </Button>
            </Satir>
            <Satir ad={M('pu.ek-kod')} alan="model_kodu" kaynak={kaynak}>
              {kart?.modelKodu ?? TIRE}
            </Satir>
            <Satir ad={M('pu.ek-seri')} alan="aile_id" kaynak={kaynak}>
              {kart?.seriAd ?? TIRE}
            </Satir>
            <Satir ad={M('pu.marka')} alan="marka" kaynak={kaynak}>
              {kart?.markaAd ?? TIRE}
            </Satir>
            <Satir ad={dilEtiketi('pu.ek-ad', 'TR')} alan="ad_tr" kaynak={kaynak}>
              {kart?.adTr ?? TIRE}
            </Satir>
            <Satir ad={dilEtiketi('pu.ek-ad', 'EN')} alan="ad_en" kaynak={kaynak}>
              {kart?.adEn ?? TIRE}
            </Satir>
          </dl>
        </Card>
      </section>
      <section style={kutu} aria-label={M('pk.aciklama')}>
        <SectionHeading baslik={M('pk.aciklama')} seviye={3} />
        <Card>
          <dl style={dl}>
            <Satir ad={dilEtiketi('pk.kisa', 'TR')} alan="kisa_aciklama_tr" kaynak={kaynak}>
              {kart?.kisaAciklamaTr ?? TIRE}
            </Satir>
            <Satir ad={dilEtiketi('pk.kisa', 'EN')} alan="kisa_aciklama_en" kaynak={kaynak}>
              {kart?.kisaAciklamaEn ?? TIRE}
            </Satir>
            <Satir ad={M('pk.madde')} alan="ekstra" kaynak={kaynak}>
              {maddeler.length === 0 ? (
                TIRE
              ) : (
                <ul style={{ margin: 0, paddingInlineStart: 'var(--bosluk-16)', fontWeight: 400 }}>
                  {maddeler.map((m, i) => (
                    <li key={`${i}-${m}`}>{m}</li>
                  ))}
                </ul>
              )}
            </Satir>
          </dl>
        </Card>
      </section>
      <section style={kutu} aria-label={M('pu.durum')}>
        <SectionHeading baslik={M('pu.durum')} seviye={3} />
        <Card>
          <dl style={dl}>
            <Satir ad={M('pu.durum')} alan="durum" kaynak={kaynak}>
              {durumAdi ?? TIRE}
            </Satir>
            <Satir ad={M('t.yalniz-teklif')} alan="teklif_modu" kaynak={kaynak}>
              {kart === null ? TIRE : M(kart.teklifModu ? 'ds.teklif-evet' : 'ds.teklif-hayir')}
            </Satir>
            <Satir ad={M('pf.kdv-oran')} alan="kdv_orani" kaynak={kaynak}>
              {kdv ?? TIRE}
            </Satir>
          </dl>
        </Card>
      </section>
    </div>
  )
}

function degerYaz(d: TeknikDeger, dil: Dil, evet: string): string {
  if (d.tur === 'evet') return evet
  if (d.tur === 'metin') return d.metin
  const sayi = new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 6 }).format(d.sayi)
  return d.birim === null ? sayi : `${sayi} ${d.birim}`
}

/** Teknik sekmesi (UK-10, VB-9): teknik jsonb anahtar-değer; özellik sözlüğü okunamadığından ham anahtar (EV-2), bunu söyleyen not yerinde. */
export function TeknikSekmesi({ kart, metin, dil }: Ortak & { kart: UrunKarti | null }) {
  const M = (k: string): string => metin[k] ?? ''
  const satirlar = kart?.teknik ?? []
  return (
    <section style={kutu} aria-label={M('pk.teknik')}>
      <SectionHeading baslik={M('pk.teknik')} seviye={3} />
      <p role="note" data-not="ham-anahtar" style={{ margin: 0 }}>
        {M('pk.teknik-ham-not')}
      </p>
      <Card>
        {satirlar.length === 0 ? (
          <p style={{ margin: 0 }}>{M('pk.teknik-yok')}</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--size-body-small)' }}>
            <thead>
              <tr>
                <th scope="col" style={{ textAlign: 'start', padding: 'var(--bosluk-4) var(--bosluk-8)' }}>
                  {M('pk.oz-ad')}
                </th>
                <th scope="col" style={{ textAlign: 'start', padding: 'var(--bosluk-4) var(--bosluk-8)' }}>
                  {M('pk.oz-deger')}
                </th>
              </tr>
            </thead>
            <tbody>
              {satirlar.map((s) => (
                <tr key={s.anahtar} data-teknik={s.anahtar} style={{ borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
                  <th scope="row" style={{ textAlign: 'start', fontWeight: 400, padding: 'var(--bosluk-4) var(--bosluk-8)', overflowWrap: 'anywhere' }}>
                    {s.anahtar}
                  </th>
                  <td style={{ padding: 'var(--bosluk-4) var(--bosluk-8)', overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>{degerYaz(s.deger, dil, M('pk.s-var'))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </section>
  )
}

/** Arka ucu olmayan sekme (Görseller ve belgeler, Satış ve fiyat, Tedarik, İlişkiler, Ürün ağacı, Geçmiş): gizlenmez, prototipteki yerinde "Henüz açık değil" (D-4, D-7). */
export function YokSekmesi({ baslik, metin }: { baslik: string; metin: UrunKartiMetni }) {
  return (
    <section style={kutu} aria-label={baslik} data-sekme-yok="">
      <SectionHeading baslik={baslik} seviye={3} />
      <Card>
        <p role="status" style={{ margin: 0 }}>
          {metin['pu.henuz-acik-degil']}
        </p>
      </Card>
    </section>
  )
}
