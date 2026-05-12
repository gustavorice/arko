# NFeFlow SaaS - MVP Documentação

Este projeto é um SaaS B2B para gestão e auditoria de Notas Fiscais Eletrônicas (NF-e modelo 55) focado em empresas brasileiras.

## 1. Configuração do Supabase (Banco de Dados)

O sistema utiliza o **Supabase (PostgreSQL Serverless)**. Para configurar:

1. Crie um projeto no [Supabase](https://supabase.com).
2. Acesse `Project Settings > Database`.
3. Pegue as Connection Strings e adicione no arquivo `nfe-saas-api/.env`:

```env
# Porta 6543 (PgBouncer) para a aplicação rodar
DATABASE_URL="postgresql://postgres.[PROJETO]:[SENHA]@aws-1-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true"

# Porta 5432 (Direct) para rodar as migrations do Prisma
DIRECT_URL="postgresql://postgres.[PROJETO]:[SENHA]@aws-1-us-east-1.pooler.supabase.com:5432/postgres"
```

## 2. Como Rodar as Migrations do Banco

Sempre que a modelagem no arquivo `schema.prisma` mudar, rode:
```bash
npx prisma migrate dev --name <nome_da_alteracao>
```
Isso aplicará as tabelas no Supabase.

## 3. Chave de Criptografia (KMS / Encryption Key)

Para o Certificado A1, a senha e o arquivo PFX **NÃO podem ser salvos em texto puro**.
Você deve configurar uma variável de ambiente chamada `ENCRYPTION_KEY` com 32 caracteres seguros no seu servidor.

```env
ENCRYPTION_KEY="sua_chave_secreta_aleatoria_aqui"
```

## 4. Testando com Upload de XML Manual (Fluxo MVP)

A primeira etapa do MVP permite que você gerencie NF-e sem ter um Certificado A1 integrado.
Acesse o endpoint `POST /documents/upload-xml` via API enviando o `tenantId` e o arquivo `.xml` extraído de uma NF-e aprovada pela SEFAZ. O sistema fará o parser, validará as assinaturas, CNPJ e gravará no banco.

## 5. Como Conectar Certificado A1

Na segunda etapa, o frontend fará upload do `.pfx`.
A API receberá o binário, verificará se é válido, extrairá o CNPJ e salvará criptografado no banco (`encryptedPfx` e `encryptedPassword`). 
Somente então o sistema estará apto a ler notas diretamente da SEFAZ pelo NSU via `DFeService`.

## 6. Homologação vs Produção

Cada empresa (`Company`) cadastrada possui uma flag `defaultEnvironment`.
- **Homologação:** Para notas criadas para teste e simulação de devoluções. Não têm valor fiscal. A Sefaz retorna um status específico para homologação.
- **Produção:** Só deve ser alterado após testes, credenciamento do CNPJ na Sefaz do estado, e a confirmação via API. Notas geradas aqui têm peso legal. NUNCA misture bases de teste com produção.
