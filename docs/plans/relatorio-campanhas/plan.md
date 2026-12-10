# Plano: operação "Relatório de Envios de Campanha" no node Chatlabs

Status: aprovado pelo dono em 10/12/2026 (Etapa 1). Implementação na Etapa 2.

## Resposta direta

Não existe rota JSON de envios de campanha sob `/api/*`. A única rota pública de campanha é
`POST /api/campaign/v2/send-message/:campaignIdPublic`, que envia mensagem e não lista nada
(`chatlabs-api-main/src/modules/CampaignApi/campaign-api.controller.ts:36,55`).

A rota de relatório `GET /reports/campaign-chats/csv` aceita o mesmo token da credencial `chatlabsApi`:

- Aceita `CLIENT_CREDENTIALS` com a permissão `read_dashboard`
  (`src/modules/Analytics/modules/Reports/modules/ExportCampaignChats/export-campaign-chats.controller.ts:39-49`).
- Credenciais do tipo `COMPANY` recebem `read_dashboard` por padrão
  (`src/common/types/permissions-client-credentials.type.ts:100-114`).
- O guard global autentica pelas estratégias `jwt` e `client-credentials`, e esta valida um Bearer JWT
  (`src/modules/_auth/guards/jwt-auth.guard.ts:41-44`, `src/modules/_auth-client-credentials/strategies/client-credentials.strategy.ts:19-23`).
- Exige o header `company-slug` (`export-campaign-chats.controller.ts:50-52`). Para token `COMPANY`, o slug
  precisa ser da mesma empresa do token, senão volta `FORBIDDEN_RESOURCE_COMPANY`
  (`src/interceptors/company-context.interceptor.ts:65-73,193-201`).
- Faz parte do Swagger público: `ReportsModulesList` está no documento principal, ao lado de `ChatApiModule`
  (`src/config/swagger/swagger-docs.config.ts:141-156`).
- O commit da rota (`7e196efe8`) está em `origin/main`.

Conclusão: dá para fazer a operação no node, sem mudar a API, chamando o CSV com o token atual e o
`company-slug`. A rota devolve CSV, não JSON. O node precisa fazer o parse.

## Detalhes da rota

| Item | Valor |
|---|---|
| Método e path | `GET {baseUrl}/reports/campaign-chats/csv` (sem prefixo `/api`) |
| Auth | `Authorization: Bearer <token client-credentials>` + `company-slug: <slug>` |
| Filtros | `beginDate`, `endDate`, ambos obrigatórios, formato `yyyy-mm-dd`, `beginDate <= endDate` (`src/modules/Analytics/modules/Reports/common/report-interval-date-input.ts:23-44`) |
| Intervalo | `beginDate` vira `00:00:00.000Z` e `endDate` vira `23:59:59.999Z`, em UTC (`export-campaign-chats.controller.ts:64-65`) |
| Campo filtrado | `campaignClient.createdAt` (`use-cases/export-campaign-chats-csv-stream.use-case.ts:176-181`) |
| Filtro por campanha | Não existe |
| Limite de intervalo | Não existe |
| Paginação | Não existe para o cliente. O servidor pagina por cursor de 1000 linhas e faz stream do arquivo inteiro (`use-case.ts:156,171-175`) |
| Formato | CSV, separador `;`, BOM `﻿` no início, cabeçalho na primeira linha (`src/modules/Analytics/modules/GenericExport/generic-export-csv-stream.use-case.ts:35-38,104`) |
| Idioma | Cabeçalhos e status traduzidos pelo idioma da empresa: pt_BR, en_US ou es_ES (`use-case.ts:342-345`, `src/common/lang/pt-BR.ts:343-401`) |
| Datas | `yyyy-MM-dd HH:mm:ss`, sem fuso, no fuso do servidor (`use-case.ts:139,257-264`) |

Colunas atuais (13, pt_BR), em ordem (`use-case.ts:317-333`, `pt-BR.ts:344-358`):
Campanha; Modelo de Mensagem; Telefone de Envio; Protocolo; Contato; Telefone; Status Envio; Erro Envio;
Código Erro; Descrição Erro; Status META; Última Atualização Status; Data Envio.

O workflow cita 8 colunas. A versão atual tem 13. O parse por nome de coluna do workflow continua funcionando.

Valores traduzidos (pt_BR):
- Status Envio: `inQueue` Na fila, `started` Iniciado, `finished` Enviado, `canceled` Cancelado, `error` Erro.
- Status META: `sent` Enviado, `delivered` Entregue, `read` Lido, `failed` Falhou.

O CSV não traz IDs: nem da campanha, nem do cliente, nem do envio (`campaignClient.id`), nem do chat.

## Como o node está organizado hoje

- `ChatlabsNodes.node.ts:37-64` lista as resources (attendant, channel, chat, client, tag, department) e junta
  `operationOptions` e `fields` de cada `resources/<recurso>/index.ts`.
- `ChatlabsNodes.node.ts:71-79` lê a credencial `chatlabsApi`, tira a `/` final da `baseUrl` e monta
  `Authorization: Bearer ${apiKey}` e `accept: application/json`.
- `ChatlabsNodes.node.ts:81-150` despacha por resource. Cada operação devolve um `IDataObject`, e o node
  empurra um item de saída por item de entrada (`:139`). Não há suporte a várias saídas por entrada.
- Cada operação mora em um arquivo (`resources/chat/list.ts`) com `fields` e `execute`, e chama
  `context.helpers.httpRequest` em `${baseUrl}/api/...` (`resources/chat/list.ts:265-271`).
- Credencial `credentials/ChatlabsApi.credentials.ts`: `apiKey` (password) e `baseUrl`
  (default `https://api.chatlabs.io`). Não tem campo de `company-slug`.
- Não existe nada de campanha no repo.
- Build: `yarn build` (`tsc` + copia o ícone). Testes: `yarn test` compila só `resources/whatsappFlowCrypto/**`
  (`tsconfig.test.json:9`) e roda `node --test` em arquivos listados um a um em `package.json` (`scripts.test`).
- Release: subir versão no PR (`CONTRIBUTING.md`), publicação automática na `main`.

Uso atual no workflow "Carabina - CRM e RFM": o node HTTP "Chatlabs - Relatório de disparos" chama
`https://api-infra-ecs.chatlabs.com.br/reports/campaign-chats/csv` com credencial httpHeaderAuth "Radius Konect",
e o Code "Fonte: Disparos em massa" faz o parse do CSV. Os outros nodes Chatlabs do workflow já usam a
credencial `chatlabsApi` "LOJA CARABINA[INTEGRAÇÃO]".

## Proposta

### Resource e operation

- Nova resource `campaign` (display "Campanha").
- Operação `listSends` (display "Listar Envios", action "Listar envios de campanha (relatório)").

### Parâmetros

| Campo | Nome | Tipo | Obrigatório | Observação |
|---|---|---|---|---|
| Slug da Empresa | `companySlug` | string | sim | Vai no header `company-slug` (decisão 1) |
| Data Inicial | `beginDate` | string `yyyy-mm-dd` | sim | Aceita também ISO e Date de expressão. O node corta em `yyyy-mm-dd` |
| Data Final | `endDate` | string `yyyy-mm-dd` | sim | Igual acima. Validar `beginDate <= endDate` antes de chamar |

Paginação: não tem. A operação retorna sempre tudo do intervalo. Documentar no campo que intervalos grandes
geram muitos itens.

### Saída

Um item n8n por linha do CSV (um por envio), com `pairedItem` apontando o item de entrada.
Zero linhas: nenhum item de saída (decisão 4).

Campos normalizados (camelCase, em inglês, como o restante do node):

| Campo | Origem | Regra |
|---|---|---|
| `campaign` | Campanha | trim |
| `template` | Modelo de Mensagem | trim |
| `senderPhone` | Telefone de Envio | só dígitos |
| `protocol` | Protocolo | trim, `null` se vazio |
| `contactName` | Contato | trim, `null` se vazio |
| `phone` | Telefone | só dígitos, como veio |
| `sendStatus` | Status Envio | código: `inQueue`, `started`, `finished`, `canceled`, `error` |
| `sendStatusLabel` | Status Envio | texto como veio |
| `sendError` | Erro Envio | `null` se vazio |
| `errorCode` | Código Erro | `null` se vazio |
| `errorDescription` | Descrição Erro | `null` se vazio |
| `metaStatus` | Status META | código: `sent`, `delivered`, `read`, `failed`, ou `null` |
| `metaStatusLabel` | Status META | texto como veio |
| `metaStatusUpdatedAt` | Última Atualização Status | `yyyy-MM-dd HH:mm:ss` trim, `null` se vazio |
| `sentAt` | Data Envio | `yyyy-MM-dd HH:mm:ss` trim, `null` se vazio |

O mapeamento coluna→campo é por nome de cabeçalho, com tabela para pt_BR, en_US e es_ES. O mapeamento
rótulo→código de status também é por idioma. Cabeçalho desconhecido faz a operação falhar com mensagem clara,
listando o cabeçalho recebido.

### Implementação

- `resources/campaign/index.ts`: `operationOptions`, `fields`, `execute`.
- `resources/campaign/listSends.ts`: `fields` e `execute`. Chama `httpRequest` com `json: false`,
  `qs: { beginDate, endDate }`, headers `{ ...headers, accept: "text/csv", "company-slug": slug }`, timeout
  maior (120 s).
- `resources/campaign/csv.ts`: funções puras `parseCsv(texto)` (tira BOM, `;`, aspas com `""`, quebra de linha
  dentro de aspas, `\r\n`) e `normalizeRow(cabecalho, linha)`. Sem dependência nova.
- `ChatlabsNodes.node.ts`: incluir a resource `campaign` e aceitar `IDataObject | IDataObject[]` no retorno do
  `execute` de cada resource. Array vira vários itens de saída com o mesmo `pairedItem`. As outras resources não
  mudam.
- `README.md`: documentar a operação, o `company-slug` e a permissão `read_dashboard`.
- `package.json`: versão minor (1.4.0) e incluir os novos testes em `scripts.test`.
- `tsconfig.test.json`: incluir `resources/campaign/**/*.ts`.

### Arquivos afetados

- Novos: `resources/campaign/index.ts`, `resources/campaign/listSends.ts`, `resources/campaign/csv.ts`,
  `resources/campaign/csv.test.ts`, `resources/campaign/node.test.ts`.
- Alterados: `ChatlabsNodes.node.ts`, `package.json`, `tsconfig.test.json`, `README.md`.
- `dist/` é gerado pelo build e está versionado. Seguir o padrão dos PRs anteriores.

### Testes (`node --test`, mesmo padrão de `resources/whatsappFlowCrypto/*.test.ts`)

- `csv.test.ts`: BOM, `;`, aspas, aspas escapadas, `;` dentro de aspas, `\r\n`, linha vazia no fim, só cabeçalho,
  cabeçalho en_US e es_ES, cabeçalho desconhecido, mapeamento de status para código.
- `node.test.ts`: `IExecuteFunctions` falso com `httpRequest` mockado. Confere URL, query, headers
  (`Authorization`, `company-slug`), um item por linha, `pairedItem`,
  validação de datas, erro HTTP com `continueOnFail` ligado e desligado.
- Manual: `yarn build`, copiar para o container, rodar no workflow Carabina com a credencial
  "LOJA CARABINA[INTEGRAÇÃO]" e comparar com o node HTTP atual no mesmo intervalo.

### Critérios de aceite

1. Existe resource "Campanha" com operação "Listar Envios" no node Chatlabs.
2. A operação usa só a credencial `chatlabsApi` e o campo "Slug da Empresa". Nenhuma credencial extra.
3. Chama `GET {baseUrl}/reports/campaign-chats/csv?beginDate=…&endDate=…` com `Authorization: Bearer` e
   `company-slug`.
4. Gera um item por envio com os campos da tabela de saída.
5. Funciona com empresa em pt_BR, en_US e es_ES.
6. (Removido pela decisão 5: sem filtros no node.)
7. Datas inválidas ou `beginDate > endDate` falham antes da chamada, com mensagem em pt-BR.
8. Erro 401/403 da API vira erro do node com mensagem clara. `continueOnFail` devolve um item com `error`.
9. Operações existentes continuam com a mesma saída.
10. `yarn build` e `yarn test` passam.
11. No workflow Carabina, a nova operação traz as mesmas linhas que o node HTTP atual para o mesmo intervalo.

## Riscos

- A rota é de relatório, feita para o painel. Mudança de colunas, tradução ou formato quebra o parse. Mitigação:
  mapear por nome, falhar com mensagem clara e cobrir com testes.
- Sem IDs no CSV. Deduplicar exige chave composta (campanha + telefone + data), como o workflow já faz. Mesmo
  telefone na mesma campanha e no mesmo segundo vira ambíguo.
- `Data Envio` vem sem fuso, no fuso do servidor. O filtro de datas é em UTC. Envios perto da meia-noite podem
  cair no dia "errado" para o horário de Brasília.
- Sem paginação para o cliente. Intervalo grande gera resposta grande em memória no n8n.
- A credencial precisa da permissão `read_dashboard`. Credencial criada com permissões reduzidas recebe 403.
- A `baseUrl` da credencial precisa ser o host da API principal (o mesmo de `/api/chat`). Hoje o workflow usa
  `https://api-infra-ecs.chatlabs.com.br` para o relatório. Confirmar se é o mesmo host da credencial
  "LOJA CARABINA[INTEGRAÇÃO]".
- `Telefone` é o primeiro telefone não apagado do cliente hoje, não o telefone usado no envio
  (`use-case.ts:199-207`).

## Alternativas descartadas (decisão do dono)

- A. Criar rota JSON pública em `chatlabs-api-main` (ex.: `GET /api/campaign/sends?beginDate&endDate&campaignId&cursor`,
  `CLIENT_CREDENTIALS` + `read_dashboard`, empresa tirada do token, sem `company-slug`, com IDs e datas ISO com
  fuso). É a solução mais limpa e estável, mas depende de PR e deploy na API. Pode ser feita depois, trocando só
  o `execute` da operação.
- B. Continuar com o node HTTP + Code no workflow. Funciona hoje, mas mantém credencial duplicada e parse
  copiado em cada workflow.
- C. Descobrir o slug pelo token via `GET /client-credentials/me`. Descartada: a resposta traz `companyid`, não o
  slug (`src/modules/_auth-client-credentials/dtos/me-client-credentials.dto.ts:26-31`).
- D. Colocar `companySlug` na credencial `chatlabsApi`. Possível, mas muda uma credencial usada por todas as
  operações. Descartada pela decisão 1.

## Decisões do dono (10/12/2026)

1. `company-slug` é campo da operação (`companySlug`). A credencial `chatlabsApi` não muda.
2. Usar agora a rota de reports em CSV. A rota JSON pública (alternativa A) fica para depois.
3. Campos de saída em inglês camelCase.
4. Período sem envios devolve nenhum item.
5. Sem filtros no node (campanha, status, ignorar erros). O workflow filtra.
6. Base URL: manter a da credencial. Confirmar no teste real que o host é o da API principal.
7. Template: usar o formato atual deste documento.

Efeito da decisão 5: os campos `campaignName`, `sendStatus` (filtro) e `skipErrors`, o critério de aceite 6 e
os testes de filtro foram removidos do plano. Os cenários "Filtrar por campanha" e "Ignorar envios com erro" de
`cenarios.feature` ficam obsoletos e não são implementados.

## Correções da revisão (10/12/2026)

Achado Important:
- `parseCsv(texto, node)` falha com `NodeOperationError` se o corpo contém `---Error when generating csv file---`
  (escrito pela API quando o stream falha no meio: `generic-export-csv-stream.use-case.ts:205`). Antes o node
  devolvia o relatório truncado como se estivesse completo.
- `normalizeRows(linhas, node)` falha com `NodeOperationError` se uma linha de dados tem número de colunas
  diferente do cabeçalho, citando o número da linha (contando o cabeçalho). Antes as colunas faltantes viravam
  campo vazio em silêncio.
- Cabeçalho inesperado também passa a ser `NodeOperationError`.
- Testes escritos antes do código (TDD) em `csv.test.ts` e `node.test.ts`.

Ajustes aceitos (Nits):
- Datas (regra única, substitui a decisão de UTC da volta 1): qualquer entrada com hora (texto ISO com ou sem fuso,
  `Date`, Luxon `DateTime`) vira um instante e depois o dia `yyyy-MM-dd` **no fuso do workflow n8n**
  (`this.getTimezone()`), via `Intl.DateTimeFormat` (sem dependência nova; n8n-workflow não reexporta Luxon).
  Texto `yyyy-MM-dd` passa direto; texto com hora e sem fuso vale o dia escrito. Motivo: `$now` e `$today` chegam
  como DateTime ou texto com o fuso do workflow, e o usuário espera o dia do relógio dele. Testes: `$now` perto da
  meia-noite em America/Sao_Paulo e o mesmo instante em UTC e Asia/Tokyo.
- `csv.ts`: aspas não fechadas no fim do corpo dão `NodeOperationError`. `statusOf` usa o mesmo fallback de
  `statusCodeOf` (`status code NNN` na mensagem). Erros novos usam só `NodeOperationError`.
- `sentAt` e `metaStatusUpdatedAt` passam por trim e viram `null` se vazios (`text()`). Decisão: manter. O plano dizia
  "como veio", mas espaço nas pontas do CSV não tem significado e `null` para vazio é coerente com as outras colunas.
- README: aviso de que intervalos longos trazem tudo para a memória; recomenda intervalos curtos.
