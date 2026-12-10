# Balcão

- Suba esta worktree com `./scripts/dev.sh up`. Use as URLs impressas.
- Encerre os serviços da worktree com `./scripts/dev.sh down`.
- Rode `node scripts/gates.cjs` antes de entregar. Para preparar as
  dependências sem subir serviços, rode `./scripts/dependencies.sh`.
- A subida ativa o pre-commit. Ele verifica tipos e lint no índice do Git.

## Contas locais

| Papel | E-mail | Senha |
|---|---|---|
| Admin | admin@balcao.dev | Admin@123 |
| Atendente | agente@balcao.dev | Agente@123 |
| Cliente | cliente@balcao.dev | Cliente@123 |

## Camadas

- `api/src/main.ts` conecta as dependências. `api/src/http/` recebe HTTP e
  chama serviços ou funções injetadas. Acesso a Prisma fica nos repositórios.
- `api/src/services/` recebe dados tipados e lança erros de domínio.
  Adaptadores Express e Multer ficam na camada HTTP.
- `api/src/domain/` importa apenas módulos do próprio domínio.
- Leia o ambiente em `api/src/config/` ou `web/src/config/`. O pacote
  OpenAI fica em `api/src/integrations/`. O front define os próprios tipos.
- Preserve o contrato caixa-preta e mantenha os testes unitários em
  `api/src/**/*.test.ts`. O worker tem seu próprio processo.

O [README](README.md) explica os gates, as portas e os testes. O
[kit oficial](kit-gates/README.md) verifica os diagnósticos com violações
plantadas. O [registro de incidentes](docs/incidentes.md) aponta as correções.
