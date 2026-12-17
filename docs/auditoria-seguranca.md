# 24ª CICOM · Auditoria inicial de homologação

## Escopo e limites

Revisão defensiva de configuração, código e dependências. A prévia privada usa o SSO da Vercel como barreira externa. Dentro dessa barreira, qualquer conta confirmada com senha e sessão válida pode consultar a aba, exceto contas suspensas. A confirmação do endereço não comprova vínculo policial. Mantenha a proteção até aprovar uma regra institucional de acesso. Não há autorização para produção.

## Evidências e alterações

- Acesso anônimo à prévia redirecionado à Vercel. Os três endereços de produção verificados responderam 403. O servidor rejeita host divergente, ambiente diferente de Preview, rotas desconhecidas e métodos inesperados. A aplicação configura HSTS, bloqueio de frames, cache privado sem armazenamento, restrições de recursos e instruções de não indexação. As instruções aos buscadores não controlam acesso.
- As seis tabelas existentes verificadas tinham RLS habilitada. As tabelas privadas de auditoria e gateway sem políticas permanecem inacessíveis aos clientes comuns. A tabela de sessões aceita o papel anon apenas sob a política de gateway. O servidor guarda as sessões cifradas, com limite de 12 horas e 15 minutos de inatividade. A proteção contra senhas vazadas está desativada segundo o Supabase.
- A nova tabela privada de contadores tem RLS e não concede acesso direto ao cliente. A função do banco exige o segredo do servidor. Testes com e sem esse segredo retornaram respectivamente verdadeiro e falso. Uma transação de teste confirmou a recusa após o limite e foi revertida.
- Na nova prévia, o servidor aplica 60 pedidos de autenticação por origem por minuto e limites separados por operação em janelas de cinco minutos. São 12 tentativas de login ou redefinição e três pedidos de cadastro ou recuperação. Sem e-mail na redefinição, a origem identifica o contador. O banco recebe identificadores HMAC, sem o e-mail ou IP em claro. Contadores expirados há mais de uma hora são removidos na próxima tentativa aceita pelo limite de origem. Esses limites não abrangem chamadas diretas ao Supabase ou versões anteriores do servidor.
- A implantação verifica a assinatura do cabeçalho da aba via identidade temporária. A aplicação solicita apenas leitura. A permissão efetiva da conta no compartilhamento do arquivo precisa ser revista. A última captura indicava Editor. Conferir também se a conta tem acesso a outros arquivos e quem pode publicar prévias no projeto que recebe a identidade Google.
- O npm audit sem dependências de desenvolvimento e o manifesto da função isolada não apontaram alertas conhecidos após os ajustes. A árvore completa tem cinco alertas moderados e dois altos associados ao CLASP e suas dependências. A correção forçada sugerida troca a versão principal do CLASP. Validar a compatibilidade separadamente e manter a ferramenta fora da função publicada.
- Os testes de interface usam dados de teste e cobrem a leitura, a proibição de alterações e as sessões. A implantação foi validada até o cabeçalho da aba. A leitura integral em sessão real não foi repetida na auditoria.

## Prioridades antes de produção

1. Definir a elegibilidade institucional e revisar a equipe Vercel, permissões de implantação, versões antigas, compartilhamento da planilha e permissões Google. Restringir a conta dedicada a Leitor com aprovação do proprietário. Revisar os escopos de credenciais e rotação.
2. Avaliar proteção contra senhas vazadas e limites no provedor, corrigir alertas de desenvolvimento, revisar dependências do manifesto publicado a cada build e criar verificações de integração contínua.
3. Definir domínio estável e callbacks exatos. Confirmar a proteção de todas as rotas e o cancelamento de sessões em todos os dispositivos. Configurar alertas de abuso sem coletar conteúdo operacional.
4. Estabelecer retenção, backups cifrados, ensaio de restauração e procedimento de incidente. Validar permissões e custos antes de ativar novos serviços.
