# Checklist de Caminhões — Brambila

App web de checklist de caminhões com login, banco de dados compartilhado e
análise automática de divergências.

- **ADM**: cadastra motoristas (com login e senha), placas, faz embarques
  (motorista ↔ placa) e cria/edita itens do checklist, **definindo a ordem**
  (setas ↑ ↓ ou arrastar) e **como o motorista responde cada item**:
  confirmação (OK / avaria / faltando / N-A), **quantidade** (com quantidade
  ideal opcional), **data** de validade (com alerta de vencimento, padrão
  30 dias), **aptidão** (apto / inapto) ou **só foto** (sem pergunta).
  Cada item também tem modo de foto: sem foto, opcional, obrigatória sempre
  ou obrigatória em problema.
- **Motorista**: entra pelo celular com usuário e senha e cai **direto na aba
  do checklist** do caminhão embarcado para ele. Checklists de **entrada**,
  **rotina** e **saída**, seguindo a ordem definida pelo ADM, em **modo
  guiado** (um item por tela, com câmera grande nos itens de foto) ou em
  lista completa ("ver todos"), com indicador de progresso (item X de Y),
  km, combustível e observações. Foto obrigatória, quantidade e data são
  validados item a item e antes do envio.
- **Análise**: cada checklist enviado é salvo e comparado com o anterior da
  mesma placa (na saída, com a entrada do mesmo embarque). Divergências são
  classificadas em **crítico / atenção / ok**, com resumo e recomendações
  para o ADM, que acompanha tudo no painel e no histórico com filtros.

Stack: HTML/CSS/JS puro (sem build) + [Supabase](https://supabase.com)
(Auth, Postgres com RLS, Storage e Edge Function). Publicável no GitHub
Pages ou na Vercel, com domínio personalizado.

## Como o login funciona

O motorista digita só **usuário e senha** (ex.: `joao.silva`). Por dentro, o
Supabase Auth usa o e-mail interno `joao.silva@checklist.local`, criado
automaticamente quando o ADM cadastra o motorista. Ninguém precisa de
e-mail de verdade.

Criar usuário exige a `service_role` key do Supabase, que **nunca** pode ir
para o frontend. Por isso a criação passa pela Edge Function
`create-driver-user`, que roda no servidor, confere se quem chamou é ADM e
só então cria o usuário.

## Atualizar da v1 para a v2 (quem já publicou)

A v2 adiciona ordem dos itens e tipos de resposta **sem perder nenhum
dado**. São dois passos, nesta ordem:

1. **Banco primeiro:** no Supabase, abra **SQL Editor → New query**, cole
   todo o conteúdo de [`supabase/migration-v2.sql`](supabase/migration-v2.sql)
   e clique em **Run**. A migração é idempotente (pode rodar de novo sem
   erro), cria as colunas novas e inclui os GRANTs que faltaram na v1.
   No resultado aparece a contagem de itens por tipo de resposta.
2. **Arquivos depois:** no GitHub, abra o repositório
   `checklist-caminhoes`, clique em **Add file → Upload files** e arraste
   os arquivos novos por cima dos antigos (`app.js`, `styles.css`,
   `index.html`, `README.md`, `ROTEIRO-SIMPLES.md` e a pasta `supabase`),
   confirmando em **Commit changes**. Em 1–2 minutos o GitHub Pages
   republica o site já na v2.

> ⚠️ **Não arraste o `config.js` do ZIP por cima do seu.** O do ZIP vem
> com valores de exemplo e apagaria a URL e a chave do seu Supabase,
> voltando o app para o modo demo. Por isso o ZIP da v2 nem traz
> `config.js` — o seu, já configurado no GitHub, fica intacto.

Depois de atualizar, entre como ADM, abra **Itens** e ajuste cada item:
tipo de resposta, quantidade ideal, dias de alerta de vencimento, modo de
foto e a ordem com as setas ↑ ↓. Os itens existentes continuam como
"confirmação" até você mudar — nada quebra para os motoristas.

## Atualizar da v2 para a v3 (correção das fotos no relatório)

A v3 corrige o bug em que as fotos enviadas pelo motorista não apareciam
no relatório ("Sem foto"): faltava a policy de UPDATE de
`checklist_answers` para o motorista, e o app gravava o caminho da foto
com um UPDATE que a RLS bloqueava em silêncio. São dois passos, nesta
ordem:

1. **Banco primeiro:** no Supabase, **SQL Editor → New query**, cole todo
   o conteúdo de [`supabase/migration-v3.sql`](supabase/migration-v3.sql)
   e clique em **Run**. Ela cria a policy que faltava e **recupera as
   fotos já enviadas** que ficaram órfãs no Storage, religando cada uma
   ao seu item — o relatório antigo passa a mostrar as fotos. No
   resultado aparece quantas respostas têm foto.
2. **Arquivos depois:** no GitHub, **Add file → Upload files**, arraste o
   conteúdo do ZIP por cima e confirme em **Commit changes** (o ZIP da v3
   também não traz `config.js`, sua conexão fica intacta). Depois abra o
   app e aperte **Ctrl+F5**.

Na v3 o app também grava o caminho da foto já na criação da resposta
(sem depender de UPDATE), confere o que o banco gravou e, se alguma foto
falhar, avisa o motorista na tela quais itens falharam — o checklist é
salvo mesmo assim. No relatório, as fotos aparecem numa grade
"Fotos do relatório" com o nome do item embaixo de cada uma; tocar numa
foto abre ela ampliada.

## Atualizar para a v4 (layout Brambila + fotos no relatório)

A v4 traz o visual com a identidade da Brambila (logo oficial no
cabeçalho e na tela de login, verde + amarelo da marca, botões maiores
para uso no pátio, ícone para a tela inicial do celular) **junto** com a
correção das fotos no relatório da v3 — é uma subida só:

1. **Banco primeiro (se ainda não rodou):** no Supabase, **SQL Editor →
   New query**, cole todo o conteúdo de
   [`supabase/migration-v3.sql`](supabase/migration-v3.sql) e clique em
   **Run**. Se você já rodou na atualização anterior, pode pular — rodar
   de novo também não dá erro.
2. **Arquivos depois:** no GitHub, **Add file → Upload files**, arraste o
   conteúdo do ZIP por cima (incluindo a pasta `assets` com a logo e os
   ícones, e o `manifest.webmanifest`) e confirme em **Commit changes**.
   O ZIP não traz `config.js`, sua conexão com o Supabase fica intacta.
3. Abra o app e aperte **Ctrl+F5**. No celular, vale remover o atalho
   antigo da tela inicial e adicionar de novo, para pegar o ícone novo
   com o símbolo da Brambila.

## Atualizar para a v6 (alertas ao ADM, relatórios organizados e PDF)

A v6 adiciona três coisas pedidas a partir do uso real:

- **Aviso ao ADM quando há divergência:** aba **Alertas** com contador de
  não lidos, lista dos checklists com diferença em relação ao anterior
  (item que piorou, quantidade que caiu, km menor, validade
  vencendo/vencida, inapto…), destaque para os novos e botão
  **Marcar todos como lidos** (abrir o relatório também marca como lido).
  Com o app aberto, o ADM pode tocar em **Ativar avisos neste aparelho**
  para receber notificação do navegador quando chegar checklist novo com
  divergência (o app verifica a cada 60 segundos). O motorista **não**
  recebe esses avisos. **Limite:** com o app fechado não há aviso — isso
  exigiria notificação push com servidor, que fica para uma próxima etapa.
- **Relatórios organizados:** a aba **Relatórios** agrupa em subpastas por
  **placa**, **motorista** ou **mês**, com contadores (inclusive de
  alertas novos por pasta), **barra de pesquisa** por motorista ou placa
  (sem precisar de acento) e filtros por tipo, alerta (incluindo
  "com divergência") e período.
- **Exportar PDF:** botão **Exportar PDF** em cada relatório, com logo da
  Brambila, dados do checklist, análise de divergências, tabela de itens
  na ordem e grade de fotos com o nome do item. Na tela de Relatórios dá
  para exportar também a **lista filtrada** em PDF. O PDF é gerado pela
  janela de impressão do navegador — escolha "Salvar como PDF".

Para atualizar, dois passos nesta ordem:

1. **Banco primeiro:** no Supabase, **SQL Editor → New query**, cole todo
   o conteúdo de [`supabase/migration-v4.sql`](supabase/migration-v4.sql)
   e clique em **Run**. Ela só adiciona a coluna de leitura dos alertas;
   os checklists que já existem nascem marcados como lidos, para o
   contador começar do zero. Pode rodar de novo sem erro.
2. **Arquivos depois:** no GitHub, **Add file → Upload files**, arraste o
   conteúdo do ZIP por cima (incluindo a pasta `assets`) e confirme em
   **Commit changes**. O ZIP não traz `config.js`, sua conexão com o
   Supabase fica intacta. Depois abra o app e aperte **Ctrl+F5**.

## Atualizar para a v7 (modo guiado item a item)

A v7 adiciona o **checklist guiado** para o motorista, sem mexer no ADM,
nos relatórios nem no banco — **não tem migration: é só arrastar os
arquivos** por cima no GitHub (Add file → Upload files → conteúdo da
pasta do ZIP, incluindo `assets/` → Commit changes) e dar Ctrl+F5.
O ZIP não traz `config.js`, a conexão fica intacta.

Como funciona para o motorista:

- **Tela inicial**: placa, tipo (entrada/rotina/saída), km, combustível e
  a escolha **Guiado** (padrão, um item por tela) ou **Ver todos** (lista
  completa, como antes). A preferência fica salva no aparelho e dá para
  alternar no meio do preenchimento sem perder respostas.
- **Um item por tela**: "Item X de Y", barra de progresso, nome do item
  bem grande e controles grandes conforme o tipo (OK/avaria/faltando/N-A,
  quantidade com ideal e botões −/+, validade, apto/inapto). **Voltar** e
  **Avançar** fixos embaixo; avançar valida o item e avisa o que falta.
- **Foto**: botão grande de câmera que abre direto a câmera do celular,
  com prévia e opção de refazer/trocar. Item **só-foto** avança sozinho
  depois de bater a foto (dá para voltar). Foto obrigatória em problema
  só é exigida quando a resposta indica problema.
- **Revisão final**: lista resumida com ✅/⚠️/❌ por item; tocar num item
  volta a ele para corrigir. Botão **Enviar checklist** usa o mesmo envio,
  análise e fotos de antes.
- **Rascunho automático**: o progresso é salvo no aparelho (respostas e
  posição no `localStorage`, fotos no IndexedDB). Se fechar o app no
  meio, ao reabrir ele oferece **continuar de onde parou** ou começar do
  zero. Ao enviar, o rascunho é apagado.

## Passo a passo de publicação (instalação nova)

> **Sem terminal:** dá para publicar tudo só pelo navegador — Edge Function
> pelo editor do painel do Supabase e arquivos arrastados para o GitHub.
> O roteiro clique a clique está em [`ROTEIRO-SIMPLES.md`](ROTEIRO-SIMPLES.md).
> Os comandos abaixo são a alternativa para quem já usa terminal.

### 1. Criar o projeto no Supabase

1. Crie uma conta em [supabase.com](https://supabase.com) e um projeto novo
   (plano gratuito atende o começo). Guarde a senha do banco.
2. No painel do projeto, abra **SQL Editor**, cole todo o conteúdo de
   [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   Isso cria as tabelas, as políticas de segurança (RLS), o bucket de fotos
   e os 31 itens padrão do checklist.
3. Em **Authentication → Providers → Email**, desative
   **"Confirm email"** (os e-mails são internos, ninguém confirma nada).
4. Crie o usuário ADM: **Authentication → Users → Add user**, com e-mail
   `admin@checklist.local` (ou `seuusuario@checklist.local`) e uma senha
   forte, marcando **Auto Confirm User**.
5. Volte ao **SQL Editor** e rode o comando abaixo trocando nome e usuário
   (o usuário é a parte antes do `@` do e-mail que você criou):

   ```sql
   insert into public.profiles (id, role, name, username)
   select id, 'admin', 'Seu Nome', 'admin'
   from auth.users where email = 'admin@checklist.local';
   ```

### 2. Publicar a Edge Function de criação de motoristas

**Pelo painel (sem instalar nada):** no Supabase, abra **Edge Functions →
Deploy a new function → Via Editor**, nomeie a função exatamente
`create-driver-user`, apague o código de exemplo, cole todo o conteúdo de
`supabase/functions/create-driver-user/index.ts` e clique em
**Deploy function**.

**Ou pela CLI:** instale a [CLI do Supabase](https://supabase.com/docs/guides/cli)
e rode, na raiz deste projeto:

```bash
supabase login
supabase link --project-ref SEU-PROJECT-REF
supabase functions deploy create-driver-user
```

O `project-ref` é o código que aparece na URL do painel do Supabase.
As chaves que a função usa já existem no ambiente dela — nada para
configurar e nenhuma chave secreta vai para o GitHub.

### 3. Configurar o frontend

Em **Settings → API** do Supabase, copie a **Project URL** e a **anon key**
e cole no arquivo [`config.js`](config.js):

```js
window.APP_CONFIG = {
  SUPABASE_URL: "https://SEU-PROJETO.supabase.co",
  SUPABASE_ANON_KEY: "eyJ...",
};
```

A anon key é pública por design (quem protege os dados são as políticas
RLS). **Nunca** coloque a `service_role` key aqui nem em qualquer arquivo
do repositório.

> Enquanto o `config.js` estiver com os valores de exemplo, o app roda em
> **modo demo**: dá para testar todas as telas, mas os dados ficam salvos
> só no aparelho. É o modo ideal para conhecer o app antes de publicar.

### 4. Subir para o GitHub

**Pelo navegador (sem instalar nada):** crie o repositório
`checklist-caminhoes` (público, sem README), clique em **Add file →
Upload files**, arraste o conteúdo desta pasta e clique em
**Commit changes**. Depois edite o `config.js` direto no GitHub (ícone de
lápis) com a Project URL e a anon key do passo 3.

**Ou por linha de comando:**

```bash
git init
git add .
git commit -m "App de checklist de caminhões"
git branch -M main
git remote add origin https://github.com/jailsonbj-ui/checklist-caminhoes.git
git push -u origin main
```

(Crie antes o repositório `checklist-caminhoes` na sua conta do GitHub,
sem README, para não dar conflito.)

### 5. Publicar o site (escolha um)

**GitHub Pages** (grátis, direto do repositório):
Settings → Pages → Source: **Deploy from a branch** → branch `main`,
pasta `/ (root)` → Save. O endereço fica
`https://jailsonbj-ui.github.io/checklist-caminhoes/`.

**Vercel** (grátis, deploy automático a cada push):
[vercel.com](https://vercel.com) → Add New Project → importe o repositório
→ Deploy (não precisa configurar build: é site estático).

### 6. Domínio personalizado

- **Se a empresa já tem domínio** (ex.: `brambila.com.br`): crie um
  subdomínio `checklist.brambila.com.br` apontando para a hospedagem.
  No GitHub Pages: Settings → Pages → Custom domain, e no DNS um registro
  CNAME `checklist` → `jailsonbj-ui.github.io`. Na Vercel: Project →
  Settings → Domains → Add, e siga o registro DNS que ela indicar.
- **Se não tem domínio**: registre um `.com.br` no
  [Registro.br](https://registro.br) (cerca de R$ 40/ano) e faça o mesmo
  apontamento.

Depois de publicar, em **Authentication → URL Configuration** do Supabase,
adicione o endereço final do site em **Site URL**.

### 7. Usar no dia a dia

1. ADM entra com o usuário criado no passo 1.5.
2. **Motoristas** → cria cada motorista com login e senha; passa para ele.
3. **Placas** → cadastra os veículos. **Embarques** → vincula motorista e placa.
4. **Itens** → ajusta a lista do checklist: criar, editar, excluir, marcar
   crítico, definir o tipo de resposta de cada item (confirmação,
   quantidade com ideal, data de validade, apto/inapto ou só foto), o modo
   de foto e a ordem que o motorista segue (setas ↑ ↓ ou arrastar).
5. Motorista abre o link no celular, entra e cai direto no checklist.
   Dica: pedir para ele adicionar o site à tela inicial do celular.

## Estrutura do projeto

```
index.html                  página única do app
styles.css                  visual Brambila (verde/amarelo, pensado para celular)
app.js                      toda a lógica (login, ADM, motorista, análise)
assets/                     logo oficial, símbolo, favicon e ícones (192/512)
manifest.webmanifest        nome/ícones/cores ao adicionar à tela inicial
config.js                   URL e anon key do Supabase (preencher)
config.example.js           modelo do config
supabase/schema.sql         tabelas, RLS, bucket de fotos e seed de itens (v2)
supabase/migration-v2.sql   atualização v1 -> v2 sem perder dados
supabase/migration-v3.sql   atualização v2 -> v3 (fotos no relatório)
supabase/migration-v4.sql   atualização v6 (alertas de divergência do ADM)
supabase/functions/
  create-driver-user/       Edge Function que cria login de motorista
```

## Segurança

- Senhas ficam no Supabase Auth (hash), nunca no banco do app nem no código.
- RLS ligado em todas as tabelas: motorista só enxerga o próprio cadastro,
  o próprio embarque e os checklists da placa dele; ADM enxerga tudo.
- A `service_role` key só existe dentro da Edge Function, no servidor.
- Fotos ficam em bucket privado, acessadas por link temporário assinado.

## Análise e IA generativa

A análise atual é **determinística** (regras claras e auditáveis), por tipo
de item: crítico faltando/com avaria ou **inapto** = alerta crítico;
**quantidade abaixo do ideal** (ou menor que a do checklist anterior),
**data vencida** ou **vencendo** dentro do prazo de alerta do item
(padrão 30 dias) e km menor que o anterior também são apontados, com
nível conforme o item ser crítico ou não; item regularizado é apontado
como melhoria. Item só de foto fica registrado para comparação visual no
histórico. O resultado fica gravado em `checklists.analysis` (jsonb) com
resumo, divergências e recomendações.

Para evoluir para IA generativa, o ponto de extensão é: criar uma Edge
Function `analyze-checklist` que recebe o checklist atual, o de referência
e as divergências já calculadas, chama o modelo de IA com a chave guardada
como secret da função (`supabase secrets set`) e grava o texto em
`analysis.ai_summary`. A análise determinística continua como base, e a IA
entra como camada de leitura/resumo para o ADM.

## Limitações conhecidas

- Sem internet no pátio, o envio falha (não há fila offline nesta versão).
- Checklist enviado não é editável pelo motorista (de propósito, vira prova).
- Recuperação de senha é feita pelo ADM em **Motoristas → Redefinir senha**
  (os e-mails são internos, não há "esqueci minha senha" por e-mail).
