import nodemailer from 'nodemailer';
import { getChannel } from '../../repositories/connectionRepo.js';

/**
 * Envia um e-mail de resposta para o lead.
 * Em ambiente sem canal de e-mail configurado (ex: testes), apenas loga.
 *
 * @param {object} opts
 * @param {string} opts.to        E-mail do destinatário
 * @param {string} opts.subject   Assunto (prefixado com "Re: " se não iniciar com isso)
 * @param {string} opts.text      Corpo do e-mail em texto puro
 */
export async function sendEmailReply({ to, subject, text }) {
  const channel = getChannel('email');

  if (!channel?.enabled) {
    console.info(`[email-sender] canal desativado — resposta não enviada para ${to}`);
    return;
  }

  const { host, port, user, password, secure } = channel.config || {};
  if (!host || !user || !password) {
    console.warn('[email-sender] configuração SMTP incompleta — resposta não enviada');
    return;
  }

  const reSubject = subject?.startsWith('Re:') ? subject : `Re: ${subject || 'Seu contato'}`;

  const transporter = nodemailer.createTransport({
    host,
    port: port ? parseInt(port, 10) : 587,
    secure: secure === true || port === 465,
    auth: { user, pass: password },
  });

  await transporter.sendMail({
    from: user,
    to,
    subject: reSubject,
    text,
  });

  console.info(`[email-sender] e-mail enviado para ${to} · assunto: ${reSubject}`);
}
