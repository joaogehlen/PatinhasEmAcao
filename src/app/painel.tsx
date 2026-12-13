import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import type { IconName } from '@/presentation/components/Icon';
import { Icon } from '@/presentation/components/Icon';
import { ListSkeleton } from '@/presentation/components/ListSkeleton';
import { AppText, Avatar, Card, ChipSelect, FormError, SectionHeader } from '@/presentation/components/ui';
import { useFocusedQuery } from '@/presentation/hooks/useFocusedQuery';
import { useCurrentUser, useServices } from '@/presentation/providers/AppProviders';
import { colors, radius, spacing, statusStyles } from '@/presentation/theme';

const PERIODS = ['30', '90', 'tudo'] as const;
type Period = (typeof PERIODS)[number];
const PERIOD_LABELS: Record<Period, string> = { '30': '30 dias', '90': '90 dias', tudo: 'Tudo' };

/** "Tudo" no painel; na distribuição, um teto largo basta. */
const ALL_DAYS = 3650;

/**
 * Painel do admin: os números da operação no período, contados no histórico
 * de status, e quantos casos cada pessoa da equipe recebeu (RF0022).
 */
export default function PainelScreen() {
  const { painel, casos } = useServices();
  const actor = useCurrentUser();
  const [period, setPeriod] = useState<Period>('30');
  const days = period === 'tudo' ? null : Number(period);

  const query = useCallback(async () => {
    const [resumo, distribuicao] = await Promise.all([
      painel.resumo(actor, days),
      casos.distribution(actor, days ?? ALL_DAYS),
    ]);
    return { resumo, distribuicao };
  }, [painel, casos, actor, days]);
  const { data, error, loading, reload } = useFocusedQuery(query);
  const maxAcionamentos = Math.max(1, ...(data?.distribuicao ?? []).map((d) => d.total));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.body}
      refreshControl={<RefreshControl refreshing={loading && data !== null} onRefresh={reload} tintColor={colors.primary} />}
    >
      <ChipSelect options={PERIODS} labels={PERIOD_LABELS} value={period} onChange={(value) => value && setPeriod(value)} />
      <FormError message={error} />

      {!data ? (
        loading && <ListSkeleton />
      ) : (
        <>
          <View style={styles.grid}>
            <Tile icon="megaphone" label="Denúncias" value={data.resumo.denuncias} tone={statusStyles.denunciado.text} />
            <Tile icon="volunteer" label="Resgates" value={data.resumo.resgates} tone={statusStyles.resgatado.text} />
            <Tile icon="home" label="Adoções" value={data.resumo.adocoes} tone={statusStyles.adotado.text} />
            <Tile icon="heart" label="Devoluções" value={data.resumo.devolucoes} tone={colors.textSoft} />
          </View>

          <Card style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" color={colors.textMuted}>
                Casos abertos agora
              </AppText>
              <AppText variant="title" color={statusStyles.denunciado.text}>
                {data.resumo.casosAbertos}
              </AppText>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="caption" color={colors.textMuted}>
                Da denúncia ao resgate
              </AppText>
              <AppText variant="title">{formatHours(data.resumo.horasAteResgate)}</AppText>
            </View>
          </Card>

          <View style={{ gap: spacing.md }}>
            <SectionHeader title="Acionamentos por pessoa" icon="people" />
            {data.distribuicao.length === 0 ? (
              <AppText variant="body" color={colors.textMuted}>
                Ninguém foi acionado neste período.
              </AppText>
            ) : (
              <Card style={{ gap: spacing.md }}>
                {data.distribuicao.map((pessoa) => (
                  <View key={pessoa.adminId} style={styles.row} accessible accessibilityLabel={`${pessoa.adminName ?? 'Conta excluída'}: ${pessoa.total}`}>
                    <Avatar name={pessoa.adminName ?? undefined} size={28} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <AppText variant="label" numberOfLines={1}>
                        {pessoa.adminName ?? 'Conta excluída'}
                      </AppText>
                      <View style={[styles.bar, { width: `${(pessoa.total / maxAcionamentos) * 100}%` }]} />
                    </View>
                    <AppText variant="recordStrong">{pessoa.total}</AppText>
                  </View>
                ))}
              </Card>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function Tile({ icon, label, value, tone }: { icon: IconName; label: string; value: number; tone: string }) {
  return (
    <Card style={styles.tile}>
      <Icon name={icon} size={20} color={tone} />
      <AppText variant="title">{value}</AppText>
      <AppText variant="caption" color={colors.textMuted}>
        {label}
      </AppText>
    </Card>
  );
}

function formatHours(hours: number | null): string {
  if (hours === null) return '—';
  if (hours < 24) return `${Math.round(hours)} h`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? 'dia' : 'dias'}`;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.xl, gap: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { flexBasis: '46%', flexGrow: 1, gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bar: { height: 6, borderRadius: radius.pill, backgroundColor: colors.primary, minWidth: 4 },
});
