/**
 * ============================================================================
 * CONFIGURAÇÃO E MOTOR DO SISTEMA - MAJB SISTEMAS
 * ============================================================================
 */

function doGet(e) {
  const configAtual = getConfig();
  const template = HtmlService.createTemplateFromFile('index');

  // Passa as configurações para o HTML (Ativa a barra de homologação)
  template.config = configAtual;

  // Rota secreta para o GitHub Actions disparar os testes
  if (e.parameter.acao === "CI_RUN_TESTS" && e.parameter.token === "SUA_SENHA_SECRETA_DO_GITHUB") {
    try {
      rodarTodosOsTestes(); // Se falhar, cai no catch
      return ContentService.createTextOutput(JSON.stringify({sucesso: true})).setMimeType(ContentService.MimeType.JSON);
    } catch (erro) {
      return ContentService.createTextOutput(JSON.stringify({sucesso: false, erro: erro.message})).setMimeType(ContentService.MimeType.JSON);
    }
  }
  
  const output = template.evaluate();
  output.setTitle('Energia Solar Apresentação - Gestão Centralizada')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

  return output;


}

function getConfig() {
  // 1. Identifica em qual Script o código está rodando agora
  const scriptIdAtual = ScriptApp.getScriptId();

  // 2. Seus IDs de Projeto (Scripts)
  const ID_SCRIPT_PRODUCAO = "1aCuhONdlaLj_FJkI0mqYNUuXhrws466tYh9fbvHjMS-hNrFp19OBNJVg";
  const ID_SCRIPT_HOMOLOGACAO = "1W3xqJJFW4oZa--FwLIOa7DrQa1t7_UYSQAPK7IeqO0mgJ6JiBPIDu3cg";

  // 3. IDs das Planilhas (Banco de Dados)
  const ID_PLANILHA_PRODUCAO = "1EXpGOrMX_GEpQgk7tj1rsN0aDDiS4WoOmOaRrml8VeU";
  const ID_PLANILHA_HOMOLOGACAO = "1OxuDb4QLLdowfKlEA4ydGN-8z0pVKzFkVGzSwSkjO-I";

  // 4. Variáveis padrão assumindo que seja Homologação
  let idPlanilha = ID_PLANILHA_HOMOLOGACAO;
  let textoAmbiente = "⚠️ HOMOLOGAÇÃO (TESTES)";
  let modoDev = true;

  // 5. Verificação EXPLÍCITA usando as duas variáveis (O VS Code vai acender a variável agora)
  if (scriptIdAtual === ID_SCRIPT_PRODUCAO) {
    idPlanilha = ID_PLANILHA_PRODUCAO;
    textoAmbiente = ""; // Fica vazio na produção
    modoDev = false;
  } else if (scriptIdAtual === ID_SCRIPT_HOMOLOGACAO) {
    idPlanilha = ID_PLANILHA_HOMOLOGACAO;
    textoAmbiente = "⚠️ HOMOLOGAÇÃO (TESTES)";
    modoDev = true;
  }

  return {
    spreadsheetId: idPlanilha,
    ambiente: textoAmbiente,
    isDev: modoDev
  };
}

// Função centralizada para buscar o ID correto da Planilha
function getSpreadsheetId() {
  return getConfig().spreadsheetId;
}

// Permite importar os arquivos HTML modulares (dashboard, clientes, etc)
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * ============================================================================
 * MÓDULO DE CLIENTES
 * ============================================================================
 */
function carregarListaClientes() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Clientes");
    const dados = aba.getDataRange().getValues();
    const lista = [];

    for (let i = 1; i < dados.length; i++) {
      lista.push({
        id: dados[i][0],
        nome: dados[i][1],
        celular: dados[i][2] || "",
        cidade: dados[i][3] || "",
        bairro: dados[i][4] || "",
        endereco: dados[i][5] || "",
        cpf: dados[i][6] || "" // Lendo o CPF na Coluna G
      });
    }
    return { sucesso: true, dados: lista };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function salvarCliente(obj) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaClientes = ss.getSheetByName("Clientes");
    const dados = abaClientes.getDataRange().getValues();
    let linhaDestino = -1;

    // Trava de Segurança: Evita cadastrar o mesmo CPF em IDs diferentes
    if (obj.cpf && obj.cpf.trim() !== "") {
      for (let i = 1; i < dados.length; i++) {
        let cpfNaPlanilha = String(dados[i][6] || "").trim();
        let idNaPlanilha = String(dados[i][0]).trim();
        if (cpfNaPlanilha === obj.cpf.trim() && idNaPlanilha !== obj.id.toString().trim()) {
          return { sucesso: false, mensagem: "Este CPF/CNPJ já está cadastrado para outro cliente!" };
        }
      }
    }

    for (let i = 1; i < dados.length; i++) {
      if (dados[i][0].toString() === obj.id.toString()) {
        linhaDestino = i + 1;
        break;
      }
    }

    // A matriz agora tem 7 posições (O CPF fica no final para não desalinhar a planilha atual)
    const novaLinha = [obj.id, obj.nome, obj.celular, obj.cidade, obj.bairro, obj.endereco, obj.cpf];

    if (linhaDestino !== -1) {
      abaClientes.getRange(linhaDestino, 1, 1, 7).setValues([novaLinha]);
      return { sucesso: true, mensagem: "Cliente atualizado com sucesso!" };
    } else {
      abaClientes.appendRow(novaLinha);
      const abaControle = ss.getSheetByName("ControleVersao");
      const numeroSalvo = parseInt(obj.id.replace(/\D/g, ''), 10);
      if (!isNaN(numeroSalvo)) abaControle.getRange("F1").setValue(numeroSalvo);
      return { sucesso: true, mensagem: "Novo cliente cadastrado!" };
    }
  } catch (e) {
    return { sucesso: false, mensagem: "Erro: " + e.message };
  }
}

function salvarClienteNoServidor(obj) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Clientes");

    // Insere os dados na próxima linha vazia (agora com 7 colunas, incluindo o CPF)
    aba.appendRow([obj.id, obj.nome, obj.celular, obj.cidade, obj.bairro, obj.endereco, obj.cpf]);
    return { sucesso: true };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

/**
 * ============================================================================
 * MÓDULO FINANCEIRO E DE VENDAS
 * ============================================================================
 */

function obterProximoIdVenda() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaControle = ss.getSheetByName("ControleVersao");

    const ultimoCodigo = Number(abaControle.getRange("F3").getValue()) || 0;
    const anoRegistrado = Number(abaControle.getRange("F5").getValue()) || 0;
    const anoAtual = new Date().getFullYear();

    let proximoNumero;

    // Regra de Negócio: Se o ano mudou, reseta a contagem
    if (anoAtual !== anoRegistrado) {
      proximoNumero = 1;
    } else {
      proximoNumero = ultimoCodigo + 1;
    }

    // Formato: VND-2026-001 (Aplica zeros à esquerda)
    const numeroFormatado = proximoNumero.toString().padStart(3, '0');
    return "VND-" + anoAtual + "-" + numeroFormatado;
  } catch (e) {
    return "VND-ERRO";
  }
}

function salvarVendaNoServidor(venda, parcelas) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaVendas = ss.getSheetByName("Vendas");
    const abaParcelas = ss.getSheetByName("Parcelas");

    // 1. Grava o cabeçalho da Venda (Agora com as 7 colunas completas)
    // Estrutura: [ID, Cliente, Data, Valor Total, Método, Saldo Devedor (igual ao valor), Status]
    abaVendas.appendRow([venda.id, venda.cliente, venda.data, venda.valor, venda.metodo, venda.valor, "EM ABERTO"]);

    // 2. Grava todas as Parcelas de uma vez respeitando a nova coluna "Pago em"
    // Adicionamos o 'index' como segundo parâmetro da função
    parcelas.forEach((p, index) => {
      
      // O index em JavaScript começa sempre em 0. 
      // Somamos 1 para que a contagem das parcelas seja 1, 2, 3...
      let numeroDaParcela = index + 1;
      
      // Estrutura: [ID, Nº Parcela, Vencimento, Valor, Pago em (vazio), Status]
      // Substituímos o 'venda.parcelas' pela nova variável 'numeroDaParcela'
      abaParcelas.appendRow([venda.id, numeroDaParcela, p.vencimento, p.valor, "", "EM ABERTO"]);
      
    });

    // --- BLOCO DE CONTROLE DE VERSÃO ---
    const abaControle = ss.getSheetByName("ControleVersao");
    const ultimoCodigo = Number(abaControle.getRange("F3").getValue()) || 0;
    const anoRegistrado = Number(abaControle.getRange("F5").getValue()) || 0;
    const anoAtual = new Date().getFullYear();

    if (anoAtual !== anoRegistrado) {
      abaControle.getRange("F3").setValue(1);       // Reseta o contador
      abaControle.getRange("F5").setValue(anoAtual); // Atualiza o ano na F5
    } else {
      abaControle.getRange("F3").setValue(ultimoCodigo + 1); // Apenas incrementa
    }
    // ---------------------------------

    return { sucesso: true };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function obterListaParcelas() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaParcelas = ss.getSheetByName("Parcelas");
    const abaVendas = ss.getSheetByName("Vendas");

    if (!abaParcelas || !abaVendas) {
      return { sucesso: false, mensagem: "Abas Parcelas ou Vendas não encontradas." };
    }

    const dadosParcelas = abaParcelas.getDataRange().getValues();
    const dadosVendas = abaVendas.getDataRange().getValues();

    // 1. DICIONÁRIO EXATO (PK -> NOME)
    const mapaClientes = {};
    for (let v = 1; v < dadosVendas.length; v++) {
      let idVendaPk = String(dadosVendas[v][0]).trim();
      let nomeCliente = String(dadosVendas[v][1]).trim();
      if (idVendaPk !== "") {
        mapaClientes[idVendaPk] = nomeCliente;
      }
    }

    // 2. MONTA A LISTA (INCLUINDO PAGAS PARA ESTORNO)
    const lista = [];
    for (let i = 1; i < dadosParcelas.length; i++) {
      const status = (dadosParcelas[i][5] || "").toString().toUpperCase().trim();

      if (status !== "") {
        let idVendaFk = String(dadosParcelas[i][0]).trim();
        let numeroParcela = String(dadosParcelas[i][1]).trim();
        let nomeFinal = mapaClientes[idVendaFk]
          ? mapaClientes[idVendaFk]
          : "Não encontrado (" + idVendaFk + ")";

        const pgtoRaw = dadosParcelas[i][4];
        const pagoEm =
          pgtoRaw instanceof Date
            ? Utilities.formatDate(pgtoRaw, "America/Sao_Paulo", "dd/MM/yyyy")
            : String(pgtoRaw || "");

        lista.push({
          linha: i + 1,
          idVenda: idVendaFk,
          cliente: nomeFinal,
          parcela: numeroParcela,
          vencimento: new Date(dadosParcelas[i][2]).toLocaleDateString("pt-BR"),
          valor: (parseFloat(dadosParcelas[i][3]) || 0).toLocaleString("pt-BR", {
            minimumFractionDigits: 2,
          }),
          pagoEm: pagoEm,
          status: status,
        });
      }
    }

    return { sucesso: true, dados: lista };
  } catch (e) {
    return { sucesso: false, mensagem: "Erro no servidor: " + e.message };
  }
}

/**
 * ============================================================================
 * MÓDULO DASHBOARD
 * ============================================================================
 */

function getResumoFinanceiro() {
  try {
    atualizarStatusParcelas();

    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaParcelas = ss.getSheetByName("Parcelas");
    const abaProjetos = ss.getSheetByName("Projetos"); // <-- AGORA LÊ OS PROJETOS

    const hoje = new Date();
    const mesAtual = hoje.getMonth();
    const anoAtual = hoje.getFullYear();

    let totalCents = 0, vendasMes = 0, aberto = 0, urgente = 0, atraso = 0;
    const pagasMes = new Array(12).fill(0);
    const receberMes = new Array(12).fill(0);

    // 1. Contagem de Vendas do Mês Atual (Lendo do Livro de Projetos)
    if (abaProjetos) {
      const dpj = abaProjetos.getDataRange().getValues();
      for (let i = 1; i < dpj.length; i++) {
        let d = new Date(dpj[i][0]); // Coluna A (Data)
        if (!isNaN(d.getTime()) && d.getMonth() === mesAtual && d.getFullYear() === anoAtual) {
          vendasMes++;
        }
      }
    }

    // 2. Soma das Parcelas e Financeiro (Mantém blindado lendo das Parcelas)
    if (abaParcelas) {
      const dp = abaParcelas.getDataRange().getValues();
      for (let i = 1; i < dp.length; i++) {
        const dataVencimento = new Date(dp[i][2]); 
        const val = parseFloat(dp[i][3]) || 0;     
        const dataPagamentoRaw = dp[i][4];         
        const status = (dp[i][5] || "").toString().toUpperCase().trim(); 

        if (status === "PAGO") {
          let dataPagamento = new Date(dataPagamentoRaw);
          if (isNaN(dataPagamento.getTime())) dataPagamento = dataVencimento;

          if (!isNaN(dataPagamento.getTime()) && dataPagamento.getFullYear() === anoAtual) {
            pagasMes[dataPagamento.getMonth()] += Math.round(val * 100);
          }
        } else if (status !== "") {
          if (!isNaN(dataVencimento.getTime())) {
            totalCents += Math.round(val * 100);
            if (status === "EM ABERTO") aberto++;
            if (status === "URGENTE") urgente++;
            if (status === "EM ATRASO") atraso++;

            if (dataVencimento.getFullYear() === anoAtual) {
              receberMes[dataVencimento.getMonth()] += Math.round(val * 100);
            }
          }
        }
      }
    }

    const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const gPagas = [["Mês", "R$ Recebido", { role: 'style' }]];
    const gRec = [["Mês", "R$ A Receber", { role: 'style' }]];

    meses.forEach((m, i) => {
      gPagas.push([m, pagasMes[i] / 100, "color: #10b981"]);
      let cor = (i < mesAtual && receberMes[i] > 0) ? "#ef4444" : "#3b82f6";
      gRec.push([m, receberMes[i] / 100, `color: ${cor}`]);
    });

    return {
      sucesso: true,
      dados: {
        total: (totalCents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
        vendasMes: vendasMes.toString(),
        aberto: aberto,
        urgente: urgente,
        atraso: atraso
      },
      graficos: { pagas: gPagas, receber: gRec }
    };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function atualizarStatusParcelas() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Parcelas");
    if (!aba) return;

    const dados = aba.getDataRange().getValues();
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const novosStatus = [];

    for (let i = 1; i < dados.length; i++) {
      let st = (dados[i][5] || "").toString().toUpperCase().trim(); // Lendo da Coluna F (Índice 5)
      let d = new Date(dados[i][2]);
      let nSt = st;

      if (st !== "PAGO" && !isNaN(d.getTime())) {
        d.setHours(0, 0, 0, 0);
        const diff = Math.ceil((d.getTime() - hoje.getTime()) / (1000 * 3600 * 24));
        if (diff < 0) nSt = "EM ATRASO";
        else if (diff <= 10) nSt = "URGENTE";
        else nSt = "EM ABERTO";
      }
      novosStatus.push([nSt]);
    }

    if (novosStatus.length > 0) {
      // O SEGREDO ESTÁ AQUI: Escrevendo na Coluna 6 (F), e não mais na 5!
      aba.getRange(2, 6, novosStatus.length, 1).setValues(novosStatus);
    }
  } catch (e) {
    console.error("Erro na atualização de status: " + e.message);
  }
}

/**
 * ============================================================================
 * SEGURANÇA E LOGIN
 * ============================================================================
 */

function gerarHashSeguro(usuario, senha) {
  // Combina usuário e senha como Salt
  const entrada = usuario.toLowerCase().trim() + senha;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, entrada);

  let hash = '';
  for (let i = 0; i < digest.length; i++) {
    let b = digest[i];
    if (b < 0) b += 256;
    let hex = b.toString(16);
    if (hex.length === 1) hex = '0' + hex;
    hash += hex;
  }
  return hash;
}

function validarAcesso(usuario, senha) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Usuarios");
    const dados = aba.getDataRange().getValues();
    const hashDigitado = gerarHashSeguro(usuario, senha);

    for (let i = 1; i < dados.length; i++) {
      if (usuario === dados[i][1] && hashDigitado === dados[i][2]) {
        return {
          sucesso: true,
          nome: dados[i][0],
          nivel: dados[i][3],
          precisaTrocar: (dados[i][4] || "").toString().toUpperCase().trim() === "SIM",
          permissoesJson: dados[i][6] || "" // <-- NOVO: Envia as permissões no Login
        };
      }
    }
    return { sucesso: false, mensagem: "Usuário ou senha incorretos. Acesso negado." };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function atualizarSenhaDefinitiva(usuario, novaSenha) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Usuarios");
    const dados = aba.getDataRange().getValues();

    for (let i = 1; i < dados.length; i++) {
      if (usuario === dados[i][1]) {
        aba.getRange(i + 1, 3).setValue(gerarHashSeguro(usuario, novaSenha));
        aba.getRange(i + 1, 5).setValue("NAO");
        return true;
      }
    }
    return false;
  } catch (e) {
    return false;
  }
}

function salvarPermissoesUsuario(login, permissoesObj) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const plan = ss.getSheetByName("Usuarios");
    if (!plan) return { sucesso: false, mensagem: "Aba 'Usuarios' não encontrada." };

    const dados = plan.getDataRange().getValues();
    if (dados.length < 1) return { sucesso: false, mensagem: "Planilha vazia." };

    const cabecalhos = dados[0];
    let colJSON = cabecalhos.indexOf("PermissoesJSON") + 1;

    // Se a coluna ainda não existir, cria no final
    if (colJSON === 0) {
      colJSON = cabecalhos.length + 1;
      plan.getRange(1, colJSON).setValue("PermissoesJSON");
    }

    // Procura o usuário pelo Login (Coluna B - índice 1)
    for (let i = 1; i < dados.length; i++) {
      if (dados[i][1] === login) {
        plan.getRange(i + 1, colJSON).setValue(JSON.stringify(permissoesObj));
        return { sucesso: true, mensagem: "Acessos granulares atualizados!" };
      }
    }

    return { sucesso: false, mensagem: "Usuário não encontrado." };
  } catch (e) {
    return { sucesso: false, mensagem: "Erro ao salvar permissões: " + e.message };
  }
}

/**
 * ============================================================================
 * 7. OPERAÇÃO DE BAIXA DE PARCELAS (COM BAIXA PARCIAL)
 * ============================================================================
 */

function registrarBaixaParcela(linhaPlanilha, valorPago) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaParcelas = ss.getSheetByName("Parcelas");

    if (!abaParcelas) {
      return { sucesso: false, mensagem: "Aba Parcelas não encontrada." };
    }

    // Gera a data de hoje para registrar o momento exato do pagamento
    const dataHoje = Utilities.formatDate(new Date(), "America/Sao_Paulo", "dd/MM/yyyy");

    // Lê os dados essenciais da linha (ID, Número/Cliente e Valor Total)
    const dadosLinha = abaParcelas.getRange(linhaPlanilha, 1, 1, 4).getValues()[0];
    const idVenda = dadosLinha[0];      // Coluna A
    const infoSecundaria = dadosLinha[1]; // Coluna B
    const valorTotal = parseFloat(dadosLinha[3]) || 0; // Coluna D

    // =========================================================================
    // NOVO BLOCO RESTAURADO: ATUALIZA O SALDO DEVEDOR NA ABA DE VENDAS
    // =========================================================================
    const abaVendas = ss.getSheetByName("Vendas");
    if (abaVendas) {
      const dadosVendas = abaVendas.getDataRange().getValues();
      const idProcurado = String(idVenda).trim().toUpperCase(); // Blindagem contra espaços

      for (let v = 1; v < dadosVendas.length; v++) {
        const idNaPlanilha = String(dadosVendas[v][0]).trim().toUpperCase();
        
        if (idNaPlanilha === idProcurado) {
          
          let saldoAtual = parseFloat(dadosVendas[v][5]) || 0;
          let novoSaldo = saldoAtual - valorPago;

          if (novoSaldo < 0.01) novoSaldo = 0;

          // Atualiza o Saldo Devedor
          abaVendas.getRange(v + 1, 6).setValue(novoSaldo);

          // Conclui se estiver pago
          if (novoSaldo === 0) {
            abaVendas.getRange(v + 1, 7).setValue("CONCLUÍDO");
          }
          break; 
        }
      }
    }
    // =========================================================================

    // VERIFICA SE É UMA BAIXA PARCIAL
    if (valorPago < valorTotal) {
      abaParcelas.getRange(linhaPlanilha, 4).setValue(valorPago);
      abaParcelas.getRange(linhaPlanilha, 5).setValue(dataHoje);
      abaParcelas.getRange(linhaPlanilha, 6).setValue("PAGO");

      const valorRestante = valorTotal - valorPago;

      let novaData = new Date();
      novaData.setMonth(novaData.getMonth() + 1);

      abaParcelas.appendRow([idVenda, infoSecundaria, novaData, valorRestante, "", "EM ABERTO"]);

      return { sucesso: true, parcial: true };

    } else {
      abaParcelas.getRange(linhaPlanilha, 5).setValue(dataHoje);
      abaParcelas.getRange(linhaPlanilha, 6).setValue("PAGO");
      
      return { sucesso: true, parcial: false };
    }

  } catch (e) {
    return { sucesso: false, mensagem: "Erro ao dar baixa: " + e.message };
  }
}

// Solicitação para Editar uma Baixa

function estornarBaixaParcela(linhaPlanilha) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaParcelas = ss.getSheetByName("Parcelas");
    if (!abaParcelas) {
      return { sucesso: false, mensagem: "Aba Parcelas não encontrada." };
    }

    const dadosLinha = abaParcelas.getRange(linhaPlanilha, 1, 1, 6).getValues()[0];
    const idVenda = dadosLinha[0];
    const valorEstornado = parseFloat(dadosLinha[3]) || 0;
    const statusAtual = String(dadosLinha[5] || "").toUpperCase().trim();

    if (statusAtual !== "PAGO") {
      return { sucesso: false, mensagem: "Esta parcela não está marcada como PAGO." };
    }

    // 1. Limpa a data de pagamento (Coluna E) e reabre o status (Coluna F)
    abaParcelas.getRange(linhaPlanilha, 5).setValue("");
    abaParcelas.getRange(linhaPlanilha, 6).setValue("EM ABERTO");

    // Recalcula se a parcela já está URGENTE ou EM ATRASO
    atualizarStatusParcelas();

    // 2. Recompõe o Saldo Devedor na aba Vendas
    const abaVendas = ss.getSheetByName("Vendas");
    if (abaVendas) {
      const dadosVendas = abaVendas.getDataRange().getValues();
      const idProcurado = String(idVenda).trim().toUpperCase();

      for (let v = 1; v < dadosVendas.length; v++) {
        const idNaPlanilha = String(dadosVendas[v][0]).trim().toUpperCase();
        if (idNaPlanilha === idProcurado) {
          const saldoAtual = parseFloat(dadosVendas[v][5]) || 0;
          const novoSaldo = Math.round((saldoAtual + valorEstornado) * 100) / 100;

          abaVendas.getRange(v + 1, 6).setValue(novoSaldo);
          abaVendas.getRange(v + 1, 7).setValue("EM ABERTO");
          break;
        }
      }
    }

    return {
      sucesso: true,
      mensagem: "Baixa estornada! Parcela reaberta e saldo devedor atualizado.",
    };
  } catch (e) {
    return { sucesso: false, mensagem: "Erro ao estornar: " + e.message };
  }
}

/**
 * GRAVAR OU ATUALIZAR CLIENTE
 */


/**
 * GERA O PRÓXIMO ID DE CLIENTE (PADRÃO CLI-X)
 */

function gerarProximoIdCliente() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaControle = ss.getSheetByName("ControleVersao");

    // Lê a célula F1
    const ultimoCodigo = Number(abaControle.getRange("F1").getValue()) || 0;
    const proximoNumero = ultimoCodigo + 1;

    return "CLI-" + proximoNumero;
  } catch (e) {
    return "CLI-ERRO";
  }
}

function excluirCliente(idCliente) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Clientes");
    const dados = aba.getDataRange().getValues();

    for (let i = 1; i < dados.length; i++) {
      if (dados[i][0].toString() === idCliente.toString()) {
        aba.deleteRow(i + 1);
        return { sucesso: true, mensagem: "Cliente removido com sucesso!" };
      }
    }
    return { sucesso: false, mensagem: "Cliente não encontrado." };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

/**
 * EXCLUIR LANÇAMENTO FINANCEIRO (VENDA E PARCELAS)
 */
function excluirLancamentoFinanceiro(idVenda) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    let vendasExcluidas = 0;
    let parcelasExcluidas = 0;

    // 1. LIMPEZA NA ABA VENDAS (Aba principal / Tabela Pai)
    // Fazemos isso PRIMEIRO para garantir que a venda existe.
    const abaVendas = ss.getSheetByName("Vendas");
    if (abaVendas) {
      const dadosVendas = abaVendas.getDataRange().getValues();
      const idProcurado = String(idVenda).trim().toUpperCase();

      for (let i = 1; i < dadosVendas.length; i++) {
        const idNaPlanilha = String(dadosVendas[i][0]).trim().toUpperCase();
        
        if (idNaPlanilha === idProcurado) {
          abaVendas.deleteRow(i + 1);
          vendasExcluidas++;
          break; // Como o ID da venda é único, achou e deletou, pode parar o laço.
        }
      }
    }

    // TRAVA DE SEGURANÇA: Colocada no lugar certo!
    // Se vasculhou a aba Vendas inteira e não excluiu nada, aborta.
    if (vendasExcluidas === 0) {
      return { 
        sucesso: false, 
        mensagem: "ERRO: O sistema não encontrou a venda " + idVenda + " na aba Vendas." 
      };
    }

    // 2. LIMPEZA NA ABA PARCELAS (As "filhas" da venda)
    // Só chega aqui se a Venda Pai foi encontrada e deletada com sucesso.
    const abaParcelas = ss.getSheetByName("Parcelas");
    if (abaParcelas) {
      const dadosParcelas = abaParcelas.getDataRange().getValues();
      const idProcurado = String(idVenda).trim().toUpperCase();

      // Laço REVERSO para deletar múltiplas linhas sem falhar o índice
      for (let i = dadosParcelas.length - 1; i >= 1; i--) {
        const idNaPlanilha = String(dadosParcelas[i][0]).trim().toUpperCase();
        
        if (idNaPlanilha === idProcurado) {
          abaParcelas.deleteRow(i + 1);
          parcelasExcluidas++;
        }
      }
    }

    return {
      sucesso: true,
      mensagem: `Venda ${idVenda} e ${parcelasExcluidas} parcela(s) apagadas com sucesso!`
    };

  } catch (e) {
    return { sucesso: false, mensagem: "Erro crítico ao excluir: " + e.message };
  }
}

/**
 * Busca todos os usuários (exceto a senha por segurança)
 */
function obterUsuarios() {
  const ss = SpreadsheetApp.openById(getSpreadsheetId()); 
  const sheet = ss.getSheetByName("Usuarios");
  const dados = sheet.getDataRange().getValues();
  dados.shift(); // Remove cabeçalho

  return dados.map((r, index) => ({
    linha: index + 2,
    nome: r[0],
    login: r[1],
    nivel: r[3],
    trocar: r[4],
    email: r[5] || "", // <-- NOVO: Captura o e-mail
    permissoesJson: r[6] || "" // <-- NOVO: Envia as permissões para a tabela
  }));
}

function gerenciarUsuario(obj) {
  const ss = SpreadsheetApp.openById(getSpreadsheetId()); 
  const sheet = ss.getSheetByName("Usuarios");
  const dados = sheet.getDataRange().getValues();

  const senhaFinal = obj.senha ? gerarHashSeguro(obj.login, obj.senha) : "";

  let linhaExistente = -1;
  for (let i = 1; i < dados.length; i++) {
    if (dados[i][1] === obj.login) {
      linhaExistente = i + 1;
      break;
    }
  }

  if (linhaExistente !== -1) {
    sheet.getRange(linhaExistente, 1).setValue(obj.nome);
    sheet.getRange(linhaExistente, 4).setValue(obj.nivel);
    sheet.getRange(linhaExistente, 5).setValue(obj.trocar ? "SIM" : "NAO");
    sheet.getRange(linhaExistente, 6).setValue(obj.email); // <-- NOVO: Salva E-mail
    if (senhaFinal !== "") {
      sheet.getRange(linhaExistente, 3).setValue(senhaFinal);
    }
  } else {
    sheet.appendRow([obj.nome, obj.login, senhaFinal, obj.nivel, obj.trocar ? "SIM" : "NAO", obj.email]); // <-- NOVO: Salva E-mail
  }
  return { sucesso: true, mensagem: "Usuário processado com sucesso!" };
}

function obterListaProjetos() {
  const ss = SpreadsheetApp.openById(getSpreadsheetId());
  const aba = ss.getSheetByName("Projetos");
  const dados = aba.getDataRange().getValues();
  dados.shift(); // Remove cabeçalho

  return dados.map((r, index) => {
    let dataISO = "";
    let dataBR = "---";
    if (r[0]) {
      let d = new Date(r[0]);
      if (!isNaN(d.getTime())) {
        d.setMinutes(d.getMinutes() + d.getTimezoneOffset());
        dataBR = d.toLocaleDateString('pt-BR');
        dataISO = d.toISOString().split('T')[0];
      }
    }

    return {
      linha: index + 2,
      dataBR: dataBR,
      dataISO: dataISO,
      cliente: r[1] || "",
      total: parseFloat(r[2]) || 0,
      kit: parseFloat(r[3]) || 0,
      servico: parseFloat(r[4]) || 0,
      impostos: parseFloat(r[5]) || 0,
      maoDeObra: parseFloat(r[6]) || 0,
      comissao: parseFloat(r[7]) || 0,  
      maquininha: parseFloat(r[8]) || 0,
      liquido: r[9] || 0,               
      entrada: parseFloat(r[10]) || 0,  
      residual: r[11] || 0,             
      status: r[12] || "AGUARDANDO KIT",
      outros: parseFloat(r[13]) || 0,   
      engenharia: parseFloat(r[14]) || 0,
      eletricista: parseFloat(r[15]) || 0,
      instaladorDetalhe: parseFloat(r[16]) || 0,
      pedreiro: parseFloat(r[17]) || 0,
      ajudante: parseFloat(r[18]) || 0,
      
      // Final do return em obterListaProjetos():
      materiaisJson: r[19] || "[]",
      equipeJson: r[20] || "{}" // COLUNA U (Índice 20) - QTD PROFISSIONAIS E DIAS
    };
  });
}

function salvarProjetoNoServidor(obj) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaProjetos = ss.getSheetByName("Projetos");
    const abaEstoque = ss.getSheetByName("Estoque");

    const arrayDados = [
      obj.data, obj.cliente, obj.total, obj.kit, obj.servico,
      obj.impostos, obj.maoDeObra, obj.comissao, obj.maquininha,
      obj.liquido, obj.entrada, obj.residual, obj.status, obj.outros,
      obj.engenharia, obj.eletricista, obj.instaladorDetalhe, obj.pedreiro, obj.ajudante,
      obj.materiaisJson,
      obj.equipeJson || "{}" // Coluna U
    ];
    
    let materiaisAntigos = [];
    const isEdicao = (obj.linha && obj.linha !== "");

    if (isEdicao) {
      // LÊ OS MATERIAIS ANTIGOS ANTES DE ATUALIZAR A LINHA
      // A coluna T (materiaisJson) é o índice 19 no array de getValues()
      const linhaAtual = abaProjetos.getRange(obj.linha, 1, 1, 21).getValues()[0];
      const rawMateriaisAntigos = linhaAtual[19]; 
      if (rawMateriaisAntigos && rawMateriaisAntigos !== "[]") {
        try { materiaisAntigos = JSON.parse(rawMateriaisAntigos); } catch(e) {}
      }
      
      // Salva os novos dados do projeto
      abaProjetos.getRange(obj.linha, 1, 1, arrayDados.length).setValues([arrayDados]);
    } else {
      // Se for venda nova, apenas adiciona a linha
      abaProjetos.appendRow(arrayDados);
    }

    // ========================================================================
    // BAIXA INTELIGENTE DE ESTOQUE (COMPARAÇÃO ANTIGO VS NOVO)
    // ========================================================================
    if (abaEstoque) {
       let materiaisNovos = [];
       if (obj.materiaisJson && obj.materiaisJson !== "[]") {
         try { materiaisNovos = JSON.parse(obj.materiaisJson); } catch(e) {}
       }

       // Dicionário para calcular a diferença. 
       // Positivo = retirar do estoque. Negativo = devolver ao estoque.
       let mapaDiferencas = {};

       // 1. "Devolve" virtualmente todos os materiais antigos ao estoque
       if (isEdicao) {
         materiaisAntigos.forEach(m => {
           const desc = String(m.descricao).toUpperCase().trim();
           if (!mapaDiferencas[desc]) mapaDiferencas[desc] = 0;
           mapaDiferencas[desc] -= (parseFloat(m.quantidade) || 0); 
         });
       }

       // 2. Retira os materiais novos
       materiaisNovos.forEach(m => {
         const desc = String(m.descricao).toUpperCase().trim();
         if (!mapaDiferencas[desc]) mapaDiferencas[desc] = 0;
         mapaDiferencas[desc] += (parseFloat(m.quantidade) || 0); 
       });

       // 3. Aplica apenas as diferenças reais na aba Estoque
       const dadosEstoque = abaEstoque.getDataRange().getValues();

       for (let desc in mapaDiferencas) {
         const diferenca = mapaDiferencas[desc];
         
         if (diferenca !== 0) { // Só mexe na planilha se houver alteração
           for (let i = 1; i < dadosEstoque.length; i++) {
             const descEstoque = String(dadosEstoque[i][1] || "").toUpperCase().trim();
             if (descEstoque === desc) {
               let saldoAtual = parseFloat(dadosEstoque[i][4]) || 0;
               
               // Se diferença for positiva (+10), subtrai 10. 
               // Se diferença for negativa (-10), subtrair negativo vira soma (devolve 10).
               let novoSaldo = saldoAtual - diferenca; 
               
               // Grava na Coluna E (Índice 5)
               abaEstoque.getRange(i + 1, 5).setValue(novoSaldo);
               dadosEstoque[i][4] = novoSaldo; // Atualiza a memória local para não falhar no loop
               break;
             }
           }
         }
       }
    }

    return { sucesso: true };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}//alterado no dia 261022 1443

// --- NO ARQUIVO MAIN.GS ---
function obterDadosRelatorioVendasPeriodo(inicioISO, fimISO) {
  const ss = SpreadsheetApp.openById(getSpreadsheetId());
  const abaProjetos = ss.getSheetByName("Projetos");
  const dados = abaProjetos.getDataRange().getValues();

  let limiteInicio = parseInt(inicioISO.replace(/-/g, ""));
  let limiteFim = parseInt(fimISO.replace(/-/g, ""));

  let relatorio = [];
  for(let i = 1; i < dados.length; i++) {
    let dataRaw = dados[i][0];
    let vencNum = 0;
    let dataFormatada = "";

    if (dataRaw instanceof Date) {
      vencNum = parseInt(Utilities.formatDate(dataRaw, "America/Sao_Paulo", "yyyyMMdd"));
      dataFormatada = Utilities.formatDate(dataRaw, "America/Sao_Paulo", "dd/MM/yyyy");
    } else if (typeof dataRaw === "string" && dataRaw.includes("/")) {
      let p = dataRaw.split("/");
      if(p.length === 3) {
         vencNum = parseInt(p[2].substring(0,4) + p[1].padStart(2,'0') + p[0].padStart(2,'0'));
         dataFormatada = dataRaw;
      }
    } else if (typeof dataRaw === "string" && dataRaw.includes("-")) {
       let p = dataRaw.split("-");
       if(p.length === 3) {
         vencNum = parseInt(p[0] + p[1] + p[2].substring(0,2));
         dataFormatada = `${p[2].substring(0,2)}/${p[1]}/${p[0]}`;
       }
    }

    if(vencNum >= limiteInicio && vencNum <= limiteFim) {
      // Separar Materiais do Frete lendo o JSON
      let matJson = dados[i][19] || "[]";
      let matCusto = 0;
      try {
        let mArr = JSON.parse(matJson);
        matCusto = mArr.reduce((acc, curr) => acc + (parseFloat(curr.valorTotal)||0), 0);
      } catch(e){}

      let outros = parseFloat(dados[i][13]) || 0;
      let frete = outros - matCusto;
      if (frete < 0) frete = 0;

      let maoDeObraBruta = parseFloat(dados[i][6]) || 0;
      let engenharia = parseFloat(dados[i][14]) || 0;

      relatorio.push({
        idVenda: "PROJ-" + (i + 1),
        cliente: String(dados[i][1]).trim(),
        data: dataFormatada,
        total: parseFloat(dados[i][2]) || 0,
        kit: parseFloat(dados[i][3]) || 0,
        mo: maoDeObraBruta + engenharia, // Junta Mão de Obra e Projeto para poupar espaço
        mat: matCusto,
        frete: frete,
        comissao: parseFloat(dados[i][7]) || 0,
        imposto: parseFloat(dados[i][5]) || 0,
        taxa: parseFloat(dados[i][8]) || 0,
        liquido: parseFloat(dados[i][9]) || 0
      });
    }
  }
  return { sucesso: true, dados: relatorio };
}

function obterDadosRelatorioRecebidosMes(inicioISO, fimISO) {
  try { 
    const ss = SpreadsheetApp.openById(getSpreadsheetId()); 
    const abaParcelas = ss.getSheetByName("Parcelas");
    const abaVendas = ss.getSheetByName("Vendas");

    const dadosParcelas = abaParcelas.getDataRange().getValues();
    const dadosVendas = abaVendas.getDataRange().getValues();
    
    const mapaClientes = {};
    for (let v = 1; v < dadosVendas.length; v++) {
      let idVenda = String(dadosVendas[v][0] || "").trim();
      let nomeCliente = String(dadosVendas[v][1] || "").trim();
      if (idVenda !== "") mapaClientes[idVenda] = nomeCliente;
    }

    let relatorio = [];
    let limiteInicio = parseInt(inicioISO.replace(/-/g, ""));
    let limiteFim = parseInt(fimISO.replace(/-/g, ""));

    for (let i = 1; i < dadosParcelas.length; i++) {
      let status = String(dadosParcelas[i][5] || "").toUpperCase().trim(); 
      let dataPgto = dadosParcelas[i][4]; 

      if (status === "PAGO" && dataPgto) {
        let pgtoNum = 0;
        let dataFormatada = "";

        if (dataPgto instanceof Date) {
          pgtoNum = parseInt(Utilities.formatDate(dataPgto, "America/Sao_Paulo", "yyyyMMdd"));
          dataFormatada = Utilities.formatDate(dataPgto, "America/Sao_Paulo", "dd/MM/yyyy");
        }
        else if (typeof dataPgto === "string" && dataPgto.includes("/")) {
          let partes = dataPgto.split("/"); 
          if (partes.length === 3) {
            pgtoNum = parseInt(partes[2].substring(0,4) + partes[1].padStart(2,'0') + partes[0].padStart(2,'0'));
            dataFormatada = dataPgto;
          }
        }

        // Filtra pela data de pagamento
        if (pgtoNum >= limiteInicio && pgtoNum <= limiteFim) {
          let idVendaPk = String(dadosParcelas[i][0] || "").trim(); 
          relatorio.push({
            dataPgto: String(dataFormatada),
            cliente: String(mapaClientes[idVendaPk] || "Não Identificado"), 
            idVenda: String(idVendaPk),
            parcela: String(dadosParcelas[i][1] || "0"), 
            valor: String(dadosParcelas[i][3] || "0")    
          });
        }
      }
    }
    
    // Formata o período de "2026-06-01 a 2026-06-30" para "01/06/2026 a 30/06/2026"
    let fInicio = inicioISO.split('-').reverse().join('/');
    let fFim = fimISO.split('-').reverse().join('/');
    let periodoStr = (fInicio === fFim) ? fInicio : `${fInicio} a ${fFim}`;

    return { sucesso: true, dados: relatorio, periodo: periodoStr };
    
  } catch (erro) {
    return { sucesso: false, mensagem: erro.message };
  }
}

function obterParametrosProjetos() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("ControleVersao");

    return {
      sucesso: true,
      comissao: parseFloat(aba.getRange("F7").getValue()) || 0,
      maquininha: parseFloat(aba.getRange("F9").getValue()) || 0,
      imposto: parseFloat(aba.getRange("F11").getValue()) || 0,
      custoAcima20k: parseFloat(aba.getRange("F13").getValue()) || 0,
      custoAbaixo20k: parseFloat(aba.getRange("F15").getValue()) || 0,
      custoDireto: parseFloat(aba.getRange("F17").getValue()) || 0,
      frete: parseFloat(aba.getRange("F19").getValue()) || 0,
      
      margemPadrao: parseFloat(aba.getRange("F21").getValue()) || 0,
      taxaPix: parseFloat(aba.getRange("F23").getValue()) || 0,
      taxaCartao6x: parseFloat(aba.getRange("F25").getValue()) || 0,
      taxaCartao12x: parseFloat(aba.getRange("F27").getValue()) || 0,
      taxaFinanciamento: parseFloat(aba.getRange("F29").getValue()) || 0,
      taxaCartao18x: parseFloat(aba.getRange("F31").getValue()) || 0,
      taxaCartao21x: parseFloat(aba.getRange("F33").getValue()) || 0,

      // NOVOS PARÂMETROS: VALOR DAS DIÁRIAS E ENGENHARIA (Células F35 a F43)
      valorEngenharia: parseFloat(aba.getRange("F35").getValue()) || 400,
      diariaEletricista: parseFloat(aba.getRange("F37").getValue()) || 150,
      diariaInstalador: parseFloat(aba.getRange("F39").getValue()) || 120,
      diariaPedreiro: parseFloat(aba.getRange("F41").getValue()) || 150,
      diariaAjudante: parseFloat(aba.getRange("F43").getValue()) || 80
    };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function salvarParametrosNoServidor(obj) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("ControleVersao");

    aba.getRange("F7").setValue(obj.comissao / 100);
    aba.getRange("F9").setValue(obj.taxaCartao12x / 100);
    aba.getRange("F11").setValue(obj.imposto / 100);
    aba.getRange("F17").setValue(obj.custoDireto / 100);
    aba.getRange("F13").setValue(obj.custoAcima20k);
    aba.getRange("F15").setValue(obj.custoAbaixo20k);
    aba.getRange("F19").setValue(obj.frete);

    aba.getRange("F21").setValue(obj.margemPadrao / 100);
    aba.getRange("F23").setValue(obj.taxaPix / 100);
    aba.getRange("F25").setValue(obj.taxaCartao6x / 100);
    aba.getRange("F27").setValue(obj.taxaCartao12x / 100);
    aba.getRange("F29").setValue(obj.taxaFinanciamento / 100);
    aba.getRange("F31").setValue(obj.taxaCartao18x / 100);
    aba.getRange("F33").setValue(obj.taxaCartao21x / 100);

    // SALVANDO OS VALORES DAS DIÁRIAS E ENGENHARIA
    if (obj.valorEngenharia !== undefined) aba.getRange("F35").setValue(obj.valorEngenharia);
    if (obj.diariaEletricista !== undefined) aba.getRange("F37").setValue(obj.diariaEletricista);
    if (obj.diariaInstalador !== undefined) aba.getRange("F39").setValue(obj.diariaInstalador);
    if (obj.diariaPedreiro !== undefined) aba.getRange("F41").setValue(obj.diariaPedreiro);
    if (obj.diariaAjudante !== undefined) aba.getRange("F43").setValue(obj.diariaAjudante);

    return { sucesso: true };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

/**
 * SCRIPT DE MIGRAÇÃO (RODAR APENAS UMA VEZ)
 * Recalcula todos os projetos antigos baseados nas novas regras da aba ControleVersao
 */
function corrigirProjetosEmMassa() {
  const ss = SpreadsheetApp.openById(getSpreadsheetId());
  const abaProjetos = ss.getSheetByName("Projetos");
  const abaControle = ss.getSheetByName("ControleVersao");

  // 1. Busca os parâmetros financeiros atuais
  const comissao = parseFloat(abaControle.getRange("F7").getValue()) || 0;
  const maquininha = parseFloat(abaControle.getRange("F9").getValue()) || 0;
  const imposto = parseFloat(abaControle.getRange("F11").getValue()) || 0;
  const custoMenor20k = parseFloat(abaControle.getRange("F13").getValue()) || 0;
  const custoMaior20k = parseFloat(abaControle.getRange("F15").getValue()) || 0;

  // 2. Pega todos os dados da aba Projetos de uma vez (muito mais rápido)
  const range = abaProjetos.getDataRange();
  const dados = range.getValues();

  // 3. Varre todas as linhas (ignorando o cabeçalho na linha 0)
  for (let i = 1; i < dados.length; i++) {
    // Lê as variáveis base que foram digitadas manualmente (Total, Kit e Entrada)
    let total = parseFloat(dados[i][2]) || 0;    // Coluna C (Índice 2)
    let kit = parseFloat(dados[i][3]) || 0;      // Coluna D (Índice 3)
    let entrada = parseFloat(dados[i][10]) || 0; // Coluna K (Índice 10)

    // Aplica a Matemática (As 6 Regras de Negócio)
    let servico = total > 0 ? (total - kit) : 0;
    let valorImposto = total * imposto;
    
    let outros = 0;
    if (kit > 0) {
      outros = (kit < 20000) ? custoMenor20k : custoMaior20k;
    }
    
    let valorComissao = total * comissao;
    let valorMaquininha = total * maquininha;
    
    let liquido = servico - valorImposto - outros - valorComissao - valorMaquininha;
    let residual = total - entrada;

    // 4. Substitui os valores antigos pelos calculados na memória
    dados[i][4] = servico;        // Coluna E (Valor Serviço)
    dados[i][5] = valorImposto;   // Coluna F (Impostos)
    dados[i][6] = outros;         // Coluna G (Outros Custos)
    dados[i][7] = valorComissao;  // Coluna H (Comissão)
    dados[i][8] = valorMaquininha;// Coluna I (Taxa Maquininha)
    dados[i][9] = liquido;        // Coluna J (Saldo Líquido)
    dados[i][11] = residual;      // Coluna L (Residual)
  }

  // 5. Despeja os dados corrigidos de volta na planilha de uma só vez!
  range.setValues(dados);
}

function excluirProjetoBackend(linha) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    // A aba no banco de dados continua a chamar-se "Projetos"
    const sheet = ss.getSheetByName("Projetos"); 
    
    // Apaga diretamente a linha exata sem precisar de procurar
    sheet.deleteRow(linha);
    
    return { sucesso: true };
  } catch (erro) {
    return { sucesso: false, mensagem: erro.toString() };
  }
}

function recuperarSenhaEmail(login) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const sheet = ss.getSheetByName("Usuarios");
    const dados = sheet.getDataRange().getValues();

    for (let i = 1; i < dados.length; i++) {
      if (dados[i][1] === login) {
        const nome = dados[i][0];
        const emailDestino = dados[i][5]; // Coluna F

        if (!emailDestino || emailDestino.trim() === "") {
          return { sucesso: false, mensagem: "Utilizador sem e-mail cadastrado. Fale com a gerência." };
        }

        // 1. Gera Senha Provisória Aleatória (6 dígitos)
        const senhaTemp = Math.floor(100000 + Math.random() * 900000).toString();
        const hashTemp = gerarHashSeguro(login, senhaTemp);

        // 2. Trava de Segurança no Banco de Dados
        sheet.getRange(i + 1, 3).setValue(hashTemp); // Substitui pela senha temporária
        sheet.getRange(i + 1, 5).setValue("SIM");    // Força a troca no primeiro acesso

        // 3. Disparo do E-mail
        const assunto = "Energia Solar Apresentação - Recuperação de Acesso";
        const corpo = `Olá, ${nome}.\n\nA sua senha provisória foi gerada com sucesso: ${senhaTemp}\n\nAo acessar o sistema com esta credencial, você será redirecionado para cadastrar uma nova senha definitiva e exclusiva.\n\nEquipe MAJB Sistemas.`;

        MailApp.sendEmail(emailDestino, assunto, corpo);

        return { sucesso: true, mensagem: "Senha provisória enviada para o seu e-mail!" };
      }
    }
    return { sucesso: false, mensagem: "Utilizador não encontrado no sistema." };
  } catch (e) {
    return { sucesso: false, mensagem: "Erro no servidor de e-mail: " + e.message };
  }
}

/**
 * ============================================================================
 * MÓDULO KANBAN / TRELLO (COM GESTÃO DE DOCUMENTOS NO GOOGLE DRIVE)
 * ============================================================================
 */

// Cria ou busca a pasta oficial de anexos no Google Drive automaticamente
function obterPastaAnexosKanban() {
  const nomePasta = "MAJB_CRM_Anexos_Kanban";
  const pastas = DriveApp.getFoldersByName(nomePasta);
  let pasta;
  if (pastas.hasNext()) {
    pasta = pastas.next();
  } else {
    pasta = DriveApp.createFolder(nomePasta);
  }
  
  // Libera visualização via link para não pedir login da conta Google
  pasta.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return pasta;
}

function obterQuadrosKanban() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    let aba = ss.getSheetByName("QuadrosKanban");
    if (!aba) {
      aba = ss.insertSheet("QuadrosKanban");
      aba.appendRow(["Nome do Quadro"]);
      aba.appendRow(["OBRAS & PROJETOS"]);
      aba.appendRow(["AGENDA"]);
      aba.appendRow(["PÓS-VENDA"]);
      aba.appendRow(["GERAL"]);
    }
    const dados = aba.getDataRange().getValues();
    const quadros = [];
    for (let i = 1; i < dados.length; i++) {
      if (dados[i][0]) quadros.push(String(dados[i][0]).toUpperCase().trim());
    }
    return { sucesso: true, dados: quadros };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function salvarQuadrosKanban(listaQuadros) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    let aba = ss.getSheetByName("QuadrosKanban");
    if (!aba) aba = ss.insertSheet("QuadrosKanban");

    aba.clear();
    aba.appendRow(["Nome do Quadro"]);
    listaQuadros.forEach(q => {
      if (q.trim() !== "") aba.appendRow([q.toUpperCase().trim()]);
    });
    return { sucesso: true, mensagem: "Quadros atualizados com sucesso!" };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function obterTarefas() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    
    // 1. GERENCIAMENTO DINÂMICO DE STATUS
    let abaStatus = ss.getSheetByName("StatusTarefas");
    let colunasKanban = ["A FAZER", "EM ANDAMENTO", "CONCLUÍDO"];
    
    if (!abaStatus) {
      abaStatus = ss.insertSheet("StatusTarefas");
      abaStatus.appendRow(["Nome do Status"]);
      abaStatus.appendRow(["A FAZER"]);
      abaStatus.appendRow(["EM ANDAMENTO"]);
      abaStatus.appendRow(["CONCLUÍDO"]);
    } else {
      const stData = abaStatus.getDataRange().getValues();
      if (stData.length > 1) {
        colunasKanban = [];
        for (let i = 1; i < stData.length; i++) {
          if (stData[i][0]) colunasKanban.push(String(stData[i][0]).toUpperCase().trim());
        }
      }
    }

    const abaTarefas = ss.getSheetByName("Tarefas");
    if (!abaTarefas) return { sucesso: false, mensagem: "Aba 'Tarefas' não encontrada." };

    const dados = abaTarefas.getDataRange().getValues();
    dados.shift(); // Remove cabeçalho

    const lista = dados.map((r, index) => {
      let dataSegura = "";
      if (r[4]) {
        if (r[4] instanceof Date) {
          dataSegura = Utilities.formatDate(r[4], "America/Sao_Paulo", "dd/MM/yyyy");
        } else {
          dataSegura = String(r[4]);
        }
      }

      let statusAtual = String(r[3] || colunasKanban[0]).toUpperCase().trim();
      if (!colunasKanban.includes(statusAtual)) statusAtual = colunasKanban[0];

      let listaAnexos = [];
      if (r[5]) {
        try { listaAnexos = JSON.parse(r[5]); } catch (err) { listaAnexos = []; }
      }

      return {
        linha: index + 2,
        id: r[0],
        titulo: r[1],
        descricao: r[2],
        status: statusAtual,
        data: dataSegura,
        anexos: listaAnexos,
        // NOVO: Lê a qual Quadro a tarefa pertence (Coluna G / Índice 6)
        quadro: String(r[6] || "GERAL").toUpperCase().trim()
      };
    });

    return { sucesso: true, dados: lista, colunas: colunasKanban };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function salvarTarefaNoServidor(obj) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Tarefas");
    const dataHoje = new Date().toLocaleDateString('pt-BR');
    const idUnico = "TK-" + new Date().getTime().toString().slice(-6);
    
    // O quadro escolhido (se vier vazio, vai para GERAL)
    const quadroDestino = String(obj.quadro || "GERAL").toUpperCase().trim();

    let novoAnexo = null;
    if (obj.arquivo && obj.arquivo.base64) {
      const pasta = obterPastaAnexosKanban();
      const bytes = Utilities.base64Decode(obj.arquivo.base64);
      const blob = Utilities.newBlob(bytes, obj.arquivo.mimeType, obj.arquivo.nome);
      const file = pasta.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      novoAnexo = { id: file.getId(), nome: obj.arquivo.nome, url: file.getUrl(), data: dataHoje };
    }

    if (obj.linha) {
      aba.getRange(obj.linha, 2).setValue(obj.titulo);
      aba.getRange(obj.linha, 3).setValue(obj.descricao);
      // NOVO: Salva a atualização do Quadro na Coluna G
      aba.getRange(obj.linha, 7).setValue(quadroDestino);

      if (novoAnexo) {
        let anexosAtuais = [];
        const rawAnexos = aba.getRange(obj.linha, 6).getValue();
        if (rawAnexos) {
          try { anexosAtuais = JSON.parse(rawAnexos); } catch (e) { anexosAtuais = []; }
        }
        anexosAtuais.push(novoAnexo);
        aba.getRange(obj.linha, 6).setValue(JSON.stringify(anexosAtuais));
      }
    } else {
      let primeiroStatus = "A FAZER";
      const abaStatus = ss.getSheetByName("StatusTarefas");
      if (abaStatus && abaStatus.getLastRow() > 1) {
        primeiroStatus = String(abaStatus.getRange("A2").getValue()).toUpperCase().trim();
      }
      const anexosIniciais = novoAnexo ? JSON.stringify([novoAnexo]) : "";
      
      // NOVO: Adicionado o quadroDestino na 7ª posição do Array
      aba.appendRow([idUnico, obj.titulo, obj.descricao, primeiroStatus, dataHoje, anexosIniciais, quadroDestino]);
    }
    return { sucesso: true };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function removerAnexoTarefaBackend(linha, indiceAnexo) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Tarefas");
    const rawAnexos = aba.getRange(linha, 6).getValue();
    if (!rawAnexos) return { sucesso: true };

    let anexosAtuais = JSON.parse(rawAnexos);
    const removido = anexosAtuais.splice(indiceAnexo, 1)[0];

    // Move o arquivo para a lixeira do Drive por organização
    if (removido && removido.id) {
      try { DriveApp.getFileById(removido.id).setTrashed(true); } catch (err) {}
    }

    aba.getRange(linha, 6).setValue(anexosAtuais.length > 0 ? JSON.stringify(anexosAtuais) : "");
    return { sucesso: true, anexos: anexosAtuais };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function salvarStatusTarefas(listaStatus) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaStatus = ss.getSheetByName("StatusTarefas");
    if (!abaStatus) return { sucesso: false, mensagem: "Aba de Status não encontrada." };

    abaStatus.clear();
    abaStatus.appendRow(["Nome do Status"]);
    listaStatus.forEach(st => {
      if(st.trim() !== "") abaStatus.appendRow([st.toUpperCase().trim()]);
    });
    return { sucesso: true };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function atualizarStatusTarefa(linha, novoStatus) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Tarefas");
    aba.getRange(linha, 4).setValue(novoStatus);
    return { sucesso: true };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function excluirTarefaBackend(linha) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Tarefas");
    aba.deleteRow(linha);
    return { sucesso: true };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}
/**
 * ============================================================================
 * MÓDULO DE NOVOS RELATÓRIOS (SALDO TOTAL, MÊS ATUAL E PERÍODO) - DEFINITIVO
 * ============================================================================
 */

function obterRelatorioSaldoTotal() {
  const ss = SpreadsheetApp.openById(getSpreadsheetId());
  const abaVendas = ss.getSheetByName("Vendas");
  const abaParcelas = ss.getSheetByName("Parcelas");

  const dadosVendas = abaVendas.getDataRange().getValues();
  const dadosParcelas = abaParcelas.getDataRange().getValues();

  // 1. Mapeia os dados base das vendas (Cliente e Data)
  const mapaVendas = {};
  for (let v = 1; v < dadosVendas.length; v++) {
    let idVenda = String(dadosVendas[v][0]).trim();
    let dataRaw = dadosVendas[v][2];
    let dataSegura = (dataRaw instanceof Date) ? Utilities.formatDate(dataRaw, "America/Sao_Paulo", "dd/MM/yyyy") : String(dataRaw);
    mapaVendas[idVenda] = {
      cliente: String(dadosVendas[v][1]).trim(), // <--- O ERRO ESTAVA AQUI (Faltava a palavra Vendas)
      data: dataSegura
    };
  }

  // 2. Soma EXATAMENTE as parcelas em aberto (Para bater 100% com o Dashboard)
  const dividas = {};
  for (let p = 1; p < dadosParcelas.length; p++) {
    let idVenda = String(dadosParcelas[p][0]).trim();
    let status = String(dadosParcelas[p][5] || "").toUpperCase().trim();
    let val = parseFloat(dadosParcelas[p][3]) || 0;

    if (status !== "PAGO" && status !== "") {
      if (!dividas[idVenda]) dividas[idVenda] = 0;
      dividas[idVenda] += val;
    }
  }

  // 3. Monta o relatório final
  let relatorio = [];
  for (let id in dividas) {
    let saldo = Math.round(dividas[id] * 100) / 100; // Evita dízimas do Javascript
    if (saldo > 0) {
      relatorio.push({
        idVenda: id,
        cliente: mapaVendas[id] ? mapaVendas[id].cliente : "NÃO IDENTIFICADO",
        data: mapaVendas[id] ? mapaVendas[id].data : "---",
        valor: saldo
      });
    }
  }

  // Ordena do maior devedor para o menor
  relatorio.sort((a, b) => b.valor - a.valor);
  return { sucesso: true, dados: relatorio };
}

function obterRelatorioVendasMesAtual() {
  const ss = SpreadsheetApp.openById(getSpreadsheetId());
  const abaProjetos = ss.getSheetByName("Projetos"); // <-- MUDANÇA AQUI
  const dados = abaProjetos.getDataRange().getValues();

  const hoje = new Date();
  const mesAtual = hoje.getMonth();
  const anoAtual = hoje.getFullYear();

  let relatorio = [];
  for (let i = 1; i < dados.length; i++) {
    let dataRaw = dados[i][0]; // Coluna A (Data) no Projetos
    let d = new Date(dataRaw);

    if (!isNaN(d.getTime()) && d.getMonth() === mesAtual && d.getFullYear() === anoAtual) {
      relatorio.push({
        idVenda: "PROJ-" + (i + 1), // Identificador visual
        cliente: String(dados[i][1]).trim(), // Coluna B (Cliente)
        data: Utilities.formatDate(d, "America/Sao_Paulo", "dd/MM/yyyy"),
        valor: parseFloat(dados[i][2]) || 0 // Coluna C (Valor Total Contrato)
      });
    }
  }
  relatorio.reverse(); // Mostra as mais recentes primeiro
  return { sucesso: true, dados: relatorio };
}

function obterDadosRelatorioVendasPeriodo(inicioISO, fimISO) {
  const ss = SpreadsheetApp.openById(getSpreadsheetId()); // Use a sua função habitual para chamar o ID
  const abaProjetos = ss.getSheetByName("Projetos");
  const dados = abaProjetos.getDataRange().getValues();

  let limiteInicio = parseInt(inicioISO.replace(/-/g, ""));
  let limiteFim = parseInt(fimISO.replace(/-/g, ""));

  // ===============================================================
  // NOVO HELPER: "Aspirador" que remove os R$, espaços e pontos do Sheets 
  // para garantir que o PDF recebe números puros!
  // ===============================================================
  const extrairNum = (v) => {
    if (typeof v === 'number') return v;
    if (!v) return 0;
    // Tira R$, espaços, pontos e troca vírgula por ponto decimal
    const limpo = String(v).replace(/[R$\s\.]/g, '').replace(',', '.');
    return parseFloat(limpo) || 0;
  };

  let relatorio = [];
  for(let i = 1; i < dados.length; i++) {
    let dataRaw = dados[i][0];
    let vencNum = 0;
    let dataFormatada = "";

    if (dataRaw instanceof Date) {
      vencNum = parseInt(Utilities.formatDate(dataRaw, "America/Sao_Paulo", "yyyyMMdd"));
      dataFormatada = Utilities.formatDate(dataRaw, "America/Sao_Paulo", "dd/MM/yyyy");
    } else if (typeof dataRaw === "string" && dataRaw.includes("/")) {
      let p = dataRaw.split("/");
      if(p.length === 3) {
         vencNum = parseInt(p[2].substring(0,4) + p[1].padStart(2,'0') + p[0].padStart(2,'0'));
         dataFormatada = dataRaw;
      }
    } else if (typeof dataRaw === "string" && dataRaw.includes("-")) {
       let p = dataRaw.split("-");
       if(p.length === 3) {
         vencNum = parseInt(p[0] + p[1] + p[2].substring(0,2));
         dataFormatada = `${p[2].substring(0,2)}/${p[1]}/${p[0]}`;
       }
    }

    if(vencNum >= limiteInicio && vencNum <= limiteFim) {
      // Separar Materiais do Frete lendo o JSON (Isto já estava em número limpo, não muda)
      let matJson = dados[i][19] || "[]";
      let matCusto = 0;
      try {
        let mArr = JSON.parse(matJson);
        matCusto = mArr.reduce((acc, curr) => acc + (parseFloat(curr.valorTotal)||0), 0);
      } catch(e){}

      let outros = extrairNum(dados[i][13]);
      let frete = outros - matCusto;
      if (frete < 0) frete = 0;

      let maoDeObraBruta = extrairNum(dados[i][6]);
      let engenharia = extrairNum(dados[i][14]);

      // AQUI É ONDE A MAGIA ACONTECE: Tudo passa pelo filtro "extrairNum"
      relatorio.push({
        idVenda: "PROJ-" + (i + 1),
        cliente: String(dados[i][1]).trim(),
        data: dataFormatada,
        total: extrairNum(dados[i][2]),
        kit: extrairNum(dados[i][3]),
        mo: maoDeObraBruta + engenharia, // Junta Mão de Obra e Projeto para poupar espaço visual
        mat: matCusto,
        frete: frete,
        comissao: extrairNum(dados[i][7]),
        imposto: extrairNum(dados[i][5]),
        taxa: extrairNum(dados[i][8]),
        liquido: extrairNum(dados[i][9])
      });
    }
  }
  return { sucesso: true, dados: relatorio };
}

function obterRelatorioPagamentosCliente(nomeClienteBusca) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaVendas = ss.getSheetByName("Vendas");
    const abaParcelas = ss.getSheetByName("Parcelas");

    const dadosVendas = abaVendas.getDataRange().getValues();
    const dadosParcelas = abaParcelas.getDataRange().getValues();

    // 1. Encontrar todos os IDs de Venda desse cliente
    const idsDoCliente = [];
    const nomeUpper = String(nomeClienteBusca).toUpperCase().trim();

    for (let v = 1; v < dadosVendas.length; v++) {
      let nomeNaPlanilha = String(dadosVendas[v][1]).toUpperCase().trim();
      if (nomeNaPlanilha === nomeUpper) {
        idsDoCliente.push(String(dadosVendas[v][0]).trim());
      }
    }

    if (idsDoCliente.length === 0) {
      return { sucesso: true, dados: [], mensagem: "Nenhuma venda encontrada para este cliente." };
    }

    // 2. Buscar as parcelas vinculadas a esses IDs
    let relatorio = [];
    for (let p = 1; p < dadosParcelas.length; p++) {
      let idVendaFk = String(dadosParcelas[p][0]).trim();

      if (idsDoCliente.includes(idVendaFk)) {
        let numParcela = dadosParcelas[p][1];
        let vencRaw = dadosParcelas[p][2];
        let valor = parseFloat(dadosParcelas[p][3]) || 0;
        let pgtoRaw = dadosParcelas[p][4];
        let status = String(dadosParcelas[p][5]).toUpperCase().trim();

        let vencSeguro = (vencRaw instanceof Date) ? Utilities.formatDate(vencRaw, "America/Sao_Paulo", "dd/MM/yyyy") : String(vencRaw);
        let pgtoSeguro = (pgtoRaw instanceof Date) ? Utilities.formatDate(pgtoRaw, "America/Sao_Paulo", "dd/MM/yyyy") : String(pgtoRaw || "---");

        relatorio.push({
          idVenda: idVendaFk,
          parcela: numParcela,
          vencimento: vencSeguro,
          pagamento: status === "PAGO" ? pgtoSeguro : "---",
          valor: valor,
          status: status
        });
      }
    }

    return { sucesso: true, dados: relatorio };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

/**
 * ============================================================================
 * MÓDULO DE ESTOQUE E CATÁLOGO DE MATERIAIS (ALMOXARIFADO)
 * ============================================================================
 */

function inicializarAbaEstoque(ss) {
  let aba = ss.getSheetByName("Estoque");
  if (!aba) {
    aba = ss.insertSheet("Estoque");
    // Estrutura: A: ID | B: Descrição | C: Unidade | D: Custo Unitário (R$) | E: Qtd em Estoque | F: Estoque Mínimo
    aba.appendRow(["ID", "Descrição do Material", "Unidade", "Custo Unitário", "Estoque Atual", "Estoque Mínimo"]);
    
    // Itens iniciais padrão (incluindo o Cabo 4mm pedido pelo Renan)
    const iniciais = [
      ["MAT-001", "CABO SOLAR 6MM PRETO (METRO)", "METRO", 5.50, 500, 100],
      ["MAT-002", "CABO SOLAR 6MM VERMELHO (METRO)", "METRO", 5.50, 500, 100],
      ["MAT-003", "CABO SOLAR 4MM PRETO (METRO)", "METRO", 4.20, 500, 100],
      ["MAT-004", "CABO SOLAR 4MM VERMELHO (METRO)", "METRO", 4.20, 500, 100],
      ["MAT-005", "DISJUNTOR CC 32A", "UNID", 85.00, 20, 5],
      ["MAT-006", "DISJUNTOR CA 40A", "UNID", 45.00, 20, 5],
      ["MAT-007", "QUADRO DE DISTRIBUIÇÃO 8 DISJUNTORES", "UNID", 65.00, 15, 3],
      ["MAT-008", "CONECTOR MC4 (PAR)", "PAR", 12.00, 100, 20],
      ["MAT-009", "ESTRUTURA TELHADO COLONIAL (KIT 4 MÓDULOS)", "KIT", 380.00, 10, 2],
      ["MAT-010", "ELETRODUTO CORRUGADO 3/4 (METRO)", "METRO", 3.50, 200, 50],
      ["MAT-011", "PRESILHA / ABRAÇADEIRA NYLON", "UNID", 0.50, 1000, 200]
    ];
    aba.getRange(2, 1, iniciais.length, 6).setValues(iniciais);
  }
  return aba;
}

function obterCatalogoMateriais() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = inicializarAbaEstoque(ss);
    const dados = aba.getDataRange().getValues();
    dados.shift(); // Remove cabeçalho

    const lista = dados.map((r, i) => ({
      linha: i + 2,
      id: String(r[0] || ""),
      descricao: String(r[1] || "").toUpperCase().trim(),
      unidade: String(r[2] || "UNID").toUpperCase().trim(),
      valorUnitario: parseFloat(r[3]) || 0,
      estoqueAtual: parseFloat(r[4]) || 0,
      estoqueMinimo: parseFloat(r[5]) || 0
    }));

    return { sucesso: true, dados: lista };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function salvarMaterialEstoque(obj) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = inicializarAbaEstoque(ss);
    const dados = aba.getDataRange().getValues();

    let linhaDestino = -1;
    let idFinal = obj.id;

    if (idFinal && idFinal.trim() !== "") {
      for (let i = 1; i < dados.length; i++) {
        if (String(dados[i][0]).trim() === String(idFinal).trim()) {
          linhaDestino = i + 1;
          break;
        }
      }
    } else {
      // Gera próximo ID automático (MAT-012, etc.)
      let maiorNum = 0;
      for (let i = 1; i < dados.length; i++) {
        let num = parseInt(String(dados[i][0]).replace(/\D/g, ""), 10);
        if (!isNaN(num) && num > maiorNum) maiorNum = num;
      }
      idFinal = "MAT-" + String(maiorNum + 1).padStart(3, "0");
    }

    const descUpper = String(obj.descricao || "").toUpperCase().trim();
    const unidUpper = String(obj.unidade || "UNID").toUpperCase().trim();
    const valorUnit = parseFloat(obj.valorUnitario) || 0;
    const qtdInput = parseFloat(obj.quantidade) || 0;
    const estMin = parseFloat(obj.estoqueMinimo) || 0;

    if (linhaDestino !== -1) {
      let estoqueAntigo = parseFloat(dados[linhaDestino - 1][4]) || 0;
      // Se marcou "Somar Entrada de Compra", soma ao saldo existente; senão, ajusta o saldo total
      let novoEstoque = obj.somarEntrada ? (estoqueAntigo + qtdInput) : qtdInput;

      aba.getRange(linhaDestino, 1, 1, 6).setValues([[
        idFinal, descUpper, unidUpper, valorUnit, novoEstoque, estMin
      ]]);
      return { sucesso: true, mensagem: "Material e estoque atualizados!" };
    } else {
      aba.appendRow([idFinal, descUpper, unidUpper, valorUnit, qtdInput, estMin]);
      return { sucesso: true, mensagem: "Novo material cadastrado no estoque!" };
    }
  } catch (e) {
    return { sucesso: false, mensagem: "Erro ao salvar material: " + e.message };
  }
}

function excluirMaterialEstoque(idMaterial) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Estoque");
    if (!aba) return { sucesso: false, mensagem: "Aba Estoque não encontrada." };

    const dados = aba.getDataRange().getValues();
    for (let i = 1; i < dados.length; i++) {
      if (String(dados[i][0]).trim() === String(idMaterial).trim()) {
        aba.deleteRow(i + 1);
        return { sucesso: true, mensagem: "Material removido do catálogo!" };
      }
    }
    return { sucesso: false, mensagem: "Material não encontrado." };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function registrarCompraEstoque(compraObj) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaEstoque = inicializarAbaEstoque(ss);
    
    // Cria a aba de Histórico de Compras se ainda não existir
    let abaCompras = ss.getSheetByName("Compras_Estoque");
    if (!abaCompras) {
      abaCompras = ss.insertSheet("Compras_Estoque");
      abaCompras.appendRow(["ID Compra", "Data", "Fornecedor / NF", "Material", "Qtd Comprada", "Custo Unitário (R$)", "Total Item (R$)"]);
    }

    const dadosEstoque = abaEstoque.getDataRange().getValues();
    const idCompra = "CMP-" + new Date().getTime().toString().slice(-6);
    
    let dataFormatada = compraObj.data;
    if (compraObj.data && compraObj.data.includes("-")) {
      dataFormatada = compraObj.data.split("-").reverse().join("/");
    }

    const itens = compraObj.itens || [];
    let itensAtualizados = 0;

    itens.forEach(item => {
      const descProcurada = String(item.descricao || "").toUpperCase().trim();
      const qtdComprada = parseFloat(item.quantidade) || 0;
      const custoUnit = parseFloat(item.valorUnitario) || 0;
      const totalItem = parseFloat(item.valorTotal) || (qtdComprada * custoUnit);

      if (descProcurada !== "" && qtdComprada > 0) {
        // 1. Regista no Histórico de Compras (Compras_Estoque)
        abaCompras.appendRow([
          idCompra,
          dataFormatada,
          String(compraObj.fornecedor || "COMPRA AVULSA").toUpperCase().trim(),
          descProcurada,
          qtdComprada,
          custoUnit,
          totalItem
        ]);

        // 2. Procura no Catálogo (Estoque) para somar o saldo e atualizar o preço unitário
        let achouNoEstoque = false;
        for (let i = 1; i < dadosEstoque.length; i++) {
          let descNaPlanilha = String(dadosEstoque[i][1] || "").toUpperCase().trim();
          if (descNaPlanilha === descProcurada) {
            let saldoAtual = parseFloat(dadosEstoque[i][4]) || 0;
            let novoSaldo = saldoAtual + qtdComprada;

            // Atualiza a memória local caso a mesma nota tenha o mesmo item duas vezes
            dadosEstoque[i][4] = novoSaldo;
            abaEstoque.getRange(i + 1, 5).setValue(novoSaldo); // Coluna E: Novo Saldo

            // Se informou custo unitário novo, atualiza o preço no catálogo
            if (custoUnit > 0) {
              dadosEstoque[i][3] = custoUnit;
              abaEstoque.getRange(i + 1, 4).setValue(custoUnit); // Coluna D: Custo Unitário
            }
            achouNoEstoque = true;
            itensAtualizados++;
            break;
          }
        }

        // 3. Se digitou um material novo que ainda não existia no catálogo, cria automaticamente!
        if (!achouNoEstoque) {
          let novoNum = dadosEstoque.length;
          let novoId = "MAT-" + String(novoNum).padStart(3, "0");
          const novaLinha = [novoId, descProcurada, "UNID", custoUnit, qtdComprada, 5];
          abaEstoque.appendRow(novaLinha);
          dadosEstoque.push(novaLinha);
          itensAtualizados++;
        }
      }
    });

    return {
      sucesso: true,
      mensagem: `Compra registada! ${itensAtualizados} material(is) somado(s) ao estoque.`
    };
  } catch (e) {
    return { sucesso: false, mensagem: "Erro ao lançar compra: " + e.message };
  }
}

function obterHistoricoCompras() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Compras_Estoque");
    if (!aba) return { sucesso: true, dados: [] };

    const dados = aba.getDataRange().getValues();
    dados.shift(); // Remove cabeçalho

    const lista = dados.map(r => {
      let dataStr = r[1];
      if (dataStr instanceof Date) {
        dataStr = Utilities.formatDate(dataStr, "America/Sao_Paulo", "dd/MM/yyyy");
      }
      return {
        idCompra: String(r[0] || ""),
        data: String(dataStr || ""),
        fornecedor: String(r[2] || ""),
        material: String(r[3] || ""),
        quantidade: parseFloat(r[4]) || 0,
        valorUnitario: parseFloat(r[5]) || 0,
        valorTotal: parseFloat(r[6]) || 0
      };
    }).reverse(); // Mostra as compras mais recentes primeiro

    return { sucesso: true, dados: lista };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

/**
 * ============================================================================
 * MÓDULO DE EXECUÇÃO DE OBRA (CUSTOS BLINDADOS - SEM DADOS FINANCEIROS)
 * ============================================================================
 */

function obterProjetosParaExecucao() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const aba = ss.getSheetByName("Projetos");
    if (!aba) return { sucesso: false, mensagem: "Aba Projetos não encontrada." };

    const dados = aba.getDataRange().getValues();
    dados.shift(); // Remove cabeçalho

    const lista = dados.map((r, index) => {
      let dataBR = "---";
      if (r[0]) {
        let d = new Date(r[0]);
        if (!isNaN(d.getTime())) {
          d.setMinutes(d.getMinutes() + d.getTimezoneOffset());
          dataBR = d.toLocaleDateString("pt-BR");
        }
      }

      // Retorna APENAS dados operacionais (zero informação sensível)
      return {
        linha: index + 2,
        dataBR: dataBR,
        cliente: r[1] || "",
        status: r[12] || "AGUARDANDO KIT",
        engenharia: parseFloat(r[14]) || 0,
        materiaisJson: r[19] || "[]",
        equipeJson: r[20] || "{}",
      };
    });

    return { sucesso: true, dados: lista.reverse() };
  } catch (e) {
    return { sucesso: false, mensagem: e.message };
  }
}

function salvarCustosExecucao(obj) {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const abaProjetos = ss.getSheetByName("Projetos");
    const abaEstoque = ss.getSheetByName("Estoque");

    if (!abaProjetos || !obj.linha) {
      return { sucesso: false, mensagem: "Projeto não identificado." };
    }

    const linhaNum = parseInt(obj.linha, 10);
    const linhaAtual = abaProjetos.getRange(linhaNum, 1, 1, 21).getValues()[0];

    // Lê os materiais antigos para fazer o ajuste inteligente de estoque
    let materiaisAntigos = [];
    if (linhaAtual[19] && linhaAtual[19] !== "[]") {
      try {
        materiaisAntigos = JSON.parse(linhaAtual[19]);
      } catch (e) {
        materiaisAntigos = [];
      }
    }

    // Valores financeiros já gravados no servidor (nunca expostos à tela)
    const total = parseFloat(linhaAtual[2]) || 0;
    const kit = parseFloat(linhaAtual[3]) || 0;
    const impostos = parseFloat(linhaAtual[5]) || 0;
    const comissao = parseFloat(linhaAtual[7]) || 0;
    const maquininha = parseFloat(linhaAtual[8]) || 0;

    // Novos custos operacionais vindos da tela de Execução
    const engenharia = parseFloat(obj.engenharia) || 0;
    const eletricista = parseFloat(obj.eletricista) || 0;
    const instalador = parseFloat(obj.instaladorDetalhe) || 0;
    const pedreiro = parseFloat(obj.pedreiro) || 0;
    const ajudante = parseFloat(obj.ajudante) || 0;
    const maoDeObra = eletricista + instalador + pedreiro + ajudante;
    const outros = parseFloat(obj.outros) || 0; // Materiais + Frete

    // Recalcula o Lucro Líquido com segurança no servidor
    const novoLiquido =
      total - kit - engenharia - maoDeObra - outros - impostos - comissao - maquininha;

    // Atualiza apenas as colunas de execução e o lucro recalculado
    abaProjetos.getRange(linhaNum, 7).setValue(maoDeObra);        // Col G: Mão de Obra
    abaProjetos.getRange(linhaNum, 10).setValue(novoLiquido);     // Col J: Saldo Líquido
    abaProjetos.getRange(linhaNum, 14).setValue(outros);          // Col N: Outros (Mat + Frete)
    abaProjetos.getRange(linhaNum, 15).setValue(engenharia);      // Col O: Engenharia
    abaProjetos.getRange(linhaNum, 16).setValue(eletricista);     // Col P: Eletricista
    abaProjetos.getRange(linhaNum, 17).setValue(instalador);      // Col Q: Instalador
    abaProjetos.getRange(linhaNum, 18).setValue(pedreiro);        // Col R: Pedreiro
    abaProjetos.getRange(linhaNum, 19).setValue(ajudante);        // Col S: Ajudante
    abaProjetos.getRange(linhaNum, 20).setValue(obj.materiaisJson || "[]"); // Col T
    abaProjetos.getRange(linhaNum, 21).setValue(obj.equipeJson || "{}");    // Col U

    // Baixa inteligente de estoque (Antigo vs Novo)
    if (abaEstoque) {
      let materiaisNovos = [];
      if (obj.materiaisJson && obj.materiaisJson !== "[]") {
        try {
          materiaisNovos = JSON.parse(obj.materiaisJson);
        } catch (e) {
          materiaisNovos = [];
        }
      }

      const mapaDiferencas = {};
      materiaisAntigos.forEach((m) => {
        const desc = String(m.descricao).toUpperCase().trim();
        mapaDiferencas[desc] = (mapaDiferencas[desc] || 0) - (parseFloat(m.quantidade) || 0);
      });
      materiaisNovos.forEach((m) => {
        const desc = String(m.descricao).toUpperCase().trim();
        mapaDiferencas[desc] = (mapaDiferencas[desc] || 0) + (parseFloat(m.quantidade) || 0);
      });

      const dadosEstoque = abaEstoque.getDataRange().getValues();
      for (let desc in mapaDiferencas) {
        const diferenca = mapaDiferencas[desc];
        if (diferenca !== 0) {
          for (let i = 1; i < dadosEstoque.length; i++) {
            const descEstoque = String(dadosEstoque[i][1] || "").toUpperCase().trim();
            if (descEstoque === desc) {
              const novoSaldo = (parseFloat(dadosEstoque[i][4]) || 0) - diferenca;
              abaEstoque.getRange(i + 1, 5).setValue(novoSaldo);
              dadosEstoque[i][4] = novoSaldo;
              break;
            }
          }
        }
      }
    }

    return { sucesso: true, mensagem: "Custos de execução salvos com sucesso!" };
  } catch (e) {
    return { sucesso: false, mensagem: "Erro ao salvar execução: " + e.message };
  }
}


// 26-11-25 1935 Editar uma Baixa