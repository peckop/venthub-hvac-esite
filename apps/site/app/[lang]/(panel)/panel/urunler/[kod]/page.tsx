import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { type ReactNode, Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { KartDurumu } from '@/components/panel/urunler/kart-durumu'
import { KartKabugu, type KartKabuguProps } from '@/components/panel/urunler/kart-kabugu'
import type { UrunKartiMetni } from '@/components/panel/urunler/kart-metin'
import { OzetBandi, UnopimBandi, YokSekmesi } from '@/components/panel/urunler/kart-sekmeleri'
import type { Dil } from '@/lib/dil'
import { dilMi } from '@/lib/dil'
import { panelAdresi } from '@/lib/panel/adres'
import { urunKartiniOku } from '@/lib/panel/urunler/kart-okuma'
import { kartSekmesiMi, type KartSekmesi, type UrunKarti, YENI_URUN_KODU } from '@/lib/panel/urunler/kart-tipleri'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { serileriOku } from '@/lib/panel/urunler/okuma'
import type { SeriSecenegi } from '@/lib/panel/urunler/tipler'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'

import { ekleUrun, kaydetUrun } from './eylemler'
import { urunKartiMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

/**
 * Panel › Ürün kartı (TSR-260 PR1 okuma ve çizim, PR2 yazma; şartname UK-1..UK-24, HL-1..HL-12). Kapı ilk satırda (INV-YENI-SITE-PANEL-KAPI-1).
 * Veri yalnız oturumlu sunucu istemcisiyle ve iki okuma RPC'siyle okunur (`lib/panel/urunler/kart-okuma.ts`); yönetici anahtarı yok. Yazma bu dosyada
 * DEĞİL, `eylemler.ts` sunucu eylemlerindedir (sayfa onları forma prop olarak verir). `yeni` özel koddur: yeni ürün formu (seri seçici `serileriOku`). Kayıt yok ya da başka kiracı → 404 (ayırt edilemez, HL-2);
 * okuma hatası ve yetkisizlik ayrı kartlardır (HL-3, HL-4), hata boş kayıt gibi gösterilmez. Yükleniyor (HL-1): veri bölümü Suspense içinde, iskelet
 * `LoadingSkeleton`; `loading.tsx` eklenemez (panel segmentinde zaten vardır, `loading-kapsami.test.ts` başka segmenti reddeder).
 */
export default async function UrunKartiSayfasi({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; kod: string }>
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  await panelKapisi()
  const { lang, kod: hamKod } = await params
  if (!dilMi(lang)) notFound()
  const kod = kodCoz(hamKod)
  const metin = urunKartiMetniDilden(lang)
  const ilkSekme = sekmeOku(await searchParams)
  const supabase = await supabaseSunucuIstemcisi()
  if (kod === YENI_URUN_KODU) {
    // Seri seçici seçenekleri (VB-4; ayrı seri RPC'si yok, EV-1): `serileriOku` (yönetici okuma politikası). Okunamazsa ya da boşsa Kaydet pasif, not yerinde.
    const seri = await serileriOku(supabase, await kiraciKimligiOku(supabase))
    return <UrunKartiGovdesi kart={null} dil={lang} metin={metin} ilkSekme={ilkSekme} seriler={seri.durum === 'tamam' ? seri.seriler : []} seriDurumu={seri.durum} />
  }
  return (
    <Suspense
      fallback={
        <main id="icerik" data-sayfa="urun-karti" data-durum="yukleniyor" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
          <h1 style={{ margin: 0 }}>{metin['ds.konum-yuk']}</h1>
          <LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />
        </main>
      }
    >
      <UrunKartiVerisi supabase={supabase} kod={kod} dil={lang} metin={metin} ilkSekme={ilkSekme} />
    </Suspense>
  )
}

/** Adres parçası kodlu gelebilir; bozuk kodlama kodu olduğu gibi bırakır (RPC'ye gitmeden geçersiz sayılır ya da bulunamaz). */
function kodCoz(ham: string): string {
  try {
    return decodeURIComponent(ham)
  } catch {
    return ham
  }
}

/** UK-2: açılışta adresteki `?sekme=` okunur; geçersiz ya da çoklu değer Genel'i açar. */
function sekmeOku(sorgu: Record<string, string | string[] | undefined> | undefined): KartSekmesi {
  const ham = sorgu?.sekme
  return kartSekmesiMi(ham) ? ham : 'genel'
}

interface VeriProps {
  supabase: SupabaseClient<Database>
  kod: string
  dil: Dil
  metin: UrunKartiMetni
  ilkSekme: KartSekmesi
}

/** Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz; yalnız "yok" 404'tür. */
async function UrunKartiVerisi({ supabase, kod, dil, metin, ilkSekme }: VeriProps) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await urunKartiniOku(supabase, kiraci, kod)
  if (okuma.durum === 'yok') notFound()
  if (okuma.durum !== 'tamam') return <KartDurumu durum={okuma.durum} metin={metin} />
  return <UrunKartiGovdesi kart={okuma.kart} dil={dil} metin={metin} ilkSekme={ilkSekme} seriler={[]} seriDurumu="tamam" />
}

const SEKME_ADI: Readonly<Record<KartSekmesi, string>> = {
  genel: 'pk.s-genel',
  teknik: 'pk.s-teknik',
  gorsel: 'pk.s-gorsel',
  satis: 'pk.s-satis',
  tedarik: 'pk.s-tedarik',
  iliski: 'pk.s-iliski',
  agac: 'pk.s-agac',
  gecmis: 'se.gecmis',
}

/** `kart` null = yeni ürün kabuğu (HL-5). */
function UrunKartiGovdesi({
  kart,
  dil,
  metin,
  ilkSekme,
  seriler,
  seriDurumu,
}: {
  kart: UrunKarti | null
  dil: Dil
  metin: UrunKartiMetni
  ilkSekme: KartSekmesi
  seriler: readonly SeriSecenegi[]
  seriDurumu: 'tamam' | 'olculemedi'
}) {
  const kaynak = kart?.kaynak ?? 'panel'
  const unopim = kart !== null && kart.kaynak === 'unopim'
  const ad = kart === null ? null : dil === 'en' ? (kart.adEn ?? kart.adTr) : kart.adTr
  const yok = (id: KartSekmesi): ReactNode => <YokSekmesi baslik={metin[SEKME_ADI[id]] ?? ''} metin={metin} />
  // Genel ve Teknik FORM olarak kabuğun içinde çizilir (kayıt durumu kabuktadır); yalnız arka ucu olmayan sekmeler burada.
  const paneller = {
    gorsel: yok('gorsel'),
    satis: yok('satis'),
    tedarik: yok('tedarik'),
    iliski: yok('iliski'),
    agac: yok('agac'),
    gecmis: yok('gecmis'),
  }
  const konum: KartKabuguProps['konum'] =
    kart === null
      ? [{ ad: metin['pn.urunler'] ?? '', href: panelAdresi(dil, 'urunler') }, { ad: metin['pk.yeni'] ?? '' }]
      : [
          { ad: metin['pn.urunler'] ?? '', href: panelAdresi(dil, 'urunler') },
          ...(kart.seriAd === null ? [] : [{ ad: kart.seriAd }]),
          { ad: ad ?? kart.sku },
        ]
  return (
    <KartKabugu
      baslik={ad ?? metin['pk.yeni'] ?? ''}
      alt={kart === null ? (metin['pk.alt'] ?? '') : `${kart.sku} · ${metin[unopim ? 'pk.alt-merkezi' : 'pk.alt'] ?? ''}`}
      konum={konum}
      yeni={kart === null}
      eylemler={kart === null ? ['foyden'] : [...(unopim ? [] : (['foyden'] as const)), 'sitede-gor', 'stok-hareket']}
      metin={metin}
      ilkSekme={ilkSekme}
      ozet={kart === null ? undefined : <OzetBandi kart={kart} metin={metin} dil={dil} />}
      bant={unopim ? <UnopimBandi metin={metin} /> : undefined}
      form={{ kart, kaynak, dil, seriler, seriDurumu, kaydet: kaydetUrun, ekle: ekleUrun }}
      paneller={paneller}
    />
  )
}
