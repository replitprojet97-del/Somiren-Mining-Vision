import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { LanguageProvider, useLang } from "./_shared/LanguageContext";
import { LanguageSwitch, RefonteBrand } from "./_shared/refonte/Chrome";
import "./_shared/refonte/refonte.css";

function ConnexionContent() {
  const { lang, t } = useLang();
  const en = lang === "en";
  const [passwordVisible, setPasswordVisible] = useState(false);
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    window.location.assign("/sign-in");
  };
  return <div className="somiren-refonte refonte-login">
    <header className="refonte-login-header"><div className="refonte-wrap refonte-header-inner"><RefonteBrand /><div className="refonte-top-actions"><LanguageSwitch /><a href="/">{en ? "Public site" : "Site public"}<ArrowLeft className="refonte-arrow" /></a></div></div></header>
    <main className="refonte-login-body">
      <aside className="refonte-login-aside">
        <img src="/__mockup/images/somiren-v2/mine-banner-hd.jpg" alt="" />
        <div className="refonte-login-aside-content">
          <span className="refonte-eyebrow">SOMIREN S.A. · NIGER</span>
          <h1 className="refonte-serif">{en ? <>A shared<br />working ground.</> : <>Un terrain<br />de travail commun.</>}</h1>
          <p>{en ? "A dedicated space for SOMIREN collaborators, structured around the work at hand." : "Un espace dédié aux collaborateurs SOMIREN, organisé autour du travail à accomplir."}</p>
          <span className="refonte-number">{en ? "COLLABORATOR ACCESS · SECURE HANDOFF" : "ACCÈS COLLABORATEUR · PASSERELLE SÉCURISÉE"}</span>
        </div>
      </aside>
      <section className="refonte-login-main">
        <span className="refonte-eyebrow">{en ? "ACCOUNT ACCESS" : "ACCÈS AU COMPTE"}</span>
        <h2 className="refonte-serif">{en ? "Enter the workspace." : "Entrer dans l’espace."}</h2>
        <p>{en ? "Access is limited to accounts created by Management. Credentials are handled only by the official SOMIREN sign-in portal." : "L’accès est réservé aux comptes créés par la Direction. Les identifiants sont traités uniquement par le portail officiel SOMIREN."}</p>
        <form className="refonte-login-form" onSubmit={handleSubmit}>
          <div className="refonte-login-field"><label htmlFor="refonte-email">{en ? "Email address" : "Adresse e-mail"}</label><input id="refonte-email" type="email" name="email" autoComplete="off" required /></div>
          <div className="refonte-login-field"><label htmlFor="refonte-password">{en ? "Password" : "Mot de passe"}</label><div className="refonte-password"><input id="refonte-password" type={passwordVisible ? "text" : "password"} name="password" autoComplete="off" required /><button type="button" aria-label={passwordVisible ? (en ? "Hide password" : "Masquer le mot de passe") : (en ? "Show password" : "Afficher le mot de passe")} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(v => !v)}>{passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
          <button type="submit" className="refonte-button refonte-login-submit">{en ? "Continue to secure sign-in" : "Continuer vers la connexion sécurisée"}<ArrowRight className="refonte-arrow" /></button>
          <p className="refonte-login-hint">{en ? "This visual preview does not collect or transmit credentials. Continuing opens SOMIREN’s existing secure sign-in." : "Cet aperçu visuel ne collecte ni ne transmet les identifiants. Continuer ouvre la connexion sécurisée SOMIREN existante."}</p>
        </form>
        <div className="refonte-security-note"><ShieldCheck size={20} /><p>{en ? "A two-step security check may follow in the official sign-in flow. An authenticator code or a recovery code may be requested." : "Une vérification en deux étapes peut suivre dans le parcours officiel. Un code d’application d’authentification ou un code de secours peut être demandé."}</p></div>
        <div className="refonte-login-links"><a href="/contact">{en ? "General information or partnership enquiry" : "Demande générale ou de partenariat"} <ArrowRight size={12} /></a><a href="/espace-collaborateur"><LockKeyhole size={13} /> {en ? "View workspace sections" : "Voir les rubriques de l’espace"}</a></div>
      </section>
    </main>
    <footer className="refonte-login-footer"><span>SOMIREN S.A. · {t.footer.tagline}</span><span>{en ? "Secure access for collaborators" : "Accès sécurisé réservé aux collaborateurs"}</span></footer>
  </div>;
}
export function RefonteConnexion() { return <LanguageProvider><ConnexionContent /></LanguageProvider>; }
