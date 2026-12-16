# Validação privada via Google Sheets API

Este leitor Node funciona sem CLASP e sem chave privada de conta de serviço. A sessão local usa as credenciais de desenvolvimento do Google Cloud para solicitar à IAM Credentials uma credencial de 15 minutos em nome da conta de serviço, com escopo spreadsheets.readonly. O Google Cloud CLI armazena a autorização renovável do usuário no computador. Proteja a sessão do Windows.

## Configuração

- Habilite Google Sheets API e IAM Service Account Credentials API no projeto da conta de serviço. Confirme o acesso Leitor à planilha e evite conceder papéis administrativos à conta de serviço.
- O usuário que executar a validação precisa de iam.serviceAccounts.getAccessToken somente na conta de serviço de destino. Prefira um papel personalizado limitado a essa permissão. O papel predefinido Criador de token da conta de serviço inclui permissões adicionais. Restrinja o vínculo à conta específica e a usuários autorizados.
- Instale Node.js 24 LTS e Google Cloud CLI. Extraia o ZIP em pasta privada e execute Validar-Planilha.cmd. Informe o e-mail da conta de serviço e o link da aba com gid. Autorize a sua conta de desenvolvimento no navegador. O script usa uma configuração local em %LOCALAPPDATA%\\CICOM\\gcloud. Para revogar o login use, no Prompt de Comando, `set "CLOUDSDK_CONFIG=%LOCALAPPDATA%\CICOM\gcloud"` e depois `gcloud auth application-default revoke`.
- Em um servidor já autenticado via ADC, defina SHEETS_ACCOUNT e SHEETS_URL em variáveis de ambiente privadas. Execute `npm ci` e `npm run sheets:check`. A opção `npm run sheets:check -- --watch` repete a validação em intervalos de cinco minutos até Ctrl+C ou a primeira falha.

## Limites

A saída contém totais. A leitura de A até BU é mantida em memória durante a validação. Cada rodada reconstrói uma prévia sem gravar respostas, baixar anexos, modificar permissões ou atualizar o painel. A contagem de viaturas considera os prefixos observados nas linhas aceitas. Confirme se a aba recebe novas respostas do Forms antes de ativar uma rotina contínua. Nenhum registro administrativo é mesclado nesta etapa.

Se ocorrer erro na emissão, confira a autorização do usuário para a conta de serviço e a API IAM Credentials. Se ocorrer erro na consulta, confira a Sheets API, a permissão de leitura e a aba. Se os títulos ou a ordem mudarem, revise o mapeamento antes de atualizar a assinatura do cabeçalho.
