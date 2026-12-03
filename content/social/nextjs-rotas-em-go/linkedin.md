O Next.js 16.5 quebrou uma regra de dez anos e passou a aceitar rotas em Go (`route.go`) ao lado de TypeScript no App Router, além de iniciar a reescrita do `next start` em Go.

A aposta da Vercel é que agentes de código zeraram o custo de alternar entre linguagens (60% dos deploys na plataforma em novembro já vieram de agentes). Escrever o handler em Go ficou rápido, mas o time ainda precisa sustentar duas toolchains no CI, compartilhar contratos de tipos e autenticação e acompanhar logs e conexões nos dois processos.

No post novo, detalhei os números publicados pela Vercel, as limitações atuais da flag experimental e onde vale usar `route.go` em vez de manter um serviço separado:

https://blog.kalleopinheiro.com.br/posts/nextjs-rotas-em-go
