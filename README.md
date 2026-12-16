# Frota • 24ª CICOM

Monorepo com interface web, adaptador Google Apps Script e regras de domínio compartilhadas. Não inclua dados operacionais ou credenciais.

## Execução

Use Node.js 22 ou 24, npm e Python 3. Na raiz, execute `npm ci` e `npm start`. Acesse http://127.0.0.1:3000. Use apenas dados fictícios. O navegador armazena as alterações na chave localStorage `cicom:demo:v1`. Remover essa chave e recarregar reinicia a simulação. Não há sincronização entre abas ou usuários.

Para validar, execute `npm test`. A suíte usa Chromium em /usr/bin/chromium ou CHROME_PATH. Em outro ambiente, se necessário, instale o navegador com `npx playwright install chromium`. O teste HTTP sobe um servidor temporário de loopback.

## Estrutura

- apps/web contém a interface Vanilla JS, os componentes Lucide, o painel, a fonte IBM Plex Sans empacotada pelo build, o simulador e o serviço de dados.
- packages/core reúne validações, permissões, recorrências, ingestão em memória, conferências e manutenção. Uma reincidência é uma nova ocorrência com o mesmo prefixo, categoria e descrição normalizada por espaços externos e caixa. Validar essa heurística antes de uso real.
- apps/gas contém o manifesto e as entradas do Apps Script. scripts/build.js gera dist/demo/index.html e dist/gas/{Index.html,Code.gs,appsscript.json} separadamente. A constante DEMO é definida no build. Não há seletor de produção no navegador.
- tests contém os testes de domínio, servidor simulado e interface.

## Operação em demonstração

Use o sino para conferir respostas pendentes. Abra uma viatura para consultar históricos. Defeitos reúne as atividades e o acompanhamento de manutenção. Abra a ocorrência, escolha a situação e registre a providência. A restrição do veículo depende de decisão administrativa. O perfil de demonstração é Administrador. Relatórios filtram defeitos por registro e imprimem os critérios selecionados. O botão Exportar CSV baixa o resultado filtrado em UTF-8 com ponto e vírgula, aberto direto no Excel em português, e neutraliza células iniciadas por fórmula. Esta semana começa na segunda-feira e Este mês começa no dia 1, ambos até hoje em Manaus. Nenhuma falta é inferida.

## Limites e implantação futura

Não implantar em produção. Os cinco arquivos legados citados no plano não estavam disponíveis para comparação na criação desta versão. Antes de migrar, revisar os arquivos originais e reconciliar regras e históricos em uma cópia autorizada. O código novo não altera a origem.

A Fase 3 conta com um adaptador para homologação em Google Sheets. Consulte o [guia de integração](apps/gas/README.md). A suíte local simula os serviços do Google. O mapeamento real, a validação das identidades, a ativação da captura e o envio de notificações permanecem pendentes.

Configurar permissões mínimas, retenção, destinatários autorizados e preferências. Configurações hoje exibe parâmetros e auditoria local. Gestão de usuários, notificações reais, PDF e Excel integrados estão pendentes. Homologar com dados sintéticos, testar acessibilidade manualmente, revisar segurança e obter aprovação institucional antes de publicação restrita.

## Validação local

A suíte verifica 6 módulos em 7 larguras, pesquisa, recorrência, cadastro, armazenamento, escape de HTML, conferência e mudança de situação. Testes Node verificam duplicidade por ID, preservação de respostas, escopo de perfis e recusa do backend com serviços simulados. Não houve teste com Workspace real nem certificação WCAG.

### Ficha de viatura
Em Viaturas, use Abrir para acessar o histórico e os registros vinculados. Administradores podem editar a identificação interna opcional e única, modelo e observações. O prefixo é a chave de vínculo e permanece fixo. O histórico registra valores anteriores e novos. A versão do cadastro detecta edições desatualizadas ao salvar na demonstração. O armazenamento local não oferece transações entre abas.

### Checklists e conferências
Filtre pela data de envio em Manaus, viatura, situação, turno e presença de relato. Os totais acompanham a seleção. Campos de serviço e turno sem valor permanecem sem preenchimento. Em Abrir, confira as respostas originais e inclua uma observação opcional. Operadores e administradores podem confirmar uma vez por ciclo. Apenas administradores podem reabrir com motivo obrigatório. A reabertura devolve o registro às pendências e mantém as decisões anteriores no histórico. A conferência não altera defeitos nem a disponibilidade da viatura. A demonstração guarda tudo no navegador e não consulta o Forms.

### Atividades em Defeitos
A grade unificada ordena os registros por data de abertura, com os mais recentes primeiro em cada grupo e os resolvidos no fim. Pesquise pelo prefixo, descrição, situação ou responsável e filtre por categoria. Por padrão, o sino seleciona pendências administrativas e conferências abertas. O indicador de manutenção mostra as ocorrências em manutenção ou aguardando peça.

A grade mantém as pendências existentes sem oferecer criação manual. A ingestão por e-mail ainda não está ativa. Marcar a caixa abre a confirmação correspondente. Conferir uma resposta e resolver o defeito associado são decisões independentes. A liberação exige administrador e providência registrada. Ocorrências liberadas ficam encerradas. Administradores podem reabrir pendências e conferências com justificativa. Não há notificações externas nem geração de faltas por horário.

### Configurações e avisos locais

Em Configurações, expanda cada perfil para consultar suas ações permitidas. A consulta usa as regras do domínio e mantém o perfil da sessão. A atribuição de acessos institucionais continua no servidor.

Na demonstração, escolha os avisos de checklists, pendências e defeitos. A seleção fica em localStorage na chave `cicom:demo:alerts:v1`. Remova a chave e recarregue para restaurar os padrões. O sino abre a seleção de atividades em aberto ou as configurações quando tudo está silenciado. O contador lateral continua somando todas as conferências e pendências administrativas abertas. Nenhum aviso é enviado por e-mail.

Para validar a origem diretamente pelo Node com uma conta de serviço, consulte o [guia de leitura do Google Sheets](apps/sheets/README.md).
