import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { KartDurumu } from '@/components/panel/urunler/kart-durumu'
import { KartKabugu, type KartKabuguProps } from '@/components/panel/urunler/kart-kabugu'
import type { UrunKartiMetni } from '@/components/panel/urunler/kart-metin'
import { AgacSekmesi, AltKutular, GorselSekmesi, IliskiSekmesi, TedarikSekmesi } from '@/components/panel/urunler/kart-sekme-govdeleri'
import { OzetBandi, UnopimBandi, YokSekmesi } from '@/components/panel/urunler/kart-sekmeleri'
import { adresAdiniOku, yanKipiMi } from '@/components/panel/urunler/yan-kip'
import type { Dil } from '@/lib/dil'
import { dilMi } from '@/lib/dil'
import { panelAdresi } from '@/lib/panel/adres'
import { teknikAlanlariOku } from '@/lib/panel/teknik-alanlar/okuma'
import { kartIliskileriniOku, type KartIliskiOkuma } from '@/lib/panel/urunler/kart-iliski'
import { kartGorselleriniOku, type KartGorselOkuma } from '@/lib/panel/urunler/kart-gorsel'
import { type KartKomsulari, komsulariOku } from '@/lib/panel/urunler/kart-komsu'
import { urunKartiniOku } from '@/lib/panel/urunler/kart-okuma'
import { type KartSozlugu, kartSozluguKur, turIlkUcAlan } from '@/lib/panel/urunler/kart-sozluk'
import { kartSekmesiMi, type KartSekmesi, type UrunKarti, YENI_URUN_KODU } from '@/lib/panel/urunler/kart-tipleri'
import { seriListesiAdresi } from '@/lib/panel/urunler/kart-yardim'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { serileriOku } from '@/lib/panel/urunler/okuma'
import type { SeriSecenegi } from '@/lib/panel/urunler/tipler'
import { rotaAdresi } from '@/lib/rota'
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
  const sorgu = await searchParams
  const ilkSekme = sekmeOku(sorgu)
  const yan = yanKipiMi(sorgu?.yan)
  const supabase = await supabaseSunucuIstemcisi()
  if (kod === YENI_URUN_KODU) {
    // Seri seçici seçenekleri (VB-4; ayrı seri RPC'si yok, EV-1): `serileriOku` (yönetici okuma politikası). Okunamazsa ya da boşsa Kaydet pasif, not yerinde.
    const seri = await serileriOku(supabase, await kiraciKimligiOku(supabase))
    // UK-19: `?ad=` model adını doldurur (teklifin hızlı ekleme kutusundan); `?yan=1` iş penceresi kipidir.
    return (
      <UrunKartiGovdesi
        kart={null}
        dil={lang}
        metin={metin}
        ilkSekme={ilkSekme}
        seriler={seri.durum === 'tamam' ? seri.seriler : []}
        seriDurumu={seri.durum}
        ilkAd={adresAdiniOku(sorgu?.ad)}
        yan={yan}
      />
    )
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
      <UrunKartiVerisi supabase={supabase} kod={kod} dil={lang} metin={metin} ilkSekme={ilkSekme} yan={yan} />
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
  yan: boolean
}

/**
 * Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz; yalnız "yok" 404'tür. Kart okunduktan sonra üç yardımcı okuma
 * birlikte koşar ve hiçbiri kartı düşürmez: ilişkiler (UK-15, EV-8), özellik sözlüğü (UK-10) ve komşu ürünler (UK-18). Okunamayan her biri kendi yerinde durum yazar.
 */
async function UrunKartiVerisi({ supabase, kod, dil, metin, ilkSekme, yan }: VeriProps) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await urunKartiniOku(supabase, kiraci, kod)
  if (okuma.durum === 'yok') notFound()
  if (okuma.durum !== 'tamam') return <KartDurumu durum={okuma.durum} metin={metin} />
  const [iliski, teknik, komsu, gorsel] = await Promise.all([
    kartIliskileriniOku(supabase, kiraci, okuma.kart.id),
    teknikAlanlariOku(supabase, kiraci),
    komsulariOku(supabase, kiraci, okuma.kart.sku, dil),
    kartGorselleriniOku(supabase, kiraci, okuma.kart.id),
  ])
  const sozluk = teknik.durum === 'tamam' ? kartSozluguKur(teknik.veri) : null
  // UK-22: teknik "eksik" ölçütü türün liste sütunlarındaki ilk üç alandır; tür listesi okunamadıysa ya da tür ad eşleşmesi bulunamadıysa `null` (kart "hiç değer yok" ölçütüne düşer).
  const teknikIlkUc = teknik.durum === 'tamam' ? turIlkUcAlan(teknik.veri, okuma.kart.turAdTr, okuma.kart.turAdEn) : null
  return <UrunKartiGovdesi kart={okuma.kart} dil={dil} metin={metin} ilkSekme={ilkSekme} seriler={[]} seriDurumu="tamam" yan={yan} iliski={iliski} sozluk={sozluk} komsu={komsu} gorsel={gorsel} teknikIlkUc={teknikIlkUc} />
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
  ilkAd = null,
  yan = false,
  iliski = { durum: 'bos' },
  sozluk = null,
  komsu,
  gorsel = { durum: 'bos' },
  teknikIlkUc = null,
}: {
  kart: UrunKarti | null
  dil: Dil
  metin: UrunKartiMetni
  ilkSekme: KartSekmesi
  seriler: readonly SeriSecenegi[]
  seriDurumu: 'tamam' | 'olculemedi'
  ilkAd?: string | null
  yan?: boolean
  iliski?: KartIliskiOkuma
  sozluk?: KartSozlugu | null
  komsu?: KartKomsulari
  gorsel?: KartGorselOkuma
  teknikIlkUc?: readonly string[] | null
}) {
  const kaynak = kart?.kaynak ?? 'panel'
  const unopim = kart !== null && kart.kaynak === 'unopim'
  const ad = kart === null ? null : dil === 'en' ? (kart.adEn ?? kart.adTr) : kart.adTr
  // Genel, Teknik ve Satış ve fiyat FORM olarak kabuğun içinde çizilir (kayıt durumu kabuktadır); veri ya da yazma yolu olmayan sekmeler burada,
  // prototipteki yerinde (D-4, D-7): Görseller ve belgeler, Tedarik, İlişkiler (okuma var), Ürün ağacı ve Geçmiş (OPS: yalnız "Henüz açık değil").
  const paneller = {
    gorsel: <GorselSekmesi metin={metin} dil={dil} />,
    tedarik: <TedarikSekmesi kart={kart} metin={metin} dil={dil} />,
    iliski: <IliskiSekmesi iliski={iliski} metin={metin} dil={dil} />,
    agac: <AgacSekmesi metin={metin} dil={dil} />,
    gecmis: <YokSekmesi baslik={metin[SEKME_ADI.gecmis] ?? ''} metin={metin} />,
  }
  const konum: KartKabuguProps['konum'] =
    kart === null
      ? [{ ad: metin['pn.urunler'] ?? '', href: panelAdresi(dil, 'urunler') }, { ad: metin['pk.yeni'] ?? '' }]
      : [
          { ad: metin['pn.urunler'] ?? '', href: panelAdresi(dil, 'urunler') },
          // UK-1: seri adı tıklanır, seri listesine seri adıyla süzgeçli döner.
          ...(kart.seriAd === null ? [] : [{ ad: kart.seriAd, href: seriListesiAdresi(dil, kart.seriAd) }]),
          { ad: ad ?? kart.sku },
        ]
  // UK-5: "Sitede gör" yalnız yayındaki kayıtlı üründe ve vitrin adresi (rota tablosu, dil önekiyle) varsa; adres elle yazılmaz.
  const sitedeGor = kart !== null && kart.durum === 'yayinda' ? rotaAdresi('urun', kart.sku, dil) : null
  return (
    <KartKabugu
      baslik={ad ?? metin['pk.yeni'] ?? ''}
      alt={kart === null ? (metin['pk.alt'] ?? '') : `${kart.sku} · ${metin[unopim ? 'pk.alt-merkezi' : 'pk.alt'] ?? ''}`}
      konum={konum}
      yeni={kart === null}
      eylemler={kart === null ? ['foyden'] : [...(unopim ? [] : (['foyden'] as const)), 'sitede-gor', 'stok-hareket']}
      metin={metin}
      ilkSekme={ilkSekme}
      ozet={kart === null ? undefined : <OzetBandi kart={kart} metin={metin} dil={dil} gorsel={gorsel} />}
      bant={unopim ? <UnopimBandi metin={metin} /> : undefined}
      komsu={komsu}
      sitedeGor={sitedeGor}
      iliskiOkuma={iliski}
      teknikIlkUc={teknikIlkUc}
      altKutular={kart === null ? undefined : <AltKutular iliski={iliski} metin={metin} dil={dil} />}
      form={{ kart, kaynak, dil, seriler, seriDurumu, kaydet: kaydetUrun, ekle: ekleUrun, sozluk, ilkAd, yan }}
      paneller={paneller}
    />
  )
}
