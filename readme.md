# ☀️ MAJB CRM — Energia Solar Apresentação

Sistema modular de gestão centralizada, controle financeiro, almoxarifado e execução de obras desenvolvido sob medida para a **Energia Solar Apresentação**.

## 🏗️ Arquitetura e Tecnologias

- **Backend:** Google Apps Script (`backend/main.js`)
- **Frontend:** HTML5 modularizado (`include()`), Tailwind CSS (CDN), Lucide Icons e Google Charts
- **Banco de Dados:** Google Sheets (com separação automática entre planilhas de **Homologação** e **Produção** via `getConfig()`)
- **Armazenamento de Arquivos:** Google Drive (anexos do Kanban)
- **Qualidade & CI/CD:** GitHub Actions, Clasp e ESLint (`yarn lint` com Node/Yarn gerenciados via Volta)

## 🚀 Módulos e Funcionalidades Implementadas

### 1. Segurança e Controle de Acessos (RBAC)

- Autenticação com hash **SHA-256 + Salt** por usuário.
- Fluxo obrigatório de troca de senha no primeiro acesso e recuperação de acesso via e-mail com senha provisória.
- **Controle de Acessos Granular (Escudo Amarelo):** Permissão individual por colaborador configurada em JSON no banco de dados, controlando:
  - **Telas liberadas:** Dashboard, Clientes, Vendas, Execução de Obra, Financeiro, Baixas, Estoque, Relatórios e Simulador.
  - **Quadros Kanban:** Comercial (Pré-Venda) e Instalação / Obras.
  - **Privilégios Especiais:** Editar registros, Excluir registros e Visualizar Lucro Líquido.
- Redirecionamento inteligente no login conforme o perfil e travas de rota em todas as telas.

### 2. Execução de Obra (Custos Blindados)

- Tela dedicada (`execucao.html`) para lançamento exclusivo de custos operacionais: **Equipe e Dias de Obra**, **Engenharia**, **Distância (KM) / Frete** e **Materiais de Almoxarifado**.
- **Sigilo Financeiro:** Rotas exclusivas no servidor (`obterProjetosParaExecucao` e `salvarCustosExecucao`) que nunca trafegam valor de contrato, kit, impostos, comissão ou lucro para o navegador.
- Recálculo automático do **Saldo Líquido** diretamente no servidor e integração com a baixa inteligente de estoque.

### 3. Gestão de Vendas e Relatório de Fecho de Obra

- Cadastro e edição completa de projetos/vendas com cálculo automático de metragem de placas ($m^2$), impostos, comissões, taxas de maquininha (6x, 12x, 18x e 21x) e margem de lucro real.
- Congelamento histórico de diárias da equipe e valor de frete por obra.
- **Demonstrativo de Fecho de Obra (PDF):** Relatório detalhado com desmembramento do Resultado Líquido em:
  - Valor do Kit
  - Mão de Obra e Taxas
  - Itens (Almoxarifado)
  - Lucro Líquido Real e Margem (%)

### 4. Financeiro, Baixas e Estorno

- Lançamento de vendas parceladas com arredondamento bancário e geração automática de vencimentos.
- **Tela de Baixas (`pagamentos.html`):** Filtros por texto e status (`EM ABERTO`, `URGENTE`, `EM ATRASO` e `PAGO`), com soma dinâmica do total filtrado.
- **Baixa Integral e Parcial:** Na baixa parcial, o sistema liquida o valor recebido e gera automaticamente uma nova parcela com o saldo restante para o mês seguinte.
- **Estorno de Baixa (Exclusivo para Gestores):** Permite localizar parcelas liquidadas no filtro `PAGO (Estornar)`, reabrir a parcela com recálculo automático de status/atraso e recompor o saldo devedor na aba `Vendas`.

### 5. Estoque e Almoxarifado

- Catálogo de materiais com alerta visual de estoque mínimo e preenchimento automático de preço unitário nas obras.
- **Baixa Inteligente de Estoque:** Ao salvar ou editar uma venda/execução, o servidor compara os materiais antigos com os novos e aplica apenas a diferença real no saldo.
- Lançamento de compras (entrada de mercadorias) com atualização automática de saldo, custo unitário e histórico de notas.

### 6. Clientes, Kanban, Simulador e Relatórios

- **Clientes:** Cadastro com geração automática de ID (`CLI-X`), trava contra CPF/CNPJ duplicado e busca rápida.
- **Dashboard:** Cards de resumo financeiro e gráficos anuais (Recebido vs. A Receber).
- **Quadro Kanban:** Quadros e colunas dinâmicas com upload e exclusão de anexos integrados ao Google Drive.
- **Simulador de Preços e Parâmetros:** Gestão centralizada de alíquotas, taxas de cartão, margens e diárias da equipe.
- **Relatórios Gerenciais (PDF):** DRE Mensal de Vendas, Valores a Receber, Recebidos por Período, Saldo Total e Extrato Financeiro por Cliente.

## 🛠️ Fluxo de Desenvolvimento e Deploy

O projeto utiliza duas branches principais com deploy automatizado via GitHub Actions:

- **`develop`:** Ambiente de **Homologação** (exibe faixa de alerta e conecta na planilha de testes).
- **`main`:** Ambiente de **Produção**.

### Comandos Úteis

```bash
# Validar sintaxe e regras de código antes do commit
yarn lint

# Fluxo padrão para homologação
git checkout develop
git add .
git commit -m "feat: descricao da melhoria"
git push origin develop
```

## 📅 Marco de Entrega e Garantia

- **Data do Marco de Entrega:** 30/11/2026
- **Período de Garantia:** 60 dias corridos (**30/11/2026 a 29/01/2027**), cobrindo ajustes e correções de eventuais falhas nas funcionalidades entregues.

## 👨‍💻 Autoria

Desenvolvido com excelência por MAJB Sistemas.

```text
"Tudo o que fizerem, façam de todo o coração, como para o Senhor." - Colossenses 3:23
```

© 2026 MAJB Sistemas - Todos os direitos reservados.
