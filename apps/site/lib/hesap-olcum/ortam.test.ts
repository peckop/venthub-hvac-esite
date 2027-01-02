// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { adresleriListele } from '@/lib/hesap/adres'
import { faturaProfilleriniListele } from '@/lib/hesap/fatura-profili'
import { iadeleriListele } from '@/lib/hesap/iade'
import { izinleriOku, RIZA_OKUNAN_KOLONLAR } from '@/lib/hesap/izin'
import { oturumKullanicisi } from '@/lib/hesap/ortak'
import { profilAdiniOku } from '@/lib/hesap/profil'
import { siparisleriListele } from '@/lib/hesap/siparis'
import { TALEP_OKUNAN_KOLONLAR, talepleriListele } from '@/lib/hesap/talepler'
import { olcumHesabiniCoz, yerelHostMu } from './ortam'
import { OLCUM_HESAPLARI } from './ornek-veri'
import { sahteOlcumIstemcisi } from './sahte-istemci'

/**
 * Hesabım ölçüm ortamı kilitleri (ALT-392): sahte oturum ÜRETİMDE ve ağdan gelen isteğe verilmez, üretim paketine girmez, canlıya yazmaz.
 */

const KOK = path.resolve(__dirname, '..', '..')

describe('kapı: üç kilit birlikte', () => {
  it('üretimde (NODE_ENV=production) ortam değişkeni ve host doğru olsa bile KAPALI', () => {
    expect(olcumHesabiniCoz({ NODE_ENV: 'production', VENTHUB_OLCUM_HESAP: 'dolu' }, 'localhost:3000')).toBeNull()
    expect(olcumHesabiniCoz({ NODE_ENV: 'production', VENTHUB_OLCUM_HESAP: 'bos' }, '127.0.0.1')).toBeNull()
  })

  it('ortam değişkeni yok, boş ya da bilinmeyen değerse KAPALI (varsayılan kapalı)', () => {
    for (const deger of [undefined, '', 'evet', 'DOLU', 'true', '1']) {
      expect(olcumHesabiniCoz({ NODE_ENV: 'development', VENTHUB_OLCUM_HESAP: deger }, 'localhost:3000'), String(deger)).toBeNull()
    }
  })

  it('host yerel değilse KAPALI (ağdan gelen istek sahte oturum almaz)', () => {
    for (const host of [undefined, null, '', 'yeni.venthub.com.tr', 'venthub.com.tr', '192.168.1.5:3000', 'localhost.evil.com', '127.0.0.1.evil.com', 'evil.com:80@localhost']) {
      expect(olcumHesabiniCoz({ NODE_ENV: 'development', VENTHUB_OLCUM_HESAP: 'dolu' }, host), String(host)).toBeNull()
    }
  })

  it('geliştirmede, açık değişkenle ve yerel hostta açılır (dolu ve boş, portlu ve portsuz, IPv6)', () => {
    for (const host of ['localhost', 'localhost:3000', '127.0.0.1:3000', '[::1]:3000', 'LOCALHOST:3000']) {
      expect(olcumHesabiniCoz({ NODE_ENV: 'development', VENTHUB_OLCUM_HESAP: 'dolu' }, host), host).toBe('dolu')
    }
    expect(olcumHesabiniCoz({ NODE_ENV: 'development', VENTHUB_OLCUM_HESAP: 'bos' }, 'localhost:3000')).toBe('bos')
    expect(olcumHesabiniCoz({ NODE_ENV: 'test', VENTHUB_OLCUM_HESAP: 'bos' }, 'localhost')).toBe('bos')
  })

  it('cari-yok kipi (Garanti boş hâli): aynı üç kilit geçerli; üretimde, dış hostta ve yanlış yazımda KAPALI; oturumsuz için kip YOK', () => {
    expect(olcumHesabiniCoz({ NODE_ENV: 'development', VENTHUB_OLCUM_HESAP: 'cari-yok' }, 'localhost:3000')).toBe('cari-yok')
    expect(olcumHesabiniCoz({ NODE_ENV: 'production', VENTHUB_OLCUM_HESAP: 'cari-yok' }, 'localhost:3000')).toBeNull()
    expect(olcumHesabiniCoz({ NODE_ENV: 'development', VENTHUB_OLCUM_HESAP: 'cari-yok' }, 'venthub.com.tr')).toBeNull()
    for (const deger of ['cari_yok', 'CARI-YOK', 'cariyok', 'giris-yok', 'oturumsuz']) {
      expect(olcumHesabiniCoz({ NODE_ENV: 'development', VENTHUB_OLCUM_HESAP: deger }, 'localhost'), deger).toBeNull()
    }
  })

  it('yerelHostMu: yalnız tam eşleşme', () => {
    expect(yerelHostMu('localhost:3000')).toBe(true)
    expect(yerelHostMu('mylocalhost')).toBe(false)
    expect(yerelHostMu('localhostx:3000')).toBe(false)
  })
})

describe('üretim paketine girmez: tek içe alma, koşul içinde, dinamik', () => {
  function kaynaklar(klasor: string): string[] {
    return readdirSync(klasor).flatMap((ad) => {
      if (ad === 'node_modules' || ad === '.next') return []
      const tam = path.join(klasor, ad)
      if (statSync(tam).isDirectory()) return kaynaklar(tam)
      return /\.(ts|tsx)$/.test(ad) && !/\.(test|e2e)\.(ts|tsx)$/.test(ad) ? [tam] : []
    })
  }

  it('lib/hesap-olcum dışında YALNIZ hesap/page.tsx ve hesap/eylemler.ts içe alır; statik import yok; dinamik import NODE_ENV koşulunun içinde', () => {
    const iceAlanlar: string[] = []
    for (const dosya of [...kaynaklar(path.join(KOK, 'app')), ...kaynaklar(path.join(KOK, 'lib')), ...kaynaklar(path.join(KOK, 'components'))]) {
      if (dosya.includes(`${path.sep}hesap-olcum${path.sep}`)) continue
      const metin = readFileSync(dosya, 'utf8').replace(/\r\n/g, '\n')
      if (/hesap-olcum/.test(metin.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''))) iceAlanlar.push(path.relative(KOK, dosya).replace(/\\/g, '/'))
    }
    expect(iceAlanlar.sort()).toEqual(['app/[lang]/(vitrin)/hesap/eylemler.ts', 'app/[lang]/(vitrin)/hesap/page.tsx'])
    const sayfa = readFileSync(path.join(KOK, 'app', '[lang]', '(vitrin)', 'hesap', 'page.tsx'), 'utf8').replace(/\r\n/g, '\n')
    expect(sayfa).not.toMatch(/^import .*hesap-olcum/m)
    expect(sayfa).toMatch(/if \(process\.env\.NODE_ENV !== 'production'\) \{\n\s*const \{ olcumIstemcisi \} = await import\('@\/lib\/hesap-olcum\/ortam'\)/)
    // Garanti boş durumu (cari-yok kipi) da aynı koşulun içinde, dinamik içe alınır.
    expect(sayfa).toMatch(/if \(process\.env\.NODE_ENV !== 'production'\) \{\n\s*const \{ olcumGarantiBosDurumu \} = await import\('@\/lib\/hesap-olcum\/ortam'\)/)
    // İkinci kullanım yeri (ALT-392): eylemler ölçüm açıkken yazımı reddeder; aynı koşul, aynı dinamik içe alma.
    const eylemler = readFileSync(path.join(KOK, 'app', '[lang]', '(vitrin)', 'hesap', 'eylemler.ts'), 'utf8').replace(/\r\n/g, '\n')
    expect(eylemler).not.toMatch(/^import .*hesap-olcum/m)
    expect(eylemler).toMatch(/if \(process\.env\.NODE_ENV !== 'production'\) \{\n\s*const \{ olcumAcikMi \} = await import\('@\/lib\/hesap-olcum\/ortam'\)/)
  })

  it('kapı dosyası üretimi kendisi de reddeder (ilk koşul NODE_ENV)', () => {
    const ortam = readFileSync(path.join(KOK, 'lib', 'hesap-olcum', 'ortam.ts'), 'utf8').replace(/\r\n/g, '\n')
    expect(ortam).toMatch(/if \(ortam\.NODE_ENV === 'production'\) return null/)
    expect(ortam).not.toMatch(/NEXT_PUBLIC_[A-Z_]*OLCUM/)
  })
})

describe('sahte istemci: salt okunur, Hesabım servisleriyle çalışır', () => {
  it('DOLU hesap: oturum açık, her bölümde veri', async () => {
    const db = sahteOlcumIstemcisi(OLCUM_HESAPLARI.dolu)
    const oturum = await oturumKullanicisi(db)
    expect(oturum).toMatchObject({ tur: 'tamam', eposta: 'ornek.musteri@venthub.test' })
    const adresler = await adresleriListele(db)
    const profiller = await faturaProfilleriniListele(db)
    const iadeler = await iadeleriListele(db)
    const profil = await profilAdiniOku(db)
    expect(adresler.tur === 'tamam' && adresler.adresler.length).toBe(2)
    expect(adresler.tur === 'tamam' && adresler.adresler[0]?.label).toBe('Ev')
    expect(profiller.tur === 'tamam' && profiller.profiller.length).toBe(2)
    expect(iadeler.tur === 'tamam' && iadeler.iadeler.length).toBe(3)
    expect(profil).toMatchObject({ tur: 'tamam', ad: 'Ayşe Örnek' })
  })

  it('BOŞ hesap: oturum açık, hiçbir bölümde veri yok (hata değil)', async () => {
    const db = sahteOlcumIstemcisi(OLCUM_HESAPLARI.bos)
    expect(await oturumKullanicisi(db)).toMatchObject({ tur: 'tamam' })
    const adresler = await adresleriListele(db)
    const profiller = await faturaProfilleriniListele(db)
    const iadeler = await iadeleriListele(db)
    expect(adresler.tur === 'tamam' && adresler.adresler).toEqual([])
    expect(profiller.tur === 'tamam' && profiller.profiller).toEqual([])
    expect(iadeler.tur === 'tamam' && iadeler.iadeler).toEqual([])
  })

  it('CARI-YOK hesap: oturum açık, hiçbir bölümde veri yok (hata değil); kimliği DOLU ve BOŞ hesaptan ayrı', async () => {
    const db = sahteOlcumIstemcisi(OLCUM_HESAPLARI['cari-yok'])
    expect(await oturumKullanicisi(db)).toMatchObject({ tur: 'tamam', eposta: 'cari.yok@venthub.test' })
    expect(await siparisleriListele(db)).toEqual({ tur: 'tamam', siparisler: [], toplam: 0 })
    expect(await talepleriListele(db)).toEqual({ tur: 'tamam', talepler: [], toplam: 0 })
    const adresler = await adresleriListele(db)
    expect(adresler.tur === 'tamam' && adresler.adresler).toEqual([])
    const kimlikler = new Set(Object.values(OLCUM_HESAPLARI).map((h) => h.kullanici.id))
    expect(kimlikler.size).toBe(3)
  })

  it('yazma YOK: insert, update, delete, upsert açık hata verir ve veri değişmez', async () => {
    const db = sahteOlcumIstemcisi(OLCUM_HESAPLARI.bos)
    const once = JSON.stringify(OLCUM_HESAPLARI.bos)
    for (const islem of ['insert', 'update', 'delete', 'upsert'] as const) {
      const sorgu = (db.from('user_addresses') as unknown as Record<string, () => PromiseLike<{ error: { code: string } | null }>>)[islem]?.()
      const sonuc = await sorgu
      expect(sonuc?.error?.code, islem).toBe('OLCUM_SALT_OKUNUR')
    }
    expect(JSON.stringify(OLCUM_HESAPLARI.bos)).toBe(once)
  })

  it('siparişler (ALT-392 PR3): DOLU hesapta üç örnek sipariş kalemleriyle, BOŞ hesapta yok (hata değil); yalnız kendi kullanıcısının satırı', async () => {
    const dolu = await siparisleriListele(sahteOlcumIstemcisi(OLCUM_HESAPLARI.dolu))
    expect(dolu.tur === 'tamam' && dolu.siparisler.map((s) => [s.order_number, s.kalemler.length])).toEqual([
      ['W-1001', 2],
      ['W-1002', 1],
      ['W-1003', 1],
    ])
    expect(dolu.tur === 'tamam' && dolu.toplam).toBe(3)
    // Kargo firması yazan kodun biçimiyle (carrier dolu, shipping_carrier null) gelir.
    expect(dolu.tur === 'tamam' && dolu.siparisler[0]?.kargo_firmasi).toBe('Örnek Kargo')
    const bos = await siparisleriListele(sahteOlcumIstemcisi(OLCUM_HESAPLARI.bos))
    expect(bos).toEqual({ tur: 'tamam', siparisler: [], toplam: 0 })
    // Başka kullanıcının kimliğiyle açılan istemci DOLU hesabın siparişini görmez (süzgeç user_id'dir).
    const baska = sahteOlcumIstemcisi({ ...OLCUM_HESAPLARI.dolu, kullanici: { id: OLCUM_HESAPLARI.bos.kullanici.id, eposta: 'x@venthub.test' } })
    expect(await siparisleriListele(baska)).toEqual({ tur: 'tamam', siparisler: [], toplam: 0 })
  })

  it('talepler (ALT-392): DOLU hesapta üç örnek talep RPC kolonlarıyla (kişisel alan yok), BOŞ hesapta yok (hata değil); RPC kaydı olmayan ad boş liste', async () => {
    const dolu = await talepleriListele(sahteOlcumIstemcisi(OLCUM_HESAPLARI.dolu))
    expect(dolu.tur === 'tamam' && dolu.talepler.map((t) => [t.tur, t.durum, t.urun_sayisi, t.urun_adedi])).toEqual([
      ['geri-arama', 'alindi', 0, 0],
      ['teklif', 'teklif_gonderildi', 3, 7],
      ['teklif', 'alindi', 0, 0],
    ])
    expect(dolu.tur === 'tamam' && dolu.toplam).toBe(3)
    expect(await talepleriListele(sahteOlcumIstemcisi(OLCUM_HESAPLARI.bos))).toEqual({ tur: 'tamam', talepler: [], toplam: 0 })
    // Sahte RPC'yi taklit eder, `auth.uid()` izolasyonunu taklit ETMEZ (o gerçek Postgres'te ölçülür: hesap-talepler-pg.test.ts); örnek hesaplar zaten yalnız kendi satırını taşır.
    const bilinmeyen = await sahteOlcumIstemcisi(OLCUM_HESAPLARI.dolu).rpc('olmayan_islev' as never)
    expect(bilinmeyen.data).toEqual([])
    // Örnek RPC satırları sözleşmedeki kolonlarla birebir aynı kümededir (kişisel alan eklenemez).
    for (const satir of OLCUM_HESAPLARI.dolu.rpcler.hesap_taleplerim ?? []) expect(Object.keys(satir).sort()).toEqual([...TALEP_OKUNAN_KOLONLAR].sort())
  })

  it('izinler (ALT-399): DOLU hesapta sepet hatırlatma rızası VERİLMİŞ, BOŞ hesapta kayıt yok ("izin verilmedi", hata değil); örnek RPC satırları sözleşme kolonlarıyla birebir', async () => {
    const dolu = await izinleriOku(sahteOlcumIstemcisi(OLCUM_HESAPLARI.dolu))
    expect(dolu.tur === 'tamam' && dolu.izinler.map((i) => [i.tur, i.durum, i.zaman])).toEqual([
      ['sepet_hatirlatma', 'verildi', '2026-12-22T08:00:00Z'],
    ])
    const bos = await izinleriOku(sahteOlcumIstemcisi(OLCUM_HESAPLARI.bos))
    expect(bos.tur === 'tamam' && bos.izinler.map((i) => i.durum)).toEqual(['yok'])
    for (const satir of OLCUM_HESAPLARI.dolu.rpcler.riza_durumum ?? []) expect(Object.keys(satir).sort()).toEqual([...RIZA_OKUNAN_KOLONLAR].sort())
  })

  it('örnek veride gerçek kişi ya da gerçek alan adı yok (.test alan adı, uydurma ad)', () => {
    const tum = JSON.stringify(OLCUM_HESAPLARI)
    expect(tum).not.toMatch(/@(gmail|hotmail|outlook|yahoo|venthub\.com\.tr)/i)
    expect(tum).toMatch(/@venthub\.test/)
  })
})
