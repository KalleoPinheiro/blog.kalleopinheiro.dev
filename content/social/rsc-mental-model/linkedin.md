O nome Server Component empurra para o lugar errado. No texto eu trato RSC como fronteira de serialização: arquivo, banco e segredo de um lado, DOM e evento do outro. O navegador recebe o resultado da execução. O JavaScript do módulo fica no servidor, então um ORM ou um parser de markdown não entra no bundle.

O cache também muda de endereço. A Full Route Cache é estática por padrão. Cookies, headers ou Date.now tiram a rota dela. Num dashboard interativo em cima de uma API JSON, essa fronteira atrapalha.

https://blog.kalleopinheiro.com.br/posts/rsc-mental-model
