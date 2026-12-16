# Fase 3 · Homologação restrita

O adaptador lê a planilha vinculada ao Forms. O Gmail não fornece as respostas. O código não instala gatilhos, não envia e-mails e não publica o aplicativo. Os testes usam serviços simulados e dados fictícios.

## Configuração de teste

1. Execute `npm ci` e `npm test` na raiz. Use apenas os três arquivos gerados em `dist/gas` em um projeto Apps Script privado de homologação. Mantenha a demonstração separada.
2. Para testar, prepare duas planilhas fictícias distintas. Conceda à conta de sincronização somente leitura da origem e edição da base. Na origem use o fuso America/Manaus e uma aba com cabeçalhos únicos na primeira linha. Na base crie a aba Eventos com apenas `CICOM-v1` em A1. Proteja o acesso à base e ao projeto. O escopo de planilhas permite escrita, portanto as permissões do Drive são importantes.
3. Em Propriedades do script, configure uma chave `role:<email em minúsculas>` por usuário autorizado. Valores aceitos são Administrador, Operador e Consulta. A propriedade `integration` recebe um JSON como o exemplo fictício abaixo. Nunca versione a configuração real.

```json
{
  "source": "ID_ORIGEM_TESTE",
  "store": "ID_BASE_TESTE",
  "gid": 9,
  "headers": ["Quando", "Código", "Relato"],
  "columns": {"date": "Quando", "prefix": "Código", "issue": "Relato"},
  "noIssue": ["Não"],
  "triggerOwner": "admin@example.invalid"
}
```

Use o gid numérico da aba e os títulos exatos na ordem original. A data de envio deve ser uma célula de data e hora. O cadastro atual aceita prefixos de 2 a 20 caracteres alfanuméricos ASCII ou hífen. Valide essa convenção antes de importar. Configure noIssue com as respostas exatas que significam ausência de relato. Um texto não vazio fora dessa lista gera um defeito para avaliação. O registro não altera automaticamente a disponibilidade da viatura.

Campos opcionais em columns incluem id, driver, service, shift e category. Prefira uma coluna id estável e única. Sem ela, a identificação depende da linha em uma origem que só recebe acréscimos ao final. Nunca ordene ou reutilize linhas. Alterações, exclusões e inconsistências detectadas interrompem a sincronização. Confira a origem e a versão da configuração antes de retomar. Preserve o histórico.

## Validação

- Com perfil Administrador, execute no editor privado `previewHistory_` pelo depurador e examine o retorno. A prévia lê as respostas, portanto exige permissão além do acesso aos cabeçalhos. Não grava eventos. Confira total, existing, candidates e reports.
- Com autorização para gravar na base, execute `importHistory_` e compare imported com candidates. Repita e confira imported igual a zero. Teste com uma nova resposta fictícia e valide a conferência, o defeito associado e a autoria no histórico.
- Para captura periódica, somente após aprovação, configure no editor um acionador de tempo para `capture_` com a conta administradora indicada em triggerOwner. Confira falhas no histórico de execuções e remova o acionador para interromper. A captura relê a origem inteira e a interface requer atualização. Não há captura instantânea nem notificação externa.
- Cadastre as viaturas autorizadas antes de avaliar os defeitos. Verifique os três perfis e a recusa de identidades vazias. A API exige a revisão atual da base ao salvar. Em conflito, recarregue e confira o registro antes de repetir a ação.

## Limites antes de produção

O servidor grava eventos JSON em uma única coluna com trava de script e rejeita eventos acima de 49.000 caracteres. Cada gravação começa por uma chave de abertura JSON, evitando que o Sheets interprete respostas como fórmulas. O histórico contém respostas e dados pessoais. Ele é reconstruído a cada leitura com as regras do domínio. Teste migrações e desempenho antes de alterar essas regras. A planilha é editável por quem tem acesso direto e não é um registro inviolável.

O aplicativo requer identidade Google verificável. Valide a disponibilidade do e-mail ativo e o isolamento do armazenamento no modo de execução escolhido. Não conceda edição direta da base aos operadores para contornar limitações de identidade. Todos os perfis com leitura veem as respostas originais da unidade. Antes de usar dados reais, valide a necessidade desse acesso, retenção, política de cópias, destinatários e autorização institucional. Nenhuma implantação pública está prevista.

## Sincronização com CLASP

Use Node 22.14+ ou 24 e execute `npm ci` na raiz. O CLASP fica instalado no projeto. Em uma nova cópia, duplique `.clasp.example.json` como `.clasp.json` e informe o ID do projeto existente. Confirme o ID nas configurações do Apps Script. Ative a API do Apps Script na conta operacional se necessário.

Autentique o CLASP pelo Google na máquina de desenvolvimento. Para limitar o consentimento, use um diretório privado separado, com uma cópia de `.clasp.json` apontando rootDir para o diretório atual e um manifesto local contendo apenas os escopos `https://www.googleapis.com/auth/script.projects` e `https://www.googleapis.com/auth/userinfo.email`. Execute o binário do projeto com `login --use-project-scopes` nesse diretório. Mantenha o manifesto de autorização fora do build. Os scripts aceitam as credenciais padrão do CLASP ou o arquivo privado `.clasp-credentials/.clasprc.json` na raiz do repositório.

1. Execute `npm run gas:status` e confira os três arquivos em dist/gas. A versão de demonstração fica fora do envio.
2. Execute `npm run gas:backup`. Cada execução faz um pull em um diretório novo dentro de .gas-backups, com inventário SHA-256. Essa cópia inclui código e manifesto. Dados da planilha, propriedades, gatilhos e implantações ficam fora do backup.
3. Revise o conteúdo de remote no backup, compare com dist/gas e reconcilie código, funções, bibliotecas, gatilhos e permissões. Preserve uma cópia privada durável antes de alterar o remoto. Nunca edite o backup. Se houver uso em produção, aguarde autorização antes de alterar a versão de trabalho que gatilhos podem executar.
4. Para atualizar somente o código de desenvolvimento após revisão, use `npm run gas:push -- .gas-backups/NOME_DO_BACKUP`. O comando testa, verifica a integridade da cópia, refaz a leitura, interrompe em caso de mudança ou arquivo remoto ausente do build, executa `clasp push` e confere o resultado por novo pull. Evite edições simultâneas durante o envio. O Google não oferece uma trava entre a leitura e o push. Se a conferência final falhar, o envio pode já ter ocorrido. Revise a cópia mais recente antes de repetir.

O comando direto `clasp push` usa o build existente e ignora as verificações do script. Não use envio forçado, implantação ou compartilhamento público. Para restaurar, compare uma nova cópia remota com a versão de referência e recupere os arquivos em uma área de trabalho separada antes de revisar e sincronizar.

### Instalador para Windows

Extraia todo o ZIP em uma pasta privada e local, fora de pastas sincronizadas. Execute `Instalar-Windows.cmd` na raiz. O instalador oferece Node.js LTS pelo WinGet se o Node estiver ausente, instala as dependências fixadas no lockfile e executa `npm run gas:setup`. Informe o ID do Apps Script quando solicitado. Se já houver .clasp.json, o programa reutiliza o vínculo.

Confira a conta operacional no navegador padrão e autorize o CLASP pelo Google. Uma verificação adicional pode ser exigida. Se a API do Apps Script estiver desativada, confira https://script.google.com/home/usersettings com a conta operacional. Depois de resolver a pendência, execute o instalador novamente.

O fluxo termina após baixar o código remoto e o manifesto em uma pasta nova dentro de .gas-backups. Confira a mensagem de sucesso e o caminho mostrado. Proteja essa pasta e .clasp-credentials. Nunca compartilhe essas pastas, o endereço de retorno ou os códigos do Google. O instalador não executa push nem implantação. Para testes de interface em Windows sem Chromium configurado, instale o navegador com `npx playwright install chromium` antes de rodar `npm test`.

### Consentimento próprio no Google Cloud

Use um projeto institucional autorizado. Em Google Auth Platform, configure a marca, o e-mail de suporte e o contato. Para uma conta Gmail comum, escolha público externo, mantenha o status de teste e inclua a conta operacional nos usuários de teste. Confira os escopos em Acesso a dados. Não publique o aplicativo. O Google poderá exigir verificação em duas etapas ou renovação periódica do consentimento.

**Acesso do sistema à planilha**

No editor do Apps Script, confira em Configurações do projeto qual projeto do Google Cloud está associado. A identidade de consentimento do aplicativo é definida pelo projeto padrão do Cloud vinculado ao script. O Apps Script gerencia o OAuth durante a execução, com os escopos do manifesto em apps/gas/appsscript.json. O JSON do cliente de computador nunca deve ser enviado ao Apps Script, ao HTML ou ao repositório.

Antes de alterar um vínculo existente, revise bibliotecas, APIs, acionadores e implantações. Uma troca pode revogar autorizações anteriores e exigir nova autorização dos usuários. A troca de um projeto automático para um projeto padrão não pode ser desfeita para voltar ao automático. Após a revisão e autorização institucional, use o número do projeto Cloud em Configurações do projeto → Alterar projeto. Valide primeiro em uma cópia privada com dados fictícios. O administrador precisa comprovar que o modo de execução identifica cada usuário e aplica as permissões previstas.

**Acesso de desenvolvimento pelo Windows**

1. Ative a Google Apps Script API no projeto Cloud usado pelo CLASP e confira a API em https://script.google.com/home/usersettings na conta operacional.
2. Em Google Auth Platform → Clientes, crie um cliente do tipo Aplicativo para computador. Baixe o JSON e mantenha o nome original client_secret...json. Coloque somente esse JSON ao lado de Instalar-OAuth.cmd na pasta extraída, em local privado.
3. Execute Instalar-OAuth.cmd. Ele usa a opção --creds do CLASP e exige o arquivo próprio. O consentimento solicita script.projects para gerenciar projetos de script e userinfo.email para identificar a conta. Esse acesso abrange os projetos acessíveis à conta. O instalador executa apenas a leitura do projeto indicado e o backup. Uma credencial de outro cliente no perfil local padrão é substituída após login bem-sucedido.
4. Confira o nome do aplicativo e escolha a conta operacional no navegador. Não compartilhe o JSON, tokens ou URL de retorno. O login no Windows não autentica a sessão na nuvem nem concede acesso à planilha ao sistema.

### Perfil de checklist com 73 colunas

Na propriedade privada integration, use `"profile":"checklist73"`, `"sourceTimeZone":"America/Puerto_Rico"` se esse for o fuso da origem, e `"noIssue":[]` para começar com as regras básicas. Mantenha source, store, gid, triggerOwner e headers com os 73 títulos exatos na ordem original, inclusive repetições. Esse perfil dispensa columns. Não altere o fuso da planilha. A interface apresenta os horários em Manaus.

O carimbo de envio vem de A. B identifica a viatura, C informa o turno e F é exibido como nome informado no checklist. Os espaços junto ao hífen são removidos apenas na chave de associação. As 73 respostas são preservadas por posição. A data adicional de BS não substitui o carimbo de envio. Os links de imagens são preservados sem baixar os arquivos.

Q, AA, AE, AL, AR, BC e BM encerram os sete grupos. Cada grupo produz no máximo um relato por checklist. O texto livre e os itens marcados COM ALTERAÇÃO ou CARECA são reunidos. Ausência de texto, sem alteração, sem alterações, S.A e S/A não geram relato por si só. As opções NÃO e NÃO POSSUI nos itens ficam para conferência. Os relatos são preliminares e não mudam a disponibilidade da viatura.

Consulte review na prévia privada. Linhas com possível teste, identificação incompatível ou observação composta só por números, pontos, espaços e hífens ficam fora do lote, sem exclusão na fonte. Resolva as exceções em uma cópia privada ou revise as regras antes de habilitar captura. Como o identificador usa a posição da linha, preserve a ordem e não reutilize linhas. O perfil exige uma base nova ou migração previamente validada.
