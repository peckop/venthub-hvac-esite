/**
 * Toplu rol yazımının SIRALAYICISI (STS-126; saf). Veritabanında toplu RPC yoktur ve işlem atomik DEĞİLDİR (migration yok): her hedef AYRI RPC'dir ve
 * ilk hatada DURULMAZ; sonuç "N başarılı, M başarısız" özetidir. Her çağrı bir öncekinin bitişini bekler (`for` + `await`; `Promise.all` yok): aynı anda
 * birden çok rol yazımı son-sahip sayımında yarış kurmasın. Hata ayrıntısı taşınmaz, yalnız kod.
 */
export interface TopluHata {
  readonly id: string
  readonly kod: string
}

export interface TopluOzet {
  readonly basarili: number
  readonly basarisiz: number
  readonly hatalar: readonly TopluHata[]
}

export type TekYazim = { ok: true } | { ok: false; hata: { kod: string } }

export async function sirayla(kimlikler: readonly string[], yaz: (id: string) => Promise<TekYazim>): Promise<TopluOzet> {
  let basarili = 0
  const hatalar: TopluHata[] = []
  for (const id of kimlikler) {
    try {
      const sonuc = await yaz(id)
      if (sonuc.ok) basarili += 1
      else hatalar.push({ id, kod: sonuc.hata.kod })
    } catch {
      hatalar.push({ id, kod: 'ag' })
    }
  }
  return { basarili, basarisiz: hatalar.length, hatalar }
}
