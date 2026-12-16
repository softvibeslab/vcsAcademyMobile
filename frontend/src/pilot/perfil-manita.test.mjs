import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { tierOf } from "./license-tier.mjs";

const source = (f) => readFile(new URL("./" + f, import.meta.url), "utf8");

test("Manita del aro: solo si la simulación está disponible y aún no se probó; desaparece al empezar", async () => {
  const view = await source("ControlDashboard.jsx");
  assert.match(view, /interactive && !ring\.tried && !ring\.sim && \(\s*<span className="cc-dial-hand"/);
  assert.match(view, /<Pointer size=\{22\}/);
  assert.match(view, /import \{[^}]*Pointer[^}]*\} from "lucide-react"/);
  assert.match(view, /className="cc-dial-hand" aria-hidden="true"/);
  const css = await source("control.css");
  assert.match(css, /\.cc-dial-hand\{[^}]*pointer-events:none/);
  assert.match(css, /\.cc-dial-hand\{[^}]*color:var\(--cc-yl\)/);
  assert.match(css, /@keyframes cc-hand-drag/);
  assert.match(css, /prefers-reduced-motion: reduce\)\{\.cc-dial-hand\{animation:none\}\}/);
});

test("Nivel de acceso del Perfil: visitante, gratis, premium vigente y staff", () => {
  assert.equal(tierOf(null, { visitor: true }), "visitante");
  assert.equal(tierOf(null), "visitante");
  assert.equal(tierOf({ roles: ["rep"], plan: "gratis" }), "gratis");
  assert.equal(tierOf({ roles: ["rep"], plan: "premium" }), "premium");
  assert.equal(tierOf({ roles: ["rep"], plan: "premium", plan_expires_at: "2000-01-01" }), "gratis");
  assert.equal(tierOf({ roles: ["admin"] }), "staff");
  assert.equal(tierOf({ roles: ["rep"], tier: "staff" }), "staff");
});

test("Perfil v2: encabezado, resumen de progreso y secciones agrupadas con datos existentes", async () => {
  const p = await source("Workspace.jsx");
  assert.match(p, /<ProfileCredential name=\{user\.display_name\} email=\{user\.email\} role=\{roleLabel\(user\)\} tier=\{tier\}/);
  for (const label of ['title="Metas"', 'title="Cuenta"', "Cambiar contraseña", "Cerrar sesión"])
    assert.ok(p.includes(label), label);
  assert.match(p, /readMonthlyGoal\(user\.id\)/);
  assert.match(p, /metricsFor\(monthEntries\)/);
  assert.match(p, /<PreferencesSection \/>/);
  assert.match(p, /<HelpSection onGuide=\{onGuide\} \/>/);
  assert.doesNotMatch(p, /PlanCard/);
  const g = await source("GuestWorkspace.jsx");
  assert.match(g, /className="pf-invite"/);
  assert.match(g, /\{VISITOR_TOP_CTA\.label\}/);
  assert.match(g, /onClick=\{onRestart\}/);
  assert.match(g, /onClick=\{onExit\}/);
  assert.match(p, /<LicenseMedal tier=\{tier\} summary=\{data\.catalog\?\.items \? planSummary\(data\.catalog\) : null\}/);
  assert.match(p, /onUnlock=\{onUnlock\}/);
  assert.match(p, /goalLocked && <LicenseBanner compact onActivate=\{onLicense\} \/>/);
  const parts = await source("ProfileParts.jsx");
  assert.match(parts, /Activar mi licencia/);
  assert.match(parts, /<InstallButton compact \/>/);
  assert.match(parts, /href="\/privacidad\/"/);
  const css = await source("profile-v2.css");
  assert.match(css, /\.pf-stat b\.pf-zero\{color:var\(--pf-r\)\}/);
});

test("Perfil credencial (propuesta 1): credencial, anillo del Roadmap, marcador y licencia con datos reales", async () => {
  const parts = await source("ProfileParts.jsx");
  assert.match(parts, /SALES ACADEMY · CREDENCIAL/);
  assert.match(parts, /visitante: "VIS", gratis: "GRA", premium: "PRE", staff: "STF"/);
  assert.match(parts, /className="pfc-steps"/);
  assert.match(parts, /summary\.open\} de \{summary\.total\} módulos/);
  assert.doesNotMatch(parts, /18 de 18|ID · EJEMPLO|Ana Ejemplo/);
  assert.match(parts, /closing === null \? "00%"/);
  assert.match(parts, /monthlyGoal > 0 \?/);
  const g = await source("GuestWorkspace.jsx");
  assert.match(g, /<ProfileCredential name="Visitante"[^>]*visitor completed=\{0\} totalSteps=\{11\} \/>/);
  assert.match(g, /ACTIVA TU CREDENCIAL/);
  const p = await source("Workspace.jsx");
  const iCred = p.indexOf("<ProfileCredential"), iScore = p.indexOf("<ProfileScore"), iLic = p.indexOf("<LicenseMedal");
  assert.ok(iCred > 0 && iCred < iScore && iScore < iLic);
  const css = await source("profile-credencial.css");
  assert.match(css, /@keyframes pfc-shine/);
  assert.match(css, /prefers-reduced-motion: reduce\)\{\.pfc:after\{animation:none\}\}/);
  assert.match(css, /html\[data-theme="light"\] \.pfc/);
  assert.match(css, /\.pfc-s b\.pfc-zero/);
});

test("Flechas del aro: junto a la manita, mismas reglas (sin probar, sin datos reales), 2.2 s y reducidas sin animación", async () => {
  const view = await source("ControlDashboard.jsx");
  assert.match(view, /interactive && !ring\.tried && !ring\.sim && \(\s*<svg className="cc-dial-arrows"/);
  assert.match(view, /className="cc-dial-arrows"[^>]*aria-hidden="true"/);
  assert.match(view, /cc-dial-arrow-ccw/);
  assert.match(view, /cc-dial-arrow-cw/);
  const css = await source("control.css");
  assert.match(css, /\.cc-dial-arrows\{[^}]*pointer-events:none/);
  assert.match(css, /\.cc-dial-arrow\{[^}]*stroke:var\(--cc-yl\)/);
  assert.match(css, /\.cc-dial-arrow-cw\{animation:cc-arrow-cw 2\.2s/);
  assert.match(css, /\.cc-dial-arrow-ccw\{animation:cc-arrow-ccw 2\.2s/);
  assert.match(css, /prefers-reduced-motion: reduce\)\{\.cc-dial-arrow-cw,\.cc-dial-arrow-ccw\{animation:none/);
});
