# NFe Arko

SaaS para operacoes fiscais com foco em NF-e: consulta DF-e, organizacao de documentos, upload de XML, certificado A1 e geracao de XML de devolucao.

Aplicacao online: [https://arko-tan.vercel.app](https://arko-tan.vercel.app)

API online: [https://arko-api.vercel.app](https://arko-api.vercel.app)

## Stack

- Frontend: Next.js, React, Tailwind CSS
- Backend: NestJS, Prisma, PostgreSQL/Supabase
- Fiscal: certificado A1, `NFeDistribuicaoDFe`, armazenamento de XML e controle de NSU
- Deploy: Vercel para frontend e API Nest serverless

## Funcionalidades

- Login e cadastro com JWT.
- Painel fiscal com filtros por mes, ano, tipo, status e busca.
- Upload de XML `nfeProc`.
- Consulta real de DF-e em ambiente `PRODUCAO` com certificado A1.
- Cadastro e validacao de certificado `.pfx/.p12`.
- Armazenamento criptografado do certificado e senha.
- Geracao de XML de NF-e de devolucao com `finNFe=4` e `NFref`.
- API publica conectada ao Supabase para login, cadastro, documentos, certificado e DF-e.

## Observacoes fiscais

Consulta de documentos reais do CNPJ exige:

- Certificado digital A1 valido.
- Empresa configurada em ambiente `PRODUCAO`.
- UF/CNPJ corretos.

Homologacao nao retorna notas reais emitidas contra o CNPJ.

A geracao de devolucao hoje cria o XML fiscal e salva o documento como `XML_GENERATED`. A etapa de autorizacao completa ainda exige assinatura XMLDSig e transmissao para a SEFAZ.

## Rodar localmente

API:

```bash
cd nfe-saas-api
npm ci
npx prisma generate
npm run start:dev
```

Web:

```bash
cd nfe-saas-web
npm ci
npm run dev
```

Variavel do frontend:

```env
NEXT_PUBLIC_API_URL="http://localhost:3001"
```

Variaveis principais da API:

```env
DATABASE_URL="postgresql://..."
DIRECT_URL="postgresql://..."
ENCRYPTION_KEY="troque-por-uma-chave-forte"
JWT_SECRET="troque-por-outra-chave-forte"
JWT_EXPIRES_IN="8h"
CORS_ORIGIN="http://localhost:3000"
```

## Deploy

O frontend esta publicado na Vercel:

[https://arko-tan.vercel.app](https://arko-tan.vercel.app)

API publicada na Vercel:

[https://arko-api.vercel.app](https://arko-api.vercel.app)

No projeto do frontend, configure:

```env
NEXT_PUBLIC_API_URL="https://arko-api.vercel.app"
```

Em um banco novo, rode as migrations antes de liberar o app:

```bash
cd nfe-saas-api
npx prisma migrate deploy
```
