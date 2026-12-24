import { bootstrapMainAdmins } from "../lib/bootstrap";

async function main() {
  const res = await bootstrapMainAdmins();
  console.log(res.message);
  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "Bootstrap failed");
  process.exit(1);
});
