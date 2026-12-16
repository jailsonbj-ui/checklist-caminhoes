# Publicar o app de checklist — roteiro simples (sem instalar nada)

Jailson, dá para colocar o app no ar só com o navegador, sem terminal e sem
instalar programa nenhum. São 3 etapas, nesta ordem. Você pode parar entre
uma e outra e continuar depois — nada se perde.

Suas senhas você digita só nos sites do Supabase e do GitHub, nunca aqui.

## Etapa 1 — Supabase (o banco de dados e os logins)

1. Entre em supabase.com, crie a conta (pode entrar com o GitHub) e clique
   em **New project**. Nome: `checklist-caminhoes`. Guarde a senha do banco
   que ele pedir.
2. No menu da esquerda, abra **SQL Editor**, clique em **New query**, cole
   todo o conteúdo do arquivo `supabase/schema.sql` (está dentro do ZIP) e
   clique em **Run**. Isso cria as tabelas e os 31 itens do checklist.
3. Vá em **Authentication → Sign In / Providers → Email** e desligue
   **Confirm email**.
4. Vá em **Authentication → Users → Add user**: e-mail
   `admin@checklist.local`, uma senha forte sua, e marque
   **Auto Confirm User**.
5. Volte ao **SQL Editor**, cole o comando abaixo e clique em **Run**
   (troque "Jailson" se quiser outro nome de exibição):

   ```sql
   insert into public.profiles (id, role, name, username)
   select id, 'admin', 'Jailson', 'admin'
   from auth.users where email = 'admin@checklist.local';
   ```

6. No menu da esquerda, abra **Edge Functions → Deploy a new function →
   Via Editor**. Nome da função: exatamente `create-driver-user`. Apague o
   código de exemplo, cole todo o conteúdo do arquivo
   `supabase/functions/create-driver-user/index.ts` e clique em
   **Deploy function**. É essa função que deixa você criar o login de cada
   motorista pelo painel do ADM.
7. Por último, abra **Settings → API** (ou **API Keys**) e copie dois
   valores, que você vai usar na Etapa 2:
   - **Project URL** (começa com `https://` e termina com `.supabase.co`)
   - **anon / publishable key** (a chave pública — nunca a `service_role`
     nem a secret)

## Etapa 2 — GitHub (onde o app fica publicado)

1. No github.com, logado como **jailsonbj-ui**, clique em **New repository**.
   Nome: `checklist-caminhoes`. Deixe **Public** e **não** marque nenhuma
   caixinha de README/gitignore. Clique em **Create repository**.
2. Na página do repositório novo, clique em **uploading an existing file**
   (ou **Add file → Upload files**). Descompacte o ZIP no computador e
   arraste **o conteúdo da pasta** (index.html, app.js, styles.css,
   config.js, README.md e a pasta supabase) para a área de upload.
   Clique em **Commit changes**.
3. Abra o arquivo **config.js** no GitHub, clique no lápis (editar) e
   troque os dois valores de exemplo pelos que você copiou do Supabase
   (Project URL e anon key). Clique em **Commit changes**.
4. Vá em **Settings → Pages**: em **Source**, escolha
   **Deploy from a branch**, branch `main`, pasta `/ (root)`, e **Save**.
   Em 1–2 minutos o app fica no ar em:
   `https://jailsonbj-ui.github.io/checklist-caminhoes/`

## Etapa 3 — Testar e usar

1. Abra o endereço acima, entre com usuário `admin` e a senha que você
   criou no Supabase.
2. Cadastre um motorista de teste (login e senha), uma placa e faça o
   embarque.
3. Saia, entre com o login do motorista **de outro celular** e confira:
   ele tem que cair direto na aba do checklist do caminhão dele.
4. Funcionando, cadastre os motoristas e placas de verdade e mande o link
   para a equipe. Dica: pedir para cada motorista adicionar o site à tela
   inicial do celular.

## Domínio personalizado (depois, quando quiser)

Se a Brambila já tem domínio, criamos `checklist.` + o domínio da empresa
apontando para o GitHub Pages (Settings → Pages → Custom domain + um
registro CNAME no DNS). Se não tem, um `.com.br` no Registro.br sai por
cerca de R$ 40/ano. Isso não trava nada do uso — pode fazer depois que o
app já estiver rodando no endereço do GitHub.

## Se travar em algum passo

Me manda um print da tela onde travou (sem mostrar senha nenhuma) que eu
te digo exatamente onde clicar. O passo que mais costuma gerar dúvida é o
6 da Etapa 1 (Edge Function) — se der erro ali, o print do erro resolve.
