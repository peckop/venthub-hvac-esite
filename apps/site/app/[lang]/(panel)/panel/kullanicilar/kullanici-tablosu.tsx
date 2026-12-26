'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

import { SelectField } from '@/components/ds/form/SelectField'
import { Panel } from '@/components/ds/surface/Panel'
import { type ListeEylemi, type ListeSutunu, IstemciListe } from '@/components/panel/liste'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { TopluSonuc } from '@/lib/panel/liste/secim'
import type { KullaniciSonucu, TopluSonucu } from '@/lib/panel/kullanicilar/yazma'

import { RolDegistir, kullaniciHataMetni } from './rol-degistir'
import type { KullaniciListesiMetni, KullaniciSatiri } from './toplu-rol'

/**
 * Kullanıcılar MASAÜSTÜ tablosu (STS-135): ortak liste kalıbının (`IstemciListe`) tablo, arama, sıralama, satıra tıkla hızlı bakış ve çoklu seçim özellikleriyle çizilir
 * (prototip `kullanicilar-mantik.js:18`: Kullanıcı · Rol · Durum · Son giriş). Her genişlikte tek bileşen çizilir; `toplu-rol.tsx` yalnız boş durumu ve bu tabloyu bağlar.
 *
 * YAZMA YOLU YENİ DEĞİLDİR: tek rol `RolDegistir` (mevcut form ve sunucu eylemi, hızlı bakış çekmecesinde); yetki kapısı, son sahip kuralı ve kendi rolünü değiştirememe
 * SUNUCU eyleminde ve veritabanındadır. Toplu rol kodu yerinde durur ama `kapat.secim` ile erişilemez; CSV ve Excel sunucu eylemleri (`eylemler.ts`) ekrana bağlı değildir.
 *
 * KVKK: arama metni adrese yazılmaz (`aramaAdreste = false`; kişi adı ve e-posta URL'e sızmaz). Dışa aktarma menüsü kapalıdır (`kapat.disaAktar`): kalıbın tarayıcıda
 * dosya üreten menüsü `admin_audit_log` izini atlatırdı.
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

/** Verisi okunamayan hücre (durum ve son giriş sitede yoktur). */
const VERISIZ = '—'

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
    // Prototip (mantik:20): Rol düz metindir (rozet yok); sol süzgeç rayında Rol bloğu bu sütundan gelir (`suzgec`).
    { id: 'rol', ad: metin.rolSutunu, genislik: 'var(--sutun-rozet)', metin: (s) => s.rolAdi, suzgecDeger: (s) => s.rol, suzgec: { baslik: metin.rolSutunu, etiket: (kod) => satirlar.find((s) => s.rol === kod)?.rolAdi ?? kod }, hucre: (s) => s.rolAdi },
    // Durum ve son giriş verisi sitede yoktur (user_profiles'ta durum, auth son girişi okunmaz): okunamayan hücre "—".
    { id: 'durum', ad: metin.durumSutunu, genislik: 'var(--sutun-rozet)', metin: () => VERISIZ, hucre: () => ({ tanimsiz: true }) },
    { id: 'son', ad: metin.sonSutunu, genislik: 'var(--sutun-orta)', metin: () => VERISIZ, hucre: () => ({ tanimsiz: true }) },
  ]
  const kapaliEylem = (ad: string, tehlike = false): ListeEylemi => ({ ad: `${ad} (${metin.henuzAcik})`, disabled: true, tehlike })
  /** Hızlı bakıştaki "Rolü değiştir": rol formuna odaklanır (form çekmecenin gövdesindedir). */
  const rolFormunaGit = (): void => {
    document.querySelector<HTMLElement>('[data-rol-formu] select, [data-rol-formu] button')?.focus()
  }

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
        suzgecSutunlari={['rol']}
        aramaAdreste={false}
        aramaMetni={(s) => `${kim(s)} ${s.eposta ?? ''} ${s.rolAdi}`}
        varsayilanSira={{ id: 'kim', yon: 'artan' }}
        durumMetni=""
        kapat={{
          gruplama: 'Kişi listesinde gruplanacak ikinci bir alan yok; rol süzgeci sol rayda.',
          ozet: 'Özet tablo için sayısal alan yok.',
          disaAktar: 'Prototipte dışa aktarma yok; kalıbın tarayıcı menüsü ayrıca denetim izini atlatırdı.',
          gorunum: 'Prototipte Tablo/Kart anahtarı ve görünüm kaydı yok: masaüstü tablo, telefon kart.',
          secim: 'Prototipte satır seçimi ve toplu rol yok; rol değiştirme satırın menüsünde.',
        }}
        satirEylemleri={(s) => [
          { ad: metin.rolDegistirAd, bakisAc: true, disabled: !s.degistirilebilir },
          kapaliEylem(metin.kapaliEylemler.sube),
          kapaliEylem(metin.kapaliEylemler.limit),
          kapaliEylem(metin.kapaliEylemler.pasif),
          kapaliEylem(metin.kapaliEylemler.kaldir, true),
        ]}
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
          // Prototip alt satırı "rol · durum": durum verisi yok, yalnız rol yazılır.
          alt: s.rolAdi,
          ozet: [
            [metin.rolSutunu, s.rolAdi],
            [metin.bakis.eposta, s.eposta ?? '—'],
            [metin.bakis.onay, s.bakis.onay],
            [metin.bakis.maliyet, s.bakis.maliyet],
          ],
          eylemler: [
            { ad: metin.rolDegistirAd, ana: true, disabled: !s.degistirilebilir, onClick: rolFormunaGit },
            { ad: `${metin.kapaliEylemler.sube} (${metin.henuzAcik})`, disabled: true },
          ],
          govde: (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' }}>
              <section data-modul-yetkileri="" aria-label={metin.bakis.kapsam} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
                <h3 style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>{metin.bakis.kapsam}</h3>
                {s.bakis.moduller === null ? (
                  <p style={{ margin: 0 }}>{metin.henuzAcik}</p>
                ) : (
                  <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 'var(--bosluk-4) var(--bosluk-12)', fontSize: 'var(--size-body-small)' }}>
                    {s.bakis.moduller.map((m) => (
                      <div key={m.ad} style={{ display: 'contents' }}>
                        <dt>{m.ad}</dt>
                        <dd style={{ margin: 0, color: 'hsl(var(--text-strong))' }}>{m.deger}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </section>
              <div data-rol-formu="">
                {s.degistirilebilir ? (
                  <RolDegistir key={`${s.id}:${s.rol}`} uyeId={s.id} mevcutRol={s.rol} secenekler={secenekler} metin={metin.rol} eylem={rolEylemi} />
                ) : (
                  <p style={{ margin: 0 }}>{metin.secKapali}</p>
                )}
              </div>
            </div>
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
