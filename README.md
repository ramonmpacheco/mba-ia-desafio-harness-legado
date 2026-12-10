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
node scripts/gates.cjs
./scripts/dev.sh down
```

Use `up` para construir e subir o front, a API, o worker e o Postgres, aplicar as migrations e carregar a seed. A subida também prepara as dependências locais e ativa o pre-commit. A saída informa as URLs do front e da API, a conexão com o banco local e o caminho dos anexos. Abra a URL do front e entre com uma das contas abaixo.

Você pode rodar `up` novamente na mesma pasta. O Compose associa o ambiente ao caminho físico da worktree e o Docker escolhe as portas publicadas. O front encaminha as requisições de API ao serviço da mesma rede. Use `down` para encerrar essa cópia. O banco e os anexos permanecem no disco para a próxima subida.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

Rode `node scripts/gates.cjs` na raiz. O comando roda as verificações em sequência, lista cada violação com regra e arquivo e retorna código diferente de zero se houver falhas. G10 também informa o nome da dependência sem uso. Use `./scripts/dependencies.sh` para preparar as dependências quando quiser rodar os gates sem subir os serviços.

| Regra | Verificação | Ferramenta |
|---|---|---|
| G1 | API e front sem erros de tipo | Compilador TypeScript |
| G2 | Variáveis, parâmetros e imports usados, sem `any` explícito | Diagnósticos e árvore sintática do TypeScript |
| G3 | Testes unitários da API passando | Vitest com saída JSON |
| G4 | Camada HTTP sem dependência de Prisma ou dos repositórios | Resolução de módulos do TypeScript |
| G5 | Ambiente lido em `src/config/` na API e no front | Árvore sintática do TypeScript |
| G6 | Serviços sem imports de Express, Multer ou da camada HTTP | Resolução de módulos do TypeScript |
| G7 | OpenAI importada em `api/src/integrations/` | Árvore sintática do TypeScript |
| G8 | Front sem imports da API, incluindo tipos | Resolução de módulos do TypeScript |
| G9 | Imports sem ciclos na API e no front | Grafo de módulos do TypeScript |
| G10 | Arquivos, exports e dependências em uso | Grafo de módulos e símbolos do TypeScript, manifests e scripts npm |
| G11 | Proíbe comentários de supressão em `api/src/` e `web/src/` para preservar a cobertura das verificações | Scanner do TypeScript |
| G12 | Domínio depende apenas de módulos do próprio domínio para manter tipos e erros independentes de persistência, HTTP e integrações | Resolução de módulos do TypeScript |

O [kit oficial](kit-gates/README.md) planta e desfaz exemplos de G1 a G10. Rode em um checkout limpo:

```bash
bash kit-gates/verificar.sh . "node scripts/gates.cjs"
```

Para ver G11 e G12 falharem, copie um exemplo de cada vez e remova o arquivo depois do teste:

```bash
cp docs/gate-examples/suppression.ts.example api/src/services/exemplo-g11.ts
node scripts/gates.cjs
rm api/src/services/exemplo-g11.ts

cp docs/gate-examples/domain-dependency.ts.example api/src/domain/exemplo-g12.ts
node scripts/gates.cjs
rm api/src/domain/exemplo-g12.ts
```

O hook executa G1 e G2 sobre o conteúdo preparado para o commit, inclusive quando há mudanças adicionais na árvore de trabalho.

## Decisões

- Cada caminho de worktree gera um projeto Compose. O Docker aloca portas de host livres e dá a cada projeto sua própria rede e seu próprio Postgres. Os anexos ficam em `.balcao/uploads` dentro da worktree. O Vite encaminha `/api` à API da mesma rede e o worker usa o banco desse projeto.
- A seed usa uma transação com lock consultivo, reaproveita as contas por e-mail e procura os chamados de exemplo antes de inserir. O comando de parada preserva o volume de dados e a pasta de anexos para a próxima subida.
- `api/src/main.ts` conecta as rotas aos serviços e repositórios. As rotas adaptam Express e Multer, enquanto os serviços recebem dados tipados. Configuração de ambiente e OpenAI foram centralizadas, o front passou a definir o contrato que consome e o ciclo entre chamados e notificações foi removido.
- O [AGENTS.md](AGENTS.md) aponta para os comandos executáveis e as regras de camada. O CLAUDE.md usa a mesma entrada. Consulte o [registro de incidentes](docs/incidentes.md) para ver quais falhas motivaram mudanças no harness.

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
