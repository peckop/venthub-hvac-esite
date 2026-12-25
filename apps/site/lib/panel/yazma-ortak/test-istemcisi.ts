import type { YazmaRpcAdi, YazmaRpcIstemcisi } from './rpc-yazma'

/**
 * YALNIZ TESTLER için sahte yazma istemcisi (STS-115): ağ ve veritabanı yok. Çağrılar `cagrilar`a kaydedilir; yanıt sabittir ya da `Error` ise fırlatılır.
 * Üretim kodu bu dosyayı içe almaz.
 */
export type SahteRpcYaniti = { data: unknown; error: { code?: string | null; message?: string | null } | null }

export interface SahteYazmaIstemcisi {
  istemci: YazmaRpcIstemcisi
  cagrilar: Array<{ ad: YazmaRpcAdi; bagimsiz: Readonly<Record<string, unknown>> }>
}

export function sahteYazmaIstemcisi(yanit: SahteRpcYaniti | Error): SahteYazmaIstemcisi {
  const cagrilar: SahteYazmaIstemcisi['cagrilar'] = []
  const istemci: YazmaRpcIstemcisi = {
    rpc: async (ad, bagimsiz) => {
      cagrilar.push({ ad, bagimsiz })
      if (yanit instanceof Error) throw yanit
      return yanit
    },
  }
  return { istemci, cagrilar }
}
