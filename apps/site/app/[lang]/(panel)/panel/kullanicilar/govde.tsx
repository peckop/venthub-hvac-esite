import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { ListeSayfasi, ListeSuzgecSatiri } from '@/components/panel/liste'
import type { Dil } from '@/lib/dil'
import { panelAdresi } from '@/lib/panel/adres'
import { ATANABILIR_ROLLER, SUZGEC_KIMLIKLERI, adaGoreSirala, sayaclar, suzgecUyar, type Suzgec } from '@/lib/panel/kullanicilar/gorunum'
import { cagiranBilgisi } from '@/lib/panel/kullanicilar/kimlik'
import { KULLANICI_SAYFA_SINIRI, kullanicilariOku } from '@/lib/panel/kullanicilar/okuma'
import { degisimEngeli } from '@/lib/panel/kullanicilar/son-sahip'
import { panelTarih } from '@/lib/panel/tarih'
import { TOPLU_SINIR } from '@/lib/panel/kullanicilar/yazma'
import { ROL_YAZAN } from '@/lib/panel/uyeler/rol-yazma'
import { doldur } from '../site-siparisleri/metin-dilden'
import { type KullaniciMetni, kullaniciMetniDilden, listeMetni, rolAdi } from './metin-dilden'
import { KullaniciListesi, type KullaniciListesiProps } from './toplu-rol'

const YOL = 'kullanicilar'

export type KullaniciEylemleri = Pick<KullaniciListesiProps, 'rolEylemi' | 'topluEylemi' | 'csvEylemi'>

/**
 * Panel › Kullanıcılar (personel ve roller; STS-126) sayfa GÖVDESİ. İstemci ve eylemler PARAMETREDİR: üretimde oturumlu sunucu istemcisi ve sunucu eylemleri
 * (`eylemler.ts`). Bu dosya kapı çağırmaz ve istemci kurmaz; kapı `page.tsx`'te ilk satırdır.
 */
export function KullanicilarGovdesi({ supabase, lang, suzgec, eylemler }: { supabase: SupabaseClient<Database>; lang: Dil; suzgec: Suzgec; eylemler: KullaniciEylemleri }) {
  const metin = kullaniciMetniDilden(lang)
  return (
    <ListeSayfasi baslik={metin['ku.kullanicilar']} alt={metin['ku.alt']}>
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <KullanicilarVerisi supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} eylemler={eylemler} />
      </Suspense>
    </ListeSayfasi>
  )
}

async function KullanicilarVerisi({ supabase, metin, lang, suzgec, eylemler }: { supabase: SupabaseClient<Database>; metin: KullaniciMetni; lang: Dil; suzgec: Suzgec; eylemler: KullaniciEylemleri }) {
  const kim = await cagiranBilgisi(supabase)
  // Ekran yalnız firma sahibinindir (belirteçten); başka rolde HİÇBİR veri sorgusu atılmaz.
  if (kim.oturumRolu !== ROL_YAZAN) return <p role="alert">{metin['sy.ku-yalniz-sahip']}</p>
  const okuma = await kullanicilariOku(supabase, kim.kiraciId)
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  const sayi = sayaclar(okuma.kullanicilar)
  const secenekler = SUZGEC_KIMLIKLERI.map((k) => ({ id: k, ad: k === 'hepsi' ? doldur(metin['bb.s-hepsi'], { n: sayi[k] }) : doldur(metin['sy.ku-s-rol'], { r: rolAdi(metin, k), n: sayi[k] }) }))
  const adresler = Object.fromEntries(SUZGEC_KIMLIKLERI.map((k) => [k, `${panelAdresi(lang, YOL)}?s=${k}`]))
  const satirlar = adaGoreSirala(okuma.kullanicilar.filter((u) => suzgecUyar(suzgec, u.rol))).map((u) => ({
    id: u.id,
    ad: u.ad,
    eposta: u.eposta,
    rol: u.rol,
    rolAdi: rolAdi(metin, u.rol),
    kayit: doldur(metin['sy.kayit-v'], { t: panelTarih(u.kayit) }),
    ben: u.id === kim.benimId,
    degistirilebilir: kim.benimId !== null && degisimEngeli({ id: u.id, rol: u.rol }, kim.benimId) === null,
  }))
  return (
    <>
      <ListeSuzgecSatiri secenekler={secenekler} secili={suzgec} adresler={adresler} etiket={metin['ku.kullanicilar']} henuzAcik={metin['pu.henuz-acik-degil']} />
      {okuma.kesildi ? <p role="status">{doldur(metin['sy.ku-kesildi'], { n: KULLANICI_SAYFA_SINIRI })}</p> : null}
      {okuma.epostaOkunamadi ? <p role="status">{metin['sy.ku-eposta-yok']}</p> : null}
      <KullaniciListesi
        satirlar={satirlar}
        secenekler={ATANABILIR_ROLLER.map((r) => ({ deger: r, ad: rolAdi(metin, r) }))}
        metin={listeMetni(metin)}
        dil={lang}
        csvAcik={!okuma.epostaOkunamadi}
        topluSinir={TOPLU_SINIR}
        rolEylemi={eylemler.rolEylemi}
        topluEylemi={eylemler.topluEylemi}
        csvEylemi={eylemler.csvEylemi}
      />
    </>
  )
}
