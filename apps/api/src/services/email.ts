import nodemailer from 'nodemailer';
import { env, isSmtpConfigured } from '../config/env.js';
import { logger } from '../config/logger.js';

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
  }
  return transporter;
}

export async function sendEmail(params: { to: string; subject: string; html: string; text?: string }) {
  const client = getTransporter();
  if (!client) {
    logger.info('SMTP not configured — email logged instead of sent', { to: params.to, subject: params.subject });
    return { sent: false, simulated: true };
  }
  const info = await client.sendMail({
    from: env.SMTP_FROM,
    to: params.to,
    subject: params.subject,
    html: params.html,
    text: params.text,
  });
  return { sent: true, messageId: info.messageId };
}
