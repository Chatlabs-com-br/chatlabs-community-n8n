# Evidências: operação campaign/listSends (Etapa 3, Verificar)

Escopo: cenários de `cenarios.feature`. Primeira verificação na versão 1.4.0 (`a132bb4` feat, `2662e49` release, `8fa3618` evidências). Verificação após volta 1 no branch `Cabreira97/menhaden`, com `4574299` (fix do parse do CSV) e `d8899e1` (dist). Verificação após volta 2 com `82a57a4`, `ebd9335`, `a01d253` e `1706937` (dist): ver a seção "Verificação após volta 2".

Comandos usados:

- `yarn test`: compila `tsconfig.test.json` e roda `node --test` em `crypto.test.js`, `node.test.js` (whatsappFlowCrypto), `csv.test.js` e `node.test.js` (campaign).
  Saída resumida na verificação após volta 1: `# tests 90`, `# pass 90`, `# fail 0`, `# cancelled 0`, `Done in 4.45s`. Antes eram 83 testes.
  Na verificação após volta 2: `# tests 100`, `# pass 100`, `# fail 0`, `# cancelled 0`, `# skipped 0`, `# todo 0`.
- `yarn build`: saída sem erro e `git status` limpo depois do build (o `dist/` gerado é igual ao commit `d8899e1`).
- Script de verificação independente em `/tmp/claude-1000/-home-chatlabs-mint-orca-workspaces-chatlabs-community-n8n-menhaden/4452493e-686d-44cf-9c7a-ab54c36b2233/scratchpad/verify.js`. Ele instancia `ChatlabsNodes` de `dist/ChatlabsNodes.node.js`, com `this` falso e `httpRequest` simulado, e roda a operação do node inteira (inclusive `pairedItem` e `continueOnFail`). Não é versionado. Rodado com `TZ=America/Sao_Paulo`.

Nomes de teste citados abaixo são os do `resources/campaign/csv.test.ts` e `resources/campaign/node.test.ts`, pelo número da saída do `node --test`. Na verificação após volta 1, os números mudaram (suíte com 90 testes); onde o número não confere, use o nome do teste.

Cabeçalhos de en_US, es_ES e pt_BR foram conferidos contra `src/common/lang/{pt-BR,en-US,es-ES}.ts` (`exportCampaignChats.csvHeader` e `metaStatus`) em `chatlabs-api-main`. Batem com `resources/campaign/csv.ts`.

---

## 1. Chamar a rota de relatório com autenticação correta

**Resultado:** ⏳ pendente: teste real

**Evidência:**
- Mock (`node --test`, teste 17): "chama GET /reports/campaign-chats/csv com query e headers corretos" passou.
- Script (verificação após volta 1, caso 1): `GET https://api.chatlabs.io/reports/campaign-chats/csv` (com `baseUrl` terminando em `/`, a barra é removida), `qs={"beginDate":"2026-12-09","endDate":"2026-12-10"}`, headers `Authorization: Bearer K`, `accept: text/csv`, `company-slug: minha-empresa`.

Falta: chamar a API real com uma API Key válida de credencial `COMPANY` com `read_dashboard`, e confirmar que a API aceita o header `company-slug` e devolve 200 com CSV. Falta também confirmar que a `baseUrl` da credencial é o host da API principal (decisão 6 do plano).

---

## 2. Um item por envio com campos normalizados

**Resultado:** ✅

**Evidência:**
- Testes 18 (um item por envio com `pairedItem`) e 20 (dois itens de entrada) passaram. Testes 7 (pt_BR normaliza campos e status) e 8 (com erro) do `csv.test.ts` também passaram.
- Script (verificação após volta 1, caso 2): CSV com BOM, `;` e 2 linhas gerou 2 itens com os 15 campos. `sendStatus` `finished` nas duas linhas, `pairedItem` `{ item: 0 }` nas duas.
- Script (caso 4, pt_BR com `Entregue`): `metaStatus` `delivered`, `sendStatus` `finished`.

Limite: o CSV é fixture escrita a partir do formato do servidor, não resposta real da API (ver item 1).

---

## 3. CSV com aspas, ponto e vírgula e quebra de linha no texto

**Resultado:** ✅

**Evidência:**
- Testes `csv.test.ts` 3 ("mantém ; dentro de aspas e tira as aspas externas") e 4 ("entende aspas escapadas e quebra de linha dentro de aspas") passaram.
- Script (caso 3): `"campaign":"Black Friday; 50%"` e `"sendError":"Falhou \"x\"\nlinha 2"`, sem as aspas externas, com aspas escapadas e quebra de linha preservadas.

---

## 4. Empresa em outro idioma (Esquema do Cenário)

### 4.1 pt_BR

**Resultado:** ✅

**Evidência:** `csv.test.ts` teste 7 (pt_BR normaliza campos e status) e teste 11 (reconhece todos os códigos de status em pt_BR) passaram. Script (caso 4, pt_BR): 1 item, `sendStatus` `finished`, `metaStatus` `delivered`, 15 campos.

Observação: na primeira rodada do script de caso 4 o `metaStatus` saiu `null`. Causa: a fixture usava `Entregado` (espanhol) num cabeçalho pt_BR. Não é bug do código: com `Entregue` o resultado é `delivered`.

### 4.2 en_US

**Resultado:** ✅

**Evidência:** `csv.test.ts` teste 9 (en_US) passou. Script (caso 4, en_US), cabeçalho `Campaign;Template;Sending Phone;...;META Status;Last Status Update;Send Date`: 1 item, `sendStatus` `finished` para `Sent`, `metaStatus` `delivered` para `Delivered`.

Observação da primeira verificação: na primeira execução do script, usei cabeçalhos en_US inventados, e a operação falhou com "Cabeçalho inesperado". Não é bug do código: os cabeçalhos corretos são os de `en-US.ts` da API, e o script foi corrigido para usá-los.

### 4.3 es_ES

**Resultado:** ✅

**Evidência:** `csv.test.ts` teste 10 (es_ES) passou. Script (caso 4, es_ES), cabeçalho `Campaña;Plantilla;Teléfono de Envío;...;Fecha de Envío`: 1 item, `sendStatus` `finished` para `Enviado`, `metaStatus` `delivered` para `Entregado`.

---

## 5. Intervalo sem envios

**Resultado:** ✅

**Evidência:** teste 21 ("intervalo sem envios: nenhum item de saída") passou. Teste `csv.test.ts` 13 (só cabeçalho devolve lista vazia) também passou. Script (caso 5): CSV só com cabeçalho gerou `0` itens, sem erro.

---

## 6. Filtrar por campanha

**Resultado:** ➖ fora do escopo (decisão do dono)

**Evidência:** decisão 5 em `plan.md` (sem filtros no node). Não implementado, não testado.

---

## 7. Ignorar envios com erro

**Resultado:** ➖ fora do escopo (decisão do dono)

**Evidência:** decisão 5 em `plan.md` (sem filtros no node, incluindo "Ignorar Envios com Erro"). Não implementado, não testado.

---

## 8. Datas inválidas

**Resultado:** ✅

**Evidência:**
- Teste 24 ("beginDate maior que endDate falha sem chamar a API") passou.
- Script (caso 7): `beginDate=2026-12-10`, `endDate=2026-12-01` → erro `A data inicial deve ser menor ou igual à data final.`, com `calls: 0` (API não chamada).

---

## 9. Data em formato ISO

**Resultado:** ✅

**Evidência:** teste 22 ("data em formato ISO é cortada em yyyy-mm-dd") e teste 23 (objeto `Date`) passaram. Script (caso 6): `beginDate=2026-12-09T15:00:00.000Z` → `qs={"beginDate":"2026-12-09","endDate":"2026-12-10"}`.

Novo na volta 1 (datas em UTC), script com `TZ=America/Sao_Paulo`. **Superado na volta 2:** a regra agora usa o dia no fuso do workflow (`ebd9335`), não o UTC.
- Caso 6b (volta 1): `Date` `2026-12-09T23:30:00-03:00` (= `2026-12-10T02:30Z`) dava `beginDate=2026-12-10`. Agora dá `2026-12-09`.
- Caso 6c (volta 1): objeto Luxon `2026-12-09T22:00:00.000-03:00` (= `2026-12-10T01:00Z`) dava `beginDate=2026-12-10`. Agora dá `2026-12-09`.

---

## 10. Token sem permissão ou slug de outra empresa

**Resultado:** ⏳ pendente: teste real

**Evidência:**
- Mock: teste 27 ("403 vira mensagem citando read_dashboard e company-slug") passou. Script (caso 8): a mensagem `Acesso negado (403): a credencial precisa da permissão read_dashboard e o company-slug deve ser da mesma empresa do token.` cita as duas coisas.

Falta: receber um 403 real da API (credencial sem `read_dashboard` ou `company-slug` de outra empresa) e confirmar que o erro chega com essa mensagem no n8n.

---

## 11. Continuar em caso de erro

**Resultado:** ✅

**Evidência:**
- Teste 28 ("401 vira mensagem sobre a API Key") e teste 29 ("401 com continueOnFail devolve 1 item com error") passaram. Teste 29 confere `pairedItem` do item de entrada.
- Script (caso 9): `401` com `continueOnFail` → 1 item `{ error: "Não autorizado (401): confira a API Key da credencial chatlabsApi." }`, `pairedItem` `{ item: 0 }`.

---

## 12. Cabeçalho inesperado

**Resultado:** ✅

**Evidência:** teste 30 ("cabeçalho inesperado falha listando o cabeçalho recebido") e teste `csv.test.ts` 15 e 16 passaram. Script (caso 10): CSV com `Telefone;Status Envio` → `Cabeçalho inesperado no relatório de campanhas. Recebido: Telefone;Status Envio`.

---

## 13. Operações existentes não mudam

**Resultado:** ✅ (mock; comparação com 1.3.0 não feita contra binário antigo)

**Evidência:** teste 32 ("resource chat continua devolvendo 1 item por item de entrada") passou. Script (regressão, volta 1): `ChatlabsNodes` com `resource: chat` e 2 itens de entrada → 2 itens de saída.

Falta, se o dono quiser a prova completa: rodar a operação `Listar` de Chat no n8n com a versão 1.3.0 e com a 1.4.0 e comparar a saída.

---

## Verificação após volta 1

Casos novos pedidos na Etapa 3 depois da correção de `4574299`. Script: `verify.js` (ver Comandos usados).

### Linha com número de colunas errado

**Resultado:** ✅ (erro claro, como o cenário pede)

- Linha com menos colunas (7 de 13), linha 3 contando o cabeçalho: `CSV inválido: a linha 3 (contando o cabeçalho) tem 7 colunas, mas o cabeçalho tem 13. O relatório pode estar truncado ou corrompido.`
- Linha com mais colunas (14 de 13), linha 2: `CSV inválido: a linha 2 (contando o cabeçalho) tem 14 colunas, mas o cabeçalho tem 13. O relatório pode estar truncado ou corrompido.`

Nota: quebra de linha dentro de aspas (`"Falhou` + `linha 2"`) não conta como linha nova. O parse aceita, como manda o cenário 3.

### Corpo com marcador de erro do stream

**Resultado:** ✅ (erro claro, com o marcador citado)

- Corpo com linha válida e depois `---Error when generating csv file---`: `A API interrompeu a geração do CSV (marcador "---Error when generating csv file---" no corpo). O relatório está incompleto: tente um intervalo menor ou repita a execução.` Nenhum item é devolvido.
- Corpo só com o marcador (sem cabeçalho): mesma mensagem.
- Com `continueOnFail` ligado: 1 item `{ error: "<mesma mensagem>" }`.

---

## Verificação após volta 2

Escopo: `82a57a4` (CSV com aspas abertas no fim), `ebd9335` (datas no dia do fuso do workflow, fallback de `statusOf`, erros de validação como `NodeOperationError`), `a01d253` (docs) e `1706937` (dist). Verificação sem alteração de código.

Comandos usados:

- `yarn test`: `# tests 100`, `# pass 100`, `# fail 0`, `# cancelled 0`, `# skipped 0`, `# todo 0`.
- `yarn build`: sem erro. `git status` limpo depois do build: o `dist/` gerado é igual ao commit `1706937`.
- Script `verify-volta2.js` (não versionado), em `/tmp/claude-1000/-home-chatlabs-mint-orca-workspaces-chatlabs-community-n8n-menhaden/e2e9a18f-878d-407c-9352-6fe79cfe24ea/scratchpad/verify-volta2.js`. Instancia `ChatlabsNodes` de `dist/ChatlabsNodes.node.js` com `this` falso, `getTimezone()` = `America/Sao_Paulo` e `httpRequest` simulado. Usa o Luxon real do `node_modules` para o `$now` simulado. Resultado: 38 de 38 checagens passaram com `TZ=America/Sao_Paulo` e também com `TZ=UTC`.

### Resultado por cenário

| # | Cenário | Resultado volta 2 |
|---|---|---|
| 1 | Rota com autenticação correta | ⏳ mock ✅ (teste 23); teste real pendente |
| 2 | Um item por envio | ✅ |
| 3 | Aspas, `;` e quebra de linha | ✅ |
| 4 | pt_BR, en_US, es_ES | ✅ os três (es_ES: cabeçalhos conferidos com `csv.ts`) |
| 5 | Intervalo sem envios | ✅ |
| 6 | Filtrar por campanha | ➖ fora do escopo (decisão 5) |
| 7 | Ignorar envios com erro | ➖ fora do escopo (decisão 5) |
| 8 | Datas inválidas | ✅ (sem chamada à API) |
| 9 | Data em formato ISO | ✅ (regra de dia agora no fuso do workflow; ver seção 9) |
| 10 | 403 | ⏳ mock ✅ (teste 41); teste real pendente |
| 11 | 401 com continueOnFail | ✅ |
| 12 | Cabeçalho inesperado | ✅ |
| 13 | Operações existentes | ✅ mock; `chat list` com 2 entradas gera 2 itens |

### Casos novos pedidos

**`$now` perto da meia-noite em America/Sao_Paulo:** ✅
- Luxon `2026-12-09T23:59:59` SP (zona UTC) → `beginDate=2026-12-09`.
- Luxon `2026-12-10T00:00:30` SP → `beginDate=2026-12-10`.
- Luxon `2026-12-09T23:30` SP com zona `Europe/Lisbon` → `beginDate=2026-12-09`. O dia vem do fuso do workflow, não da zona do objeto.
- Teste 31 ("$now perto da meia-noite em America/Sao_Paulo usa o dia local, não o UTC") passou.

**Texto ISO com fuso:** ✅
- `2026-12-09T23:30:00-03:00` (= `2026-12-10T02:30Z`) → `2026-12-09`.
- `2026-12-10T01:00:00+05:00` (= `2026-12-09T20:00Z`) → `2026-12-09`.
- `2026-12-10T02:30:00Z` → `2026-12-09`. `2026-12-10T03:30:00Z` → `2026-12-10`.
- `2026-12-09T23:30:00` (sem fuso, relógio do workflow) → `2026-12-09`.

**Date:** ✅
- `new Date("2026-12-10T02:30:00Z")` → `2026-12-09`. `new Date("2026-12-10T03:30:00Z")` → `2026-12-10`.

**yyyy-MM-dd:** ✅ `2026-12-09` passa direto.

**Datas inválidas (`2026-02-30`, `lixo`, `2026-13-01T10:00:00Z`):** ✅ erro `Data Inicial inválida: use o formato yyyy-mm-dd.`, sem chamada à API.

**Aspas não fechadas no fim do corpo:** ✅
- Erro `O CSV termina dentro de aspas não fechadas: o corpo foi cortado e o relatório está incompleto. Tente um intervalo menor ou repita a execução.` Nenhum item de saída.
- Com `continueOnFail`: 1 item `{ error: "<mesma mensagem>" }`.
- Aspas fechadas no fim do corpo: 1 item, sem erro.

### Problemas encontrados (só reporte, sem correção)

1. **Classe do erro final é `NodeApiError`, não `NodeOperationError`.** O `catch` do loop em `ChatlabsNodes.node.ts:168` embrulha todo erro em `NodeApiError`, inclusive os `NodeOperationError` lançados por `listSends` e `csv`. A mensagem chega igual, mas a mensagem do commit `ebd9335` ("só NodeOperationError") só vale dentro de `listSends`/`csv`. Confirmado com script: data invertida sai como `NodeApiError`. Os testes unitários (45, "erros de validação são NodeOperationError") não pegam isso porque chamam `listSends` direto.
2. **Mudança de dia para datas com instante:** a volta 1 usava UTC; agora vale o dia no fuso do workflow. Intencional pelo `ebd9335`, mas altera o resultado dos casos 6b e 6c da volta 1 (ver seção 9).

Pendências reais que continuam: teste real do cenário 1 e do cenário 10 (API real).

---

## Pendências fora dos cenários (plano, critérios de aceite)

- Critério 11 e teste manual do plano: comparar, no workflow Carabina, a nova operação com o node HTTP atual para o mesmo intervalo. ⏳ Não feito.
- Confirmar que a `baseUrl` da credencial "LOJA CARABINA[INTEGRAÇÃO]" é o host da API principal. ⏳ Não feito.
- Instalação no container n8n (`docker cp` + `docker restart`) e carga do node pelo n8n 2.12.2. ⏳ Não feito.
