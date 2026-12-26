import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Suspense } from 'react'
import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { Card } from '@/components/ds/surface/Card'
import { ListeSayfasi } from '@/components/panel/liste'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { ATANABILIR_ROLLER, adaGoreSirala, suzgecUyar, type Suzgec } from '@/lib/panel/kullanicilar/gorunum'
import { cagiranBilgisi, type CagiranBilgisi } from '@/lib/panel/kullanicilar/kimlik'
import { gunluguOku } from '@/lib/panel/kullanicilar/gunluk-okuma'
import { KULLANICI_SAYFA_SINIRI, kullanicilariOku } from '@/lib/panel/kullanicilar/okuma'
import { type MatrisOrnegi, gecerliRol, maliyetGorenSayisi } from '@/lib/panel/kullanicilar/roller-gorunum'
import { rolVerisiniOku } from '@/lib/panel/kullanicilar/roller-okuma'
import { degisimEngeli } from '@/lib/panel/kullanicilar/son-sahip'
import { panelTarih } from '@/lib/panel/tarih'
import { TOPLU_SINIR } from '@/lib/panel/kullanicilar/yazma'
import { ROL_YAZAN } from '@/lib/panel/uyeler/rol-yazma'
import { doldur } from '../site-siparisleri/metin-dilden'
import { BolumAltYazisi, DavetlerBolumu, IslemGunlugu, KapaliDugme, RollerBolumu, SubelerBolumu, YetkiMatrisiBolumu, modulYetkileri } from './bolumler'
import { type KullaniciMetni, durumSatiri, kullaniciMetniDilden, listeMetni, rolAdi, tabloMetniDilden } from './metin-dilden'
import { KullaniciListesi, type KullaniciListesiProps } from './toplu-rol'
import { YazanPaneller } from './yazan-paneller'

const YOL = 'kullanicilar'

export type KullaniciEylemleri = Pick<KullaniciListesiProps, 'rolEylemi' | 'topluEylemi' | 'csvEylemi' | 'excelEylemi'>

/**
 * Panel › Kullanıcılar (personel ve roller; STS-126) sayfa GÖVDESİ. İstemci ve eylemler PARAMETREDİR: üretimde oturumlu sunucu istemcisi ve sunucu eylemleri
 * (`eylemler.ts`). Bu dosya kapı çağırmaz ve istemci kurmaz; kapı `page.tsx`'te ilk satırdır.
 */
export function KullanicilarGovdesi({ supabase, lang, suzgec, eylemler, taban = PANEL_KOKU, kim, matrisOrnegi }: { supabase: SupabaseClient<Database>; lang: Dil; suzgec: Suzgec; eylemler?: KullaniciEylemleri; taban?: string; kim?: CagiranBilgisi; matrisOrnegi?: MatrisOrnegi }) {
  const metin = kullaniciMetniDilden(lang)
  return (
<<<<<<< HEAD
    // Başlık prototipin kabuk başlığı "Kullanıcılar ve roller"; sağ üstte "Kullanıcı davet et" (davet yazma yolu yok: KAPALI). Kırıntı: prototip kabuk çizimi (ortak liste kalıbı).
    <ListeSayfasi
      kirinti={{ ad: metin['pn.anasayfa'], adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri']}: ${metin['pn.anasayfa']}` }}
      baslik={metin['pn.kullanicilar-roller']}
      alt={metin['ku.alt']}
      baslikEylem={<KapaliDugme metin={metin}>{metin['ku.davet']}</KapaliDugme>}
=======
    <ListeSayfasi
      depoKapsami={null}
      // Ana sayfa kırıntısı (masaüstü) ve telefon geri oku: ortak kalıp `kirinti` yuvası (ALT-476; Ürünler ve Talepler ile aynı bağlama).
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }}
      baslik={metin['ku.kullanicilar']} alt={metin['ku.alt']}
>>>>>>> origin/master
    >
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <KullanicilarVerisi supabase={supabase} metin={metin} lang={lang} suzgec={suzgec} eylemler={eylemler} taban={taban} kim={kim} matrisOrnegi={matrisOrnegi} />
      </Suspense>
    </ListeSayfasi>
  )
}

async function KullanicilarVerisi({ supabase, metin, lang, suzgec, eylemler, taban, kim: verilenKim, matrisOrnegi }: { supabase: SupabaseClient<Database>; metin: KullaniciMetni; lang: Dil; suzgec: Suzgec; eylemler?: KullaniciEylemleri; taban: string; matrisOrnegi?: MatrisOrnegi; kim?: CagiranBilgisi }) {
  // Kimlik üretimde belirteçten çözülür; ölçüm yolu sabit örnek kimliği (firma sahibi oturumu) PARAMETRE olarak verir, üretim sayfası vermez.
  const kim = verilenKim ?? (await cagiranBilgisi(supabase))
  // Ekran yalnız firma sahibinindir (belirteçten); başka rolde HİÇBİR veri sorgusu atılmaz.
  if (kim.oturumRolu !== ROL_YAZAN) return <p role="alert">{metin['sy.ku-yalniz-sahip']}</p>
  // Üç okuma birbirinden bağımsızdır (hepsi aynı kapının arkasında, kiracı süzgeçli): sıralı beklemek gecikmeyi toplar.
  const [okuma, rolVerisi, gunluk] = await Promise.all([kullanicilariOku(supabase, kim.kiraciId), rolVerisiniOku(supabase, kim.kiraciId), gunluguOku(supabase, kim.kiraciId)])
  if (okuma.durum === 'olculemedi') return <p role="alert">{metin['liste.okunamadi']}</p>
  if (okuma.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  const acikDegilYazisi = metin['pu.henuz-acik-degil']
  const tabloMetni = tabloMetniDilden(lang)
  // Süzgeç artık sol rayda (ortak `FilterRail`, rol sütunundan); `?s=` adresi eski bağlantılar için sunucuda süzmeye devam eder.
  const hepsiAdresi = `${tabanAdresi(taban, lang, YOL)}?s=hepsi`
  // Hızlı bakış: onay, maliyet ve modül yetkisi kişinin GEÇERLİ rolünden türer (`gecerliRol`: atanmış rol, yoksa profil rolü kodlu sistem rolü) ve tek kaynak
  // `tenant_roles.eylemler` / yetki tablosudur. Rol listesi ya da atamalar okunamadıysa ya da rol çözülemediyse "Henüz açık değil" der (veri uydurulmaz).
  const bakis = (u: { id: string; rol: string }): { onay: string; maliyet: string; moduller: readonly { ad: string; deger: string }[] | null } => {
    const r = rolVerisi.durum === 'tamam' && !rolVerisi.atamaOkunamadi ? gecerliRol(u, rolVerisi.roller, rolVerisi.atamalar) : null
    if (rolVerisi.durum !== 'tamam' || r === null) return { onay: acikDegilYazisi, maliyet: acikDegilYazisi, moduller: null }
    // Prototip (HTML script `ac(b)`): "Açık" / "Kapalı".
    const evetHayir = (eylem: string): string => (r.eylemler.includes(eylem) ? metin['ku.bk-acik'] : metin['ku.bk-kapali'])
    return { onay: evetHayir('onayla'), maliyet: evetHayir('maliyet'), moduller: modulYetkileri(metin, r, rolVerisi) }
  }
  const satirlar = adaGoreSirala(okuma.kullanicilar.filter((u) => suzgecUyar(suzgec, u.rol))).map((u) => ({
    id: u.id,
    ad: u.ad,
    eposta: u.eposta,
    rol: u.rol,
    rolAdi: rolAdi(metin, u.rol),
    kayit: doldur(metin['sy.kayit-v'], { t: panelTarih(u.kayit) }),
    kayitZamani: Date.parse(u.kayit) || 0,
    ben: u.id === kim.benimId,
    degistirilebilir: kim.benimId !== null && degisimEngeli({ id: u.id, rol: u.rol }, kim.benimId) === null,
    bakis: bakis(u),
  }))
  // Özet kartı (STS-135; prototip "Etkin kullanıcı · Rol · Bekleyen davet · Maliyet gören"). Yalnız ölçülen sayı gerçek sayıdır: sitede durum kolonu yoktur,
  // okunan her personel etkin sayılır (200 sınırı aşıldıysa "200+"). Rol: okunan rol kaydı sayısı (okunamazsa "Okunamadı", sayı uydurulmaz). Davet için veri yok:
  // "Henüz açık değil". Maliyet gören YALNIZ yetki verisi (role_permissions) okunmuşsa ve satır varsa hesaplanır (OPS kararı), yoksa "Henüz açık değil".
  const acikDegil = acikDegilYazisi
  const maliyet = rolVerisi.durum === 'tamam' ? maliyetGorenSayisi(rolVerisi, okuma.kullanicilar) : null
  const ozet = [
    { ad: metin['ku.oz-etkin'], deger: `${okuma.kullanicilar.length}${okuma.kesildi ? '+' : ''}` },
    { ad: metin['ku.oz-rol'], deger: rolVerisi.durum === 'tamam' ? String(rolVerisi.roller.length) : metin['sy.ku-okunamadi'] },
    { ad: metin['ku.oz-davet'], deger: acikDegil },
    { ad: metin['ku.oz-maliyet'], deger: maliyet === null ? acikDegil : `${maliyet}${okuma.kesildi ? '+' : ''}` },
  ]
  return (
    <>
      {/* Kabuk durum satırı (prototip `durum`): davet verisi yok, yalnız ölçülen "{n} etkin" yazılır. */}
      <p data-panel-durum="" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
        {durumSatiri(metin, okuma.kullanicilar.length)}
        {okuma.kesildi ? '+' : ''}
      </p>
      {/* Prototip gövdesi (`data-vh-kullanicilar`): bölümler arası boşluk 32; özet kartı, sonra bölümler. */}
      <div data-vh-kullanicilar="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-32)' }}>
      {/* Özet kartı (prototip `ekOz`): Card içinde sarmalı satır, öğe başına küçük ad + kalın değer (min 120 genişlik). */}
      <Card data-kullanici-ozet="">
        <div data-ek="ekOz" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8) var(--bosluk-24)' }}>
          {ozet.map((o) => (
            <div key={o.ad} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 'var(--kolon-mini)' }}>
              <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{o.ad}</span>
              <b style={{ fontSize: 'var(--size-body)', color: 'hsl(var(--text-strong))', fontVariantNumeric: 'tabular-nums' }}>{o.deger}</b>
            </div>
          ))}
        </div>
      </Card>
      <section data-kullanicilar="" aria-labelledby="ku-kullanicilar-baslik" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
        <SectionHeading baslik={metin['ku.kullanicilar']} id="ku-kullanicilar-baslik" />
        <BolumAltYazisi>{metin['ku.kullanicilar-alt']}</BolumAltYazisi>
        {okuma.kesildi ? <p role="status">{doldur(metin['sy.ku-kesildi'], { n: KULLANICI_SAYFA_SINIRI })}</p> : null}
        {okuma.epostaOkunamadi ? <p role="status">{metin['sy.ku-eposta-yok']}</p> : null}
        <KullaniciListesi
          satirlar={satirlar}
          secenekler={ATANABILIR_ROLLER.map((r) => ({ deger: r, ad: rolAdi(metin, r) }))}
          metin={listeMetni(metin, lang)}
          tabloMetni={tabloMetni}
          dil={lang}
          suzgecBos={satirlar.length === 0 && okuma.kullanicilar.length > 0}
          suzgecTemizleAdresi={hepsiAdresi}
          topluSinir={TOPLU_SINIR}
          rolEylemi={eylemler?.rolEylemi}
          topluEylemi={eylemler?.topluEylemi}
          csvEylemi={eylemler?.csvEylemi}
          excelEylemi={eylemler?.excelEylemi}
        />
      </section>
      {/* Bekleyen davetler ve Şubeler: sitede davet ve şube verisi yoktur, bölümler veri gelene dek çizilmez (prototip: veri yoksa çizilmez). */}
      <DavetlerBolumu metin={metin} tabloMetni={tabloMetni} dil={lang} davetler={[]} />
      <RollerBolumu metin={metin} tabloMetni={tabloMetni} dil={lang} veri={rolVerisi} kullanicilar={okuma.kullanicilar} kesildi={okuma.kesildi} />
      <YetkiMatrisiBolumu metin={metin} tabloMetni={tabloMetni} dil={lang} veri={rolVerisi} ornek={matrisOrnegi} />
      <YazanPaneller
        metin={{
          henuzAcik: acikDegilYazisi,
          rolBaslik: metin['ku.rol-ekle'],
          rolAd: metin['ku.rol-ad'],
          rolAdIpucu: metin['ku.rol-ad-ipucu'],
          rolIzinAc: metin['ku.rol-izin-ac'],
          rolOnay: metin['ku.rol-onay'],
          rolMaliyet: metin['ku.rol-maliyet'],
          rolGeriAl: metin['ku.rol-geri-al'],
          rolOzel: metin['ku.rol-ozel'],
          rolKilit: metin['ku.rol-kilit'],
          kaydet: metin['ku.rol-kaydet2'],
          vazgec: metin['t.vazgec'],
          esikBaslik: metin['ku.e-esik'],
          esikAc: metin['ku.esik-ac'],
          esikIskonto: metin['ku.esik-isk'],
          esikTutar: metin['ku.esik-tutar'],
        }}
      />
      <SubelerBolumu metin={metin} tabloMetni={tabloMetni} dil={lang} subeler={[]} />
      <IslemGunlugu metin={metin} tabloMetni={tabloMetni} dil={lang} okuma={gunluk} adlar={new Map(okuma.kullanicilar.map((u) => [u.id, u.ad ?? u.eposta]))} benimId={kim.benimId} rolYetkisiz={rolVerisi.durum === 'yetkisiz'} />
      </div>
    </>
  )
}
