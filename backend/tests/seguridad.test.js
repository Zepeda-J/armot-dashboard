const test = require("node:test");
const assert = require("node:assert");
const S = require("../src/lib/seguridad");
const P = require("../src/lib/permisos");

test("contraseñas: mínimo 8, letras y números", () => {
  assert.ok(S.validarPassword("corta1"));
  assert.ok(S.validarPassword("soloLetrasAqui"));
  assert.ok(S.validarPassword("123456789"));
  assert.strictEqual(S.validarPassword("Valida2026x"), null);
});

test("contraseña temporal cumple su propia política", () => {
  for (let i = 0; i < 50; i++) assert.strictEqual(S.validarPassword(S.passwordTemporal()), null);
});

test("correo: formato y normalización", () => {
  assert.ok(S.CORREO_RE.test("a@b.co"));
  assert.ok(!S.CORREO_RE.test("sin-arroba"));
  assert.strictEqual(S.normalizarCorreo("  Foo@Bar.COM "), "foo@bar.com");
});

test("limitador de fallos: bloquea al llegar al máximo", () => {
  const k = "t:" + Math.random();
  assert.strictEqual(S.bloqueado(k, 3, 1000), false);
  S.fallo(k); S.fallo(k);
  assert.strictEqual(S.bloqueado(k, 3, 1000), false);
  S.fallo(k);
  assert.strictEqual(S.bloqueado(k, 3, 1000), true);
});

test("códigos de 6 dígitos", () => {
  for (let i = 0; i < 100; i++) assert.match(S.codigo6(), /^\d{6}$/);
});

test("permisos: el admin siempre tiene todo y no admite overrides", () => {
  const ef = P.calcular("admin", { tabs: { resumen: "ninguno" } });
  assert.strictEqual(ef.resumen.nivel, "lectura"); // soloLectura limita a lectura, pero nunca "ninguno"
  assert.ok(P.puede(ef, "coordinadores", "editar"));
});

test("permisos: override por usuario respeta el tope de solo lectura", () => {
  const ef = P.calcular("usuario", { tabs: { unidades: "editar", coordinadores: "ninguno" } });
  assert.strictEqual(ef.unidades.nivel, "lectura");
  assert.ok(!P.puede(ef, "coordinadores", "lectura"));
});

test("permisos: el rol personal no ve las pestañas por plantilla", () => {
  const ef = P.calcular("personal", {});
  assert.ok(!P.puede(ef, "resumen", "lectura"));
});
