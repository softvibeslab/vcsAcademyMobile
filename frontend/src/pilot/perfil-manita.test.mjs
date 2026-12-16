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
  assert.match(p, /<ProfileHero name=\{user\.display_name\} email=\{user\.email\} role=\{roleLabel\(user\)\} tier=\{tier\} \/>/);
  for (const label of ["ROADMAP", "META DEL MES", "% DE CIERRE", 'title="Licencia"', 'title="Metas"', 'title="Cuenta"', "Cambiar contraseña", "Cerrar sesión", "Activar mi licencia"])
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
  const parts = await source("ProfileParts.jsx");
  assert.match(parts, /<InstallButton compact \/>/);
  assert.match(parts, /href="\/privacidad\/"/);
  const css = await source("profile-v2.css");
  assert.match(css, /\.pf-stat b\.pf-zero\{color:var\(--pf-r\)\}/);
});
