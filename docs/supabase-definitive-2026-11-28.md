# Supabase definitivo — 28/11/2026

O usuário autorizou a troca definitiva do backend e permite descartar registros de teste. O projeto selecionado é iuwgpfhvauyhxfzlxlbu. A cópia existente foi mantida: não houve nova exclusão dos dados de negócio nesta rodada.

## Integração

- src/integrations/supabase/project.ts centraliza somente URL e chave publicável. Navegador e middleware autenticado usam o mesmo destino, mesmo se a hospedagem ainda injetar variáveis do backend antigo.
- Sessões ficam no armazenamento local do navegador, sem encaminhamento ao broker de autenticação do Lovable. É necessário entrar novamente.
- Login Google usa exclusivamente Supabase. A disponibilidade do provedor é consultada antes do redirecionamento. Quando desativado, a página oferece uma mensagem para entrar por e-mail em vez de redirecionar a um erro do provedor.
- O cliente administrativo exige SUPABASE_URL do projeto definitivo antes de aceitar uma chave privilegiada de runtime. Nenhum consumidor desse cliente foi encontrado no aplicativo atual; os fluxos de negócio usam RPCs autenticadas.
- .env, supabase/config.toml e o seletor do ranking foram ajustados ao projeto definitivo. Nenhuma chave administrativa é incluída no Git.

## Validação

- Login real via API Auth com conta descartável criada somente para verificação: aprovado após preencher instance_id padrão da plataforma. Perfil próprio acessível, grupos alheios invisíveis e logout aprovado. A conta foi removida em seguida.
- Testes de cliente contra variáveis legadas da hospedagem, login Google e fronteira do ranking executados. Build de produção executado; registrar resultado final da publicação separadamente.
- Os testes não comprovam envio de e-mails nem login Google.

## Pendências que exigem acesso à configuração de contas

- /auth/v1/settings confirma external.google=false. Para ativar, o projeto precisa de um cliente OAuth do Google Cloud e seu segredo, com callback https://iuwgpfhvauyhxfzlxlbu.supabase.co/auth/v1/callback. Não existe credencial Google OAuth ou token administrativo Supabase configurado no ambiente atual.
- O conector Supabase disponível consulta banco e publica funções, mas não oferece edição de configurações Auth. O conector Google Cloud e um navegador autenticado não estão disponíveis nesta sessão. A autorização do usuário não substitui as credenciais técnicas necessárias; não declarar Google ativo.
- Conferir Site URL, URLs de redirecionamento, SMTP e confirmação/recuperação por e-mail para o domínio publicado. Esses ajustes também pertencem à configuração Auth, não às tabelas SQL.
- Os três avatares privados de teste ainda não foram copiados, por falta de credenciais de Storage da origem. O usuário autorizou priorizar a integração mesmo com perda de testes; não tornar buckets públicos como atalho.
- Agendamento financeiro deve ser conferido junto da publicação. Não declarar ativação sem retorno do backend.

## Publicação

As alterações do corte são preparadas sobre o main remoto atual, preservando alterações locais preexistentes. Confirmar SHA no Lovable e conteúdo servido no domínio antes de declarar a nova versão publicada. O Lovable informou estado out_of_credits; não comprar créditos automaticamente.

### Resultado confirmado nesta rodada

- Commit da integração no main: 9ec33d398dae8af0444d120a69131aef73cf98d4. Preservados os commits concorrentes da coroa, ícones e versão móvel, sem reescrever histórico.
- Lovable compilou a versão b1502199e6e5f441ba3cd0e9994b94edab17f8da, que inclui a integração. Preview /auth validado sem erros pelo agente do Lovable. Não foi necessária compra de créditos.
- Após recompilar o preview, solicitada publicação 5f788e2e-0a78-4943-bb65-9f8d8c31b05c.
- Conferência direta de https://game-organizer-central.lovable.app/auth e de 20 módulos JavaScript: HTTP 200, cliente definitivo iuwgpfhvauyhxfzlxlbu encontrado e referência antiga owneaksnqdgpilnhjzwp ausente. Verificador scripts/verify-deployed-backend.mjs retornou código 0.
- Cinco testes em três arquivos passaram; build de produção completo passou. O cliente compilado local também seleciona o destino e não contém a referência antiga.
- A conta descartável usada no login real foi removida; restaram as seis contas anteriores.
- Agendamento finance-generate-monthly-charges ativado e conferido no Supabase: 10 3 * * * (03:10 UTC, 00:10 America/Sao_Paulo). Não foi executado manualmente nem alterado o banco antigo.
- Site público agora usa Supabase como backend definitivo. Google, e-mails de recuperação/confirmacão e avatares continuam com as limitações descritas acima; não confundir conexão publicada com validação desses serviços.
