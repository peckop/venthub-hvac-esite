import { useState } from 'react'
import { Button } from '@/components/ds/button'
import type { Dil } from '@/lib/dil'
import { IADE_ADIM_SAYISI, type IadeAdimi } from '@/lib/hesap/iade-ortak'
import { adimAnahtari } from './iade-servis-liste'
import type { IadeSatiri } from './iade-servis-ortak'
import type { HesapAnahtari } from './metin'
import { siparisTarihi } from './siparis-ortak'

/**
 * Seçili talep paneli (TSR-255 IS-9, IS-10): (a) ürün kartı, (c) "Aşama Çizelgesi" (3 adım), (d) "Talep Bilgileri" (Sipariş, Ürün, Miktar, Neden) ve
 * (e) "Yazışma". Yazışma ÇİZİLİR ama gönderilmez (IS-10 A): müşterinin ilk notu ("Siz") görünür, "Yanıt yaz..." alanı ve "Gönder" vardır (yanıt boşken
 * Gönder pasif); Gönder ağ çağrısı yapmaz, mesaj eklemez, yalnız "Gönderim henüz açık değil" der. (b) onarım bedeli onayı ve (f) fotoğraflar kaynak
 * olmadığı için çizilmez (IS-11, IS-12).
 */

type M = (anahtar: HesapAnahtari) => string

const BASLIK_STILI = { fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--primary-navy))', textTransform: 'uppercase', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', paddingBottom: 'var(--bosluk-2)' } as const
const SATIR_STILI = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', fontSize: 'var(--size-caption)', padding: 'var(--bosluk-2) 0' } as const

function Cizelge({ m, adim }: { m: M; adim: IadeAdimi | null }) {
  return (
    <ol style={{ margin: 0, padding: 0, listStyle: 'none' }}>
      {Array.from({ length: IADE_ADIM_SAYISI }, (_, i) => {
        const sira = (i + 1) as IadeAdimi
        const gecmis = adim !== null && sira < adim
        const simdi = adim !== null && sira === adim
        const bitti = gecmis || (simdi && adim === IADE_ADIM_SAYISI)
        return (
          <li key={sira} data-adim-durum={gecmis ? 'tamam' : simdi ? 'simdi' : 'bekliyor'} style={SATIR_STILI}>
            <span style={{ fontWeight: bitti || simdi ? 700 : 400, color: bitti ? 'hsl(var(--accent-air-green))' : simdi ? 'hsl(var(--primary-navy))' : undefined }}>{`${sira}. ${m(adimAnahtari(sira))}`}</span>
            <span>{gecmis ? m('isv.a-tamam') : simdi ? m('isv.a-simdi') : '—'}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function IadeDetay({ m, dil, satir }: { m: M; dil: Dil; satir: IadeSatiri }) {
  const [yanit, setYanit] = useState('')
  const [kapali, setKapali] = useState(false)
  const durum = satir.durumAnahtari === null ? '' : m(satir.durumAnahtari as HesapAnahtari)
  const nedenMetni = satir.nedenAnahtari === null ? satir.nedenMetni : m(satir.nedenAnahtari)
  const bilgi: [HesapAnahtari, string][] = [
    ['isv.b-siparis', satir.siparisNo ?? ''],
    ['isv.b-urun', satir.urun ?? ''],
    ['isv.b-miktar', satir.miktar === null ? '' : String(satir.miktar)],
    ['isv.b-neden', nedenMetni],
  ]
  return (
    <aside aria-label={m('isv.detay-aria')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-12)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'var(--bosluk-40) minmax(0, 1fr)', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-8)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
        <span aria-hidden="true" style={{ width: 'var(--bosluk-40)', height: 'var(--bosluk-40)', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-card))' }} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 'var(--size-body-small)', fontWeight: 700, color: 'hsl(var(--text-strong))', overflowWrap: 'anywhere' }}>{`${satir.urun ?? m('isv.talep')} · ${satir.no}`}</div>
          <div style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-muted))' }}>{[m('isv.t-iade'), siparisTarihi(satir.tarih, dil), durum].filter((p) => p !== '').join(' · ')}</div>
        </div>
      </div>
      <section aria-label={m('isv.cizelge')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <div style={BASLIK_STILI}>{m('isv.cizelge')}</div>
        <Cizelge m={m} adim={satir.adim} />
      </section>
      <section aria-label={m('isv.bilgi')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <div style={BASLIK_STILI}>{m('isv.bilgi')}</div>
        <dl style={{ margin: 0 }}>
          {bilgi
            .filter(([, deger]) => deger !== '')
            .map(([anahtar, deger]) => (
              <div key={anahtar} style={SATIR_STILI}>
                <dt>{m(anahtar)}</dt>
                <dd style={{ margin: 0, textAlign: 'right', overflowWrap: 'anywhere' }}>{deger}</dd>
              </div>
            ))}
        </dl>
      </section>
      <section aria-label={m('isv.yazisma')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        <div style={BASLIK_STILI}>{m('isv.yazisma')}</div>
        {satir.not === null ? null : (
          <div style={{ padding: 'var(--bosluk-8)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontSize: 'var(--size-caption)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)', fontWeight: 700, color: 'hsl(var(--text-strong))' }}>
              <span>{m('isv.siz')}</span>
              <span>{siparisTarihi(satir.tarih, dil)}</span>
            </div>
            <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{satir.not}</div>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 'var(--bosluk-8)', alignItems: 'center' }}>
          <input
            type="text"
            value={yanit}
            aria-label={m('isv.yanit-yaz')}
            placeholder={m('isv.yanit-yaz')}
            onChange={(e) => {
              setYanit(e.target.value)
              setKapali(false)
            }}
            style={{ minHeight: 'var(--hedef-min)', boxSizing: 'border-box', padding: '0 var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', font: 'inherit', minWidth: 0 }}
          />
          <Button tur="cerceveli" type="button" disabled={yanit.trim() === ''} onClick={() => setKapali(true)}>
            {m('isv.gonder')}
          </Button>
        </div>
        {kapali ? (
          <p role="status" style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>
            {m('geriarama.kapali')}
          </p>
        ) : null}
      </section>
    </aside>
  )
}
