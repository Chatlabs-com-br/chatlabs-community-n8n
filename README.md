# n8n-nodes-chatlabs

Custom nodes do [Chatlabs](https://chatlabs.com.br) para o [n8n](https://n8n.io), permitindo integrar a plataforma de atendimento Chatlabs em seus fluxos de automação.

---

## Nodes disponíveis

### Chatlabs (node de ação)

Node principal com suporte a 6 recursos e suas respectivas operações:

#### Atendente
| Operação | Método | Endpoint |
|---|---|---|
| Listar | GET | `/api/attendant` |
| Obter por ID | GET | `/api/attendant/:id` |

#### Campanha
| Operação | Método | Endpoint |
|---|---|---|
| Listar Envios | GET | `/reports/campaign-chats/csv` |

Campos: **Slug da Empresa** (header `company-slug`, deve ser da empresa do token), **Data Inicial** e **Data Final** (`yyyy-mm-dd`, inclusivas; também aceita data ISO, `Date` ou `$now`/`$today`).

- A credencial `chatlabsApi` precisa da permissão `read_dashboard`. Sem ela a API responde 403.
- A rota devolve CSV, sem paginação. O node faz o parse e gera um item por envio. Período sem envios não gera item.
- **Atenção à memória:** o CSV inteiro é baixado e convertido em itens na memória do n8n, sem paginação nem streaming. Intervalos longos podem estourar a memória da instância. Prefira intervalos curtos (por exemplo, um dia ou uma semana) e percorra períodos maiores em várias execuções.
- **Datas:** qualquer valor com hora (texto ISO com ou sem fuso, `Date`, Luxon `DateTime` como `$now`) é convertido para o instante e vira o dia `yyyy-mm-dd` **no fuso do workflow n8n** (configuração do workflow, `getTimezone()`). Texto só com data (`yyyy-mm-dd`) passa direto. Ex.: `$now` às 22:30 em America/Sao_Paulo (01:30 UTC do dia seguinte) envia o dia local.
- O node falha com erro claro se alguma linha do CSV tiver número de colunas diferente do cabeçalho ou se a API interromper a geração (marcador `---Error when generating csv file---`), em vez de devolver um relatório incompleto.
- Saída: `campaign`, `template`, `senderPhone`, `protocol`, `contactName`, `phone`, `sendStatus` (código: `inQueue`, `started`, `finished`, `canceled`, `error`), `sendStatusLabel`, `sendError`, `errorCode`, `errorDescription`, `metaStatus` (`sent`, `delivered`, `read`, `failed`), `metaStatusLabel`, `metaStatusUpdatedAt`, `sentAt`.
- Funciona com empresas em pt_BR, en_US e es_ES. `sentAt` vem sem fuso, no fuso do servidor.
- Sem filtros no node: filtre por campanha, status ou erro no workflow.

#### Canal
| Operação | Método | Endpoint |
|---|---|---|
| Listar | GET | `/api/channel` |

#### Chat
| Operação | Método | Endpoint |
|---|---|---|
| Listar | GET | `/api/chat` (opção "Incluir Dados do WhatsApp" envia o header `whatsapp-information: true` e traz `whatsappInformation` na resposta) |
| Obter por ID | GET | `/api/chat/:id` (mesma opção "Incluir Dados do WhatsApp") |
| Listar Mensagens | GET | `/api/chat/:id/messages` |
| Enviar Mensagem | POST | `/api/chat/:id/message` |
| Enviar Template | POST | `/api/send-message` (`type: WHATSAPP_TEMPLATE`, inicia conversa com template aprovado; com "Enviar Arquivo" manda o arquivo do cabeçalho em multipart; "Detalhes do Pedido" preenche `orderDetails`, obrigatório em template com botão `ORDER_DETAILS`) |
| Transferir | POST | `/api/chat/:id/transfer` (atendente, departamento, atendente disponível ou fluxo do bot) |
| Enviar Mensagem de Sistema | POST | `/api/chat/:id/message` (com `subject: "SYSTEM"`) |
| Obter Arquivo de Mensagem | GET | `/api/chat/message/:id/file` |
| Enviar Digitando | POST | `/api/chat/:id/typing-indicator` (`type: TEXT \| AUDIO`, só WhatsApp API oficial; some após 25s) |

#### Cliente
| Operação | Método | Endpoint |
|---|---|---|
| Listar | GET | `/api/client` |
| Obter por ID | GET | `/api/client/:id` |
| Criar | POST | `/api/client` |
| Atualizar | PUT | `/api/client/:id` |
| Deletar | DELETE | `/api/client/:id` |
| Adicionar Etiqueta | POST | `/api/client/:id/add-tag` (`tagName` ou `tagId`) |
| Remover Etiqueta | POST | `/api/client/:id/remove-tag` (`tagName` ou `tagId`) |

#### Etiqueta
| Operação | Método | Endpoint |
|---|---|---|
| Listar | GET | `/api/client-tag` |
| Obter por ID | GET | `/api/client-tag/:id` |
| Criar | POST | `/api/client-tag` |
| Atualizar | PATCH | `/api/client-tag/:id` |
| Deletar | DELETE | `/api/client-tag/:id` |

#### Setor
| Operação | Método | Endpoint |
|---|---|---|
| Listar | GET | `/api/department` |
| Obter por ID | GET | `/api/department/:id` |

---

### Chatlabs Trigger (node de gatilho)

Inicia um fluxo quando o Chatlabs dispara um evento via **Bot Action**. Expõe um webhook no caminho `chatlabs-trigger` que deve ser configurado como URL de destino na Bot Action do Chatlabs.

### Chatlabs CRM (node de ação)

Consome a **API pública de integrações do CRM** (serviço `chatlabs-crm-integrations`, doc em <https://integrations-crm.chatlabs.com.br/docs>). Todas as rotas ficam em `{baseUrl}/api/...` e exigem os headers `system-token` e `tenant-token`, enviados pela credencial.

Comportamento comum:

- A API responde `{ "status": 200, "body": ... }`. O node devolve só o `body`.
- Se `status` vier `>= 400` no corpo (a API pode responder HTTP 200 com `status` 422), o node falha com a mensagem da API.
- Listagens que devolvem array viram **um item por elemento**, com `pairedItem`.
- Telefones precisam do formato internacional com `+` (ex.: `+5511999998888`).
- Fora do escopo: rotas `*/sync`, `agiuz-contact/{id}/add-tag|remove-tag`, `generate-auth-token` e `system/list`.

| Recurso | Operação | Método | Rota |
|---|---|---|---|
| Card (Negociação) | Listar (`column_id` obrigatório) | GET | `/api/agiuz-card/list` |
| | Listar Completo | GET | `/api/agiuz-card/list-full` |
| | Obter | GET | `/api/agiuz-card/load/{id}` |
| | Criar | POST | `/api/agiuz-card/store` |
| | Atualizar | PUT | `/api/agiuz-card/update/{id}` |
| | Mover | PUT | `/api/agiuz-card/move/{id}` |
| Card Chatlabs (por telefone) | Listar | GET | `/api/chatlabs/agiuz-card/list` |
| | Obter | GET | `/api/chatlabs/agiuz-card/load/{id}` |
| | Criar | POST | `/api/chatlabs/agiuz-card/store` |
| | Atualizar | PUT | `/api/chatlabs/agiuz-card/update/{id}` |
| | Mover | PUT | `/api/chatlabs/agiuz-card/move` |
| Comentário de Card | Listar / Criar | GET / POST | `/api/agiuz-card-comment/list` · `/store` |
| Tarefa de Card | Listar / Criar | GET / POST | `/api/agiuz-card-task/list` · `/store` |
| Cliente (Empresa) | Listar / Obter / Criar / Atualizar / Excluir | GET / POST / PUT / DELETE | `/api/agiuz-client/list` · `load/{id}` · `store` · `update/{id}` · `delete/{id}` |
| Contato | Listar / Obter / Criar / Atualizar / Excluir | GET / POST / PUT / DELETE | `/api/agiuz-contact/...` (mesmo padrão) |
| Etiqueta de Cliente | Listar / Obter / Criar / Atualizar / Excluir | GET / POST / PUT / DELETE | `/api/agiuz-tag/...` |
| Etiqueta de CRM (Card) | Listar / Obter / Criar / Atualizar / Excluir | GET / POST / PUT / DELETE | `/api/agiuz-crm-tag/...` |
| Campo Personalizado | Listar | GET | `/api/agiuz-custom-field/list` |
| Motivo de Perda | Listar | GET | `/api/agiuz-loss-reason/list` |
| Pesquisa de Empresa | Pesquisar / Obter (CNPJ) | GET | `/api/agiuz-company-search/list` · `load/{id}` |
| Usuário | Listar | GET | `/api/agiuz-user/list` |
| Workspace (Funil) | Listar | GET | `/api/agiuz-workspace/list` |

#### Card > Criar (`POST /api/agiuz-card/store`)

- Obrigatórios: `title`, `column_id` (UUID) e `order` (o node envia 0 por padrão).
- `tags` é **opcional** (`nullable|array`, UUIDs). Não é obrigatório.
- `contacts[]`: cada item exige `name`; `cpf` (formatado, 14 caracteres, válido), `email`, `phone` (com `+` e DDI) e `responsability` são opcionais. Sem `lead_id`, o contato vira contato órfão ligado ao card; com `lead_id`, os contatos são vinculados a esse cliente. A resposta traz `orphan_contacts[]` (ou `lead.client_contacts[]`).
- `external_data.chat_id`: campo "ID do Chat". A doc da API pede o `chat_id` para monitorar o atendente.
- `custom_fields`: objeto `{ "<id do campo>": valor }`.

#### Card > Atualizar

Só os campos preenchidos são enviados. **Não muda o card de etapa**: o código do update não lê `column_id` nem `order`; para mudar de etapa use **Mover**.

#### Card Chatlabs > Criar

Acha o contato pelo `lead_contact_phone` ou cria um novo. Obrigatórios: `title`, `column_id`, `lead_contact_phone`, `order`.

---

## Credenciais

Configure a credencial **Chatlabs API** com:

- **API Key** — Bearer token gerado no painel do Chatlabs
- **Base URL** — URL base da sua instância (ex: `https://app.chatlabs.com.br`)

Configure a credencial **Chatlabs CRM API** (usada só pelo node Chatlabs CRM) com:

- **Base URL** — `https://integrations-crm.chatlabs.com.br`, sem `/api` no final
- **System Token** — obrigatório, enviado no header `system-token`
- **Tenant Token** — obrigatório, enviado no header `tenant-token`

---

## Instalação

### Opção 1 — Via npm (recomendado)

No painel do n8n, acesse **Settings > Community Nodes** e instale o pacote:

```
n8n-nodes-chatlabs
```

Ou, se estiver rodando n8n via CLI:

```bash
npm install n8n-nodes-chatlabs
```

### Opção 2 — Copiando o build para o servidor Docker

Use essa opção para desenvolvimento local ou para ambientes sem acesso ao npm.

**1. Instale as dependências e faça o build:**

```bash
yarn install
yarn build
```

**2. Copie os arquivos compilados para o container e reinicie:**

```bash
docker cp . n8n:/home/node/.n8n/custom/chatlabs-community-n8n && docker restart n8n
```

> Na primeira vez, é necessário registrar o pacote dentro do container:
>
> ```bash
> docker exec -u root n8n sh -c "cd /home/node/.n8n/nodes && npm install /home/node/.n8n/custom/chatlabs-community-n8n"
> docker restart n8n
> ```
>
> Nas atualizações seguintes, basta buildar, copiar e reiniciar.

---

## Desenvolvimento

```bash
# Build único
yarn build

# Watch mode (recompila a cada alteração)
yarn dev
```
