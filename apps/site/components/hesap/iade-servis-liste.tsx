import { Button } from '@/components/ds/button'
import type { Dil } from '@/lib/dil'
import { IADE_ADIM_SAYISI, IADE_GRUPLARI, type IadeAdimi, type IadeGrubu } from '@/lib/hesap/iade-ortak'
import type { IadeSatiri } from './iade-servis-ortak'
import type { HesapAnahtari } from './metin'
import { siparisTarihi } from './siparis-ortak'

/**
 * "Kayıt Listesi (Gruplu)" tablosu (TSR-255 IS-6..IS-8): 7 sütun (Gör., Talep No, Ürün, Tür, Açılış, Aşama, Durum), satırlar duruma göre üç gruba bölünür
 * ("Açık talepler (N)", "Çözüldü (N)", "Kapandı (N)"; boş grup yazılmaz). Satır tıklanır; klavye ve ekran okuyucu için Talep No bir düğmedir (seçili satırda
 * `aria-pressed`). 375 px'te Gör., Açılış ve Durum sütunları gizlenir (ürün ve aşama önceliklidir; `hesap.css` `data-isv-dar`), tablo yatay taşmaz.
 */

type M = (anahtar: HesapAnahtari) => string

const ADIM_ANAHTARLARI: Record<IadeAdimi, HesapAnahtari> = { 1: 'isv.a-alindi', 2: 'isv.a-inceleniyor', 3: 'isv.a-sonuclandi' }
const GRUP_ANAHTARLARI: Record<IadeGrubu, HesapAnahtari> = { acik: 'isv.g-acik', cozuldu: 'isv.g-cozuldu', kapandi: 'isv.g-kapandi' }

export function adimAnahtari(adim: IadeAdimi): HesapAnahtari {
  return ADIM_ANAHTARLARI[adim]
}

/** Aşama çubuğu: ince, bugüne kadarki adımlar dolu; son adım tamamdır (yeşil), ara adım "şimdi"dir (lacivert). */
export function AsamaCubugu({ adim }: { adim: IadeAdimi | null }) {
  return (
    <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: `repeat(${IADE_ADIM_SAYISI}, minmax(0, 1fr))`, gap: 'var(--bosluk-2)', height: 'var(--bosluk-4)' }}>
      {Array.from({ length: IADE_ADIM_SAYISI }, (_, i) => {
        const sira = i + 1
        const dolu = adim !== null && sira <= adim
        const tamam = adim !== null && (sira < adim || adim === IADE_ADIM_SAYISI)
        return (
          <span
            key={sira}
            data-adim={dolu ? (tamam ? 'tamam' : 'simdi') : 'bos'}
            style={{ borderRadius: 'var(--radius-kucuk)', background: !dolu ? 'hsl(var(--surface-inset))' : tamam ? 'hsl(var(--accent-air-green))' : 'hsl(var(--primary-navy))' }}
          />
        )
      })}
    </div>
  )
}

const HUCRE = { padding: 'var(--bosluk-4)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontSize: 'var(--size-body-small)', textAlign: 'left', verticalAlign: 'middle' } as const
const BASLIK = { padding: 'var(--bosluk-4)', background: 'hsl(var(--surface-subtle))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--text-strong))', textAlign: 'left', whiteSpace: 'nowrap' } as const

export function IadeListesi({
  m,
  dil,
  satirlar,
  seciliId,
  onSec,
}: {
  m: M
  dil: Dil
  satirlar: readonly IadeSatiri[]
  seciliId: string | null
  onSec: (id: string) => void
}) {
  return (
    <div style={{ overflowX: 'auto', minWidth: 0 }}>
      <table aria-label={m('isv.liste-aria')} style={{ width: '100%', borderCollapse: 'collapse', minWidth: 0 }}>
        <thead>
          <tr>
            <th scope="col" data-isv-dar="" style={BASLIK}>
              {m('isv.c-gor')}
            </th>
            <th scope="col" style={BASLIK}>
              {m('isv.c-no')}
            </th>
            <th scope="col" style={BASLIK}>
              {m('isv.c-urun')}
            </th>
            <th scope="col" style={BASLIK}>
              {m('isv.c-tur')}
            </th>
            <th scope="col" data-isv-dar="" style={BASLIK}>
              {m('isv.c-acilis')}
            </th>
            <th scope="col" style={BASLIK}>
              {m('isv.c-asama')}
            </th>
            <th scope="col" data-isv-dar="" style={BASLIK}>
              {m('isv.c-durum')}
            </th>
          </tr>
        </thead>
        {IADE_GRUPLARI.map((grup) => {
          const kayitlar = satirlar.filter((s) => s.grup === grup)
          if (kayitlar.length === 0) return null
          return (
            <tbody key={grup} data-grup={grup}>
              <tr>
                <th scope="rowgroup" colSpan={7} style={{ ...BASLIK, color: 'hsl(var(--primary-navy))', background: 'hsl(var(--surface-inset))' }}>
                  {`${m(GRUP_ANAHTARLARI[grup])} (${kayitlar.length})`}
                </th>
              </tr>
              {kayitlar.map((s) => {
                const secili = s.id === seciliId
                return (
                  <tr key={s.id} data-secili={secili ? 'true' : undefined} onClick={() => onSec(s.id)} style={{ cursor: 'pointer', background: secili ? 'hsl(var(--primary-navy) / 0.1)' : undefined }}>
                    <td data-isv-dar="" style={HUCRE}>
                      <span aria-hidden="true" style={{ display: 'inline-block', width: 'var(--bosluk-20)', height: 'var(--bosluk-20)', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-subtle))', verticalAlign: 'middle' }} />
                    </td>
                    <td style={HUCRE}>
                      <Button tur="ikon" type="button" aria-pressed={secili} onClick={() => onSec(s.id)} style={{ minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'transparent', font: 'inherit', fontWeight: 700, color: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
                        {s.no}
                      </Button>
                    </td>
                    <td style={{ ...HUCRE, overflowWrap: 'anywhere' }}>
                      <strong>{s.urun ?? '–'}</strong>
                    </td>
                    <td style={HUCRE}>
                      <span style={{ padding: 'var(--bosluk-2) var(--bosluk-4)', borderRadius: 'var(--radius-kucuk)', fontSize: 'var(--size-caption)', fontWeight: 700, background: 'hsl(var(--durum-sari) / 0.2)', color: 'hsl(var(--text-strong))' }}>{m('isv.t-iade')}</span>
                    </td>
                    <td data-isv-dar="" style={{ ...HUCRE, whiteSpace: 'nowrap' }}>
                      {siparisTarihi(s.tarih, dil)}
                    </td>
                    <td style={HUCRE}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
                        <AsamaCubugu adim={s.adim} />
                        <span style={{ fontSize: 'var(--size-caption)', fontWeight: 700 }}>{s.adim === null ? '–' : `${s.adim}/${IADE_ADIM_SAYISI} ${m(adimAnahtari(s.adim))}`}</span>
                      </div>
                    </td>
                    <td data-isv-dar="" style={HUCRE}>
                      {s.durumAnahtari === null ? '–' : m(s.durumAnahtari as HesapAnahtari)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}
