# Contrato de disponibilidade e previsibilidade

Testado em `src/app/api/availability.test.ts` (roda no CI).

**Sondas**
- `GET /api/health/live`: 200 sem tocar em banco (processo vivo).
- `GET /api/health/ready`: 200 `{status:"ready"}` se plano de controle e storage respondem; senao 503 `{status:"not_ready"}` — o motivo vai so para o log.
- `GET /api/health/status`: anonimo ve so `sql.ok`; autenticado ve commit/latencia/erro. Sondas nao geram eventos de auditoria.
- Worker: pulsacao a cada ~15s em `cw_system_settings`, consumida por `scripts/worker-healthcheck.mjs` (90s = travado).

**Erros**
- Falha interna: 500 `INTERNAL_ERROR` generico com `details.errorId` (mensagem original so no log/Sentry). Erros de conexao de banco nunca chegam ao cliente.
- Entrada invalida: 400 (`VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_CRON`); conflito: 409 `CONFLICT`; timeout de consulta: 408 `QUERY_TIMEOUT`.

**Sobrecarga**
- Consultas (`/api/v1/queries`, stream e export) disputam 8 slots simultaneos (`CATWORLD_MAX_CONCURRENT_QUERIES`). Sem slot livre a requisicao ESPERA numa fila por prioridade (sessao de usuario > token/integracao > export; mesma prioridade por ordem de chegada) por ate 30s (`CATWORLD_QUERY_QUEUE_WAIT_MS`), com no maximo 200 na fila (`CATWORLD_QUERY_QUEUE_MAX`). So entao: 429 `TOO_MANY_CONCURRENT_QUERIES` com `Retry-After`. Cliente que desconecta sai da fila.
- 429 `RATE_LIMIT_EXCEEDED` com `Retry-After` e so trava anti-loop por principal: consultas 1200/min (`CATWORLD_RATE_LIMIT_QUERY`), uploads 300/min (`CATWORLD_RATE_LIMIT_UPLOAD`), demais 2400/min (`CATWORLD_RATE_LIMIT_DEFAULT`); OData isento. Fila e limites sao por instancia (nao compartilhados entre replicas).

**Degradacao**
- Painel do worker: banco indisponivel ou valor invalido => env/default (nunca NaN/0). Retencao idem.
- Falha ao gravar auditoria nunca derruba a requisicao. `claim` transiente do worker e logado e repetido; jobs presos sao recuperados (`recoverStale`) e liberados no restart (`releaseSelf`).
