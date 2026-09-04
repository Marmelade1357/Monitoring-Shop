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
import { api, errorMessage } from "@/lib/api";
import { AuthLayout } from "@/features/auth/auth-layout";

type Mode = "login" | "register" | "registered";

export default function LoginPage() {
  const { user } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState<Mode>("login");

  if (user) {
    const from = (location.state as { from?: { pathname: string; search: string } } | null)?.from;
    return <Navigate to={from ? `${from.pathname}${from.search}` : "/"} replace />;
  }

  return (
    <AuthLayout>
      {mode === "login" && <LoginForm onRegister={() => setMode("register")} />}
      {mode === "register" && <RegisterForm onDone={() => setMode("registered")} onBack={() => setMode("login")} />}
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

  const serverError = mutation.error ? errorMessage(mutation.error, "Anmeldung fehlgeschlagen.") : null;

  return (
    <Card>
      <form
        onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
        noValidate
        className="flex flex-col gap-(--card-spacing)"
      >
        <CardHeader>
          <CardTitle className="text-xl">Anmelden</CardTitle>
          <CardDescription>Mit deinem persönlichen Konto.</CardDescription>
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
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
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
                    autoComplete="current-password"
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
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
            Anmelden
          </Button>
          <Button type="button" variant="ghost" className="h-10 w-full" onClick={onRegister}>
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
  .refine((v) => v.password === v.confirm, { message: "Passwörter stimmen nicht überein.", path: ["confirm"] });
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
      const msg = errorMessage(err, "Registrierung fehlgeschlagen.");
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
          <CardTitle className="text-xl">Konto registrieren</CardTitle>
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
                    autoComplete="name"
                    placeholder="Vor- und Nachname"
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldDescription>So erscheinst du im Team und in der Aufschlüsselung.</FieldDescription>
                  <FieldError errors={[fieldState.error]} />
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
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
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
                    autoComplete="new-password"
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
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
                    autoComplete="new-password"
                    className="h-10"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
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
            Konto anlegen
          </Button>
          <Button type="button" variant="ghost" className="h-10 w-full" onClick={onBack}>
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
        <CardTitle className="text-xl">Fast geschafft</CardTitle>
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
