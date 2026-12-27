import { useState } from "react";
import { ArrowUpRight, Copy, Heart } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import "./StudioPlan.css";

type Recipient = { id: string; payee: string };

function upiLink({ id, payee }: Recipient) {
  return `upi://pay?pa=${encodeURIComponent(id)}&pn=${encodeURIComponent(payee)}&cu=INR`;
}

export default function StudioPlan({ recipient }: { recipient?: Recipient | null }) {
  const [copyStatus, setCopyStatus] = useState("");
  const link = recipient && upiLink(recipient);
  return (
    <section aria-label="Studio plan" className="card studio-plan">
      <div className="plan-info">
        <div>
          <h2>Free plan</h2>
          <p>No payment required. No recurring charges.</p>
        </div>
        <strong>₹0</strong>
      </div>
      {recipient && link && (
        <details>
          <summary><Heart size={17} /> Support Wavelength via UPI</summary>
          <div className="upi-panel">
            <QRCodeSVG value={link} size={168} marginSize={4} level="M" title="Scan with a UPI app" />
            <div>
              <h3>{recipient.payee}</h3>
              <code>{recipient.id}</code>
              <p>Scan or open your UPI app, check the recipient and enter any amount. This optional contribution doesn’t change your plan.</p>
              <div className="upi-actions">
                <a className="btn btn-primary" href={link}>Open UPI app <ArrowUpRight size={15} /></a>
                <button type="button" className="btn btn-secondary" onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(recipient.id);
                    setCopyStatus("UPI ID copied");
                  } catch {
                    setCopyStatus("Select and copy the UPI ID above.");
                  }
                }}><Copy size={14} /> Copy UPI ID</button>
              </div>
              <span role="status">{copyStatus}</span>
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
