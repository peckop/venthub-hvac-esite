import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { FieldLabel } from '@/components/ds/form/FieldLabel'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import type { Dil } from '@/lib/dil'
import { type FirmaAyari, type KunyeEksigi, kunyeEksikleri } from '@/lib/panel/ayar/firma-okuma'

import type { FirmaMetni } from './firma-metin'

/**
 * Firma bilgileri gövdesi (TSR-256 PR1; MA-2..MA-8). Altı bölüm, bölüm kimlikleri adrese bağlanabilir (`#kimlik`, `#iletisim`, `#yasal-bilgi`,
 * `#ebelge`, `#banka-belge`, `#para-donem`; `scroll-margin-top`). PR1'de alanlar DÜZENLENEMEZ: her değer DS `TextField`'in `disabled` hâliyle
 * salt okunur gösterilir (seçim alanları seçili adı taşır); yazma sonraki PR'dadır. Sunucu bileşenidir (durum yok).
 */

const BOLUM_STILI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', scrollMarginTop: 'var(--bosluk-96, 96px)' } as const
const KART_ICI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' } as const
const IKI_SUTUN = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 'var(--bosluk-16)' } as const

const EKSIK_ANAHTARI: Readonly<Record<KunyeEksigi, (sahis: boolean) => string>> = {
  unvan: () => 'ma.fy-unvan',
  adres: () => 'ma.adres',
  vergiNo: (sahis) => (sahis ? 'ma.fy-tckn' : 'ma.fy-vkn'),
  vergiDairesi: () => 'ma.fy-vd',
  mersis: () => 'ma.fy-mersis',
}

const E_BELGE_ANAHTARI = { efatura: 'ma.fy-eb-efatura', earsiv: 'ma.fy-eb-earsiv', kagit: 'ma.fy-eb-yok' } as const

/** 1-12 → ay adı, dile göre (Ocak … Aralık). Gün sabit ayın başı; saat dilimi UTC (kayma yok). */
export function ayAdi(ay: number, dil: Dil): string {
  const ad = new Intl.DateTimeFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, ay - 1, 1)))
  return ad.charAt(0).toLocaleUpperCase(dil === 'en' ? 'en' : 'tr') + ad.slice(1)
}

export interface FirmaFormuProps {
  ayar: FirmaAyari
  dil: Dil
  metin: FirmaMetni
}

export function FirmaFormu({ ayar, dil, metin }: FirmaFormuProps): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const sahis = ayar.firmaTuru === 'sahis'
  const eksik = kunyeEksikleri(ayar)
  const eksikYazisi = M('ma.fy-kunye-eksik').replace('{a}', eksik.map((e) => M(EKSIK_ANAHTARI[e](sahis))).join(' · '))
  const salt = (etiket: string, deger: string, ek?: { aciklama?: string; yerTutucu?: string; tip?: 'tel' | 'email'; cokSatir?: boolean }): ReactNode => (
    <TextField etiket={etiket} deger={deger} disabled aciklama={ek?.aciklama} yerTutucu={ek?.yerTutucu} tip={ek?.tip} cokSatir={ek?.cokSatir} />
  )
  const eBelge = ayar.eBelgeMukellefiyet
  const eBelgeAdi = eBelge === null ? '' : M(E_BELGE_ANAHTARI[eBelge])
  const HAD = M('pu.henuz-acik-degil')
  return (
    <div data-firma-formu="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-32)', minWidth: 0, maxWidth: 'var(--kolon-okunur, none)' }}>
      <p style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>{M('fb.salt-okunur')}</p>

      <section id="kimlik" aria-labelledby="kimlik-b" style={BOLUM_STILI}>
        <SectionHeading id="kimlik-b" baslik={M('ma.kimlik')} />
        <Card>
          <div style={KART_ICI}>
            {salt(M('ma.firma-ad'), ayar.firmaAdi)}
            <div data-logo="" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-8)' }}>
              <FieldLabel>{M('ma.logo')}</FieldLabel>
              {/* Yükleme yolu yok (yazma sonraki PR): düğme gizlenmez, yerinde devre dışıdır. */}
              <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
                {M('tm.logo-dugme')}
              </Button>
              {ayar.logoYolu === null ? null : <span data-logo-var="">{M('ma.logo-var')}</span>}
              <span style={{ fontSize: 'var(--size-caption)' }}>{M('ma.logo-ac')}</span>
            </div>
          </div>
        </Card>
      </section>

      <section id="iletisim" aria-labelledby="iletisim-b" style={BOLUM_STILI}>
        <SectionHeading id="iletisim-b" baslik={M('ma.iletisim')} />
        <Card>
          <div style={IKI_SUTUN}>
            {salt(M('ma.tel'), ayar.telefon, { tip: 'tel' })}
            {salt(M('ma.whatsapp'), ayar.whatsapp, { tip: 'tel' })}
            {salt(M('ma.eposta'), ayar.eposta, { tip: 'email' })}
            {salt(M('ma.saat'), ayar.calismaSaatleri)}
            {salt(M('ma.adres'), ayar.adres, { cokSatir: true })}
            {salt(M('ma.instagram'), ayar.instagram)}
            {salt(M('ma.linkedin'), ayar.linkedin)}
          </div>
        </Card>
      </section>

      <section id="yasal-bilgi" aria-labelledby="yasal-bilgi-b" style={BOLUM_STILI}>
        <SectionHeading id="yasal-bilgi-b" baslik={M('ma.fy-yasalB')} alt={M('ma.fy-yasalAlt')} />
        {eksik.length === 0 ? null : (
          <p role="status" data-kunye-eksik="" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.45, color: 'hsl(var(--status-danger))', textWrap: 'pretty' }}>
            {eksikYazisi}
          </p>
        )}
        <Card>
          <div style={KART_ICI}>
            {salt(M('ma.fy-kisi'), M(sahis ? 'ma.fy-kisi-sahis' : 'ma.fy-kisi-tuzel'))}
            {salt(M('ma.fy-unvan'), ayar.ticaretUnvani, { aciklama: M('ma.fy-unvan-ac') })}
            {sahis ? salt(M('ma.fy-tckn'), ayar.tckn) : salt(M('ma.fy-vkn'), ayar.vkn)}
            {salt(M('ma.fy-vd'), ayar.vergiDairesi)}
            {salt(M('ma.fy-mersis'), ayar.mersisNo, { aciklama: M('ma.fy-mersis-ac') })}
            {salt(M('ma.fy-sicil'), ayar.ticaretSicilNo, { aciklama: M('ma.fy-sicil-ac') })}
          </div>
        </Card>
      </section>

      <section id="ebelge" aria-labelledby="ebelge-b" style={BOLUM_STILI}>
        <SectionHeading id="ebelge-b" baslik={M('ma.fy-ebelgeB')} alt={M('ma.fy-ebelgeAlt')} />
        <Card>
          <div style={KART_ICI}>
            {salt(M('ma.fy-eb'), eBelgeAdi)}
            {eBelge === 'efatura' || eBelge === 'earsiv' ? salt(M('ma.fy-entegrator'), ayar.ozelEntegrator) : null}
            {eBelge === 'efatura' ? (
              <>
                {salt(M('ma.fy-gb'), ayar.gbEtiketi, { yerTutucu: 'urn:mail:defaultgb@firma.com.tr', aciklama: M('ma.fy-etiket-ac') })}
                {salt(M('ma.fy-pk'), ayar.pkEtiketi, { yerTutucu: 'urn:mail:defaultpk@firma.com.tr' })}
              </>
            ) : null}
          </div>
        </Card>
      </section>

      <section id="banka-belge" aria-labelledby="banka-belge-b" style={BOLUM_STILI}>
        <SectionHeading id="banka-belge-b" baslik={M('ma.fy-bankaB')} alt={M('ma.fy-bankaAlt')} />
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            {/* Muhasebe banka hesapları tablosu henüz yok: liste her zaman boştur. Bağlantı hesap olsun olmasın HER ZAMAN çizilir (MA-7); hedef yokken devre dışı. */}
            <p data-banka-yok="" style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>
              {M('ma.fy-bankaYok')}
            </p>
            <div style={{ alignSelf: 'flex-start' }}>
              <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
                {M('ma.fy-bankaGit')}
              </Button>
            </div>
          </div>
        </Card>
      </section>

      <section id="para-donem" aria-labelledby="para-donem-b" style={BOLUM_STILI}>
        <SectionHeading id="para-donem-b" baslik={M('ma.fy-paraB')} alt={M('ma.fy-paraAlt')} />
        <Card>
          <div style={KART_ICI}>
            {salt(M('ma.fy-para'), M(`ma.fy-para-${ayar.paraBirimi}`))}
            {salt(M('ma.fy-maliyil'), ayAdi(ayar.maliYilBasi, dil))}
          </div>
        </Card>
      </section>
    </div>
  )
}
