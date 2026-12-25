import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import type { Dil } from '@/lib/dil'
import { satirlariBirlestir } from '@/lib/panel/fiyatlar/birlestir'
import { istanbulGunu } from '@/lib/panel/fiyatlar/kur'
import { kurlariOku, listeleriOku, modelFiyatlariniOku } from '@/lib/panel/fiyatlar/okuma'
import type { FiyatDurumu, ListeOkuma } from '@/lib/panel/fiyatlar/tipler'
import { adresiOku } from '@/lib/panel/liste/adres'
import { URUN_BOYUT, urunSorgusu } from '@/lib/panel/urunler/esleme'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { serileriOku, urunleriOku } from '@/lib/panel/urunler/okuma'

import { GecmisBolumu, GruplarBolumu, KurBolumu, ListelerBolumu } from './bolumler'
import { FiyatListe, type FiyatListeDurumu } from './fiyat-liste'
import type { FiyatMetni } from './metin'
import { fiyatMetniDilden } from './metin-dilden'

/**
 * Panel › Fiyatlar sayfa GÖVDESİ (URN-376; şartname panelfiyatlar FY-1..FY-12): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 * Bölümler ayrı Suspense sınırlarındadır (kural 5: sınır veri bölümünü sarar, sayfa kökünü değil): biri yavaşsa ya da bozuksa ötekiler akar.
 */
export function FiyatlarGovdesi({ supabase, lang, sorgu }: { supabase: SupabaseClient<Database>; lang: Dil; sorgu: string }) {
  const metin = fiyatMetniDilden(lang)
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  const bugun = istanbulGunu(new Date())
  // Liste başlıkları iki bölümde de gerekir (liste tablosu, model satırındaki liste kodu): tek okuma, ikisi aynı sözü bekler. `listeleriOku` fırlatmaz.
  // Kiracı bir kez okunur (URN-382): kur, liste ve model okumaları aynı sözü bekler (hepsi `tenant_id` süzgeciyle gider); kiracı yoksa hiçbir okuma sorgu atmaz.
  const kiraci = kiraciKimligiOku(supabase)
  const listeler = kiraci.then((k) => listeleriOku(supabase, k))
  const yukleniyor = <LoadingSkeleton tur="kart" adet={3} etiket={metin['pu.yukleniyor']} />

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', padding: 'var(--bosluk-16)' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
        <div>
          <h1 style={{ margin: 0 }}>{metin['pn.fiyatlar']}</h1>
          <p style={{ margin: 0 }}>{metin['pf.alt']}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>
          {/* Kayıt çubuğu (FY-1): değişiklik üreten eylem olmadığından durum hep "Kayıtlı"; Kaydet ve Vazgeç arka ucu olmadığı için devre dışı. */}
          <span role="status">{metin['ma.kayitli']}</span>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['ma.kaydet']}
          </Button>
          <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
            {metin['tm.vazgec']}
          </Button>
        </div>
      </header>
      <Suspense fallback={yukleniyor}>
        <KurVerisi supabase={supabase} kiraciSozu={kiraci} bugun={bugun} dil={lang} metin={metin} />
      </Suspense>
      <Suspense fallback={yukleniyor}>
        <ListelerVerisi listeler={listeler} dil={lang} metin={metin} />
      </Suspense>
      <GruplarBolumu metin={metin} />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }} aria-label={metin['pf.modeller']}>
        <SectionHeading baslik={metin['pf.modeller']} />
        <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['pu.yukleniyor']} />}>
          <ModellerVerisi supabase={supabase} kiraciSozu={kiraci} listeler={listeler} sorgu={sorgu} dil={lang} metin={metin} />
        </Suspense>
      </section>
      <GecmisBolumu metin={metin} />
    </main>
  )
}

async function KurVerisi({ supabase, kiraciSozu, bugun, dil, metin }: { supabase: SupabaseClient<Database>; kiraciSozu: Promise<string | null>; bugun: string; dil: Dil; metin: FiyatMetni }) {
  return <KurBolumu kur={await kurlariOku(supabase, await kiraciSozu, bugun)} dil={dil} metin={metin} />
}

async function ListelerVerisi({ listeler, dil, metin }: { listeler: Promise<ListeOkuma>; dil: Dil; metin: FiyatMetni }) {
  return <ListelerBolumu listeler={await listeler} dil={dil} metin={metin} />
}

interface ModellerVerisiProps {
  supabase: SupabaseClient<Database>
  kiraciSozu: Promise<string | null>
  listeler: Promise<ListeOkuma>
  sorgu: string
  dil: Dil
  metin: FiyatMetni
}

/** Model satırları Ürünler'in okumasıyla (`katalog_panel_model_liste`) gelir; fiyat kayıtları o sayfanın modelleri için ayrıca okunur. */
async function ModellerVerisi({ supabase, kiraciSozu, listeler, sorgu, dil, metin }: ModellerVerisiProps) {
  const rpc = urunSorgusu(adresiOku(sorgu))
  const kiraci = await kiraciSozu
  const [seriler, listeOkuma] = await Promise.all([serileriOku(supabase, kiraci), listeler])
  const okuma = await urunleriOku(supabase, kiraci, rpc)
  const modeller = okuma.durum === 'tamam' ? okuma.sayfa.satirlar : []
  const fiyatOkuma = await modelFiyatlariniOku(supabase, kiraci, modeller.map((m) => m.id))
  const fiyatDurumu: FiyatDurumu = fiyatOkuma.durum
  const satirlar = satirlariBirlestir(modeller, fiyatOkuma.durum === 'tamam' ? fiyatOkuma.fiyatlar : [], listeOkuma.durum === 'tamam' ? listeOkuma.listeler : [])
  const durum: FiyatListeDurumu = okuma.durum
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      {okuma.durum === 'tamam' ? <p style={{ margin: 0 }}>{(metin['pu.model-n-yazi'] ?? '').split('{n}').join(String(okuma.sayfa.toplam))}</p> : null}
      <FiyatListe
        durum={durum}
        fiyatDurumu={fiyatDurumu}
        satirlar={satirlar}
        toplam={okuma.durum === 'tamam' ? okuma.sayfa.toplam : 0}
        sayfa={okuma.durum === 'tamam' ? okuma.sayfa.sayfa : 1}
        boyut={okuma.durum === 'tamam' ? okuma.sayfa.boyut : URUN_BOYUT}
        sorgu={sorgu}
        seriler={seriler.durum === 'tamam' ? seriler.seriler : []}
        seriDurumu={seriler.durum}
        dil={dil}
        metin={metin}
      />
    </div>
  )
}
