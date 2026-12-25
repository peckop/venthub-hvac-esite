'use client'

import { type CSSProperties, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { Badge } from '@/components/ds/surface/Badge'
import { Card } from '@/components/ds/surface/Card'
import type { TurGorunumu } from '@/lib/panel/teknik-alanlar/tipler'

import type { TeknikMetni } from './metin'

/**
 * Panel › Teknik alanlar etkileşimli ucu (URN-378; şartname TK-2, TK-4, TK-5): tür seçici ve katlanır grup tabloları. SALT OKUNUR.
 * Yalnız seçili tür ve katlama durumu istemcide tutulur (tür değişince aynı grup aynı durumda kalır, TK-4). Yazma gerektiren öğeler (satır menüsü,
 * toplu eylemler, talep paneli) çizilir ama devre dışıdır ve başlığında "Henüz açık değil" yazar (TK-10). Sayı iddiası yoktur: tür → alan eşlemesi
 * 23 Aralık 2026 anlık görüntüsüdür; "Süzgeçte" sütunu ve seçenek/örnek satırı canlıda veri olmadığı için çizilmez.
 */

const SUTUN: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }
const GORUNMEZ: CSSProperties = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' }

const ad = (tr: string, en: string | null, dil: 'tr' | 'en'): string => (dil === 'en' && en !== null && en !== '' ? en : tr)

export function TeknikListe({ turler, dil, metin }: { turler: readonly TurGorunumu[]; dil: 'tr' | 'en'; metin: TeknikMetni }) {
  const HAD = metin['pu.henuz-acik-degil'] ?? ''
  const [seciliKod, setSeciliKod] = useState<string>(turler[0]?.kod ?? '')
  const [kapali, setKapali] = useState<ReadonlySet<string>>(new Set())
  const tur = turler.find((t) => t.kod === seciliKod) ?? turler[0]
  if (tur === undefined) return null
  const turAdi = ad(tur.adTr, tur.adEn, dil)

  function katla(kod: string) {
    setKapali((onceki) => {
      const yeni = new Set(onceki)
      if (yeni.has(kod)) yeni.delete(kod)
      else yeni.add(kod)
      return yeni
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-12)' }}>
        <SelectField
          baslik={metin['pu.tur']}
          secenekler={turler.map((t) => ({ deger: t.kod, ad: ad(t.adTr, t.adEn, dil) }))}
          secili={tur.kod}
          onSec={setSeciliKod}
          style={{ maxWidth: 360 }}
        />
        <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
          {metin['pt.talep-liste']}
        </Button>
        <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
          {metin['pt.kodlari-kopyala']}
        </Button>
      </div>
      {tur.gruplar.map((g) => {
        const acik = !kapali.has(g.kod)
        const govdeKimligi = `teknik-grup-${tur.kod}-${g.kod}`
        return (
          <section key={g.kod} style={SUTUN} data-grup={g.kod}>
            <h2 style={{ margin: 0 }}>
              <button type="button" aria-expanded={acik} aria-controls={govdeKimligi} onClick={() => katla(g.kod)} style={{ background: 'none', border: 0, padding: 0, margin: 0, font: 'inherit', color: 'inherit', textAlign: 'start', cursor: 'pointer' }}>
                {ad(g.etiketTr, g.etiketEn, dil)}
              </button>
            </h2>
            <table id={govdeKimligi} hidden={!acik} aria-label={ad(g.etiketTr, g.etiketEn, dil)} style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'start' }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ textAlign: 'start' }}>{metin['pt.alan']}</th>
                    <th scope="col" style={{ textAlign: 'start' }}>{metin['pt.birim']}</th>
                    <th scope="col" style={{ textAlign: 'start' }}>{metin['pt.kullanim']}</th>
                    <th scope="col" style={{ textAlign: 'start' }}>
                      <span style={GORUNMEZ}>{metin['pt.guncelle-iste']}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {g.alanlar.map((a) => (
                    <tr key={a.anahtar} data-alan={a.anahtar}>
                      <th scope="row" style={{ textAlign: 'start' }}>{ad(a.etiketTr, a.etiketEn, dil)}</th>
                      <td>{a.birim ?? '–'}</td>
                      <td>{a.listede ? <Badge sinif="nesnel">{metin['pk.listede']}</Badge> : null}</td>
                      <td>
                        <Button tur="sade" disabled aria-disabled="true" title={HAD}>
                          {metin['pt.guncelle-iste']}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          </section>
        )
      })}
      <Card>
        <section style={SUTUN} aria-label={metin['pt.talep']}>
          <h2 style={{ margin: 0 }}>{metin['pt.talep']}</h2>
          <p style={{ margin: 0 }}>{(metin['pt.talep-alt'] ?? '').split('{t}').join(turAdi)}</p>
          <TextField etiket={metin['pt.alan-ad']} deger="" zorunlu disabled />
          <TextField etiket={metin['pt.birim']} deger="" disabled />
          <TextField etiket={metin['pt.not']} deger="" cokSatir aciklama={metin['pt.not-ac']} disabled />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
            <Button tur="ana" disabled aria-disabled="true" title={HAD}>
              {metin['pt.gonder']}
            </Button>
            <Button tur="sade" disabled aria-disabled="true" title={HAD}>
              {metin['isv.vazgec']}
            </Button>
          </div>
        </section>
      </Card>
    </div>
  )
}
