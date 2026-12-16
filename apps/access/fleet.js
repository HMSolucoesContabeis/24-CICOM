import { seed } from "../web/demo.js";
import { change } from "../../packages/core/index.js";

const table = "/rest/v1/cicom_fleet_hml";
const conflict = {
  status: 409,
  error:
    "Outro responsável atualizou a frota. Recarregue a página e confira o registro.",
};
export async function fleetRequest(api, session, command, revision) {
  const user = { name: session.name, role: "Frota" };
  const read = () => api(table + "?select=revision,payload", session.token);
  let [row] = await read();
  if (!row && !command) {
    try {
      [row] = await api(table, session.token, { payload: seed() }, "POST");
    } catch (e) {
      if (e.status !== 409) throw e;
      [row] = await read();
    }
  }
  if (!row) throw Error("Frota indisponível");
  if (command) {
    if (revision !== row.revision) return conflict;
    const payload = structuredClone(row.payload);
    try {
      change(payload, command, user);
    } catch {
      return { status: 422, error: "Alteração inválida" };
    }
    [row] = await api(
      table + "?revision=eq." + revision,
      session.token,
      { payload },
      "PATCH",
    );
    if (!row) return conflict;
  }
  return { data: row.payload, user, revision: row.revision };
}
