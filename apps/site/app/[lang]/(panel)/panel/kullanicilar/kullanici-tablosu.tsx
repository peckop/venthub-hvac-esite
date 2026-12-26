'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

import { SelectField } from '@/components/ds/form/SelectField'
import { Badge } from '@/components/ds/surface/Badge'
import { Panel } from '@/components/ds/surface/Panel'
import { type ListeSutunu, IstemciListe } from '@/components/panel/liste'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { TopluSonuc } from '@/lib/panel/liste/secim'
import type { KullaniciSonucu, TopluSonucu } from '@/lib/panel/kullanicilar/yazma'

import { RolDegistir, kullaniciHataMetni } from './rol-degistir'
import type { KullaniciListesiMetni, KullaniciSatiri } from './toplu-rol'

/**
 * Kullanıcılar MASAÜSTÜ tablosu (STS-135): ortak liste kalıbının (`IstemciListe`) tablo, arama, sıralama, satıra tıkla hızlı bakış ve çoklu seçim özellikleriyle çizilir
 * (prototip `kullanicilar-mantik.js:18`: Kim · Rol · Kayıt). Dar ekranda bu bileşen çizilmez, kart listesi kalır (`toplu-rol.tsx`).
 *
 * YAZMA YOLU YENİ DEĞİLDİR: tek rol `RolDegistir` (mevcut form ve sunucu eylemi), toplu rol mevcut `topluEylemi` sunucu eylemidir; yetki kapısı, son sahip kuralı ve
 * kendi rolünü değiştirememe SUNUCU eyleminde ve veritabanındadır. Bu bileşen yalnız gösterim: seçili satırlardan değiştirilemeyenler (kendi satırı, firma sahibi) eyleme
 * HİÇ gönderilmez, "başarısız" sayılıp nedeniyle (kendi rol / sahip) listelenir.
 *
 * KVKK: arama metni adrese yazılmaz (`aramaAdreste = false`; kişi adı ve e-posta URL'e sızmaz). Dışa aktarma kalıbın tarayıcıda dosya üreten menüsüyle YAPILMAZ
 * (`kapat.disaAktar`): o menü `admin_audit_log` izini atlatırdı; CSV ve Excel `toplu-rol.tsx` düğmelerinden sunucu eylemiyle (önce iz, iz yoksa dosya yok) gelir.
 */

export interface KullaniciTablosuProps {
  satirlar: readonly KullaniciSatiri[]
  secenekler: readonly { deger: string; ad: string }[]
  metin: KullaniciListesiMetni
  /** Kalıp ve DS sözcükleri (sunucuda `tabloMetniDilden`). */
  tabloMetni: Readonly<Record<string, string>>
  dil: ListeDili
  topluSinir: number
  rolEylemi?: (hedefId: string, yeniRol: string) => Promise<KullaniciSonucu>
  topluEylemi?: (hedefIdler: string[], yeniRol: string) => Promise<TopluSonucu>
}

const doldur = (sablon: string, degerler: Readonly<Record<string, string | number>>): string => {
  let s = sablon
  for (const [k, v] of Object.entries(degerler)) s = s.split(`{${k}}`).join(String(v))
  return s
}

interface Bekleyen {
  readonly kayitlar: readonly KullaniciSatiri[]
  readonly coz: (sonuc: TopluSonuc | undefined) => void
}

interface Ozet {
  readonly basarili: number
  readonly basarisiz: number
  readonly hatalar: readonly { id: string; kod: string }[]
}

export function KullaniciTablosu({ satirlar, secenekler, metin, tabloMetni, dil, topluSinir, rolEylemi, topluEylemi }: KullaniciTablosuProps) {
  const router = useRouter()
  const [rol, setRol] = useState(secenekler[0]?.deger ?? '')
  const [bekleyen, setBekleyen] = useState<Bekleyen | null>(null)
  const [bekliyor, setBekliyor] = useState(false)
  const [hata, setHata] = useState<string | null>(null)
  const [ozet, setOzet] = useState<Ozet | null>(null)
  // Çift tıklama koruması: state güncellenmeden gelen ikinci çağrıyı eşzamanlı ref keser.
  const surer = useRef(false)

  const kim = (s: KullaniciSatiri): string => s.ad ?? s.eposta ?? '—'
  const adBul = (id: string): string => {
    const s = satirlar.find((x) => x.id === id)
    return s === undefined ? '—' : kim(s)
  }
  const rolAdiBul = (kod: string): string => secenekler.find((s) => s.deger === kod)?.ad ?? kod

  const sutunlar: ListeSutunu<KullaniciSatiri>[] = [
    {
      id: 'kim',
      ad: metin.kimSutunu,
      esnek: true,
      metin: (s) => `${kim(s)} ${s.eposta ?? ''}`.trim(),
      siraAnahtar: (s) => kim(s).toLocaleLowerCase(dil),
      hucre: (s) => ({ ana: s.ben ? `${kim(s)} (${metin.ben})` : kim(s), alt: s.eposta ?? undefined }),
    },
    { id: 'rol', ad: metin.rolSutunu, genislik: 'var(--sutun-rozet)', metin: (s) => s.rolAdi, hucre: (s) => ({ rozetler: [{ ad: s.rolAdi, sinif: s.rol === 'super_admin' ? 'hukum' : 'nesnel' }] }) },
    { id: 'kayit', ad: metin.kayitSutunu, genislik: 'var(--sutun-orta)', metin: (s) => s.kayit, siraAnahtar: (s) => s.kayitZamani, hucre: (s) => s.kayit },
  ]

  /** Toplu rol: yalnız DEĞİŞTİRİLEBİLİR satırlar eyleme gider (aynı sunucu eylemi, aynı yetki kapısı); öteki satırlar nedeniyle başarısız sayılır. */
  const uygula = async (b: Bekleyen): Promise<void> => {
    if (surer.current || topluEylemi === undefined) return
    surer.current = true
    setBekliyor(true)
    setHata(null)
    try {
      const gidecek = b.kayitlar.filter((s) => s.degistirilebilir)
      const engelli = b.kayitlar.filter((s) => !s.degistirilebilir).map((s) => ({ id: s.id, kod: s.ben ? 'kendi-rol' : 'sahip' }))
      const sonuc = gidecek.length === 0 ? null : await topluEylemi(gidecek.map((s) => s.id), rol)
      if (sonuc !== null && !sonuc.ok) {
        setHata(kullaniciHataMetni(sonuc.hata.kod, metin.hata))
        return
      }
      const hatalar = [...engelli, ...(sonuc === null ? [] : sonuc.hatalar)]
      setBekleyen(null)
      setOzet({ basarili: sonuc === null ? 0 : sonuc.basarili, basarisiz: hatalar.length, hatalar })
      b.coz({ basarili: sonuc === null ? [] : gidecek.map((s) => s.id).filter((id) => !hatalar.some((h) => h.id === id)), hatali: hatalar.map((h) => h.id) })
      router.refresh()
    } catch {
      setHata(metin.hata.ag)
      // Sıralı yazımın ortasında bağlantı kopmuş olabilir: sunucudaki gerçek roller yeniden okunur.
      router.refresh()
    } finally {
      surer.current = false
      setBekliyor(false)
    }
  }

  const vazgec = (): void => {
    if (surer.current || bekleyen === null) return
    bekleyen.coz(undefined)
    setBekleyen(null)
    setHata(null)
  }

  const secimSayisi = bekleyen?.kayitlar.length ?? 0
  const sinirAsildi = secimSayisi > topluSinir

  return (
    <>
      <IstemciListe<KullaniciSatiri>
        ad="kullanicilar"
        etiket={metin.listeEtiketi}
        sutunAnahtar="ku-liste"
        sutunlar={sutunlar}
        kimlik={(s) => s.id}
        kayitlar={satirlar}
        metin={tabloMetni}
        dil={dil}
        suzgecSutunlari={[]}
        aramaAdreste={false}
        aramaMetni={(s) => `${kim(s)} ${s.eposta ?? ''} ${s.rolAdi}`}
        varsayilanSira={{ id: 'kim', yon: 'artan' }}
        kapat={{
          gruplama: 'Kişi listesinde gruplanacak ikinci bir alan yok; rol süzgeci sayfa başındadır.',
          ozet: 'Özet tablo için sayısal alan yok.',
          disaAktar: 'Dışa aktarma sunucu eylemiyle yapılır (önce denetim izi); kalıbın tarayıcı menüsü izi atlatırdı.',
        }}
        satirEylemleri={(s) => [{ ad: metin.rolDegistirAd, bakisAc: true, disabled: !s.degistirilebilir }]}
        topluEylemler={[
          {
            ad: metin.topluUygula,
            disabled: topluEylemi === undefined,
            onClick: (kayitlar) =>
              new Promise<TopluSonuc | undefined>((coz) => {
                setOzet(null)
                setHata(null)
                setBekleyen({ kayitlar, coz })
              }),
          },
        ]}
        bakis={(s) => ({
          baslik: s.ben ? `${kim(s)} (${metin.ben})` : kim(s),
          alt: s.eposta ?? undefined,
          rozet: <Badge sinif={s.rol === 'super_admin' ? 'hukum' : 'nesnel'}>{s.rolAdi}</Badge>,
          ozet: [
            [metin.bakis.eposta, s.eposta ?? '—'],
            [metin.rolSutunu, s.rolAdi],
            [metin.bakis.onay, s.bakis.onay],
            [metin.bakis.maliyet, s.bakis.maliyet],
            [metin.bakis.kapsam, s.bakis.kapsam],
            [metin.kayitSutunu, s.kayit],
          ],
          govde: s.degistirilebilir ? (
            <RolDegistir key={`${s.id}:${s.rol}`} uyeId={s.id} mevcutRol={s.rol} secenekler={secenekler} metin={metin.rol} eylem={rolEylemi} />
          ) : (
            <p style={{ margin: 0 }}>{metin.secKapali}</p>
          ),
        })}
      />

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
        acik={bekleyen !== null}
        genislik={440}
        sorma
        onKapat={vazgec}
        baslik={metin.topluUygula}
        hata={bekleyen !== null && hata !== null ? hata : undefined}
        eylemler={{
          ana: { ad: metin.onayla, onClick: () => { if (bekleyen !== null) void uygula(bekleyen) }, disabled: bekliyor || sinirAsildi || rol === '' },
          ikincil: { ad: metin.vazgec, onClick: vazgec },
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
          <SelectField baslik={metin.topluRol} secenekler={secenekler.map((s) => ({ deger: s.deger, ad: s.ad }))} secili={rol} onSec={(d) => setRol(String(d))} />
          {sinirAsildi ? (
            <p role="status" style={{ margin: 0 }}>
              {doldur(metin.topluSinir, { n: topluSinir })}
            </p>
          ) : null}
          <p style={{ margin: 0 }}>{doldur(metin.topluOnay, { n: secimSayisi, r: rolAdiBul(rol) })}</p>
        </div>
      </Panel>
    </>
  )
}
