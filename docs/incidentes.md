# Incidentes registrados durante a implementação

| O que aconteceu | Mudança que evita a repetição | Commit |
|---|---|---|
| A primeira implementação dos gates incluía JavaScript no programa TypeScript, mas o compilador não analisava os arquivos JS semanticamente. Em uma sondagem, uma constante sem uso em um módulo CommonJS apareceu em G10 como arquivo sem uso e passou por G2. | Ativamos `checkJs`. A mesma constante passou a gerar um diagnóstico G2 no arquivo `.cjs`. | `c19fc99` |
| A regra G5 reconhecia a leitura direta do ambiente, mas permitia que um serviço fizesse `const runtime = process` e lesse `runtime['env']`. A sondagem mostrou apenas o diagnóstico de arquivo sem uso. | O gate passou a rastrear aliases do objeto `process` nas declarações, inclusive aliases encadeados e imports de `node:process`. A sondagem passou a gerar G5. | `ddb09c4` |
| G10 marcava todos os exports de um módulo como consumidos quando um teste usava `import * as values`. Em uma sondagem com dois exports, o acesso a `values.used` escondia o export `unneeded`. | O gate passou a consultar os símbolos do compilador para identificar quais membros do namespace são lidos. A sondagem passou a reportar somente `unneeded` no módulo exportador. | `20613ce` |
