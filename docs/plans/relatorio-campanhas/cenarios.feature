# language: pt
Funcionalidade: Listar envios de campanha no node Chatlabs
  Como quem monta workflows no n8n
  Quero listar os envios de campanha da Chatlabs com a credencial chatlabsApi
  Para usar campanha, telefone, contato, protocolo, data e status de cada envio sem node HTTP à parte

  Contexto:
    Dado uma credencial chatlabsApi com API Key válida e Base URL da API Chatlabs
    E o node Chatlabs com o recurso "Campanha" e a operação "Listar Envios"
    E o campo "Slug da Empresa" preenchido com o slug da empresa do token

  Cenário: Chamar a rota de relatório com autenticação correta
    Quando executo o node com Data Inicial "2026-12-09" e Data Final "2026-12-10"
    Então o node faz GET em "{baseUrl}/reports/campaign-chats/csv"
    E envia a query "beginDate=2026-12-09" e "endDate=2026-12-10"
    E envia o header "Authorization" com "Bearer <API Key>"
    E envia o header "company-slug" com o slug informado

  Cenário: Um item por envio com campos normalizados
    Dado que a API responde um CSV com BOM, separador ";" e 2 linhas de envio
    Quando executo o node
    Então a saída tem 2 itens
    E cada item tem "campaign", "phone", "contactName", "protocol", "sentAt", "sendStatus" e "metaStatus"
    E "sendStatus" vem como código, por exemplo "finished" para "Enviado"
    E cada item aponta para o item de entrada em pairedItem

  Cenário: CSV com aspas, ponto e vírgula e quebra de linha no texto
    Dado que o nome da campanha no CSV é "Black Friday; 50%" entre aspas
    E que o erro de envio tem aspas escapadas e quebra de linha
    Quando executo o node
    Então "campaign" é "Black Friday; 50%"
    E "sendError" mantém o texto original sem as aspas externas

  Esquema do Cenário: Empresa em outro idioma
    Dado que a empresa usa o idioma "<idioma>"
    E que a API responde o CSV com cabeçalhos nesse idioma
    Quando executo o node
    Então os itens têm os mesmos campos normalizados
    E "sendStatus" vem como código

    Exemplos:
      | idioma |
      | pt_BR  |
      | en_US  |
      | es_ES  |

  Cenário: Intervalo sem envios
    Dado que a API responde só a linha de cabeçalho
    Quando executo o node
    Então a saída não tem itens

  Cenário: Filtrar por campanha
    Dado que o CSV tem envios das campanhas "Natal" e "Black Friday"
    Quando executo o node com o filtro de campanha "natal"
    Então a saída tem só os envios da campanha "Natal"

  Cenário: Ignorar envios com erro
    Dado que o CSV tem um envio "Enviado" e um envio "Erro" com "Erro Envio" preenchido
    Quando executo o node com "Ignorar Envios com Erro" ligado
    Então a saída tem só o envio "Enviado"

  Cenário: Datas inválidas
    Quando executo o node com Data Inicial "2026-12-10" e Data Final "2026-12-01"
    Então o node falha sem chamar a API
    E a mensagem diz que a data inicial deve ser menor ou igual à data final

  Cenário: Data em formato ISO
    Quando executo o node com Data Inicial "2026-12-09T15:00:00.000Z"
    Então o node envia "beginDate=2026-12-09"

  Cenário: Token sem permissão ou slug de outra empresa
    Dado que a API responde 403
    Quando executo o node
    Então o node falha com uma mensagem que cita a permissão "read_dashboard" e o "company-slug"

  Cenário: Continuar em caso de erro
    Dado que a API responde 401
    E que "Continue On Fail" está ligado
    Quando executo o node
    Então a saída tem 1 item com o campo "error"

  Cenário: Cabeçalho inesperado
    Dado que a API responde um CSV sem a coluna de campanha
    Quando executo o node
    Então o node falha com uma mensagem que lista o cabeçalho recebido

  Cenário: Operações existentes não mudam
    Quando executo a operação "Listar" do recurso "Chat"
    Então a saída continua com 1 item por item de entrada, igual à versão 1.3.0
