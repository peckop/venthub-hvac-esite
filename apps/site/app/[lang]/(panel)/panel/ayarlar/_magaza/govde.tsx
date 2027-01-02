import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReactNode } from 'react'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { AyarDurumu } from '@/components/panel/ayar/ayar-durumu'
import { MagazaOdemeKargoEkrani } from '@/components/panel/ayar/magaza-odeme-kargo'
import { MagazaSiteBilgileriEkrani } from '@/components/panel/ayar/magaza-site-bilgileri'
import type { MagazaMetni } from '@/components/panel/ayar/magaza-metin'
import { MagazaYasalEkrani } from '@/components/panel/ayar/magaza-yasal'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, sayfaAdresi } from '@/lib/panel/adres'
import { magazaAyariniOku, satisAcikMiOku } from '@/lib/panel/ayar/magaza-okuma'
import type { MagazaKaydetEylemi } from '@/lib/panel/ayar/magaza-yazma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { rotaAdresi } from '@/lib/rota'

import { magazaMetniDilden } from './metin-dilden'

export type MagazaSekmesi = 'odeme-kargo' | 'yasal' | 'site-bilgileri'

/** Sekme → sayfa kimliği (`data-sayfa`), başlık ve alt satır anahtarı (MA-1). */
const SEKMELER: Readonly<Record<MagazaSekmesi, { sayfa: string; baslik: string; alt: string }>> = {
  'odeme-kargo': { sayfa: 'ayar-odeme-kargo', baslik: 'pn.site-satis', alt: 'ma.alt-odeme' },
  yasal: { sayfa: 'ayar-yasal', baslik: 'pn.site-yasal', alt: 'ma.alt-yasal' },
  'site-bilgileri': { sayfa: 'ayar-site-bilgileri', baslik: 'pn.site-bilgi', alt: 'ma.alt-site' },
}

const DURUM_ANAHTARLARI = { olculemedi: 'fb.magaza-okunamadi', yetkisiz: 'fb.magaza-yetkisiz' } as const

/**
 * Mağaza ayarları sayfa GÖVDESİ (TSR-263): üretim sayfası (`sayfa.tsx` üzerinden `page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini çağıran belirler. Bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 * Yükleniyor: veri bölümü Suspense içinde. Okunamadı ve yetkisiz ayrı kartlardır; kayıt yoksa hata değil, alanlar "Tanımlı değil" ile çizilir.
 */
export function magazaGovdesi(sekme: MagazaSekmesi, dil: Dil, supabase: SupabaseClient<Database>, taban: string = PANEL_KOKU, kaydet?: MagazaKaydetEylemi): ReactNode {
  const metin = magazaMetniDilden(dil)
  // Mağaza sekmelerinde kırıntı ve geri oku YOKTUR (prototip MagazaAyar: başlık x24/x16 tek başına); yalnız Firma bilgileri kırıntılıdır. `taban` çağıranların imzası için durur.
  void taban
  return (
    <Suspense
      fallback={
        <main id="icerik" data-sayfa={SEKMELER[sekme].sayfa} data-durum="yukleniyor" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
          <h1 style={{ margin: 0 }}>{metin['ds.konum-yuk']}</h1>
          <LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />
        </main>
      }
    >
      <MagazaVerisi supabase={supabase} dil={dil} metin={metin} sekme={sekme} kaydet={kaydet} />
    </Suspense>
  )
}

/** Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz. */
async function MagazaVerisi({ supabase, dil, metin, sekme, kaydet }: { supabase: SupabaseClient<Database>; dil: Dil; metin: MagazaMetni; sekme: MagazaSekmesi; kaydet?: MagazaKaydetEylemi }) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await magazaAyariniOku(supabase, kiraci)
  const { sayfa, baslik, alt } = SEKMELER[sekme]
  if (okuma.durum !== 'tamam') return <AyarDurumu durum={okuma.durum} metin={metin} sayfa={sayfa} anahtarlar={DURUM_ANAHTARLARI} />
  const ortak = { baslik: metin[baslik] ?? '', alt: metin[alt] ?? '', sayfa, ayar: okuma.ayar, metin }
  if (sekme === 'yasal') {
    const adresler = { kvkk: rotaAdresi('sabit', 'yasal-kvkk', dil), mesafeli: rotaAdresi('sabit', 'yasal-mesafeli', dil), iade: rotaAdresi('sabit', 'yasal-iade', dil) }
    return <MagazaYasalEkrani {...ortak} adresler={adresler} />
  }
  if (sekme === 'site-bilgileri') return <MagazaSiteBilgileriEkrani {...ortak} damga={okuma.damga} katalogAdresi={sayfaAdresi(dil, 'urunler')} kaydet={kaydet} />
  // MM-9: satışın açık olup olmadığı yalnız RPC'den; istek kaydı bunu değiştirmez.
  const satis = await satisAcikMiOku(supabase)
  return <MagazaOdemeKargoEkrani {...ortak} satis={satis} dil={dil} />
}
