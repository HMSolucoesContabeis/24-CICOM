# 24ª CICOM · Acesso web privado

**Blueprint para decisão · v1**

Escopo exclusivo da versão web com autenticação por e-mail. As regras abaixo são propostas para homologação. Nenhuma implantação ou transferência de dados fica autorizada por este documento.

## 1. Experiência de quem está de serviço

**Uma URL fixa, uma conta por pessoa e entrada direta na visão geral.** O usuário nunca precisa conhecer a planilha, acessar o Cloud Console, instalar programas ou usar o telefone da conta operacional.

| Momento | O que a pessoa vê | O que o sistema verifica |
|---|---|---|
| Primeiro acesso | Convite individual, criação de senha e cadastro de autenticador pessoal ou institucional | Convite válido, e-mail confirmado, vínculo ativo com a unidade e segundo fator |
| Início de sessão | E-mail, senha, botão Entrar e código do autenticador | Identidade, nível de autenticação e sessão válida |
| Trabalho diário | Painel existente, filtros e ações disponíveis para o perfil | Permissão sobre cada registro e ação, mesmo em chamadas diretas à API |
| Ação sensível | Resumo da ação e confirmação curta. Código apenas se a verificação recente expirou | Perfil, segundo fator recente, versão do registro e justificativa quando exigida |
| Inatividade | Aviso com um minuto de antecedência e botão Continuar | Atividade humana recente e validade máxima da sessão |
| Troca de turno | Sair visível no menu do usuário e atalho Bloquear tela | Encerramento no servidor e limpeza de todas as abas |

### Tela de entrada

Manter IBM Plex Sans, fundo cinza-claro e azul-marinho da aplicação. Um formulário central de até 400 px, com unidade, título “Acessar o painel”, e-mail, senha com opção de exibir, botão “Entrar” e link “Esqueci minha senha”. Sem cadastro público ou estatísticas antes da entrada. O segundo fator aparece na etapa seguinte. Permitir colar códigos, usar gerenciador de senhas e navegar por teclado. Garantir foco visível e erros anunciados por leitor de tela.

- **Senha incorreta ou conta desconhecida** — “Não foi possível entrar. Confira seus dados ou recupere a senha.”
- **Recuperação** — “Se houver uma conta habilitada, você receberá as instruções.” Link único, curto, restrito ao domínio aprovado. A troca encerra sessões anteriores e mantém a exigência do segundo fator.
- **Perda do dispositivo** — atendimento institucional com verificação de identidade independente, aprovação registrada, revogação das sessões e novo cadastro do fator. A equipe deve dispor de alternativa institucional para quem não usa celular pessoal. Nunca pedir códigos por chat.
- **Sessão expirada** — voltar à página e aos filtros após autenticar a mesma pessoa. Conservar somente parâmetros permitidos em memória. Nunca repetir automaticamente uma gravação. Ao trocar de usuário, descartar todo o contexto.

## 2. Arquitetura proposta

```mermaid
flowchart LR
    U[Navegador] -->|HTTPS e cookie de sessão| A[Aplicação e API na Vercel]
    A -->|Identidade e MFA| S[Supabase Auth]
    A -->|Sessão e regras por unidade| P[(PostgreSQL privado)]
    F[Google Forms] --> G[Planilha original]
    T[Agendador privado] --> W[Importador isolado]
    W -->|Credencial temporária de leitura| G
    W -->|Somente ingestão| P
```

O navegador acessa a API no mesmo domínio. A API devolve somente os campos e a página de registros solicitados. O painel lê a última sincronização concluída, inclusive quando o Google estiver temporariamente indisponível. A conta de serviço nunca representa um usuário do painel.

**Limite da proteção** — HTTPS em todos os trajetos e criptografia em repouso no banco e nas cópias. O servidor precisa processar dados legíveis para aplicar permissões, filtrar e gerar relatórios. Isso impede prometer criptografia ponta a ponta entre dispositivos. Reduzir ao mínimo os campos que chegam a cada componente.

## 3. Perfis e decisões administrativas

Manter os papéis de `packages/core`. Validar a matriz em testes antes de abrir o acesso. A restrição de exportação e a capacidade de gerir usuários são propostas novas.

| Ação na própria unidade | Consulta | Operador | Administrador |
|---|:---:|:---:|:---:|
| Painel, viaturas e relatos com campos reduzidos | Sim | Sim | Sim |
| Conferir checklist e registrar avaliação inicial | — | Sim | Sim |
| Atualizar e resolver pendência existente | — | Sim | Sim |
| Cadastrar ou editar viatura, reabrir, restringir ou liberar | — | — | Sim |
| Consultar auditoria da unidade | — | — | Sim |
| Gerar CSV ou relatório oficial para impressão | — | — | Com permissão de exportação |
| Convidar, suspender ou alterar perfis | — | — | Com permissão de gestão |

**Regras invariantes**

- Perfil inicial sem vínculo ativo tem acesso negado. A unidade e o papel vêm de um cadastro protegido associado ao ID do Supabase Auth. Ignorar permissões declaradas no navegador ou em metadados editáveis pelo usuário.
- O administrador inicial é provisionado por responsável institucional identificado. Impedir autopromoção, concessão de privilégios acima dos próprios e remoção do último gestor ativo. Registrar concessões e revogações.
- Conferir um checklist preserva o estado da viatura. Restrições e liberações continuam exigindo decisão administrativa. Nenhum perfil ganha acesso automático ao conteúdo integral do formulário.
- Validar exportação no servidor. Aplicar os mesmos filtros e limites de visibilidade da tela, neutralizar fórmulas no CSV e identificar o responsável, horário e unidade no relatório oficial. O controle não impede fotos da tela ou cópias manuais.

## 4. Sessão, API e banco

**Parâmetros iniciais para teste com a equipe** — sessão máxima de 12 horas, bloqueio após 15 minutos sem interação e janela de 10 minutos para reutilizar o segundo fator em ações sensíveis. Ajustar conforme turnos e uso de computadores compartilhados. Consultas automáticas nunca renovam a inatividade.

1. Desativar cadastro público no Supabase Auth. Aceitar convites de uso único vinculados ao e-mail e perfil aprovados. Usar SMTP institucional autorizado, URLs de retorno exatas e uma página de confirmação antes de consumir o link. Limitar tentativas por IP e conta, com atraso progressivo e desafio adicional só diante de abuso.
2. Centralizar a autenticação na API. Após validar o usuário no Supabase e confirmar o segundo fator, emitir cookie opaco aleatório `__Host-cicom` com Secure, HttpOnly, Path=/ e SameSite=Lax. Guardar somente o hash do identificador de sessão e proteger os tokens do provedor com criptografia no servidor. Renovar o identificador após autenticação e mudança de privilégio. Nunca expor tokens em URLs do painel ou armazenamento persistente do navegador.
3. A cada requisição, verificar sessão ativa, conta habilitada, vínculo, unidade, ação e registro. Exigir validação recente para gerir usuários, exportar, restringir ou liberar viaturas. Suspensões e reduções de perfil invalidam as sessões na mesma transação. Impedir a próxima requisição mesmo com token ainda válido. Ao receber uma negativa, ocultar o conteúdo e limpar o estado. Avisar abas abertas e verificar a sessão ao retomar o foco. Dados já vistos não podem ser recolhidos remotamente.
4. Exigir origem exata e proteção CSRF nas mutações. Aplicar limites de tamanho, paginação, validação de campos, consultas parametrizadas e controle de versão. Em conflito, mostrar “Este registro mudou. Revise a versão atual antes de salvar.” Usar chaves de idempotência para impedir cliques duplicados.
5. Aplicar HSTS, CSP restrita com nonce ou hash, proteção contra incorporação em frames e `Cache-Control: private, no-store` para conteúdo autenticado. Desativar cache compartilhado, gravação de sessão e rastreamento de terceiros. Tratar respostas do Forms como texto não confiável.
6. Manter tabelas em esquema privado sem acesso direto pela Data API. Usar papéis de banco separados para aplicação, importação, gestão e migrações. O papel de execução não é proprietário e não possui BYPASSRLS. Ativar políticas de segurança por linha (RLS), com filtros de leitura e escrita vinculados à unidade. Fixar o contexto verificado apenas na transação atual e testar reutilização de conexões. Negar acesso sem contexto. Limitar colunas sensíveis por projeções e privilégios específicos.
7. Isolar o cliente administrativo do Supabase Auth nas rotas de gestão. Nenhuma chave privilegiada no frontend ou na API de consultas. Proteger segredos por ambiente, rotacioná-los após suspeita de exposição e exigir MFA também dos administradores da infraestrutura.

## 5. Sincronização sem intervenção do usuário

- **Origem** — confirmar com o responsável que a aba recebe novas respostas do Forms. Manter o compartilhamento restrito a Leitor. Revisar periodicamente os acessos diretos à planilha, que ficam fora das regras do painel.
- **Identidade técnica** — executar o importador em projeto separado com identidade federada OIDC da Vercel para Google Cloud, limitada ao projeto, equipe e ambiente aprovados. Emitir credenciais temporárias com escopo Sheets somente leitura. Impedir que prévias de branches obtenham credenciais de produção. Validar suporte e custo da execução a cada cinco minutos antes de aprovar a hospedagem.
- **Entrada** — agendamento autenticado no servidor, sem depender de aba aberta. Travar execuções concorrentes. Validar origem, aba, fuso, assinatura das 73 colunas e sete grupos de relatos. Reaproveitar o mapeador atual. Testes aparentes, múltiplas viaturas e ambiguidades ficam em revisão.
- **Identidade dos registros** — preferir ID estável da resposta. Se indisponível, manter uma chave de origem com carimbo validado e impressão digital protegida do conteúdo para conciliação. Número da linha serve apenas para localização. Colisões, alterações ou desaparecimentos exigem revisão. Nunca apagar histórico nem sobrescrever decisões administrativas na reimportação.
- **Minimização** — projetar campos permitidos antes da gravação. Excluir CI, nomes, fotos, links e respostas integrais por padrão. Tratar texto livre como potencial dado pessoal e restringir o acesso ao detalhe. Preservar o original na planilha. Separar dados importados, cadastro de viaturas e decisões administrativas.
- **Falhas** — gravar o lote validado e seu marcador de sucesso em transação. Em erro estrutural, manter a última versão válida, repetir com espera progressiva e alertar o responsável. No topo, mostrar “Atualizado às 14h35 · Manaus”. Após 15 minutos sem sucesso, mostrar “Dados desatualizados · última leitura às 14h35”. Se nunca houve carga, exibir “Aguardando primeira sincronização”. Nunca substituir falha por zeros ou dados fictícios.

## 6. Auditoria, privacidade e recuperação

Registrar entrada, falhas, alterações de perfil, exportações, mudanças administrativas e lotes de importação. Incluir horário UTC, identificador do responsável, unidade, ação, registro, resultado e identificador da requisição. Exibir horário de Manaus. Registrar a alteração e a auditoria juntas. Permitir apenas inserção no histórico pelos papéis operacionais e enviar alertas de falhas repetidas ou acessos anômalos ao responsável autorizado.

Não registrar senhas, códigos, cookies, tokens, links de recuperação, respostas brutas ou conteúdo de fotos. E-mails de alerta devem conter apenas aviso genérico e link para a tela autenticada. Definir retenção, descarte, região de armazenamento, contratos, responsáveis e procedimento de incidentes com a instituição antes de usar dados reais.

Manter cópias criptografadas, testar restauração em ambiente isolado e reconciliar com a origem sem duplicar decisões. Em incidente, suspender sessões e importação, preservar evidências, rotacionar credenciais afetadas e comunicar os responsáveis. Em reversão de versão, manter a base protegida e bloquear gravações incompatíveis.

## 7. Critérios para liberar a versão web

| Etapa | Evidência necessária |
|---|---|
| Protótipo privado | Login, convite, recuperação, troca de turno e bloqueio utilizáveis em celular e computador compartilhado, com dados fictícios |
| Autorização | Testes de API e banco impedem troca de ID, acesso entre unidades, elevação de perfil, edição via Consulta e exportação indevida |
| Sessões | Logout em várias abas, revogação imediata na API, fator perdido, link reutilizado e sessão expirada testados. Nenhum dado do usuário anterior aparece ao voltar |
| Importação | Repetição, reordenação, lote incompleto, mudança de cabeçalhos e indisponibilidade do Google testados. Sem duplicidade ou mudança automática de situação |
| Operação | Restauração ensaiada, custos verificados, responsáveis nomeados e alertas testados. Nenhum segredo no pacote web, nas prévias ou nos logs |
| Produção | Aprovação institucional da infraestrutura e do tratamento dos dados, seguida de autorização expressa para implantar |

**Decisões a validar na homologação** — segundo fator viável para todos os turnos, duração da sessão, quem pode exportar e gerir usuários, campos necessários por perfil e prazos de retenção. O piloto começa com dados fictícios e ambientes isolados. A versão web não depende de CLASP, Cloud Shell ou instalação no computador do usuário.

### Referências técnicas

[Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa) · [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Vercel OIDC](https://vercel.com/docs/oidc) · [Google Workload Identity Federation](https://cloud.google.com/iam/docs/workload-identity-federation) · [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

## Protótipo local de acesso

Execute `npm run access` após instalar as dependências. Abra http://127.0.0.1:3100 e use exclusivamente a conta fictícia exibida no terminal. O terminal simula o autenticador e a caixa de entrada. O código vale por dois minutos e permite cinco tentativas. O link de recuperação vale por dez minutos e funciona uma única vez. Reiniciar o processo descarta tudo.

O servidor de teste atende somente na interface local. A confirmação termina em uma tela isolada, sem sessão operacional ou acesso ao painel. Não publique esse servidor. A saída de credenciais fictícias no terminal, o cookie local e o armazenamento temporário são exclusivos da simulação. Para homologação, substituir o simulador pelo Supabase Auth dedicado, com convites, autenticador real, políticas da unidade e sessões revogáveis conforme a seção 4.

## Homologação local com Supabase

Execute `npm run access:hml` e acesse http://localhost:3101 em Chromium. O servidor lê apenas a chave publicável do projeto de homologação em `CICOM_KEY` no arquivo local ignorado `.env.hml`. A origem do Supabase é fixa. Use somente contas de teste com e-mail confirmado, senha de pelo menos 12 caracteres e autenticador TOTP já verificado. A simulação em `npm run access` continua independente.

O vínculo em `public.cicom_memberships` deve ser provisionado pela administração antes do login. Começa inativo. Não existem permissões de escrita para clientes. A política permite ler apenas o próprio perfil ativo após MFA. Alterações invalidam tokens anteriores pela data de emissão. O teste SQL em `supabase/tests/access.sql` usa transação com rollback em homologação.

O servidor guarda o token de acesso somente em memória e descarta o refresh token. O desafio expira em dois minutos. A sessão local dura no máximo 15 minutos, sem renovação. O navegador recebe um cookie opaco. A tela consulta o vínculo ao retornar ao foco e a cada 30 segundos. Ainda não há rotas de frota. Este servidor local não deve ser implantado.

Antes do piloto, desativar cadastro direto em Authentication > Providers, validar convites, inscrição do autenticador e recuperação em domínio aprovado, testar uma conta sintética ponta a ponta e implementar sessões persistentes revogáveis e autorização por ação. O cadastro direto no provedor não concede vínculo.

### Primeiro acesso em homologação

O canal de convites é o painel do Supabase Auth. Antes de enviar qualquer convite autorizado, desligue **Allow new users to sign up** e configure o modelo **Invite user** para apontar ao domínio aprovado com o fragmento `#invite={{ .TokenHash }}`. Para desenvolvimento no mesmo computador, o destino é `http://localhost:3101/#invite={{ .TokenHash }}`. O modelo padrão com redirecionamento de sessão não funciona neste fluxo. Não use links locais para usuários externos.

A administração do banco deve conferir a identidade e o UUID da conta convidada em Authentication → Users. No editor SQL de homologação, execute a função abaixo substituindo o marcador pelo UUID conferido.

```sql
select cicom_private.set_membership('<uuid>'::uuid, 'consulta', true);
```

Use o perfil mínimo necessário entre `consulta`, `operador` e `administrador`. A mesma função permite mudar o perfil ou suspender o acesso passando `false`. O histórico em `cicom_private.access_history` identifica o papel do banco que executou a operação. A identificação individual de administradores ainda depende da interface de gestão.

O aplicativo remove o fragmento da barra de endereço, valida o convite no Supabase após o envio do formulário e permite configurar a senha e o autenticador. Se o cadastro do autenticador for interrompido após salvar a senha, entre novamente com a senha definida. A chave manual e o QR Code são segredos individuais. Não os compartilhe. O acesso depende de MFA e vínculo ativo. A homologação não envia e-mails automaticamente.
