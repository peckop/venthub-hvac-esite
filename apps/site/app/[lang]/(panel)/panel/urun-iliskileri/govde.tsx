import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { ListeSayfasi } from '@/components/panel/liste'
import { metinDoldur } from '@/components/panel/liste/metin'
import { IliskiListe, type IliskiListeDurumu } from '@/components/panel/urun-iliskileri/iliski-liste'
import { TurKartlari } from '@/components/panel/urun-iliskileri/tur-kartlari'
import { IliskiYerlesimi } from '@/components/panel/urun-iliskileri/yerlesim'
import type { Dil } from '@/lib/dil'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { adresiOku } from '@/lib/panel/liste/adres'
import type { SayfaOkumaSiniri } from '@/lib/panel/liste/sayfa-oku-siniri'
import { type IliskiMetni, TUR_AD_ANAHTARI } from '@/lib/panel/urun-iliskileri/metin'
import { iliskileriOku } from '@/lib/panel/urun-iliskileri/okuma'
import { adresliSatirlar, iliskiSayfasi, iliskiSayimlari, iliskiSorgusuUret, urunSecenekleri } from '@/lib/panel/urun-iliskileri/sorgu'
import type { IliskiOkuma, IliskiSatiri, IliskiTuru } from '@/lib/panel/urun-iliskileri/tipler'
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
export function UrunIliskileriGovdesi({ supabase, lang, arama, taban = PANEL_KOKU, kimlikleriOku, sinir }: { supabase: SupabaseClient<Database>; lang: Dil; arama?: Record<string, string | string[] | undefined>; taban?: string; kimlikleriOku?: (sorgu: string, dil: string) => Promise<KimlikSonucu>; sinir?: SayfaOkumaSiniri }) {
  const sorgu = iliskiSorgusuUret(arama)
  const metin = iliskiMetniDilden(lang)

  return (
    // Ortak liste sayfası kalıbı (prototip PanelShell desen="defter", PanelUrunIliski.dc.html:14): "Ana sayfa /" kırıntısı + H1 + alt metin, yan boşluk 24 (`ListeSayfasi`).
    <ListeSayfasi
      telefonUst="geri"
      telefonBaslikAraligi="dar"
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }}
      baslik={metin['pn.k-iliski'] ?? ''}
      alt={metin['pi.alt']}
    >
      {/* Yükleniyor: yalnız veri bölümü akar; başlık hemen gelir (kural 5: sınır uç bileşeni sarar, sayfa kökünü değil). */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={6} etiket={metin['liste.yukleniyor']} />}>
        <IliskiVerisi supabase={supabase} sorgu={sorgu} dil={lang} metin={metin} kimlikleriOku={kimlikleriOku} sinir={sinir} />
      </Suspense>
    </ListeSayfasi>
  )
}

interface VeriProps {
  supabase: SupabaseClient<Database>
  sorgu: string
  dil: Dil
  metin: IliskiMetni
  kimlikleriOku?: (sorgu: string, dil: string) => Promise<KimlikSonucu>
  /** Tam tarama okumasının oran sınırı (URN-438). Üretim sayfası verir; ölçüm yolu VERMEZ (sahte istemci sınıra takılmaz). */
  sinir?: SayfaOkumaSiniri
}

/**
 * Okuma: üretimde (`sinir` verilmiş) oran sınırından geçer ve kiracı sınırın doğruladığı belirteçten gelir; ölçüm yolunda (`sinir` yok) ya da kimlik çözülemediyse
 * MEVCUT yol (`kiraciKimligiOku`; kiracı yoksa `iliskileriOku` sorgu atmadan yetkisiz döner).
 */
async function iliskiOkumasi(supabase: SupabaseClient<Database>, sinir: SayfaOkumaSiniri | undefined): Promise<IliskiOkuma | { readonly durum: 'cok-istek' }> {
  if (sinir !== undefined) {
    const sonuc = await sinir((kiraci) => iliskileriOku(supabase, kiraci))
    if (sonuc.durum === 'tamam') return sonuc.deger
    if (sonuc.durum === 'cok-istek') return { durum: 'cok-istek' }
  }
  return iliskileriOku(supabase, await kiraciKimligiOku(supabase))
}

/** Veriyi hazırlayan sunucu bileşeni (Suspense içinde). Okuma durumları fırlatmaz; ayrıntı kullanıcıya sızmaz. */
async function IliskiVerisi({ supabase, sorgu, dil, metin, kimlikleriOku, sinir }: VeriProps) {
  const okuma = await iliskiOkumasi(supabase, sinir)
  // Sınır doldu: okuma yapılmadı; tek uyarı satırı, görünür ileti sözlükteki `liste.cok-istek`.
  if (okuma.durum === 'cok-istek') return <p role="alert" data-cok-istek="">{metin['liste.cok-istek']}</p>
  return <IliskiGorunumu durum={okuma.durum} satirlar={okuma.durum === 'tamam' ? okuma.satirlar : []} sorgu={sorgu} dil={dil} metin={metin} kimlikleriOku={kimlikleriOku} />
}

/** Okunmuş ilişkileri çizen eşzamanlı bölüm (kartlar + liste); ölçüm koşumları veri okumadan bu bölümü çizer. */
export function IliskiGorunumu({ durum, satirlar, sorgu, dil, metin, kimlikleriOku }: { durum: IliskiListeDurumu; satirlar: readonly IliskiSatiri[]; sorgu: string; dil: Dil; metin: IliskiMetni; kimlikleriOku?: (sorgu: string, dil: string) => Promise<KimlikSonucu> }) {
  // Tablo okunabildiyse (tamam ya da kayıt yok) kart sayıları gerçektir: kayıt yokken beş tür de 0. Okunamayan ve yetkisiz durumda sayı bilinmez (null).
  const kartSayimlari = durum === 'tamam' || durum === 'bos' ? iliskiSayimlari(satirlar) : null
  const sayimlar = durum === 'tamam' ? kartSayimlari : null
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
            durum={durum}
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
            kimlikleriOku={kimlikleriOku}
          />
        }
      />
    </>
  )
}
