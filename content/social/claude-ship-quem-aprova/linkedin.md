A Anthropic lançou o Claude Ship. Ele revisa pull request, conserta CI quebrado e conflito, e pode aprovar a mudança com uma policy escrita em linguagem natural.

Eu deixaria um agente aprovar merge. Sim. Delegar trabalho para IA não é o problema. O problema é deixar acontecer sem supervisão ou sem um gate que eu consiga explicar.

O gargalo da minha semana é revisão e CI, não escrever código. Gates estratégicos são o que permite que até isso passe por uma IA. O Steward conserta e não mergeia. O Approvals decide. A pessoa escreve a regra e começa em modo de observação.

Neste blog o agente abre o PR e eu aprovo o merge. Na frente tem cobertura 90/85, lockfile só pnpm, lint, typecheck, build, E2E, Snyk e preview na Vercel.

https://blog.kalleopinheiro.com.br/posts/claude-ship-quem-aprova
