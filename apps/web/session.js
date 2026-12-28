const version = document.querySelector('meta[name="session"]')?.content;
let interaction = false,
  exiting = false;
function leave() {
  if (exiting) return;
  exiting = true;
  document.body.replaceChildren();
  location.replace("/");
}
async function send(path, body) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, version }),
    redirect: "error",
    cache: "no-store",
  });
  if (r.status === 409)
    throw Error(
      "A frota foi atualizada. Recarregue a página antes de tentar novamente.",
    );
  if ([401, 403].includes(r.status)) leave();
  if (!r.ok)
    throw Error(
      "Não foi possível concluir. Atualize o painel e confira os dados.",
    );
  return r.json();
}
let revision;
export async function fleet(command) {
  const result = await send("/fleet", {
    command,
    revision,
    interaction: !!command,
  });
  revision = result.revision;
  return result;
}
export function watch() {
  const channel = new BroadcastChannel("cicom-access");
  channel.onmessage = () => leave();
  for (const event of ["pointerdown", "keydown", "wheel"])
    window.addEventListener(event, () => {
      interaction = true;
    });
  let checking = false,
    hidden = false;
  async function check() {
    if (exiting || checking || hidden) return;
    checking = true;
    const recent = interaction;
    interaction = false;
    try {
      await send("/session", { interaction: recent });
    } catch {
      if (exiting || hidden) return;
      // Revalidate server-side without redirecting a disconnected client to login.
      document.body.replaceChildren();
      location.reload();
    } finally {
      checking = false;
    }
  }
  window.addEventListener("focus", check);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
  window.addEventListener("pagehide", () => {
    hidden = true;
    document.body.replaceChildren();
  });
  setInterval(check, 30000);
  document.addEventListener("click", async (event) => {
    if (!event.target.closest("#logout")) return;
    try {
      await send("/logout", {});
      channel.postMessage("logout");
      leave();
    } catch {
      if (!exiting)
        alert("Não foi possível sair. Verifique a conexão e tente novamente.");
    }
  });
}
