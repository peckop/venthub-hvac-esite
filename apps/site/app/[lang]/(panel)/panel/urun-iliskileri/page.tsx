import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { IliskiListe } from '@/components/panel/urun-iliskileri/iliski-liste'
import { TurKartlari } from '@/components/panel/urun-iliskileri/tur-kartlari'
import { IliskiYerlesimi } from '@/components/panel/urun-iliskileri/yerlesim'
import { metinDoldur } from '@/components/panel/liste/metin'
import type { Dil } from '@/lib/dil'
import { dilMi } from '@/lib/dil'
import { adresiOku } from '@/lib/panel/liste/adres'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { type IliskiMetni, TUR_AD_ANAHTARI } from '@/lib/panel/urun-iliskileri/metin'
import { adresliSatirlar, iliskiSayfasi, iliskiSayimlari, iliskiSorgusuUret, urunSecenekleri } from '@/lib/panel/urun-iliskileri/sorgu'
import type { IliskiOkuma, IliskiTuru } from '@/lib/panel/urun-iliskileri/tipler'
import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'
import { panelKapisi } from '@/lib/yetki'
import { iliskiMetniDilden } from './metin-dilden'

export const dynamic = 'force-dynamic'

/**
 * Panel › Katalog › Ayarlar › Ürün ilişkileri (URN-383; şartname sartname-paneluruniliski UI-1..UI-8, prototip sayfa k-iliski): SALT OKUNUR genel bakış.
 * Kapı ilk satırda (bunu page.test.tsx ölçer). Yazma yoktur (UI-8): ilişki ürün kartı › İlişkiler sekmesinde yazılır. Kiracı yalnız doğrulanmış belirteçten gelir
 * (`kiraciKimligiOku`); yoksa okuma atılmaz ve "yetkisiz" gösterilir. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı durumlardır; hata ayrıntısı ekrana yazılmaz.
 * Arama, süzgeç, sıralama ve sayfa adrestedir (`lk-` parametreleri) ve burada, sunucuda uygulanır (`lib/panel/urun-iliskileri/sorgu.ts`).
 *
 * OKUMA HENÜZ BAĞLI DEĞİL: `katalog_model_iliski` tablosu (ALTYAPI B1) ve DB tipi master'da yok. Bu yüzden aşağıdaki `IliskiVerisi` okuma yapmaz, "kayıt yok" durumunu çizer
 * ve tür kartlarında sayı yerine "Henüz açık değil" yazar (uydurma 0 yok).
 * BAĞLANMA NOKTASI: `IliskiVerisi` içindeki `okuma` ataması `iliskileriOku(supabase, kiraci)` çağrısıyla değişir (imza ve çözüm adımları `lib/panel/urun-iliskileri/okuma.ts`
 * üst yorumunda); bağlanınca `bos` durumunda tür kartı sayıları 0 gösterilir (`sayimlar` boş dizi sayımı olur).
 */
export default async function UrunIliskileriSayfasi({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  await panelKapisi()
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  const sorgu = iliskiSorgusuUret(await searchParams)
  const supabase = await supabaseSunucuIstemcisi()
  const metin = iliskiMetniDilden(lang)

  return (
    <main id="icerik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16)' }}>
      <header>
        <h1 style={{ margin: 0 }}>{metin['pn.k-iliski']}</h1>
        <p style={{ margin: 0 }}>{metin['pi.alt']}</p>
      </header>
      {/* Yükleniyor: yalnız veri bölümü akar; başlık hemen gelir (kural 5: sınır uç bileşeni sarar, sayfa kökünü değil). */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['liste.yukleniyor']} />}>
        <IliskiVerisi supabase={supabase} sorgu={sorgu} dil={lang} metin={metin} />
      </Suspense>
    </main>
  )
}

interface VeriProps {
  supabase: SupabaseClient<Database>
  sorgu: string
  dil: Dil
  metin: IliskiMetni
}

/** Veriyi hazırlayan sunucu bileşeni (Suspense içinde). Okuma durumları fırlatmaz; ayrıntı kullanıcıya sızmaz. */
async function IliskiVerisi({ supabase, sorgu, dil, metin }: VeriProps) {
  const kiraci = await kiraciKimligiOku(supabase)
  // BAĞLANMA NOKTASI (yukarıdaki yoruma bak): tablo gelince bu satır `await iliskileriOku(supabase, kiraci)` olur.
  const okuma: IliskiOkuma = kiraci === null ? { durum: 'yetkisiz' } : { durum: 'bos' }
  const satirlar = okuma.durum === 'tamam' ? okuma.satirlar : []
  const sayimlar = okuma.durum === 'tamam' ? iliskiSayimlari(satirlar) : null
  const turAdi = (t: IliskiTuru): string => metin[TUR_AD_ANAHTARI[t]] ?? ''
  const sayfa = iliskiSayfasi(satirlar, adresiOku(sorgu), dil, turAdi)
  return (
    <>
      {sayimlar === null ? null : (
        <p data-iliski-durum="">{metinDoldur(metin['pi.durum'] ?? '', { n: sayimlar.toplam, u: sayimlar.urun })}</p>
      )}
      <IliskiYerlesimi
        kartlar={<TurKartlari sayimlar={sayimlar} metin={metin} />}
        liste={
          <IliskiListe
            durum={okuma.durum}
            satirlar={adresliSatirlar(sayfa.satirlar, dil)}
            toplam={sayfa.toplam}
            sayfa={sayfa.sayfa}
            boyut={sayfa.boyut}
            sorgu={sorgu}
            sayimlar={sayimlar}
            urunSecenekleri={urunSecenekleri(satirlar, dil)}
            dil={dil}
            metin={metin}
          />
        }
      />
    </>
  )
}
