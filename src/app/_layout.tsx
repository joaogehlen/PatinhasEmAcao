import {
  Archivo_400Regular,
  Archivo_600SemiBold,
  Archivo_700Bold,
  Archivo_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/archivo';
import { ChivoMono_400Regular, ChivoMono_700Bold } from '@expo-google-fonts/chivo-mono';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { startPendingReportsSync } from '@/infrastructure/pendingReports';
import { AppProviders, useAuth } from '@/presentation/providers/AppProviders';
import { colors, fonts } from '@/presentation/theme';

// Mantém a splash até fontes, banco e sessão estarem prontos.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Archivo_400Regular,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
    ChivoMono_400Regular,
    ChivoMono_700Bold,
  });

  if (!fontsLoaded && !fontError) return null;

  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}

function RootNavigator() {
  const { user, isLoading, can } = useAuth();

  useEffect(() => {
    if (!isLoading) void SplashScreen.hideAsync();
  }, [isLoading]);

  // Envia denúncias feitas sem internet. Espera a sessão, que o insert exige.
  useEffect(() => (isLoading ? undefined : startPendingReportsSync()), [isLoading]);

  if (isLoading) return null;

  const isLoggedIn = user !== null;
  const isGuest = user?.isGuest ?? false;

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerTintColor: colors.text,
          headerTitleStyle: { fontFamily: fonts.bold, color: colors.text },
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        {/* O convidado também alcança estas telas: é por elas que ele vira
            uma conta de verdade sem perder as denúncias que já fez. */}
        <Stack.Protected guard={!isLoggedIn || isGuest}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
          <Stack.Screen name="sign-up" options={{ title: '' }} />
          <Stack.Screen name="forgot-password" options={{ title: '' }} />
        </Stack.Protected>

        {/* O convidado também tem sessão, então entra aqui: o mapa e a
            denúncia são dele. O que ele não pode fazer some pelas guardas
            de permissão abaixo, não pelo estado de login. */}
        <Stack.Protected guard={isLoggedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="animals/[id]"
            options={{ title: '', headerTransparent: true, headerTintColor: colors.white }}
          />
          <Stack.Screen name="animals/new" options={{ title: 'Registrar animal', presentation: 'modal' }} />

          <Stack.Protected guard={can('animal:update')}>
            <Stack.Screen name="animals/edit/[id]" options={{ title: 'Editar animal' }} />
          </Stack.Protected>

          <Stack.Protected guard={!isGuest}>
            <Stack.Screen name="profile/edit" options={{ title: 'Meus dados' }} />
            <Stack.Screen name="profile/password" options={{ title: 'Alterar senha' }} />
          </Stack.Protected>

          <Stack.Protected guard={can('vaquinha:view')}>
            <Stack.Screen
              name="vaquinhas/[id]"
              options={{ title: '', headerTransparent: true, headerTintColor: colors.white }}
            />
          </Stack.Protected>

          <Stack.Protected guard={can('vaquinha:manage')}>
            <Stack.Screen name="vaquinhas/new" options={{ title: 'Nova vaquinha', presentation: 'modal' }} />
            <Stack.Screen name="vaquinhas/edit/[id]" options={{ title: 'Editar vaquinha' }} />
          </Stack.Protected>

          <Stack.Screen name="avisos" options={{ title: 'Avisos' }} />

          <Stack.Protected guard={can('noticia:view')}>
            <Stack.Screen
              name="noticias/[id]"
              options={{ title: '', headerTransparent: true, headerTintColor: colors.white }}
            />
          </Stack.Protected>

          <Stack.Protected guard={can('noticia:manage')}>
            <Stack.Screen name="noticias/new" options={{ title: 'Nova notícia', presentation: 'modal' }} />
            <Stack.Screen name="noticias/edit/[id]" options={{ title: 'Editar notícia' }} />
          </Stack.Protected>

          <Stack.Protected guard={can('adocao:request') || can('adocao:review')}>
            <Stack.Screen name="adocoes/[id]" options={{ title: 'Pedido de adoção' }} />
          </Stack.Protected>

          <Stack.Protected guard={can('adocao:request')}>
            <Stack.Screen name="adocoes/index" options={{ title: 'Meus pedidos de adoção' }} />
            <Stack.Screen name="adocoes/new/[animalId]" options={{ title: 'Quero adotar', presentation: 'modal' }} />
          </Stack.Protected>

          <Stack.Protected guard={can('adocao:review')}>
            <Stack.Screen name="adocoes/fila" options={{ title: 'Pedidos de adoção' }} />
            <Stack.Screen name="adocoes/acompanhamento" options={{ title: 'Pós-adoção' }} />
          </Stack.Protected>

          <Stack.Protected guard={can('contas:view')}>
            <Stack.Screen name="contas/index" options={{ title: 'Prestação de contas' }} />
          </Stack.Protected>

          <Stack.Protected guard={can('contas:manage')}>
            <Stack.Screen name="contas/new" options={{ title: 'Lançar gasto', presentation: 'modal' }} />
          </Stack.Protected>

          <Stack.Protected guard={can('caso:manage')}>
            <Stack.Screen name="casos/index" options={{ title: 'Casos abertos' }} />
            <Stack.Screen name="painel" options={{ title: 'Painel da ONG' }} />
            <Stack.Screen name="casos/acionar/[animalId]" options={{ title: 'Acionar equipe', presentation: 'modal' }} />
          </Stack.Protected>

          <Stack.Protected guard={can('user:list')}>
            <Stack.Screen name="users/index" options={{ title: 'Usuários' }} />
          </Stack.Protected>

          <Stack.Protected guard={can('user:manage')}>
            <Stack.Screen name="users/new" options={{ title: 'Novo usuário', presentation: 'modal' }} />
            <Stack.Screen name="users/[id]" options={{ title: 'Editar usuário' }} />
          </Stack.Protected>
        </Stack.Protected>
      </Stack>
    </>
  );
}
