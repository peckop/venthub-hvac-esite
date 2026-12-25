'use client'

import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import { type FormDegeri, type Hatalar, teknikAlanlari } from '@/lib/panel/urunler/kart-form'
import { alanYazilabilirMi, type TeknikDeger, type UrunKarti, type UrunKaynagi } from '@/lib/panel/urunler/kart-tipleri'
import type { SeriSecenegi } from '@/lib/panel/urunler/tipler'
import type { AlanHatasi } from '@/lib/panel/urunler/yazma-tipleri'

import type { UrunKartiMetni } from './kart-metin'
import { dl, kutu, Satir, TIRE } from './kart-sekmeleri'

/**
 * Ürün kartı FORM sekmeleri (TSR-260 PR2; UK-6, UK-7, UK-10, UK-12, HL-5..HL-7). İstemci ucu: durum üstteki `KartKabugu`dadır, burada yalnız çizim.
 * Kaynağa göre kilit (HL-6): UnoPIM ürününde yalnız Durum, Teklif modu, KDV oranı giriş kutusudur; kalanı salt gösterim (PR1 satırları, `data-yazilabilir`).
 * Alan hatası kutunun altında (HL-7). Metin sözlükten gelir; kutu etiketi çağırandan.
 */

type Dil = 'tr' | 'en'

export interface FormSekmesiProps {
  kart: UrunKarti | null
  kaynak: UrunKaynagi
  dil: Dil
  metin: UrunKartiMetni
  deger: FormDegeri
  onDeger: (parca: Partial<FormDegeri>) => void
  hatalar: Hatalar
  kilit: boolean
}

export interface GenelFormuProps extends FormSekmesiProps {
  seriler: readonly SeriSecenegi[]
  seriDurumu: 'tamam' | 'olculemedi'
}

const HATA_ANAHTARI: Readonly<Record<AlanHatasi, string>> = { zorunlu: 'hs.k-adr-zorunlu', gecersiz: 'pk.h-gecersiz', var: 'ys.kod-var' }

const hataMetni = (h: AlanHatasi | undefined, metin: UrunKartiMetni): string | false => (h === undefined ? false : (metin[HATA_ANAHTARI[h]] ?? ''))

const DURUMLAR = [
  { deger: 'yayinda', anahtar: 'pu.d-gorunur' },
  { deger: 'taslak', anahtar: 'pu.d-gizli' },
  { deger: 'arsiv', anahtar: 'pu.d-arsiv' },
] as const

/** Genel sekmesi (UK-7, UK-12, VB-1..VB-14). `kart` null = yeni ürün. */
export function GenelFormu(p: GenelFormuProps) {
  const { kart, kaynak, metin, deger, onDeger, hatalar, kilit } = p
  const M = (k: string): string => metin[k] ?? ''
  const yeni = kart === null
  const yaz = (alan: string): boolean => yeni || alanYazilabilirMi(kaynak, alan)
  const dilEtiketi = (alan: string, d: 'TR' | 'EN'): string => `${M(alan)} · ${M(`ma.dil-vars-${d}`)}`
  const durumAdi = (d: string): string => M(DURUMLAR.find((x) => x.deger === d)?.anahtar ?? '')
  const maddeler = kart !== null && kart.maddeler.bicim === 'dizi' ? kart.maddeler.maddeler : []
  const maddeYazilabilir = yaz('ekstra') && (yeni || kart.maddeler.bicim !== 'taninmayan')
  const seriVar = p.seriDurumu === 'tamam' && p.seriler.length > 0
  const sar = (alan: string, cocuk: ReactNode) => (
    <div data-alan={alan} data-yazilabilir="true">
      {cocuk}
    </div>
  )
  return (
    <div style={kutu}>
      {yeni && !seriVar ? (
        <p role="alert" data-not="seri-yok">
          {M('pk.seri-yok')}
        </p>
      ) : null}
      <section style={kutu} aria-label={M('pk.temel')}>
        <SectionHeading baslik={M('pk.temel')} seviye={3} />
        <Card>
          <div style={dl}>
            {yeni ? (
              <>
                {sar(
                  'aile_id',
                  <SelectField
                    baslik={M('pu.ek-seri')}
                    etiket={M('pu.ek-seri')}
                    zorunlu
                    secenekler={p.seriler.map((s) => ({ deger: s.deger, ad: s.ad }))}
                    secili={deger.aileId === '' ? null : deger.aileId}
                    onSec={(v) => onDeger({ aileId: v })}
                    yerTutucu={M('pu.ek-seri-sec')}
                    hata={hataMetni(hatalar.aile_id, metin)}
                  />,
                )}
                {sar(
                  'sku',
                  <TextField etiket={M('pu.ek-kod')} zorunlu deger={deger.kod} onDeger={(v) => onDeger({ kod: v })} aciklama={M('pk.kod-ac')} hata={hataMetni(hatalar.sku, metin)} />,
                )}
              </>
            ) : (
              <>
                <SaltSatir ad={M('st.c-urun-kod')} alan="sku" kaynak={kaynak}>
                  <span>{kart.sku}</span>{' '}
                  {/* EV-12 (a): sku değişmez; kod değiştirme yerinde, devre dışı. */}
                  <Button tur="sade" disabled aria-disabled="true" title={M('pu.henuz-acik-degil')}>
                    {`${M('pk.kod-degistir')} · ${M('pu.henuz-acik-degil')}`}
                  </Button>
                </SaltSatir>
                <SaltSatir ad={M('pu.ek-kod')} alan="model_kodu" kaynak={kaynak}>
                  {kart.modelKodu ?? TIRE}
                </SaltSatir>
                <SaltSatir ad={M('pu.ek-seri')} alan="aile_id" kaynak={kaynak}>
                  {kart.seriAd ?? TIRE}
                </SaltSatir>
                <SaltSatir ad={M('pu.marka')} alan="marka" kaynak={kaynak}>
                  {kart.markaAd ?? TIRE}
                </SaltSatir>
              </>
            )}
            {yaz('ad_tr') ? (
              sar('ad_tr', <TextField etiket={dilEtiketi('pu.ek-ad', 'TR')} zorunlu deger={deger.adTr} onDeger={(v) => onDeger({ adTr: v })} hata={hataMetni(hatalar.ad_tr, metin)} />)
            ) : (
              <SaltSatir ad={dilEtiketi('pu.ek-ad', 'TR')} alan="ad_tr" kaynak={kaynak}>
                {kart?.adTr ?? TIRE}
              </SaltSatir>
            )}
            {yaz('ad_en') ? (
              sar('ad_en', <TextField etiket={dilEtiketi('pu.ek-ad', 'EN')} deger={deger.adEn} onDeger={(v) => onDeger({ adEn: v })} hata={hataMetni(hatalar.ad_en, metin)} />)
            ) : (
              <SaltSatir ad={dilEtiketi('pu.ek-ad', 'EN')} alan="ad_en" kaynak={kaynak}>
                {kart?.adEn ?? TIRE}
              </SaltSatir>
            )}
          </div>
        </Card>
      </section>
      <section style={kutu} aria-label={M('pk.aciklama')}>
        <SectionHeading baslik={M('pk.aciklama')} seviye={3} />
        <Card>
          <div style={dl}>
            {yaz('kisa_aciklama_tr') ? (
              sar('kisa_aciklama_tr', <TextField etiket={dilEtiketi('pk.kisa', 'TR')} cokSatir deger={deger.kisaTr} onDeger={(v) => onDeger({ kisaTr: v })} hata={hataMetni(hatalar.kisa_aciklama_tr, metin)} />)
            ) : (
              <SaltSatir ad={dilEtiketi('pk.kisa', 'TR')} alan="kisa_aciklama_tr" kaynak={kaynak}>
                {kart?.kisaAciklamaTr ?? TIRE}
              </SaltSatir>
            )}
            {yaz('kisa_aciklama_en') ? (
              sar('kisa_aciklama_en', <TextField etiket={dilEtiketi('pk.kisa', 'EN')} cokSatir deger={deger.kisaEn} onDeger={(v) => onDeger({ kisaEn: v })} hata={hataMetni(hatalar.kisa_aciklama_en, metin)} />)
            ) : (
              <SaltSatir ad={dilEtiketi('pk.kisa', 'EN')} alan="kisa_aciklama_en" kaynak={kaynak}>
                {kart?.kisaAciklamaEn ?? TIRE}
              </SaltSatir>
            )}
            {maddeYazilabilir ? (
              sar('ekstra', <TextField etiket={M('pk.madde')} cokSatir satir={4} deger={deger.maddeler} onDeger={(v) => onDeger({ maddeler: v })} aciklama={M('pk.madde-ac')} hata={hataMetni(hatalar.ekstra, metin)} />)
            ) : (
              <SaltSatir ad={M('pk.madde')} alan="ekstra" kaynak={kaynak}>
                {maddeler.length === 0 ? (
                  TIRE
                ) : (
                  <ul style={{ margin: 0, paddingInlineStart: 'var(--bosluk-16)', fontWeight: 400 }}>
                    {maddeler.map((m, i) => (
                      <li key={`${i}-${m}`}>{m}</li>
                    ))}
                  </ul>
                )}
              </SaltSatir>
            )}
          </div>
        </Card>
      </section>
      <section style={kutu} aria-label={M('pu.durum')}>
        <SectionHeading baslik={M('pu.durum')} seviye={3} />
        <Card>
          <div style={dl}>
            {sar(
              'durum',
              <SelectField
                baslik={M('pu.durum')}
                etiket={M('pu.durum')}
                secenekler={DURUMLAR.map((d) => ({ deger: d.deger, ad: durumAdi(d.deger) }))}
                secili={deger.durum}
                onSec={(v) => {
                  const bulunan = DURUMLAR.find((d) => d.deger === v)
                  if (bulunan !== undefined) onDeger({ durum: bulunan.deger })
                }}
                hata={hataMetni(hatalar.durum, metin)}
              />,
            )}
            {sar(
              'teklif_modu',
              <CheckboxField tur="anahtar" secili={deger.teklifModu} onDegis={(s) => onDeger({ teklifModu: s })} disabled={kilit}>
                {M('t.yalniz-teklif')}
              </CheckboxField>,
            )}
            {sar(
              'kdv_orani',
              <TextField etiket={M('pf.kdv-oran')} sayisal deger={deger.kdv} onDeger={(v) => onDeger({ kdv: v })} birim="%" hata={hataMetni(hatalar.kdv_orani, metin)} />,
            )}
          </div>
        </Card>
      </section>
    </div>
  )
}

/** Salt gösterim satırı: `Satir` dt/dd çiftidir, kendi `dl` kabuğunda çizilir (yanındaki giriş kutularıyla aynı kapta karışmaz). */
function SaltSatir(p: { ad: string; alan: string; kaynak: UrunKaynagi; children: ReactNode }) {
  return (
    <dl style={{ margin: 0 }}>
      <Satir ad={p.ad} alan={p.alan} kaynak={p.kaynak}>
        {p.children}
      </Satir>
    </dl>
  )
}

function degerYaz(d: TeknikDeger, dil: Dil, evet: string): string {
  if (d.tur === 'evet') return evet
  if (d.tur === 'metin') return d.metin
  const sayi = new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 6 }).format(d.sayi)
  return d.birim === null ? sayi : `${sayi} ${d.birim}`
}

/** Teknik sekmesi (UK-10, VB-9): mevcut anahtarların değerleri düzenlenir; yeni anahtar eklenmez (alan sözlüğü EV-2 yok). UnoPIM ürününde salt gösterim. */
export function TeknikFormu(p: FormSekmesiProps) {
  const { kart, kaynak, metin, dil, deger, onDeger, hatalar, kilit } = p
  const M = (k: string): string => metin[k] ?? ''
  const satirlar = kart?.teknik ?? []
  const alanlar = new Map(teknikAlanlari(kart).map((a) => [a.anahtar, a]))
  const duzenle = kart !== null && alanYazilabilirMi(kaynak, 'teknik')
  return (
    <section style={kutu} aria-label={M('pk.teknik')}>
      <SectionHeading baslik={M('pk.teknik')} seviye={3} />
      <p role="note" data-not="ham-anahtar" style={{ margin: 0 }}>
        {M('pk.teknik-ham-not')}
      </p>
      {hatalar.teknik === undefined ? null : (
        <p role="alert" style={{ margin: 0 }}>
          {M('pk.h-genel')}
        </p>
      )}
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
              {satirlar.map((s) => {
                const alan = alanlar.get(s.anahtar)
                const tur = alan?.tur ?? 'salt'
                const yazilabilir = duzenle && tur !== 'salt'
                const hata = hataMetni(hatalar[`teknik.${s.anahtar}`], metin)
                return (
                  <tr key={s.anahtar} data-teknik={s.anahtar} data-yazilabilir={yazilabilir ? 'true' : 'false'} style={{ borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
                    <th scope="row" style={{ textAlign: 'start', fontWeight: 400, padding: 'var(--bosluk-4) var(--bosluk-8)', overflowWrap: 'anywhere' }}>
                      {s.anahtar}
                    </th>
                    <td style={{ padding: 'var(--bosluk-4) var(--bosluk-8)', overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>
                      {!yazilabilir ? (
                        <span title={duzenle && tur === 'salt' ? M('pk.teknik-salt') : undefined}>{degerYaz(s.deger, dil, M('pk.s-var'))}</span>
                      ) : tur === 'evet' ? (
                        <CheckboxField
                          secili={deger.teknik[s.anahtar] === 'true'}
                          onDegis={(sec) => onDeger({ teknik: { ...deger.teknik, [s.anahtar]: sec ? 'true' : 'false' } })}
                          disabled={kilit}
                        >
                          {M('pk.s-var')}
                        </CheckboxField>
                      ) : (
                        <TextField
                          hucre
                          etiketGizli
                          etiket={s.anahtar}
                          sayisal={tur === 'sayi' || tur === 'sayi-birim'}
                          birim={alan?.birim ?? undefined}
                          deger={deger.teknik[s.anahtar] ?? ''}
                          onDeger={(v) => onDeger({ teknik: { ...deger.teknik, [s.anahtar]: v } })}
                          hata={hata}
                        />
                      )}
                      {yazilabilir && hata !== false ? (
                        <span role="alert" style={{ display: 'block', fontSize: 'var(--size-caption)', color: 'hsl(var(--status-danger))' }}>
                          {hata}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>
    </section>
  )
}
