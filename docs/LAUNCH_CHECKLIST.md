# Verificações para uso pessoal

Execute estas verificações depois de mudanças relevantes; não são requisitos para publicação em loja.

## Compilação e comportamento

- [ ] `npm run build`
- [ ] `npm run test:privacy`
- [ ] `npm run test:search`
- [ ] `npm run test:phase5`
- [ ] `npm run test:viewports`
- [ ] Confirmar que o backup exporta e restaura treinos antes de apagar ou trocar dados.
- [ ] Confirmar que o treino em andamento pode ser retomado depois de recarregar a página.
- [ ] Abrir o aplicativo online e confirmar que a navegação principal funciona offline.

## Segurança e acessibilidade

- O aviso de saúde e as orientações para interromper o treino em caso de dor devem permanecer acessíveis.
- Preferências de texto grande, redução de movimento e contraste devem continuar disponíveis.
- Revisão por profissional qualificado e anúncios falados por leitor de tela não foram confirmados; não declarar esses pontos como aprovados.

## Dados locais

- Histórico, rotinas e preferências são mantidos no dispositivo.
- Exporte um backup antes de limpar os dados do navegador ou migrar para outro aparelho.
- A exclusão local deve apagar apenas dados do CalisteFlow e preservar dados de outros aplicativos.
