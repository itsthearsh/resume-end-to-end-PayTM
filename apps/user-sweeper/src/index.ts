// Batch job: picks up Processing user off-ramps and hands them to bank-server.
// Run on a schedule (cron / container command), not as a long-lived server.
// Scaffold only — no settlement logic yet.

async function main() {
  console.log("[user-sweeper] scaffold — no pending off-ramps processed");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[user-sweeper] failed", err);
    process.exit(1);
  });
