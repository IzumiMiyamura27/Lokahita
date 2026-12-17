import crypto from "crypto";

export interface PayuFormFields {
  configured: boolean;
  actionUrl: string;
  key: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  surl: string;
  furl: string;
  hash: string;
}

export function payuConfigured(): boolean {
  return Boolean(process.env.PAYU_MERCHANT_KEY && process.env.PAYU_MERCHANT_SALT);
}

export function payuActionUrl(): string {
  return process.env.PAYU_ENV === "production"
    ? "https://secure.payu.in/_payment"
    : "https://test.payu.in/_payment";
}

function sha512(input: string): string {
  return crypto.createHash("sha512").update(input).digest("hex");
}

export function signPayuRequest(params: {
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
}): string {
  const key = process.env.PAYU_MERCHANT_KEY ?? "";
  const salt = process.env.PAYU_MERCHANT_SALT ?? "";
  const hashSeq = `${key}|${params.txnid}|${params.amount}|${params.productinfo}|${params.firstname}|${params.email}|||||||||||${salt}`;
  return sha512(hashSeq);
}

export function verifyPayuResponse(params: {
  status: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  hash: string;
}): boolean {
  const key = process.env.PAYU_MERCHANT_KEY ?? "";
  const salt = process.env.PAYU_MERCHANT_SALT ?? "";
  if (!key || !salt || !params.hash) return false;
  const reverseSeq = `${salt}|${params.status}|||||||||||${params.email}|${params.firstname}|${params.productinfo}|${params.amount}|${params.txnid}|${key}`;
  const expected = sha512(reverseSeq);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(params.hash.toLowerCase(), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function buildPayuFormFields(params: {
  txnid: string;
  amountRupees: number;
  productinfo: string;
  firstname: string;
  email: string;
  origin: string;
}): PayuFormFields {
  const configured = payuConfigured();
  const amount = params.amountRupees.toFixed(2);
  const callbackUrl = `${params.origin}/api/donation/payu-callback`;
  return {
    configured,
    actionUrl: payuActionUrl(),
    key: process.env.PAYU_MERCHANT_KEY ?? "",
    txnid: params.txnid,
    amount,
    productinfo: params.productinfo,
    firstname: params.firstname,
    email: params.email,
    surl: callbackUrl,
    furl: callbackUrl,
    hash: configured
      ? signPayuRequest({
          txnid: params.txnid,
          amount,
          productinfo: params.productinfo,
          firstname: params.firstname,
          email: params.email,
        })
      : "",
  };
}
