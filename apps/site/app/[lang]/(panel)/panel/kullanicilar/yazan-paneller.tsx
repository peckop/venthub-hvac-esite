'use client'

import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { TextField } from '@/components/ds/form/TextField'
import { Panel } from '@/components/ds/surface/Panel'

/**
 * Rol formu ve onay eşiği panelleri (prototip T:23, T:24; mantik:60-69, 48-56): KAPALI İSKELET. İkisini açan eylemlerin hepsi (Rol ekle, Rolü düzenle, Onay eşiği)
 * yazma yolu olmadığından devre dışıdır; bu yüzden panel hiçbir yoldan açılmaz (`acik` verilmedikçe çizilmez). Açıldığında alanlar ve Kaydet devre dışı kalır ve
 * "Henüz açık değil" yazar: kaydetme çağrısı YOKTUR. Yazma yolu geldiğinde bu iskelet alan ve eylemle doldurulur.
 */
export interface YazanPanellerMetni {
  readonly henuzAcik: string
  readonly rolBaslik: string
  readonly rolAd: string
  readonly rolAdIpucu: string
  readonly rolIzinAc: string
  readonly rolOnay: string
  readonly rolMaliyet: string
  readonly rolGeriAl: string
  readonly rolOzel: string
  readonly rolKilit: string
  readonly kaydet: string
  readonly vazgec: string
  readonly esikBaslik: string
  readonly esikAc: string
  readonly esikIskonto: string
  readonly esikTutar: string
}

const bosFonksiyon = (): void => undefined

export function YazanPaneller({ metin, acik = null, onKapat = bosFonksiyon }: { metin: YazanPanellerMetni; acik?: 'rol' | 'esik' | null; onKapat?: () => void }) {
  const eylemler = { ana: { ad: metin.kaydet, disabled: true }, ikincil: { ad: metin.vazgec, onClick: onKapat } }
  return (
    <>
      <Panel acik={acik === 'rol'} onKapat={onKapat} baslik={metin.rolBaslik} eylemler={eylemler} hata={metin.henuzAcik}>
        <div data-rol-form="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          <TextField etiket={metin.rolAd} deger="" disabled yerTutucu={metin.rolAdIpucu} />
          <p style={{ margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{metin.rolIzinAc}</p>
          <b style={{ fontSize: 'var(--size-body-small)' }}>{metin.rolOzel}</b>
          <CheckboxField secili={false} disabled neden={metin.henuzAcik}>
            {metin.rolOnay}
          </CheckboxField>
          <CheckboxField secili={false} disabled neden={metin.henuzAcik}>
            {metin.rolMaliyet}
          </CheckboxField>
          <CheckboxField secili={false} disabled neden={metin.henuzAcik}>
            {metin.rolGeriAl}
          </CheckboxField>
          <p style={{ margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{metin.rolKilit}</p>
        </div>
      </Panel>
      <Panel acik={acik === 'esik'} onKapat={onKapat} baslik={metin.esikBaslik} eylemler={eylemler} hata={metin.henuzAcik}>
        <div data-esik-form="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          <p style={{ margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{metin.esikAc}</p>
          <TextField etiket={metin.esikIskonto} deger="" disabled />
          <TextField etiket={metin.esikTutar} deger="" disabled />
        </div>
      </Panel>
    </>
  )
}
