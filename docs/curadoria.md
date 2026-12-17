# Pendências da 24ª CICOM

Acesse **Pendências** na visão geral ou em Defeitos. O sino mostra os itens em aberto, somando os que aguardam análise e os confirmados. A fila cobre o histórico disponível, independentemente do período do gráfico. O campo de pesquisa aceita prefixo, categoria, motivo e descrição.

## Critérios

- Um defeito é sinalizado quando aparece em pelo menos dois checklists distintos com mesmo prefixo, categoria e relato. O app ignora caixa, acentos, espaços repetidos e pontos ou exclamações finais. Expressões isoladas como “OK” e “sem defeitos” não geram alertas. Descrições diferentes não são unificadas por semelhança.
- A fila inclui as inconsistências detectadas na importação, como viatura inválida, possível teste, observação ambígua e data inválida. Falhas estruturais de cabeçalho e carimbos duplicados continuam interrompendo a importação para evitar misturar respostas.
- A origem é somente leitura. Resolver uma inconsistência na fila não corrige a linha original. O gráfico continua indicando a quantidade de linhas que a importação não incluiu.

## Decisões

Confirmar mantém o item em aberto. Resolver e descartar enviam o item ao fim da fila. Reabrir retorna à avaliação. Uma mudança no conjunto de envios de um mesmo grupo devolve o item à avaliação, preservando o histórico. Se o grupo deixar de atender aos critérios, ele sai da consulta. As decisões anteriores permanecem no banco.

O servidor verifica a sessão e relê a origem antes de salvar. Mudanças de versão exigem atualizar a fila. O histórico registra o identificador da conta, horário, decisão, revisão e assinaturas dos itens. Não armazena no banco o texto dos relatos ou os nomes dos motoristas. A tela mostra um identificador abreviado dos demais integrantes. A atualização automática ocorre a cada cinco minutos na visão geral e na fila visível, fora de diálogos. Use o botão Atualizar para consultar imediatamente.

A função de banco exige o servidor da prévia e uma sessão por senha válida. A migração está em supabase/migrations/20261217000300_curation.sql. O teste isolado usa bash ops/test-curation.sh.
