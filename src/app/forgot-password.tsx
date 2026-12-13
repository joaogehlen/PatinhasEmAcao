import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet } from 'react-native';

import { AppText, Button, FormError, PasswordField, TextField } from '@/presentation/components/ui';
import { describeError } from '@/presentation/format';
import { useServices } from '@/presentation/providers/AppProviders';
import { colors, spacing } from '@/presentation/theme';

/**
 * Esqueci minha senha, em dois passos: o e-mail recebe um código, e o código
 * troca a senha aqui mesmo. No Expo Go o link do e-mail não volta para o app,
 * por isso o código. Deu certo, a pessoa entra: a sessão nova tira esta tela
 * da pilha sozinha.
 */
export default function ForgotPasswordScreen() {
  const { auth } = useServices();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function run(action: () => Promise<void>) {
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      await action();
    } catch (err) {
      const described = describeError(err);
      setError(Object.keys(described.fieldErrors).length > 0 ? null : described.message);
      setFieldErrors(described.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  }

  const sendCode = () =>
    run(async () => {
      await auth.requestPasswordReset({ email });
      setSent(true);
    });

  const reset = () => run(() => auth.resetPassword({ email, code, password }));

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <AppText variant="title">Esqueci minha senha</AppText>
        <AppText variant="body" color={colors.textMuted} style={styles.hint}>
          {sent
            ? `Se ${email.trim()} tem conta, enviamos um código para ele. Confira também o spam.`
            : 'Informe o e-mail da sua conta. Vamos enviar um código para você criar uma senha nova.'}
        </AppText>

        <FormError message={error} />
        <TextField
          label="E-mail"
          icon="mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          editable={!sent}
          error={fieldErrors.email}
        />

        {!sent ? (
          <Button title="Enviar código" icon="mail" onPress={sendCode} loading={submitting} />
        ) : (
          <>
            <TextField
              label="Código do e-mail"
              icon="key"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              maxLength={10}
              error={fieldErrors.code}
            />
            <PasswordField
              label="Senha nova"
              placeholder="Mínimo de 6 caracteres"
              value={password}
              onChangeText={setPassword}
              autoComplete="new-password"
              onSubmitEditing={reset}
              error={fieldErrors.password}
            />
            <Button title="Trocar senha e entrar" icon="check" onPress={reset} loading={submitting} />
            <Pressable
              onPress={() => setSent(false)}
              accessibilityRole="button"
              hitSlop={10}
              style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}
            >
              <AppText variant="body" color={colors.textMuted}>
                Não chegou? Enviar de novo
              </AppText>
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.xl, paddingTop: spacing.sm, paddingBottom: 48, gap: spacing.xs },
  hint: { marginTop: spacing.xs, marginBottom: spacing.lg },
  link: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', marginTop: spacing.sm },
});
