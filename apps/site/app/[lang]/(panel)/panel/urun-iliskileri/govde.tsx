import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { metinDoldur } from '@/components/panel/liste/metin'
import { IliskiListe } from '@/components/panel/urun-iliskileri/iliski-liste'
import { TurKartlari } from '@/components/panel/urun-iliskileri/tur-kartlari'
import { IliskiYerlesimi } from '@/components/panel/urun-iliskileri/yerlesim'
import type { Dil } from '@/lib/dil'
import { adresiOku } from '@/lib/panel/liste/adres'
import { type IliskiMetni, TUR_AD_ANAHTARI } from '@/lib/panel/urun-iliskileri/metin'
import { iliskileriOku } from '@/lib/panel/urun-iliskileri/okuma'
import { adresliSatirlar, iliskiSayfasi, iliskiSayimlari, iliskiSorgusuUret, urunSecenekleri } from '@/lib/panel/urun-iliskileri/sorgu'
import type { IliskiTuru } from '@/lib/panel/urun-iliskileri/tipler'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'

import { iliskiMetniDilden } from './metin-dilden'

/**
 * Panel › Ürün ilişkileri sayfa GÖVDESİ (URN-383; şartname sartname-paneluruniliski UI-1..UI-8, prototip sayfa k-iliski): üretim sayfası (`page.tsx`) ve ölçüm yolu
 * (`(panel-olcum)`) AYNI gövdeyi çizer. İstemci ve `searchParams` PARAMETREDİR: kapıyı ve hangi istemcinin verildiğini sayfa belirler. Bu dosya kapı çağırmaz,
 * istemci kurmaz ve ortam bayrağı okumaz. SALT OKUNUR (UI-8): yazma yoktur, ilişki ürün kartı › İlişkiler sekmesinde yazılır.
 * Kiracı yalnız doğrulanmış belirteçten gelir (`kiraciKimligiOku`); yoksa okuma atılmaz ve "yetkisiz" gösterilir. "Kayıt yok", "okunamadı" ve "yetkisiz" ayrı
 * durumlardır; hata ayrıntısı ekrana yazılmaz. Arama, süzgeç, sıralama ve sayfa adrestedir (`lk-` parametreleri) ve sunucuda uygulanır (`lib/panel/urun-iliskileri/sorgu.ts`).
 * Tür kartı sayıları tablo okunabildiğinde (tamam ya da kayıt yok) gerçek sayıdır, kayıt yokken 0; okunamayan ya da yetkisiz durumda sayı yerine "Henüz açık değil" yazılır.
 */
export function UrunIliskileriGovdesi({ supabase, lang, arama }: { supabase: SupabaseClient<Database>; lang: Dil; arama?: Record<string, string | string[] | undefined> }) {
  const sorgu = iliskiSorgusuUret(arama)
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
  const okuma = await iliskileriOku(supabase, kiraci)
  const satirlar = okuma.durum === 'tamam' ? okuma.satirlar : []
  // Tablo okunabildiyse (tamam ya da kayıt yok) kart sayıları gerçektir: kayıt yokken beş tür de 0. Okunamayan ve yetkisiz durumda sayı bilinmez (null).
  const kartSayimlari = okuma.durum === 'tamam' || okuma.durum === 'bos' ? iliskiSayimlari(satirlar) : null
  const sayimlar = okuma.durum === 'tamam' ? kartSayimlari : null
  // Durum metni listenin alt şeridinde (prototipte PanelShell `durum`; Ürünler listesiyle aynı yer). Sayı bilinmiyorsa verilmez, şerit "{n} kayıt" yazar.
  const durumMetni = kartSayimlari === null ? undefined : metinDoldur(metin['pi.durum'] ?? '', { n: kartSayimlari.toplam, u: kartSayimlari.urun })
  const turAdi = (t: IliskiTuru): string => metin[TUR_AD_ANAHTARI[t]] ?? ''
  const sayfa = iliskiSayfasi(satirlar, adresiOku(sorgu), dil, turAdi)
  return (
    <>
      <IliskiYerlesimi
        kartlar={<TurKartlari sayimlar={kartSayimlari} metin={metin} />}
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
            durumMetni={durumMetni}
          />
        }
      />
    </>
  )
}
