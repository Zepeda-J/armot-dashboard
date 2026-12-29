import test from "node:test";
import assert from "node:assert/strict";
import { dentro } from "../src/lib/geo.js";
import { optimizarOrden } from "../src/lib/unidades.js";

test("punto dentro y fuera de un polígono", () => {
  const cuadro = [[0, 0], [0, 1], [1, 1], [1, 0]];
  assert.ok(dentro(0.5, 0.5, cuadro));
  assert.ok(!dentro(2, 0.5, cuadro));
});

test("optimizar el orden conserva todas las paradas y la primera", () => {
  const p = [0, 3, 1, 2].map((i) => ({ clave: String(i), latitud: 19 + i / 10, longitud: -99 }));
  const r = optimizarOrden(p);
  assert.equal(r[0].clave, "0");
  assert.deepEqual(r.map((x) => x.clave).sort(), ["0", "1", "2", "3"]);
});
