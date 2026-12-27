import type { ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { TextField } from '@/components/ds/form/TextField'
import { Card } from '@/components/ds/surface/Card'
import { metinDoldur } from '@/components/panel/liste/metin'
import type { KartModeli, KartTuru, SatirModeli } from '@/lib/panel/ortak-listeler/kartlar'
import type { OrtakMetni } from '@/lib/panel/ortak-listeler/metin'

/**
 * Ortak listeler kartı (URN-413 B; şartname OL-7, OL-10..OL-13, OL-15, OL-19): beş kartın AYNI kalıbı. Başlık (3. seviye), açıklama, satırlar, ekleme formu.
 * YAZMA YOK: ad alanı, tam sayı kutusu, Pasif, Sil ve ekleme formunun hepsi DEVRE DIŞIDIR ve "Henüz açık değil" ipucunu taşır (gizlenmez). Sunucu bileşenidir (durum yok).
 * Okuma durumları (yalnız ölçü birimi kartı): kayıt yok = `ol.bos`, okunamadı ve yetkisiz ayrı iletilerdir; hata ayrıntısı ekrana yazılmaz. Kart başlığı ve devre dışı form her durumda görünür.
 */

const SATIR_STILI = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 'var(--bosluk-4) var(--bosluk-12)',
  borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))',
  padding: 'var(--bosluk-2) 0',
} as const
const KUCUK_YAZI = { fontSize: 'var(--size-body-small)' } as const
const SOLUK = { ...KUCUK_YAZI, color: 'hsl(var(--text-muted))' } as const
/** Kapalı denetimler prototipin AÇIK rengini taşır (yazma kapalıyken de ekran prototiple aynı görünür; kapalılık ve "Henüz açık değil" ipucu aynı kalır; DS'in genel kapalı rengi değişmez): onay kutuları `kilitli` (DS: koyu kutu ve güçlü yazı, `aria-disabled`), Sil bağlantısı ve Ekle düğmesi `--primary-navy` (panel kalıbı: 13,13,13 ve 28,74,89). */
const ACIK_BAGLANTI = { color: 'hsl(var(--primary-navy))' } as const
export const ACIK_CERCEVELI = { color: 'hsl(var(--primary-navy))', border: 'var(--cizgi-orta) solid hsl(var(--primary-navy))', background: 'hsl(var(--surface-card))' } as const
/** 375 'Dosya seç' (EylemKarti): kapalı birincil düğme prototipin dolu rengini taşır (Button tur="ana" açık hâli: --eylem-ana zemin, --text-on-dark yazı). */
export const ACIK_ANA = { background: 'hsl(var(--eylem-ana, var(--action-terracotta-deep)))', color: 'hsl(var(--text-on-dark))' } as const
const GIZLI_YAZI = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' } as const

/** Ekleme formundaki kod alanının yer tutucu anahtarı: birimde `st.bi-yeni-yer`, öbürlerinde `ol.yer-<tür>`. */
const kodYerTutucu = (tur: KartTuru): string => (tur === 'birim' ? 'st.bi-yeni-yer' : `ol.yer-${tur}`)

function Satir({ s, metin }: { s: SatirModeli; metin: OrtakMetni }): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const kullanim = s.kullanim ?? 0
  const kullanimda = kullanim > 0
  return (
    <li data-ol-satir="" data-kod={s.kod} style={SATIR_STILI}>
      <span style={{ flex: '0 0 var(--sutun-orta)', ...KUCUK_YAZI, fontFamily: 'var(--font-mono)', color: 'hsl(var(--text-strong))' }}>{s.kod}</span>
      <span style={{ flex: '1 1 var(--alan-sayi)', minWidth: 0 }}>
        {s.ad.tur === 'alan' ? (
          <span title={HAD} style={{ display: 'block' }}>
            <TextField etiket={M('ol.c-ad')} etiketGizli deger={s.ad.deger} yerTutucu={s.ad.yerTutucu} disabled />
          </span>
        ) : (
          <span style={{ ...KUCUK_YAZI, color: 'hsl(var(--text-body))' }}>
            {s.ad.ad} <span style={{ color: 'hsl(var(--text-muted))' }}>{`· ${s.ad.not}`}</span>
          </span>
        )}
      </span>
      {s.tamSayi === null ? null : (
        <CheckboxField secili={s.tamSayi} kilitli neden={HAD}>
          {M('st.bi-tam')}
        </CheckboxField>
      )}
      {/* Kullanım kaynağı olmayan liste (ödeme, teslim, para, proje türü): "0" ya da "Kullanılmıyor" YAZILMAZ (bilinmeyen sayı 0 değildir); prototipteki satır yerinde "Henüz açık değil" durur, ipucu `ol.kullanim-yok-ipucu`. */}
      {s.kullanim === null ? (
        // Telefonda uzun "Henüz açık değil" yazısı denetimleri kaydırıyordu: görünen yazı "–", hücre genişliği "Kullanılmıyor" yazısınınkiyle aynı (sabit en), ekran okuyucu metni ipucuyla aynı.
        <span data-ol-kullanim="bilinmiyor" title={M('ol.kullanim-yok-ipucu')} style={{ flex: '0 0 auto', position: 'relative', minWidth: '11ch', ...SOLUK }}>
          <span aria-hidden="true">–</span>
          <span style={GIZLI_YAZI}>{M('ol.kullanim-yok-ipucu')}</span>
        </span>
      ) : (
        <span data-ol-kullanim="" style={{ flex: '0 0 auto', ...SOLUK }}>
          {kullanimda ? metinDoldur(M('ol.kullanimda-n'), { n: kullanim }) : M('ol.kullanilmiyor')}
        </span>
      )}
      {s.yerel ? (
        // Prototip `pasifYok`: Pasif kutusu ve Sil yerine düz soluk yazı (rozet DEĞİL, satır 20,7 px); neden `title` ve `ol.h-ol-yerel` ipucunda kalır.
        <span data-ol-yerel="" title={M('ol.h-ol-yerel')} style={SOLUK}>
          {M('ol.yerel')}
        </span>
      ) : (
        <>
          <CheckboxField secili={s.pasif} kilitli neden={HAD}>
            {M('ol.pasif')}
          </CheckboxField>
          {/* Prototip `silVar: !yerel && !K.toplam`: kullanımdaki satırda Sil HİÇ çizilmez (yalnız "{n} kayıtta kullanılıyor" yazısı kalır); kullanımsız satırda Sil çizilir, yazma kapalıyken devre dışıdır.
              `baglanti` düğmesi `title`'ı atar (DS: ✕ ipucu çıkmasın); ipucu sarmalayanda durur, neden ayrıca `aria-description` ile okunur. */}
          {kullanimda ? null : (
            <span data-ol-sil="" title={HAD}>
              <Button tur="baglanti" disabled aria-disabled="true" aria-description={HAD} style={ACIK_BAGLANTI}>
                {M('ol.sil')}
              </Button>
            </span>
          )}
        </>
      )}
    </li>
  )
}

/** Ekleme formu (şartname OL-13; prototip `data-ol-yeni`): kod, ad ve düğme; hepsi devre dışı. Prototipin ekleme satırında "Tam sayı" kutusu YOKTUR (yeni birim `tam: false` ile eklenir; kutu yalnız mevcut satırlarda). */
function YeniForm({ tur, metin }: { tur: KartTuru; metin: OrtakMetni }): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const HAD = M('pu.henuz-acik-degil')
  const birim = tur === 'birim'
  return (
    <div data-ol-yeni="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-8)', paddingTop: 'var(--bosluk-4)' }}>
      <span title={HAD} style={{ flex: '1 1 var(--alan-sayi)', minWidth: 0 }}>
        <TextField etiket={M(birim ? 'st.bi-yeni' : 'ol.yeni-kod')} deger="" yerTutucu={M(kodYerTutucu(tur))} disabled />
      </span>
      <span title={HAD} style={{ flex: '1 1 var(--alan-sayi)', minWidth: 0 }}>
        <TextField etiket={M('ol.yeni-ad')} deger="" yerTutucu={M(`ol.yer-ad-${tur}`)} disabled />
      </span>
      <Button tur="cerceveli" disabled aria-disabled="true" title={HAD} style={ACIK_CERCEVELI}>
        {M('st.bi-ekle')}
      </Button>
    </div>
  )
}

export function OrtakKart({ kart, metin }: { kart: KartModeli; metin: OrtakMetni }): ReactNode {
  const M = (k: string): string => metin[k] ?? ''
  const baslikKimligi = `ol-${kart.tur}-baslik`
  return (
    <Card>
      <section
        id={kart.tur === 'birim' ? 'birim' : undefined}
        data-ol-kart={kart.tur}
        {...(kart.tur === 'birim' ? { 'data-ol-birim': '' } : {})}
        aria-labelledby={baslikKimligi}
        style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', scrollMarginTop: 'var(--bosluk-96, 96px)' }}
      >
        <SectionHeading id={baslikKimligi} seviye={3} baslik={kart.baslik} />
        <p style={{ margin: 0, ...KUCUK_YAZI, lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{kart.aciklama}</p>
        {/* Prototip `data-ol-satirlar`: satırlar ve ekleme formu AYNI dikey kapta, aralık `--bosluk-2` (form satırların 2 px altında; ayrı kap olsaydı kartın 8 px aralığı gelirdi). */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
          {kart.durum === 'tamam' ? (
            <ul data-ol-satirlar="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', margin: 0, padding: 0, listStyle: 'none' }}>
              {kart.satirlar.map((s) => (
                <Satir key={s.kod} s={s} metin={metin} />
              ))}
            </ul>
          ) : kart.durum === 'bos' ? (
            <p data-ol-bos="" role="status" style={{ margin: 0, ...SOLUK }}>
              {M('ol.bos')}
            </p>
          ) : (
            <p data-ol-durum={kart.durum} role="alert" style={{ margin: 0, ...KUCUK_YAZI, color: 'hsl(var(--text-body))' }}>
              {M(kart.durum === 'yetkisiz' ? 'liste.yetkisiz' : 'liste.okunamadi')}
            </p>
          )}
          <YeniForm tur={kart.tur} metin={metin} />
        </div>
      </section>
    </Card>
  )
}
