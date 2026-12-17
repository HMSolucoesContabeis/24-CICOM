# 24ª CICOM · Acesso web privado

## 1. Acesso diário

O P4 e os responsáveis pela frota usam contas individuais com e-mail e senha. Todos têm as mesmas permissões operacionais. Não há escolha de perfil, convite, segundo fator ou cadastro público no aplicativo. Os demais policiais continuam no Forms.

## 2. Homologação

Execute `npm run access:hml` em Chromium em http://localhost:3101 com `CICOM_KEY` (chave publicável do Supabase) e `CICOM_GATE` (segredo exclusivo do servidor) em `.env.hml`. A aplicação atende apenas na interface local. Após a entrada, o navegador abre `/painel`. O servidor valida a sessão e o vínculo a cada consulta e alteração em `/fleet`. Os responsáveis têm as mesmas permissões de frota. Use o menu do usuário para sair em todas as abas deste navegador.

### Fontes de dados

- `npm run access:hml` usa viaturas e checklists fictícios. A primeira consulta autorizada cria uma base fictícia compartilhada no Supabase. As alterações persistem após reiniciar o servidor. Não insira dados reais.
- `npm run access:sheets` exige também `.env.sheets` com `SHEETS_URL`, `SHEETS_ACCOUNT` e credenciais Google disponíveis para assumir a conta de serviço, conforme [consulta local](../apps/sheets/README.md). Use somente uma fonte autorizada para homologação. O servidor lê a aba em modo restrito, oculta condutor e respostas originais e rejeita alterações. A visão geral atualiza a cada cinco minutos quando visível. Se a leitura falhar, nenhum dado fictício substitui a planilha.
- Para simular o fluxo sem Supabase, use `npm run access` com os dados fictícios do terminal.

## 3. Ativação única

Em homologação privada, habilite **Allow new users to sign up** e mantenha **Confirm email** ativo. Em URL Configuration, configure a raiz HTTPS da prévia como Site URL e adicione a raiz e a URL exata com `?signup=1` a Redirect URLs. Atualize esses endereços a cada troca de prévia. O botão Criar conta registra somente a identidade. A confirmação não abre sessão no aplicativo. O P4 deve verificar a identidade e o e-mail confirmado antes de autorizar o vínculo. Não envie senhas pelo chat ou pelo repositório. No editor SQL restrito, use o UUID conferido para liberar o acesso uma vez. Passe false para suspendê-lo.

```sql
select cicom_private.set_access('<uuid>'::uuid, true);
```

O aplicativo não oferece gestão de usuários. O banco registra a operação em cicom_private.access_history. A identidade do operador técnico corresponde ao papel do banco. Uma conta criada diretamente no provedor não recebe acesso automático.

## 4. Sessão e recuperação

Após a validação da senha, o servidor consulta o vínculo ativo na unidade. A política RLS exige uma sessão real por senha no Supabase. O cookie opaco Secure, HttpOnly e SameSite=Lax expira em até 12 horas. No modo local, o servidor mantém tokens apenas em memória, renova o acesso ao provedor e encerra a sessão local após 15 minutos sem interação. A verificação automática a cada 30 segundos não prolonga a sessão. Use Sair ao trocar de turno.

Em Authentication → URL Configuration, configure Site URL e Redirect URLs com a origem HTTPS exata da prévia autorizada, incluindo a barra final. Atualize os campos quando mudar o domínio da prévia. Não use curingas. Mantenha o modelo padrão Reset Password. A API usa PKCE com S256 e o endereço de retorno da implantação. Abra o e-mail no mesmo navegador e perfil em que solicitou a troca. O verificador permanece em cookie HttpOnly por até uma hora. O código de retorno é removido da barra de endereço. O servidor troca o código com o Supabase e solicita encerramento global das sessões após a alteração. Solicite outro link se o anterior expirou ou aponta para localhost.

Se a equipe optar pelo [modelo alternativo](../supabase/templates/recovery.html) com código numérico, use “Recebi um código”. A ativação inicial por link permanece disponível.

## 5. Sincronização sem intervenção do usuário

- **Origem** — confirmar com o responsável que a aba recebe novas respostas do Forms. Manter o compartilhamento restrito a Leitor. Revisar periodicamente os acessos diretos à planilha, que ficam fora das regras do painel.
- **Identidade técnica** — executar o importador em projeto separado com identidade federada OIDC da Vercel para Google Cloud, limitada ao projeto, equipe e ambiente aprovados. Emitir credenciais temporárias com escopo Sheets somente leitura. Impedir que prévias de branches obtenham credenciais de produção. Validar suporte e custo da execução a cada cinco minutos antes de aprovar a hospedagem.
- **Entrada** — agendamento autenticado no servidor, sem depender de aba aberta. Travar execuções concorrentes. Validar origem, aba, fuso, assinatura das 73 colunas e sete grupos de relatos. Reaproveitar o mapeador atual. Testes aparentes, múltiplas viaturas e ambiguidades ficam em revisão.
- **Identidade dos registros** — preferir ID estável da resposta. Se indisponível, manter uma chave de origem com carimbo validado e impressão digital protegida do conteúdo para conciliação. Número da linha serve apenas para localização. Colisões, alterações ou desaparecimentos exigem revisão. Nunca apagar histórico nem sobrescrever decisões administrativas na reimportação.
- **Minimização** — projetar campos permitidos antes da gravação. Excluir CI, nomes, fotos, links e respostas integrais por padrão. Tratar texto livre como potencial dado pessoal e restringir o acesso ao detalhe. Preservar o original na planilha. Separar dados importados, cadastro de viaturas e decisões administrativas.
- **Falhas** — gravar o lote validado e seu marcador de sucesso em transação. Em erro estrutural, manter a última versão válida, repetir com espera progressiva e alertar o responsável. No topo, mostrar “Atualizado às 14h35 · Manaus”. Após 15 minutos sem sucesso, mostrar “Dados desatualizados · última leitura às 14h35”. Se nunca houve carga, exibir “Aguardando primeira sincronização”. Nunca substituir falha por zeros ou dados fictícios.

## 6. Auditoria, privacidade e recuperação

Registrar entrada, falhas, ativações e suspensões, exportações, mudanças administrativas e lotes de importação. Incluir horário UTC, identificador do responsável, unidade, ação, registro, resultado e identificador da requisição. Exibir horário de Manaus. Registrar a alteração e a auditoria juntas. Permitir apenas inserção no histórico pelos papéis operacionais e enviar alertas de falhas repetidas ou acessos anômalos ao responsável autorizado.

Não registrar senhas, códigos, cookies, tokens, links de recuperação, respostas brutas ou conteúdo de fotos. E-mails de alerta devem conter apenas aviso genérico e link para a tela autenticada. Definir retenção, descarte, região de armazenamento, contratos, responsáveis e procedimento de incidentes com a instituição antes de usar dados reais.

Manter cópias criptografadas, testar restauração em ambiente isolado e reconciliar com a origem sem duplicar decisões. Em incidente, suspender sessões e importação, preservar evidências, rotacionar credenciais afetadas e comunicar os responsáveis. Em reversão de versão, manter a base protegida e bloquear gravações incompatíveis.

## 7. Antes do piloto

- Confirmar bloqueio do painel para cadastros sem vínculo e testar recuperação e renovação de sessão com conta sintética.
- Validar em HTTPS privado, substituir sessões locais por armazenamento protegido compartilhado e limitar tentativas por conta e origem.
- Antes de habilitar gravações operacionais, validar o modelo com o volume esperado, backups e recuperação de dados. A planilha deve permanecer somente para leitura.
- Não publicar em produção nem importar dados reais sem autorização institucional.


## 8. Persistência e prévia privada

A versão de teste grava a frota fictícia como um documento JSON por unidade em cicom_fleet_hml. Uma gravação exige a revisão consultada. Em caso de conflito, o servidor devolve HTTP 409 e o usuário deve recarregar o painel antes de decidir se a alteração continua necessária. O gatilho do banco registra revisão, UUID da conta, horário e hash do documento em cicom_private.fleet_events na mesma transação.

Além da sessão por senha e do vínculo ativo, a política exige um segredo do servidor gerado com 32 bytes aleatórios em hexadecimal. O banco mantém somente o SHA-256 do texto UTF-8 em cicom_private.gateway. A migração fecha o acesso por padrão. Em um ambiente novo, provisionar o hash por canal restrito e instalar o segredo correspondente somente no backend. A rotação exige atualizar ambos. Não incluir o segredo em logs, frontend ou Git. O teste SQL fleet.sql usa rollback e pressupõe uma base de homologação sem frota inicializada.

## 9. Prévia privada

O comando `npm run build:preview` gera somente a função de homologação, as rotas e o manifesto em `dist/preview`. Nunca publique a pasta dist inteira. A função aceita exclusivamente VERCEL_ENV igual a preview e o hostname atribuído à implantação. A versão local continua separada.

CICOM_KEY, CICOM_GATE e CICOM_SEAL ficam restritas ao ambiente Preview. A função cifra sessões com AES-256-GCM, vinculando cada registro ao hash do cookie. A chave CICOM_SEAL contém 32 bytes aleatórios codificados em hexadecimal. Trocar essa chave invalida a leitura de sessões anteriores. A política da tabela exige o segredo do servidor. A prévia da planilha usa a função cicom_sheet_session para verificar o servidor, a sessão por senha e suspensões explícitas. Dispensa o vínculo individual das seções anteriores, mantido no modo local. O SSO da Vercel restringe a entrada à equipe. Não desative essa proteção.

**Homologação protegida.** A primeira implantação da API Vercel foi classificada como production. Ela permanece cadastrada com as três URLs bloqueadas por regras de firewall e sem segredos de produção. Mantenha esses bloqueios. Não adicione domínios nem vincule a branch principal à publicação automática.

Para novos envios neste projeto já inicializado, omita o campo target e confirme que a resposta tem target nulo e estado READY. Acesse o endereço único da prévia com uma conta autorizada da equipe Vercel. Verifique o redirecionamento ao SSO para visitantes anônimos e a recusa HTTP 403 nos três endereços anteriores. Não crie links que dispensem a proteção.

### Envio automático em homologação

O servidor solicita a confirmação ao cadastrar e a recuperação quando o usuário escolhe “Esqueci minha senha”. Um endereço já confirmado pode receber uma resposta de sucesso sem novo envio de confirmação. O SMTP não altera a autorização do P4.

Para usar a configuração automatizada, forneça as variáveis abaixo no ambiente local seguro ou em `.env.email` com permissão 600, ignorado pelo Git. Não use no navegador, no repositório ou na Vercel.

- `SUPABASE_ACCESS_TOKEN` — token temporário da Management API com permissão de editar Auth na homologação. Revogue após o ajuste.
- `CICOM_MAIL_PROVIDER` — `resend` para domínio verificado ou `gmail` apenas para testes com conta dedicada autorizada.
- `CICOM_SENDER` — endereço desse domínio ou da conta Gmail dedicada.
- `CICOM_SMTP_PASSWORD` — chave de envio do Resend restrita ao domínio ou senha de aplicativo Google de 16 letras. Nunca use a senha de acesso ao Gmail.

Execute `npm run email:hml` para consultar a configuração e `npm run email:hml -- --apply` para gravar SMTP e substituir os modelos de confirmação e recuperação pelos textos em português. Guarde antes uma cópia dos modelos personalizados. O comando não troca URLs, não envia e-mails de teste e não concede acesso. Remova as credenciais locais depois do uso e mantenha ativa a credencial SMTP armazenada pelo Supabase.

Valide com uma nova conta de teste consentida, confirme o recebimento e o retorno à prévia privada. Solicite a recuperação e use o código no app. Na prévia privada, teste a entrada sem vínculo e a recusa de uma sessão suspensa. Não registre links, códigos ou senhas.

### Google Sheets na prévia privada

A função usa exclusivamente o painel de consulta. Sem autorização Google, as consultas falham sem exibir dados alternativos. Não há gravação na planilha. Habilite a identidade OIDC da equipe na Vercel. Use uma conta de serviço dedicada, somente Leitora do arquivo necessário, sem funções administrativas no Google Cloud. A federação permite atuar como essa conta, portanto remova permissões excedentes antes de configurar.

Execute uma única vez `bash google-preview.sh` no Google Cloud Shell após enviar o arquivo de scripts. O script cria um pool exclusivo, valida a equipe e o projeto da Vercel e limita a identidade ao ambiente Preview. Se o pool já existir, confira a configuração antes de prosseguir. Configure SHEETS_PROJECT_NUMBER com o número exibido e confira SHEETS_ACCOUNT e SHEETS_URL exclusivamente em Preview. Faça nova implantação privada. O teste final exige uma sessão confirmada e a verificação da aba e dos prefixos pelo responsável. Para revogar a federação, desative o provedor cicom-preview no pool cicom-vercel.
