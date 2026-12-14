'use client'

import React from 'react'
import { FileField } from '../form/FileField'
import { Button } from '../button/Button'
import { sozluk, type Metin } from './metin'

/* RecordFiles · Dosyalar — kayıt kartı kalıbının dosya sekmesi (RH "Medyalar" · Recep 11-05). Cari, ürün, proje, teklif aynı parça.
 * Kayıt biçimi tek: { id, ad, boy (bayt), t (ISO) }. Değişiklik onDegis ile bütün liste olarak döner; kayıt çubuğu sayfanın.
 * Tarih, sunucu ve istemcide aynı çıksın diye sabit saat diliminde yazılır. */
export interface RecordFile {
  id: string
  ad: string
  /** bayt */
  boy?: number
  /** ISO tarih */
  t?: string
  /** Dosya türü (C-4; ekranda henüz seçilmez). Yoksa diger. */
  tur?: 'bim' | 'foy' | 'cizim' | 'sertifika' | 'imzali' | 'diger'
}
export interface RecordFilesProps {
  dosyalar?: RecordFile[]
  onDegis?: (dosyalar: RecordFile[]) => void
  /** Yalnız okuma (yetki yok ya da kilitli belge). */
  salt?: boolean
  metin?: Metin
  dil?: 'TR' | 'EN'
  /** Tarihin yazıldığı saat dilimi. */
  saatDilimi?: string
  style?: React.CSSProperties
}

const yeniKimlik = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

function boyYazi(boy: number | undefined): string {
  if (boy == null) return ''
  return (boy === 0 ? 0 : Math.max(1, Math.round(boy / 1024))) + ' KB'
}

function tarihYazi(t: string | undefined, yerel: string, saatDilimi: string): string {
  const ms = t ? Date.parse(t) : NaN
  return Number.isNaN(ms) ? '' : new Intl.DateTimeFormat(yerel, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: saatDilimi }).format(ms)
}

export function RecordFiles({ dosyalar = [], onDegis, salt = false, metin, dil = 'TR', saatDilimi = 'Europe/Istanbul', style }: RecordFilesProps) {
  const M = sozluk(metin)
  const ekle = (L: File[]) => onDegis?.(dosyalar.concat(L.map((d) => ({ id: yeniKimlik(), ad: d.name, boy: d.size, t: new Date().toISOString() }))))
  const yerel = dil === 'EN' ? 'en-GB' : 'tr-TR'
  return (
    <div data-kayit-dosyalar="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      {salt ? null : <FileField dugme={M('kk.dosya-sec', null, '+')} aciklama={M('kk.dosya-ac')} cok onSec={ekle} />}
      {dosyalar.length ? <div role="list" style={{ display: 'flex', flexDirection: 'column' }}>{dosyalar.map((d, i) => (
        <div key={d.id || i} role="listitem" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-8) 0', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
          <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><b style={{ fontSize: 'var(--size-body-small)', overflowWrap: 'anywhere' }}>{d.ad}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{[boyYazi(d.boy), tarihYazi(d.t, yerel, saatDilimi)].filter(Boolean).join(' · ')}</span></span>
          {salt ? null : <Button tur="baglanti" aria-label={M('kk.kaldir', null, '×') + ': ' + d.ad} onClick={() => onDegis?.(dosyalar.filter((_, j) => j !== i))}>{M('kk.kaldir', null, '×')}</Button>}
        </div>))}</div>
        : <p style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{M('kk.dosya-bos')}</p>}
    </div>
  )
}
