# Rotas TanStack Router
- __root.tsx: layout global
- index.tsx: redireciona para /app ou /auth conforme sessão
- auth.tsx: login/cadastro (email/senha + Google)
- _authenticated/route.tsx: gate de autenticação (ssr:false)
- _authenticated/app.tsx: lista de atividades do colaborador
- _authenticated/atividade.$id.tsx: detalhe/execução da atividade
- _authenticated/nova-atividade.tsx: criação rápida (admins)
- _authenticated/gestao.tsx: visão geral (admins)
- _authenticated/perfil.tsx: perfil + logout
