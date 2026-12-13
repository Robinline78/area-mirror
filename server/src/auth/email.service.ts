import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly smtpEnabled = process.env.SMTP_ENABLED === 'true';
  private readonly smtpUser = process.env.SMTP_USER?.trim();
  private readonly smtpPassword = process.env.SMTP_PASSWORD?.replace(/\s+/g, '');
  private readonly from = process.env.EMAIL_FROM?.trim() || this.smtpUser;
  private readonly webUrl = (process.env.WEB_APP_URL ?? 'http://localhost:5173').replace(/\/$/, '');
  private readonly transporter: Transporter | undefined =
    this.smtpEnabled && this.smtpUser && this.smtpPassword
      ? nodemailer.createTransport({
          service: 'gmail',
          auth: { user: this.smtpUser, pass: this.smtpPassword },
        })
      : undefined;

  get isConfigured() {
    return Boolean(this.transporter && this.from);
  }

  assertDeliveryAvailable() {
    if (this.smtpEnabled && !this.isConfigured) {
      throw new ServiceUnavailableException('Gmail SMTP email delivery is not configured');
    }
    if (process.env.NODE_ENV === 'production' && !this.isConfigured) {
      throw new ServiceUnavailableException('Email delivery is not configured');
    }
  }

  async sendConfirmationLink(email: string, token: string): Promise<string | undefined> {
    const url = `${this.webUrl}/confirm-email?token=${encodeURIComponent(token)}`;
    if (!this.transporter || !this.from) return url;

    try {
      await this.transporter.sendMail({
        from: this.from,
        to: email,
        subject: 'Confirm your AREA account',
        html: `<p>Confirm your AREA account by opening this link:</p><p><a href="${url}">Confirm my email</a></p><p>This link expires in 24 hours.</p>`,
        text: `Confirm your AREA account: ${url}\nThis link expires in 24 hours.`,
      });
    } catch {
      throw new ServiceUnavailableException('Gmail SMTP could not send the confirmation email');
    }
    return undefined;
  }
}
