function session_() {
  const email = Session.getActiveUser().getEmail().toLowerCase();
  const role =
    email &&
    PropertiesService.getScriptProperties().getProperty("role:" + email);
  if (!Core.allowed(role, "read")) throw Error("Acesso negado");
  return { name: email, role: role };
}
function doGet() {
  session_();
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("Frota | 24ª CICOM")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}
function api(cmd) {
  const user = session_();
  if (!Core.allowed(user.role, cmd.action, cmd.status))
    throw Error("Acesso negado");
  throw Error("Fonte institucional não configurada");
}
