export const TYPE_LABEL = {
  trabalhista: 'trabalhista',
  civil: 'civil',
  criminal: 'criminal',
  tributario: 'tributário',
  consumidor: 'do consumidor',
  familia: 'de família',
  previdenciario: 'previdenciário',
  outro: 'jurídico',
};

export function firstReply({ name, legalType }) {
  const firstName = (name || '').split(' ')[0] || 'tudo bem';
  return `Olá, ${firstName}! Recebemos sua mensagem sobre direito ${TYPE_LABEL[legalType] || 'jurídico'}. Um de nossos especialistas vai te atender em breve. Enquanto isso, pode nos contar um pouco mais sobre o que aconteceu?`;
}

export function qualifyingQuestion(legalType) {
  switch (legalType) {
    case 'trabalhista':
      return 'Você foi demitido com ou sem justa causa? Há quanto tempo trabalhava na empresa?';
    case 'civil':
      return 'O caso envolve contrato, indenização, imóvel ou outra questão? Pode descrever brevemente?';
    case 'consumidor':
      return 'O problema é com produto, serviço ou cobrança indevida? Já tentou resolver direto com a empresa?';
    case 'familia':
      return 'O caso envolve divórcio, guarda, pensão ou inventário? Há acordo entre as partes?';
    case 'criminal':
      return 'Você está sendo investigado, indiciado ou é vítima? Já há audiência marcada?';
    case 'tributario':
      return 'É um problema com Receita Federal, estadual ou municipal? Há valor cobrado/auto de infração?';
    case 'previdenciario':
      return 'Você quer dar entrada em benefício, recorrer de indeferimento ou revisar valor?';
    default:
      return 'Pode nos contar um pouco mais do contexto? Quando isso aconteceu e o que você gostaria de resolver?';
  }
}

export function simulatedLeadReply(legalType) {
  switch (legalType) {
    case 'trabalhista':
      return 'Foi sem justa causa. Trabalhei 3 anos lá, eles não pagaram a rescisão completa e tem hora extra atrasada também.';
    case 'civil':
      return 'É sobre um contrato de prestação de serviço que a outra parte não cumpriu. Tenho documentos e mensagens.';
    case 'consumidor':
      return 'Comprei um produto que veio com defeito, a loja não quer trocar nem devolver o dinheiro. Já abri reclamação.';
    case 'familia':
      return 'É um divórcio. Temos um filho de 5 anos e estamos discutindo guarda compartilhada e pensão.';
    case 'criminal':
      return 'Estou sendo acusado de algo que não fiz. Tem audiência marcada para o mês que vem.';
    case 'tributario':
      return 'Recebi um auto de infração da Receita Federal por valor que considero indevido.';
    case 'previdenciario':
      return 'Meu benefício foi indeferido pelo INSS, gostaria de recorrer.';
    default:
      return 'Tenho um problema que está me preocupando há algumas semanas e não sei por onde começar.';
  }
}

export function activityFor({ name, temperature, legalType }) {
  const firstName = (name || '').split(' ')[0] || name;
  switch (temperature) {
    case 'quente':
      return {
        title: `Entrar em contato urgente com ${name}`,
        priority: 'high',
        dueInMinutes: 10,
        description: `Lead quente (${legalType}). Contato imediato recomendado.`,
      };
    case 'frio':
      return {
        title: `Enviar material informativo para ${firstName}`,
        priority: 'low',
        dueInMinutes: 60 * 24,
        description: `Lead frio (${legalType}). Nutrição com material informativo.`,
      };
    default:
      return {
        title: `Contatar ${name}`,
        priority: 'normal',
        dueInMinutes: 60 * 2,
        description: `Lead morno (${legalType}). Retornar em até 2h.`,
      };
  }
}
