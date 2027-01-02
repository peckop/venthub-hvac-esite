import { TextField } from '@/components/ds/form/TextField'
import { Badge } from '@/components/ds/surface/Badge'
import { Card } from '@/components/ds/surface/Card'
import type { Dil } from '@/lib/dil'
import { PANEL_KOKU, tabanAdresi } from '@/lib/panel/adres'
import { ListeKartBasligi } from '@/components/panel/liste'
import { GecisAlani } from '@/components/panel/yazma-ortak/gecis-alani'
import { panelTarih } from '@/lib/panel/tarih'
import { IADE_KAPALI_HEDEFLER, IADE_SONRAKI, rozetSinifi, sonrakiDurumlar } from '@/lib/panel/iadeler/gorunum'
import type { IadeKaydi } from '@/lib/panel/iadeler/okuma'
import { gecisSecenekleri } from '@/lib/panel/yazma-ortak/gecis'
import { yazmaMetni } from '@/lib/panel/yazma-ortak/metin'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'
import { paraYaz, tarihYaz } from '../site-siparisleri/siparis-karti'
import { doldur } from '../site-siparisleri/metin-dilden'
import { DURUM_ANAHTARI, EYLEM_ANAHTARI, type IadeMetni, kodMetni } from './metin-dilden'

/** Geçiş sunucu eylemi (`eylemler.ts` `gecIade`); verilmezse (ölçüm yolu) geçiş düğmeleri çizilir ama devre dışıdır. */
export type IadeEylemi = (iadeId: string, hedef: string, neden: string, beklenen: string) => Promise<IslemSonucu>

const bolumBaslik ={ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 700 } as const
const PARA_BIRIMI = 'TRY'
const bolumSatir = { margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', textWrap: 'pretty' } as const

/**
 * Tek iade kartı (şartname IA-3..IA-5; prototip PanelSite.dc.html 87-89): `<details>` ile aç/kapa. Tabloda iade numarası, kalem, taşıyıcı, takip
 * no ve geçmiş yoktur: bu bölümler ÇİZİLMEZ; ekranda yalnız canlı verisi olan alanlar durur. İade tutarı (yoksa satır çizilmez) ve iç not
 * (boşsa "Not yok.") yönetici okuma işlevinden gelir; iç not müşteriye gitmez.
 * Durum değiştiren her düğme ve alan çizilir ama devre dışıdır ("Henüz açık değil"); "Siparişe git" gerçek bağlantıdır.
 */
export function IadeKarti({ i, dil, metin, eylem, mobil = false, taban = PANEL_KOKU }: { i: IadeKaydi; dil: Dil; metin: IadeMetni; eylem?: IadeEylemi; mobil?: boolean; taban?: string }) {
  const HAD = metin['pu.henuz-acik-degil']
  const sonraki = sonrakiDurumlar(i.durum)
  const secenekler = gecisSecenekleri(i.durum, IADE_SONRAKI, IADE_KAPALI_HEDEFLER)
  // Prototip `sy.iade-baslik`: "{no} · sipariş {s}". İade numarası yoksa (eski kayıt/ölçüm) numara kısmı HİÇ çizilmez; sipariş okunamadıysa numara tek başına durur.
  const siparisBasligi = i.siparisNo === null ? metin['sy.iade-sip-okunamadi'] : doldur(metin['sy.iade-sip'], { s: i.siparisNo })
  const baslik = i.iadeNo === null ? siparisBasligi : i.siparisNo === null ? i.iadeNo : doldur(metin['sy.iade-baslik'], { no: i.iadeNo, s: i.siparisNo })
  // Prototip PanelSite.dc.html:88: bilgi satırı e-posta, "İade tutarı t", tarih sırasıyla; tutar belirlenmemişse (null) o parça yazılmaz.
  const bilgi = [
    i.siparisOkunamadi || i.siparisNo === null ? null : (i.eposta ?? metin['sy.misafir']),
    i.tutar === null ? null : doldur(metin['sy.iade-tutar-v'], { t: paraYaz(dil, i.tutar, PARA_BIRIMI) }),
    panelTarih(i.talepTarihi),
  ].filter((x): x is string => x !== null && x !== '')
  const tarihler = [
    { ad: metin['sy.d-requested'], t: i.talepTarihi },
    { ad: metin['mt.d-onaylandi'], t: i.onayTarihi },
    { ad: metin['sy.t-isleme'], t: i.islemTarihi },
    { ad: metin['bl.d-tamamlandi'], t: i.tamamTarihi },
  ].filter((x): x is { ad: string; t: string } => x.t !== null)

  return (
    <Card data-iade={i.id}>
      <details>
        <summary style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', cursor: 'pointer' }}>
          <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
            <ListeKartBasligi>{baslik}</ListeKartBasligi>
            <Badge sinif={rozetSinifi(i.durum)}>{kodMetni(metin, DURUM_ANAHTARI, i.durum)}</Badge>
          </span>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-4) var(--bosluk-16)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
            {bilgi.map((b, k) => (
              <span key={k}>{b}</span>
            ))}
          </span>
        </summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', paddingTop: 'var(--bosluk-12)', marginTop: 'var(--bosluk-12)' }}>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
            <h2 style={bolumBaslik}>{metin['es.f-neden']}</h2>
            <p style={bolumSatir}>{i.neden === '' ? '—' : i.neden}</p>
            {i.aciklama === null ? null : <p style={bolumSatir}>{i.aciklama}</p>}
          </section>
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
            <h2 style={bolumBaslik}>{metin['sy.iade-tarihler']}</h2>
            {tarihler.map((t) => (
              <p key={t.ad} style={bolumSatir}>
                {t.ad} · {tarihYaz(dil, t.t, true)}
              </p>
            ))}
          </section>
          {i.tutar === null ? null : (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
              <h2 style={bolumBaslik}>{metin['sy.i-tutar']}</h2>
              <p style={bolumSatir}>{paraYaz(dil, i.tutar, PARA_BIRIMI)}</p>
            </section>
          )}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
            <h2 style={bolumBaslik}>{metin['sy.f-not']}</h2>
            <p style={bolumSatir}>{i.yoneticiNotu ?? metin['sy.not-yok']}</p>
          </section>
          {/* Yazma yüzeyi: hepsi devre dışı (yalnız okuma). Alanlar sonraki adıma göre çizilir (şartname IA-5). */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
            {secenekler.length === 0 ? null : (
              <GecisAlani
                secenekler={secenekler}
                etiketler={Object.fromEntries(secenekler.map((o) => [o.hedef, kodMetni(metin, EYLEM_ANAHTARI, o.hedef)]))}                kayitId={i.id}
                beklenen={i.guncelleme}
                eylem={eylem}
                metin={yazmaMetni(metin)}
                basariMetni={metin['sy.oldu-islem']}
                mobil={mobil}
              />
            )}
            {/* Para iadesi (received -> refunded) panelden KAPALIDIR: tutar alanı ve düğme "Henüz açık değil". Taşıyıcı ve takip numarası geçiş işlevinde YOKTUR, bu yüzden çizilmez. */}
            {sonraki.includes('refunded') ? (
              <div title={HAD}>
                <TextField etiket={metin['sy.f-iade-tutar']} disabled />
              </div>
            ) : null}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
              <a href={tabanAdresi(taban, dil, 'site-siparisleri')}>{metin['sy.sip-git']}</a>
            </div>
            {sonraki.length === 0 && Object.hasOwn(DURUM_ANAHTARI, i.durum) ? <p style={bolumSatir}>{metin['sy.son-durum']}</p> : null}
          </div>
        </div>
      </details>
    </Card>
  )
}
