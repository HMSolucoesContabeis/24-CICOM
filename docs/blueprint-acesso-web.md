# 24ª CICOM · Acesso web privado

## 1. Acesso diário

O P4 e os responsáveis pela frota usam contas individuais com e-mail e senha. Todos têm as mesmas permissões operacionais. Não há escolha de perfil, convite, segundo fator ou cadastro público no aplicativo. Os demais policiais continuam no Forms.

## 2. Homologação

Execute `npm run access:hml` em Chromium em http://localhost:3101 com `CICOM_KEY` em `.env.hml` contendo a chave publicável do projeto de homologação. A aplicação atende apenas na interface local. Após a entrada, o navegador abre `/painel`. O servidor valida a sessão e o vínculo a cada consulta e alteração em `/fleet`. Os responsáveis têm as mesmas permissões de frota. Use o menu do usuário para sair em todas as abas deste navegador.

### Fontes de dados

- `npm run access:hml` usa viaturas e checklists fictícios. As alterações são compartilhadas em memória até o servidor reiniciar. Não insira dados reais.
- `npm run access:sheets` exige também `.env.sheets` com `SHEETS_URL`, `SHEETS_ACCOUNT` e credenciais Google disponíveis para assumir a conta de serviço, conforme [consulta local](../apps/sheets/README.md). Use somente uma fonte autorizada para homologação. O servidor lê a aba em modo restrito, oculta condutor e respostas originais e rejeita alterações. A visão geral atualiza a cada cinco minutos quando visível. Se a leitura falhar, nenhum dado fictício substitui a planilha.
- Para simular o fluxo sem Supabase, use `npm run access` com os dados fictícios do terminal.

## 3. Ativação única

No Supabase Auth, desative **Allow new users to sign up** antes do piloto. Crie uma conta individual confirmada para cada responsável com identidade verificada. Não envie senhas pelo chat ou pelo repositório. No editor SQL restrito, use o UUID conferido para liberar o acesso uma vez. Passe false para suspendê-lo.

```sql
select cicom_private.set_access('<uuid>'::uuid, true);
```

O aplicativo não oferece gestão de usuários. O banco registra a operação em cicom_private.access_history. A identidade do operador técnico corresponde ao papel do banco. Uma conta criada diretamente no provedor não recebe acesso automático.

## 4. Sessão e recuperação

Após a validação da senha, o servidor consulta o vínculo ativo na unidade. A política RLS exige uma sessão real por senha no Supabase. O cookie opaco Secure, HttpOnly e SameSite=Lax expira em até 12 horas. O servidor mantém tokens apenas em memória, renova o acesso ao provedor e encerra a sessão local após 15 minutos sem interação. A verificação automática a cada 30 segundos não prolonga a sessão. Use Sair ao trocar de turno.

Configure o modelo **Reset Password** do Supabase com o endereço aprovado seguido de `/#recovery={{ .TokenHash }}`. Para teste local no mesmo computador, use `http://localhost:3101/#recovery={{ .TokenHash }}`. O cliente remove o fragmento da barra de endereço. O servidor verifica o token, define a nova senha e solicita encerramento global das sessões. O link padrão do provedor não atende a esse formato.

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

- Confirmar bloqueio do cadastro no provedor e testar recuperação e renovação de sessão com conta sintética.
- Validar em HTTPS privado, substituir sessões locais por armazenamento protegido compartilhado e limitar tentativas por conta e origem.
- Antes de habilitar gravações operacionais, implementar persistência da frota com RLS, controle de concorrência e auditoria por responsável. A planilha deve permanecer somente para leitura.
- Não publicar em produção nem importar dados reais sem autorização institucional.
