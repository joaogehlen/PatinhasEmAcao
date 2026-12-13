import type { Gasto, MesContas } from '@/domain/entities/Gasto';
import type { GastoFilters, GastoRepository } from '@/domain/repositories/GastoRepository';

import { supabase } from '../supabase/client';
import { fromGasto, toGasto, translateError } from '../supabase/mappers';

export class SupabaseGastoRepository implements GastoRepository {
  async list(filters: GastoFilters = {}): Promise<Gasto[]> {
    let query = supabase
      .from('gastos')
      .select('*')
      .order('spent_on', { ascending: false })
      .order('created_at', { ascending: false });
    if (filters.vaquinhaId) query = query.eq('vaquinha_id', filters.vaquinhaId);

    const { data, error } = await query;
    if (error) translateError(error);
    return (data ?? []).map(toGasto);
  }

  async create(gasto: Gasto): Promise<void> {
    const { error } = await supabase.from('gastos').insert(fromGasto(gasto));
    if (error) translateError(error);
  }

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('gastos').delete().eq('id', id);
    if (error) translateError(error);
  }

  async monthly(): Promise<MesContas[]> {
    // Pela função prestacao_mensal (0013): a mesma soma para todos, sem a RLS
    // das vaquinhas encerradas reduzir o total do morador.
    const { data, error } = await supabase.rpc('prestacao_mensal');
    if (error) translateError(error);
    return (data ?? []).map((row) => ({
      mes: row.mes,
      // bigint chega como número pelo PostgREST.
      entradasCents: Number(row.entradas_cents),
      gastosCents: Number(row.gastos_cents),
    }));
  }
}
