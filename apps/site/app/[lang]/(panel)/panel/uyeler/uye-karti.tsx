import { Button } from '@/components/ds/button/Button'
import { SelectField } from '@/components/ds/form/SelectField'
import { TextField } from '@/components/ds/form/TextField'
import { Badge } from '@/components/ds/surface/Badge'
import { Card } from '@/components/ds/surface/Card'
import { bilinenRolMu, ROL_ANAHTARI, ROL_KODLARI, rozetSinifi } from '@/lib/panel/uyeler/gorunum'
import type { UyeKaydi } from '@/lib/panel/uyeler/okuma'
import { doldur } from '../site-siparisleri/metin-dilden'
import { ListeKartBasligi } from '@/components/panel/liste'
import { panelTarih } from '@/lib/panel/tarih'
import type { RolSonucu } from '@/lib/panel/uyeler/rol-yazma'
import { rolFormuMetni, type UyeMetni } from './metin-dilden'
import { RolFormu } from './rol-formu'

/** Rol adı; tanınmayan kod ham gösterilir (yeni rol eklenirse ekran çökmez, kod görünür). */
export function rolAdi(metin: UyeMetni, rol: string): string {
  return bilinenRolMu(rol) ? metin[ROL_ANAHTARI[rol]] : rol
}

/**
 * Tek üye kartı (şartname UY-3, UY-4; prototip PanelSite.dc.html 137-142): `<details>` ile aç/kapa. Başlık ad (boşsa "—": kimlik görünen metinde gösterilmez; yalnız sınama işareti olarak `data-uye` özniteliğinde durur), rol rozeti
 * (müşteri nesnel, bilinen personel rolü hüküm), yanında durum rozeti, "Kayıt <tarih>". OPS kararı: verisi olmayan bölüm ÇİZİLMEZ: e-posta ve işlem
 * geçmişi bu tabloda yoktur. Durum rozeti (STS-125, prototip :137) satır olarak çizilir ama Etkin/Askıda verisi yoktur: nötr "—" rozeti (`data-durum-yok`), değer uydurulmaz. `yazabilir` (oturum rolü `super_admin`) YOKSA rol seçici, Neden, "Rolü kaydet" ve "Askıya al" çizilir ama hepsi devre dışıdır
 * ("Henüz açık değil"); VARSA rol formu (`RolFormu`) canlıdır, Neden alanı ve "Askıya al" devre dışı kalır (ipucu yalnız devre dışı öğelerde) ve sunucu eylemi (`kaydetRol`) şartı ayrıca denetler. "Askıya al" her iki durumda devre dışıdır (yazma yolu yok).
 */
export type RolEylemi = (uyeId: string, yeniRol: string) => Promise<RolSonucu>

export function UyeKarti({ u, metin, yazabilir = false, eylem }: { u: UyeKaydi; metin: UyeMetni; yazabilir?: boolean; eylem?: RolEylemi }) {
  const HAD = metin['pu.henuz-acik-degil']
  // Eylem verilmezse (ölçüm yolu) yazma yüzeyi rol ne olursa olsun çizilir ama devre dışıdır; hiçbir çağrı yapılmaz.
  const rolYazilir = yazabilir && eylem !== undefined
  const rolSecenekleri = [...(bilinenRolMu(u.rol) ? [] : [u.rol]), ...ROL_KODLARI].map((kod) => ({ deger: kod, ad: rolAdi(metin, kod) }))
  const izgara = { display: 'grid', gridTemplateColumns: 'var(--izgara-form)', gap: 'var(--form-aralik) var(--bosluk-16)', alignItems: 'end' } as const
  // "Askıya al" her iki durumda devre dışıdır (yazma yolu yok).
  const askiyaAl = (
    <Button tur="cerceveli" disabled aria-disabled="true" title={HAD}>
      {metin['sy.askiya-al']}
    </Button>
  )
  return (
    <Card data-uye={u.id}>
      <details>
        <summary style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', cursor: 'pointer' }}>
          <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
            <ListeKartBasligi>{u.ad ?? '—'}</ListeKartBasligi>
            {/* Prototip :137: rol ve durum rozetleri yan yana. `user_profiles`'ta durum (Etkin/Askıda) kolonu YOK: Etkin ya da Askıda yazılmaz, nötr "—" rozeti çizilir. */}
            <span style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
              <Badge sinif={rozetSinifi(u.rol)}>{rolAdi(metin, u.rol)}</Badge>
              <Badge sinif="nesnel" data-durum-yok="">
                —
              </Badge>
            </span>
          </span>
          <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{doldur(metin['sy.kayit-v'], { t: panelTarih(u.kayit) })}</span>
        </summary>
        {/* Yazma yüzeyi: hepsi devre dışı (yalnız okuma). Seçici bir `fieldset disabled` içindedir (SelectField kendi `disabled` almaz). */}
        <div title={rolYazilir ? undefined : HAD} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', paddingTop: 'var(--bosluk-12)', marginTop: 'var(--bosluk-12)' }}>
          {/* Yerleşim prototip PanelSite.dc.html:140-142 gibidir: Rol seçici ile Neden aynı ızgarada yan yana; Rolü kaydet ve Askıya al tek düğme satırında. */}
          {rolYazilir ? (
            /* Firma sahibi: gerçek rol formu. `key` = mevcut rol: kayıt sonrası liste tazelenince seçim yeni değerle yeniden kurulur. Neden alanı devre dışı çizilir (prototip uyumu, OPS kararı): işlev neden almaz, denetim izini tetik yazar. */
            <RolFormu
              key={u.rol}
              uyeId={u.id}
              mevcutRol={u.rol}
              secenekler={rolSecenekleri}
              metin={rolFormuMetni(metin)}
              eylem={eylem}
              yanAlan={
                <div title={HAD}>
                  <TextField etiket={metin['es.f-neden']} disabled />
                </div>
              }
              yanDugme={askiyaAl}
            />
          ) : (
            <>
              <div data-uye-izgara="" style={izgara}>
                <fieldset disabled data-rol-secici style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
                  <SelectField baslik={metin['ca.rol']} secenekler={rolSecenekleri} secili={u.rol} />
                </fieldset>
                <TextField etiket={metin['es.f-neden']} disabled />
              </div>
              <div data-uye-dugmeler="" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
                {yazabilir ? null : (
                  <Button tur="ana" disabled aria-disabled="true" title={HAD}>
                    {metin['sy.rol-kaydet']}
                  </Button>
                )}
                {askiyaAl}
              </div>
            </>
          )}
        </div>
      </details>
    </Card>
  )
}
