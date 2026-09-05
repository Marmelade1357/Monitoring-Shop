import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CircleAlertIcon, MailCheckIcon } from "lucide-react";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { PasswordInput } from "@/components/shared/password-input";
import { useAuth } from "@/hooks/use-auth";
import { api, ApiError, errorMessage } from "@/lib/api";
import { AuthLayout } from "@/features/auth/auth-layout";

type Mode = "login" | "register" | "registered";

export default function LoginPage() {
  const { user } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState<Mode>("login");

  if (user) {
    const from = (location.state as { from?: { pathname: string; search: string; hash?: string } } | null)
      ?.from;
    return <Navigate to={from ? `${from.pathname}${from.search}${from.hash ?? ""}` : "/"} replace />;
  }

  return (
    <AuthLayout>
      {mode === "login" && <LoginForm onRegister={() => setMode("register")} />}
      {mode === "register" && (
        <RegisterForm onDone={() => setMode("registered")} onBack={() => setMode("login")} />
      )}
      {mode === "registered" && <RegisteredCard onBack={() => setMode("login")} />}
    </AuthLayout>
  );
}

/* ---------------------------------------------------------------- Login */

const loginSchema = z.object({
  username: z.string().trim().min(1, "Bitte Benutzernamen eingeben."),
  password: z.string().min(1, "Bitte Passwort eingeben."),
});
type LoginValues = z.infer<typeof loginSchema>;

function LoginForm({ onRegister }: { onRegister: () => void }) {
  const { login } = useAuth();
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  const mutation = useMutation({
    mutationFn: (v: LoginValues) => login(v.username, v.password),
  });

  const serverError = mutation.error
    ? mutation.error instanceof ApiError
      ? errorMessage(mutation.error, "Anmeldung fehlgeschlagen.")
      : "Keine Verbindung zum Server. Prüfe die Verbindung und versuche es erneut. Deine Eingaben bleiben erhalten."
    : null;

  return (
    <Card>
      <form
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        noValidate
        className="flex flex-col gap-(--card-spacing)"
      >
        <CardHeader>
          <CardTitle className="text-2xl" role="heading" aria-level={1}>
            Anmelden
          </CardTitle>
          <CardDescription>Öffne deinen Arbeitsbereich mit deinem persönlichen Konto.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Controller
              control={form.control}
              name="username"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="login-username">Benutzername</FieldLabel>
                  <Input
                    id="login-username"
                    aria-describedby={fieldState.invalid ? "login-username-error" : undefined}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError id="login-username-error" errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="password"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="login-password">Passwort</FieldLabel>
                  <PasswordInput
                    id="login-password"
                    aria-describedby={fieldState.invalid ? "login-password-error" : undefined}
                    autoComplete="current-password"
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError id="login-password-error" errors={[fieldState.error]} />
                </Field>
              )}
            />
            {serverError && (
              <Alert variant="destructive" role="alert">
                <CircleAlertIcon />
                <AlertDescription>{serverError}</AlertDescription>
              </Alert>
            )}
          </FieldGroup>
        </CardContent>
        <CardFooter className="flex-col gap-3">
          <Button type="submit" size="lg" className="h-11 w-full" disabled={mutation.isPending}>
            {mutation.isPending && <Spinner data-icon="inline-start" />}
            {mutation.isPending ? "Wird angemeldet…" : "Anmelden"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-11 w-full"
            disabled={mutation.isPending}
            onClick={onRegister}
          >
            Neu hier? Konto registrieren
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------- Register */

const registerSchema = z
  .object({
    displayName: z.string().trim().min(2, "Bitte deinen Namen eingeben."),
    username: z
      .string()
      .trim()
      .min(3, "Mindestens 3 Zeichen.")
      .regex(/^[a-zA-Z0-9._-]+$/, "Nur Buchstaben, Zahlen, Punkt, Bindestrich und Unterstrich."),
    password: z.string().min(4, "Mindestens 4 Zeichen."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Passwörter stimmen nicht überein.",
    path: ["confirm"],
  });
type RegisterValues = z.infer<typeof registerSchema>;

function RegisterForm({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: "", username: "", password: "", confirm: "" },
  });

  const mutation = useMutation({
    mutationFn: (v: RegisterValues) =>
      api.post("/auth/register", { username: v.username, displayName: v.displayName, password: v.password }),
    onSuccess: onDone,
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? errorMessage(err, "Registrierung fehlgeschlagen.")
          : "Keine Verbindung zum Server. Bitte erneut versuchen. Deine Eingaben bleiben erhalten.";
      if (/benutzername/i.test(msg)) form.setError("username", { message: msg });
      else form.setError("root", { message: msg });
    },
  });

  const rootError = form.formState.errors.root?.message;

  return (
    <Card>
      <form
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        noValidate
        className="flex flex-col gap-(--card-spacing)"
      >
        <CardHeader>
          <CardTitle className="text-2xl" role="heading" aria-level={1}>
            Konto registrieren
          </CardTitle>
          <CardDescription>Ein Admin schaltet dein Konto danach frei.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Controller
              control={form.control}
              name="displayName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="reg-name">Name</FieldLabel>
                  <Input
                    id="reg-name"
                    aria-describedby="reg-name-help reg-name-error"
                    autoComplete="name"
                    placeholder="Vor- und Nachname"
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldDescription id="reg-name-help">
                    So erscheinst du im Team und in der Aufschlüsselung.
                  </FieldDescription>
                  <FieldError id="reg-name-error" errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="username"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="reg-username">Benutzername</FieldLabel>
                  <Input
                    id="reg-username"
                    aria-describedby="reg-username-help reg-username-error"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldDescription id="reg-username-help">
                    Mindestens 3 Zeichen: Buchstaben, Zahlen, Punkt, Bindestrich oder Unterstrich.
                  </FieldDescription>
                  <FieldError id="reg-username-error" errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="password"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="reg-password">Passwort</FieldLabel>
                  <PasswordInput
                    id="reg-password"
                    aria-describedby="reg-password-help reg-password-error"
                    autoComplete="new-password"
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldDescription id="reg-password-help">Mindestens 4 Zeichen.</FieldDescription>
                  <FieldError id="reg-password-error" errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="confirm"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="reg-confirm">Passwort wiederholen</FieldLabel>
                  <PasswordInput
                    id="reg-confirm"
                    aria-describedby={fieldState.invalid ? "reg-confirm-error" : undefined}
                    autoComplete="new-password"
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError id="reg-confirm-error" errors={[fieldState.error]} />
                </Field>
              )}
            />
            {rootError && (
              <Alert variant="destructive" role="alert">
                <CircleAlertIcon />
                <AlertDescription>{rootError}</AlertDescription>
              </Alert>
            )}
          </FieldGroup>
        </CardContent>
        <CardFooter className="flex-col gap-3">
          <Button type="submit" size="lg" className="h-11 w-full" disabled={mutation.isPending}>
            {mutation.isPending && <Spinner data-icon="inline-start" />}
            {mutation.isPending ? "Konto wird angelegt…" : "Konto anlegen"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-11 w-full"
            disabled={mutation.isPending}
            onClick={onBack}
          >
            Zurück zur Anmeldung
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

function RegisteredCard({ onBack }: { onBack: () => void }) {
  return (
    <Card>
      <CardHeader className="items-center text-center">
        <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-success/10 text-success">
          <MailCheckIcon className="size-6" />
        </div>
        <CardTitle className="text-2xl" role="heading" aria-level={1}>
          Freischaltung ausstehend
        </CardTitle>
        <CardDescription className="text-balance">
          Dein Konto ist angelegt und wartet auf die Freischaltung durch den Admin. Danach kannst du dich mit
          Benutzername und Passwort anmelden.
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Button size="lg" className="h-11 w-full" onClick={onBack}>
          Zurück zur Anmeldung
        </Button>
      </CardFooter>
    </Card>
  );
}
