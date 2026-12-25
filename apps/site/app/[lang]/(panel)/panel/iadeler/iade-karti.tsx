import { Button } from '@/components/ds/button/Button'
import { TextField } from '@/components/ds/form/TextField'
import { Badge } from '@/components/ds/surface/Badge'
import { Card } from '@/components/ds/surface/Card'
import type { Dil } from '@/lib/dil'
import { panelAdresi } from '@/lib/panel/adres'
import { rozetSinifi, sonrakiDurumlar } from '@/lib/panel/iadeler/gorunum'
import type { IadeKaydi } from '@/lib/panel/iadeler/okuma'
import { paraYaz, tarihYaz } from '../site-siparisleri/siparis-karti'
import { doldur } from '../site-siparisleri/metin-dilden'
import { DURUM_ANAHTARI, EYLEM_ANAHTARI, type IadeMetni, kodMetni } from './metin-dilden'

const bolumBaslik = { margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 700 } as const
const PARA_BIRIMI = 'TRY'
const bolumSatir = { margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))', textWrap: 'pretty' } as const

/**
 * Tek iade kartı (şartname IA-3..IA-5; prototip PanelSite.dc.html 87-89): `<details>` ile aç/kapa. Tabloda iade numarası, kalem, taşıyıcı, takip
 * no ve geçmiş yoktur: bu bölümler ÇİZİLMEZ; ekranda yalnız canlı verisi olan alanlar durur. İade tutarı (yoksa satır çizilmez) ve iç not
 * (boşsa "Not yok.") yönetici okuma işlevinden gelir; iç not müşteriye gitmez.
 * Durum değiştiren her düğme ve alan çizilir ama devre dışıdır ("Henüz açık değil"); "Siparişe git" gerçek bağlantıdır.
 */
export function IadeKarti({ i, dil, metin }: { i: IadeKaydi; dil: Dil; metin: IadeMetni }) {
  const HAD = metin['pu.henuz-acik-degil']
  const sonraki = sonrakiDurumlar(i.durum)
  const baslik = i.siparisNo === null ? metin['sy.iade-sip-okunamadi'] : doldur(metin['sy.iade-sip'], { s: i.siparisNo })
  const bilgi = [i.siparisOkunamadi || i.siparisNo === null ? null : (i.eposta ?? metin['sy.misafir']), tarihYaz(dil, i.talepTarihi, false)].filter((x): x is string => x !== null && x !== '')
  const tarihler = [
    { ad: metin['sy.d-requested'], t: i.talepTarihi },
    { ad: metin['mt.d-onaylandi'], t: i.onayTarihi },
    { ad: metin['sy.t-isleme'], t: i.islemTarihi },
    { ad: metin['bl.d-tamamlandi'], t: i.tamamTarihi },
  ].filter((x): x is { ad: string; t: string } => x.t !== null)
  const kapali = (ad: string, tur: 'ana' | 'cerceveli', anahtar: string) => (
    <Button key={anahtar} tur={tur} disabled aria-disabled="true" title={HAD}>
      {ad}
    </Button>
  )

  return (
    <Card data-iade={i.id}>
      <details>
        <summary style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', cursor: 'pointer' }}>
          <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
            <strong>{baslik}</strong>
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
          <div title={HAD} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'var(--izgara-form)', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'end' }}>
              {sonraki.includes('rejected') || sonraki.includes('cancelled') ? <TextField etiket={metin['es.f-neden']} disabled /> : null}
              {sonraki.includes('in_transit') ? <TextField etiket={metin['sv.kargo']} disabled /> : null}
              {sonraki.includes('in_transit') ? <TextField etiket={metin['sy.f-takip']} disabled /> : null}
              {sonraki.includes('refunded') ? <TextField etiket={metin['sy.f-iade-tutar']} disabled /> : null}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
              {sonraki.map((hedef) => kapali(kodMetni(metin, EYLEM_ANAHTARI, hedef), hedef === 'rejected' || hedef === 'cancelled' ? 'cerceveli' : 'ana', `d-${hedef}`))}
              <a href={panelAdresi(dil, 'site-siparisleri')}>{metin['sy.sip-git']}</a>
            </div>
            {sonraki.length === 0 && Object.hasOwn(DURUM_ANAHTARI, i.durum) ? <p style={bolumSatir}>{metin['sy.son-durum']}</p> : null}
          </div>
        </div>
      </details>
    </Card>
  )
}
