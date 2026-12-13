import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import type { CasoAberto } from '@/application/services/CasoService';
import { Icon } from '@/presentation/components/Icon';
import { ListSkeleton } from '@/presentation/components/ListSkeleton';
import { AppText, Avatar, EmptyState, FormError } from '@/presentation/components/ui';
import { formatWaiting } from '@/presentation/format';
import { useFocusedQuery } from '@/presentation/hooks/useFocusedQuery';
import { useCurrentUser, useServices } from '@/presentation/providers/AppProviders';
import { colors, radius, shadows, spacing, statusStyles } from '@/presentation/theme';

/**
 * Fila de casos abertos (RF0021): denúncias que ainda não viraram resgate,
 * da que espera há mais tempo para a mais nova, com o total no topo.
 */
export default function CasosScreen() {
  const { casos } = useServices();
  const actor = useCurrentUser();
  const router = useRouter();

  const query = useCallback(() => casos.openQueue(actor), [casos, actor]);
  const { data, error, loading, reload } = useFocusedQuery(query);

  return (
    <FlatList
      style={styles.container}
      data={data ?? []}
      keyExtractor={(item) => item.animal.id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <View style={{ gap: spacing.sm }}>
          <FormError message={error} />
          {data && (
            <View style={styles.counter}>
              <AppText variant="display" color={statusStyles.denunciado.text}>
                {data.length}
              </AppText>
              <AppText variant="body" color={colors.textSoft}>
                {data.length === 1 ? 'caso aberto' : 'casos abertos'}
              </AppText>
            </View>
          )}
        </View>
      }
      refreshControl={<RefreshControl refreshing={loading && data !== null} onRefresh={reload} tintColor={colors.primary} />}
      renderItem={({ item }) => (
        <CasoCard caso={item} onPress={() => router.push({ pathname: '/animals/[id]', params: { id: item.animal.id } })} />
      )}
      ListEmptyComponent={
        loading ? <ListSkeleton /> : <EmptyState title="Nenhum caso aberto" message="Toda denúncia já teve resgate." />
      }
    />
  );
}

function CasoCard({ caso, onPress }: { caso: CasoAberto; onPress: () => void }) {
  const { animal, responsavel } = caso;
  const waiting = formatWaiting(animal.createdAt);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${animal.name}, denunciado ${waiting}. ${responsavel ? `Com ${responsavel.adminName ?? 'alguém da equipe'}` : 'Ninguém acionado'}`}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.photo}>
        {animal.photoUri ? (
          <Image source={{ uri: animal.photoUri }} contentFit="cover" style={StyleSheet.absoluteFill} />
        ) : (
          <Icon name="paw" size={24} color={colors.textMuted} />
        )}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="subheading" numberOfLines={1}>
          {animal.name}
        </AppText>
        <View style={styles.row}>
          <Icon name="clock" size={14} color={colors.textMuted} />
          <AppText variant="caption" color={colors.textMuted}>
            Denunciado {waiting}
          </AppText>
        </View>
        <View style={styles.row}>
          {responsavel ? (
            <>
              <Avatar name={responsavel.adminName ?? undefined} uri={responsavel.adminAvatar} size={20} />
              <AppText variant="caption" color={colors.textSoft} numberOfLines={1} style={{ flex: 1 }}>
                {responsavel.adminName ?? 'Conta excluída'}
              </AppText>
            </>
          ) : (
            <AppText variant="caption" color={statusStyles.denunciado.text}>
              Ninguém acionado
            </AppText>
          )}
        </View>
      </View>
      <Icon name="chevronRight" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  list: { padding: spacing.xl, gap: spacing.md },
  counter: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  photo: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
