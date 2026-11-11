# INFRAESTRUTURA, AMBIENTES E PROCEDIMENTO DE ROLLBACK
## CALISTEFLOW 2.0 (v4.3.0)

---

### 1. ORGANIZAÇÃO DE AMBIENTES

O ciclo de vida de publicação do CalisteFlow segue um modelo estrito de três estágios:

```
[Desenvolvimento Local]  --->  [Vercel Preview / Staging]  --->  [Produção (Main)]
 (npm run dev / npm test)        (Deploy automático em PR)       (Deploy via npm run ship)
```

1. **Desenvolvimento Local (`dev`)**:
   - Servidor Vite HMR (`npm run dev`).
   - Validações estritas de TypeScript (`tsc -b`), linting (`oxlint`) e suítes de testes (`npm test`).
   - Orçamento de performance local auditado antes de qualquer push (`npm run budget`).

2. **Preview / Staging (Vercel Preview Deployments)**:
   - Toda branch ou Pull Request gera automaticamente um preview imutável com URL única (ex.: `calisteflow-git-feature-xxx.vercel.app`).
   - Validação de rotas estáticas pré-renderizadas (`/exercicios/:id/`), cabeçalhos de segurança HTTP e funcionamento PWA sem impactar usuários ativos.

3. **Produção (`production`)**:
   - Branch `main` sincronizada com `https://calistenflow.vercel.app` e GitHub Pages.
   - Headers de segurança imutáveis e Service Worker versionado (`calisteflow-v4.3.0-*`).

---

### 2. VARIÁVEIS DE AMBIENTE & CONFIGURAÇÕES

Por ser uma aplicação **100% Local-First**, o CalisteFlow não injeta credenciais ou segredos sensíveis no bundle cliente:

| Variável | Escopo | Finalidade |
| :--- | :--- | :--- |
| `__APP_VERSION__` | Compilação (Vite) | Injeta o número de versão visível (`4.3.0`) |
| `__BUILD_TIMESTAMP__` | Compilação (Vite) | Carimbo ISO de geração da build para auditoria |
| `BASE_DOMAIN` | Script SSG | Domínio canônico para sitemap e meta tags (`https://calistenflow.vercel.app`) |

---

### 3. PROCEDIMENTO DE ROLLBACK SEGURO

Em caso de inconformidade detectada em produção:

#### 3.1. Rollback Imediato de Infraestrutura (Vercel / Hosting)
1. Acesse o painel da Vercel: **Deployments**.
2. Identifique o último deployment estável aprovado (ex.: commit `e34b361` da Fase 4 ou anterior).
3. Clique em **Instant Rollback** / **Promote to Production**.
4. O tráfego global é redirecionado em < 1 segundo para a build anterior sem necessidade de rebuild.

#### 3.2. Rollback no Git & Repositório
```bash
# Identificar o hash estável anterior
git log --oneline -n 5

# Reverter commit problemático de forma segura
git revert HEAD --no-edit

# Validar compilação e suíte de testes
npm test
npm run budget

# Enviar reversão para produção
npm run ship "revert: rollback para versão estável anterior"
```

#### 3.3. Invalidação de Cache do Service Worker (Client-Side)
Quando um rollback ocorre, o Service Worker detecta a alteração no `CACHE_NAME` ou no hash do `sw.js`:
- O app exibe o `UpdatePromptBanner`: *"Nova versão do CalisteFlow disponível"*.
- Ao clicar em *"Atualizar Agora"*, o cliente envia a mensagem `SKIP_WAITING`, descarrega os assets obsoletos e ativa imediatamente a versão corrigida sem corromper os dados locais do LocalStorage/IndexedDB.

---

### 4. MATRIZ DE COMPATIBILIDADE E TESTES
- Navegadores Suportados: Chrome/Edge 100+, Safari/iOS 15+, Firefox 100+.
- Dispositivos Móveis: Android PWA (TWA/WebAPK), iOS Safari ("Adicionar à Tela de Início").
- Desempenho: First Contentful Paint < 1.2s em rede 3G e dispositivos de entrada.

