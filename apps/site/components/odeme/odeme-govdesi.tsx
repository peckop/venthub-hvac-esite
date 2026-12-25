'use client'

import { useContext, useEffect, useState, type CSSProperties } from 'react'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import type { QuotePanelUrun } from '@/components/ds/shell/QuotePanel'
import { Card } from '@/components/ds/surface/Card'
import { KabukListeBaglam, ListePaneliBaglam } from '@/components/kabuk/liste-saglayici'
import { VARSAYILAN_AYAR, type OdemeAyari, type SiparisDurumu } from './hesap'
import { odemeMetni, seritMetni, type OdemeMetni } from './metin'
import { OdemeFormu, type OdemeFormuAdresleri } from './odeme-formu'

/**
 * ÖDEME sayfasının gövdesi (URN-353, şartname OD-1..OD-34; prototip `templates/odeme/Odeme.dc.html`). Sayfa kişiye özel veri taşımaz (statik + ISR):
 * sepet kabuğun teklif listesidir ve tarayıcıdadır (`KabukListeBaglam`); sunucuda yalnız sözlük metni, adresler ve SATIŞ KİPİ çözülür.
 *
 * KİP (OD-3/OD-4, şartname "Kip farkı"): `kip` sayfanın sunucuda okuduğu satış kipidir (`lib/kip/satis-kipi.ts`); burada okunmaz ve `?kip=` ile
 * değişmez. TEKLİF kipinde (bugün) yalnız "Bu mağaza şu an teklifle çalışıyor; sipariş verilemez…" + "Ürünlere göz atın" çizilir: form, adım, alan, özet YOK.
 * SATIŞ kipinde dört adımlı form (`OdemeFormu`) çizilir; liste boşsa "Sepetiniz boş." + "Ürünlere göz atın" (OD-5).
 *
 * ⛔ GERÇEK PARA/SİPARİŞ YOK: bu dosya ve `OdemeFormu` ödeme isteği, sipariş, kupon denetimi ya da tahsilat ÜRETMEZ (`lib/odeme/*` içe alınmaz).
 * `onGonder` verilmedikçe formun son adımı gönderilemez (pasif düğme ve kalıcı "Henüz açık değil"); kart alanı yoktur (ödeme kuruluşunun formu, OD-17).
 *
 * BİLEREK YOK (ayrı karar ve iş): OD-6 firma rolü yetkisi, OD-8/OD-10 oturumlu adres listesi, OD-12/OD-16/OD-20/OD-22/OD-28 bayi ve cari (oturum + cari
 * kaydı), OD-18 taksit yalnız `ayar.taksit` ile, OD-25 kupon (alan ve "Uygula" pasif çizilir; `lib/odeme/kupon.ts` bağlanmadı), OD-29 hatırlatma rızası (yalnız üye), OD-32 stok uyarısı
 * (stok verisi yok), OD-34 sipariş sonucu (sipariş yazar). Fiyat kaynağı bağlı değil: kabuk listesi bugün fiyat taşımaz, kalemler "Fiyat sorulur" der.
 */
export interface OdemeGovdesiAdresleri extends OdemeFormuAdresleri {
  anasayfa: string
  /** Ürün grupları (`rotaAdresi('kok','urunler')`). */
  urunler: string
}

export interface OdemeGovdesiProps {
  kip: 'teklif' | 'satis'
  dil: 'tr' | 'en'
  metin: OdemeMetni
  adresler: OdemeGovdesiAdresleri
  /** Mağaza ayarları (KDV, teslim şekilleri, ödeme yolları, kargo, IBAN); bağlı değilse prototipin varsayılanları. */
  ayar?: OdemeAyari
  /** Satış kipinde ödemeye GİRMEYEN (yalnız teklifle satılan) kalem kodları (prototip VRP-33 Ö3). */
  teklifSkulari?: ReadonlySet<string>
  /** Ödeme kuruluşu reddetmiş olarak aç (OD-33). */
  reddedildi?: boolean
  /** Gönderim ucu (bugün YOK; verilmezse form gönderilemez). */
  onGonder?: (durum: SiparisDurumu) => void | Promise<void>
}

const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-block md:px-page md:pb-bosluk-40'
const KAP_STILI: CSSProperties = { width: '100%', maxWidth: 'var(--icerik-max)', minWidth: 0, margin: '0 auto' }
const BOS_LISTE: readonly QuotePanelUrun[] = []
const BOS_ILLER: readonly string[] = []

export function OdemeGovdesi({ kip, dil, metin, adresler, ayar = VARSAYILAN_AYAR, teklifSkulari, reddedildi = false, onGonder }: OdemeGovdesiProps) {
  const liste = useContext(KabukListeBaglam)
  const panel = useContext(ListePaneliBaglam)
  const mobil = useContext(OlcuBaglam)
  // Liste tarayıcıda okunur: sunucu ve ilk çizim boştur. Boş durum, depo okunduktan SONRA (bir sonraki görev) çizilir.
  const [hazir, setHazir] = useState(false)
  useEffect(() => {
    const zamanlayici = setTimeout(() => setHazir(true), 0)
    return () => clearTimeout(zamanlayici)
  }, [])

  // İl listesi dizi ya da işlev olabilir; yüklenemezse il alanı serbest yazıya düşer (liste yokken form kilitlenmez).
  const illerKaynak = liste?.iller
  const [yuklenenIller, setYuklenenIller] = useState<readonly string[]>(BOS_ILLER)
  useEffect(() => {
    if (typeof illerKaynak !== 'function') return
    let iptal = false
    illerKaynak()
      .then((x) => {
        if (!iptal) setYuklenenIller(x)
      })
      .catch(() => {
        if (!iptal) setYuklenenIller(BOS_ILLER)
      })
    return () => {
      iptal = true
    }
  }, [illerKaynak])
  const iller: readonly string[] = Array.isArray(illerKaynak) ? illerKaynak : yuklenenIller

  const M = (anahtar: string) => odemeMetni(metin, anahtar)
  const satis = kip === 'satis'
  const kalemler = (liste?.urunler ?? BOS_LISTE).filter((u) => teklifSkulari?.has(u.sku) !== true)
  const konum = [{ ad: M('tx.e_anasayfa'), href: adresler.anasayfa }, { ad: M('ck.baslik') }]
  const urunlereGit = (
    <Button tur="cerceveli" href={adresler.urunler}>
      {M('ck.urunler')}
    </Button>
  )

  return (
    <main id="icerik" data-tur="odeme" data-kip={satis ? 'satis' : 'teklif'} className={SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="flex flex-col" style={{ gap: 'var(--bosluk-24)', ...(mobil ? {} : { paddingBottom: 'var(--bosluk-44)' }) }}>
        {mobil ? null : (
          <div style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))' }}>
            <SectionRail mobil={mobil} metin={seritMetni(metin)} konum={konum} bolumler={[]} />
          </div>
        )}
        <div
          data-vh-odeme=""
          lang={dil}
          className="flex flex-col"
          style={{ ...KAP_STILI, gap: 'var(--bosluk-24)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}
        >
          <PageTitle mobil={mobil} baslik={M('ck.baslik')} alt={M('ck.alt')} />

          {!satis ? (
            <Card dolgu="var(--space-block)">
              <div data-odeme-kip-teklif="" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-16)' }}>
                <p style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('ck.kip-teklif')}</p>
                {urunlereGit}
              </div>
            </Card>
          ) : !hazir ? (
            <div aria-hidden="true" data-odeme-yukleniyor="" style={{ minHeight: 'var(--bosluk-56)' }} />
          ) : kalemler.length === 0 ? (
            <Card dolgu="var(--space-block)">
              <div data-odeme-bos="" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-16)' }}>
                <p style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{M('ck.bos')}</p>
                {urunlereGit}
              </div>
            </Card>
          ) : (
            <OdemeFormu
              dil={dil}
              mobil={mobil}
              metin={metin}
              ayar={ayar}
              kalemler={kalemler}
              iller={iller}
              adresler={adresler}
              listeyiDuzenle={() => panel.ayarla(true)}
              reddedildi={reddedildi}
              {...(onGonder === undefined ? {} : { onGonder })}
            />
          )}
        </div>
      </div>
    </main>
  )
}
