import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ARSIV_DEPO, arsivAdresiMi, depoIcindeMi, depoKorumasi, originAdresleri } from '../depo-korumasi.mjs'

/**
 * INV-DEPO-KORUMASI-1..5 · ölçüm betiklerinin "depo içi yol" koruması (Kanban SEO-162).
 *
 * NİÇİN TEST: 8 Aralık'ta `~/VentHub-Olcum-Arsiv` özel bir git deposu oldu. Eski kural "yukarıda herhangi bir `.git` varsa reddet"ti ve
 * arşivin kendisini de herkese açık VentHub deposu sayıp tüm ölçüm betiklerini durdurdu. Yeni kural İZİN LİSTESİDİR ve fail-closed'dır:
 * yalnız depo dışı yol ya da origin'i tam `peckop/venthub-olcum-arsiv` olan depo geçer. Yanlış yöne hata (herkese açık depoyu izinli
 * saymak) ölçüm verisinin PUBLIC depoya girmesi demektir, geri dönüşü yoktur; bu yüzden testlerin ağırlığı RET kollarındadır.
 *
 * Dosya sistemi sahtedir (`sahteDisk`): gerçek disk gerekmez. Yollar `resolve`/`join` ile kurulur (CI Linux, yerel Windows).
 */

const DIZIN = Symbol('dizin')
type Girdiler = Record<string, string | typeof DIZIN>

/** Yol → içerik tablosu (`DIZIN` = var ama dosya değil). `varMi` ve `dosyaOku`, çekirdeğin beklediği iki enjeksiyon. */
function sahteDisk(girdiler: Girdiler) {
  const tablo = new Map(Object.entries(girdiler).map(([y, v]) => [resolve(y), v]))
  return {
    varMi: (y: string) => tablo.has(resolve(y)),
    dosyaOku: (y: string): string | null => {
      const v = tablo.get(resolve(y))
      return typeof v === 'string' ? v : null
    },
  }
}

const config = (url: string, ek = '') =>
  `[core]\n\trepositoryformatversion = 0\n\tbare = false\n[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n${ek}[branch "master"]\n\tremote = origin\n\tmerge = refs/heads/master\n`

const ARSIV_HTTPS = 'https://github.com/peckop/venthub-olcum-arsiv.git'
const ARSIV_SSH = 'git@github.com:peckop/venthub-olcum-arsiv.git'
const ACIK_DEPO = 'https://github.com/peckop/venthub-hvac-esite.git'

/** Kök klasörde `.git` dizini + config; `yol` kökün altında derin bir dosya. */
function depoDizini(kok: string, configMetni: string | null): Girdiler {
  const g: Girdiler = { [join(kok, '.git')]: DIZIN }
  if (configMetni !== null) g[join(kok, '.git', 'config')] = configMetni
  return g
}

describe('INV-DEPO-KORUMASI-1 · uzak adres izin listesi (arsivAdresiMi)', () => {
  it('KOL A1 · özel arşiv deposunun https, ssh ve ssh:// biçimleri geçer; büyük/küçük harf, sondaki / ve .git toleranslı', () => {
    for (const url of [
      'https://github.com/peckop/venthub-olcum-arsiv',
      'https://github.com/peckop/venthub-olcum-arsiv.git',
      'https://github.com/peckop/venthub-olcum-arsiv/',
      'https://github.com/peckop/venthub-olcum-arsiv.git/',
      'https://github.com/Peckop/VentHub-Olcum-Arsiv.git',
      '  https://github.com/peckop/venthub-olcum-arsiv.git  ',
      'git@github.com:peckop/venthub-olcum-arsiv',
      'git@github.com:peckop/venthub-olcum-arsiv.git',
      'git@github.com:Peckop/VentHub-Olcum-Arsiv.git',
      'ssh://git@github.com/peckop/venthub-olcum-arsiv.git',
      'https://peckop@github.com/peckop/venthub-olcum-arsiv.git',
    ]) {
      expect(arsivAdresiMi(url), url).toBe(true)
    }
  })

  it('KOL A2 · herkese açık VentHub deposu ve her benzeri REDDEDİLİR (benzer ad, başka sahip, başka ana makine, başka şema)', () => {
    for (const url of [
      'https://github.com/peckop/venthub-hvac-esite',
      'https://github.com/peckop/venthub-hvac-esite.git',
      'git@github.com:peckop/venthub-hvac-esite.git',
      'https://github.com/peckop/venthub-olcum-arsiv-eski',
      'https://github.com/peckop/venthub-olcum-arsivi',
      'https://github.com/peckop/xventhub-olcum-arsiv',
      'https://github.com/baska/venthub-olcum-arsiv',
      'https://github.com/peckop/venthub-olcum-arsiv/ek',
      'https://github.com/peckop/venthub-olcum-arsiv/.git',
      'https://github.com/peckop/venthub-olcum-arsiv.git.git',
      'https://evil.example/peckop/venthub-olcum-arsiv',
      'https://github.com@evil.example/peckop/venthub-olcum-arsiv',
      'https://gitlab.com/peckop/venthub-olcum-arsiv',
      'http://github.com/peckop/venthub-olcum-arsiv',
      'git@evil.example:peckop/venthub-olcum-arsiv.git',
      'D:/arsiv/VentHub-Olcum-Arsiv',
      '../venthub-olcum-arsiv',
      'https://github.com/peckop/venthub-olcum-arsiv.git extra',
      '',
    ]) {
      expect(arsivAdresiMi(url), url).toBe(false)
    }
    expect(arsivAdresiMi(undefined)).toBe(false)
    expect(arsivAdresiMi(null)).toBe(false)
    expect(arsivAdresiMi(42)).toBe(false)
  })
})

describe('INV-DEPO-KORUMASI-2 · git config çözümleme (originAdresleri)', () => {
  it('KOL B1 · yalnız [remote "origin"] url ve pushurl okunur; başka bölümlerin url anahtarı ve yorumlar sayılmaz; CRLF toleranslı', () => {
    const metin = [
      '[core]', '\turl = https://baska.example/yanlis', '# yorum: url = https://yorum.example/x',
      '[remote "upstream"]', '\turl = https://github.com/peckop/venthub-hvac-esite.git',
      '[remote "origin"]', '\turl = https://github.com/peckop/venthub-olcum-arsiv.git # not', '\tpushurl = git@github.com:peckop/venthub-olcum-arsiv.git',
      '; noktalı virgül yorumu', '[branch "master"]', '\turl = https://branch.example/yanlis', '',
    ].join('\r\n')
    expect(originAdresleri(metin)).toEqual({
      adresler: ['https://github.com/peckop/venthub-olcum-arsiv.git', 'git@github.com:peckop/venthub-olcum-arsiv.git'],
      yeniden: false,
    })
  })

  it('KOL B2 · tırnaklı değer, eski [remote.origin] sözdizimi ve aynı satırdaki anahtar çözülür; değersiz url boş adres olur (ret)', () => {
    expect(originAdresleri('[remote "origin"]\n\turl = "https://github.com/peckop/venthub-olcum-arsiv"\n').adresler).toEqual(['https://github.com/peckop/venthub-olcum-arsiv'])
    expect(originAdresleri('[remote.origin]\n\turl = git@github.com:peckop/venthub-olcum-arsiv.git\n').adresler).toEqual(['git@github.com:peckop/venthub-olcum-arsiv.git'])
    expect(originAdresleri('[remote "origin"] url = git@github.com:peckop/venthub-olcum-arsiv.git\n').adresler).toEqual(['git@github.com:peckop/venthub-olcum-arsiv.git'])
    expect(originAdresleri('[remote "origin"]\n\turl\n').adresler).toEqual([''])
  })

  it('KOL B3 · origin yok / boş / başka ad (Origin) → adres listesi boş; [url "..."] insteadOf yeniden yazımı işaretlenir', () => {
    expect(originAdresleri('[core]\n\tbare = false\n').adresler).toEqual([])
    expect(originAdresleri('').adresler).toEqual([])
    expect(originAdresleri('[remote "Origin"]\n\turl = https://github.com/peckop/venthub-olcum-arsiv\n').adresler).toEqual([])
    expect(originAdresleri('[url "https://x.example/"]\n\tinsteadOf = https://github.com/\n').yeniden).toBe(true)
    expect(originAdresleri('[url "https://x.example/"]\n\tpushInsteadOf = https://github.com/\n').yeniden).toBe(true)
    expect(originAdresleri('[url "https://x.example/"]\n\tbirsey = 1\n').yeniden).toBe(false)
  })
})

describe('INV-DEPO-KORUMASI-3 · yol kararı (depoKorumasi / depoIcindeMi)', () => {
  const ARSIV = resolve('/arsiv-kok')
  const yol = (kok: string) => join(kok, 'geo-seo', 'dizin-takip', 'hareketler.jsonl')

  it('KOL C1 · git deposu YOKSA izin (depo dışı yol)', () => {
    const d = sahteDisk({})
    const k = depoKorumasi(yol(ARSIV), d.varMi, d.dosyaOku)
    expect(k.izin).toBe(true)
    expect(depoIcindeMi(yol(ARSIV), d.varMi, d.dosyaOku)).toBe(false)
  })

  it('KOL C2 · origin özel arşiv deposuysa izin: https ve ssh biçimi, derin alt klasör', () => {
    for (const url of [ARSIV_HTTPS, ARSIV_SSH, 'https://github.com/peckop/venthub-olcum-arsiv']) {
      const d = sahteDisk(depoDizini(ARSIV, config(url)))
      const k = depoKorumasi(yol(ARSIV), d.varMi, d.dosyaOku)
      expect(k, url).toEqual({ izin: true, neden: expect.stringContaining(ARSIV_DEPO) })
      expect(depoIcindeMi(yol(ARSIV), d.varMi, d.dosyaOku), url).toBe(false)
    }
  })

  it('KOL C3 · herkese açık venthub-hvac-esite deposuna RET (https ve ssh)', () => {
    for (const url of [ACIK_DEPO, 'git@github.com:peckop/venthub-hvac-esite.git', 'https://github.com/peckop/venthub-hvac-esite']) {
      const d = sahteDisk(depoDizini(ARSIV, config(url)))
      const k = depoKorumasi(yol(ARSIV), d.varMi, d.dosyaOku)
      expect(k.izin, url).toBe(false)
      expect(k.neden).toMatch(/PUBLIC/)
      expect(depoIcindeMi(yol(ARSIV), d.varMi, d.dosyaOku), url).toBe(true)
    }
  })

  it('KOL C4 · bilinmeyen origin adresine RET', () => {
    for (const url of ['https://github.com/baska/proje.git', 'https://evil.example/peckop/venthub-olcum-arsiv', '/yerel/yol/depo', '']) {
      const d = sahteDisk(depoDizini(ARSIV, config(url)))
      expect(depoKorumasi(yol(ARSIV), d.varMi, d.dosyaOku).izin, url).toBe(false)
    }
  })

  it('KOL C5 · config yok, config okunamıyor (okuyucu hata fırlatır) ya da boş → RET (fail-closed)', () => {
    const yok = sahteDisk(depoDizini(ARSIV, null))
    expect(depoKorumasi(yol(ARSIV), yok.varMi, yok.dosyaOku)).toEqual({ izin: false, neden: expect.stringContaining('config okunamadı') })

    const atar = depoKorumasi(yol(ARSIV), () => true, () => { throw new Error('EACCES') })
    expect(atar).toEqual({ izin: false, neden: expect.stringContaining('EACCES') })

    const bos = sahteDisk(depoDizini(ARSIV, ''))
    expect(depoKorumasi(yol(ARSIV), bos.varMi, bos.dosyaOku).izin).toBe(false)
  })

  it('KOL C6 · config var ama origin bölümü yok → RET', () => {
    const d = sahteDisk(depoDizini(ARSIV, '[core]\n\tbare = false\n[remote "upstream"]\n\turl = https://github.com/peckop/venthub-olcum-arsiv.git\n'))
    const k = depoKorumasi(yol(ARSIV), d.varMi, d.dosyaOku)
    expect(k).toEqual({ izin: false, neden: expect.stringContaining('origin adresi yok') })
  })

  it('KOL C7 · origin birden çok adres taşıyorsa HEPSİ arşiv olmalı: pushurl ya da ikinci url herkese açık depoyu gösteriyorsa RET', () => {
    const pushAcik = sahteDisk(depoDizini(ARSIV, config(ARSIV_HTTPS, `\tpushurl = ${ACIK_DEPO}\n`)))
    expect(depoKorumasi(yol(ARSIV), pushAcik.varMi, pushAcik.dosyaOku).izin).toBe(false)
    const ikinciUrl = sahteDisk(depoDizini(ARSIV, config(ARSIV_HTTPS, `\turl = ${ACIK_DEPO}\n`)))
    expect(depoKorumasi(yol(ARSIV), ikinciUrl.varMi, ikinciUrl.dosyaOku).izin).toBe(false)
    const ikisiArsiv = sahteDisk(depoDizini(ARSIV, config(ARSIV_HTTPS, `\tpushurl = ${ARSIV_SSH}\n`)))
    expect(depoKorumasi(yol(ARSIV), ikisiArsiv.varMi, ikisiArsiv.dosyaOku).izin).toBe(true)
  })

  it('KOL C8 · [url "..."] insteadOf adresi yeniden yazıyorsa RET (görünen adres gerçek adres değil)', () => {
    const d = sahteDisk(depoDizini(ARSIV, `${config(ARSIV_HTTPS)}[url "${ACIK_DEPO}"]\n\tinsteadOf = ${ARSIV_HTTPS}\n`))
    expect(depoKorumasi(yol(ARSIV), d.varMi, d.dosyaOku)).toEqual({ izin: false, neden: expect.stringContaining('insteadOf') })
  })

  it('KOL C9 · EN YAKIN .git belirler: herkese açık depo içindeki arşiv klasörü izinli, arşiv içindeki herkese açık klasör RET', () => {
    const DIS = resolve('/dis-kok')
    const IC = join(DIS, 'ic-arsiv')
    const arsivIcte = sahteDisk({ ...depoDizini(DIS, config(ACIK_DEPO)), ...depoDizini(IC, config(ARSIV_HTTPS)) })
    expect(depoKorumasi(yol(IC), arsivIcte.varMi, arsivIcte.dosyaOku).izin).toBe(true)
    expect(depoKorumasi(yol(DIS), arsivIcte.varMi, arsivIcte.dosyaOku).izin).toBe(false)

    const acikIcte = sahteDisk({ ...depoDizini(DIS, config(ARSIV_HTTPS)), ...depoDizini(IC, config(ACIK_DEPO)) })
    expect(depoKorumasi(yol(IC), acikIcte.varMi, acikIcte.dosyaOku).izin).toBe(false)
  })

  it('KOL C10 · eski imza: yalnız varMi verilirse .git varken config okunamaz → RET, .git yoksa izin (bing-webmaster-oku.test.ts ile uyumlu)', () => {
    const kok = resolve('/proje')
    expect(depoIcindeMi(join(kok, 'alt', 'cikti.json'), (p: string) => p === join(kok, '.git'))).toBe(true)
    expect(depoIcindeMi(join(kok, 'alt', 'cikti.json'), () => false)).toBe(false)
  })
})

describe('INV-DEPO-KORUMASI-4 · worktree ve submodule: .git DOSYASI', () => {
  const ANA = resolve('/ana-depo')
  const WT = resolve('/calisma-kopyasi')
  const GITDIR = join(ANA, '.git', 'worktrees', 'wt1')
  const dosyaYolu = join(WT, 'scripts', 'seo', 'x.mjs')

  /** Ana depo: `.git` dizini + config; worktree: `.git` dosyası + gitdir içinde commondir. */
  const worktreeDisk = (anaConfig: string | null, gitdirSatiri: string, commondir: string | null = '../..'): Girdiler => ({
    ...depoDizini(ANA, anaConfig),
    [join(WT, '.git')]: gitdirSatiri,
    [GITDIR]: DIZIN,
    ...(commondir === null ? {} : { [join(GITDIR, 'commondir')]: `${commondir}\n` }),
  })

  it('KOL D1 · worktree: gitdir (mutlak) → commondir → ortak config; arşiv origin izinli, herkese açık origin RET', () => {
    const arsiv = sahteDisk(worktreeDisk(config(ARSIV_HTTPS), `gitdir: ${GITDIR}\n`))
    expect(depoKorumasi(dosyaYolu, arsiv.varMi, arsiv.dosyaOku).izin).toBe(true)

    const acik = sahteDisk(worktreeDisk(config(ACIK_DEPO), `gitdir: ${GITDIR}\n`))
    expect(depoKorumasi(dosyaYolu, acik.varMi, acik.dosyaOku).izin).toBe(false)
    expect(depoIcindeMi(dosyaYolu, acik.varMi, acik.dosyaOku)).toBe(true)
  })

  it('KOL D2 · gitdir göreli yazılmışsa .git dosyasının klasörüne göre çözülür', () => {
    // WT = /calisma-kopyasi, ANA = /ana-depo: `../ana-depo/.git/worktrees/wt1` = GITDIR
    const d = sahteDisk(worktreeDisk(config(ARSIV_SSH), 'gitdir: ../ana-depo/.git/worktrees/wt1\n'))
    expect(depoKorumasi(dosyaYolu, d.varMi, d.dosyaOku).izin).toBe(true)
  })

  it('KOL D3 · commondir yoksa config gitdir içinde aranır (submodule düzeni); orada config yoksa RET', () => {
    const icinde = sahteDisk({ ...worktreeDisk(null, `gitdir: ${GITDIR}\n`, null), [join(GITDIR, 'config')]: config(ARSIV_HTTPS) })
    expect(depoKorumasi(dosyaYolu, icinde.varMi, icinde.dosyaOku).izin).toBe(true)

    const yok = sahteDisk(worktreeDisk(config(ARSIV_HTTPS), `gitdir: ${GITDIR}\n`, null))
    expect(depoKorumasi(dosyaYolu, yok.varMi, yok.dosyaOku).izin).toBe(false) // ana config'e BAKILMAZ: commondir bağı yok
  })

  it('KOL D4 · .git dosyası gitdir göstermiyorsa RET; gitdir hedefi yoksa RET', () => {
    const bozuk = sahteDisk(worktreeDisk(config(ARSIV_HTTPS), 'bu bir gitdir satiri degil\n'))
    expect(depoKorumasi(dosyaYolu, bozuk.varMi, bozuk.dosyaOku)).toEqual({ izin: false, neden: expect.stringContaining('gitdir göstermiyor') })

    const bos = sahteDisk(worktreeDisk(config(ARSIV_HTTPS), ''))
    expect(depoKorumasi(dosyaYolu, bos.varMi, bos.dosyaOku).izin).toBe(false)

    const yokHedef = sahteDisk({ [join(WT, '.git')]: `gitdir: ${join(resolve('/yok-bir-yer'), '.git')}\n` })
    expect(depoKorumasi(dosyaYolu, yokHedef.varMi, yokHedef.dosyaOku).izin).toBe(false)
  })
})

describe('INV-DEPO-KORUMASI-5 · tek mantık: .cjs çekirdek, .mjs sarmalayıcı ve gsc-token.cjs AYNI işlevi kullanır', () => {
  it('KOL E1 · sarmalayıcı dışa aktarımları çekirdeğin kendisidir; gsc-token.cjs depoIcindeMi için kendi kopyasını taşımaz', () => {
    const require = createRequire(import.meta.url)
    const cekirdek = require('../depo-korumasi.cjs') as Record<string, unknown>
    expect(depoKorumasi).toBe(cekirdek.depoKorumasi)
    expect(depoIcindeMi).toBe(cekirdek.depoIcindeMi)
    expect(arsivAdresiMi).toBe(cekirdek.arsivAdresiMi)
    const gscToken = require('../../gsc/gsc-token.cjs') as { depoIcindeMi: unknown }
    expect(gscToken.depoIcindeMi).toBe(cekirdek.depoIcindeMi)
  })
})
