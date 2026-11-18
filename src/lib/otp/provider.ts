// src/lib/otp/provider.ts
// Pluggable OTP delivery adapter interface

export interface OtpDeliveryResult {
  success: boolean;
  demoCode?: string; // Populated only when demo delivery mode is active
  channel: 'sms' | 'email' | 'demo';
  message?: string;
}

export interface OtpProvider {
  name: string;
  send(identifier: string, code: string, isPhone: boolean, isDemoOverride?: boolean): Promise<OtpDeliveryResult>;
}

export class DemoOtpProvider implements OtpProvider {
  name = 'demo';

  async send(identifier: string, code: string, isPhone: boolean, isDemoOverride?: boolean): Promise<OtpDeliveryResult> {
    const isDemoOtpEnabled =
      isDemoOverride !== undefined
        ? isDemoOverride
        : process.env.NEXT_PUBLIC_ENABLE_DEMO_OTP === 'true';

    if (isDemoOtpEnabled) {
      // In demo mode: on-screen delivery.
      return {
        success: true,
        demoCode: code,
        channel: 'demo',
        message: 'Demo mode active. OTP displayed on screen.',
      };
    }

    // With flag off: do not reveal the code. Real delivery required.
    return {
      success: true,
      channel: isPhone ? 'sms' : 'email',
      message: 'Real delivery service required. Contact administrator or enable demo OTP mode.',
    };
  }
}

let activeProvider: OtpProvider = new DemoOtpProvider();

export function getOtpProvider(): OtpProvider {
  return activeProvider;
}

export function setOtpProvider(provider: OtpProvider) {
  activeProvider = provider;
}
