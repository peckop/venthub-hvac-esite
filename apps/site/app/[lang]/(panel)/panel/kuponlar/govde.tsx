import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { ListeBosKart, ListeKartlari, ListeSayfasi, ListeSuzgecSatiri } from '@/components/panel/liste'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { gecmisAdresi, sayaclar, SUZGEC_KIMLIKLERI, suzgecUyar, yeniyiUsteAl, type Suzgec } from '@/lib/panel/kuponlar/gorunum'
import { KUPON_SAYFA_SINIRI, kuponGecmisiOku, kuponlariOku } from '@/lib/panel/kuponlar/okuma'
import { kiraciKimligiOku } from '@/lib/panel/urunler/kiraci'
import { doldur } from '../site-siparisleri/metin-dilden'
import { SuzgecUstSatiri } from '../site-siparisleri/ust-satir'
import { type KuponEylemleri, KuponKarti } from './kupon-karti'
import { KuponYeni, type KuponYeniEylemi } from './kupon-yazma'
import { type KuponMetni, kuponFormMetni, kuponMetniDilden } from './metin-dilden'

const YOL = 'kuponlar'
const SUZGEC_ADI: Readonly<Record<Suzgec, 'sy.s-aktif' | 'sy.s-pasif' | 'bb.s-hepsi'>> = {
  acik: 'sy.s-aktif',
  pasif: 'sy.s-pasif',
  hepsi: 'bb.s-hepsi',
}

/** Üretimde sunucu eylemleri, ölçüm yolunda hiçbiri verilir (düğmeler çizilir ama devre dışıdır, yazma çağrısı yapılmaz). */
export interface KuponlarEylemleri extends KuponEylemleri {
  olustur?: KuponYeniEylemi
}

/**
 * Panel › Site › Kuponlar sayfa GÖVDESİ (şartname KP-1..KP-7; STS-115 yazma): üretim sayfası (`page.tsx`) ve ölçüm yolu (`(panel-olcum)`) AYNI gövdeyi çizer.
 * İstemci ve eylemler PARAMETREDİR; bu dosya kapı çağırmaz, istemci kurmaz ve ortam bayrağı okumaz.
 */
export function KuponlarGovdesi({ supabase, lang, suzgec, secili, eylemler, taban = PANEL_KOKU }: { taban?: string; supabase: SupabaseClient<Database>; lang: Dil; suzgec: Suzgec; secili: string | null; eylemler?: KuponlarEylemleri }) {
  const metin = kuponMetniDilden(lang)
  return (
    // Ortak liste sayfası kalıbı (TSR-277/278): H1 + alt yazı + yan boşluk 24 `ListeSayfasi`, kısa hap süzgeç `ListeSuzgecSatiri`, kart yığını `ListeKartlari`.
    <ListeSayfasi
      depoKapsami={null}
      // Ana sayfa kırıntısı (masaüstü) ve telefon geri oku: ortak kalıp `kirinti` yuvası (ALT-476; Ürünler ve Talepler ile aynı bağlama).
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }}
      baslik={metin['pn.site-kuponlar']} alt={metin['sy.alt-kupon']}
    >
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <KuponlarVerisi taban={taban} supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} secili={secili} eylemler={eylemler} />
      </Suspense>
    </ListeSayfasi>
  )
}

async function KuponlarVerisi({ supabase, metin, lang, suzgec, secili, eylemler, taban }: { taban: string; supabase: SupabaseClient<Database>; metin: KuponMetni; lang: Dil; suzgec: Suzgec; secili: string | null; eylemler?: KuponlarEylemleri }) {
  const okuma = await kuponlariOku(supabase, await kiraciKimligiOku(supabase))
  // "+ Yeni kupon" (ana düğme, prototip: süzgeçle aynı satırda sağda) okuma durumundan bağımsız çizilir: davranış değişmez (okunamadı/yetkisiz durumunda da yerinde).
  const yeni = <KuponYeni eylem={eylemler?.olustur} metin={kuponFormMetni(metin)} />
  if (okuma.durum === 'olculemedi') return <><SuzgecUstSatiri suzgec={null} yan={yeni} /><p role="alert">{metin['liste.okunamadi']}</p></>
  if (okuma.durum === 'yetkisiz') return <><SuzgecUstSatiri suzgec={null} yan={yeni} /><p role="alert">{metin['sy.goruntuleme-yok']}</p></>
  const sayi = sayaclar(okuma.kuponlar)
  const secenekler = SUZGEC_KIMLIKLERI.map((k) => ({ id: k, ad: doldur(metin[SUZGEC_ADI[k]], { n: sayi[k] }) }))
  const adresler = Object.fromEntries(SUZGEC_KIMLIKLERI.map((k) => [k, `${tabanAdresi(taban, lang, YOL)}?s=${k}`]))
  const gorunen = yeniyiUsteAl(okuma.kuponlar.filter((k) => suzgecUyar(suzgec, k.aktif)))
  // Geçmiş yalnız seçili (görünen) kupon için okunur: kart başına ayrı okuma yok. Okuma hatası boş geçmiş sayılmaz (kartta ayrı metin).
  const seciliKupon = secili === null ? undefined : gorunen.find((k) => k.id === secili)
  const gecmis = seciliKupon === undefined ? undefined : await kuponGecmisiOku(supabase, seciliKupon.kod)
  return (
    <>
      <SuzgecUstSatiri
        suzgec={<ListeSuzgecSatiri secenekler={secenekler} secili={suzgec} adresler={adresler} etiket={metin['pn.site-kuponlar']} henuzAcik={metin['pu.henuz-acik-degil']} />}
        yan={yeni}
      />
      {okuma.kesildi ? <p data-kesildi>{doldur(metin['sy.kupon-kesildi'], { n: KUPON_SAYFA_SINIRI })}</p> : null}
      {gorunen.length === 0 ? (
        <ListeBosKart baslik={metin['sy.bos-kupon']} aciklama={metin['sy.bos-ac-kupon']} />
      ) : (
        <ListeKartlari etiket={metin['pn.site-kuponlar']}>
          {gorunen.map((k) => (
            <li key={k.id}>
              <KuponKarti k={k} dil={lang} metin={metin} gecmis={k.id === seciliKupon?.id ? gecmis : undefined} gecmisAdresi={gecmisAdresi(tabanAdresi(taban, lang, YOL), suzgec, k.id)} eylemler={eylemler} />
            </li>
          ))}
        </ListeKartlari>
      )}
    </>
  )
}
