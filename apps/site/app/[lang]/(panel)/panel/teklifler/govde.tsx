import { type ComponentProps, Suspense } from 'react'

import { LoadingSkeleton } from '@/components/ds/data/LoadingSkeleton'
import { panelSimgeleri } from '@/components/kabuk/panel-simge'
import { ListeSayfasi } from '@/components/panel/liste'
import { BaslikEylemleri } from '@/components/panel/teklifler/baslik-eylemleri'
import { BaslikOzetiSaglayici, TeklifBaslikOzeti } from '@/components/panel/teklifler/baslik-ozeti'
import { type EkranSuzgeci, EkranSuzgeciSaglayici } from '@/components/panel/teklifler/ekran-suzgeci'
import { type OlcumAyari, TeklifListesi } from '@/components/panel/teklifler/teklif-listesi'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { bugunGunu, gorunenTeklifler } from '@/lib/panel/teklifler/gorunum'
import type { DisaAktarSonucu } from '@/lib/panel/teklifler/disa-aktar'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import { TEKLIF_SAYFA_SINIRI, type TeklifOkuma } from '@/lib/panel/teklifler/okuma'
import type { TeklifSorgusu } from '@/lib/panel/teklifler/sorgu'

/**
 * Panel › Satış › Teklifler GÖVDESİ (STS-141; SALT OKUNUR). Okuma sonucu PARAMETREDİR: üretim sayfası oturumlu istemciyle okur (`teklifleriOku`), ölçüm yolu sabit örnek
 * veriyle ve boş okumayla çağırır. Bu dosya kapı çağırmaz ve istemci kurmaz; kapı `page.tsx`'te ilk satırdır. "Kayıt yok" (`tamam`, boş liste), "yetkisiz" ve "okunamadı"
 * AYRI durumlardır: okuma hatası boş liste gibi gösterilmez. CSV eylemi verilmezse (ölçüm yolu) düğme kapalı çizilir.
 */
export interface SorumluBaglantisi {
  /** Teklif alanında 'degistir' yetkisi (sunucuda sorulur; düşerse false). Yetkisizde toplu işlem çizilmez (prototip). */
  readonly degistirebilir: Promise<boolean>
  readonly adaylariGetir: NonNullable<ComponentProps<typeof TeklifListesi>['sorumluEylemi']>['adaylariGetir']
  readonly ata: NonNullable<ComponentProps<typeof TeklifListesi>['sorumluEylemi']>['ata']
}

export function TekliflerGovdesi({ okuma, lang, sorgu, csvEylemi, csvGoster = false, simdi, taban = PANEL_KOKU, olcum, sorumlu }: { okuma: Promise<TeklifOkuma>; lang: Dil; sorgu: TeklifSorgusu; csvEylemi?: (dil: string, suzgec?: EkranSuzgeci, secili?: readonly string[]) => Promise<DisaAktarSonucu>; csvGoster?: boolean; simdi: Date; taban?: string; olcum?: OlcumAyari; sorumlu?: SorumluBaglantisi }) {
  const metin = teklifMetniDilden(lang)
  return (
    // Süzgeç yuvası: liste süzgeçleri bellekte yazar, sayfa başlığındaki CSV düğmesi tıklanırken okur (dosya = ekranda süzülen küme).
    <EkranSuzgeciSaglayici ilk={{ hizli: sorgu.hizli, tarih: sorgu.tarih, site: sorgu.site, sorgu: sorgu.sorgu }}>
    {/* Başlık özeti yuvası: özet liste verisinden çıkar, başlık Suspense'in dışındadır; liste yazar, başlıktaki parça okur (kalıp `ozetBaslik` yuvası). */}
    <BaslikOzetiSaglayici>
    <ListeSayfasi
      // Depo kapsamı panel düzeninden gelir (ALT-478); burada verilmez. Aralık: başlık → içerik 8 (prototip Teklifler, TSR-307 K1). Telefonda başlıkta eylem yok (prototip 375).
      icerikAraligi="siki"
      // Prototip 375: başlık kabı y 118,8 / h 40, içeriğe 24 (varsayılan y 114,8 / h 44; pay ve sayaç +4 kayıyordu).
      telefonBaslikAraligi="dar"
      baslikEylemTelefon={false}
      // Ana sayfa kırıntısı (masaüstü) ve telefon geri oku: ortak kalıp `kirinti` yuvası (Ürünler, Talepler, Kullanıcılar ile aynı bağlama).
      kirinti={{ ad: metin['pn.anasayfa'] ?? '', adres: tabanAdresi(taban, lang), geriAd: `${metin['pn.geri'] ?? ''}: ${metin['pn.anasayfa'] ?? ''}` }}
      baslik={metin['pn.teklifler'] ?? ''}
      ozetBaslik={<TeklifBaslikOzeti />}
      baslikEylem={<BaslikEylemleri metin={metin} dil={lang} csvEylemi={csvEylemi} csvGoster={csvGoster} yeniAdresi={`${tabanAdresi(taban, lang)}/teklifler/yeni`} />}
    >
      {/* Kural 5: sınır yalnız veri bölümünü sarar; başlık hemen gelir. */}
      <Suspense fallback={<LoadingSkeleton tur="kart" adet={4} etiket={metin['pu.yukleniyor']} />}>
        <TeklifVerisi okuma={okuma} lang={lang} sorgu={sorgu} metin={metin} bugun={bugunGunu(simdi)} olcum={olcum} csvEylemi={csvEylemi} sorumlu={sorumlu} />
      </Suspense>
    </ListeSayfasi>
    </BaslikOzetiSaglayici>
    </EkranSuzgeciSaglayici>
  )
}

async function TeklifVerisi({ okuma, lang, sorgu, metin, bugun, olcum, csvEylemi, sorumlu }: { okuma: Promise<TeklifOkuma>; lang: Dil; sorgu: TeklifSorgusu; metin: Readonly<Record<string, string>>; bugun: string; olcum: OlcumAyari | undefined; csvEylemi: ((dil: string, suzgec?: EkranSuzgeci, secili?: readonly string[]) => Promise<DisaAktarSonucu>) | undefined; sorumlu: SorumluBaglantisi | undefined }) {
  const sonuc = await okuma
  const degistirebilir = sorumlu === undefined ? false : await sorumlu.degistirebilir.catch(() => false)
  if (sonuc.durum === 'olculemedi') return <p role="alert">{metin['tkl.okunamadi']}</p>
  if (sonuc.durum === 'yetkisiz') return <p role="alert">{metin['sy.goruntuleme-yok']}</p>
  return (
    <TeklifListesi
      teklifler={gorunenTeklifler(sonuc.teklifler, bugun)}
      bugun={bugun}
      dil={lang}
      metin={metin}
      kesildi={sonuc.kesildi}
      sinir={TEKLIF_SAYFA_SINIRI}
      maliyetYetkisi={sonuc.maliyetYetkisi}
      sorumluOkunamadi={sonuc.sorumluOkunamadi === true}
      {...(olcum === undefined ? {} : { olcum })}
      {...(csvEylemi === undefined ? {} : { csvEylemi })}
      {...(sorumlu === undefined ? {} : { sorumluEylemi: { degistirebilir, adaylariGetir: sorumlu.adaylariGetir, ata: sorumlu.ata } })}
      ilk={{ hizli: sorgu.hizli, tarih: sorgu.tarih, site: sorgu.site }}
      sorgu={sorgu.sorgu}
      gorunumSimgeleri={{ tablo: panelSimgeleri().gorunumTablo ?? '', kart: panelSimgeleri().gorunumKart ?? '', pano: panelSimgeleri().gorunumPano ?? '', takvim: panelSimgeleri().gorunumTakvim ?? '' }}
    />
  )
}
