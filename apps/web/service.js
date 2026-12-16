import { fleet, watch } from "./session.js";
if (PRIVATE) watch();
import { change } from "../../packages/core/index.js";
import { seed } from "./demo.js";
const key = "cicom:demo:v1";
const token = SHEETS && !PRIVATE ? location.hash.slice(1) : "";
if (SHEETS && !PRIVATE) history.replaceState(null, "", "/");
export async function request(cmd) {
  if (PRIVATE) return fleet(cmd);
  if (SHEETS) {
    if (cmd || !token) throw Error("Consulta indisponível");
    const response = await fetch("/snapshot", {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok) throw Error("Consulta indisponível");
    return response.json();
  }
  if (DEMO) {
    const data = JSON.parse(localStorage.getItem(key)) || seed();
    const user = { name: "Usuário demo", role: "Administrador" };
    if (cmd) change(data, cmd, user);
    localStorage.setItem(key, JSON.stringify(data));
    return { data, user };
  }
  if (!window.google?.script?.run) throw Error("Integração indisponível");
  return new Promise((resolve, reject) =>
    google.script.run
      .withSuccessHandler(resolve)
      .withFailureHandler(() =>
        reject(Error("Acesso ou integração indisponível")),
      )
      .api(cmd || { action: "read" }),
  );
}
