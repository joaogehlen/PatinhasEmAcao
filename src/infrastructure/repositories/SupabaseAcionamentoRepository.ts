import type { Acionamento } from '@/domain/entities/Acionamento';
import type { AcionamentoFilters, AcionamentoRepository } from '@/domain/repositories/AcionamentoRepository';

import { supabase } from '../supabase/client';
import { toAcionamento, translateError } from '../supabase/mappers';

/** Lê pela view acionamentos_detalhe (nome de quem foi acionado); escreve na tabela. */
export class SupabaseAcionamentoRepository implements AcionamentoRepository {
  async list(filters: AcionamentoFilters = {}): Promise<Acionamento[]> {
    let query = supabase.from('acionamentos_detalhe').select('*').order('created_at', { ascending: false });
    if (filters.animalIds) query = query.in('animal_id', [...filters.animalIds]);
    if (filters.since) query = query.gte('created_at', filters.since);

    const { data, error } = await query;
    if (error) translateError(error);
    return (data ?? []).map(toAcionamento);
  }

  async create(acionamento: Acionamento): Promise<void> {
    // Quem acionou e quando são carimbados pelo trigger guard_acionamento.
    const { error } = await supabase.from('acionamentos').insert({
      id: acionamento.id,
      animal_id: acionamento.animalId,
      admin_id: acionamento.adminId,
      note: acionamento.note,
    });
    if (error) translateError(error);
  }
}
