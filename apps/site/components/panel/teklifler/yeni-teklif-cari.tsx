'use client'

import { type FormEvent, type ReactNode, useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { TextField } from '@/components/ds/form/TextField'
import { cariGirdisiniDogrula, type CariSonucu } from '@/lib/panel/teklifler/cari-olustur'
import type { CariOzeti } from '@/lib/panel/teklifler/musteri-okuma'

import type { Metinler } from './yeni-teklif-tipler'

/**
 * Yeni teklif belge ekranı › "+ yeni cari" formu (STS-169 ikinci tur; işlev `cari_yetkili_ile_olustur`, #4171). Ünvan zorunlu; vergi dairesi, vergi no, fatura e-postası ve
 * ilk yetkili (ad, telefon, e-posta) isteğe bağlıdır. Yazma YALNIZ `eylem` ile (sunucu eylemi → işlev); doğrudan INSERT yoktur. Hatada girdi KORUNUR; çift tıklama TEK çağrıdır.
 * Doğrulama sunucuyla aynı çekirdekten (`cariGirdisiniDogrula`) geçer: geçersiz girdi hiç gönderilmez. Metinler sözlükten gelir.
 */
export interface YeniCariFormuProps {
  readonly metin: Metinler
  readonly eylem: ((girdi: unknown) => Promise<CariSonucu>) | undefined
  readonly onOlustu: (cari: CariOzeti, yetkiliId: string | null) => void
  readonly onKapat: () => void
}

type Alanlar = { unvan: string; vergi_dairesi: string; vergi_no: string; fatura_eposta: string; ad: string; tel: string; eposta: string }
const BOS: Alanlar = { unvan: '', vergi_dairesi: '', vergi_no: '', fatura_eposta: '', ad: '', tel: '', eposta: '' }

export function YeniCariFormu({ metin, eylem, onOlustu, onKapat }: YeniCariFormuProps): ReactNode {
  const M = (a: string): string => metin[a] ?? ''
  const [a, setA] = useState<Alanlar>(BOS)
  const [bekliyor, setBekliyor] = useState(false)
  const [ileti, setIleti] = useState<string | null>(null)
  const [denendi, setDenendi] = useState(false)
  const kilit = useRef(false)

  const girdi = {
    unvan: a.unvan,
    vergi_dairesi: a.vergi_dairesi,
    vergi_no: a.vergi_no,
    fatura_eposta: a.fatura_eposta,
    yetkili: { ad: a.ad, tel: a.tel, eposta: a.eposta },
  }
  const gecerli = cariGirdisiniDogrula(girdi) !== null
  const yaz = (alan: keyof Alanlar) => (v: string) => {
    setA((o) => ({ ...o, [alan]: v }))
    setIleti(null)
  }

  const gonder = async (e: FormEvent) => {
    e.preventDefault()
    if (kilit.current || eylem === undefined) return
    setDenendi(true)
    if (!gecerli) {
      setIleti(M('yen.cari-dogrulama'))
      return
    }
    kilit.current = true
    setBekliyor(true)
    try {
      const s = await eylem(girdi)
      if (s.ok) {
        onOlustu({ id: s.cariId, kod: s.kod, unvan: a.unvan.trim(), para: 'TRY', uyari: null }, s.yetkiliId)
        return
      }
      setIleti(s.kod === 'yetkisiz' ? M('yen.cari-yetkisiz-yaz') : s.kod === 'dogrulama' ? M('yen.cari-dogrulama') : s.kod === 'ag' ? M('yen.cari-ag') : M('yen.cari-kayit-hata'))
    } catch {
      setIleti(M('yen.cari-ag'))
    } finally {
      kilit.current = false
      setBekliyor(false)
    }
  }

  const unvanHata = denendi && a.unvan.trim() === '' ? M('yen.zorunlu') : undefined
  return (
    <form noValidate data-yeni-cari-formu="" aria-label={M('yen.cari-baslik')} onSubmit={(e) => void gonder(e)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-12)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))' }}>
      <b>{M('yen.cari-baslik')}</b>
      <TextField etiket={M('yen.cari-unvan')} deger={a.unvan} onDeger={yaz('unvan')} zorunlu hata={unvanHata} />
      <TextField etiket={M('yen.cari-vd')} deger={a.vergi_dairesi} onDeger={yaz('vergi_dairesi')} />
      <TextField etiket={M('yen.cari-vno')} deger={a.vergi_no} onDeger={yaz('vergi_no')} sayisal />
      <TextField etiket={M('yen.cari-feposta')} deger={a.fatura_eposta} onDeger={yaz('fatura_eposta')} tip="email" />
      <b style={{ fontSize: 'var(--size-body-small)' }}>{M('yen.yetkili-baslik')}</b>
      <TextField etiket={M('yen.yetkili-ad')} deger={a.ad} onDeger={yaz('ad')} />
      <TextField etiket={M('yen.yetkili-tel')} deger={a.tel} onDeger={yaz('tel')} tip="tel" />
      <TextField etiket={M('yen.yetkili-eposta')} deger={a.eposta} onDeger={yaz('eposta')} tip="email" />
      {ileti === null ? null : (
        <span role="alert" data-yeni-cari-hata="" style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--status-danger))' }}>
          {ileti}
        </span>
      )}
      <div style={{ display: 'flex', gap: 'var(--bosluk-8)', justifyContent: 'flex-end' }}>
        <Button tur="cerceveli" onClick={onKapat} disabled={bekliyor}>
          {M('tk.vazgec')}
        </Button>
        <Button tur="ana" type="submit" disabled={bekliyor || eylem === undefined}>
          {bekliyor ? M('yen.kaydediliyor') : M('yen.cari-kaydet')}
        </Button>
      </div>
    </form>
  )
}
