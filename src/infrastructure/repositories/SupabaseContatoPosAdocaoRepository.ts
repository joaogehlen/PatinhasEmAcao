import type { ContatoOutcome, ContatoPosAdocao } from '@/domain/entities/ContatoPosAdocao';
import type { ContatoPosAdocaoRepository } from '@/domain/repositories/ContatoPosAdocaoRepository';

import { supabase } from '../supabase/client';
import { toContatoPosAdocao, translateError } from '../supabase/mappers';

/** Lê pela view contatos_pos_adocao_detalhe; escreve só o resultado na tabela. */
export class SupabaseContatoPosAdocaoRepository implements ContatoPosAdocaoRepository {
  async list(filters: { adocaoId?: string } = {}): Promise<ContatoPosAdocao[]> {
    let query = supabase.from('contatos_pos_adocao_detalhe').select('*').order('due_on', { ascending: true });
    if (filters.adocaoId) query = query.eq('adocao_id', filters.adocaoId);
    const { data, error } = await query;
    if (error) translateError(error);
    return (data ?? []).map(toContatoPosAdocao);
  }

  async findById(id: string): Promise<ContatoPosAdocao | null> {
    const { data, error } = await supabase.from('contatos_pos_adocao_detalhe').select('*').eq('id', id).maybeSingle();
    if (error) translateError(error);
    return data ? toContatoPosAdocao(data) : null;
  }

  async register(id: string, outcome: ContatoOutcome, note: string | null): Promise<void> {
    const { error } = await supabase.from('contatos_pos_adocao').update({ outcome, note }).eq('id', id);
    if (error) translateError(error);
  }
}
