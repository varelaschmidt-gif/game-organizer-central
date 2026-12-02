import { publicAppUrl } from "./public-app-url";

export function isPixChargeId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
}

export function pixPaymentUrl(chargeId: string) {
  return publicAppUrl(`/financeiro?pagamento=${encodeURIComponent(chargeId)}`);
}

function field(id: string, value: string) {
  const length = new TextEncoder().encode(value).length;
  if (length > 99) throw new Error("Campo Pix acima do limite.");
  return id + String(length).padStart(2, "0") + value;
}

export async function guestPixReference(token: string) {
  if (!isPixChargeId(token)) throw new Error("Link Pix inválido.");
  const bytes = new TextEncoder().encode("pix-avulso:" + token.toLowerCase());
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return "A" + Array.from(digest.slice(0, 12), byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
}

export function pixCopyAndPaste(
  key: string,
  keyType: string,
  recipient: string,
  amountCents: number,
  reference = "***",
) {
  if (reference !== "***" && !/^[A-Za-z0-9]{1,25}$/.test(reference)) throw new Error("Referência Pix inválida.");
  let pixKey = key.trim();
  if (keyType === "telefone") {
    const digits = pixKey.replace(/\D/g, "");
    const international =
      !pixKey.startsWith("+") && (digits.length === 10 || digits.length === 11)
        ? "55" + digits
        : digits;
    pixKey = "+" + international;
    if (!/^\+[1-9]\d{7,14}$/.test(pixKey)) throw new Error("Telefone Pix inválido.");
  }
  if (keyType === "cpf" || keyType === "cnpj") pixKey = pixKey.replace(/[.\/-]/g, "");
  if (!/^[!-~]{1,77}$/.test(pixKey) || !Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error("Dados inválidos para gerar o Pix.");
  }
  const name = recipient
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim()
    .slice(0, 25)
    .trim();
  const amount = `${Math.floor(amountCents / 100)}.${String(amountCents % 100).padStart(2, "0")}`;
  if (amount.length > 13) throw new Error("Valor Pix acima do limite.");
  const payload = [
    field("00", "01"),
    field("26", field("00", "br.gov.bcb.pix") + field("01", pixKey)),
    field("52", "0000"),
    field("53", "986"),
    field("54", amount),
    field("58", "BR"),
    field("59", name || "Recebedor Pix"),
    field("60", "BRASIL"),
    field("62", field("05", reference)),
    "6304",
  ].join("");

  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(payload)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
    }
  }
  return payload + crc.toString(16).toUpperCase().padStart(4, "0");
}
