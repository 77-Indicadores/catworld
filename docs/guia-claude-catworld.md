# O Códex do Catworld — queries do Firebird, à prova de erro

Manual para o **Claude** criar, testar, editar, recarregar e remover queries que leem o banco **Firebird** de um
cliente, usando só o Catworld em produção: pela **API** (com token) ou pela **tela** (navegador, com a pessoa logada).
Você **não precisa nem deve** abrir o código do projeto Catworld.

Leia na ordem. Não pule o Capítulo 0. Cada passo tem um **✔ Confira**: só avance quando ele bater.

> Endereço: `https://catworld.77indicadores.com.br` — toda rota `/api/v1/...` abaixo é relativa a ele.

---

## Capítulo 0 — Os Mandamentos

1. **Nunca digite senha nem token.** Nem no login, nem em formulário, nem em comando. Quem digita é a pessoa.
2. **Nunca peça para colarem token ou senha no chat.** Token vai para um arquivo local fora do git.
3. **Antes de mexer, fotografe:** linhas, colunas e data da última carga da tabela (Capítulo 4). Sem foto, não há como
   provar que nada quebrou.
4. **Teste toda query antes de salvar** (Capítulo 6). Query não testada não entra.
5. **Nunca mude nome de tabela ou de coluna sem avisar**: painel, Power BI e scripts leem por nome e quebram calados.
6. **Remover fonte apaga a tabela junto, para sempre.** Mostre a lista, espere um "sim" explícito.
7. **Uma alteração por vez.** Crie/edite uma fonte, espere `completed`, confira, só então a próxima.
8. **`completed` não é sucesso.** Sucesso é linhas e colunas batendo com o esperado.
9. **Dois dialetos:** a query da fonte é **Firebird**; a query de conferência é **do Catworld** (outro SQL).
   Não misture (Capítulo 5 e 11).
10. **Na dúvida, pare e pergunte.** Errar em produção custa mais que uma pergunta.

---

## Capítulo 1 — Por onde entrar (árvore de decisão)

```
Existe um arquivo de token (ex.: .env.catworld.local com CATWORLD_TOKEN=) na máquina?
├─ SIM → teste:  GET /api/v1/projects
│        ├─ 200 com a lista       → use a API (Capítulo 3.2). Para rotas ADMIN, use também a tela.
│        ├─ 401 INVALID_TOKEN     → token vencido/revogado → peça um novo (Capítulo 2.3)
│        └─ 403 / projeto ausente → token sem acesso a esse projeto → peça um com escopo certo
└─ NÃO → use a TELA (Capítulo 2.1). A pessoa faz o login; você opera.
         Quer API depois? Um ADMIN cria o token na tela (Capítulo 2.3).

A tarefa precisa de TESTAR query, ver tabelas do Firebird ou mexer em CONEXÃO?
└─ Essas rotas são só de ADMIN e o token não serve → precisa da TELA com usuário ADMIN logado.
```

| Ação | Token (WRITE no projeto) | Tela com usuário comum | Tela com ADMIN |
|---|:-:|:-:|:-:|
| Listar projetos, datasets, fontes, tabelas | ✔ | ✔ | ✔ |
| Ler dados (`/queries`) | ✔ | ✔ | ✔ |
| Criar / editar / atualizar / pausar / remover **fonte** | ✔ | ✔ (com escrita) | ✔ |
| **Testar query** (descrever colunas), listar tabelas/colunas do Firebird | ✘ | ✘ | ✔ |
| Ver / criar / editar / testar **conexão** | ✘ | ✘ | ✔ |
| Criar **token** | ✘ | ✘ | ✔ |
| Excluir tabela que não é de fonte | ✘ | ✘ | ✔ |

---

## Capítulo 2 — Entrar abençoado (login e token)

### 2.1 Login pela tela (sem token)

1. Abra `https://catworld.77indicadores.com.br/login` no navegador (Claude in Chrome).
2. A tela pede **Email** e **Senha**. **Pare aqui** e diga à pessoa: *"Faça o login nesta aba; me avise quando
   terminar."* Não preencha nada, nem o email.
3. Quando ela avisar, recarregue a página.

✔ **Confira:** você está fora da tela de login (vê a lista de projetos). Teste a sessão no `javascript_tool`:
```js
await fetch('/api/v1/projects').then(r => r.status)   // 200 = logado
```
✔ **É ADMIN?** `await fetch('/api/v1/connections').then(r => r.status)` → `200` = ADMIN; `403` = usuário comum.

A sessão dura algumas horas. Se uma chamada voltar `401 UNAUTHENTICATED`, peça o login de novo (mesmo passo 2).

### 2.2 Usar um token que já existe

O token fica num arquivo local ignorado pelo git (ex.: `.env.catworld.local`, linha `CATWORLD_TOKEN=...`).
**Não leia o valor em voz alta, não imprima, não copie para outro lugar.** Só o use via helper (Capítulo 3.2).

### 2.3 Criar um token (precisa de ADMIN logado na tela)

Guie a pessoa — ela clica, ela copia:

1. **Configurações → Tokens de API** (ou direto `/tokens`) → **Novo token**.
2. Nome descritivo (ex.: `claude-tmk-fontes`).
3. **Escopo:** o menor que resolve — `DATASET` (um dataset), `PROJECT` (um projeto) ou `GLOBAL` (tudo; evite).
4. **Permissão:** `WRITE` para criar/editar fontes; `READ` só para ler dados.
5. Validade: prefira com data de expiração.
6. O segredo aparece **uma única vez**. A pessoa cola no arquivo `.env.catworld.local` como
   `CATWORLD_TOKEN=<segredo>` e salva. Você não vê o valor.

✔ **Confira:** `bash get.sh /api/v1/projects` devolve `200` com o projeto esperado.

---

## Capítulo 3 — Ferramentas

### 3.1 Pela tela

- Navegação: **Projetos → (projeto) → (dataset)**. Dentro do dataset: abas **Tabelas**, **Fontes**, **Derivadas**.
- Conexões: **Configurações → Conexões externas** (só ADMIN).
- Para chamar a API com a sessão logada: `fetch('/api/v1/...')` no `javascript_tool`.

### 3.2 Pela API (terminal)

Salve no scratchpad e ajuste o caminho do arquivo do token:

```bash
# get.sh   — uso: bash get.sh /api/v1/datasets/<id>
TOKEN="$(grep -E '^CATWORLD_TOKEN=' /caminho/.env.catworld.local | cut -d= -f2-)"
printf 'header = "Authorization: Bearer %s"\n' "$TOKEN" | curl -sS --max-time 120 -K - \
  "https://catworld.77indicadores.com.br$1"
```

```bash
# send.sh  — uso: bash send.sh POST|PATCH|DELETE /api/v1/... corpo.json
TOKEN="$(grep -E '^CATWORLD_TOKEN=' /caminho/.env.catworld.local | cut -d= -f2-)"
printf 'header = "Authorization: Bearer %s"\n' "$TOKEN" | curl -sS --max-time 400 -K - -X "$1" \
  -H 'content-type: application/json' --data-binary "@$3" "https://catworld.77indicadores.com.br$2"
```

```python
# corpo.py — gera o JSON do corpo sem erro de aspas/acentos/quebras de linha
import json, pathlib
sql = pathlib.Path("query.sql").read_text(encoding="utf-8")
pathlib.Path("corpo.json").write_text(json.dumps({"sourceSql": sql}, ensure_ascii=False), encoding="utf-8")
```

- Token por `-K -` (entrada padrão): não aparece na lista de processos.
- **Corpo sempre por arquivo** e gerado com `json.dumps`. SQL passado na linha de comando chega cortado
  (`INVALID_JSON`), principalmente no Windows.
- Toda resposta vem como `{ "data": ..., "meta": ..., "error": ... }`. Erro: leia `error.code` e `error.message`.
- `429` = servidor ocupado: espere os segundos do cabeçalho `Retry-After` e repita. Não dispare dezenas em paralelo.

---

## Capítulo 4 — Reconhecimento (antes de qualquer mudança)

### 4.1 Achar os IDs

```
GET /api/v1/projects                → projetos (id, name, slug)
GET /api/v1/projects/:id            → o projeto com seus datasets (id, name) e tabelas
GET /api/v1/datasets/:id            → schemaName e tables[] (name, rowCount, lastDataAt, columns, source)
GET /api/v1/datasets/:id/sources    → fontes (id, name, mode, lastStatus, lastRowCount, lastError, connection)
GET /api/v1/dataset-sources/:id     → uma fonte em detalhe (sourceSql, refreshCron, active, lastStatus...)
GET /api/v1/connections             → (ADMIN) conexões; Firebird tem provider "firebird-ftp"
```

- **Schema:** nunca adivinhe; leia `schemaName`. Costuma ser `d_<projeto>_<dataset>`, mas há exceções.
- `tables[].source == null` → tabela de upload (ou derivada), não de fonte.
- Conexão certa = a do FTP **daquele cliente** (nome e caminho remoto batem). Na dúvida, pergunte.

### 4.2 A foto (obrigatória)

Para cada tabela que você vai tocar, anote antes:

| Item | De onde |
|---|---|
| Nome da tabela e `schemaName` | `GET /datasets/:id` |
| `rowCount` e `lastDataAt` | idem |
| Lista de colunas (nome e tipo) | idem, `tables[].columns` |
| `sourceSql` atual (se for fonte) | `GET /dataset-sources/:id` — **guarde num arquivo**: é o seu backup |
| Totais de controle (ex.: soma de valor, contagem por mês) | `POST /queries` (Capítulo 11) |
| Quem consome | pergunte à pessoa (painéis, Power BI, scripts) |

---

## Capítulo 5 — Escrever a query (dialeto Firebird)

A query da fonte roda **dentro da cópia do Firebird do cliente**. Use Firebird, não T-SQL nem Postgres.

### 5.1 Tradução rápida

| Você pensou em... | No Firebird é |
|---|---|
| `SELECT TOP 100` | `SELECT FIRST 100` (pular: `SKIP 50`) |
| `LIMIT 100` | `FIRST 100` |
| `GETDATE()` / `NOW()` | `CURRENT_DATE` / `CURRENT_TIMESTAMP` |
| `'2026-01-31'` | `DATE '2026-01-31'` ou `'31.01.2026'` |
| `ISNULL(x,0)` | `COALESCE(x, 0)` |
| `a + b` (texto) | `a \|\| b` |
| `CONVERT(...)` | `CAST(x AS VARCHAR(50))`, `CAST(x AS NUMERIC(18,4))`, `CAST(x AS DATE)` |
| `YEAR(d)` | `EXTRACT(YEAR FROM d)` |
| `LEN(s)` | `CHAR_LENGTH(s)` |
| Procedure | `SELECT * FROM S_NOME_PROC(param1, param2)` (procedure selecionável) |

### 5.2 Regras de ouro

- **Dê nome a toda coluna calculada** (`... AS VALOR_TOTAL`). O nome vira coluna da tabela, em minúsculas.
- **Liste as colunas** em vez de `SELECT a.*, b.*`. Nomes repetidos são aceitos (o 2º vira `NOME_2`, o 3º `NOME_3`),
  mas isso confunde quem lê.
- **Números:** inteiros chegam `bigint`; `NUMERIC/DECIMAL` chegam exatos. **`DOUBLE PRECISION`/`FLOAT` chegam como
  texto** (o Catworld não arredonda sem pedirem). Vai ter conta com a coluna? `CAST(X AS NUMERIC(18,4)) AS X`.
- **Datas** chegam como data/hora. **BLOB de texto** chega como texto; **BLOB binário** chega nulo.
- Procedures do ERP que gravam durante o SELECT (contadores) funcionam: a gravação é desfeita no fim.
- Funções externas: funcionam a `ib_udf` (ex.: `FRAC`) e as da `rfunc` que o Catworld recria (`INCDATE`, `ROUND`,
  `ROUND2`, `LASTDAY`, `DTPAGAMENTO`, `PARSE`, `LONGPARSE`, `STRCOUNT`). Qualquer outra dá
  *"Function X is not defined, module name or entrypoint could not be found"* → reescreva com funções nativas.
- **Não filtre por "hoje" sem querer:** `WHERE data >= CURRENT_DATE - 30` muda a cada carga. Se a ideia é histórico
  completo, não filtre.
- Sem `ORDER BY` desnecessário: a ordem não é preservada na tabela.
- Evite tabelas de usuários/senhas do ERP (colunas como `SENHA`, `TOKEN`): todo mundo do projeto passa a ver.

---

## Capítulo 6 — Testar a query (precisa de ADMIN)

**Tela:** em **Adicionar fonte de dados** ou **Editar fonte**, cole a query no campo **Consulta SQL** e clique
**Testar consulta**. Aparecem as colunas ou o erro do Firebird.

**API (sessão ADMIN no navegador):**
```js
await fetch(`/api/v1/connections/${connId}/columns?sql=${encodeURIComponent(sql)}`).then(r => r.json())
// data: [{ originalName, sqlName, sqlType, nullable }]   ou   error.message = erro do Firebird
```

- Só descreve as colunas, não lê linhas. A 1ª chamada pode levar ~20 s (reabre a cópia do banco).
- Explorar o banco: `GET /api/v1/connections/:id/tables` e `GET /api/v1/connections/:id/columns?schema=public&table=NOME`.

✔ **Confira:** a lista de colunas (nome **e** tipo) é exatamente a que você quer. Comparando com a foto: mesmas
colunas, mesma ordem, mesmos tipos? Se mudou algo, você está no caso "colunas mudaram" (Capítulo 8.2).

**Ver linhas de verdade antes de publicar:** crie uma fonte de rascunho com prefixo `zz_` (Capítulo 7), confira
(Capítulo 11) e **remova o rascunho** (Capítulo 10). Nunca deixe `zz_` esquecida.

---

## Capítulo 7 — Criar uma fonte nova

### 7.1 Antes

- [ ] Query testada (Capítulo 6).
- [ ] Nome da tabela decidido: minúsculas, sem espaço/acento (ex.: `previsao_receber`).
- [ ] Já existe tabela com esse nome no dataset? É **upload** → a fonte vai assumir a tabela (ver 7.4). É **fonte** →
  não crie; edite a existente (Capítulo 8).
- [ ] Se a tabela vinha de **upload automático** (um script envia arquivo), a pessoa desligou esse envio. Senão o
  upload sobrescreve a fonte. `GET /api/v1/uploads` → `createdBy` mostra quem envia.

### 7.2 Pela tela

1. Dataset → aba **Fontes** → **Adicionar fonte de dados**.
2. **Conexão:** a do FTP do cliente.
3. **Usar consulta** → cole em **Consulta SQL** → **Testar consulta**.
4. **Nome da tabela no Catworld**.
5. Uso: **Copiar para o Catworld**. Agendamento: vazio (atualiza quando chega backup novo).
6. Sincronização: **Substituir tudo a cada carga** (o normal).
7. Avance com **Continuar** até **Adicionar fonte**.

### 7.3 Pela API

`POST /api/v1/datasets/:datasetId/sources`
```json
{ "connectionId": "<uuid da conexão firebird-ftp>", "name": "nome_da_tabela", "mode": "extract",
  "sourceKind": "query", "sourceSql": "SELECT ...", "refreshCron": null, "keyColumn": null, "keysSql": null }
```
Use `--max-time 400`: a criação reabre o banco e pode levar 1–2 min.

### 7.4 O que acontece

- A criação valida a query e **já enfileira a 1ª carga**.
- Tabela de upload com o mesmo nome: a fonte **assume** a tabela sem apagar antes (quem lê não fica sem tabela).
- Fonte com o mesmo nome já existe: `409 SOURCE_ALREADY_EXISTS`.

### 7.5 ✔ Confira (até bater)

1. `GET /api/v1/dataset-sources/:id` a cada ~30 s → `lastStatus`: `queued` → `running` → `completed` ou `failed`.
2. `failed` → leia `lastError` e vá ao Capítulo 13.
3. `completed` → compare `lastRowCount` com o esperado e as colunas com a query (`GET /datasets/:id`).
4. Aviso `INTEGRITY_SUSPECT: DROP_GT_PCT` = bem menos linhas que antes: **pare e investigue** (Receita 16.5).
5. Rode os totais de controle (Capítulo 11) e compare com a foto.

---

## Capítulo 8 — Editar uma fonte

Primeiro: **guarde o `sourceSql` atual num arquivo** (é a volta). Depois teste a query nova (Capítulo 6) e
compare as colunas com a foto. Há dois caminhos:

### 8.1 As colunas são as mesmas (só mudou filtro, cálculo, join)

- **Tela:** linha da fonte → **Editar fonte** → **Consulta SQL** → **Testar consulta** → salvar → **Atualizar**.
- **API:** `PATCH /api/v1/dataset-sources/:id` `{ "sourceSql": "..." }` e depois
  `POST /api/v1/dataset-sources/:id/refresh` `{}`.

### 8.2 As colunas mudaram (entrou/saiu coluna, mudou nome ou tipo)

Sem preparo, a carga falha com *"A estrutura da origem mudou ... cadastre a consulta de reconciliação e rode uma
reconciliação"* (`SOURCE_SCHEMA_CHANGED`).

1. **Avise a pessoa** quais colunas mudam e quem pode quebrar. Espere o "sim".
2. **Tela:** **Editar fonte** → **Consulta SQL** e **Consulta de reconciliação (sem filtro de data)** com o **mesmo**
   SQL → salvar.
   **API:** `PATCH { "sourceSql": "X", "sourceSqlReconciliation": "X" }`.
3. Rode a reconciliação: `POST /api/v1/dataset-sources/:id/refresh` `{ "reconciliation": true }`.
4. Nas próximas edições, mantenha `sourceSql` e `sourceSqlReconciliation` **iguais**.

✔ **Confira** igual ao 7.5. **Deu errado?** Volte o SQL guardado (mesmo procedimento) e atualize.

### 8.3 Outros ajustes

| Quero | Tela | API |
|---|---|---|
| Renomear a tabela (**quebra quem lê**) | Nome no Catworld | `PATCH { "name": "..." }` |
| Agendar (cron em **UTC**) | Agendamento (cron UTC) | `PATCH { "refreshCron": "0 9 * * *" }` (= 6h de Brasília) |
| Voltar a "quando chega backup" | apagar o agendamento | `PATCH { "refreshCron": null }` |

---

## Capítulo 9 — Recarregar, pausar, cancelar

| Quero | Tela | API |
|---|---|---|
| Recarregar agora | **Atualizar** | `POST /dataset-sources/:id/refresh` `{}` |
| Repetir uma que falhou | **Tentar novamente** | idem |
| Cancelar carga em andamento | — | `POST /dataset-sources/:id/refresh?action=cancel` |
| Aceitar queda grande legítima | — | `POST .../refresh` `{ "acceptDrop": true }` (fica auditado; só com "sim" da pessoa) |
| Pausar / retomar | **Sync ativo / Sync pausado** | `PATCH { "active": false }` / `{ "active": true }` |

- "Atualizar" usa o **último backup que chegou no FTP**. Se o cliente não mandou backup novo, o dado não muda.
- Chegou backup novo → **todas** as fontes daquela conexão recarregam sozinhas (a conexão olha o FTP a cada
  60 min por padrão).

---

## Capítulo 10 — Remover (protocolo)

Remover fonte (`DELETE /api/v1/dataset-sources/:id` ou **Remover fonte**) **apaga a tabela junto**. Sem volta.

1. Liste para a pessoa: nome da fonte, tabela, linhas, quem consome.
2. Guarde o `sourceSql` num arquivo (permite recriar a fonte, não os dados antigos).
3. Espere um **"sim, pode remover X"** explícito para cada item.
4. Remova uma por vez e confira em `GET /datasets/:id` que só aquela saiu.

Exceção sem protocolo pesado: rascunhos `zz_` que você mesmo criou nesta sessão — remova e avise.

---

## Capítulo 11 — Conferir os dados (`POST /api/v1/queries`)

```json
{ "projectId": "<uuid>", "sql": "select count(*) as n from d_x_y.tabela", "limit": 10000, "timeout": 60 }
```

- **Atenção ao dialeto:** aqui o SQL roda **no Catworld**, não no Firebird. É um subconjunto de T-SQL:
  `TOP` (não `FIRST`), sempre `schema.tabela`, colunas em **minúsculas**.
- `count(*) filter (where ...)` é recusado (`UNSUPPORTED_CONSTRUCT`) → `sum(case when ... then 1 else 0 end)`.
- `text = integer` dá erro → compare como texto (`id = '112446'`).
- Tipo real de uma coluna: `select pg_typeof(col)::text as t from schema.tabela` com `"limit": 1`.
- Colunas `cw_synced_at` / `cw_deleted_at` são internas do Catworld.

Conferências que pegam quase tudo:
```sql
select count(*) as linhas from s.t
select count(*) - count(col) as nulos_col from s.t                    -- coluna que virou nula?
select <mes>, count(*), sum(valor) from s.t group by <mes> order by 1 -- buraco em algum mês?
```

---

## Capítulo 12 — A conexão Firebird (só ADMIN)

Normalmente ela já existe; **não crie outra** para o mesmo FTP. Tela: **Configurações → Conexões externas**.

| Campo | O que é |
|---|---|
| Tipo | **Firebird via FTP (backup .fdb)** |
| Host do FTP / porta (21) / usuário / **senha** | Do FTP do cliente. **A senha quem digita é a pessoa.** |
| Caminho remoto | Pasta no FTP onde chega o ZIP (ex.: `/PLV`) |
| Padrão do arquivo | Nome do ZIP; use o **nome exato** se a pasta tiver backups antigos (senão pode pegar o errado) |
| Arquivo dentro do ZIP / charset | Opcionais (charset vazio = UTF8) |
| Verifica a cada | Minutos entre olhadas no FTP (padrão 60) |

Botão **Testar conexão** confirma acesso ao FTP. Editar a conexão afeta **todas** as fontes dela: avise antes.
Histórico de verificações: `GET /api/v1/connections/:id/health`.

---

## Capítulo 13 — Erros e o que fazer

| Mensagem / sintoma | Causa provável | Saída |
|---|---|---|
| `401 INVALID_TOKEN` | Token vencido, revogado ou errado | Novo token (2.3) |
| `401 UNAUTHENTICATED` | Sessão do navegador expirou | Pessoa faz login de novo (2.1) |
| `403 FORBIDDEN` em `/connections/...` | Rota só de ADMIN | Tela com ADMIN logado |
| `403 FORBIDDEN` em fonte/dataset | Token/usuário sem escrita no projeto | Token com escopo/permissão certos |
| `INVALID_JSON` | Corpo montado na mão ou cortado | Gerar com `json.dumps` e mandar por arquivo |
| `VALIDATION_ERROR` | Campo faltando/errado (veja `details.issues`) | Corrigir o campo indicado |
| `409 SOURCE_ALREADY_EXISTS` | Já há fonte com esse nome | Editar a existente |
| `SOURCE_SCHEMA_CHANGED` / "A estrutura da origem mudou" | Colunas/tipos mudaram | Capítulo 8.2 |
| "Column unknown" / "Token unknown" / "Dynamic SQL Error" | SQL inválido no Firebird (muitas vezes T-SQL) | Tabela 5.1, testar de novo |
| "Function X is not defined, module name or entrypoint..." | Função externa não instalada | Reescrever com funções nativas |
| `INTEGRITY_SUSPECT: DROP_GT_PCT` | Muito menos linhas que antes | Receita 16.5 |
| Coluna numérica veio texto | Era `DOUBLE PRECISION`/`FLOAT` | `CAST(X AS NUMERIC(18,4)) AS X` + 8.2 |
| Dado não mudou após "Atualizar" | Não chegou backup novo no FTP | Normal; confirmar com o cliente |
| Parada em `queued` muito tempo | Fila ocupada ou banco reabrindo | Esperar alguns minutos; depois `?action=cancel` e Atualizar |
| `429` | Servidor ocupado | Esperar `Retry-After`, repetir, menos paralelo |
| `UNSUPPORTED_CONSTRUCT` em `/queries` | SQL de conferência com construção não aceita | Capítulo 11 |

Erro que não está aqui: copie `error.code` + `error.message` exatos para a pessoa. Não invente causa.

---

## Capítulo 14 — Navegador: cuidados práticos

- Chamada longa (minutos) trava a aba do Claude in Chrome. Dispare em segundo plano e consulte depois:
  ```js
  window.__job = {stage:'start'}; (async () => { const r = await fetch(...).then(x => x.json()); window.__job = {stage:'done', r}; })(); 'ok'
  // depois: JSON.stringify(window.__job)
  ```
- SQL grande demais para colar: comprima (gzip + base64) e descomprima com `DecompressionStream`.
- "tab not in group": liste as abas de novo (o id muda).
- Não clique em **Remover**, **Excluir** ou **Remover conexão** sem o protocolo do Capítulo 10.

---

## Capítulo 15 — O que NUNCA fazer

- Digitar senha/token, ou pedir que colem no chat.
- Salvar query sem testar.
- Criar segunda conexão para o mesmo FTP.
- Criar fonte com nome de tabela que outra **fonte** já usa.
- Mudar nome de tabela/coluna sem avisar.
- Remover fonte/tabela sem "sim" explícito.
- Usar `acceptDrop` sem entender por que as linhas caíram.
- Deixar rascunho `zz_` para trás.
- Declarar sucesso só porque deu `completed`.

---

## Capítulo 16 — Receitas

### 16.1 Query nova
Capítulos 4 → 5 → 6 → 7 → 11 → relatório (17).

### 16.2 Mudar uma query existente
Foto (4.2) → guardar `sourceSql` → escrever (5) → testar (6) → colunas iguais? 8.1 : 8.2 → conferir (11) → relatório.

### 16.3 Trocar uma tabela de upload por fonte Firebird
1. Foto da tabela de upload.
2. Descobrir a query que reproduz o arquivo (comparar colunas, Capítulo 6).
3. A pessoa **desliga o envio automático** do arquivo.
4. Criar a fonte com o **mesmo nome** da tabela (ela assume a tabela).
5. Conferir linhas/colunas/totais contra a foto. Diferença de nome de coluna → avisar.

### 16.4 "Mover" para outro dataset
Não existe mover. Crie a fonte igual no dataset novo → confira → avise quem consome (o schema muda) → só então
remova a antiga (Capítulo 10).

### 16.5 Investigar queda de linhas (`DROP_GT_PCT`)
1. A query mudou? Compare com o `sourceSql` guardado.
2. O backup novo é menor? (cliente mandou cópia parcial/antiga — pergunte.)
3. Filtro por data relativa (`CURRENT_DATE`)? Ele muda sozinho.
4. Conte por mês/obra/empresa (Capítulo 11) e mostre onde sumiu.
5. Só com explicação e "sim" da pessoa: `{ "acceptDrop": true }`.

---

## Capítulo 17 — Relatório final para a pessoa

Sempre termine com:

```
O que mudou:   fonte <nome> (<dataset>) — criada | SQL alterado | removida
Antes → depois: <linhas antes> → <linhas depois>; colunas: <iguais | +x, -y, renomeada z>
Conferência:   <totais de controle batem? quais>
Pendências:    <ex.: avisar o painel X da coluna renomeada; desligar upload Y; rascunhos removidos>
Não verificado: <o que você não conseguiu conferir>
```
