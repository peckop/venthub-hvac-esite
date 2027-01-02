import type { CSSProperties, ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { FileField } from '@/components/ds/form/FileField'
import { Segmented } from '@/components/ds/form/Segmented'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import type { Dil } from '@/lib/dil'
import { E_BELGE_TURLERI, FIRMA_TURLERI, type KunyeEksigi, kunyeEksikleri, PARA_BIRIMLERI } from '@/lib/panel/ayar/firma-okuma'
import type { FirmaAlanHatasi, FirmaYazilan } from '@/lib/panel/ayar/firma-yazma'

import { useDarEkran } from '../liste/dar-ekran'
import type { FirmaMetni } from './firma-metin'

/**
 * Firma bilgileri gövdesi (TSR-256 PR1 çizim + PR2 düzenleme; MA-2..MA-8, MM-2, MM-3, MM-4). Altı bölüm, bölüm kimlikleri adrese bağlanabilir
 * (`#kimlik`, `#iletisim`, `#yasal-bilgi`, `#ebelge`, `#banka-belge`, `#para-donem`; `scroll-margin-top`). Değerler ÜSTTE tutulur (`FirmaEkrani`):
 * bu bileşen kontrollüdür (durum yok), her alan `onDeger` ile yama yollar. Seçim alanları DS `SelectField`'tir (firma türü, e-belge, para birimi, mali yıl).
 * Logo yükleme ve banka hesabı seçimi henüz yoktur: düğmeler yerinde DEVRE DIŞIDIR ("Henüz açık değil"), gizlenmez.
 * e-Belge türüne bağlı alanlar yalnız o türde görünür: entegratör e-Fatura ve e-Arşiv'de, GB ve PK etiketi yalnız e-Fatura'da.
 */

const BOLUM_STILI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', scrollMarginTop: 'var(--bosluk-96, 96px)' } as const
const KART_ICI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' } as const
/**
 * Ayar kalıbı (TSR-288; prototip `PanelShell kalip="ayar"` + MagazaAyar `--alan-satir-cizgi:0`). İçerik sınırı `maxWidth: var(--ayar-sayfa)` (880 px; `tokens/panel.css`, mobilde jeton yok → sınırsız).
 * Alan satırı düzeni `data-kalip="ayar"` seçicisinden gelir (`tokens/panel.css` 29-38): etiket 240 solda, denetim en çok 420 sağda, sığmayınca sarar (etiket üste iner; yatay taşma yok);
 * satır dolgusu 10 px. Satırlar arası çizgi bu sayfada yok (`--alan-satir-cizgi: 0`, prototipte de içerik kutusunda sıfırlanır).
 */
const FORM_STILI = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-32)', minWidth: 0, maxWidth: 'var(--ayar-sayfa, none)', '--alan-satir-cizgi': '0' } as CSSProperties
const IKI_SUTUN = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 'var(--bosluk-16)' } as const

/** Devre dışı Logo denetimi: ikon görünür (geometri prototiple aynı), imleç "yapılamaz", girdi olay almaz. Seçici `[data-logo]` kapsamıdır, başka alana dokunmaz. */
const LOGO_CSS = '[data-logo] input:disabled ~ svg{display:inline}[data-logo] label,[data-logo] input{cursor:not-allowed}[data-logo] input{pointer-events:none}'

const EKSIK_ANAHTARI: Readonly<Record<KunyeEksigi, (sahis: boolean) => string>> = {
  unvan: () => 'ma.fy-unvan',
  adres: () => 'ma.adres',
  vergiNo: (sahis) => (sahis ? 'ma.fy-tckn' : 'ma.fy-vkn'),
  vergiDairesi: () => 'ma.fy-vd',
  mersis: () => 'ma.fy-mersis',
}

const E_BELGE_ANAHTARI = { efatura: 'ma.fy-eb-efatura', earsiv: 'ma.fy-eb-earsiv', kagit: 'ma.fy-eb-yok' } as const
const FIRMA_TURU_ANAHTARI = { sirket: 'ma.fy-kisi-tuzel', sahis: 'ma.fy-kisi-sahis' } as const

/** Alana özgü hata yazısının anahtarı (şartname MM-2/MM-3 metinleri); özel metni olmayan alan genel "geçersiz değer" yazısını alır. */
const HATA_ANAHTARI: Readonly<Record<string, string>> = {
  vkn: 'ma.fy-hata-vkn',
  tckn: 'ma.fy-hata-tckn',
  mersisNo: 'ma.fy-hata-mersis',
  gbEtiketi: 'ma.fy-hata-etiket',
  pkEtiketi: 'ma.fy-hata-etiket',
}

/** 1-12 → ay adı, dile göre (Ocak … Aralık). Gün sabit ayın başı; saat dilimi UTC (kayma yok). */
export function ayAdi(ay: number, dil: Dil): string {
  const ad = new Intl.DateTimeFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, ay - 1, 1)))
  return ad.charAt(0).toLocaleUpperCase(dil === 'en' ? 'en' : 'tr') + ad.slice(1)
}

export interface FirmaFormuProps {
  deger: FirmaYazilan
  /** Değişen alanların yaması (yalnız değişenler). */
  onDeger: (yama: Partial<FirmaYazilan>) => void
  /** Sunucu ya da yerel doğrulama hataları (alan adı → tür). */
  hatalar: Readonly<Record<string, FirmaAlanHatasi>>
  /** Kayıtlı bir logo yolu var mı (yalnız bilgi; yükleme yok). */
  logoVar: boolean
  dil: Dil
  metin: FirmaMetni
}

export function FirmaFormu({ deger, onDeger, hatalar, logoVar, dil, metin }: FirmaFormuProps): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const dar = useDarEkran()
  const sahis =deger.firmaTuru === 'sahis'
  const eksik = kunyeEksikleri({ ...deger, logoYolu: null, belgeBankaHesaplari: [] })
  const eksikYazisi = M('ma.fy-kunye-eksik').replace('{a}', eksik.map((e) => M(EKSIK_ANAHTARI[e](sahis))).join(' · '))
  const hataYazisi = (ad: string): string | undefined => {
    const h = hatalar[ad]
    if (h === undefined) return undefined
    if (h === 'ayni') return M('ma.fy-hata-ayni')
    return M(HATA_ANAHTARI[ad] ?? 'fb.gecersiz')
  }
  const alan = (
    etiket: string,
    ad: Exclude<keyof FirmaYazilan, 'firmaTuru' | 'eBelgeMukellefiyet' | 'paraBirimi' | 'maliYilBasi'>,
    ek?: { aciklama?: string; yerTutucu?: string; tip?: 'tel' | 'email'; cokSatir?: boolean },
  ): ReactNode => (
    <TextField
      etiket={etiket}
      deger={deger[ad]}
      onDeger={(v) => onDeger({ [ad]: v })}
      hata={hataYazisi(ad) ?? false}
      aciklama={ek?.aciklama}
      yerTutucu={ek?.yerTutucu}
      tip={ek?.tip}
      cokSatir={ek?.cokSatir}
    />
  )
  const eBelge = deger.eBelgeMukellefiyet
  const HAD = M('pu.henuz-acik-degil')
  return (
    <div data-firma-formu="" data-kalip="ayar" style={FORM_STILI}>
      <section id="kimlik" aria-labelledby="kimlik-b" style={BOLUM_STILI}>
        <SectionHeading id="kimlik-b" baslik={M('ma.kimlik')} />
        <Card>
          <div style={KART_ICI}>
            {alan(M('ma.firma-ad'), 'firmaAdi')}
            {/*
              Yükleme yolu yok (sonraki iş): öğe prototipteki gibi çizilir (FileField) ama fieldset ile GERÇEKTEN devre dışıdır (`:disabled`: dosya seçilemez, tıklama etkisiz) ve "Henüz açık değil" yazar.
              Geometri prototipin etkin denetimiyle aynıdır (118x36, ikon görünür): `tokens/panel.css` 215 devre dışı girdinin ikonunu gizler (`input:disabled ~ svg`), burada geri açılır.
              "Henüz açık değil" akış DIŞIDIR (absolute, fieldset sağ üstü, etiketle aynı satır): Kimlik bölümünün yüksekliği prototiple aynı kalır (satır eklemez); `aria-describedby` ile denetime bağlanır.
            */}
            <fieldset data-logo="" disabled aria-describedby="logo-acik-degil" title={HAD} style={{ position: 'relative', border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <style>{LOGO_CSS}</style>
              <FileField baslik={M('ma.logo')} dugme={M('tm.logo-dugme')} aciklama={M('ma.logo-ac')} cok={false} dosyalar={logoVar ? [M('ma.logo-var')] : []} />
              <span id="logo-acik-degil" data-logo-acik-degil="" style={{ position: 'absolute', top: 0, insetInlineEnd: 0, fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>
                {HAD}
              </span>
            </fieldset>
          </div>
        </Card>
      </section>

      <section id="iletisim" aria-labelledby="iletisim-b" style={BOLUM_STILI}>
        <SectionHeading id="iletisim-b" baslik={M('ma.iletisim')} />
        <Card>
          <div style={IKI_SUTUN}>
            {alan(M('ma.tel'), 'telefon', { tip: 'tel' })}
            {alan(M('ma.whatsapp'), 'whatsapp', { tip: 'tel' })}
            {alan(M('ma.eposta'), 'eposta', { tip: 'email' })}
            {alan(M('ma.saat'), 'calismaSaatleri')}
            {alan(M('ma.adres'), 'adres', { cokSatir: true })}
            {alan(M('ma.instagram'), 'instagram', { yerTutucu: 'https://' })}
            {alan(M('ma.linkedin'), 'linkedin', { yerTutucu: 'https://' })}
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
            <Segmented
              tur="secim"
              baslik={M('ma.fy-kisi')}
              secenekler={FIRMA_TURLERI.map((t) => ({ id: t, ad: M(FIRMA_TURU_ANAHTARI[t]) }))}
              secili={deger.firmaTuru}
              onSec={(v) => onDeger({ firmaTuru: FIRMA_TURLERI.find((t) => t === v) ?? deger.firmaTuru })}
            />
            {alan(M('ma.fy-unvan'), 'ticaretUnvani', { aciklama: M('ma.fy-unvan-ac') })}
            {sahis ? alan(M('ma.fy-tckn'), 'tckn') : alan(M('ma.fy-vkn'), 'vkn')}
            {alan(M('ma.fy-vd'), 'vergiDairesi')}
            {alan(M('ma.fy-mersis'), 'mersisNo', { aciklama: M('ma.fy-mersis-ac') })}
            {alan(M('ma.fy-sicil'), 'ticaretSicilNo', { aciklama: M('ma.fy-sicil-ac') })}
          </div>
        </Card>
      </section>

      <section id="ebelge" aria-labelledby="ebelge-b" style={BOLUM_STILI}>
        <SectionHeading id="ebelge-b" baslik={M('ma.fy-ebelgeB')} alt={M('ma.fy-ebelgeAlt')} />
        <Card>
          <div style={KART_ICI}>
            {/* Prototip: üç seçenek (e-Fatura, e-Arşiv, Yok); değer boşken hiçbiri seçili çizilmez ("Seçilmedi" seçeneği yok). */}
            <Segmented
              tur="secim"
              baslik={M('ma.fy-eb')}
              secenekler={E_BELGE_TURLERI.map((t) => ({ id: t, ad: M(E_BELGE_ANAHTARI[t]) }))}
              secili={eBelge ?? ''}
              onSec={(v) => onDeger({ eBelgeMukellefiyet: E_BELGE_TURLERI.find((t) => t === v) ?? null })}
            />
            {eBelge === 'efatura' || eBelge === 'earsiv' ? alan(M('ma.fy-entegrator'), 'ozelEntegrator') : null}
            {eBelge === 'efatura' ? (
              <>
                {alan(M('ma.fy-gb'), 'gbEtiketi', { yerTutucu: 'urn:mail:defaultgb@firma.com.tr', aciklama: M('ma.fy-etiket-ac') })}
                {alan(M('ma.fy-pk'), 'pkEtiketi', { yerTutucu: 'urn:mail:defaultpk@firma.com.tr' })}
              </>
            ) : null}
          </div>
        </Card>
      </section>

      <section id="banka-belge" aria-labelledby="banka-belge-b" style={BOLUM_STILI}>
        <SectionHeading id="banka-belge-b" baslik={M('ma.fy-bankaB')} alt={M('ma.fy-bankaAlt')} />
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            {/* Muhasebe banka hesapları tablosu henüz yok: liste her zaman boştur. Bağlantı hesap olsun olmasın HER ZAMAN çizilir (MA-7); hedef yokken devre dışıdır. */}
            <p data-banka-yok="" style={{ margin: 0, fontSize: 'var(--size-body-small)' }}>
              {M('ma.fy-bankaYok')}
            </p>
            <div style={{ alignSelf: 'flex-start' }}>
              {/* Prototip: metin bağlantısı (kenarsız, dolgusuz), `--hedef-min` yükseklik. Dolgusuz, kenarsız, şeffaf her genişlikte; telefonda 44 dokunma hedefi, masaüstünde 36 (bölüm yüksekliği değişmez). */}
              <Button tur="cerceveli" disabled aria-disabled="true" title={HAD} style={{ ...(dar ? { minHeight: 'var(--hedef-min)' } : {}), padding: 0, border: 0, background: 'transparent' }}>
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
            <Segmented
              tur="secim"
              baslik={M('ma.fy-para')}
              secenekler={PARA_BIRIMLERI.map((p) => ({ id: p, ad: M(`ma.fy-para-${p}`) }))}
              secili={deger.paraBirimi}
              onSec={(v) => onDeger({ paraBirimi: PARA_BIRIMLERI.find((p) => p === v) ?? deger.paraBirimi })}
            />
            <SelectField
              baslik={M('ma.fy-maliyil')}
              secenekler={Array.from({ length: 12 }, (_, i) => ({ deger: i + 1, ad: ayAdi(i + 1, dil) }))}
              secili={deger.maliYilBasi}
              onSec={(v) => onDeger({ maliYilBasi: Number(v) })}
            />
          </div>
        </Card>
      </section>
    </div>
  )
}
