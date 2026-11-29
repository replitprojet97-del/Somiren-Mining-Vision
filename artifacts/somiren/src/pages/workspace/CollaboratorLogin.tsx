import { useState, type FormEvent } from "react";
import { ArrowLeft, Loader2, LockKeyhole } from "lucide-react";
import { Link, Redirect, useLocation } from "wouter";
import { useWorkspaceAuth } from "@/contexts/WorkspaceAuthContext";
import { useWorkspaceLocale } from "@/lib/workspace-locale";
import { localizeApiMessage } from "@/i18n/api-error-translations";
import heroImg from "@/assets/hero.png";

function localizeLoginError(message: string, lang: "fr" | "en"): string {
  const localized = localizeApiMessage(message, lang);
  const pairs: Record<string, readonly [string, string]> = {
    "Connexion impossible.": ["Connexion impossible.", "Unable to sign in."],
    "Unable to sign in.": ["Connexion impossible.", "Unable to sign in."],
    "Vérification impossible.": ["Vérification impossible.", "Verification failed."],
    "Verification failed.": ["Vérification impossible.", "Verification failed."],
    "Impossible d'annuler la vérification.": ["Impossible d'annuler la vérification.", "Could not cancel verification."],
    "Could not cancel verification.": ["Impossible d'annuler la vérification.", "Could not cancel verification."],
    "Connexion impossible. Vérifiez votre connexion réseau et réessayez.": ["Connexion impossible. Vérifiez votre connexion réseau et réessayez.", "Unable to connect. Check your connection and try again."],
    "Unable to connect. Check your connection and try again.": ["Connexion impossible. Vérifiez votre connexion réseau et réessayez.", "Unable to connect. Check your connection and try again."],
    "Cette tentative de connexion a été annulée.": ["Cette tentative de connexion a été annulée.", "This sign-in attempt was cancelled."],
    "This sign-in attempt was cancelled.": ["Cette tentative de connexion a été annulée.", "This sign-in attempt was cancelled."],
    "Cette vérification a été annulée.": ["Cette vérification a été annulée.", "This verification was cancelled."],
    "This verification was cancelled.": ["Cette vérification a été annulée.", "This verification was cancelled."],
    "Cette annulation a été remplacée par une action plus récente.": ["Cette annulation a été remplacée par une action plus récente.", "This cancellation was superseded by a newer action."],
    "This cancellation was superseded by a newer action.": ["Cette annulation a été remplacée par une action plus récente.", "This cancellation was superseded by a newer action."],
    "Cette déconnexion a été remplacée par une action plus récente.": ["Cette déconnexion a été remplacée par une action plus récente.", "This sign-out was superseded by a newer action."],
    "This sign-out was superseded by a newer action.": ["Cette déconnexion a été remplacée par une action plus récente.", "This sign-out was superseded by a newer action."],
  };
  const pair = pairs[message];
  return pair ? pair[lang === "en" ? 1 : 0] : localized;
}

export default function CollaboratorLogin() {
  const { profile, isLoading, login, verifyTwoFactor, cancelTwoFactor } = useWorkspaceAuth();
  const { lang, setLang, w } = useWorkspaceLocale();
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [retryLogin, setRetryLogin] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!isLoading && profile) return <Redirect to="/espace-collaborateur" />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setRetryLogin(false);
    setSubmitting(true);
    try {
      const result = await login(email, password);
      if (result.requiresTwoFactor) {
        setPassword("");
        setCode("");
        setTwoFactorRequired(true);
      } else {
        setPassword("");
        setLocation("/espace-collaborateur");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : w("Connexion impossible.", "Unable to sign in."));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerify(event: FormEvent) {
    event.preventDefault();
    setError("");
    setRetryLogin(false);
    setSubmitting(true);
    try {
      await verifyTwoFactor(code.trim());
      setCode("");
      setLocation("/espace-collaborateur");
    } catch (caught) {
      const status = (caught as { status?: number })?.status;
      const message = caught instanceof Error ? caught.message : w("Vérification impossible.", "Verification failed.");
      const translatedMessage = localizeApiMessage(message, lang);
      const challengeExpiredOrLimited =
        status === 410 ||
        status === 429 ||
        /expir|rate.?limit|too many (?:requests|verification|incorrect|failed|sign-in)|trop de requêtes|trop de codes|limite de tentatives/i.test(`${message} ${translatedMessage}`);
      if (challengeExpiredOrLimited) {
        try {
          await cancelTwoFactor();
        } catch {
          // The challenge is still cleared locally; the backend cookie also expires on its own.
        }
        setTwoFactorRequired(false);
        setPassword("");
        setCode("");
        setError(message);
        setRetryLogin(true);
      } else {
        setError(message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBackToPassword() {
    setError("");
    setRetryLogin(false);
    setSubmitting(true);
    try {
      await cancelTwoFactor();
      setTwoFactorRequired(false);
      setCode("");
    } catch (caught) {
      setTwoFactorRequired(false);
      setCode("");
      setError(caught instanceof Error ? caught.message : w("Impossible d'annuler la vérification.", "Could not cancel verification."));
    } finally {
      setSubmitting(false);
    }
  }

  const errorBox = error && (
    <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive">
      {localizeLoginError(error, lang)}{retryLogin ? ` ${w("Veuillez recommencer la connexion.", "Please start the sign-in process again.")}` : ""}
    </p>
  );
  const inputClass = "h-12 w-full rounded-md border border-input bg-card px-4 text-foreground outline-none transition-colors focus:border-malachite focus:ring-2 focus:ring-malachite/20";
  const labelClass = "mb-2 block text-[13px] font-semibold text-foreground/80";
  const submitClass = "flex h-12 w-full items-center justify-center gap-2 rounded-md bg-malachite font-bold text-limestone transition-colors hover:bg-malachite-deep disabled:opacity-50";

  return (
    <main className="grid min-h-[100dvh] bg-limestone lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-malachite-deep text-limestone lg:flex lg:flex-col lg:justify-between lg:p-12">
        <img src={heroImg} alt="" className="sm-login-hero-image absolute inset-0 h-full w-full object-cover opacity-35" draggable={false} />
        <div className="absolute inset-0 bg-gradient-to-b from-malachite-deep/70 via-malachite-deep/40 to-malachite-deep" />
        <Link href="/" className="relative flex items-center gap-3 text-limestone">
          <span className="grid h-10 w-10 place-items-center rounded-md bg-malachite"><img src="/logo.svg" alt="" className="h-6 w-6" /></span>
          <span className="font-serif text-2xl font-semibold">SOMIREN S.A.</span>
        </Link>
        <div className="relative max-w-md">
          <span className="sm-eyebrow sm-light">{w("Accès confidentiel", "Confidential access")}</span>
          <p className="sm-display mt-5 text-5xl">{w("Espace Collaborateur", "Collaborator workspace")}</p>
          <p className="mt-5 text-limestone/75">{w("Connexion réservée aux comptes créés par la Direction.", "Sign-in is limited to accounts created by Management.")}</p>
        </div>
      </aside>

      <section className="relative flex items-center justify-center px-4 py-20 sm:px-8">
        <div className="absolute right-4 top-4 flex items-center gap-1 rounded-md border border-border bg-card p-1" role="group" aria-label={w("Choisir la langue", "Choose language")}>
          {(["fr", "en"] as const).map(language => (
            <button
              key={language}
              type="button"
              onClick={() => setLang(language)}
              aria-pressed={lang === language}
              aria-label={language === "fr" ? w("Afficher en français", "Display in French") : w("Afficher en anglais", "Display in English")}
              className={`min-h-9 rounded px-3 font-mono text-xs font-semibold transition-colors ${lang === language ? "bg-malachite text-limestone" : "text-foreground/60 hover:text-foreground"}`}
            >
              {language.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="w-full max-w-[420px]">
          <Link
            href="/"
            data-testid="link-back-home"
            className="group mb-8 inline-flex min-h-10 items-center gap-2 rounded-md border border-border/80 bg-card/70 px-3 text-sm font-semibold text-foreground/75 shadow-sm transition-colors hover:border-malachite/30 hover:bg-card hover:text-malachite focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-malachite/30"
          >
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
            {w("Retour à l’accueil", "Back to home")}
          </Link>
          <Link href="/" className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-md bg-malachite"><img src="/logo.svg" alt="Somiren" className="h-6 w-6" /></span>
            <span className="font-serif text-xl font-semibold text-foreground">SOMIREN S.A.</span>
          </Link>
          <div className="mb-8">
            <div className="mb-3 flex items-center gap-2">
              <span className={`h-1.5 w-8 rounded-full ${twoFactorRequired ? "bg-malachite/30" : "bg-ochre"}`} />
              <span className={`h-1.5 w-8 rounded-full ${twoFactorRequired ? "bg-ochre" : "bg-malachite/15"}`} />
            </div>
            <p className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-ochre-ink">{w("Accès confidentiel", "Confidential access")}</p>
            <h1 className="sm-display text-4xl text-foreground">
              {twoFactorRequired ? w("Vérification de sécurité", "Security verification") : w("Espace Collaborateur", "Collaborator workspace")}
            </h1>
            <p data-testid="text-login-guidance" className="mt-3 text-[15px] text-muted-foreground">
              {twoFactorRequired
                ? w("Saisissez le code de votre application ou un code de secours.", "Enter a code from your authenticator app or a recovery code.")
                : w("Renseignez l’adresse e-mail et le mot de passe de votre compte pour continuer.", "Enter the email address and password for your account to continue.")}
            </p>
            {!twoFactorRequired && (
              <p data-testid="text-login-access-policy" className="mt-2 text-xs text-muted-foreground lg:hidden">
                {w("Connexion réservée aux comptes créés par la Direction.", "Sign-in is limited to accounts created by Management.")}
              </p>
            )}
          </div>
          {twoFactorRequired ? (
            <form onSubmit={handleVerify} className="space-y-5">
              <div>
                <label htmlFor="collaborator-two-factor-code" className={labelClass}>
                  {w("Code d'authentification ou code de secours", "Authenticator code or recovery code")}
                </label>
                <input
                  id="collaborator-two-factor-code"
                  type="text"
                  inputMode="text"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  className={`${inputClass} text-center font-mono text-lg tracking-[0.3em]`}
                />
                <p className="mt-2 text-xs text-muted-foreground">{w("Les codes de secours ne peuvent être utilisés qu'une seule fois.", "Recovery codes can only be used once.")}</p>
              </div>
              {errorBox}
              <button type="submit" disabled={submitting || isLoading || !code.trim()} className={submitClass}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
                {w("Vérifier et se connecter", "Verify and sign in")}
              </button>
              <button
                type="button"
                onClick={() => void handleBackToPassword()}
                disabled={submitting}
                className="w-full py-2 text-sm font-semibold text-malachite underline underline-offset-4 transition-colors hover:text-malachite-deep disabled:opacity-50"
              >
                {w("Retour au mot de passe", "Back to password")}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="collaborator-email" className={labelClass}>{w("Adresse e-mail", "Email address")}</label>
                <input id="collaborator-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="collaborator-password" className={labelClass}>{w("Mot de passe", "Password")}</label>
                <input id="collaborator-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className={inputClass} />
              </div>
              {errorBox}
              <button type="submit" disabled={submitting || isLoading} className={submitClass}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
                {w("Se connecter", "Sign in")}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
