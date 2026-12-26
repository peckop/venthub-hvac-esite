'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

import { Button } from '@/components/ds/button/Button'
import { CheckboxField } from '@/components/ds/form/CheckboxField'
import { SelectField } from '@/components/ds/form/SelectField'
import { Badge } from '@/components/ds/surface/Badge'
import { Card } from '@/components/ds/surface/Card'
import { Panel } from '@/components/ds/surface/Panel'
import { ListeBosKart, ListeKartlari } from '@/components/panel/liste'
import { useDarEkran } from '@/components/panel/liste/dar-ekran'
import { dosyaIndir } from '@/components/panel/liste/indir'
import type { DisaAktarSonucu } from '@/lib/panel/kullanicilar/disa-aktar'
import type { KullaniciSonucu, TopluSonucu } from '@/lib/panel/kullanicilar/yazma'

import { KullaniciTablosu } from './kullanici-tablosu'
import { type HataMetinleri, RolDegistir, type RolDegistirMetni, kullaniciHataMetni } from './rol-degistir'

/**
 * Kullanıcı listesi (istemci kabuğu; STS-126): satır kartları, satır seçimi, TOPLU ROL ve CSV düğmesi. Veriyi çekmez ve kimliği çözmez: satırlar düz veridir
 * (id, ad, e-posta, rol kodu, hazır rol adı, hazır tarih, `degistirilebilir`); eylemler sunucu eylemidir ve YETKİYİ ORADA denetler (bu bileşen yalnız gösterimdir).
 * Seçilebilir satır = `degistirilebilir` (kendi satırı ve firma sahibi satırı seçilemez; ipucu yazılı). Toplu rol SIRALIDIR ve atomik DEĞİLDİR: sonuç "N başarılı,
 * M başarısız" özetidir, başarısızlar adıyla ve nedeniyle listelenir, başarılılar seçimden çıkar. Bu dosya `i18n` içe almaz: metin prop olarak gelir.
 */
export interface KullaniciSatiri {
  readonly id: string
  readonly ad: string | null
  readonly eposta: string | null
  readonly rol: string
  readonly rolAdi: string
  /** Hazır "Kayıt 23.12.2026" metni. */
  readonly kayit: string
  readonly ben: boolean
  readonly degistirilebilir: boolean
  /** Masaüstü tablosu: kayıt tarihi sıralama anahtarı (ms) ve hızlı bakış metinleri (rolden türer; veri yoksa "Henüz açık değil"). */
  readonly kayitZamani: number
  readonly bakis: { readonly onay: string; readonly maliyet: string; readonly kapsam: string }
}

export interface KullaniciListesiMetni {
  readonly ben: string
  readonly bosBaslik: string
  readonly bosAciklama: string
  /** Süzgece uyan kayıt yok (hazır metin; kayıt var ama süzgeç hepsini eledi). */
  readonly bosSuzgec: string
  /** "Süzgeci temizle" düğmesinin metni. */
  readonly suzgecTemizle: string
  readonly listeEtiketi: string
  readonly secTumu: string
  /** `{ad}` yer tutucusu. */
  readonly sec: string
  readonly secKapali: string
  /** `{n}`. */
  readonly topluN: string
  readonly topluRol: string
  readonly topluUygula: string
  readonly topluTemizle: string
  /** `{n}`, `{r}`. */
  readonly topluOnay: string
  /** `{n}`, `{m}`. */
  readonly topluOzet: string
  readonly topluHatali: string
  /** `{n}`: tek seferde değiştirilebilecek en çok kişi. */
  readonly topluSinir: string
  readonly onayla: string
  readonly vazgec: string
  readonly csv: string
  /** Excel (.xlsx) düğmesi. */
  readonly excel: string
  readonly csvNot: string
  /** `{n}`. */
  readonly csvIndi: string
  /** `{n}`. */
  readonly csvKesildi: string
  readonly csvHataIz: string
  readonly csvHata: string
  readonly rol: RolDegistirMetni
  readonly hata: HataMetinleri
  /** Masaüstü tablosu: sütun başlıkları, satır eylemi ve hızlı bakış etiketleri. */
  readonly kimSutunu: string
  readonly rolSutunu: string
  readonly kayitSutunu: string
  readonly rolDegistirAd: string
  readonly bakis: { readonly eposta: string; readonly onay: string; readonly maliyet: string; readonly kapsam: string }
}

export interface KullaniciListesiProps {
  satirlar: readonly KullaniciSatiri[]
  /** Atanabilir roller (kod + hazır ad). */
  secenekler: readonly { deger: string; ad: string }[]
  metin: KullaniciListesiMetni
  /** Masaüstü tablosunun (ortak liste kalıbı) sözcükleri; sunucuda `tabloMetniDilden`. */
  tabloMetni: Readonly<Record<string, string>>
  /** Dil kodu: CSV başlıkları ve tarih sunucuda bu dille kurulur. */
  dil: string
  /** E-postalar okunamadıysa dosya verilmez; düğme kapalı kalır. */
  csvAcik: boolean
  /** Satır yok AMA süzgeç yüzünden (kayıt var): ayrı "süzgece uyan yok" metni çizilir. Kayıt hiç yoksa `false` (genel boş hâl). */
  suzgecBos?: boolean
  /** Süzgeci temizleyen adres (Hepsi); yalnız `suzgecBos` iken düğme çizilir. */
  suzgecTemizleAdresi?: string
  /** Toplu rolün tek seferdeki üst sınırı (sunucu eylemi bunu aşan isteği reddeder; burada düğme kapanır ve neden yazılır). */
  topluSinir: number
  /** Üç eylem de sunucu eylemidir; VERİLMEZSE (ölçüm yolu) ilgili düğmeler çizilir ama devre dışıdır ve hiçbir yazma çağrısı yapılmaz. */
  rolEylemi?: (hedefId: string, yeniRol: string) => Promise<KullaniciSonucu>
  topluEylemi?: (hedefIdler: string[], yeniRol: string) => Promise<TopluSonucu>
  csvEylemi?: (dil: string) => Promise<DisaAktarSonucu>
  /** Excel (.xlsx) dosyası: CSV ile aynı kapı ve iz kuralı; içerik base64 metindir (STS-135). */
  excelEylemi?: (dil: string) => Promise<DisaAktarSonucu>
}

const EXCEL_TURU = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const doldur = (sablon: string, degerler: Readonly<Record<string, string | number>>): string => {
  let s = sablon
  for (const [k, v] of Object.entries(degerler)) s = s.split(`{${k}}`).join(String(v))
  return s
}

interface TopluGorunum {
  readonly basarili: number
  readonly basarisiz: number
  readonly hatalar: readonly { id: string; kod: string }[]
}

export function KullaniciListesi({ satirlar, secenekler, metin, tabloMetni, dil, csvAcik, suzgecBos = false, suzgecTemizleAdresi, topluSinir, rolEylemi, topluEylemi, csvEylemi, excelEylemi }: KullaniciListesiProps) {
  const router = useRouter()
  // Masaüstü (>= 768 px): ortak liste kalıbının tablosu (`kullanici-tablosu.tsx`); dar ekranda kart listesi, seçim ve toplu çubuk aşağıdaki gibi kalır.
  const tablo = !useDarEkran() && satirlar.length > 0
  const secilebilir = satirlar.filter((s) => s.degistirilebilir)
  const [secili, setSecili] = useState<ReadonlySet<string>>(new Set())
  const [topluRol, setTopluRol] = useState(secenekler[0]?.deger ?? '')
  const [onayAcik, setOnayAcik] = useState(false)
  const [bekliyor, setBekliyor] = useState(false)
  const [topluHata, setTopluHata] = useState<string | null>(null)
  const [ozet, setOzet] = useState<TopluGorunum | null>(null)
  const [csvBekliyor, setCsvBekliyor] = useState(false)
  const [csvIleti, setCsvIleti] = useState<{ tur: 'durum' | 'uyari'; metin: string } | null>(null)
  // Çift tıklama koruması: state güncellenmeden gelen ikinci çağrıyı eşzamanlı ref keser.
  const surer = useRef(false)
  const csvSurer = useRef(false)

  const secimVar = secili.size
  const sinirAsildi = secimVar > topluSinir
  const secilenId = (id: string): boolean => secili.has(id)
  const degistir = (id: string, acik: boolean) => {
    const yeni = new Set(secili)
    if (acik) yeni.add(id)
    else yeni.delete(id)
    setSecili(yeni)
    setOzet(null)
  }
  const hepsiSecili = secilebilir.length > 0 && secilebilir.every((s) => secili.has(s.id))
  const rolAdiBul = (kod: string): string => secenekler.find((s) => s.deger === kod)?.ad ?? kod
  const adBul = (id: string): string => {
    const s = satirlar.find((x) => x.id === id)
    // Listede olmayan satır (arada silinmiş ya da müşteri rolüne düşmüş): kimlik ekrana yazılmaz.
    return s === undefined ? '—' : (s.ad ?? s.eposta ?? '—')
  }

  const uygula = async () => {
    if (surer.current || topluEylemi === undefined) return
    surer.current = true
    setBekliyor(true)
    setTopluHata(null)
    try {
      const sonuc = await topluEylemi([...secili], topluRol)
      if (!sonuc.ok) {
        setTopluHata(kullaniciHataMetni(sonuc.hata.kod, metin.hata))
        return
      }
      setOnayAcik(false)
      setOzet({ basarili: sonuc.basarili, basarisiz: sonuc.basarisiz, hatalar: sonuc.hatalar })
      // Yalnız başarısız olanlar seçili kalır (yeniden denemek ya da incelemek için).
      setSecili(new Set(sonuc.hatalar.map((h) => h.id)))
      router.refresh()
    } catch {
      setTopluHata(metin.hata.ag)
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  // CSV ve Excel aynı yoldan geçer (tek uçuştaki istek: ikisi birden iz yazmaz).
  const dosyaIste = async (eylem: ((dil: string) => Promise<DisaAktarSonucu>) | undefined, tur: 'csv' | 'xlsx') => {
    if (csvSurer.current || eylem === undefined) return
    csvSurer.current = true
    setCsvBekliyor(true)
    setCsvIleti(null)
    try {
      const sonuc = await eylem(dil)
      if (!sonuc.ok) {
        setCsvIleti({ tur: 'uyari', metin: sonuc.hata.kod === 'iz-yazilamadi' ? metin.csvHataIz : sonuc.hata.kod === 'yetkisiz' ? metin.hata.yetkisiz : metin.csvHata })
        return
      }
      if (tur === 'csv') dosyaIndir(sonuc.dosyaAdi, sonuc.icerik, 'text/csv;charset=utf-8')
      else dosyaIndir(sonuc.dosyaAdi, Uint8Array.from(atob(sonuc.icerik), (c) => c.charCodeAt(0)), EXCEL_TURU)
      setCsvIleti({ tur: 'durum', metin: doldur(sonuc.kesildi ? `${metin.csvIndi} ${metin.csvKesildi}` : metin.csvIndi, { n: sonuc.satir }) })
    } catch {
      setCsvIleti({ tur: 'uyari', metin: metin.csvHata })
    } finally {
      csvSurer.current = false
      setCsvBekliyor(false)
    }
  }

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12)' }}>
          <Button tur="cerceveli" disabled={!csvAcik || csvBekliyor || csvEylemi === undefined} onClick={() => void dosyaIste(csvEylemi, 'csv')}>
            {metin.csv}
          </Button>
          <Button tur="cerceveli" disabled={!csvAcik || csvBekliyor || excelEylemi === undefined} onClick={() => void dosyaIste(excelEylemi, 'xlsx')}>
            {metin.excel}
          </Button>
          <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{metin.csvNot}</span>
        </div>
        {csvIleti === null ? null : (
          <p role={csvIleti.tur === 'uyari' ? 'alert' : 'status'} style={{ margin: 0 }}>
            {csvIleti.metin}
          </p>
        )}
      </div>

      {secilebilir.length > 0 && !tablo ? (
        <CheckboxField secili={hepsiSecili} onDegis={(a) => { setSecili(a ? new Set(secilebilir.map((s) => s.id)) : new Set()); setOzet(null) }}>
          {metin.secTumu}
        </CheckboxField>
      ) : null}

      {secimVar > 0 ? (
        <Card data-toplu>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
            <p style={{ margin: 0, fontWeight: 600 }}>{doldur(metin.topluN, { n: secimVar })}</p>
            <SelectField baslik={metin.topluRol} secenekler={secenekler.map((s) => ({ deger: s.deger, ad: s.ad }))} secili={topluRol} onSec={(d) => setTopluRol(d)} />
            {sinirAsildi ? (
              <p role="status" style={{ margin: 0 }}>
                {doldur(metin.topluSinir, { n: topluSinir })}
              </p>
            ) : null}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
              <Button tur="ana" disabled={bekliyor || topluRol === '' || sinirAsildi || topluEylemi === undefined} onClick={() => { setTopluHata(null); setOnayAcik(true) }}>
                {metin.topluUygula}
              </Button>
              <Button tur="sade" disabled={bekliyor} onClick={() => { setSecili(new Set()); setOzet(null) }}>
                {metin.topluTemizle}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {ozet === null ? null : (
        <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
          <p style={{ margin: 0, fontWeight: 600 }}>{doldur(metin.topluOzet, { n: ozet.basarili, m: ozet.basarisiz })}</p>
          {ozet.hatalar.length === 0 ? null : (
            <>
              <p style={{ margin: 0 }}>{metin.topluHatali}</p>
              <ul style={{ margin: 0, paddingLeft: 'var(--bosluk-16)' }}>
                {ozet.hatalar.map((h) => (
                  <li key={h.id} data-hata-kimlik={h.id}>
                    {adBul(h.id)}: {kullaniciHataMetni(h.kod, metin.hata)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <Panel
        acik={onayAcik}
        genislik={440}
        sorma
        onKapat={() => { if (!surer.current) setOnayAcik(false) }}
        baslik={metin.topluUygula}
        hata={onayAcik && topluHata !== null ? topluHata : undefined}
        eylemler={{ ana: { ad: metin.onayla, onClick: () => void uygula(), disabled: bekliyor }, ikincil: { ad: metin.vazgec, onClick: () => { if (!surer.current) setOnayAcik(false) } } }}
      >
        <p style={{ margin: 0 }}>{doldur(metin.topluOnay, { n: secimVar, r: rolAdiBul(topluRol) })}</p>
      </Panel>

      {satirlar.length === 0 ? (
        suzgecBos ? (
          <div data-suzgec-bos style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', alignItems: 'flex-start' }}>
            <ListeBosKart baslik={metin.bosSuzgec} />
            {suzgecTemizleAdresi === undefined ? null : (
              <Button tur="sade" onClick={() => router.push(suzgecTemizleAdresi)}>
                {metin.suzgecTemizle}
              </Button>
            )}
          </div>
        ) : (
          <ListeBosKart baslik={metin.bosBaslik} aciklama={metin.bosAciklama} />
        )
      ) : tablo ? (
        <KullaniciTablosu satirlar={satirlar} secenekler={secenekler} metin={metin} tabloMetni={tabloMetni} dil={dil === 'en' ? 'en' : 'tr'} topluSinir={topluSinir} rolEylemi={rolEylemi} topluEylemi={topluEylemi} />
      ) : (
        <ListeKartlari etiket={metin.listeEtiketi}>
          {satirlar.map((s) => (
            <li key={s.id}>
              <Card data-kullanici={s.id}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
                  <CheckboxField
                    secili={secilenId(s.id)}
                    onDegis={(a) => degistir(s.id, a)}
                    disabled={!s.degistirilebilir}
                    neden={s.degistirilebilir ? undefined : metin.secKapali}
                  >
                    {doldur(metin.sec, { ad: s.ad ?? s.eposta ?? '—' })}
                  </CheckboxField>
                  <details>
                    <summary style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', cursor: 'pointer' }}>
                      <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
                        <strong>
                          {s.ad ?? '—'}
                          {s.ben ? ` (${metin.ben})` : ''}
                        </strong>
                        <Badge sinif={s.rol === 'super_admin' ? 'hukum' : 'nesnel'}>{s.rolAdi}</Badge>
                      </span>
                      <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{s.eposta ?? '—'}</span>
                      <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{s.kayit}</span>
                    </summary>
                    {s.degistirilebilir ? (
                      <div style={{ borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', paddingTop: 'var(--bosluk-12)', marginTop: 'var(--bosluk-12)' }}>
                        <RolDegistir key={s.rol} uyeId={s.id} mevcutRol={s.rol} secenekler={secenekler} metin={metin.rol} eylem={rolEylemi} />
                      </div>
                    ) : (
                      <p style={{ margin: 0, marginTop: 'var(--bosluk-12)', fontSize: 'var(--size-body-small)' }}>{metin.secKapali}</p>
                    )}
                  </details>
                </div>
              </Card>
            </li>
          ))}
        </ListeKartlari>
      )}
    </>
  )
}
