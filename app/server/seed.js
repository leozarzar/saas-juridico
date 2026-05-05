import { ingestEvent } from './services/ingestion.js';

const SAMPLES = [
  { name: 'Maria Santos',     phone: '11988887777', message: 'Fui demitida ontem sem aviso prévio, posso processar?', source: 'google-ads' },
  { name: 'João Silva',       phone: '11999998888', message: 'Trabalhei 5 anos numa empresa, fiz hora extra todo dia e nunca pagaram. O que faço?', source: 'landing-trabalhista' },
  { name: 'Carlos Almeida',   phone: '21977776666', message: 'Comprei uma TV pela internet, veio quebrada, a loja não responde mais.', source: 'instagram' },
  { name: 'Beatriz Pereira',  phone: '11955554444', message: 'Estou pensando em me divorciar. Como funciona a guarda compartilhada?', source: 'organic' },
  { name: 'Rafael Costa',     phone: '11944443333', message: 'Quanto custa uma consulta?', source: 'google-ads' },
  { name: 'Ana Oliveira',     phone: '11933332222', message: 'Vocês atendem casos de inventário?', source: 'organic' },
  { name: 'Pedro Lima',       phone: '11922221111', message: 'Tenho audiência semana que vem, preciso de advogado urgente!', source: 'indicacao' },
  { name: 'Juliana Souza',    phone: '11911110000', message: 'Recebi uma cobrança indevida e a empresa negativou meu nome.', source: 'landing-consumidor' },
  { name: 'Lucas Ferreira',   phone: '11900009999', message: 'INSS negou minha aposentadoria, gostaria de recorrer.', source: 'google-ads' },
  { name: 'Fernanda Rocha',   phone: '11988776655', message: 'Sou MEI e recebi uma notificação da Receita Federal, o que faço?', source: 'organic' },
  { name: 'Bruno Nunes',      phone: '11977665544', message: 'meu chefe me xingou e me demitiu na frente de todo mundo', source: 'whatsapp' },
  { name: 'Camila Dias',      phone: '11966554433', message: 'Tenho uma dúvida sobre direito civil, vocês podem me ajudar?', source: 'organic' },
  { name: 'Diego Martins',    phone: '11955443322', message: 'BUY VIAGRA NOW CHEAP PRICE click here', source: 'spam' },
  { name: 'Gabriela Santos',  phone: '11933221100', message: 'Ainda estou pensando, queria entender meus direitos antes.', source: 'organic' },
  { name: 'Henrique Castro',  phone: '11922110099', message: 'Estou sendo investigado por um crime que não cometi, preciso urgente!', source: 'indicacao' },
  { name: 'Isabela Mendes',   phone: '11911009988', message: 'Loja não me deu nota fiscal, agora não quero pagar a fatura.', source: 'instagram' },
  { name: 'Jorge Alves',      phone: '11900998877', message: 'Quero processar meu vizinho por barulho.', source: 'organic' },
  { name: 'Karina Ribeiro',   phone: '11988998877', message: 'Fui demitida ontem sem aviso prévio, posso processar?', source: 'google-ads' },
  { name: 'Leonardo Pinto',   phone: '11977887766', message: 'Recebi citação judicial, não sei o que é nem o que fazer.', source: 'whatsapp' },
];

async function run() {
  console.log('[seed] ingesting', SAMPLES.length, 'events...');
  for (const sample of SAMPLES) {
    await ingestEvent({
      source: sample.source,
      identifiers: [{ kind: 'phone', value: sample.phone }],
      name: sample.name,
      content: sample.message,
    });
    await new Promise(r => setTimeout(r, 200));
  }
  console.log('[seed] done');
  setTimeout(() => process.exit(0), 2000);
}

run();
