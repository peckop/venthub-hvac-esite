'use client'

import { Suspense, useContext, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ds/button/Button'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'
import { Card } from '@/components/ds/surface/Card'
import { sepetMetni, seritMetni, type SepetMetni } from './metin'

/**
 * SEPETTEN VAZGEÇ sayfası (URN-353, şartname SV-1..SV-11; prototip `templates/sepet/SepetVazgec.dc.html`). Bir vazgeç diyaloğu değil: yarım kalan
 * sepet hatırlatma e-postasındaki `?t=<belirteç>` bağlantısının açtığı sayfadır; giriş istemez, açılınca belirteçle sepet hatırlatma rızası geri çekilir.
 *
 * Dört durum (`data-vazgec-durum`): `bekliyor` (ilk çizim), `tamam`, `zaten`, `yok`. Belirteç YOKSA durum `yok`tur ("Bağlantı geçersiz" + izni Hesabım › Bilgilerim'den kaldırma yolu);
 * belirteç VAR ama rıza geri çekme ucu (`geriCek`) bağlı DEĞİLSE durum `henuz`dur ve yalnız "Henüz açık değil" yazar (SV-12, OPS 25 Aralık: geçerli bağlantıya "geçersiz" demek de yanlış beyan). Bu bilinçli bir güvenli düşüştür: sunucu doğrulaması
 * (belirteç ↔ üye) olmadan "hatırlatma e-postalarından çıkarıldınız" YAZILMAZ (yanlış beyan; KVKK rıza kaydı). Uç ve rıza metni MEVZUAT/ALTYAPI işidir (SV-5, SV-8, SV-9, SV-11).
 *
 * `useSearchParams` yalnız `VazgecUcu`dadır ve kendi `Suspense`'iyle sarılıdır (kural 5); sayfa statiktir, belirteç sunucuda okunmaz.
 */
export type VazgecDurumu = 'bekliyor' | 'tamam' | 'zaten' | 'yok' | 'henuz'
/** Rıza geri çekme ucunun cevabı: belirteç geçerliyse `tamam` (bu çağrı geri çekti) ya da `zaten` (önceden geri çekilmişti), değilse `yok`. `henuz` ucun değil sayfanın durumudur. */
export type RizaGeriCek = (belirtec: string) => Promise<Exclude<VazgecDurumu, 'bekliyor' | 'henuz'>>

export interface VazgecAdresleri {
  anasayfa: string
  hesap: string
}

export interface VazgecSayfasiProps {
  dil: 'tr' | 'en'
  metin: SepetMetni
  adresler: VazgecAdresleri
  /** Sunucu tarafı geri çekme ucu (belirteç doğrulaması orada). Verilmezse durum `yok`tur. */
  geriCek?: RizaGeriCek
}

const SAYFA_KABI_SINIFI = 'w-full px-bosluk-16 pb-block md:px-page md:pb-bosluk-40'
const KAP_STILI: CSSProperties = { width: '100%', maxWidth: 'var(--icerik-max)', minWidth: 0, margin: '0 auto' }

/** Saf görünüm: durum verilir, ağ ve adres okunmaz. */
export function VazgecGovdesi({ dil, metin, adresler, durum }: Omit<VazgecSayfasiProps, 'geriCek'> & { durum: VazgecDurumu }) {
  const mobil = useContext(OlcuBaglam)
  const M = (anahtar: string) => sepetMetni(metin, anahtar)
  const konum = [{ ad: M('tx.e_anasayfa'), href: adresler.anasayfa }, { ad: M('svz.baslik') }]
  return (
    <main id="icerik" data-tur="sepet-vazgec" className={SAYFA_KABI_SINIFI} style={{ paddingTop: 'var(--kapak-ust)' }}>
      <div className="flex flex-col" style={{ gap: 'var(--bosluk-24)', ...(mobil ? {} : { paddingBottom: 'var(--bosluk-44)' }) }}>
        {mobil ? null : (
          <div style={{ ...KAP_STILI, marginTop: 'calc(-1 * var(--kapak-ust))' }}>
            <SectionRail mobil={mobil} metin={seritMetni(metin)} konum={konum} bolumler={[]} />
          </div>
        )}
        <div
          data-vh-sepet-vazgec=""
          lang={dil}
          className="flex flex-col"
          style={{ ...KAP_STILI, gap: 'var(--bosluk-24)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}
        >
          <PageTitle mobil={mobil} baslik={M('svz.baslik')} alt={M('svz.alt')} />
          <Card dolgu="var(--space-block)">
            <div role="status" data-vazgec-durum={durum} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-12)' }}>
              {/* SV-12 (A-9): belirteç var, uç yok: "geçersiz" de "çıkarıldınız" da yanlış beyan olur; yalnız "Henüz açık değil" yazılır, açıklama yok. */}
              <b style={{ fontSize: 'var(--size-h3)' }}>{durum === 'henuz' ? M('odeme.henuz-acik-degil') : M(`svz.s-${durum}`)}</b>
              {durum === 'henuz' ? null : (
                <span style={{ fontSize: 'var(--size-body)', lineHeight: 1.55, color: 'hsl(var(--text-body))' }}>{M(`svz.a-${durum}`)}</span>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-12)' }}>
                <Button tur="cerceveli" href={adresler.anasayfa}>
                  {M('svz.magaza')}
                </Button>
                <Button tur="baglanti" href={adresler.hesap}>
                  {M('svz.hesap')}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </main>
  )
}

/** Adres ucu: `?t=` okunur, belirteç varsa uç BİR kez çağrılır (Strict Mode çift efektinde de aynı söz paylaşılır). */
function VazgecUcu({ dil, metin, adresler, geriCek }: VazgecSayfasiProps) {
  const belirtec = useSearchParams().get('t') ?? ''
  const sozler = useRef(new Map<string, Promise<VazgecDurumu>>())
  const [sonuc, setSonuc] = useState<{ belirtec: string; durum: VazgecDurumu } | null>(null)

  useEffect(() => {
    if (belirtec === '' || geriCek === undefined) return // belirteç yok: "yok"; uç yok: "henuz" (aşağıda)
    let iptal = false
    let soz = sozler.current.get(belirtec)
    if (soz === undefined) {
      soz = geriCek(belirtec).catch((): VazgecDurumu => 'yok')
      sozler.current.set(belirtec, soz)
    }
    void soz.then((durum) => {
      if (!iptal) setSonuc({ belirtec, durum })
    })
    return () => {
      iptal = true
    }
  }, [belirtec, geriCek])

  const durum: VazgecDurumu = belirtec === '' ? 'yok' : geriCek === undefined ? 'henuz' : sonuc?.belirtec === belirtec ? sonuc.durum : 'bekliyor'
  return <VazgecGovdesi dil={dil} metin={metin} adresler={adresler} durum={durum} />
}

export function VazgecSayfasi(props: VazgecSayfasiProps) {
  return (
    <Suspense fallback={<VazgecGovdesi dil={props.dil} metin={props.metin} adresler={props.adresler} durum="bekliyor" />}>
      <VazgecUcu {...props} />
    </Suspense>
  )
}
