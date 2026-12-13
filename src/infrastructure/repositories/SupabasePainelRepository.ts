import type { PainelResumo } from '@/domain/entities/Painel';
import type { PainelRepository } from '@/domain/repositories/PainelRepository';

import { supabase } from '../supabase/client';
import { translateError } from '../supabase/mappers';

export class SupabasePainelRepository implements PainelRepository {
  async resumo(since: string | null): Promise<PainelResumo> {
    const { data, error } = await supabase.rpc('painel_resumo', { p_desde: since });
    if (error) translateError(error);
    const row = data?.[0];
    return {
      denuncias: row?.denuncias ?? 0,
      resgates: row?.resgates ?? 0,
      adocoes: row?.adocoes ?? 0,
      devolucoes: row?.devolucoes ?? 0,
      casosAbertos: row?.casos_abertos ?? 0,
      // numeric chega como número ou string, conforme a versão do PostgREST.
      horasAteResgate: row?.horas_ate_resgate == null ? null : Number(row.horas_ate_resgate),
    };
  }
}
