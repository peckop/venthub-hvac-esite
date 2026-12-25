'use client'

import React from 'react'
import { ExpandRow } from '@/components/ds/button/ExpandRow'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CategoryCard } from '@/components/ds/listing/CategoryCard'
import { LinkRow } from '@/components/ds/listing/LinkRow'
import { SelectionPanel } from '@/components/ds/listing/SelectionPanel'
import { SeriesCard } from '@/components/ds/listing/SeriesCard'
import { ViewToggle } from '@/components/ds/listing/ViewToggle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { GrupTuru } from '@/lib/katalog/sayfa/grup'
import { turKartiAdresi } from '@/lib/katalog/sayfa/tur-karti-adresi'
import { markasizAd } from '@/lib/katalog/sayfa/grup-istemci'

/**
 * Ürün grubu sayfasının "Ürün türleri" bölümü (TSR-150, GR-42..50; prototip `UrunGrubu.dc.html` satır 23-25). İstemci ucu: görünüm
 * seçimi (Liste / Kart, yerel kayıt `vh-tur-gorunum-3`) ve açık kart ya da satır durumu istemcidedir; veri sunucudan düz gelir.
 *
 * Varsayılan (GR-43, prototip kodu): kayıt yoksa masaüstü Kart, telefon Liste. Sunucu çıktısı bu varsayılanla çizilir; kayıt ilk
 * boyamadan sonra okunur (`useSyncExternalStore`, sunucu anlık görüntüsü `null`), hydration uyuşmazlığı olmaz. Şablon açıklamasındaki
 * "açılışta Liste" ifadesi kodla çelişir; kod kazanır (ölçüm 21 Aralık). İçerik kapalıyken de DOM'dadır (SEO): liste satırları ExpandRow
 * içinde, kart görünümünde türün kendi bağlantısı gerçek `href`tir.
 */

const KAYIT_ANAHTARI = 'vh-tur-gorunum-3'
type Gorunum = 'kart' | 'liste'

// Yerel kayıt okunamıyorsa (gizli kip, kota) seçim bu sekmede bellekte tutulur; kayıt hatası görünümü bozmaz.
let bellek: Gorunum | null = null
const dinleyiciler = new Set<() => void>()

function kayitOku(): Gorunum | null {
  try {
    const v = window.localStorage.getItem(KAYIT_ANAHTARI)
    return v === 'kart' || v === 'liste' ? v : null
  } catch {
    return bellek
  }
}

function kayitYaz(v: Gorunum): void {
  try {
    window.localStorage.setItem(KAYIT_ANAHTARI, v)
  } catch {
    bellek = v // Kayıt yoksa seçim yalnız bu sekmede bellekte kalır.
  }
  dinleyiciler.forEach((f) => f())
}

function abone(cb: () => void): () => void {
  dinleyiciler.add(cb)
  window.addEventListener('storage', cb)
  return () => {
    dinleyiciler.delete(cb)
    window.removeEventListener('storage', cb)
  }
}

const doldur = (sablon: string, degerler: Record<string, string>): string => Object.entries(degerler).reduce((m, [a, d]) => m.split(`{${a}}`).join(d), sablon)

export interface GrupTurleriProps {
  dil: 'tr' | 'en'
  baslik: string
  turler: readonly GrupTuru[]
  /** Kart ve görünüm anahtarı sözlük parçası (`turBolumuMetni`). */
  metin: Record<string, string>
}

export function GrupTurleri({ dil, baslik, turler, metin }: GrupTurleriProps) {
  const mobil = React.useContext(OlcuBaglam)
  const kayit = React.useSyncExternalStore(abone, kayitOku, () => null)
  const [secili, setSecili] = React.useState<string | null>(null)
  const [acik, setAcik] = React.useState<Record<string, boolean>>({})
  if (turler.length === 0) return null
  const gorunum: Gorunum = kayit ?? (mobil ? 'liste' : 'kart')
  const yerel = dil === 'tr' ? 'tr-TR' : 'en-US'
  const dilKodu = dil === 'tr' ? 'TR' : 'EN'
  const nModel = (n: number): string => doldur(metin[n === 1 ? 'ds.n-model-1' : 'ds.n-model'] ?? '', { n: n.toLocaleString(yerel) })
  const tumu = `${metin['tx.e_tumu'] ?? ''} →`
  const kademeBasligi = (t: GrupTuru, onceki: GrupTuru | undefined) =>
    t.kademe === undefined || onceki?.kademe?.ad === t.kademe.ad ? null : (
      <div data-kademe="" style={{ gridColumn: '1 / -1', marginTop: 'var(--bosluk-8)' }}>
        <SectionHeading baslik={t.kademe.ad} ek={nModel(t.kademe.modelSayisi)} seviye={3} mobil={mobil} />
      </div>
    )
  const tumuAria = (hedef: string): string => doldur(metin['ds.tumunu-gor-hedef'] ?? '', { etiket: metin['tx.e_tumu'] ?? '', hedef })

  return (
    <section id="k-turler" data-bolum="" style={{ scrollMarginTop: 'var(--capa-pay)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <SectionHeading baslik={baslik} mobil={mobil} style={{ flex: '1 1 auto', minWidth: 0 }} />
        <ViewToggle deger={gorunum} onDegisim={kayitYaz} metin={metin} mobil={mobil} />
      </div>
      {gorunum === 'kart' ? (
        <div data-vh-izgara="" style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-kategori)', gridAutoFlow: 'row dense', gap: 'var(--bosluk-16)' }}>
          {turler.map((t, i) => {
            const sec = secili === t.id
            return (
              <React.Fragment key={t.id}>
                {kademeBasligi(t, turler[i - 1])}
                <CategoryCard
                  kategori={{ slug: t.slug, ad: t.ad, foto: t.foto ?? null, modelSayisi: t.modelSayisi }}
                  {...(turKartiAdresi(t) === undefined ? {} : { href: turKartiAdresi(t) })}
                  data-etkin="cerceve"
                  secili={sec}
                  onAc={() => setSecili(sec ? null : t.id)}
                  mobil={mobil}
                  metin={metin}
                  yerel={yerel}
                />
                {sec ? (
                  <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
                    <SelectionPanel baslik={t.ad} ek={nModel(t.modelSayisi)} tumu={{ metin: tumu, ...(turKartiAdresi(t) === undefined ? {} : { href: turKartiAdresi(t) }), aria: tumuAria(t.ad) }} mobil={mobil}>
                      <div
                        data-serit=""
                        style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'var(--serit-kart)', gap: 'var(--bosluk-12)', overflowX: 'auto', overflowY: 'hidden', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', paddingBottom: 'var(--bosluk-6)', minWidth: 0 }}
                      >
                        {t.seriler.map((s) => (
                          <div key={s.slug} style={{ scrollSnapAlign: 'start', minWidth: 0, display: 'flex' }}>
                            <SeriesCard
                              seri={{ slug: s.slug, ad: s.ad, foto: s.foto ?? null, modelSayisi: s.modelSayisi, kisaAd: markasizAd(s.kisaAd ?? s.ad, s.marka), ...(s.marka === undefined ? {} : { marka: s.marka }) }}
                              {...(s.href === undefined ? {} : { href: s.href })}
                              mobil={mobil}
                              metin={metin}
                              dil={dilKodu}
                              yerel={yerel}
                              style={{ width: '100%' }}
                            />
                          </div>
                        ))}
                      </div>
                    </SelectionPanel>
                  </div>
                ) : null}
              </React.Fragment>
            )
          })}
        </div>
      ) : (
        <div style={{ borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
          {turler.map((t, i) => (
            <React.Fragment key={t.id}>
            {kademeBasligi(t, turler[i - 1])}
            <ExpandRow
              tur="liste"
              baslik={t.ad}
              alt={nModel(t.modelSayisi) + (t.markalar === '' ? '' : ` · ${t.markalar}`)}
              gorsel={t.foto ?? null}
              acik={acik[t.id] === true}
              onDegisim={(v: boolean) => setAcik((onceki) => ({ ...onceki, [t.id]: v }))}
              baslikSeviye={3}
            >
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {t.seriler.map((s) => (
                  <LinkRow
                    key={s.slug}
                    ad={markasizAd(s.kisaAd ?? s.ad, s.marka)}
                    alt={[s.marka, nModel(s.modelSayisi)].filter((p): p is string => p !== undefined && p !== '').join(' · ')}
                    foto={s.foto ?? null}
                    fotoBoy="orta"
                    ok
                    cizgi="alt"
                    {...(s.href === undefined ? {} : { href: s.href })}
                  />
                ))}
                {turKartiAdresi(t) === undefined ? null : <LinkRow ad={tumu} cizgi="yok" style={{ fontWeight: 600 }} href={turKartiAdresi(t) ?? ""} />}
              </div>
            </ExpandRow>
            </React.Fragment>
          ))}
        </div>
      )}
    </section>
  )
}
