import { Card } from "@repo/ui/card";

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl p-10">
      <h1 className="mb-6 text-2xl font-bold">User App</h1>
      <Card title="Scaffold">
        <p className="text-sm text-slate-600">
          Wallet, P2P transfer, add money and withdraw land here in later steps.
        </p>
      </Card>
    </main>
  );
}
