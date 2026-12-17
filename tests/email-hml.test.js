import test from "node:test";
import assert from "node:assert/strict";
import { configure } from "../scripts/email-hml.js";
const env = {
  SUPABASE_ACCESS_TOKEN: "synthetic",
  CICOM_SENDER: "test@example.invalid",
  CICOM_SMTP_PASSWORD: "re_synthetic",
};
test("SMTP privado só altera homologação com aplicação explícita e confere o resultado", async () => {
  let writes = 0,
    config = { external_email_enabled: true };
  const mock = async (url, opts) => {
    assert.equal(
      url,
      "https://api.supabase.com/v1/projects/glgmgcmswpgjhochcnmc/config/auth",
    );
    assert.equal(opts.redirect, "error");
    if (opts.method === "PATCH") {
      writes++;
      const { smtp_pass, ...next } = JSON.parse(opts.body);
      assert.equal(smtp_pass, env.CICOM_SMTP_PASSWORD);
      config = { ...config, ...next };
    }
    return Response.json(config);
  };
  await configure(env, false, mock);
  assert.equal(writes, 0);
  await configure(env, true, mock);
  assert.equal(writes, 1);
  assert.equal(config.mailer_autoconfirm, false);
  assert.match(
    config.mailer_templates_confirmation_content,
    /\.ConfirmationURL/,
  );
  assert.match(config.mailer_templates_recovery_content, /\.Token /);
  assert.equal(config.smtp_host, "smtp.resend.com");
});
test("SMTP preserva hooks e remetentes existentes e rejeita credenciais ausentes", async () => {
  for (const settings of [
    { hook_send_email_enabled: true },
    { smtp_host: "other.invalid" },
    { disable_signup: true },
  ]) {
    let methods = [];
    await assert.rejects(
      configure(env, true, async (_, opts) => {
        methods.push(opts.method);
        return Response.json({ external_email_enabled: true, ...settings });
      }),
    );
    assert.deepEqual(methods, ["GET"]);
  }
  await assert.rejects(configure({}, true), /Informe/);
});
