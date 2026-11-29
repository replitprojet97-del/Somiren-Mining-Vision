import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { LanguageProvider, useLang } from "./_shared/LanguageContext";
import { Brand, LanguageMenu } from "./_shared/v2/Chrome";
import "./_shared/v2/theme.css";

function ConnexionContent() {
  const { lang } = useLang();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const english = lang === "en";
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEmail("");
    setPassword("");
    window.location.assign("/sign-in");
  };
  return <div className="somiren-v2">
    <header className="v2-nav">
      <div className="v2-wrap v2-nav-inner">
        <Brand />
        <div className="v2-actions"><LanguageMenu /><a className="v2-inline-link v2-return" href="/"><ArrowLeft size={15} />{english ? "Back to the public site" : "Retour au site public"}</a></div>
      </div>
    </header>
    <main className="v2-login-shell">
      <section className="v2-login-visual">
        <img src="/__mockup/images/somiren-v2/mine-banner-hd.jpg" alt={english ? "Mining landscape in Niger" : "Paysage minier au Niger"} />
        <div className="v2-login-copy">
          <span className="v2-eyebrow">{english ? "SOMIREN S.A. · NIGER" : "SOMIREN S.A. · NIGER"}</span>
          <h1 className="v2-display">{english ? <>A clear view.<br />A shared direction.</> : <>Un regard clair.<br />Un cap commun.</>}</h1>
          <p>{english ? "A dedicated space for SOMIREN collaborators to work with clarity and confidence." : "Un espace dédié aux collaborateurs SOMIREN, pour avancer avec clarté et confiance."}</p>
        </div>
      </section>
      <section className="v2-login-form">
        <span className="v2-eyebrow">{english ? "COLLABORATOR ACCESS" : "ACCÈS COLLABORATEUR"}</span>
        <h2 className="v2-display">{english ? "Welcome to your workspace." : "Bienvenue dans votre espace."}</h2>
        <p>{english ? "Sign-in is limited to accounts created by Management." : "Connexion réservée aux comptes créés par la Direction."}</p>
        <form className="v2-login-fields" onSubmit={handleSubmit}>
          <div className="v2-login-field">
            <label htmlFor="somiren-preview-email">{english ? "Email address" : "Adresse e-mail"}</label>
            <input id="somiren-preview-email" name="email" type="email" autoComplete="off" required value={email} onChange={event => setEmail(event.target.value)} />
          </div>
          <div className="v2-login-field">
            <label htmlFor="somiren-preview-password">{english ? "Password" : "Mot de passe"}</label>
            <div className="v2-password-wrap">
              <input id="somiren-preview-password" name="password" type={passwordVisible ? "text" : "password"} autoComplete="off" required value={password} onChange={event => setPassword(event.target.value)} />
              <button className="v2-password-toggle" type="button" aria-label={passwordVisible ? (english ? "Hide password" : "Masquer le mot de passe") : (english ? "Show password" : "Afficher le mot de passe")} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(!passwordVisible)}>
                {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>
          <button className="v2-button v2-form-handoff" type="submit">{english ? "Continue on secure sign-in" : "Continuer sur la connexion sécurisée"} <ArrowRight size={16} /></button>
          <p className="v2-form-hint">{english ? "Sign-in takes place on SOMIREN’s secure account portal." : "La connexion s’effectue sur le portail sécurisé SOMIREN."}</p>
        </form>
        <div className="v2-secure-note">
          <ShieldCheck size={19} aria-hidden="true" />
          <p>{english ? "A two-step security check may follow in the official sign-in flow. An authenticator code or a recovery code may be requested." : "Une vérification en deux étapes peut suivre dans le parcours officiel. Un code d’application d’authentification ou un code de secours peut être demandé."}</p>
        </div>
        <div className="v2-rule" style={{ margin: "27px 0 19px" }} />
        <p style={{ fontSize: 12 }}>{english ? "Need information about SOMIREN or a general enquiry?" : "Besoin d’informations sur SOMIREN ou d’une demande générale ?"} <a className="v2-inline-link" href="/contact">{english ? "Contact us" : "Contacter SOMIREN"} <ArrowUpRight size={13} /></a></p>
        <a className="v2-login-workspace" href="/espace-collaborateur"><LockKeyhole size={15} />{english ? "Explore workspace sections" : "Voir les rubriques de l’espace"}</a>
      </section>
    </main>
    <div className="v2-login-foot v2-wrap"><span>SOMIREN S.A. · {english ? "Mining excellence, sustainable future" : "Excellence minière, avenir durable"}</span><span>{english ? "Secure access for collaborators" : "Accès sécurisé réservé aux collaborateurs"}</span></div>
  </div>;
}

export function Connexion() {
  return <LanguageProvider><ConnexionContent /></LanguageProvider>;
}
