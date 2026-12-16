const form = document.querySelector("form");
const email =
  '<label for="email">E-mail</label><input required id="email" type="email" autocomplete="username" maxlength="254">';
const password = (fresh = false) =>
  `<label for="password">${fresh ? "Nova senha" : "Senha"}</label><div class="field"><input required id="password" type="password" autocomplete="${fresh ? "new" : "current"}-password" minlength="12" maxlength="128"><button class="eye" type="button" aria-label="Mostrar senha" aria-pressed="false"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div>`;
const screens = {
  login: [
    "Acessar o painel",
    email + password(),
    "Entrar",
    "Esqueci minha senha",
  ],
  recover: [
    "Recuperar senha",
    "<p>Informe o e-mail associado à sua conta.</p>" + email,
    "Solicitar recuperação",
    "Voltar ao login",
  ],
  sent: [
    "Confira seu e-mail",
    "<p>Se houver uma conta habilitada, você receberá as instruções.</p><p>Neste teste, o link fica no terminal local.</p>",
    "Voltar ao login",
  ],
  reset: [
    "Criar nova senha",
    "<p>Use pelo menos 12 caracteres.</p>" + password(true),
    "Salvar senha",
    "Voltar ao login",
  ],
  changed: [
    "Senha atualizada",
    "<p>Entre novamente com a nova senha.</p>",
    "Voltar ao login",
  ],
  verify: [
    "Verificação em duas etapas",
    '<label for="code">Código de teste de 6 dígitos</label><input id="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6">',
    "Confirmar",
    "Voltar ao login",
  ],
  active: [
    "Acesso confirmado",
    "<p>Identidade fictícia verificada. Os dados da frota permanecem desconectados.</p>",
    "Sair",
  ],
};
const hml = document.documentElement.dataset.hml === "true";
if (hml) {
  screens.login.pop();
  screens.invite = [
    "Ativar minha conta",
    "<p>Crie uma senha com pelo menos 12 caracteres.</p>" + password(true),
    "Configurar autenticador",
    "Voltar ao login",
  ];

  screens.verify[1] = screens.verify[1].replace("de teste", "do autenticador");
  screens.active[1] =
    "<p>Sessão verificada. A frota permanece desconectada.</p>";
}
let token = hml
  ? new URLSearchParams(location.hash.slice(1)).get("invite") || ""
  : location.hash.slice(1);
let timer;
async function check() {
  try {
    const r = await fetch("/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    if (!r.ok) throw Error();
    const { profile } = await r.json();
    if (timer)
      form.querySelector("p").textContent =
        "Perfil de " + profile + " · Homologação";
  } catch {
    if (timer) show("login");
  }
}
window.addEventListener("focus", () => {
  if (timer) check();
});

history.replaceState(null, "", "/");
function show(step, setup) {
  clearInterval(timer);
  timer = null;
  if (hml && step === "active") {
    timer = setInterval(check, 30000);
    check();
  }
  const [title, fields, action, link] = screens[step];
  form.innerHTML = `<h1 tabindex="-1">${title}</h1>${fields}<p role="alert"></p><button class="primary">${action}</button>${link ? '<button type="button" class="link">' + link + "</button>" : ""}`;
  if (step === "verify" && setup) {
    const info = document.createElement("section");
    info.className = "setup";
    info.innerHTML =
      '<p>Leia o QR Code com seu aplicativo autenticador e digite o código gerado.</p><img alt="QR Code para configurar o autenticador"><details><summary>Usar chave manual</summary><code></code></details>';
    info.querySelector("img").src = setup.qr;
    info.querySelector("code").textContent = setup.secret;
    form.querySelector("h1").textContent = "Configurar autenticador";
    form.querySelector("h1").after(info);
  }
  form.querySelector("h1").focus();
  const eye = form.querySelector(".eye");
  if (eye)
    eye.onclick = () => {
      const field = form.querySelector("#password");
      field.type = field.type === "password" ? "text" : "password";
      eye.setAttribute("aria-pressed", String(field.type === "text"));
    };
  if (link)
    form.querySelector(".link").onclick = () => {
      token = "";
      show(step === "login" ? "recover" : "login");
    };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (step === "sent" || step === "changed") return show("login");
    if (form.ariaBusy === "true") return;
    form.ariaBusy = "true";
    const buttons = form.querySelectorAll("button");
    buttons.forEach((b) => (b.disabled = true));
    const submit = form.querySelector(".primary");
    submit.textContent = "Aguarde…";
    const body = Object.fromEntries(
      [...form.querySelectorAll("input")].map((i) => [i.id, i.value]),
    );
    try {
      const response = await fetch(
        "/" + (step === "active" ? "logout" : step),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, token }),
        },
      );
      const data = await response.json();
      if (response.ok) {
        token = "";
        show(data.step, data.setup);
      } else form.querySelector("[role=alert]").textContent = data.error;
    } catch {
      form.querySelector("[role=alert]").textContent =
        "Falha de conexão. Tente novamente.";
    } finally {
      form.ariaBusy = "false";
      buttons.forEach((b) => (b.disabled = false));
      submit.textContent = action;
    }
  };
}
show(token ? (hml ? "invite" : "reset") : "login");
