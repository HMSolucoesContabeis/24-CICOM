import { pathToFileURL } from "node:url";
const endpoint =
  "https://api.supabase.com/v1/projects/glgmgcmswpgjhochcnmc/config/auth";
const template = (
  title,
  label,
  note,
) => `<div lang="pt-BR" style="max-width:520px;margin:auto;font:16px/1.6 Arial;color:#142d4c">
<div style="padding:18px;background:#142d4c;color:white">24ª CICOM · Frota · Homologação</div>
<h2>${title}</h2><p>${note}</p>
<p><a style="display:inline-block;background:#142d4c;color:white;padding:12px 18px" href="{{ .ConfirmationURL }}">${label}</a></p>
<p>Se você não fez este pedido, ignore a mensagem. Não compartilhe este e-mail.</p></div>`;

export async function configure(env, apply = false, request = fetch) {
  const {
    SUPABASE_ACCESS_TOKEN: token,
    CICOM_SENDER: sender,
    CICOM_SMTP_PASSWORD: secret,
    CICOM_MAIL_PROVIDER: provider = "resend",
  } = env;
  if (!token || !secret || !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(sender || ""))
    throw Error("Informe as credenciais e o remetente.");
  const gmail = provider === "gmail";
  if (
    gmail
      ? !/^[\w.]+@gmail\.com$/i.test(sender) ||
        !/^[a-z]{16}$/i.test(secret.replaceAll(" ", ""))
      : provider !== "resend" ||
        !secret.startsWith("re_") ||
        /@gmail\.com$/i.test(sender)
  )
    throw Error("Confira o provedor, o remetente e a credencial SMTP.");
  const config = {
    smtp_host: gmail ? "smtp.gmail.com" : "smtp.resend.com",
    smtp_user: gmail ? sender : "resend",
    smtp_port: "465",
    smtp_admin_email: sender,
    smtp_sender_name: "24ª CICOM · Frota",
    mailer_autoconfirm: false,
    mailer_subjects_confirmation: "Confirme seu e-mail · Frota 24ª CICOM",
    mailer_templates_confirmation_content: template(
      "Confirme seu e-mail",
      "Confirmar e-mail",
      "Para concluir o cadastro, confirme este endereço. O acesso à frota depende da autorização do P4.",
    ),
    mailer_subjects_recovery: "Redefina sua senha · Frota 24ª CICOM",
    mailer_templates_recovery_content: template(
      "Recuperação de senha",
      "Criar nova senha",
      "Abra o link no navegador em que fez o pedido. Se preferir, selecione “Recebi um código” no aplicativo e digite <strong>{{ .Token }}</strong>.",
    ),
  };
  async function auth(body) {
    const response = await request(endpoint, {
      method: body ? "PATCH" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!response.ok)
      throw Error(
        "Supabase recusou a operação (HTTP " + response.status + ").",
      );
    return body ? null : response.json();
  }
  const current = await auth();
  if (
    current.hook_send_email_enabled ||
    !current.external_email_enabled ||
    current.disable_signup
  )
    throw Error("Revise o hook, o login por e-mail e o cadastro no Supabase.");
  if (
    current.smtp_host &&
    (current.smtp_host !== config.smtp_host ||
      current.smtp_admin_email !== sender)
  )
    throw Error(
      "Há outro remetente SMTP configurado. Nenhuma alteração aplicada.",
    );
  if (!apply) return "Pré-verificação concluída. Nenhuma alteração aplicada.";
  await auth({
    ...config,
    smtp_pass: gmail ? secret.replaceAll(" ", "") : secret,
  });
  const after = await auth();
  if (
    Object.entries(config).some(
      ([key, value]) => String(after[key]) !== String(value),
    )
  )
    throw Error("Configuração enviada, mas a leitura de conferência divergiu.");
  return "Configuração SMTP conferida. Entrega ainda precisa de teste.";
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    console.log(await configure(process.env, process.argv[2] === "--apply"));
  } catch (e) {
    console.error(
      /^(Informe |Confira |Supabase recusou |Revise |Há outro |Configuração enviada)/.test(
        e.message,
      )
        ? e.message
        : "Falha na comunicação com o Supabase.",
    );
    process.exitCode = 1;
  }
}
