import { sendEmail } from "./resend.js";

const FROM_EMAIL = process.env.EMAIL_FROM || "onboarding@resend.dev";

const wrapHtml = (title: string, bodyHtml: string) => `
  <div style="font-family: sans-serif; max-width: 520px; margin: auto; padding: 24px; border: 1px solid #e4e4e7; border-radius: 12px;">
    <h2 style="color: #D85A30; margin-top: 0;">Kartify — ${title}</h2>
    ${bodyHtml}
    <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 20px 0;" />
    <p style="font-size: 12px; color: #71717a;">Thank you for shopping with Kartify.</p>
  </div>
`;

export const sendOrderConfirmationEmail = async (
  to: string,
  data: {
    name: string;
    orderId: string;
    totalAmount: string | number;
    trackingNumber?: string | null;
  },
) => {
  const shortId = data.orderId.slice(0, 8).toUpperCase();
  const html = wrapHtml(
    "Order Confirmed!",
    `
      <p style="font-size: 14px; color: #3f3f46;">Hi ${data.name},</p>
      <p style="font-size: 14px; color: #3f3f46;">
        Your order <strong>#${shortId}</strong> has been confirmed and is being prepared.
      </p>
      <div style="background: #f4f4f5; padding: 14px; border-radius: 8px; margin: 16px 0; font-size: 14px;">
        <div><strong>Total Paid/Due:</strong> ₹${Number(data.totalAmount).toLocaleString("en-IN")}</div>
        ${data.trackingNumber ? `<div style="margin-top: 6px;"><strong>Tracking Number:</strong> ${data.trackingNumber}</div>` : ""}
      </div>
    `,
  );

  await sendEmail({
    from: FROM_EMAIL,
    to,
    subject: `Order Confirmed (#${shortId}) - Kartify`,
    text: `Hi ${data.name}, your Kartify order #${shortId} for ₹${data.totalAmount} is confirmed.`,
    html,
  });
};

export const sendOrderStatusEmail = async (
  to: string,
  data: {
    name: string;
    orderId: string;
    status: string;
    trackingNumber?: string | null;
  },
) => {
  const shortId = data.orderId.slice(0, 8).toUpperCase();
  const readableStatus = data.status.replace(/_/g, " ").toUpperCase();
  const html = wrapHtml(
    `Order ${readableStatus}`,
    `
      <p style="font-size: 14px; color: #3f3f46;">Hi ${data.name},</p>
      <p style="font-size: 14px; color: #3f3f46;">
        Your order <strong>#${shortId}</strong> status has been updated to <strong>${readableStatus}</strong>.
      </p>
      ${
        data.trackingNumber
          ? `<p style="font-size: 13px; color: #52525b;">Tracking Number: <strong>${data.trackingNumber}</strong></p>`
          : ""
      }
    `,
  );

  await sendEmail({
    from: FROM_EMAIL,
    to,
    subject: `Order #${shortId} is now ${readableStatus} - Kartify`,
    text: `Hi ${data.name}, your order #${shortId} is now ${readableStatus}.`,
    html,
  });
};

export const sendSellerApprovedEmail = async (
  to: string,
  data: { name: string; storeName: string },
) => {
  const html = wrapHtml(
    "Seller Account Approved!",
    `
      <p style="font-size: 14px; color: #3f3f46;">Hi ${data.name},</p>
      <p style="font-size: 14px; color: #3f3f46;">
        Congratulations! Your seller store <strong>${data.storeName}</strong> has been verified and approved on Kartify.
      </p>
      <p style="font-size: 14px; color: #3f3f46;">
        You can now log in to your Seller Dashboard to add products and manage orders.
      </p>
    `,
  );

  await sendEmail({
    from: FROM_EMAIL,
    to,
    subject: `Welcome to Kartify Sellers - ${data.storeName} Approved!`,
    text: `Hi ${data.name}, your seller store ${data.storeName} is approved on Kartify.`,
    html,
  });
};

export const sendSellerRejectedEmail = async (
  to: string,
  data: { name: string; storeName: string; reason?: string },
) => {
  const html = wrapHtml(
    "Seller Application Update",
    `
      <p style="font-size: 14px; color: #3f3f46;">Hi ${data.name},</p>
      <p style="font-size: 14px; color: #3f3f46;">
        Unfortunately, your seller application for <strong>${data.storeName}</strong> was not approved at this time.
      </p>
      ${
        data.reason
          ? `<div style="background: #fef2f2; color: #991b1b; padding: 12px; border-radius: 8px; margin: 14px 0; font-size: 13px;"><strong>Reason:</strong> ${data.reason}</div>`
          : ""
      }
      <p style="font-size: 13px; color: #52525b;">
        You can review your documents and re-apply anytime from your Kartify account.
      </p>
    `,
  );

  await sendEmail({
    from: FROM_EMAIL,
    to,
    subject: `Seller Application Update - ${data.storeName} - Kartify`,
    text: `Hi ${data.name}, your seller application for ${data.storeName} was not approved.${data.reason ? ` Reason: ${data.reason}` : ""}`,
    html,
  });
};
