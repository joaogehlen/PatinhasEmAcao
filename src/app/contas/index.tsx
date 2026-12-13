import { Stack, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { GASTO_CATEGORY_LABELS, type Gasto, type MesContas } from '@/domain/entities/Gasto';
import { Icon } from '@/presentation/components/Icon';
import { ListSkeleton } from '@/presentation/components/ListSkeleton';
import { AppText, Card, FormError, IconButton, SectionHeader } from '@/presentation/components/ui';
import { describeError, formatDay, formatMoney, formatMonth } from '@/presentation/format';
import { useFocusedQuery } from '@/presentation/hooks/useFocusedQuery';
import { useAuth, useCurrentUser, useServices } from '@/presentation/providers/AppProviders';
import { colors, radius, rules, spacing } from '@/presentation/theme';

/**
 * Prestação de contas (RF0015, RF0023): o que entrou nas vaquinhas e o que a
 * ONG gastou, mês a mês. Sem número de exemplo: sem lançamento, a tela diz que
 * não há lançamento.
 */
export default function ContasScreen() {
  const { gastos } = useServices();
  const { can } = useAuth();
  const actor = useCurrentUser();
  const router = useRouter();
  const canManage = can('contas:manage');
  const [removingId, setRemovingId] = useState<string | null>(null);

  const query = useCallback(async () => {
    const [months, list] = await Promise.all([gastos.monthly(actor), gastos.list(actor)]);
    return { months, list };
  }, [gastos, actor]);
  const { data, error, loading, reload } = useFocusedQuery(query);

  function confirmRemove(gasto: Gasto) {
    Alert.alert('Remover gasto', `Remover ${formatMoney(gasto.amountCents)} de ${formatDay(gasto.spentOn)}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: async () => {
          setRemovingId(gasto.id);
          try {
            await gastos.remove(actor, gasto.id);
            await reload();
          } catch (err) {
            Alert.alert('Não foi possível remover', describeError(err).message);
          } finally {
            setRemovingId(null);
          }
        },
      },
    ]);
  }

  const current = data?.months.at(-1);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.body}
      refreshControl={<RefreshControl refreshing={loading && data !== null} onRefresh={reload} tintColor={colors.primary} />}
    >
      {canManage && (
        <Stack.Screen
          options={{
            headerRight: () => (
              <IconButton icon="add" accessibilityLabel="Lançar gasto" onPress={() => router.push('/contas/new')} />
            ),
          }}
        />
      )}
      <FormError message={error} />
      {!data ? (
        loading && <ListSkeleton />
      ) : (
        <>
          {current && <MonthSummary month={current} />}

          <View style={styles.section}>
            <SectionHeader title="Últimos 12 meses" icon="calendar" />
            <MonthBars months={data.months} />
          </View>

          <View style={styles.section}>
            <SectionHeader title="Gastos" icon="list" />
            {data.list.length === 0 ? (
              <AppText variant="body" color={colors.textMuted}>
                A ONG ainda não lançou gastos.
              </AppText>
            ) : (
              <Card>
                {data.list.map((gasto, index) => (
                  <View
                    key={gasto.id}
                    style={[styles.gasto, index > 0 && styles.divider, removingId === gasto.id && { opacity: 0.4 }]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="bodyStrong">− {formatMoney(gasto.amountCents)}</AppText>
                      <AppText variant="body" color={colors.textSoft}>
                        {gasto.description}
                      </AppText>
                      <AppText variant="caption" color={colors.textMuted}>
                        {GASTO_CATEGORY_LABELS[gasto.category]} · {formatDay(gasto.spentOn)}
                      </AppText>
                    </View>
                    {canManage && (
                      <Pressable
                        onPress={() => confirmRemove(gasto)}
                        disabled={removingId !== null}
                        accessibilityRole="button"
                        accessibilityLabel={`Remover gasto de ${formatMoney(gasto.amountCents)}`}
                        style={({ pressed }) => [styles.remove, pressed && { backgroundColor: colors.surfaceAlt }]}
                      >
                        <Icon name="trash" size={18} color={colors.textMuted} />
                      </Pressable>
                    )}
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

function MonthSummary({ month }: { month: MesContas }) {
  const saldo = month.entradasCents - month.gastosCents;
  return (
    <Card style={{ gap: spacing.md }}>
      <AppText variant="overline" color={colors.textMuted}>
        Este mês · {formatMonth(month.mes)}
      </AppText>
      <View style={styles.summaryRow}>
        <Figure label="Entrou" value={formatMoney(month.entradasCents)} color={colors.primary} />
        <Figure label="Gastou" value={formatMoney(month.gastosCents)} color={colors.secondary} />
        <Figure label="Saldo" value={formatMoney(saldo)} color={saldo < 0 ? colors.danger : colors.text} />
      </View>
    </Card>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText variant="caption" color={colors.textMuted}>
        {label}
      </AppText>
      <AppText variant="subheading" color={color} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </AppText>
    </View>
  );
}

/** Duas barras por mês, proporcionais ao maior valor do período. */
function MonthBars({ months }: { months: MesContas[] }) {
  const max = Math.max(1, ...months.flatMap((m) => [m.entradasCents, m.gastosCents]));
  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={styles.legend}>
        <Legend color={colors.primary} label="Entradas" />
        <Legend color={colors.secondary} label="Gastos" />
      </View>
      {[...months].reverse().map((month) => (
        <View
          key={month.mes}
          style={styles.barRow}
          accessible
          accessibilityLabel={`${formatMonth(month.mes)}: entrou ${formatMoney(month.entradasCents)}, gastou ${formatMoney(month.gastosCents)}`}
        >
          <AppText variant="record" color={colors.textMuted} style={styles.barLabel}>
            {formatMonth(month.mes)}
          </AppText>
          <View style={{ flex: 1, gap: 3 }}>
            <View style={[styles.bar, { width: `${(month.entradasCents / max) * 100}%`, backgroundColor: colors.primary }]} />
            <View style={[styles.bar, { width: `${(month.gastosCents / max) * 100}%`, backgroundColor: colors.secondary }]} />
          </View>
        </View>
      ))}
    </Card>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <AppText variant="caption" color={colors.textSoft}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.xl, gap: spacing.xl },
  section: { gap: spacing.md },
  summaryRow: { flexDirection: 'row', gap: spacing.md },
  legend: { flexDirection: 'row', gap: spacing.lg, marginBottom: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  barLabel: { width: 52 },
  bar: { height: 6, borderRadius: radius.pill, minWidth: 2 },
  gasto: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: rules.hair, borderTopColor: colors.border },
  remove: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
