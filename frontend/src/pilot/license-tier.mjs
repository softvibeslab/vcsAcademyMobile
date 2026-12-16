// Nivel de acceso para mostrar en Perfil (misma regla que el servidor: staff > premium vigente > gratis; sin cuenta = visitante).
const STAFF = ["admin", "manager", "to_manager", "trainer", "coach"];
export function tierOf(user, { visitor = false } = {}) {
  if (visitor || !user) return "visitante";
  if (["gratis", "premium", "staff"].includes(user.tier)) return user.tier;
  if ((user.roles || []).some((r) => STAFF.includes(r))) return "staff";
  if (user.plan === "premium") {
    const today = new Date().toISOString().slice(0, 10);
    if (!user.plan_expires_at || String(user.plan_expires_at).slice(0, 10) >= today) return "premium";
  }
  return "gratis";
}
