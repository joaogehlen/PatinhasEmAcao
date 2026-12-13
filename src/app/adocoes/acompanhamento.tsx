import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import {
  CONTATO_OUTCOME_LABELS,
  CONTATO_OUTCOMES,
  isContatoDue,
  type ContatoOutcome,
  type ContatoPosAdocao,
} from '@/domain/entities/ContatoPosAdocao';
import { Icon } from '@/presentation/components/Icon';
import { ListSkeleton } from '@/presentation/components/ListSkeleton';
import { AppText, Button, ChipSelect, EmptyState, FormError, TextField } from '@/presentation/components/ui';
import { describeError, formatDay, parseDateBR, todayBR } from '@/presentation/format';
import { useFocusedQuery } from '@/presentation/hooks/useFocusedQuery';
import { useCurrentUser, useServices } from '@/presentation/providers/AppProviders';
import { colors, radius, shadows, spacing, statusStyles } from '@/presentation/theme';

/**
 * Acompanhamento pós-adoção (RF0020): os contatos combinados com quem adotou,
 * 2, 7 e 14 dias depois da aprovação. Os vencidos ficam marcados.
 */
export default function AcompanhamentoScreen() {
  const { posAdocao } = useServices();
  const actor = useCurrentUser();
  const query = useCallback(() => posAdocao.pending(actor), [posAdocao, actor]);
  const { data, error, loading, reload } = useFocusedQuery(query);
  const [openId, setOpenId] = useState<string | null>(null);
  const today = parseDateBR(todayBR());
  const due = (data ?? []).filter((c) => isContatoDue(c, today)).length;

  return (
    <FlatList
      style={styles.container}
      data={data ?? []}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <View style={{ gap: spacing.sm }}>
          <FormError message={error} />
          {data && data.length > 0 && (
            <AppText variant="label" color={due > 0 ? statusStyles.denunciado.text : colors.textMuted}>
              {due > 0 ? `${due} ${due === 1 ? 'contato para hoje ou atrasado' : 'contatos para hoje ou atrasados'}` : 'Nenhum contato atrasado'}
            </AppText>
          )}
        </View>
      }
      refreshControl={<RefreshControl refreshing={loading && data !== null} onRefresh={reload} tintColor={colors.primary} />}
      renderItem={({ item }) => (
        <ContatoCard
          contato={item}
          due={isContatoDue(item, today)}
          open={openId === item.id}
          onToggle={() => setOpenId(openId === item.id ? null : item.id)}
          onSaved={() => {
            setOpenId(null);
            void reload();
          }}
        />
      )}
      ListEmptyComponent={
        loading ? (
          <ListSkeleton />
        ) : (
          <EmptyState title="Nenhum contato pendente" message="Os lembretes aparecem aqui quando um pedido de adoção é aprovado." />
        )
      }
    />
  );
}

function ContatoCard({
  contato,
  due,
  open,
  onToggle,
  onSaved,
}: {
  contato: ContatoPosAdocao;
  due: boolean;
  open: boolean;
  onToggle: () => void;
  onSaved: () => void;
}) {
  const { posAdocao } = useServices();
  const actor = useCurrentUser();
  const router = useRouter();
  const [outcome, setOutcome] = useState<ContatoOutcome | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const phone = contato.requesterPhone;

  async function save() {
    setSaving(true);
    try {
      await posAdocao.register(actor, contato.id, outcome, note);
      onSaved();
    } catch (err) {
      Alert.alert('Não foi possível registrar', describeError(err).message);
    } finally {
      setSaving(false);
    }
  }

  function confirmSave() {
    if (outcome !== 'devolvido') return void save();
    Alert.alert('Registrar devolução', `${contato.animalName ?? 'O animal'} volta para "Disponível para adoção". Confirmar?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmar', style: 'destructive', onPress: () => void save() },
    ]);
  }

  return (
    <View style={[styles.card, due && styles.cardDue]}>
      <Pressable
        onPress={() => router.push({ pathname: '/adocoes/[id]', params: { id: contato.adocaoId } })}
        accessibilityRole="button"
        accessibilityLabel={`Adoção de ${contato.animalName ?? 'animal'} por ${contato.requesterName ?? 'conta excluída'}. Abrir pedido`}
        style={styles.header}
      >
        <View style={styles.photo}>
          {contato.animalPhoto ? (
            <Image source={{ uri: contato.animalPhoto }} contentFit="cover" style={StyleSheet.absoluteFill} />
          ) : (
            <Icon name="paw" size={22} color={colors.textMuted} />
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="subheading" numberOfLines={1}>
            {contato.animalName ?? 'Animal removido'}
          </AppText>
          <AppText variant="caption" color={colors.textSoft} numberOfLines={1}>
            com {contato.requesterName ?? 'conta excluída'}
          </AppText>
          <AppText variant="caption" color={due ? statusStyles.denunciado.text : colors.textMuted}>
            {due ? 'Ligar até ' : 'Ligar em '}
            {formatDay(contato.dueOn)}
          </AppText>
        </View>
        <Icon name="chevronRight" size={16} color={colors.textMuted} />
      </Pressable>

      <View style={styles.actions}>
        {phone && (
          <>
            <Button title="Ligar" icon="phone" variant="outline" onPress={() => Linking.openURL(`tel:${phone}`)} style={{ flex: 1 }} />
            <Button
              title="WhatsApp"
              icon="mail"
              variant="outline"
              onPress={() => Linking.openURL(`https://wa.me/55${phone}`)}
              style={{ flex: 1 }}
            />
          </>
        )}
        <Button title={open ? 'Fechar' : 'Registrar'} icon={open ? 'close' : 'check'} onPress={onToggle} style={{ flex: 1 }} />
      </View>

      {open && (
        <View style={{ gap: spacing.md }}>
          <ChipSelect label="Como foi o contato" options={CONTATO_OUTCOMES} labels={CONTATO_OUTCOME_LABELS} value={outcome} onChange={setOutcome} />
          <TextField label="Observação (opcional)" value={note} onChangeText={setNote} maxLength={500} multiline />
          <Button title="Salvar contato" onPress={confirmSave} loading={saving} disabled={outcome === null} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.xl, gap: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md, ...shadows.card },
  cardDue: { borderWidth: 1.5, borderColor: statusStyles.denunciado.text },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photo: {
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
