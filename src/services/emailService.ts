export async function sendConfirmationEmail(
  accessToken: string,
  recipientEmail: string,
  participantName: string,
  registrationId: string,
  status: string,
  eventName: string,
  lookupUrl: string
): Promise<boolean> {
  if (!recipientEmail || !recipientEmail.includes('@')) return false;

  const subject = `Pendaftaran Berhasil - ${eventName}`;
  const messageBody = [
    `From: me`,
    `To: ${recipientEmail}`,
    `Subject: =?utf-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=UTF-8`,
    ``,
    `Halo ${participantName},`,
    ``,
    `Pendaftaran Anda untuk ${eventName} telah berhasil tercatat.`,
    ``,
    `========================================`,
    `Registration ID: ${registrationId}`,
    `Status Pendaftaran: ${status}`,
    `========================================`,
    ``,
    `Gunakan Registration ID di atas atau buka tautan di bawah ini untuk melihat dan mengunduh QR Code Anda:`,
    `${lookupUrl}`,
    ``,
    `Tunjukkan QR Code ini kepada panitia pada saat kedatangan di lokasi acara untuk proses Check-in.`,
    ``,
    `Terima kasih,`,
    `Panitia ${eventName}`,
  ].join('\r\n');

  // Base64url encode RFC 2822 message
  const encodedMessage = btoa(unescape(encodeURIComponent(messageBody)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: encodedMessage }),
    });

    return res.ok;
  } catch (err) {
    console.warn('Gmail sending skipped or failed:', err);
    return false;
  }
}
