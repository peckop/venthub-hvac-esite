import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'

/**
 * Panel hesap menüsündeki "Çıkış yap" eylemi. Yeni uç yok: vitrindeki Hesap sayfasının kullandığı
 * `POST /auth/signout` ucu çağrılır (çerezleri silen tek yer orası). Uç yönlendirme döner; fetch yönlendirmeyi
 * izler, son adrese bakılır:
 * - `cikis=hata` ya da `cikis=giris` içeren adres: çıkış tamamlanmadı, o adrese gidilir (Hesap sayfası iletiyi gösterir).
 * - başka her adres (ana sayfa): çıkış oldu, giriş sayfasına dönülür.
 * - ağ hatası: çıkış yapılamadı sayılır, Hesap sayfasına `?cikis=hata` ile gidilir.
 */
export type CikisFetcher = (adres: string, init: RequestInit) => Promise<Pick<Response, 'url'>>

export async function panelCikisi(args: {
  dil: Dil
  git: (adres: string) => void
  fetcher?: CikisFetcher
}): Promise<void> {
  const { dil, git } = args
  const fetcher: CikisFetcher = args.fetcher ?? ((adres, init) => fetch(adres, init))
  const hesap = rotaAdresi('sabit', 'hesap', dil) ?? `/${dil}`
  const giris = rotaAdresi('sabit', 'giris', dil) ?? `/${dil}`
  try {
    const yanit = await fetcher(`/auth/signout?dil=${dil}`, { method: 'POST', credentials: 'same-origin' })
    const son = yanit.url
    if (/[?&]cikis=(hata|giris)\b/.test(son)) {
      const sorgu = son.slice(son.indexOf('?'))
      git(`${hesap}${sorgu}`)
      return
    }
    git(giris)
  } catch {
    git(`${hesap}?cikis=hata`)
  }
}
