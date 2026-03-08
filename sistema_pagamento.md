# Documento de Especificação – Sistema de Carteira de Créditos

## 1. Visão Geral

Este documento define as regras de negócio para implementação de um sistema de carteira virtual em um SaaS de geração automática de telas/designs.

O sistema possui dois tipos de usuários:

- ADMIN
- USER (usuário externo não administrador)

O objetivo é permitir que usuários externos utilizem créditos virtuais para gerar telas, enquanto o administrador acompanha métricas financeiras reais e operacionais.

---

## 2. Regras de Crédito para Usuário Externo

### 2.1 Crédito Inicial

Todo usuário do tipo USER deve iniciar automaticamente com:

credit_balance = 30.00 (reais)

Esse valor representa crédito virtual interno para utilização do sistema.

---

### 2.2 Débito por Geração de Tela

A cada tela/design gerado:

- Debitar 6.00 reais do credit_balance do usuário.
- Registrar a transação no banco de dados.
- Registrar tokens utilizados.
- Registrar custo real da geração.

Se credit_balance < 6.00:

- Bloquear geração de nova tela.
- Exibir mensagem: "Saldo insuficiente. Recarregue para continuar."

Não permitir saldo negativo.

---

### 2.3 Exibição de Saldo

O saldo deve:

- Ser exibido na barra superior da aplicação.
- Ser atualizado em tempo real após cada geração.
- Mostrar o valor formatado em reais.

Exemplo:

Saldo disponível: R$ 24,00

Usuários externos não podem visualizar custo real ou lucro do sistema.

---

## 3. Estrutura Financeira Interna

### 3.1 Separação de Valores

Cada geração deve registrar dois valores distintos:

1. Valor debitado do usuário (R$ 6,00) — inclui lucro da plataforma.
2. Custo real da geração — valor operacional baseado em tokens consumidos.

Exemplo:

Valor debitado: R$ 6,00  
Custo real: R$ 3,20  
Lucro da plataforma: R$ 2,80  

O valor exibido no dashboard administrativo deve considerar o custo real separadamente do valor cobrado.

---

## 4. Dashboard do Administrador

Apenas usuários ADMIN podem acessar dados financeiros detalhados.

### 4.1 Lista de Usuários

Exibir:

- Nome
- Email
- Créditos restantes
- Quantidade de designs criados

---

### 4.2 Tela Detalhada do Usuário

Ao clicar em um usuário, exibir:

- Total de tokens consumidos
- Quantidade de designs criados
- Valor real gasto pelo sistema
- Valor total debitado do usuário
- Lucro gerado por esse usuário

Exemplo de estrutura:

Usuário: João Silva  
Designs criados: 8  
Tokens utilizados: 124320  
Valor real gasto: R$ 25,60  
Valor debitado do usuário: R$ 48,00  
Lucro gerado: R$ 22,40  

---

## 5. Estrutura de Banco de Dados

Tabelas recomendadas:

### 5.1 users

- id
- name
- email
- role (ADMIN | USER)
- credit_balance
- created_at

### 5.2 transactions

- id
- user_id
- amount_charged (valor debitado do usuário)
- real_cost (custo real da geração)
- tokens_used
- created_at

### 5.3 usage_logs

- id
- user_id
- design_id
- tokens_used
- real_cost
- created_at

---

## 6. Regras de Segurança

- Apenas ADMIN pode visualizar:
  - Custos reais
  - Tokens consumidos
  - Lucro gerado
- Usuário comum só pode visualizar:
  - Saldo disponível
  - Histórico de gerações
  - Quantidade de designs criados

---

## 7. Regras de Validação

- Não permitir saldo negativo.
- Toda geração deve:
  - Registrar tokens utilizados.
  - Registrar custo real.
  - Registrar valor cobrado.
- Atualizar saldo imediatamente após geração.
- Bloquear geração se saldo insuficiente.

---

## 8. Preparação para Evolução Futura

O sistema deve permitir futura implementação de:

- Recarga manual de créditos.
- Integração com gateway de pagamento.
- Planos de assinatura.
- Diferentes valores por tipo de geração.
- Controle de margem dinâmica.

---

## 9. Objetivo Final

Implementar uma carteira virtual com:

- Crédito inicial automático.
- Débito automático por geração.
- Separação clara entre valor cobrado e custo real.
- Dashboard administrativo detalhado.
- Controle financeiro estruturado e auditável.