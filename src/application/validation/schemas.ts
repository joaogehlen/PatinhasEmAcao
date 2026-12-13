import { z } from 'zod';

import {
  ANIMAL_SEXES,
  ANIMAL_SIZES,
  ANIMAL_SPECIES,
  ANIMAL_TEMPERAMENTS,
} from '@/domain/entities/Animal';
import { HOUSING_TYPES } from '@/domain/entities/Adocao';
import { GASTO_CATEGORIES } from '@/domain/entities/Gasto';
import { MAX_NOTICIA_PHOTOS } from '@/domain/entities/Noticia';
import { USER_ROLES } from '@/domain/entities/User';
import { MAX_VAQUINHA_PHOTOS } from '@/domain/entities/Vaquinha';

/** Converte string vazia em null, útil para campos opcionais de formulário. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo de ${max} caracteres.`)
    .nullable()
    .transform((value) => (value ? value : null));

export const animalInputSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome (mínimo 2 letras).').max(60, 'Máximo de 60 caracteres.'),
  species: z.enum(ANIMAL_SPECIES, { message: 'Selecione a espécie.' }),
  size: z.enum(ANIMAL_SIZES, { message: 'Selecione o porte.' }),
  sex: z.enum(ANIMAL_SEXES, { message: 'Selecione o sexo.' }),
  ageMonths: z
    .number({ message: 'Idade inválida.' })
    .int('Use um número inteiro de meses.')
    .min(0, 'Idade inválida.')
    .max(360, 'Idade acima do esperado.')
    .nullable(),
  temperament: z.enum(ANIMAL_TEMPERAMENTS).nullable(),
  description: z.string().trim().min(10, 'Descreva o animal (mínimo 10 caracteres).').max(1000, 'Máximo de 1000 caracteres.'),
  healthNotes: optionalText(500),
  photoUri: z.string().nullable(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});

/** Observação opcional da mudança de status, gravada no histórico. */
export const statusNoteSchema = optionalText(300);

const email = z.string().trim().toLowerCase().email('E-mail inválido.');
const password = z
  .string()
  .min(6, 'A senha deve ter pelo menos 6 caracteres.')
  .max(72, 'Máximo de 72 caracteres.');
const phone = z
  .string()
  .trim()
  .nullable()
  .transform((value) => (value ? value.replace(/\D/g, '') : null))
  .refine((value) => value === null || value.length === 10 || value.length === 11, 'Telefone deve ter DDD + número.');

export const userProfileSchema = z.object({
  name: z.string().trim().min(3, 'Informe o nome completo.').max(80, 'Máximo de 80 caracteres.'),
  email,
  phone,
  role: z.enum(USER_ROLES, { message: 'Selecione o perfil.' }),
});

export const registerSchema = userProfileSchema.omit({ role: true }).extend({ password });

export const createUserSchema = userProfileSchema.extend({ password });

/**
 * Edição de perfil. Sem e-mail: ele é espelho de auth.users e só muda pelo
 * fluxo de autenticação (com reconfirmação), nunca por update no perfil.
 */
export const userUpdateSchema = userProfileSchema.omit({ email: true }).extend({
  /** Ausente mantém a foto atual; null remove. */
  avatarUrl: z.string().url('Foto inválida.').nullable().optional(),
});

export const passwordResetRequestSchema = z.object({ email });

/** O tamanho do código é configurável no Supabase (6 por padrão). */
export const passwordResetSchema = z.object({
  email,
  code: z.string().trim().regex(/^\d{6,10}$/, 'Digite o código numérico do e-mail.'),
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Informe a senha.'),
});

/**
 * Vaquinha. Valores chegam em centavos, como inteiro — a tela converte de
 * reais na entrada e de volta na exibição. Dinheiro em ponto flutuante
 * acumula erro de arredondamento.
 */
export const vaquinhaInputSchema = z.object({
  title: z.string().trim().min(3, 'Informe o título (mínimo 3 letras).').max(80, 'Máximo de 80 caracteres.'),
  description: z
    .string()
    .trim()
    .min(10, 'Resuma a campanha (mínimo 10 caracteres).')
    .max(1000, 'Máximo de 1000 caracteres.'),
  details: optionalText(5000),
  coverUri: z.string().url('Capa inválida.').nullable(),
  photoUris: z
    .array(z.string().url('Foto inválida.'))
    .max(MAX_VAQUINHA_PHOTOS, `No máximo ${MAX_VAQUINHA_PHOTOS} fotos.`),
  goalCents: z
    .number({ message: 'Informe a meta.' })
    .int('Valor inválido.')
    .positive('A meta precisa ser maior que zero.')
    .max(100_000_000, 'Meta acima do esperado.'),
  pixKey: optionalText(140),
  animalId: z.string().uuid().nullable(),
  active: z.boolean(),
});

/** Lançamento de valor arrecadado. Correção se faz removendo e lançando de novo. */
export const vaquinhaEntradaSchema = z.object({
  amountCents: z
    .number({ message: 'Informe o valor.' })
    .int('Valor inválido.')
    .positive('O valor precisa ser maior que zero.')
    .max(100_000_000, 'Valor acima do esperado.'),
  note: optionalText(200),
});

/** Gasto da ONG (0013). O dia vem como AAAA-MM-DD e não pode ser futuro. */
export const gastoInputSchema = z.object({
  amountCents: vaquinhaEntradaSchema.shape.amountCents,
  description: z.string().trim().min(3, 'Descreva o gasto (mínimo 3 letras).').max(200, 'Máximo de 200 caracteres.'),
  category: z.enum(GASTO_CATEGORIES, { message: 'Selecione a categoria.' }),
  vaquinhaId: z.string().uuid('Vaquinha inválida.').nullable(),
  spentOn: z
    .string({ message: 'Informe a data.' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato dd/mm/aaaa.')
    .refine((value) => !Number.isNaN(Date.parse(value)), 'Data inválida.')
    .refine((value) => value <= new Date().toISOString().slice(0, 10), 'A data não pode estar no futuro.'),
});

/** Notícia do mural. Vincula um animal OU uma vaquinha, nunca os dois. */
export const noticiaInputSchema = z
  .object({
    title: z.string().trim().min(3, 'Informe o título (mínimo 3 letras).').max(100, 'Máximo de 100 caracteres.'),
    body: z.string().trim().min(10, 'Escreva a notícia (mínimo 10 caracteres).').max(5000, 'Máximo de 5000 caracteres.'),
    coverUri: z.string().url('Capa inválida.').nullable(),
    photoUris: z
      .array(z.string().url('Foto inválida.'))
      .max(MAX_NOTICIA_PHOTOS, `No máximo ${MAX_NOTICIA_PHOTOS} fotos.`),
    animalId: z.string().uuid().nullable(),
    vaquinhaId: z.string().uuid().nullable(),
    pinned: z.boolean(),
  })
  .refine((data) => data.animalId === null || data.vaquinhaId === null, {
    message: 'Vincule um animal ou uma vaquinha, não os dois.',
    path: ['vaquinhaId'],
  });

/** Formulário de adoção. Os campos espelham as perguntas que a ONG faz hoje no papel. */
export const adocaoInputSchema = z.object({
  housing: z.enum(HOUSING_TYPES, { message: 'Selecione o tipo de moradia.' }),
  hasYard: z.boolean({ message: 'Informe se há pátio.' }),
  otherAnimals: optionalText(300),
  hasChildren: z.boolean({ message: 'Informe se há crianças.' }),
  experience: optionalText(500),
  reason: z.string().trim().min(10, 'Conte por que quer adotar (mínimo 10 caracteres).').max(1000, 'Máximo de 1000 caracteres.'),
});

/** Observação do admin ao avaliar o pedido; vai no aviso para quem pediu. */
export const reviewNoteSchema = optionalText(500);

export type AnimalInputData = z.infer<typeof animalInputSchema>;
export type UserProfileData = z.infer<typeof userProfileSchema>;
export type RegisterData = z.infer<typeof registerSchema>;
export type CreateUserData = z.infer<typeof createUserSchema>;
export type LoginData = z.infer<typeof loginSchema>;
