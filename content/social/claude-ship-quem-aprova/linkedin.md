A Anthropic lançou o Claude Ship. Ele revisa pull request, conserta CI quebrado e conflito, e pode aprovar a mudança com uma policy escrita em linguagem natural.

Mesmo sem o Claude Ship dá para fazer o merge, se o harness estiver definido e a estrutura do projeto aguentar: testes, CI, gates, policies e verificação automática. O Ship é um jeito de operar isso.

Delegar o trabalho para IA hoje não é um problema, e sim deixá-lo acontecer sem supervisão ou validação. O gargalo da minha semana é revisão e CI, não escrever código. Eu deixaria o agente aprovar o rotineiro.

No EstomaSysTech, o sistema de gestão clínica que eu construo e opero, a mudança comum já entra quando o CI está verde. O sensível e a produção continuam comigo. Neste blog a esteira é menor: cobertura 90/85, lockfile só pnpm, lint, typecheck, build, E2E, Dependabot, pnpm audit e preview. O Snyk fica no check externo do PR, security/snyk.

https://blog.kalleopinheiro.com.br/posts/claude-ship-quem-aprova
