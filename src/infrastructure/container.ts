import { AdocaoService } from '@/application/services/AdocaoService';
import { AnimalService } from '@/application/services/AnimalService';
import { AuthService } from '@/application/services/AuthService';
import { AvisoService } from '@/application/services/AvisoService';
import { CasoService } from '@/application/services/CasoService';
import { GastoService } from '@/application/services/GastoService';
import { PainelService } from '@/application/services/PainelService';
import { PosAdocaoService } from '@/application/services/PosAdocaoService';
import { NoticiaService } from '@/application/services/NoticiaService';
import { UserService } from '@/application/services/UserService';
import { VaquinhaService } from '@/application/services/VaquinhaService';

import { systemClock, uuidGenerator } from './adapters';
import { SupabaseAuthProvider } from './auth/SupabaseAuthProvider';
import { OfflineFirstAnimalRepository } from './pendingReports';
import { SupabaseAcionamentoRepository } from './repositories/SupabaseAcionamentoRepository';
import { SupabaseAdocaoRepository } from './repositories/SupabaseAdocaoRepository';
import { SupabaseContatoPosAdocaoRepository } from './repositories/SupabaseContatoPosAdocaoRepository';
import { SupabasePainelRepository } from './repositories/SupabasePainelRepository';
import { SupabaseGastoRepository } from './repositories/SupabaseGastoRepository';
import { SupabaseAvisoRepository } from './repositories/SupabaseAvisoRepository';
import { SupabaseNoticiaRepository } from './repositories/SupabaseNoticiaRepository';
import { SupabaseUserRepository } from './repositories/SupabaseUserRepository';
import { SupabaseVaquinhaRepository } from './repositories/SupabaseVaquinhaRepository';

export interface Services {
  auth: AuthService;
  users: UserService;
  animals: AnimalService;
  vaquinhas: VaquinhaService;
  noticias: NoticiaService;
  adocoes: AdocaoService;
  avisos: AvisoService;
  casos: CasoService;
  gastos: GastoService;
  posAdocao: PosAdocaoService;
  painel: PainelService;
}

/**
 * Composition root: único lugar que conhece as implementações concretas.
 *
 * Esta troca — SQLite por Supabase — mexeu só neste arquivo dentro de tudo o
 * que é composição. AnimalService e as telas não souberam da mudança; o que
 * precisou mudar de fato foi a autenticação, porque senha e sessão deixaram de
 * ser persistência e viraram responsabilidade de um provedor externo.
 */
export function createServices(): Services {
  const authProvider = new SupabaseAuthProvider();
  const userRepository = new SupabaseUserRepository();
  const animalRepository = new OfflineFirstAnimalRepository();

  return {
    auth: new AuthService(authProvider),
    users: new UserService(userRepository, authProvider),
    animals: new AnimalService(animalRepository, uuidGenerator, systemClock),
    vaquinhas: new VaquinhaService(new SupabaseVaquinhaRepository(), uuidGenerator, systemClock),
    noticias: new NoticiaService(new SupabaseNoticiaRepository(), uuidGenerator, systemClock),
    adocoes: new AdocaoService(new SupabaseAdocaoRepository(), animalRepository, uuidGenerator, systemClock),
    avisos: new AvisoService(new SupabaseAvisoRepository(), systemClock),
    painel: new PainelService(new SupabasePainelRepository(), systemClock),
    posAdocao: new PosAdocaoService(new SupabaseContatoPosAdocaoRepository(), animalRepository),
    gastos: new GastoService(new SupabaseGastoRepository(), uuidGenerator, systemClock),
    casos: new CasoService(animalRepository, new SupabaseAcionamentoRepository(), uuidGenerator, systemClock),
  };
}
