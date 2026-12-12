// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  anahtarFarki,
  HESAP_PROJE_KALEM_OKUNAN_KOLONLAR,
  HESAP_PROJE_KALEM_YAZILAN_KOLONLAR,
  HESAP_PROJE_OKUNAN_KOLONLAR,
  HESAP_PROJE_YAZILAN_KOLONLAR,
} from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import { kokIcAktarmalar } from './mimari-bekci'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import {
  PROJE_KALEM_OKUNAN_KOLONLAR,
  PROJE_KALEM_YAZILAN_KOLONLAR,
  PROJE_OKUNAN_KOLONLAR,
  PROJE_YAZILAN_KOLONLAR,
  projeKalemleriniListele,
  projeleriListele,
  projeOlustur,
  projeSil,
  projedenUrunCikar,
  projeyeUrunEkle,
  type ProjeGirdisi,
} from './proje'
import {
  agYaniti,
  basari,
  bul,
  bulHepsi,
  dbHatasi,
  sahteVeritabani,
  secilenKolonlar,
  semaIhlalleri,
  sirali,
  tipKolonlari,
  yukAnahtarlari,
  type TabloYuzeyi,
} from './test-destek'

/**
 * INV-SOZLESME-HESABIM-2 (yeni site) · proje servisi, YENİ AYAK (STS-7 PR-2, sözleşme 9).
 *
 * Eski ayak: src/__tests__/conformance/sozlesme-hesabim.test.ts. Yeni servis proje listesi ile proje kalemlerini ayrı ele alır;
 * ürün bilgisi bu tablodan değil katalogdan çözülür (eski servisin gömülü `products(...)` birleşimi YOKTUR: katalog tabloları
 * yeniden kuruluyor). `project_items` tablosunda kullanıcı kolonu yoktur: sahiplik, kalem işlemlerinden ÖNCE `user_projects`
 * üzerinde (id + user_id) doğrulanır, böylece başkasının projesi "boş proje"den ayırt edilir (bulunamadi).
 */

const KULLANICI = 'u-1'
const TEMIZ = { eksik: [], fazla: [] }
const YUZEYLER: Record<string, TabloYuzeyi> = {
  user_projects: { okunan: HESAP_PROJE_OKUNAN_KOLONLAR, yazilan: HESAP_PROJE_YAZILAN_KOLONLAR, silinebilir: true, kullaniciSuzgeci: true },
  project_items: { okunan: HESAP_PROJE_KALEM_OKUNAN_KOLONLAR, yazilan: HESAP_PROJE_KALEM_YAZILAN_KOLONLAR, silinebilir: true, kullaniciSuzgeci: false },
}

const PROJE = { id: 'pr-1', name: 'Otopark havalandırma', description: 'B1 kat' }
const KALEM = { id: 'k-1', product_id: 'urun-1', quantity: 2 }
const SAHIP = basari({ id: 'pr-1' })
const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

describe('INV-SOZLESME-HESABIM-2 (yeni site) · proje: kolon listeleri ortak şemaya birebir uyar', () => {
  it('dört liste = HESAP_PROJE_* ve HESAP_PROJE_KALEM_* (iki yönde atanabilirlik dahil)', () => {
    expect(anahtarFarki(PROJE_OKUNAN_KOLONLAR, HESAP_PROJE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(PROJE_YAZILAN_KOLONLAR, HESAP_PROJE_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(PROJE_KALEM_OKUNAN_KOLONLAR, HESAP_PROJE_KALEM_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(PROJE_KALEM_YAZILAN_KOLONLAR, HESAP_PROJE_KALEM_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    const ileri: (typeof PROJE_KALEM_YAZILAN_KOLONLAR)[number][] = [...HESAP_PROJE_KALEM_YAZILAN_KOLONLAR]
    const geri: (typeof HESAP_PROJE_KALEM_YAZILAN_KOLONLAR)[number][] = [...PROJE_KALEM_YAZILAN_KOLONLAR]
    expect(ileri).toEqual(geri)
  })

  it('sabotaj: kolon düşerse ya da tenant_id eklenirse ölçüt KIRMIZI', () => {
    expect(anahtarFarki(PROJE_YAZILAN_KOLONLAR.filter((k) => k !== 'name'), HESAP_PROJE_YAZILAN_KOLONLAR).eksik).toEqual(['name'])
    expect(anahtarFarki([...PROJE_KALEM_OKUNAN_KOLONLAR, 'tenant_id'], HESAP_PROJE_KALEM_OKUNAN_KOLONLAR).fazla).toEqual(['tenant_id'])
  })
})

describe('projeleriListele', () => {
  it('şemadaki kolonları seçer, kullanıcı süzgeci koyar, en son güncellenen önce; yazma yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([PROJE])) })
    expect(await projeleriListele(db.istemci)).toEqual({ tur: 'tamam', projeler: [PROJE] })
    const cagri = db.cagrilar[0]
    expect(db.cagrilar).toHaveLength(1)
    expect(cagri?.tablo).toBe('user_projects')
    expect(anahtarFarki(secilenKolonlar(cagri), HESAP_PROJE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(cagri?.suzgecler).toEqual([{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }])
    expect(cagri?.siralar).toEqual([{ kolon: 'updated_at', artan: false }])
    for (const sira of cagri?.siralar ?? []) expect(tipKolonlari('user_projects', 'Row')).toContain(sira.kolon)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('boş veri hata DEĞİL; oturum yok → oturum_yok ve tabloya dokunulmaz; ağ ve yetki hataları', async () => {
    expect(await projeleriListele(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci)).toEqual({ tur: 'tamam', projeler: [] })
    const db = sahteVeritabani({ kullanici: null })
    expect(await projeleriListele(db.istemci)).toEqual(HATA('oturum_yok'))
    expect(db.cagrilar).toHaveLength(0)
    expect(await projeleriListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci)).toEqual(HATA('ag_hatasi'))
    expect(await projeleriListele(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci)).toEqual(HATA('yetki_yok'))
  })
})

describe('projeOlustur', () => {
  it('INSERT yükü şemadaki YAZILAN kolonlarla birebir ve elle çözülmüş örnekle aynı; user_id oturumdan; ad kırpılır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROJE)) })
    expect(await projeOlustur(db.istemci, { name: '  Otopark havalandırma ', description: 'B1 kat' })).toEqual({ tur: 'tamam', proje: PROJE })
    const insert = bul(db.cagrilar, 'user_projects', 'insert')
    expect(anahtarFarki(yukAnahtarlari(insert), HESAP_PROJE_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.yuk).toEqual({ user_id: 'u-1', name: 'Otopark havalandırma', description: 'B1 kat' })
    expect(anahtarFarki(secilenKolonlar(insert), HESAP_PROJE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.tekil).toBe('single')
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('açıklama verilmezse null; çağıran user_id/tenant_id/id göndermeye çalışsa da yüke girmez', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(PROJE)) })
    const kotu = { name: 'P', user_id: 'baska', tenant_id: 't-9', id: 'x' } as unknown as ProjeGirdisi
    await projeOlustur(db.istemci, kotu)
    expect(bul(db.cagrilar, 'user_projects', 'insert')?.yuk).toEqual({ user_id: 'u-1', name: 'P', description: null })
  })

  it('boş ad: gecersiz_girdi; ağa ve oturuma çıkılmaz', async () => {
    const db = sahteVeritabani()
    expect(await projeOlustur(db.istemci, { name: '   ' })).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  it('oturum yok, yetki reddi, satır dönmedi, ağ: hata yolları', async () => {
    expect(await projeOlustur(sahteVeritabani({ kullanici: null }).istemci, { name: 'P' })).toEqual(HATA('oturum_yok'))
    expect(await projeOlustur(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, { name: 'P' })).toEqual(HATA('yetki_yok'))
    expect(await projeOlustur(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci, { name: 'P' })).toEqual(HATA('veri_hatasi'))
    expect(await projeOlustur(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, { name: 'P' })).toEqual(HATA('ag_hatasi'))
  })
})

describe('projeSil', () => {
  it('silinen satır dönerse tamam; süzgeç id + user_id', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([{ id: 'pr-1' }])) })
    expect(await projeSil(db.istemci, 'pr-1')).toEqual({ tur: 'tamam' })
    expect(bul(db.cagrilar, 'user_projects', 'delete')?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'pr-1' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('satır yoksa (ya da RLS gizlediyse) bulunamadi; boş id; oturum yok; ağ; yetki', async () => {
    expect(await projeSil(sahteVeritabani({ yanit: sirali(basari([])) }).istemci, 'pr-1')).toEqual(HATA('bulunamadi'))
    expect(await projeSil(sahteVeritabani().istemci, ' ')).toEqual(HATA('gecersiz_girdi'))
    expect(await projeSil(sahteVeritabani({ kullanici: null }).istemci, 'pr-1')).toEqual(HATA('oturum_yok'))
    expect(await projeSil(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'pr-1')).toEqual(HATA('ag_hatasi'))
    expect(await projeSil(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, 'pr-1')).toEqual(HATA('yetki_yok'))
  })
})

describe('projeKalemleriniListele', () => {
  it('önce proje sahipliği (id + user_id) doğrulanır, sonra yalnız şemadaki kalem kolonları seçilir; ürün birleşimi YOK', async () => {
    const db = sahteVeritabani({ yanit: sirali(SAHIP, basari([KALEM])) })
    expect(await projeKalemleriniListele(db.istemci, 'pr-1')).toEqual({ tur: 'tamam', kalemler: [KALEM] })
    expect(db.cagrilar.map((k) => k.tablo)).toEqual(['user_projects', 'project_items'])
    expect(db.cagrilar[0]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'pr-1' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    const kalemCagrisi = db.cagrilar[1]
    expect(anahtarFarki(secilenKolonlar(kalemCagrisi), HESAP_PROJE_KALEM_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(kalemCagrisi?.secim).not.toContain('products')
    expect(kalemCagrisi?.suzgecler).toEqual([{ tur: 'eq', kolon: 'project_id', deger: 'pr-1' }])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('başkasının (ya da olmayan) projesi: bulunamadi, kalem sorgusu ATILMAZ; boş proje: tamam ve boş liste', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(null)) })
    expect(await projeKalemleriniListele(db.istemci, 'pr-x')).toEqual(HATA('bulunamadi'))
    expect(bulHepsi(db.cagrilar, 'project_items', 'select')).toHaveLength(0)
    expect(await projeKalemleriniListele(sahteVeritabani({ yanit: sirali(SAHIP, basari([])) }).istemci, 'pr-1')).toEqual({ tur: 'tamam', kalemler: [] })
    expect(await projeKalemleriniListele(sahteVeritabani({ yanit: sirali(SAHIP, basari(null)) }).istemci, 'pr-1')).toEqual({ tur: 'tamam', kalemler: [] })
  })

  it('boş id; oturum yok; ağ ve yetki hataları (sahiplik adımında ve kalem adımında)', async () => {
    expect(await projeKalemleriniListele(sahteVeritabani().istemci, '')).toEqual(HATA('gecersiz_girdi'))
    expect(await projeKalemleriniListele(sahteVeritabani({ kullanici: null }).istemci, 'pr-1')).toEqual(HATA('oturum_yok'))
    expect(await projeKalemleriniListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'pr-1')).toEqual(HATA('ag_hatasi'))
    expect(await projeKalemleriniListele(sahteVeritabani({ yanit: sirali(SAHIP, dbHatasi('42501', 403)) }).istemci, 'pr-1')).toEqual(HATA('yetki_yok'))
  })
})

describe('projeyeUrunEkle', () => {
  it('sahiplik doğrulanır; INSERT yükü şemadaki YAZILAN kolonlarla birebir; adet verilmezse 1', async () => {
    const db = sahteVeritabani({ yanit: sirali(SAHIP, basari({ ...KALEM, quantity: 1 })) })
    expect(await projeyeUrunEkle(db.istemci, 'pr-1', 'urun-1')).toEqual({ tur: 'tamam', kalem: { ...KALEM, quantity: 1 } })
    expect(db.cagrilar.map((k) => `${k.tablo}.${k.islem}`)).toEqual(['user_projects.select', 'project_items.insert'])
    const insert = bul(db.cagrilar, 'project_items', 'insert')
    expect(anahtarFarki(yukAnahtarlari(insert), HESAP_PROJE_KALEM_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.yuk).toEqual({ project_id: 'pr-1', product_id: 'urun-1', quantity: 1 })
    expect(anahtarFarki(secilenKolonlar(insert), HESAP_PROJE_KALEM_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('adet verilirse aynen yazılır', async () => {
    const db = sahteVeritabani({ yanit: sirali(SAHIP, basari(KALEM)) })
    await projeyeUrunEkle(db.istemci, 'pr-1', 'urun-1', 7)
    expect(bul(db.cagrilar, 'project_items', 'insert')?.yuk).toEqual({ project_id: 'pr-1', product_id: 'urun-1', quantity: 7 })
  })

  it.each([
    ['sıfır', 0],
    ['negatif', -1],
    ['kesirli', 1.5],
    ['NaN', Number.NaN],
    ['sonsuz', Number.POSITIVE_INFINITY],
  ])('geçersiz adet (%s): gecersiz_girdi; ağa çıkılmaz', async (_ad, adet) => {
    const db = sahteVeritabani()
    expect(await projeyeUrunEkle(db.istemci, 'pr-1', 'urun-1', adet)).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
  })

  it('boş proje ya da ürün kimliği: gecersiz_girdi', async () => {
    expect(await projeyeUrunEkle(sahteVeritabani().istemci, '', 'urun-1')).toEqual(HATA('gecersiz_girdi'))
    expect(await projeyeUrunEkle(sahteVeritabani().istemci, 'pr-1', ' ')).toEqual(HATA('gecersiz_girdi'))
  })

  it('başkasının projesi: bulunamadi ve INSERT atılmaz; oturum yok; INSERT reddi; satır dönmedi; ağ', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(null)) })
    expect(await projeyeUrunEkle(db.istemci, 'pr-x', 'urun-1')).toEqual(HATA('bulunamadi'))
    expect(bulHepsi(db.cagrilar, 'project_items', 'insert')).toHaveLength(0)
    expect(await projeyeUrunEkle(sahteVeritabani({ kullanici: null }).istemci, 'pr-1', 'urun-1')).toEqual(HATA('oturum_yok'))
    expect(await projeyeUrunEkle(sahteVeritabani({ yanit: sirali(SAHIP, dbHatasi('42501', 403)) }).istemci, 'pr-1', 'urun-1')).toEqual(HATA('yetki_yok'))
    expect(await projeyeUrunEkle(sahteVeritabani({ yanit: sirali(SAHIP, basari(null)) }).istemci, 'pr-1', 'urun-1')).toEqual(HATA('veri_hatasi'))
    expect(await projeyeUrunEkle(sahteVeritabani({ yanit: sirali(SAHIP, agYaniti()) }).istemci, 'pr-1', 'urun-1')).toEqual(HATA('ag_hatasi'))
  })
})

describe('projedenUrunCikar', () => {
  it('sahiplik doğrulanır; silme yalnız (project_id, product_id) çiftiyle yapılır; silinen satır dönerse tamam', async () => {
    const db = sahteVeritabani({ yanit: sirali(SAHIP, basari([{ id: 'k-1' }])) })
    expect(await projedenUrunCikar(db.istemci, 'pr-1', 'urun-1')).toEqual({ tur: 'tamam' })
    expect(db.cagrilar.map((k) => `${k.tablo}.${k.islem}`)).toEqual(['user_projects.select', 'project_items.delete'])
    expect(bul(db.cagrilar, 'project_items', 'delete')?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'project_id', deger: 'pr-1' },
      { tur: 'eq', kolon: 'product_id', deger: 'urun-1' },
    ])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('silinecek kalem yoksa bulunamadi; başkasının projesinde DELETE atılmaz; boş id; oturum yok; ağ; yetki', async () => {
    expect(await projedenUrunCikar(sahteVeritabani({ yanit: sirali(SAHIP, basari([])) }).istemci, 'pr-1', 'urun-1')).toEqual(HATA('bulunamadi'))
    const db = sahteVeritabani({ yanit: sirali(basari(null)) })
    expect(await projedenUrunCikar(db.istemci, 'pr-x', 'urun-1')).toEqual(HATA('bulunamadi'))
    expect(bulHepsi(db.cagrilar, 'project_items', 'delete')).toHaveLength(0)
    expect(await projedenUrunCikar(sahteVeritabani().istemci, '', 'urun-1')).toEqual(HATA('gecersiz_girdi'))
    expect(await projedenUrunCikar(sahteVeritabani({ kullanici: null }).istemci, 'pr-1', 'urun-1')).toEqual(HATA('oturum_yok'))
    expect(await projedenUrunCikar(sahteVeritabani({ yanit: sirali(SAHIP, agYaniti()) }).istemci, 'pr-1', 'urun-1')).toEqual(HATA('ag_hatasi'))
    expect(await projedenUrunCikar(sahteVeritabani({ yanit: sirali(SAHIP, dbHatasi('42501', 403)) }).istemci, 'pr-1', 'urun-1')).toEqual(HATA('yetki_yok'))
  })
})

describe('proje.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./proje.ts', import.meta.url))

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    const kaynak = fs.readFileSync(yol, 'utf8')
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nexport * from '../../../../src/lib/sozlesme/edgeSozlesmeleri'\n`, yol)).toEqual(['../../../../src/lib/sozlesme/edgeSozlesmeleri'])
  })
})
