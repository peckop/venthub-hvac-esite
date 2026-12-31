'use client'

import { useRouter } from 'next/navigation'

import { type ListeBakisi, type ListeEylemi, type ListeSutunu, SunucuListe } from '@/components/panel/liste'
import type { KimlikSonucu } from '@/lib/panel/liste/tipler'
import { type IliskiMetni, TUR_AD_ANAHTARI } from '@/lib/panel/urun-iliskileri/metin'
import { gorunenAd, type IliskiListeSatiri, type IliskiSayimlari, SIRA_ILISKI, SIRA_ILISKILI, SIRA_URUN, SUZGEC_ILISKI, SUZGEC_URUN } from '@/lib/panel/urun-iliskileri/sorgu'
import { ILISKI_TURLERI, type IliskiTuru } from '@/lib/panel/urun-iliskileri/tipler'

/**
 * Panel › Ürün ilişkileri tablosu (URN-383; UI-3, UI-4, UI-5, UI-8). SALT OKUNUR: yazma yolu yoktur (ilişki ürün kartı › İlişkiler sekmesinde yazılır).
 * Ortak liste kalıbının SUNUCU kipiyle çizilir: arama, İlişki ve Ürün süzgeçleri, sıralama ve sayfa (50) adrestedir (`lk-` parametreleri); sayfa satırlarını sunucu
 * bileşeni verir. Sütunlar: Ürün (kaynak; altında kod), İlişkili ürün (altında kod), İlişki (tür adı). Tek tık hızlı bakışı açar; çift tık ya da Enter kaynak ürünün
 * kartını İlişkiler sekmesiyle açar (menü: aynı iki kart). İlk hücre (Ürün) prototipteki gibi ad + altında kod, ilk hücre düğmesi (DS ilk hücre kalıbı: bold lacivert, altı çizili değil) basılınca kaynak ürünün kartını İlişkiler sekmesiyle açar (PanelUrunIliski ölçümü 26 Aralık: 600 ağırlık, 2 satır).
 */

export type IliskiListeDurumu = 'tamam' | 'bos' | 'yetkisiz' | 'olculemedi'

export interface IliskiListeProps {
  durum: IliskiListeDurumu
  satirlar: readonly IliskiListeSatiri[]
  toplam: number
  sayfa: number
  boyut: number
  /** Sayfanın searchParams'ından üretilmiş `lk-` sorgusu. */
  sorgu: string
  /** BÜTÜN ilişkilerin sayımı (süzgeç adetleri); veri yokken null (süzgeç bloğu çizilmez). */
  sayimlar: IliskiSayimlari | null
  urunSecenekleri: ReadonlyArray<{ deger: string; ad: string; n: number }>
  dil: 'tr' | 'en'
  metin: IliskiMetni
  /** Alt durum şeridi metni ("{n} ilişki · {u} ürün", prototipte PanelShell `durum` alanı); verilmezse kalıp "{n} kayıt" yazar. */
  durumMetni?: string
  /** "Süzgece uyan N satırın hepsini seç" (URN-435): sunucu eylemi (kimlik eylemi). Verilmezse (ölçüm yolu) düğme çıkmaz. */
  kimlikleriOku?: (sorgu: string, dil: string) => Promise<KimlikSonucu>
}

const KOK_STILI = { display: "flex", flexDirection: "column", flex: "1 0 auto" } as const

export function IliskiListe(p: IliskiListeProps) {
  const router = useRouter()
  const { metin, dil, kimlikleriOku } = p
  const M = (k: string): string => metin[k] ?? ''
  const turAdi = (t: IliskiTuru): string => M(TUR_AD_ANAHTARI[t])
  const kaynakAdi = (s: IliskiListeSatiri): string => gorunenAd(s.kaynakKodu, s.kaynakAdTr, s.kaynakAdEn, dil)
  const hedefAdi = (s: IliskiListeSatiri): string => gorunenAd(s.hedefKodu, s.hedefAdTr, s.hedefAdEn, dil)
  const kaynakKartiniAc = (s: IliskiListeSatiri): void => router.push(s.kaynakAdresi)
  const hedefKartiniAc = (s: IliskiListeSatiri): void => router.push(s.hedefAdresi)

  const sutunlar: ListeSutunu<IliskiListeSatiri>[] = [
    { id: SIRA_URUN, ad: M('pi.c-urun'), genislik: 'var(--tablo-ilk)', siralanir: true, metin: (s) => `${kaynakAdi(s)} ${s.kaynakKodu}`, hucre: (s) => ({ ana: kaynakAdi(s), alt: s.kaynakKodu }) },
    { id: SIRA_ILISKILI, ad: M('pi.c-hedef'), siralanir: true, oncelik: 3, metin: hedefAdi, hucre: (s) => ({ ana: hedefAdi(s), alt: s.hedefKodu }) },
    { id: SIRA_ILISKI, ad: M('pk.il-tur'), genislik: 'var(--sutun-tutar-en)', siralanir: true, oncelik: 2, metin: (s) => turAdi(s.tur), hucre: (s) => turAdi(s.tur) },
  ]

  const bakis = (s: IliskiListeSatiri): ListeBakisi => ({
    baslik: kaynakAdi(s),
    alt: s.kaynakKodu,
    ozet: [
      [M('pi.c-urun'), kaynakAdi(s)],
      [M('pi.c-hedef'), hedefAdi(s)],
      [M('pk.il-tur'), turAdi(s.tur)],
    ],
    // İlk iki satır eylemi düğme olarak (UI-5): yalnız gezinme, yazma yok.
    eylemler: [
      { ad: M('pi.urun-ac'), ana: true, onClick: () => kaynakKartiniAc(s) },
      { ad: M('pi.hedef-ac'), onClick: () => hedefKartiniAc(s) },
    ],
  })

  const satirEylemleri = (s: IliskiListeSatiri): ListeEylemi[] => [
    { ad: M('pi.urun-ac'), onClick: () => kaynakKartiniAc(s) },
    { ad: M('pi.hedef-ac'), onClick: () => hedefKartiniAc(s) },
  ]

  // Süzgeç bloğu verisi olmayınca çizilmez (UI-3): sayımlar yoksa ya da hiç ilişki yoksa tür seçeneği verilmez. Blok YALNIZ var olan türleri sayısıyla gösterir (prototip VHListe: değerler
  // satırlardan türer; yoktaki tür satırı olmaz, ÜI-9); tür kartları ise beş türü de 0 dahil gösterir.
  const turSecenekleri =
    p.sayimlar === null || p.sayimlar.toplam === 0
      ? []
      : ILISKI_TURLERI.map((t) => ({ deger: t, ad: turAdi(t), n: p.sayimlar?.tur[t] ?? 0 })).filter((o) => o.n > 0)

  return (
    <div data-liste-kalip="urun-iliski" style={KOK_STILI}>
      <SunucuListe<IliskiListeSatiri>
      // Prototip ortak liste-kalip.js (PanelUrunIliski): seçim arama, süzgeç, sayfa değişince kalır (satır no ölçülemedi).
      secimKurali="kal"
      ad="urun-iliskileri"
      etiket={M('pn.k-iliski')}
      sutunAnahtar="urun-iliskileri"
      sutunlar={sutunlar}
      kimlik={(s) => s.id}
      metin={metin}
      dil={dil}
      sayfaVerisi={{ satirlar: p.satirlar, toplam: p.toplam, sayfa: p.sayfa, boyut: p.boyut }}
      sorgu={p.sorgu}
      tumKimlikler={kimlikleriOku === undefined ? undefined : (istek) => kimlikleriOku(istek.sorgu, dil)}
      // Açılışta sıralı sütun oku YOK (prototip liste-kalip.js: siraIlk verilmez; 27 Aralık yan yana ölçüm). Sunucu yine Ürün artan sıralar; ok yalnız adresteki/seçilen sırada çizilir.
      ilkYon="artan"
      aramaYerTutucu={M('pi.ara-ipucu')}
      bos={M('pi.bos')}
      bosSuzgec={M('pi.bos-ara')}
      temizleAd={M('pu.temizle')}
      suzgecSecenekleri={{ [SUZGEC_ILISKI]: turSecenekleri, [SUZGEC_URUN]: p.urunSecenekleri.map((o) => ({ deger: o.deger, ad: o.ad, n: o.n })) }}
      suzgecBasliklari={{ [SUZGEC_ILISKI]: M('pk.il-tur'), [SUZGEC_URUN]: M('pi.c-urun') }}
      bakis={bakis}
      satirEylemleri={satirEylemleri}
      onSatir={kaynakKartiniAc}
      yuklenme={p.durum === 'yetkisiz' ? 'yetkisiz' : p.durum === 'olculemedi' ? 'hata' : 'hazir'}
      onYenidenDene={() => router.refresh()}
      durumMetni={p.durumMetni}
      // Süzgeç rayı masaüstünde HER ZAMAN çizilir (prototip PanelUrunIliski; tablo x205): süzgeç blokları, sonra Görünüm (Liste · Özet tablo), Grupla (Ürün · İlişki) ve İndir (URN-413 ÜI-10, ölçüm 27 Aralık).
      // Sunucu kipinde bütün kayıtlar bellekte olmadığından Özet tablo ve gruplama devre dışı "Henüz açık değil" gelir; dışa aktarma yuvası yok (iz yazan sunucu eylemi yok): Excel de devre dışı kalır.
      // Araç → tablo aralığı 16 (prototip içerik aralığı --bosluk-16; ÜI-11) ve alt durum satırı şeridin SAĞ kenarında (ÜI-13; prototip PanelShell `durum`: x1491 @1604, sol yazı yok). Panel gezinme kabuğu durum çubuğu vermediği için şerit listede çizilir ve `durumSagda` ile sağa yaslanır (`durumKabukta` verilseydi kabuğun SOL özet yuvasına yazılırdı).
      ray={{ henuzAcik: M('pu.henuz-acik-degil'), grupAdaylari: [{ id: SUZGEC_URUN, ad: M('pi.c-urun') }, { id: SIRA_ILISKILI, ad: M('pi.c-hedef') }, { id: SUZGEC_ILISKI, ad: M('pk.il-tur') }] }}
      suzgecHepsiSayili
      aracAraligi="dar"
      durumSagda
      // Tasarım ölçümü 28 Aralık: 375'te arama kabı 293,5 (prototipte etiket ile ⋯ arasında sıfır boyutlu SPAN: gap 8 + 8) ve masaüstünde sayfa +12 px (şerit prototipte main dışında, akışa yükseklik katmaz).
      telefonAraGenis
      durumYerTutmaz
      // Telefonda kayıt sayısı alt yazının altında solda (prototip PanelShell `durum`).
      durumYeri="baslik"
      // Hiç kayıt yokken (`bos`) ray prototipte yalnız İndir bloğudur (Tasarım ölçümü 28 Aralık: ray 331,7 ↔ 103,4): Görünüm ve Grupla blokları kapanır (UI-3/UI-5: boş listede süzgeç ve gruplama çizilmez).
      kapat={{ disaAktar: 'Sunucu kipinde dosya yalnız iz yazan dışa aktarma yuvasından verilir (ALT-476); bu ekranda yuva yok', gorunum: 'Prototipte (PanelUrunIliski.dc.html) Tablo/Kart anahtarı yok' }}
      suzgecBlokDuzeni={(varsayilan) => (p.durum === 'bos' ? varsayilan.filter((b) => b.id !== '__gorunum' && b.id !== '__grupla') : varsayilan)}
    />
    </div>
  )
}
