// Money is added in cents, because sums of decimal fractions drift.
const cents = (value) => Math.round(value * 100);

// What the agreements signed by the end of a day add up to, and the payments
// made by then. Each payment counts once, under the kind of its recipient.
// Amounts agreed are in the prices of the signing date and payments are cash
// on their date, so the two are never subtracted here.
export function totals(data, day = "9999-12-31") {
  const signed = data.agreements.filter((agreement) => agreement.signed <= day);
  const paid = {};
  let agreed = 0;
  for (const agreement of signed) {
    agreed += cents(agreement.agreed);
    for (const payment of agreement.payments) {
      if (payment.date > day) continue;
      const kind = data.recipients[payment.to];
      paid[kind] = (paid[kind] ?? 0) + cents(payment.value);
    }
  }
  for (const kind in paid) paid[kind] /= 100;
  return { agreements: signed.length, agreed: agreed / 100, paid };
}

// The principal still owed, as the source states it on the day it was read.
// The source gives principal paid only as a running figure, so this has no
// history. A balance is never below zero: a few settled agreements show
// principal a little above the amount agreed.
export function balance(data) {
  let agreed = 0;
  let principal = 0;
  let owed = 0;
  const status = {};
  for (const agreement of data.agreements) {
    agreed += cents(agreement.agreed);
    principal += cents(agreement.principal_paid);
    owed += Math.max(
      0,
      cents(agreement.agreed) - cents(agreement.principal_paid),
    );
    const key = agreement.status ?? "unknown";
    status[key] = (status[key] ?? 0) + 1;
  }
  return {
    day: data.refreshed,
    agreed: agreed / 100,
    principal: principal / 100,
    owed: owed / 100,
    status,
  };
}
