import React from "react";
import { COUNTRY_CODES, countryInfo } from "./lead-model.mjs";

/** WhatsApp con selector de lada (+52 México por defecto). */
export default function WhatsappField({ countryCode, onCountryCode, value, onChange, error }) {
  const country = countryInfo(countryCode);
  return (
    <div className="field pilot-whatsapp">
      <label htmlFor="lead-whatsapp">WhatsApp</label>
      <div className={"pilot-whatsapp-row" + (error ? " invalid" : "")}>
        <select
          aria-label="Lada del país"
          value={countryCode}
          onChange={(e) => onCountryCode(e.target.value)}
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c.iso} value={c.code}>
              {c.flag} {c.code} {c.name}
            </option>
          ))}
        </select>
        <input
          id="lead-whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          required
          placeholder={country.code === "+52" ? "998 123 4567" : "Tu número"}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? "lead-whatsapp-error" : "lead-whatsapp-help"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      {error ? (
        <p className="pilot-whatsapp-error" id="lead-whatsapp-error" role="alert">{error}</p>
      ) : (
        <p className="fine-print" id="lead-whatsapp-help">Con lada {country.code} ({country.name}). Sin código de verificación.</p>
      )}
    </div>
  );
}
