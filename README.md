# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API.

## Como rodar

Você precisa de Git, Node.js LTS (22.12 ou mais recente) e Docker com Docker Compose v2.

Na raiz do checkout ou da worktree:

```bash
./scripts/dev.sh up
./scripts/dev.sh down
```

Use `up` para construir e subir o front, a API, o worker e o Postgres, aplicar as migrations e carregar a seed. A saída informa as URLs do front e da API, a conexão com o banco local e o caminho dos anexos. Abra a URL do front e entre com uma das contas abaixo.

Você pode rodar `up` novamente na mesma pasta. O Compose associa o ambiente ao caminho físico da worktree e o Docker escolhe as portas publicadas. O front encaminha as requisições de API ao serviço da mesma rede. Use `down` para encerrar essa cópia. O banco e os anexos permanecem no disco para a próxima subida.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## IA

O ambiente do Compose usa o modo fake, que classifica os chamados por palavras-chave e dispensa chave de API. A execução manual da API permite selecionar o modo `openai` com as opções de `api/.env.example`.

## Testes

Para rodar os testes unitários da API:

```bash
cd api
npm ci
npm test
```

Os testes de integração da API usam um banco migrado separado. Passe a URL desse banco em `DATABASE_URL_TEST` ao executar `npm run test:integration` em `api/`.

Para rodar os testes caixa-preta, use a URL da API impressa pelo comando de subida:

```bash
cd blackbox
npm ci
API_URL="http://127.0.0.1:PORTA_DA_API" npm test
```
