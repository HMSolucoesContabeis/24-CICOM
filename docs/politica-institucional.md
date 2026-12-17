# Acesso da unidade e recuperação

## Autorização por e-mail

A P4 verifica o endereço individual e o vínculo funcional antes de autorizar o acesso. A lista começa vazia. O cadastro, por si só, não libera o painel. O usuário confirma o e-mail no primeiro cadastro e entra com e-mail e senha.

No SQL Editor do Supabase de produção, um responsável autorizado executa a função privada com o endereço validado. Para liberar, use `select cicom_private.set_email_access('pessoa@example.invalid', true)`. Para revogar, substitua `true` por `false`. O endereço é normalizado e armazenado como resumo SHA-256. Restrinja o histórico de consultas, pois ele pode conter o endereço informado.

A aplicação confere o acesso em cada consulta. Após a primeira autorização, faça novo login. Em desligamentos, revogue também as sessões do provedor. A alteração do endereço exige autorização do novo e-mail. Não aplique esta política à prévia.

## Senhas

O servidor da prévia consulta a API de intervalos Pwned Passwords antes da criação e da troca pelo aplicativo. Envia somente cinco dígitos hexadecimais iniciais do SHA-1, solicita preenchimento e compara os sufixos localmente. Não envia e-mail, senha ou hash integral. O serviço externo vê o prefixo e o IP do servidor. Se a consulta falhar, o pedido deve ser repetido. Nenhuma consulta durante o login normal. Antes da produção, validar esse tratamento com a instituição e ativar também a proteção nativa no provedor se disponível, pois chamadas diretas ao Supabase não passam pelo aplicativo.

## Backup e restauração

Execute `bash ops/test-recovery.sh` em uma máquina com Docker, Node e OpenSSL. O teste cria PostgreSQL sem rede com dados artificiais, valida a política de autorização por e-mail, cifra uma exportação pg_dump, restaura em outro banco e descarta o ambiente. Não usa a planilha nem credenciais de homologação. Os auxiliares de autenticação no ensaio são simulados. Não é uma restauração completa dos serviços gerenciados.

O utilitário `scripts/backup.js` recebe uma chave binária de 32 bytes por arquivo indicado em CICOM_BACKUP_KEY_FILE. O modo seal recebe um arquivo pela entrada padrão e grava um novo arquivo cifrado. O modo open valida a autenticação AES-256-GCM antes de emitir dados. O processo mantém o arquivo em memória. Não usar em grandes volumes sem adaptação.

Não há cópia ou agendamento de dados reais autorizado. Antes de ativar, definir custodiante das chaves, cofre separado, destino independente, retenção, recuperação das contas de autenticação, restauração da fonte Google e exclusões de sessões e segredos. Proposta inicial sujeita à aprovação da unidade: cópia diária, retenção de 30 dias e ensaio trimestral.

## Pacote de produção

O comando `CICOM_PRODUCTION_REF=<referência-do-projeto> npm run build:production` gera `dist/production` para o domínio previsto `24-cicom-producao.vercel.app`. Confirme a reserva do domínio antes de publicar. Use somente o conteúdo desse diretório. O pacote de testes fica separado em `dist/test-production`.

- Use um Supabase exclusivo, com as migrações e depois `ops/email-access.sql`. O servidor consulta `cicom_authorized_session`, ausente na homologação. Valide a recusa de contas sem autorização, troca de e-mail e revogação antes de liberar a equipe.
- Configure o domínio HTTPS no Auth e valide o remetente e os retornos de confirmação e recuperação. Use chave publicável do projeto e segredos independentes para o gateway e as sessões. Não copie valores da prévia.
- Configure a federação Google no pool e provedor `cicom-production`, restringindo a equipe, projeto, ambiente production e subject exatos. Mantenha acesso de leitor. O script de prévia não atende à produção.
- O teste de cabeçalho da implantação verifica a origem, sem validar o fluxo de autenticação. Teste também o acesso ao painel sem sessão, o login de uma pessoa autorizada e o bloqueio de domínio alternativo.
