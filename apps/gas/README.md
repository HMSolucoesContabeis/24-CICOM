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
