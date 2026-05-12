# Plano Arquitetural: SaaS de Gestão de NF-e B2B

Este documento detalha o plano técnico, arquitetural e estratégico para a construção de um SaaS de gestão de notas fiscais de entrada, focado em PMEs brasileiras, com recursos de Manifestação do Destinatário, emissão de devoluções e gestão financeira.

---

## 1. Stack Tecnológica Recomendada

A escolha da stack foca em maturidade, escalabilidade, vasta oferta de desenvolvedores no Brasil e excelente capacidade de lidar com operações I/O-bound (ex: requisições XML/SOAP lentas da SEFAZ).

*   **Backend:** **Node.js com NestJS (TypeScript)**
    *   *Justificativa:* O ecossistema Node.js é excelente para I/O assíncrono. O NestJS traz uma estrutura opinativa e modular (inversão de controle, injeção de dependências) essencial para softwares B2B complexos. Há uma abundância de devs Node.js/TS no Brasil.
*   **Frontend:** **React com Next.js**
    *   *Justificativa:* Next.js é o padrão de mercado para aplicações web robustas. Permite renderização híbrida, rotas seguras e integração perfeita com bibliotecas de UI modernas (TailwindCSS, Radix UI) para um dashboard rápido e responsivo.
*   **Banco de Dados (Relacional):** **PostgreSQL**
    *   *Justificativa:* Mandatório para dados financeiros e fiscais devido à sua conformidade ACID e robustez. Suporta recursos nativos excelentes para multi-tenancy como *Row-Level Security* (RLS).
*   **Filas e Background Jobs:** **Redis + BullMQ (ou AWS SQS)**
    *   *Justificativa:* A consulta na SEFAZ e integração bancária exigem processos assíncronos (cron jobs, retries por indisponibilidade). BullMQ com Redis resolve isso perfeitamente no ecossistema Node.js.
*   **Armazenamento de Arquivos:** **AWS S3**
    *   *Justificativa:* Armazenamento barato, durável e seguro para os arquivos XML e PDFs (DANFE).

---

## 2. Arquitetura do Sistema

Para um lançamento rápido mas sustentável, recomendo um **Monolito Modular** (usando as fronteiras do NestJS). Microserviços no dia zero geram overhead desnecessário de DevOps.

### Módulos Principais:
1.  **Core / API Gateway:** Gerencia autenticação (JWT), autorização, rotas do Frontend e interface multi-tenant.
2.  **Worker Service (Filas):** Roda em processos separados do servidor web. Executa a *polling* da SEFAZ (cron jobs), envio de e-mails e consolidação de dados assíncrona.
3.  **SEFAZ Service:** Módulo isolado contendo toda a complexidade de SOAP, XML, assinatura com A1 e regras de negócio fiscais.
4.  **Financial Service:** Módulo de conciliação, integração com APIs bancárias (boletos) e projeção de fluxo de caixa.

**Fluxo de Dados (Consulta NF-e):**
Cron Job (Worker) -> Busca Tenants ativos -> Envia *jobs* para a fila -> Worker consome o job -> Busca certificado no Cofre -> Assina requisição XML -> SEFAZ Service bate no endpoint `NfeDistribuicaoDFe` -> Salva XML no S3 -> Consolida dados (Postgres).

---

## 3. Integração com a SEFAZ (Manifestação do Destinatário)

A SEFAZ utiliza serviços web baseados em **SOAP** e mensagens **XML**.

### Passo a Passo da Integração:
1.  **Distribuição de DF-e (Documentos Fiscais Eletrônicos):** O sistema deve fazer *polling* no Web Service `NfeDistribuicaoDFe` usando o **NSU (Número Sequencial Único)**. Este endpoint retorna um resumo (sem os itens) das notas emitidas contra o CNPJ da empresa.
2.  **Manifestação:** Ao identificar uma NF-e, o usuário (ou o sistema de forma automática, se configurado) envia um evento para o Web Service de `RecepcaoEvento`. Os principais são:
    *   `210200`: Confirmação da Operação (permite o download do XML completo).
    *   `210210`: Ciência da Emissão (permite o download, mas exige manifestação final depois).
    *   `210240`: Operação não Realizada.
    *   `210220`: Desconhecimento da Operação.
3.  **Download do XML Completo:** Após o evento de Confirmação ou Ciência, a SEFAZ libera o download do XML completo da nota (com os itens).
4.  **Assinatura e mTLS:** Toda requisição SOAP/XML deve ter a tag `<infEvento>` assinada digitalmente (padrão XMLDsig) usando a chave privada do certificado A1 do cliente. A conexão TLS (HTTPS) com o servidor da SEFAZ também exige a apresentação do certificado do cliente (Mutual TLS - mTLS).

> [!WARNING]
> A SEFAZ possui limites rígidos de requisições (`Consumo Indevido`). O sistema DEVE controlar o NSU de cada tenant e evitar repetições no Web Service de Distribuição (intervalo mínimo de 1 hora se não houver novos documentos).

---

## 4. Gestão do Certificado Digital A1

O certificado A1 é um arquivo `.pfx` que contém a chave pública e privada da empresa, protegido por senha. Ele tem validade jurídica total.

*   **Armazenamento (Em repouso):** NUNCA armazene o `.pfx` em texto puro ou no banco sem encriptação.
    *   *Abordagem Segura:* Salve o `.pfx` no AWS S3 com Server-Side Encryption (KMS). Salve a senha do certificado no banco de dados encriptada via algoritmo forte (AES-256-GCM), usando uma Master Key segura armazenada no AWS Secrets Manager ou HashiCorp Vault.
*   **Tempo de Execução:** Quando um *job* precisa assinar um XML, o worker baixa o arquivo do S3, descriptografa a senha, carrega o certificado na memória temporária do contêiner, realiza a assinatura e o descarta (Garbage Collector).
*   **LGPD:** O certificado expõe dados sensíveis. O sistema deve ter Termos de Uso explícitos declarando que o cliente autoriza a custódia do A1 para fins exclusivos de automação fiscal. O usuário deve poder deletar o certificado a qualquer momento ("Direito ao Esquecimento").

---

## 5. Integração com Boletos Bancários

Tradicionalmente, boletos eram gerados via arquivos CNAB de remessa/retorno. O mercado evoluiu para **APIs RESTful** padronizadas pela FEBRABAN.

*   **APIs de Bancos (BB, Itaú, Bradesco):** Eles oferecem portais de desenvolvedores com APIs baseadas em OAuth 2.0 (e geralmente exigem mTLS com certificado e-CNPJ).
*   **Arquitetura do Módulo:** Crie um *Gateway Pattern*. Uma interface genérica `BoletoProvider` com métodos como `registerBoleto(data)` e `getBoletoStatus(id)`. Implemente adapters específicos (`ItauAdapter`, `BBAdapter`).

> [!TIP]
> **Recomendação para MVP:** Integrar diretamente com 5 grandes bancos é extremamente demorado (a homologação bancária é burocrática). Para o lançamento, integre com um **Banking as a Service (BaaS)** ou facilitador como **Asaas, Iugu ou Pagar.me**. Eles fornecem uma API unificada para emitir/consultar boletos, poupando meses de desenvolvimento.

---

## 6. Modelo de Dados Base (Schema)

Sugestão de tabelas principais no PostgreSQL (focando no isolamento via coluna `tenant_id`):

*   `tenants`: `id`, `cnpj`, `company_name`, `created_at`
*   `tenant_settings`: `tenant_id`, `cert_s3_path`, `cert_password_encrypted`, `cert_expiration`
*   `users`: `id`, `tenant_id`, `email`, `password_hash`, `role`
*   `suppliers`: `id`, `tenant_id`, `cnpj`, `name`
*   `invoices` (Notas): `id`, `tenant_id`, `supplier_id`, `access_key` (44 posições), `number`, `series`, `issue_date`, `total_value`, `xml_s3_path`, `manifestation_status` (NONE, CIENCIA, CONFIRMADA)
*   `invoice_items`: `id`, `invoice_id`, `ncm`, `cfop`, `product_name`, `quantity`, `unit_value`
*   `bank_slips` (Boletos): `id`, `tenant_id`, `invoice_id` (nullable), `bank_id`, `due_date`, `value`, `barcode`, `status` (PENDING, PAID)

---

## 7. MVP (Minimum Viable Product)

**O que construir primeiro (Escopo Core):**
1. Cadastro de empresa (Tenant) e upload do Certificado A1.
2. Worker background de "DistribuicaoDFe" (baixa notas e salva no DB).
3. Botão simples de "Dar Ciência" ou "Confirmar" (dispara evento de manifestação).
4. Download do XML/PDF do Danfe.
5. Dashboard de Contas a Pagar básico (visão dos totais das notas mensais).

**O que DEIXAR de fora do MVP:**
*   Emissão de NF-e de devolução (A emissão é 10x mais complexa que a leitura, deixe para a v2).
*   Integração direta com bancos legados (Use Asaas/Iugu ou permita upload manual de remessa/retorno por enquanto).

**Estimativa:** Para um time de 2 Devs Sêniores (1 Backend/Arquitetura, 1 Frontend), estima-se **3 a 4 meses** para lançar esse MVP funcional e estável.

---

## 8. Segurança e Conformidade

*   **Isolamento Multi-tenant:** Adicione `tenant_id` em todas as queries. Utilize o recurso nativo de RLS (Row-Level Security) do PostgreSQL como camada secundária de defesa contra *data leaks* entre clientes.
*   **Trilha de Auditoria:** Crie uma tabela `audit_logs` para registrar quem (user_id) fez o quê (ex: manifestou nota X, baixou certificado, deletou boleto) e quando (timestamp, IP).
*   **Criptografia:** TLS 1.2+ obrigatório em trânsito. AES-256 no banco para dados PII sensíveis.
*   **LGPD:** Permitir exclusão total da conta e deleção física (hard delete) do `.pfx` no S3 e credenciais.

---

## 9. Infraestrutura e Custos (Estimativa AWS)

Considerando arquitetura *Serverless/Containers* para evitar custos ociosos:

| Recurso AWS | Utilização | Custo p/ 100 Clientes | Custo p/ 500 Clientes | Custo p/ 2000 Clientes |
| :--- | :--- | :--- | :--- | :--- |
| **ECS Fargate (App + Workers)** | Containers Docker autogerenciados | ~$40 (2 tasks pequenas) | ~$100 (4 tasks médias) | ~$300 (Auto-scaling) |
| **RDS PostgreSQL** | Banco de dados transacional | ~$35 (`db.t4g.micro`) | ~$70 (`db.t4g.medium`) | ~$300 (`db.m6g.large` + Replicas) |
| **ElastiCache (Redis)** | Gerenciamento de filas BullMQ | ~$16 (`t4g.micro`) | ~$35 (`t4g.medium`) | ~$100 (Cluster) |
| **S3 + KMS** | Armazenamento de XMLs e Cofre A1 | ~$5 | ~$15 | ~$50 |
| **Data Transfer / Load Balancer** | Tráfego de rede e ALB | ~$20 | ~$40 | ~$120 |
| **TOTAL ESTIMADO MENSAL (USD)** | | **~ $116** | **~ $260** | **~ $870** |

---

## 10. Bibliotecas e Open Source (Referência)

Reinventar a roda com o layout XML da SEFAZ é um erro grave. Utilize projetos maduros para lidar com a formatação e assinatura digital:

1.  **PHP:** [nfephp-org/sped-nfe](https://github.com/nfephp-org/sped-nfe)
    *   *Maturidade:* **Absoluta.** É o padrão de ouro open source no Brasil. Se você fosse usar PHP, esta seria a única escolha lógica. Atualizada constantemente conforme notas técnicas.
2.  **Node.js / TypeScript:** [node-sped-nfe](https://github.com/kalmonv/node-sped-nfe)
    *   *Maturidade:* Muito boa. Focada em NF-e (Modelo 55) e NFC-e, desenvolvida em TypeScript. Lida bem com a comunicação SEFAZ e assinatura de XMLs. É a melhor opção nativa JS open source hoje.
3.  **Python:** [PyNFe](https://github.com/TadaSoftware/PyNFe) ou [nfelib](https://github.com/nfelib/nfelib)
    *   *Maturidade:* Altíssima. A comunidade Python e ERPs (como Odoo localizado para o Brasil) as utilizam amplamente. A `nfelib` é excelente por gerar o código automaticamente baseado nos XSDs da fazenda.
4.  **Alternativa (APIs como Serviço):** Se a complexidade da assinatura XML e comunicação com WebServices da SEFAZ parecer um fardo, considere usar infraestruturas fiscais como **NFe.io, WebmaniaBR ou NS Tecnologia**. Eles abstraem a camada SOAP da SEFAZ em uma API RESTful em JSON, acelerando absurdamente o MVP (porém embutindo um custo por nota transacionada).
