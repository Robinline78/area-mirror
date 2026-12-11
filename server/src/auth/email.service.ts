import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly transporter: Transporter | undefined;

  constructor() {
    const host = process.env.SMTP_HOST?.trim();
    if (!host) return;

    const port = Number(process.env.SMTP_PORT ?? 587);
    const from = process.env.EMAIL_FROM?.trim();
    if (!Number.isInteger(port) || port < 1 || port > 65535 || !from) {
      throw new Error('SMTP_PORT and EMAIL_FROM must be configured correctly');
    }

    const user = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD;
    if (Boolean(user) !== Boolean(password)) {
      throw new Error(
        'SMTP_USER and SMTP_PASSWORD must be configured together',
      );
    }
    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: process.env.SMTP_SECURE === 'true',
      ...(user && password ? { auth: { user, pass: password } } : {}),
    });
  }

  get isConfigured() {
    return this.transporter !== undefined;
  }

  assertDeliveryAvailable() {
    if (!this.isConfigured && process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('Email delivery is not configured');
    }
  }

  async sendConfirmationCode(email: string, token: string) {
    if (!this.transporter) return;

    const from = process.env.EMAIL_FROM;
    if (!from)
      throw new ServiceUnavailableException('Email delivery is not configured');

    await this.transporter.sendMail({
      from,
      to: email,
      subject: 'Confirm your AREA account',
      text: `Your AREA confirmation code is: ${token}\n\nThis code expires in 24 hours. If you did not request this account, ignore this email.`,
    });
  }
}
