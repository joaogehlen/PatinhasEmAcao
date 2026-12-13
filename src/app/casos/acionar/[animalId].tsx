import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/presentation/components/Icon';
import { ListSkeleton } from '@/presentation/components/ListSkeleton';
import { AppText, Avatar, Button, FormError, TextField } from '@/presentation/components/ui';
import { describeError } from '@/presentation/format';
import { useFocusedQuery } from '@/presentation/hooks/useFocusedQuery';
import { useCurrentUser, useServices } from '@/presentation/providers/AppProviders';
import { colors, radius, spacing } from '@/presentation/theme';

/** Escolhe quem da equipe vai atender o caso (RF0022). A pessoa recebe aviso. */
export default function AcionarScreen() {
  const { animalId } = useLocalSearchParams<{ animalId: string }>();
  const { casos, users } = useServices();
  const actor = useCurrentUser();
  const router = useRouter();

  const query = useCallback(() => users.list(actor, { role: 'admin' }), [users, actor]);
  const { data: equipe, error: loadError, loading } = useFocusedQuery(query);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!selected) return setError('Escolha quem vai atender.');
    setSaving(true);
    try {
      await casos.assign(actor, animalId, selected, note);
      router.back();
    } catch (err) {
      setError(describeError(err).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <FormError message={error ?? loadError} />
      {loading && !equipe ? (
        <ListSkeleton />
      ) : (
        <View style={styles.group} accessibilityRole="radiogroup">
          {(equipe ?? []).map((pessoa) => {
            const isSelected = pessoa.id === selected;
            return (
              <Pressable
                key={pessoa.id}
                onPress={() => setSelected(pessoa.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                style={[styles.option, isSelected && styles.optionSelected]}
              >
                <Avatar name={pessoa.name} uri={pessoa.avatarUrl} size={36} />
                <AppText variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
                  {pessoa.id === actor.id ? `${pessoa.name} (você)` : pessoa.name}
                </AppText>
                {isSelected && <Icon name="check" size={20} color={colors.primary} />}
              </Pressable>
            );
          })}
        </View>
      )}
      <TextField
        label="Observação (opcional)"
        value={note}
        onChangeText={setNote}
        placeholder="Ex.: animal ferido, levar caixa de transporte"
        maxLength={300}
        multiline
      />
      <Button title="Acionar" icon="volunteer" onPress={submit} loading={saving} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.xl, gap: spacing.lg },
  group: { gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
});
