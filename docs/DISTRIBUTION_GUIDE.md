# Uso pessoal do CalisteFlow

O CalisteFlow é mantido para uso individual. Não há fluxo de publicação em lojas, conta de usuário, assinatura ou sincronização em nuvem no aplicativo.

## Executar e gerar a versão web

```bash
npm install
npm run dev
```

Para criar os arquivos estáticos:

```bash
npm run build
```

A saída fica em `dist/`. A instalação no celular é opcional e usa os recursos PWA do navegador; não exige empacotar o projeto como app de loja.

## Dados e custos

- Treinos, histórico e preferências ficam no dispositivo. Use o backup do aplicativo antes de trocar de navegador ou aparelho.
- O suporte offline depende de abrir o aplicativo online pelo menos uma vez para armazenar os arquivos necessários.
- Este repositório não implementa cobrança nem exige serviços pagos. Hospedagem, domínio e ferramentas externas são escolhas separadas e podem ter custos próprios.
- Não adicione login, pagamentos, analytics, sincronização ou dependências externas sem uma necessidade pessoal concreta.
