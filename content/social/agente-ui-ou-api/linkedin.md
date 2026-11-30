Devon Govett perguntou por que um agente usaria uma UI feita para gente em vez de ir à API ou ao MCP. Os dois caminhos dão trabalho. A dúvida é justa.

Eu exporia WebMCP no front, além de MCP no backend. Sim, com certeza. A UI continua onde a validação é real e a entrega fecha de ponta a ponta: o que a pessoa vê no carrinho, no resumo e na confirmação, não o JSON cru.

Isso não muda, por si, como eu desenho o componente. Pede um cuidado a mais de segurança: a ferramenta só dispara o que a sessão já podia fazer, e compra pede confirmação na tela.

https://blog.kalleopinheiro.com.br/posts/agente-ui-ou-api
