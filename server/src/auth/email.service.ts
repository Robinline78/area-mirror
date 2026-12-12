import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Resend } from 'resend';

@Injectable()
export class EmailService {
  private readonly client = process.env.RESEND_API_KEY
    ? new Resend(process.env.RESEND_API_KEY)
    : undefined;
  private readonly from = process.env.RESEND_FROM_EMAIL?.trim();
  private readonly webUrl = (process.env.WEB_APP_URL ?? 'http://localhost:5173').replace(/\/$/, '');

  get isConfigured() {
    return Boolean(this.client && this.from);
  }

  assertDeliveryAvailable() {
    if (!this.isConfigured && process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('Resend email delivery is not configured');
    }
  }

  async sendConfirmationLink(email: string, token: string): Promise<string | undefined> {
    const url = `${this.webUrl}/confirm-email?token=${encodeURIComponent(token)}`;
    if (!this.client || !this.from) return url;

    const { data, error } = await this.client.emails.send({
      from: this.from,
      to: [email],
      subject: 'Confirm your AREA account',
      html: `<p>Confirm your AREA account by opening this link:</p><p><a href="${url}">Confirm my email</a></p><p>This link expires in 24 hours.</p>`,
      text: `Confirm your AREA account: ${url}\nThis link expires in 24 hours.`,
      headers: { 'Idempotency-Key': `email-confirmation/${token}` },
    });
    if (error || !data?.id) {
      throw new ServiceUnavailableException('Resend could not send the confirmation email');
    }
    return undefined;
  }
}
