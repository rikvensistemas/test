import type { SegmentId } from "../../utils/segments";

/**
 * Textos da página inicial, separados por sistema. A página escolhe o bloco
 * do sistema que a pessoa clicou — assim cada visitante lê só o que é dele.
 * Só descreve o que o sistema realmente faz.
 */

export interface JourneyStage {
  label: string;
  title: string;
  note: string;
  /** Números ilustrativos naquele momento (quatro indicadores). */
  counts: [number, number, number, number];
}

export interface Journey {
  /** Título pequeno no topo do quadro. */
  heading: string;
  ariaLabel: string;
  /** Etiqueta que desliza pelo trilho. */
  tag: string;
  countLabels: [string, string, string, string];
  stages: JourneyStage[];
  footnote: string;
}

export interface SegmentContent {
  /** Título da seção de detalhes. */
  headline: string;
  /** Parágrafos explicando o problema que o sistema resolve. */
  intro: string[];
  journey: Journey;
  flowTitle: string;
  flowLead: string;
  flow: { title: string; text: string; where: string }[];
  modules: { name: string; text: string }[];
  faq: { q: string; a: string }[];
  /** Passos da chamada final. */
  steps: [string, string, string];
}

/** Perguntas que valem para qualquer sistema. */
export const COMMON_FAQ: { q: string; a: string }[] = [
  {
    q: "Os dados da minha empresa ficam misturados com os de outras?",
    a: "Não. Cada painel tem o seu próprio espaço no banco de dados. O que uma empresa cadastra nunca aparece no painel de outra, e as regras do banco bloqueiam esse acesso no servidor.",
  },
  {
    q: "Quem administra o painel?",
    a: "Você. A conta criada no teste já é administradora: cria funcionários, define o que cada um acessa, muda o nome do painel e a cor, e edita os dados da empresa.",
  },
  {
    q: "Preciso instalar alguma coisa?",
    a: "Não. O sistema roda no navegador, no computador ou no celular, e você entra com o código da empresa, seu usuário e sua senha.",
  },
];

export const CONTENT: Record<SegmentId, SegmentContent> = {
  /* ------------------------------------------------------------------ */
  locacao: {
    headline: "Alugar é a parte fácil. Operar a locação todo dia é o que cansa.",
    intro: [
      "O contrato e o pagamento todo mundo resolve. O difícil é saber, em qualquer manhã, o que está reservado, o que sai hoje, o que volta, o que está na lavanderia e o que ainda pode ser prometido para a próxima data.",
      "O sistema de locação organiza a logística interna do orçamento à devolução, com uma única fonte de informação para a equipe inteira. Quando o status de um pedido muda, o estoque, a agenda e o financeiro acompanham.",
    ],
    journey: {
      heading: "Caminho de uma peça",
      ariaLabel: "Exemplo do caminho de uma peça dentro da locadora",
      tag: "Peça nº 0142",
      countLabels: ["Disponíveis", "Reservadas", "Em uso", "Em revisão"],
      footnote: "Depois da revisão, a peça volta ao estoque e pode ser reservada de novo.",
      stages: [
        { label: "Reserva", title: "Reservada para 14 de março", note: "O sistema confere as datas e avisa se outro pedido já usa a peça no mesmo período.", counts: [17, 5, 6, 2] },
        { label: "Separação", title: "Na lista de separação de sexta", note: "A equipe imprime a lista do dia e separa cada peça por pedido, sem planilha.", counts: [17, 5, 6, 2] },
        { label: "Retirada", title: "Saiu com o cliente", note: "Contrato e documento de retirada saem em PDF, já com os dados da sua empresa.", counts: [17, 4, 7, 2] },
        { label: "Em uso", title: "Em uso até a devolução", note: "O estoque marca a peça como alugada e a agenda mostra quando ela volta.", counts: [17, 4, 7, 2] },
        { label: "Devolução", title: "Voltou para a loja", note: "Você confere o item e dá baixa. Pagamento em aberto continua visível no pedido.", counts: [17, 4, 6, 3] },
        { label: "Revisão", title: "Em lavanderia ou manutenção", note: "A peça fica fora das reservas até você liberar. Depois, volta ao estoque.", counts: [18, 4, 6, 2] },
      ],
    },
    flowTitle: "O caminho da peça, do pedido ao estoque",
    flowLead: "Cada etapa tem seu lugar no sistema. Ninguém precisa perguntar no grupo da equipe onde a peça está.",
    flow: [
      { title: "Orçamento e reserva", text: "O pedido já nasce com as datas de prova, retirada, evento e devolução. Se a peça estiver comprometida no período, o sistema mostra qual pedido está em conflito antes de você prometer ao cliente.", where: "Pedidos · Estoque" },
      { title: "Separação", text: "A lista de separação reúne o que precisa sair em cada dia, por pedido, e pode ser impressa ou exportada em PDF e Excel.", where: "Lista de separação" },
      { title: "Retirada e contrato", text: "Contrato, documento de retirada e pedido interno saem em PDF com o modelo e os dados da sua empresa. Pagamentos parciais ficam registrados no pedido.", where: "Documentos · Financeiro" },
      { title: "Devolução", text: "O painel mostra o que volta hoje, o que está atrasado e quanto ainda falta receber de cada pedido.", where: "Dashboard · Agenda" },
      { title: "Revisão e volta ao estoque", text: "Lavanderia, manutenção ou indisponível: cada situação tira a peça das reservas até você liberar. O estoque se ajusta sozinho conforme o status do pedido muda.", where: "Estoque" },
    ],
    modules: [
      { name: "Pedidos", text: "Locação e venda, número sequencial, vários pagamentos, desconto, acréscimo e crédito do cliente. Cancelar exige aprovação de administrador ou gerente." },
      { name: "Estoque", text: "Quantidade por status, fotos, código interno, componentes de um mesmo produto e disponibilidade calculada por período." },
      { name: "Agenda", text: "Retiradas, devoluções e eventos próprios no mesmo calendário, puxados direto dos pedidos." },
      { name: "Clientes", text: "Cadastro completo, histórico de pedidos e crédito disponível para usar em compras futuras." },
      { name: "Dinheiro", text: "Financeiro, caixa diário, despesas e relatórios com gráficos e filtros por período. Controle de nota fiscal por pedido." },
      { name: "Equipe", text: "Cada funcionário entra com seu usuário e vê só o que você liberar, módulo por módulo e ação por ação." },
      { name: "Segurança", text: "Log de tudo o que cada pessoa faz, cópia de segurança do banco de dados e uso tranquilo no celular." },
    ],
    faq: [
      { q: "Posso mudar o nicho depois de criar o painel?", a: "O nicho define o ponto de partida: categorias de cliente, sugestões de produto e recursos como prova e medidas. Tudo o que você cadastrar continua seu e pode ser reorganizado do seu jeito." },
    ],
    steps: ["Escolha o nicho.", "Dê o nome da sua empresa.", "Entre como administrador."],
  },

  /* ------------------------------------------------------------------ */
  clinica: {
    headline: "Atender bem começa antes de o paciente chegar.",
    intro: [
      "Agenda no caderno, prontuário em outra pasta e o financeiro numa planilha: é assim que horários se chocam, o histórico do paciente some e ninguém sabe quanto a clínica recebeu no mês.",
      "O sistema para clínicas junta tudo no mesmo painel: agenda por profissional, ficha do paciente com alergias e convênio, prontuário com a evolução de cada atendimento e o faturamento ligado às consultas.",
    ],
    journey: {
      heading: "Caminho de uma consulta",
      ariaLabel: "Exemplo do caminho de uma consulta dentro da clínica",
      tag: "Paciente nº 0142",
      countLabels: ["Agendadas", "Confirmadas", "Em atendimento", "Concluídas"],
      footnote: "Depois da consulta, o histórico fica no prontuário e o retorno pode ser agendado.",
      stages: [
        { label: "Agendamento", title: "Consulta marcada para terça, 9h30", note: "A agenda do profissional avisa na hora se o horário já está ocupado, antes de você prometer ao paciente.", counts: [14, 6, 0, 9] },
        { label: "Confirmação", title: "Paciente confirmou presença", note: "A recepção muda a situação com um clique e vê quem ainda não confirmou.", counts: [10, 10, 0, 9] },
        { label: "Chegada", title: "Paciente chegou à clínica", note: "A recepção sabe quem está esperando e o que o profissional vai atender em seguida.", counts: [10, 9, 1, 9] },
        { label: "Atendimento", title: "Em atendimento com a Dra. Ana", note: "A ficha abre com alergias, medicamentos em uso e o que foi feito nas consultas anteriores.", counts: [10, 9, 1, 9] },
        { label: "Prontuário", title: "Evolução registrada", note: "Queixa, diagnóstico, conduta e prescrição ficam no prontuário, com data e profissional.", counts: [10, 9, 0, 10] },
        { label: "Pagamento", title: "Pagamento recebido", note: "O valor entra no faturamento do mês. Consulta atendida e não paga continua aparecendo como pendente.", counts: [10, 9, 0, 10] },
      ],
    },
    flowTitle: "O caminho da consulta, do agendamento ao pagamento",
    flowLead: "Recepção e profissionais trabalham sobre a mesma informação, cada um vendo o que você liberou.",
    flow: [
      { title: "Agendamento sem choque de horário", text: "Escolha o paciente, o profissional e o procedimento. Valor e duração vêm do cadastro, e o sistema recusa um horário que já esteja ocupado para aquele profissional.", where: "Agenda de consultas" },
      { title: "Confirmação e chegada", text: "A agenda do dia mostra cada consulta com a situação: agendada, confirmada, em atendimento, concluída, faltou ou cancelada. Dá para mudar sem abrir nada.", where: "Dashboard · Agenda de consultas" },
      { title: "Ficha do paciente", text: "Contato, convênio, alergias, medicamentos em uso e contato de emergência ficam à vista antes do atendimento.", where: "Pacientes" },
      { title: "Prontuário", text: "Cada atendimento vira uma anotação com queixa, diagnóstico, conduta e prescrição. Editar e excluir ficam registrados nos logs, e o acesso é liberado separadamente.", where: "Pacientes · Prontuário" },
      { title: "Pagamento e faturamento", text: "Registre o pagamento na própria consulta, por Pix, dinheiro ou cartão. O faturamento do mês mostra o recebido, por forma de pagamento e por profissional.", where: "Agenda · Faturamento" },
    ],
    modules: [
      { name: "Agenda", text: "Dia a dia por profissional, com horário de início e fim, aviso de choque de horário e mudança rápida de situação." },
      { name: "Pacientes", text: "Cadastro completo com convênio, alergias e medicamentos, busca por nome, CPF ou telefone e histórico de consultas." },
      { name: "Prontuário", text: "Evolução de cada atendimento, em ordem cronológica, com permissão própria para quem pode ver, criar, editar e excluir." },
      { name: "Procedimentos", text: "Catálogo com valor e duração. Ao escolher na agenda, o valor e o tempo da consulta já aparecem preenchidos." },
      { name: "Profissionais", text: "Cada profissional com especialidade, registro (CRM, CRO, CRP...) e uma cor para reconhecer na agenda." },
      { name: "Financeiro", text: "Recebido no mês, a receber, despesas e resultado, com exportação para Excel." },
      { name: "Equipe e segurança", text: "Recepção vê pacientes e agenda; o prontuário só abre se você liberar. Log de ações e cópia de segurança do banco." },
    ],
    faq: [
      { q: "O prontuário fica protegido?", a: "O módulo Prontuário tem permissão própria: um funcionário novo, por padrão, não o vê. Alterações e exclusões ficam nos logs e só gerente ou administrador consegue editar ou apagar no banco. Por lidar com dados de saúde, vale também conferir as exigências da LGPD e do seu conselho profissional." },
      { q: "Serve para convênios e consultas particulares?", a: "Sim. O cadastro do paciente guarda o convênio e o número da carteirinha, e o valor de cada consulta é definido por você. O sistema não faz faturamento de guias de convênio." },
    ],
    steps: ["Escolha o sistema de clínica.", "Dê o nome da sua clínica.", "Entre e cadastre profissionais."],
  },

  /* ------------------------------------------------------------------ */
  oficina: {
    headline: "O carro entra na oficina. Aí começa a bagunça de papel, peça e recado.",
    intro: [
      "Orçamento no WhatsApp, peça anotada no caderno e ninguém sabe qual carro está pronto, qual espera peça ou quanto o cliente ainda deve. Quando o cliente liga perguntando, a resposta vira uma caçada.",
      "O sistema para oficinas põe cada veículo numa ordem de serviço, com mão de obra, peças, mecânico responsável, previsão de entrega e pagamento. As peças saem do estoque sozinhas quando o serviço começa.",
    ],
    journey: {
      heading: "Caminho de uma ordem de serviço",
      ariaLabel: "Exemplo do caminho de uma ordem de serviço dentro da oficina",
      tag: "OS nº 0142",
      countLabels: ["Orçamentos", "Em execução", "Prontas", "Entregues"],
      footnote: "Depois da entrega, o serviço fica no histórico do veículo, por placa.",
      stages: [
        { label: "Orçamento", title: "Orçamento do Fiat Uno, placa ABC-1234", note: "Serviços e peças viram um orçamento que pode ser impresso em PDF para o cliente aprovar.", counts: [4, 3, 2, 21] },
        { label: "Aprovação", title: "Cliente aprovou o orçamento", note: "A OS passa para aprovada, com mecânico e previsão de entrega definidos.", counts: [3, 3, 2, 21] },
        { label: "Execução", title: "Em execução com o Marcos", note: "Ao entrar em execução, as peças da OS saem do estoque automaticamente.", counts: [3, 4, 2, 21] },
        { label: "Peças", title: "Aguardando peça do fornecedor", note: "A OS fica sinalizada como aguardando peça, e o estoque baixo aparece no painel.", counts: [3, 4, 2, 21] },
        { label: "Pronto", title: "Pronto para retirada", note: "O painel destaca os veículos prontos para você avisar o cliente.", counts: [3, 3, 3, 21] },
        { label: "Entrega", title: "Entregue e pago", note: "Pagamentos parciais ficam na OS. O que falta receber continua visível até quitar.", counts: [3, 3, 2, 22] },
      ],
    },
    flowTitle: "O caminho da OS, da entrada do carro à entrega",
    flowLead: "Cada veículo tem a sua ordem de serviço. Todo mundo da oficina vê a mesma situação.",
    flow: [
      { title: "Entrada e orçamento", text: "Escolha o cliente e o veículo, anote o defeito relatado e monte o orçamento com serviços do catálogo, peças do estoque ou itens avulsos.", where: "Ordens de serviço" },
      { title: "Aprovação e execução", text: "Defina o mecânico responsável e a previsão de entrega. Entrega atrasada aparece em destaque no painel.", where: "Ordens de serviço · Dashboard" },
      { title: "Peças e estoque", text: "Quando a OS entra em execução, as peças saem do estoque. Se a OS for cancelada, elas voltam. Peça abaixo do mínimo gera alerta.", where: "Peças" },
      { title: "Pronto e entrega", text: "A OS muda de situação em um clique: pronto para retirada, entregue ou cancelada. Imprima a OS em PDF com os dados da oficina.", where: "Ordens de serviço" },
      { title: "Pagamento e histórico", text: "Registre pagamentos parciais por Pix, dinheiro ou cartão. O histórico por placa mostra tudo que já foi feito no veículo.", where: "Veículos · Faturamento" },
    ],
    modules: [
      { name: "Ordens de serviço", text: "Número sequencial, itens de serviço e de peça, desconto, mecânico, previsão de entrega, situação e pagamentos. Impressão em PDF." },
      { name: "Veículos", text: "Cadastro por placa com marca, modelo, ano, quilometragem e dono, e o histórico de serviços de cada veículo." },
      { name: "Clientes", text: "Cadastro enxuto com os veículos e as ordens de serviço de cada cliente." },
      { name: "Peças", text: "Estoque com custo, preço de venda, localização na prateleira, estoque mínimo, alerta de estoque baixo e entrada/saída manual." },
      { name: "Serviços e mecânicos", text: "Catálogo de mão de obra com valor e tempo, e a equipe de mecânicos para escolher em cada OS." },
      { name: "Financeiro", text: "Recebido no mês, a receber, despesas e resultado, por forma de pagamento e por mecânico, com exportação para Excel." },
      { name: "Equipe e segurança", text: "Cada funcionário vê só o que você liberar. Log de ações e cópia de segurança do banco de dados." },
    ],
    faq: [
      { q: "O estoque de peças baixa sozinho?", a: "Sim, quando a OS entra em execução (ou em aguardando peça, pronto ou entregue). Se a OS voltar para orçamento ou for cancelada, as peças retornam ao estoque. Se faltar peça, o sistema avisa antes de salvar." },
      { q: "Emite nota fiscal?", a: "Não. O sistema controla ordens de serviço, estoque e pagamentos, e imprime a OS/orçamento em PDF. A emissão de nota fiscal continua no seu emissor." },
    ],
    steps: ["Escolha o sistema de oficina.", "Dê o nome da sua oficina.", "Entre e cadastre os mecânicos."],
  },

  /* ------------------------------------------------------------------ */
  loja: {
    headline: "Vender é bom. Descobrir no fim do mês que faltou estoque e sumiu dinheiro, não.",
    intro: [
      "Numa loja pequena, a venda acontece rápido: o cliente pega, paga e sai. O que complica é depois — quanto vendeu no dia, o que está acabando, quem ficou devendo no fiado e quanto sobrou de verdade.",
      "O sistema para lojas tem uma tela de venda feita para o balcão: você busca o produto (ou lê o código de barras), fecha o pagamento e o estoque baixa sozinho. O resto — caixa, fiado e lucro — fica organizado sem planilha.",
    ],
    journey: {
      heading: "Caminho de uma venda",
      ariaLabel: "Exemplo do caminho de uma venda dentro da loja",
      tag: "Venda nº 0142",
      countLabels: ["Vendas hoje", "Em estoque", "A receber", "A repor"],
      footnote: "Se a venda for cancelada, os produtos voltam para o estoque.",
      stages: [
        { label: "Produto", title: "Camiseta básica cadastrada", note: "Cada produto tem código, custo, preço de venda, estoque e estoque mínimo.", counts: [8, 124, 2, 3] },
        { label: "Balcão", title: "Cliente leva duas camisetas", note: "Busque pelo nome ou leia o código de barras. O carrinho soma tudo e deixa dar desconto.", counts: [8, 124, 2, 3] },
        { label: "Pagamento", title: "Pago metade no Pix, metade no cartão", note: "Pagamento misto na mesma venda. Se o cliente for cadastrado, dá para vender fiado.", counts: [9, 124, 2, 3] },
        { label: "Estoque", title: "Estoque baixou sozinho", note: "Ao finalizar, as duas camisetas saem do estoque. Produto abaixo do mínimo entra na lista de reposição.", counts: [9, 122, 2, 4] },
        { label: "Recibo", title: "Recibo impresso", note: "Imprima o recibo da venda com os dados da sua loja, ou salve em PDF.", counts: [9, 122, 2, 4] },
        { label: "Caixa", title: "Entrou no faturamento do dia", note: "O recebido, o que falta receber e o lucro estimado aparecem no painel e no financeiro.", counts: [9, 122, 2, 4] },
      ],
    },
    flowTitle: "O caminho da venda, do produto ao caixa",
    flowLead: "Simples o bastante para a vendedora usar no primeiro dia, completo o bastante para o dono saber como a loja vai.",
    flow: [
      { title: "Cadastre o que você vende", text: "Nome, código ou código de barras, categoria, custo, preço, quantidade em estoque e o mínimo. O sistema mostra a margem de cada produto.", where: "Produtos" },
      { title: "Venda no balcão", text: "Busque o produto ou leia o código de barras, ajuste quantidade e preço, aplique desconto e escolha o cliente (opcional). Aviso se o estoque não for suficiente.", where: "Vendas" },
      { title: "Pagamento misto ou fiado", text: "Receba em Pix, dinheiro, débito ou crédito, mais de uma forma na mesma venda. Vendeu fiado? O saldo fica em aberto no cliente até você registrar o recebimento.", where: "Vendas · Clientes" },
      { title: "Estoque sempre em dia", text: "A venda baixa o estoque; cancelar a venda devolve. Entradas e perdas entram por ajuste manual, e o painel lista o que precisa repor.", where: "Produtos · Dashboard" },
      { title: "Caixa e lucro", text: "Veja o vendido hoje, o recebido no mês, o que falta receber, os mais vendidos e o lucro estimado. Lance as despesas para saber o resultado.", where: "Dashboard · Faturamento · Despesas" },
    ],
    modules: [
      { name: "Vendas", text: "Tela de venda rápida com carrinho, desconto, cliente opcional, pagamento misto, fiado, recibo e cancelamento (só gerente ou administrador)." },
      { name: "Produtos", text: "Cadastro com código, categoria, custo, preço, estoque e mínimo, alerta de estoque baixo e entrada/saída manual." },
      { name: "Clientes", text: "Cadastro enxuto, com histórico de compras e o que cada um ainda deve." },
      { name: "Painel do dia", text: "Vendido hoje e ticket médio, mais vendidos do mês, a receber e o que repor." },
      { name: "Financeiro", text: "Recebido por forma de pagamento e por vendedor, despesas e resultado do mês, com exportação para Excel." },
      { name: "Equipe", text: "A vendedora vê só vendas, clientes e produtos; financeiro e configurações ficam com quem você liberar." },
      { name: "Segurança", text: "Log de ações e cópia de segurança do banco de dados." },
    ],
    faq: [
      { q: "Funciona com leitor de código de barras?", a: "Funciona com leitores que digitam o código e apertam Enter, que são a maioria: é só deixar o cursor no campo de busca da venda. Cadastre o código de barras no produto." },
      { q: "Emite nota fiscal ou integra com a maquininha?", a: "Não. O sistema registra vendas, estoque e pagamentos e imprime um recibo simples. Nota fiscal e maquininha continuam nos seus meios atuais." },
    ],
    steps: ["Escolha o sistema de loja.", "Dê o nome da sua loja.", "Entre e cadastre os produtos."],
  },

  /* ------------------------------------------------------------------ */
  barbearia: {
    headline: "Agenda cheia no WhatsApp, horário duplicado e cliente que some. Dá para resolver com um link.",
    intro: [
      "Em barbearia e salão, boa parte do dia vai embora respondendo “tem horário?”. Anotar em caderno ou no celular termina em horário marcado duas vezes e em falta sem aviso.",
      "O sistema cria uma página de agendamento só sua, com link para colocar no Instagram e no WhatsApp. O cliente escolhe o serviço, o profissional e o horário livre; você acompanha tudo no painel, com a agenda de cada pessoa da equipe.",
    ],
    journey: {
      heading: "Caminho de um agendamento",
      ariaLabel: "Exemplo do caminho de um agendamento na barbearia",
      tag: "Agendamento K7M2QX",
      countLabels: ["Hoje", "Aguardando", "Concluídos no mês", "Faltas"],
      footnote: "Horário ocupado some da página na hora: dois clientes nunca pegam o mesmo horário.",
      stages: [
        { label: "Link", title: "Cliente abre o link da barbearia", note: "A página tem o seu nome, as suas cores e os serviços que você escolheu mostrar.", counts: [6, 0, 41, 1] },
        { label: "Horário", title: "Escolhe corte + barba com o João", note: "Só aparecem horários livres, dentro da escala do profissional.", counts: [6, 0, 41, 1] },
        { label: "Sinal", title: "Paga o sinal por Pix", note: "Se você cobrar sinal, o Pix copia e cola já vem com o valor certo.", counts: [6, 1, 41, 1] },
        { label: "Confirmação", title: "Você confirma o pagamento", note: "Confere o Pix na sua conta e registra no agendamento. Ele passa a confirmado.", counts: [7, 0, 41, 1] },
        { label: "Atendimento", title: "Cliente atendido", note: "Marque como concluído. Quem faltou fica registrado e o horário volta a ficar livre.", counts: [7, 0, 42, 1] },
        { label: "Faturamento", title: "Entrou no faturamento do mês", note: "O recebido, por profissional e por forma de pagamento, aparece no financeiro.", counts: [7, 0, 42, 1] },
      ],
    },
    flowTitle: "Do link à cadeira ocupada",
    flowLead: "Pensado para quem atende o dia todo e não pode parar para mexer em sistema.",
    flow: [
      { title: "Cadastre os serviços", text: "Corte, barba, coloração… com duração, valor e se é gratuito, com sinal ou pago antecipado.", where: "Agendamentos · Tipos de agendamento" },
      { title: "Monte a equipe e os horários", text: "Dias e horários de cada profissional, pausas de almoço e folgas. Cada serviço diz quem pode atender.", where: "Agendamentos · Equipe e horários" },
      { title: "Personalize e publique a página", text: "Capa, logo, cor, endereço, WhatsApp e regras (antecedência, confirmação automática). Ligue a chave e o link já funciona.", where: "Agendamentos · Página e link" },
      { title: "Acompanhe a agenda", text: "Dia, mês e pendentes. Confirme, remarque, cancele ou fale com o cliente pelo WhatsApp.", where: "Agendamentos · Agenda" },
      { title: "Receba e acompanhe o resultado", text: "Registre os pagamentos e veja o faturamento do mês, as despesas e o resultado.", where: "Faturamento · Despesas" },
    ],
    modules: [
      { name: "Página de agendamento", text: "Link público, sem login, com a sua identidade visual e calendário organizado." },
      { name: "Agenda por profissional", text: "Visão por dia e por mês, sem choque de horário, com filtro por pessoa." },
      { name: "Tipos de agendamento", text: "Você escolhe o que oferecer, a duração, o intervalo entre clientes e a cobrança." },
      { name: "Pix com sinal", text: "Gera o Pix copia e cola com o valor; você confirma o recebimento no painel." },
      { name: "Clientes", text: "Histórico de visitas, último e próximo agendamento e atalho para o WhatsApp." },
      { name: "Faturamento", text: "Recebido por forma de pagamento e por profissional, despesas e resultado." },
      { name: "Equipe", text: "A recepção vê só a agenda e os clientes; financeiro e configurações ficam com quem você liberar." },
    ],
    faq: [
      { q: "O cliente precisa criar conta?", a: "Não. Ele abre o link, escolhe o horário e informa nome e telefone." },
      { q: "O pagamento é automático?", a: "Não. O sistema mostra o Pix com o valor certo, mas quem confirma que o dinheiro chegou é você, no painel. Cobrança automática exigiria um serviço de pagamentos à parte." },
    ],
    steps: ["Escolha o sistema de barbearia e salão.", "Dê o nome do seu negócio.", "Cadastre serviços e equipe e ligue a página."],
  },
};
