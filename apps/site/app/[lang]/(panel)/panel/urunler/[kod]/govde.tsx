import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import type { ReactElement } from 'react'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { KartDurumu } from '@/components/panel/urunler/kart-durumu'
import { KartKabugu, type KartKabuguProps } from '@/components/panel/urunler/kart-kabugu'
import type { OlcumEk } from '@/components/panel/urunler/olcum-ek'
import type { UrunKartiMetni } from '@/components/panel/urunler/kart-metin'
import { AgacSekmesi, AltKutular, GecmisSekmesi, GorselSekmesi, IliskiSekmesi, TedarikSekmesi } from '@/components/panel/urunler/kart-sekme-govdeleri'
import { OzetFoto, OzetStok } from '@/components/panel/urunler/kart-sekmeleri'
import { adresAdiniOku, yanKipiMi } from '@/components/panel/urunler/yan-kip'
import type { Dil } from '@/lib/dil'
import { KURULU_SAYFALAR, PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { teknikAlanlariOku } from '@/lib/panel/teknik-alanlar/okuma'
import { kartIliskileriniOku, type KartIliskiOkuma } from '@/lib/panel/urunler/kart-iliski'
import { kartBelgesiniOku, type KartBelgeOkuma } from '@/lib/panel/urunler/kart-belge'
import { kartGorselleriniOku, type KartGorselOkuma } from '@/lib/panel/urunler/kart-gorsel'
import { type KartKomsulari, komsulariOku } from '@/lib/panel/urunler/kart-komsu'
import { urunKartiniOku } from '@/lib/panel/urunler/kart-okuma'
import { type KartSozlugu, kartSozluguKur, turIlkUcAlan, turKodu, turKolonlari } from '@/lib/panel/urunler/kart-sozluk'
import { kartSekmesiMi, type KartSekmesi, type UrunKarti, YENI_URUN_KODU } from '@/lib/panel/urunler/kart-tipleri'
import { seriListesiAdresi } from '@/lib/panel/urunler/kart-yardim'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { serileriOku } from '@/lib/panel/urunler/okuma'
import type { SeriSecenegi } from '@/lib/panel/urunler/tipler'
import type { EkleEylemi, KaydetEylemi } from '@/lib/panel/urunler/yazma-tipleri'
import { seriBaglariniOku, yeniSeriSecenekleriniOku } from '@/lib/panel/urunler/yeni-seri-okuma'
import type { SeriBagOkuma, SeriEkleEylemi, YeniSeriSecenekleri } from '@/lib/panel/urunler/yeni-seri-tipleri'
import { rotaAdresi } from '@/lib/rota'

import { urunKartiMetniDilden } from './metin-dilden'

/**
 * Panel › Ürün kartı sayfa GÖVDESİ (TSR-260, URN-404; şartname UK-1..UK-24, HL-1..HL-12): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer
 * (Ürünler listesindeki `govde.tsx` kalıbı). İstemci, ham adres kodu, adres sorgusu ve yazma eylemleri PARAMETREDİR; bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 * Üretim sayfası gerçek sunucu eylemlerini (`eylemler.ts`) verir; ölçüm yolu yazmayan eylemler verir. Veri yalnız verilen istemciyle ve iki okuma RPC'siyle okunur
 * (`lib/panel/urunler/kart-okuma.ts`). `yeni` özel koddur: yeni ürün formu (seri seçici `serileriOku`). Kayıt yok ya da başka kiracı → 404 (ayırt edilemez, HL-2);
 * okuma hatası ve yetkisizlik ayrı kartlardır (HL-3, HL-4), hata boş kayıt gibi gösterilmez. Yükleniyor (HL-1): veri bölümü Suspense içinde, iskelet
 * `LoadingSkeleton`; `loading.tsx` eklenemez (panel segmentinde zaten vardır, `loading-kapsami.test.ts` başka segmenti reddeder).
 */

export interface UrunKartiEylemleri {
  kaydet: KaydetEylemi
  ekle: EkleEylemi
  /** "+ Yeni seri" (URN-409): yalnız üretim sayfası verir; ölçüm yolu yazmaz, eylem yoksa seri açılamaz (`kayit-yapilamadi`). */
  seriEkle?: SeriEkleEylemi
}

export interface UrunKartiGovdeGirdisi {
  supabase: SupabaseClient<Database>
  lang: Dil
  /** Adres parçası (kodlu olabilir). */
  kod: string
  /** Adres sorgusu (`?sekme=`, `?yan=`, `?ad=`). */
  sorgu: Record<string, string | string[] | undefined> | undefined
  eylemler: UrunKartiEylemleri
  /** Kırıntı adres tabanı: üretimde `panel`, ölçüm yolunda `panel-olcum`. */
  taban?: string
  /**
   * "+ Yeni seri" tür ve marka listesi. Verilmezse veritabanından okunur (üretim). YALNIZ ölçüm rotası verir: bir liste (`?yeniseri=1` sahte örnek) ya da `'kapali'` (blok eski kapalı görünümünde kalır,
   * liste ve seri eylemi yok). Üretim sayfası bu alanı vermez.
   */
  yeniSeriSecenekleri?: YeniSeriSecenekleri | 'kapali'
  /** Ölçüm ek verisi: YALNIZ `(panel-olcum)` rotası verir (prototip değerleri). Üretim sayfası vermez; kutular "Henüz açık değil" der. */
  olcumEk?: OlcumEk
}

export async function UrunKartiSayfaGovdesi({ supabase, lang, kod: hamKod, sorgu, eylemler, taban = PANEL_KOKU, olcumEk, yeniSeriSecenekleri }: UrunKartiGovdeGirdisi): Promise<ReactElement> {
  const kod = kodCoz(hamKod)
  const metin = urunKartiMetniDilden(lang)
  const ilkSekme = sekmeOku(sorgu)
  const yan = yanKipiMi(sorgu?.yan)
  if (kod === YENI_URUN_KODU) {
    // Seri seçici seçenekleri (VB-4; ayrı seri RPC'si yok, EV-1): `serileriOku` (yönetici okuma politikası). Okunamazsa ya da boşsa Kaydet pasif, not yerinde.
    const kiraci = await kiraciKimligiOku(supabase)
    // "+ Yeni seri" bloğunun Tür (yayında yaprak kategoriler) ve Marka listeleri (URN-409); biri okunamazsa öteki yine gelir, okunamayan kendi yerinde yazılır.
    const [seri, okunanYeniSeri] = await Promise.all([serileriOku(supabase, kiraci), yeniSeriSecenekleri === undefined ? yeniSeriSecenekleriniOku(supabase, kiraci) : Promise.resolve(undefined)])
    const yeniSeri = yeniSeriSecenekleri === 'kapali' ? undefined : (yeniSeriSecenekleri ?? okunanYeniSeri)
    // UK-19: `?ad=` model adını doldurur (teklifin hızlı ekleme kutusundan); `?yan=1` iş penceresi kipidir.
    return (
      <UrunKartiGovdesi
        kart={null}
        dil={lang}
        metin={metin}
        ilkSekme={ilkSekme}
        seriler={seri.durum === 'tamam' ? seri.seriler : []}
        seriDurumu={seri.durum}
        yeniSeri={yeniSeri}
        ilkAd={adresAdiniOku(sorgu?.ad)}
        yan={yan}
        eylemler={eylemler}
        taban={taban}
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
      <UrunKartiVerisi supabase={supabase} kod={kod} dil={lang} metin={metin} ilkSekme={ilkSekme} yan={yan} eylemler={eylemler} taban={taban} olcumEk={olcumEk} yeniSeriSecenekleri={yeniSeriSecenekleri} />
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
  eylemler: UrunKartiEylemleri
  taban: string
  olcumEk?: OlcumEk
  yeniSeriSecenekleri?: YeniSeriSecenekleri | 'kapali'
}

/**
 * Veriyi okuyan sunucu bileşeni (Suspense içinde). Okuma hataları durum olarak döner, fırlatmaz; yalnız "yok" 404'tür. Kart okunduktan sonra üç yardımcı okuma
 * birlikte koşar ve hiçbiri kartı düşürmez: ilişkiler (UK-15, EV-8), özellik sözlüğü (UK-10) ve komşu ürünler (UK-18). Okunamayan her biri kendi yerinde durum yazar.
 */
async function UrunKartiVerisi({ supabase, kod, dil, metin, ilkSekme, yan, eylemler, taban, olcumEk, yeniSeriSecenekleri }: VeriProps) {
  const kiraci = await kiraciKimligiOku(supabase)
  const okuma = await urunKartiniOku(supabase, kiraci, kod)
  if (okuma.durum === 'yok') notFound()
  if (okuma.durum !== 'tamam') return <KartDurumu durum={okuma.durum} metin={metin} />
  // URN-430: Seri yalnız elle eklenen (kaynak = panel) ürün kartında seçilir; katalog (UnoPIM) ürününde okuma yapılmaz, seri salt okunur kalır. Bütün seriler listelenir (marka süzgeci yok):
  // yanlış markanın serisinde açılmış ürünü düzeltmek asıl iştir. Tür, marka ve seri → (tür, marka) bağı özet için okunur; biri okunamazsa kendi yerinde "–" yazar, kart düşmez.
  const seriDuzenlenir = okuma.kart.kaynak === 'panel'
  const [iliski, teknik, komsu, gorsel, belge, seriOkuma, okunanYeniSeri, seriBaglari] = await Promise.all([
    kartIliskileriniOku(supabase, kiraci, okuma.kart.id),
    teknikAlanlariOku(supabase, kiraci),
    komsulariOku(supabase, kiraci, okuma.kart.sku, dil),
    kartGorselleriniOku(supabase, kiraci, okuma.kart.id),
    // URN-423 C: Belgeler vitrinle aynı dizinden (`lib/belgeler/veri`), serinin `kod`'uyla; okunamayan belge kartı düşürmez, kendi yerinde yazılır.
    kartBelgesiniOku(supabase, kiraci, okuma.kart.aileId),
    seriDuzenlenir ? serileriOku(supabase, kiraci) : Promise.resolve(null),
    seriDuzenlenir && yeniSeriSecenekleri === undefined ? yeniSeriSecenekleriniOku(supabase, kiraci) : Promise.resolve(undefined),
    seriDuzenlenir ? seriBaglariniOku(supabase, kiraci) : Promise.resolve(undefined),
  ])
  const yeniSeri = !seriDuzenlenir || yeniSeriSecenekleri === 'kapali' ? undefined : (yeniSeriSecenekleri ?? okunanYeniSeri)
  const sozluk = teknik.durum === 'tamam' ? kartSozluguKur(teknik.veri) : null
  // UK-22: teknik "eksik" ölçütü türün liste sütunlarındaki ilk üç alandır; tür listesi okunamadıysa ya da tür ad eşleşmesi bulunamadıysa `null` (kart "hiç değer yok" ölçütüne düşer).
  const teknikIlkUc = teknik.durum === 'tamam' ? turIlkUcAlan(teknik.veri, okuma.kart.turAdTr, okuma.kart.turAdEn) : null
  // URN-423: Teknik sekmesi sırası ve "listede görünür" bayrağı türün TÜM liste sütunlarından (aynı tür eşleşmesi); çözülemezse `null` (sözlük sırası, bayrak yok).
  const teknikKolonlari = teknik.durum === 'tamam' ? turKolonlari(teknik.veri, okuma.kart.turAdTr, okuma.kart.turAdEn) : null
  // URN-423: Genel özeti için türün kategori kodu (vitrin kartının sütun seçimi); çözülemezse `null` (özet yalnız Seri, Tür, Marka).
  const turKod = teknik.durum === 'tamam' ? turKodu(teknik.veri, okuma.kart.turAdTr, okuma.kart.turAdEn) : null
  return (
    <UrunKartiGovdesi
      kart={okuma.kart}
      dil={dil}
      metin={metin}
      ilkSekme={ilkSekme}
      seriler={seriOkuma !== null && seriOkuma.durum === 'tamam' ? seriOkuma.seriler : []}
      seriDurumu={seriOkuma === null || seriOkuma.durum === 'tamam' ? 'tamam' : 'olculemedi'}
      yeniSeri={yeniSeri}
      seriBaglari={seriBaglari}
      yan={yan}
      iliski={iliski}
      sozluk={sozluk}
      komsu={komsu}
      gorsel={gorsel}
      belge={belge}
      teknikIlkUc={teknikIlkUc}
      teknikKolonlari={teknikKolonlari}
      turKodu={turKod}
      eylemler={eylemler}
      taban={taban}
      olcumEk={olcumEk}
    />
  )
}

/** `kart` null = yeni ürün kabuğu (HL-5). */
function UrunKartiGovdesi({
  kart,
  dil,
  metin,
  ilkSekme,
  seriler,
  seriDurumu,
  yeniSeri,
  seriBaglari,
  ilkAd = null,
  yan = false,
  iliski = { durum: 'bos' },
  sozluk = null,
  komsu,
  gorsel = { durum: 'bos' },
  belge = { durum: 'bos' },
  teknikIlkUc = null,
  teknikKolonlari = null,
  turKodu = null,
  eylemler,
  taban,
  olcumEk,
}: {
  kart: UrunKarti | null
  dil: Dil
  metin: UrunKartiMetni
  ilkSekme: KartSekmesi
  seriler: readonly SeriSecenegi[]
  seriDurumu: 'tamam' | 'olculemedi'
  yeniSeri?: YeniSeriSecenekleri
  seriBaglari?: SeriBagOkuma
  ilkAd?: string | null
  yan?: boolean
  iliski?: KartIliskiOkuma
  sozluk?: KartSozlugu | null
  komsu?: KartKomsulari
  gorsel?: KartGorselOkuma
  belge?: KartBelgeOkuma
  teknikIlkUc?: readonly string[] | null
  teknikKolonlari?: readonly string[] | null
  turKodu?: string | null
  eylemler: UrunKartiEylemleri
  taban: string
  olcumEk?: OlcumEk
}) {
  const kaynak = kart?.kaynak ?? 'panel'
  const unopim = kart !== null && kart.kaynak === 'unopim'
  const ad = kart === null ? null : dil === 'en' ? (kart.adEn ?? kart.adTr) : kart.adTr
  // Genel, Teknik ve Satış ve fiyat FORM olarak kabuğun içinde çizilir (kayıt durumu kabuktadır); veri ya da yazma yolu olmayan sekmeler burada,
  // prototipteki yerinde (D-4, D-7): Görseller ve belgeler (okunan fotoğraflar gösterilir), Tedarik, İlişkiler (okuma var), Ürün ağacı ve Geçmiş (OPS: yalnız "Henüz açık değil").
  const paneller = {
    gorsel: <GorselSekmesi metin={metin} dil={dil} gorsel={gorsel} belge={belge} ad={ad ?? ''} merkezi={unopim} />,
    tedarik: <TedarikSekmesi kart={kart} metin={metin} dil={dil} />,
    iliski: <IliskiSekmesi iliski={iliski} metin={metin} dil={dil} kartTaban={taban} />,
    agac: <AgacSekmesi metin={metin} dil={dil} yeni={kart === null} />,
    gecmis: <GecmisSekmesi metin={metin} yeni={kart === null} />,
  }
  const urunlerAdresi = tabanAdresi(taban, dil, KURULU_SAYFALAR.urunler ?? 'urunler')
  const konum: KartKabuguProps['konum'] =
    kart === null
      ? [{ ad: metin['pn.urunler'] ?? '', href: urunlerAdresi }, { ad: metin['pk.yeni'] ?? '' }]
      : [
          { ad: metin['pn.urunler'] ?? '', href: urunlerAdresi },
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
      foto={kart === null ? undefined : <OzetFoto kart={kart} metin={metin} dil={dil} gorsel={gorsel} />}
      stok={kart === null ? undefined : <OzetStok kart={kart} metin={metin} dil={dil} gorsel={gorsel} olcumEk={olcumEk} />}
      komsu={komsu}
      sitedeGor={sitedeGor}
      iliskiOkuma={iliski}
      teknikIlkUc={teknikIlkUc}
      olcumEk={olcumEk}
      altKutular={kart === null ? undefined : <AltKutular iliski={iliski} metin={metin} dil={dil} kartTaban={taban} />}
      form={{ kart, kaynak, dil, seriler, seriDurumu, yeniSeri, seriBaglari, kaydet: eylemler.kaydet, ekle: eylemler.ekle, seriEkle: eylemler.seriEkle, sozluk, listeKolonlari: teknikKolonlari, turKodu, ilkAd, yan, kartTaban: taban }}
      paneller={paneller}
    />
  )
}
