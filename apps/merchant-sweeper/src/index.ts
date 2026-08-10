// Batch job: settles merchant payouts to their bank account every 2 days.
// Run on a schedule (cron / container command), not as a long-lived server.
// Scaffold only — no payout logic yet.

async function main() {
  console.log("[merchant-sweeper] scaffold — no payouts processed");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[merchant-sweeper] failed", err);
    process.exit(1);
  });
