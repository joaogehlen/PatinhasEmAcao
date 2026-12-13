import { DomainError, ValidationError } from '@/domain/errors';

export function formatAge(ageMonths: number | null): string {
  if (ageMonths === null) return 'Idade desconhecida';
  if (ageMonths < 12) return `${ageMonths} ${ageMonths === 1 ? 'mês' : 'meses'}`;
  const years = Math.floor(ageMonths / 12);
  return `${years} ${years === 1 ? 'ano' : 'anos'}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * Datas sem hora (AAAA-MM-DD) são lidas pelos números, não por new Date():
 * new Date('2026-09-10') é meia-noite UTC, que no Brasil ainda é dia 9.
 */
export function formatDay(ymd: string): string {
  const [year, month, day] = ymd.split('-');
  return `${day}/${month}/${year}`;
}

/** "set/26" a partir de AAAA-MM-DD. */
export function formatMonth(ymd: string): string {
  const [year, month] = ymd.split('-');
  return `${MONTHS[Number(month) - 1]}/${year.slice(2)}`;
}

/** Hoje no fuso do aparelho, como dd/mm/aaaa. */
export function todayBR(now = new Date()): string {
  return now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** dd/mm/aaaa para AAAA-MM-DD; o texto volta como veio se não der para ler, e o schema recusa. */
export function parseDateBR(text: string): string {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!match) return text;
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** Tempo de espera em dias corridos: "hoje", "há 1 dia", "há 12 dias". */
export function formatWaiting(iso: string, now = new Date()): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'hoje';
  return `há ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

/** Centavos para reais. Valores monetários circulam como inteiro no domínio. */
export function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Texto digitado para centavos.
 *
 * Aceita "1.234,56", "1234,56", "1234" e também "50.5"/"50.50": o decimal-pad
 * de muitos Androids só tem ponto, e ler esse ponto como milhar lançava o
 * valor 100× maior. Sem vírgula, um único ponto seguido de 1–2 dígitos é
 * decimal; nos demais casos o ponto é separador de milhar.
 *
 * Devolve null quando não dá para ler um número — o schema transforma isso em
 * erro de campo.
 */
export function parseMoney(text: string): number | null {
  const raw = text.replace(/[^\d,.-]/g, '');
  const dotIsDecimal = !raw.includes(',') && /^-?\d*\.\d{1,2}$/.test(raw);
  const digits = dotIsDecimal ? raw : raw.replace(/\./g, '').replace(',', '.');
  if (digits.trim() === '') return null;
  const value = Number(digits);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

export function firstName(fullName: string): string {
  return fullName.trim().split(' ')[0] ?? fullName;
}

export function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Separa erros de campo (exibidos no input) do erro geral (exibido no topo do formulário). */
export function describeError(error: unknown): { message: string; fieldErrors: Record<string, string> } {
  if (error instanceof ValidationError) return { message: error.message, fieldErrors: error.fieldErrors };
  if (error instanceof DomainError) return { message: error.message, fieldErrors: {} };
  console.error(error);
  return { message: 'Ocorreu um erro inesperado. Tente novamente.', fieldErrors: {} };
}
