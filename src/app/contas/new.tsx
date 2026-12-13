import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { GASTO_CATEGORIES, GASTO_CATEGORY_LABELS, type GastoCategory } from '@/domain/entities/Gasto';
import { AppText, Button, ChipSelect, FormError, TextField } from '@/presentation/components/ui';
import { describeError, parseDateBR, parseMoney, todayBR } from '@/presentation/format';
import { useFocusedQuery } from '@/presentation/hooks/useFocusedQuery';
import { useCurrentUser, useServices } from '@/presentation/providers/AppProviders';
import { colors, spacing } from '@/presentation/theme';

/** Lança um gasto da ONG, opcionalmente ligado a uma vaquinha. */
export default function NewGastoScreen() {
  const { gastos, vaquinhas } = useServices();
  const actor = useCurrentUser();
  const router = useRouter();

  const query = useCallback(() => vaquinhas.list(actor).catch(() => []), [vaquinhas, actor]);
  const { data: campanhas } = useFocusedQuery(query);

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GastoCategory | null>(null);
  const [vaquinhaId, setVaquinhaId] = useState<string | null>(null);
  const [day, setDay] = useState(todayBR());
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await gastos.add(actor, {
        amountCents: parseMoney(amount),
        description,
        category,
        vaquinhaId,
        spentOn: parseDateBR(day),
      });
      router.back();
    } catch (err) {
      const described = describeError(err);
      setError(Object.keys(described.fieldErrors).length > 0 ? null : described.message);
      setFieldErrors(described.fieldErrors);
    } finally {
      setSaving(false);
    }
  }

  const campanhaIds = (campanhas ?? []).map((v) => v.id);
  const campanhaLabels = Object.fromEntries((campanhas ?? []).map((v) => [v.id, v.title]));

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <FormError message={error} />
      <TextField
        label="Valor (R$)"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="120,00"
        error={fieldErrors.amountCents}
      />
      <TextField
        label="Descrição"
        value={description}
        onChangeText={setDescription}
        placeholder="Consulta e vacina da Paçoca"
        maxLength={200}
        error={fieldErrors.description}
      />
      <ChipSelect
        label="Categoria"
        options={GASTO_CATEGORIES}
        labels={GASTO_CATEGORY_LABELS}
        value={category}
        onChange={setCategory}
        error={fieldErrors.category}
      />
      <TextField
        label="Data"
        value={day}
        onChangeText={setDay}
        keyboardType="numbers-and-punctuation"
        placeholder="dd/mm/aaaa"
        maxLength={10}
        error={fieldErrors.spentOn}
      />
      {campanhaIds.length > 0 && (
        <>
          <ChipSelect
            label="Pago com a vaquinha (opcional)"
            options={campanhaIds}
            labels={campanhaLabels}
            value={vaquinhaId}
            onChange={setVaquinhaId}
            allowClear
            scroll
          />
          <AppText variant="caption" color={colors.textMuted}>
            O gasto aparece na página da vaquinha, em "Como foi usado".
          </AppText>
        </>
      )}
      <Button title="Lançar gasto" icon="add" onPress={submit} loading={saving} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.xl, gap: spacing.lg },
});
