"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShieldCheck, Smartphone, Sparkles } from "lucide-react";
import { cancelPayment, completeDemoPayment } from "@/app/actions/checkout";
import { Button, Card, Field, Input } from "@/components/ui";
import { useToast } from "@/components/toast";
import { formatINR, normalisePayoutTarget } from "@/lib/format";

type Step = "upi" | "otp" | "pin" | "processing";
const STEPS: Step[] = ["upi", "otp", "pin"];

/**
 * Simulated UPI checkout (demo mode only). Mirrors an Indian UPI payment
 * flow (UPI ID / mobile → confirmation → UPI PIN) so the client can demo
 * the UX end to end, with no real provider contacted.
 */
export function DemoWallet({ paymentId, reference, amount, episodeId, label }: { paymentId: string; reference: string; amount: number; episodeId: string; label: string }) {
  const [step, setStep] = useState<Step>("upi");
  const [wallet, setWallet] = useState("viewer@upi");
  const demoOtp = useMemo(() => String(Math.floor(100000 + Math.random() * 900000)), []);
  const [otp, setOtp] = useState("");
  const [pin, setPin] = useState("123456");
  const [fail, setFail] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const confirm = () =>
    start(async () => {
      setStep("processing");
      await new Promise((r) => setTimeout(r, 1200));
      const res = await completeDemoPayment(paymentId, wallet, fail);
      if (!res.ok) {
        toast({ tone: "error", title: res.error });
        setStep("pin");
        return;
      }
      router.replace(`/payment/result?pid=${paymentId}`);
    });

  const cancel = () =>
    start(async () => {
      await cancelPayment(paymentId);
      router.replace(`/watch/${episodeId}`);
    });

  const stepIndex = STEPS.indexOf(step === "processing" ? "pin" : step);

  return (
    <div className="w-full max-w-sm">
      <p className="mb-3 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-gold">
        <Sparkles className="h-3.5 w-3.5" /> Simulated UPI payment · no real money
      </p>
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-ember/90 to-ember-deep px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Smartphone className="h-4 w-4" /> UPI Checkout
            </span>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">Demo</span>
          </div>
          <p className="mt-4 text-xs uppercase tracking-wider text-white/70">Paying Epiearn</p>
          <p className="display mt-2 text-5xl leading-[1.15]">{formatINR(amount)}</p>
          <p className="mt-1 truncate text-sm text-white/85">{label}</p>
          <p className="mt-0.5 font-mono text-[11px] text-white/60">Ref {reference}</p>
        </div>

        <div className="flex gap-1.5 px-6 pt-5">
          {STEPS.map((s, i) => (
            <div key={s} className={`h-1 flex-1 rounded-full ${i <= stepIndex ? "bg-ember" : "bg-line"}`} />
          ))}
        </div>

        <div className="p-6">
          <AnimatePresence mode="wait">
            {step === "upi" && (
              <motion.form key="w" {...anim} onSubmit={(e) => { e.preventDefault(); setStep("otp"); }} className="space-y-4">
                <Field label="UPI ID or mobile number" hint="Demo ID prefilled. Any name@upi or phone number works.">
                  <Input value={wallet} onChange={(e) => setWallet(e.target.value)} placeholder="name@upi or +91 98765 43210" />
                </Field>
                <Button type="submit" size="lg" className="w-full" disabled={!normalisePayoutTarget(wallet)}>
                  Continue
                </Button>
              </motion.form>
            )}

            {step === "otp" && (
              <motion.form key="o" {...anim} onSubmit={(e) => { e.preventDefault(); setStep("pin"); }} className="space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-gold/40 bg-gold/10 px-4 py-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold">Demo approval code</p>
                    <p className="font-mono text-xl tracking-[0.3em] text-gold">{demoOtp}</p>
                  </div>
                  <Button type="button" variant="gold" size="sm" onClick={() => setOtp(demoOtp)}>Fill</Button>
                </div>
                <Field label={`Approval for ${wallet}`}>
                  <Input inputMode="numeric" maxLength={6} className="text-center font-mono tracking-[0.4em]" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
                </Field>
                <Button type="submit" size="lg" className="w-full" disabled={otp !== demoOtp}>Verify</Button>
              </motion.form>
            )}

            {step === "pin" && (
              <motion.form key="p" {...anim} onSubmit={(e) => { e.preventDefault(); confirm(); }} className="space-y-4">
                <Field label="UPI PIN" hint="Demo PIN prefilled.">
                  <Input type="password" inputMode="numeric" maxLength={6} className="text-center font-mono tracking-[0.5em]" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
                </Field>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
                  <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} className="accent-ember" />
                  Simulate a failed payment (for testing)
                </label>
                <Button type="submit" size="lg" className="w-full" disabled={pin.length < 4 || pending}>
                  Pay {formatINR(amount)}
                </Button>
              </motion.form>
            )}

            {step === "processing" && (
              <motion.div key="x" {...anim} className="flex flex-col items-center gap-3 py-8">
                <div className="h-12 w-12 animate-spin rounded-full border-2 border-line border-t-ember" />
                <p className="text-sm text-muted">Processing UPI payment…</p>
              </motion.div>
            )}
          </AnimatePresence>

          {step !== "processing" && (
            <button onClick={cancel} disabled={pending} className="mt-4 w-full text-center text-sm text-muted hover:text-ink">
              Cancel payment
            </button>
          )}
        </div>
      </Card>
      <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted">
        <ShieldCheck className="h-3.5 w-3.5" /> In production this step happens on Razorpay&apos;s secure checkout.
      </p>
    </div>
  );
}

const anim = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -16 },
  transition: { duration: 0.2 },
};
