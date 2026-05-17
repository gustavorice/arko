# NFe Arko - MVP

SaaS B2B para gestao de NF-e modelo 55. O MVP atual cobre cadastro de empresa, upload manual de XML, leitura basica da nota, rascunho de devolucao e custodia inicial de certificado A1.

## O que funciona agora

- Cadastro/listagem de empresas via API.
- Upload manual de XML `nfeProc`.
- Consulta real de DF-e via `NFeDistribuicaoDFe` usando certificado A1. Para documentos reais do CNPJ, a empresa deve estar em ambiente `PRODUCAO`.
- Validacao basica de chave de acesso e pertencimento ao CNPJ da empresa.
- Listagem de documentos por empresa.
- Criacao de rascunho de NF-e de devolucao.
- Upload de certificado A1 `.pfx/.p12` com senha.
- Validacao basica do PFX, validade e senha.
- Armazenamento criptografado do PFX e da senha.
- Controle de NSU por empresa em `DFeSyncState`.
- Salvamento de resumo `resNFe` e XML completo quando retornado pela SEFAZ.

## O que ainda nao e emissao fiscal real

- Manifestacao do destinatario.
- Assinatura XMLDSig.
- Transmissao para SEFAZ.
- DANFE/PDF.
- Autenticacao e isolamento multi-tenant com usuario logado.

Notas de devolucao criadas no MVP ficam com status `DRAFT`. Elas ainda nao sao assinadas nem autorizadas pela SEFAZ.

## Ambiente

Crie `nfe-saas-api/.env`:

```env
DATABASE_URL="postgresql://root:rootpassword@localhost:5432/nfe_saas_db"
DIRECT_URL="postgresql://root:rootpassword@localhost:5432/nfe_saas_db"
ENCRYPTION_KEY="troque-por-uma-chave-forte-com-32-ou-mais-caracteres"
JWT_SECRET="troque-por-outra-chave-forte-com-32-ou-mais-caracteres"
JWT_EXPIRES_IN="8h"
CORS_ORIGIN="http://localhost:3000"
```

Com Supabase, use a connection string pooler em `DATABASE_URL` e a direct connection em `DIRECT_URL`.

Crie `nfe-saas-web/.env.local`:

```env
NEXT_PUBLIC_API_URL="http://localhost:3001"
```

## Rodar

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

## Endpoints principais

- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `GET /tenants`
- `POST /documents/upload-xml`
- `GET /documents?companyId=<id>`
- `POST /documents/:id/return-invoice`
- `POST /companies/:companyId/certificate`
- `GET /companies/:companyId/certificate`
- `DELETE /companies/:companyId/certificate`
- `POST /companies/:companyId/dfe/sync`

Todos os endpoints fiscais exigem `Authorization: Bearer <token>`.

## Deploy

Arquivos prontos:

- `nfe-saas-api/Dockerfile`
- `nfe-saas-web/Dockerfile`
- `docker-compose.prod.example.yml`
- `render.yaml`
- `.env.production.example`

Antes de subir, configure:

- `DATABASE_URL` e `DIRECT_URL` do Postgres/Supabase.
- `ENCRYPTION_KEY` forte e persistente. Se trocar, certificados salvos deixam de abrir.
- `JWT_SECRET` forte e diferente da chave de criptografia.
- `CORS_ORIGIN` com o dominio do frontend.
- `NEXT_PUBLIC_API_URL` com o dominio da API.

Em deploy novo, rode as migrations antes de liberar o app:

```bash
cd nfe-saas-api
npx prisma migrate deploy
```

## Proximos passos fiscais

1. Implementar autenticacao e RBAC.
2. Mover a consulta DF-e para worker com fila e backoff para evitar consumo indevido.
3. Implementar manifestacao do destinatario.
4. Implementar assinatura e transmissao de NF-e de devolucao em homologacao.
5. Gerar DANFE a partir do XML autorizado.
6. Mover XML completo para storage seguro ou criptografia dedicada em repouso.
