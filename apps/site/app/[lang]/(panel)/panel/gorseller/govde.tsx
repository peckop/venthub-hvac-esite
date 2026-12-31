import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'

import { Button } from '@/components/ds/button/Button'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { GorselListe } from '@/components/panel/gorseller/gorsel-liste'
import { SeciliGorsel } from '@/components/panel/gorseller/secili-gorsel'
import type { Dil } from '@/lib/dil'
import type { SunucuSeciliDisaAktar } from '@/components/panel/liste'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import type { GorselOkuma, GorselSatiri } from '@/lib/panel/gorseller/tipler'
import { gorselleriOku } from '@/lib/panel/gorseller/okuma'
import { type GorselMetni, metinDoldur } from '@/lib/panel/gorseller/metin'
import { GORSEL_BOYUT, gorselSayfasi, gorselSayimlari, satirlariKur, secilenGorselKimligi } from '@/lib/panel/gorseller/sorgu'
import { adresiOku } from '@/lib/panel/liste/adres'
import type { SayfaOkumaSiniri } from '@/lib/panel/liste/sayfa-oku-siniri'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { gorselMetniDilden } from './metin-dilden'

/**
 * Panel › Mağaza › Görseller sayfa GÖVDESİ (URN-386, URN-392 ayrıştırma): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 * `sorgu` hazır adres sorgusudur (`gorselSorgusuUret` çıktısı). Davranış ve metin `page.tsx`'in önceki hâliyle AYNIDIR.
 */
export function GorsellerGovdesi({ supabase, lang, sorgu, kimlikleriOku, seciliDisaAktar, sinir }: { supabase: SupabaseClient<Database>; lang: Dil; sorgu: string; kimlikleriOku?: (sorgu: string) => Promise<KimlikSonucu>; seciliDisaAktar?: GorselSeciliDisaAktar; sinir?: SayfaOkumaSiniri }) {
  const metin = gorselMetniDilden(lang)
  const HAD = metin['pu.henuz-acik-degil'] ?? ''

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.gorseller']}</h1>
          <p style={{ margin: 0 }}>{metin['gr.alt']}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['ma.kaydet']}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['tm.vazgec']}
          </Button>
        </div>
      </header>
      <p data-kodda-not="">{metin['gr.kodda-not']}</p>
      <section data-gk-yukle="" aria-label={metin['gk.yukle']} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
        <strong>{metin['gk.yukle']}</strong>
        <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
          {metin['ic.dosya-sec']}
        </Button>
      </section>
      {/* Yükleniyor: yalnız veri bölümü akar; başlık ve eylemler hemen gelir (kural 5: sınır uç bileşeni sarar, sayfa kökünü değil). */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['liste.yukleniyor']} />}>
        <GorsellerVerisi supabase={supabase} sorgu={sorgu} dil={lang} metin={metin} kimlikleriOku={kimlikleriOku} seciliDisaAktar={seciliDisaAktar} sinir={sinir} />
      </Suspense>
    </main>
  )
}

/** SEÇİLİ görsellerin iz yazan dışa aktarma eylemi (URN-435; `kimlik-eylemi.ts`). Verilmediyse (ölçüm yolu) seçili dışa aktarma kayıtsız satırda çalışmaz. */
type GorselSeciliDisaAktar = (kimlikler: readonly string[], dil: 'tr' | 'en') => ReturnType<SunucuSeciliDisaAktar<GorselSatiri>>

interface VeriProps {
  seciliDisaAktar?: GorselSeciliDisaAktar
  /** Tam tarama okumasının oran sınırı (URN-438). Üretim sayfası verir; ölçüm yolu VERMEZ (sahte istemci sınıra takılmaz). */
  sinir?: SayfaOkumaSiniri
  kimlikleriOku?: (sorgu: string) => Promise<KimlikSonucu>
  supabase: SupabaseClient<Database>
  sorgu: string
  dil: Dil
  metin: GorselMetni
}

/**
 * Okuma: üretimde (`sinir` verilmiş) oran sınırından geçer ve kiracı sınırın doğruladığı belirteçten gelir; ölçüm yolunda (`sinir` yok) ya da kimlik çözülemediyse
 * MEVCUT yol (`kiraciKimligiOku`; kiracı yoksa `gorselleriOku` sorgu atmadan yetkisiz döner).
 */
async function gorselOkumasi(supabase: SupabaseClient<Database>, sinir: SayfaOkumaSiniri | undefined): Promise<GorselOkuma | { readonly durum: 'cok-istek' }> {
  if (sinir !== undefined) {
    const sonuc = await sinir((kiraci) => gorselleriOku(supabase, kiraci))
    if (sonuc.durum === 'tamam') return sonuc.deger
    if (sonuc.durum === 'cok-istek') return { durum: 'cok-istek' }
  }
  return gorselleriOku(supabase, await kiraciKimligiOku(supabase))
}

/** Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz; ayrıntı kullanıcıya sızmaz. */
async function GorsellerVerisi({ supabase, sorgu, dil, metin, kimlikleriOku, seciliDisaAktar, sinir }: VeriProps) {
  const okuma = await gorselOkumasi(supabase, sinir)
  // Sınır doldu: okuma yapılmadı; mevcut hata durumu gibi tek uyarı satırı, görünür ileti sözlükteki `liste.cok-istek`.
  if (okuma.durum === 'cok-istek') return <p role="alert" data-cok-istek="">{metin['liste.cok-istek']}</p>
  if (okuma.durum !== 'tamam') {
    return (
      <GorselListe
        durum={okuma.durum}
        satirlar={[]}
        toplam={0}
        sayfa={1}
        boyut={GORSEL_BOYUT}
        sorgu={sorgu}
        sayimlar={gorselSayimlari([])}
        dil={dil}
        metin={metin}
      />
    )
  }
  const satirlar = satirlariKur(okuma.kayitlar, okuma.modeller, dil)
  const sayimlar = gorselSayimlari(satirlar)
  const sayfa = gorselSayfasi(satirlar, adresiOku(sorgu), dil)
  const secilenId = secilenGorselKimligi(sorgu)
  const secili = secilenId === null ? undefined : satirlar.find((s) => s.id === secilenId)
  return (
    <>
      <p data-gorsel-ozet="" data-alt-eksik={sayimlar.altEksik}>
        {metinDoldur(metin['gr.ozet'] ?? '', { n: sayimlar.toplam, m: sayimlar.altEksik })}
      </p>
      {secili === undefined ? null : <SeciliGorsel satir={secili} dil={dil} metin={metin} />}
      <GorselListe durum="tamam" satirlar={sayfa.satirlar} toplam={sayfa.toplam} sayfa={sayfa.sayfa} boyut={sayfa.boyut} sorgu={sorgu} sayimlar={sayimlar} dil={dil} metin={metin} kimlikleriOku={kimlikleriOku} seciliDisaAktar={seciliDisaAktar} />
    </>
  )
}
