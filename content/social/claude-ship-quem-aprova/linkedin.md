A Anthropic lançou o Claude Ship. Ele revisa pull request, conserta CI quebrado e conflito, e pode aprovar a mudança com uma policy escrita em linguagem natural.

Isso já dá para fazer sem ele. O que segura o merge é um harness: testes, CI, gates, policies e verificação automática, em cima de uma estrutura de projeto que o agente não pode afrouxar. O Ship é uma forma. Não é a condição.

Eu deixaria um agente aprovar o rotineiro. Delegar não é o problema. O problema é deixar passar sem validação. O gargalo da minha semana é revisão e CI, não escrever código.

No EstomaSysTech, o sistema de gestão clínica que eu construo e opero, a mudança comum já entra quando o CI está verde. O sensível e a produção continuam comigo. Neste blog a esteira é menor, e o desenho é o mesmo: cobertura 90/85, lockfile só pnpm, lint, typecheck, build, E2E, Snyk e preview.

https://blog.kalleopinheiro.com.br/posts/claude-ship-quem-aprova
