# Acesso da unidade e recuperação

## Limite atual

A prévia continua privada na Vercel. Não aplicar o arquivo de convites na prévia. A aprovação técnica de uma versão de produção depende de um projeto separado com a política instalada, domínio HTTPS fixo, remetente autorizado e validação institucional. Não basta alterar a variável VERCEL_ENV. O servidor atual bloqueia produção.

## Convites individuais para Gmail

1. A unidade verifica a identidade, o vínculo funcional e o endereço do destinatário. Um operador autorizado em ambiente restrito executa a função privada cicom_private.issue_invitation com o Gmail verificado. A função devolve um segredo aleatório apenas no momento da emissão. Não registrar esse resultado em históricos ou logs. Não há papel de administrador na interface.
2. Em produção, enviar pelo canal institucional aprovado o endereço oficial seguido do fragmento `#convite=<segredo>`. O fragmento é removido da barra ao abrir. Não usar parâmetros de consulta nem encurtadores. Não encaminhar a terceiros.
3. O destinatário cria a conta e confirma o e-mail. Na aba inicial, a autenticação por senha permite consumir o convite em até 24 horas. Se fechar a aba, reabrir o convite e escolher Voltar ao login. Na entrada diária, basta e-mail e senha. O convite não substitui a autenticação.
4. Instalar `ops/invites.sql` após as migrações em um banco dedicado e configurar o servidor institucional com `runtime.inviteAccess=true` e verificação de sessão Sheets. O banco exige convite aceito para cada consulta, com correspondência do e-mail confirmado e do identificador da conta. Um cadastro direto no provedor não autoriza o painel. Não habilitar outras fontes de dados sem controles equivalentes. A entrega de convites e o acesso de produção continuam desativados.
5. Em caso de desligamento, revogar o convite no banco restrito, invalidar sessões do usuário no aplicativo e no Supabase e revisar permissões externas. Revogar também convites pendentes. Exigir nova validação de identidade para reemissão. Não reutilizar um convite. Revisar acessos trimestralmente e na mudança de lotação.

## Senhas

O servidor da prévia consulta a API de intervalos Pwned Passwords antes da criação e da troca pelo aplicativo. Envia somente cinco dígitos hexadecimais iniciais do SHA-1, solicita preenchimento e compara os sufixos localmente. Não envia e-mail, senha ou hash integral. O serviço externo vê o prefixo e o IP do servidor. Se a consulta falhar, o pedido deve ser repetido. Nenhuma consulta durante o login normal. Antes da produção, validar esse tratamento com a instituição e ativar também a proteção nativa no provedor se disponível, pois chamadas diretas ao Supabase não passam pelo aplicativo.

## Backup e restauração

Execute `bash ops/test-recovery.sh` em uma máquina com Docker, Node e OpenSSL. O teste cria PostgreSQL sem rede com dados artificiais, valida a política de convites, cifra uma exportação pg_dump, restaura em outro banco e descarta o ambiente. Não usa a planilha nem credenciais de homologação. Os auxiliares de autenticação no ensaio são simulados. Não é uma restauração completa dos serviços gerenciados.

O utilitário `scripts/backup.js` recebe uma chave binária de 32 bytes por arquivo indicado em CICOM_BACKUP_KEY_FILE. O modo seal recebe um arquivo pela entrada padrão e grava um novo arquivo cifrado. O modo open valida a autenticação AES-256-GCM antes de emitir dados. O processo mantém o arquivo em memória. Não usar em grandes volumes sem adaptação.

Não há cópia ou agendamento de dados reais autorizado. Antes de ativar, definir custodiante das chaves, cofre separado, destino independente, retenção, recuperação das contas de autenticação, restauração da fonte Google e exclusões de sessões e segredos. Proposta inicial sujeita à aprovação da unidade: cópia diária, retenção de 30 dias e ensaio trimestral.

## Pacote de produção

O comando `CICOM_PRODUCTION_REF=<referência-do-projeto> npm run build:production` gera `dist/production` para o domínio previsto `24-cicom-producao.vercel.app`. Confirme a reserva do domínio antes de publicar. Use somente o conteúdo desse diretório. O pacote de testes fica separado em `dist/test-production`.

- Use um Supabase exclusivo, com as migrações e depois `ops/invites.sql`. O servidor consulta `cicom_invited_session`, ausente na homologação. Valide a recusa de contas sem convite, convite já usado e revogação antes de liberar a equipe.
- Configure o domínio HTTPS no Auth e valide o remetente e os retornos de confirmação e recuperação. Use chave publicável do projeto e segredos independentes para o gateway e as sessões. Não copie valores da prévia.
- Configure a federação Google no pool e provedor `cicom-production`, restringindo a equipe, projeto, ambiente production e subject exatos. Mantenha acesso de leitor. O script de prévia não atende à produção.
- O teste de cabeçalho da implantação verifica a origem, sem validar o fluxo de autenticação. Teste também o acesso ao painel sem sessão, o login de um convidado e o bloqueio de domínio alternativo.
