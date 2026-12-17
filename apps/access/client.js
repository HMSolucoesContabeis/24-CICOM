const form = document.querySelector("form");
const email =
  '<label for="email">E-mail</label><input required id="email" type="email" autocomplete="username" maxlength="254">';
const password = (fresh = false) =>
  `<label for="password">${fresh ? "Nova senha" : "Senha"}</label><div class="field"><input required id="password" type="password" autocomplete="${fresh ? "new" : "current"}-password" minlength="${fresh ? 12 : 1}" maxlength="128"><button class="eye" type="button" aria-label="Mostrar senha" aria-pressed="false"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div>`;
const screens = {
  login: [
    "Monitoramento da frota",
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
  active: [
    "Acesso confirmado",
    "<p>Identidade fictícia verificada. Os dados da frota permanecem desconectados.</p>",
    "Sair",
  ],
};
const hml = document.documentElement.dataset.hml === "true";
if (hml) {
  screens.register = [
    "Criar conta",
    "<p>Use uma senha exclusiva de pelo menos 12 caracteres. Confirme o e-mail para entrar na homologação.</p>" +
      email +
      password(true) +
      '<label for="confirm">Confirmar senha</label><input id="confirm" required type="password" autocomplete="new-password" maxlength="128">',
    "Criar conta",
    "Voltar ao login",
  ];
  screens.registered = [
    "Confira seu e-mail",
    "<p>Deixe esta aba aberta. Confirme o e-mail e volte aqui para entrar. Se a conta já existia, o cadastro não altera a senha.</p>",
    "Já confirmei, entrar",
    "Voltar ao login",
  ];
  screens.confirmation = [
    "Confirmação recebida",
    "<p>Volte à aba do cadastro para entrar ou use a senha criada no cadastro.</p>",
    "Voltar ao login",
  ];
  screens.login[3] = "Primeiro acesso ou esqueci minha senha";
  screens.recover[0] = "Definir senha";
  screens.recover[1] =
    "<p>Use o e-mail da sua conta para criar a primeira senha ou trocar a atual.</p>" +
    email;
  screens.recover[2] = "Enviar link de recuperação";
  screens.sent = [
    "Confira seu e-mail",
    '<p>Abra o link mais recente neste navegador ou copie o endereço do botão do e-mail sem abrir e cole abaixo. Se o link abriu em localhost, cole o endereço dessa página.</p><details><summary>Usar link ou código aqui</summary><label for="code">Link ou código recebido</label><input id="code" type="text" autocomplete="one-time-code" maxlength="1800" required>' +
      password(true) +
      "<p>Use pelo menos 12 caracteres.</p></details>",
    "Salvar senha",
    "Solicitar novo link",
  ];
}
// A link opened in an existing login tab may change only the fragment.
if (hml)
  window.addEventListener("hashchange", () => {
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.has("activate") || params.has("recovery")) location.reload();
  });
let recoveryEmail = "";
const invitation =
  hml && /^#convite=[a-f0-9]{64}$/.test(location.hash)
    ? location.hash.slice(9)
    : undefined;
const activation =
  hml && new URLSearchParams(location.hash.slice(1)).has("activate");
if (activation) screens.reset[0] = "Ativar acesso à frota";
let token = hml
  ? new URLSearchParams(location.hash.slice(1)).get(
      activation ? "activate" : "recovery",
    ) || ""
  : location.hash.slice(1);
let authCode = hml ? new URLSearchParams(location.search).get("code") : "";
const signup =
  hml && new URLSearchParams(location.search).get("signup") === "1" && authCode;
if (signup) authCode = "";
const failed =
  hml &&
  (new URLSearchParams(location.search).has("error") ||
    new URLSearchParams(location.hash.slice(1)).has("error"));
const firstPassword =
  hml && new URLSearchParams(location.search).has("definir-senha");
history.replaceState(null, "", "/");
const confirmationChannel =
  hml && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("cicom-confirmation")
    : null;
let cancelAttempt;
function continueRegistration(email, password) {
  // Password authentication is required by the membership policy. Never persist credentials.
  const started = Date.now();
  let busy = false;
  const button = form.querySelector(".primary");
  const alert = form.querySelector("[role=alert]");
  const stop = () => {
    password = "";
    clearTimeout(timer);
    window.removeEventListener("focus", focus);
    window.removeEventListener("pagehide", stop);
    confirmationChannel?.removeEventListener("message", signal);
    cancelAttempt = null;
  };
  const timer = setTimeout(() => {
    if (!busy) show("login");
    else stop();
  }, 300000);
  const enter = async () => {
    if (busy || !password) return;
    if (Date.now() - started >= 300000) return show("login");
    busy = true;
    button.disabled = true;
    button.textContent = "Verificando…";
    try {
      const response = await fetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, invitation }),
      });
      const result = await response.json();
      if (!button.isConnected) return;
      if (response.ok && result.step === "active") {
        confirmationChannel?.postMessage("active");
        return show("active");
      }
      if (response.status === 403 || response.status === 429) {
        show("login");
        form.querySelector("#email").value = email;
        form.querySelector("[role=alert]").textContent = result.error;
        return;
      }
      alert.textContent =
        response.status === 401
          ? "Ainda não foi possível entrar. Confirme o e-mail ou, se já tinha conta, volte ao login e recupere a senha."
          : result.error;
    } catch {
      alert.textContent = "Falha de conexão. Tente novamente.";
    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = "Já confirmei, entrar";
    }
  };
  const focus = () => {
    if (Date.now() - started > 2000) enter();
  };
  const signal = (e) => {
    if (e.data === "confirmed") enter();
  };
  cancelAttempt = stop;
  window.addEventListener("focus", focus);
  window.addEventListener("pagehide", stop);
  confirmationChannel?.addEventListener("message", signal);
  form.onsubmit = (e) => {
    e.preventDefault();
    enter();
  };
}
function show(step) {
  cancelAttempt?.();
  if (hml && step === "active") {
    location.replace("/painel");
    return;
  }
  const [title, fields, action, link] = screens[step];
  form.innerHTML = `<h1 tabindex="-1">${title}</h1>${fields}<p role="alert"></p><button class="primary">${action}</button>${link ? '<button type="button" class="link">' + link + "</button>" : ""}`;
  if (hml && step === "login") {
    const create = document.createElement("button");
    create.type = "button";
    create.className = "register";
    create.textContent = "Criar conta";
    create.onclick = () => show("register");
    form.querySelector(".primary").after(create);
  }
  form.querySelector("h1").focus();
  if (step === "recover" && recoveryEmail)
    form.querySelector("#email").value = recoveryEmail;
  if (step === "sent" && hml) {
    const details = form.querySelector("details"),
      button = form.querySelector(".primary");
    button.hidden = true;
    details.ontoggle = () => {
      button.hidden = !details.open;
    };
  }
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
      authCode = "";
      if (hml && step === "login")
        recoveryEmail = form.querySelector("#email").value.trim();
      show(step === "login" || step === "sent" ? "recover" : "login");
    };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (
      (!hml && step === "sent") ||
      ["changed", "registered", "confirmation"].includes(step)
    )
      return show("login");
    if (
      step === "register" &&
      form.querySelector("#password").value !==
        form.querySelector("#confirm").value
    ) {
      form.querySelector("[role=alert]").textContent =
        "As senhas não coincidem.";
      form.querySelector("#confirm").focus();
      return;
    }
    if (form.ariaBusy === "true") return;
    form.ariaBusy = "true";
    const buttons = form.querySelectorAll("button");
    buttons.forEach((b) => (b.disabled = true));
    const submit = form.querySelector(".primary");
    submit.textContent = "Aguarde…";
    const body = Object.fromEntries(
      [...form.querySelectorAll("input")].map((i) => [i.id, i.value]),
    );
    delete body.confirm;
    if (hml && step === "sent") {
      body.email = recoveryEmail;
      body.code = body.code.trim();
      if (/^https?:/.test(body.code)) {
        try {
          const u = new URL(body.code);
          if (
            u.origin === "https://glgmgcmswpgjhochcnmc.supabase.co" &&
            u.pathname === "/auth/v1/verify" &&
            u.searchParams.get("type") === "recovery"
          ) {
            body.recoveryProof = u.searchParams.get("token");
          } else if (
            u.origin === "http://localhost:3000" ||
            u.origin === location.origin
          ) {
            body.authCode = u.searchParams.get("code");
          }
        } catch {}
        delete body.code;
      }
    }
    if (hml && step === "recover") recoveryEmail = body.email.trim();
    if (
      ["sent", "reset", "register"].includes(step) &&
      new TextEncoder().encode(body.password).length > 72
    ) {
      form.querySelector("[role=alert]").textContent =
        "Senha muito longa. Reduza o número de caracteres e tente novamente.";
      form.ariaBusy = "false";
      buttons.forEach((b) => (b.disabled = false));
      submit.textContent = action;
      return;
    }
    try {
      const response = await fetch(
        "/" + (step === "active" ? "logout" : step === "sent" ? "reset" : step),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...body,
            ...(step === "login" ? { invitation } : {}),
            ...(step === "reset" && authCode ? { authCode } : {}),
            token,
            ...(step === "reset" && activation ? { activation: true } : {}),
          }),
        },
      );
      const data = await response.json();
      if (response.ok) {
        token = "";
        authCode = "";
        show(data.step);
        if (step === "register" && data.step === "registered")
          continueRegistration(body.email, body.password);
      } else {
        form.querySelector("[role=alert]").textContent = data.error;
      }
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
show(
  invitation
    ? "register"
    : failed || firstPassword
      ? "recover"
      : signup
        ? "confirmation"
        : token || authCode
          ? "reset"
          : "login",
);
if (signup && !failed && confirmationChannel) {
  confirmationChannel.onmessage = (e) => {
    if (
      e.data === "active" &&
      form.querySelector("h1").textContent === screens.confirmation[0]
    )
      location.replace("/painel");
  };
  confirmationChannel.postMessage("confirmed");
}
if (failed)
  form.querySelector("[role=alert]").textContent =
    "Link inválido ou expirado. Solicite um novo link.";
if (hml && !token && !authCode && !failed && !firstPassword)
  fetch("/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  })
    .then((r) => {
      if (r.ok && form.querySelector("#email") && !form.ariaBusy)
        show("active");
    })
    .catch(() => {});
